#!/usr/bin/env node
/**
 * Runs every server route, under every condition in inventory.mjs, against a full copy of the server with all its writes
 * in a temp folder and no outside network (net-double.mjs). Prints one line per box and writes --out as evidence.json rows.
 *
 *   node scripts/system-test/run-routes.mjs --catalogue FILE --prices FILE --commit SHA --out FILE [--port 4199] [--only /api/x]
 *
 * --prices must be a COPY: the server may write to it. A failing box is a finding, so the run always finishes; exit 1 says
 * at least one box failed.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { inventory, CONDITIONS } from './inventory.mjs';
import { ROUTES, CALLERS, HOSTILE, HOSTILE_VALUES } from './routes.mjs';
import { ROOT, arg, bad, hostsCalled, resultBook, send, start, stop } from './copy.mjs';

const COMMIT = arg('commit');
const OUT = arg('out');
const ONLY = arg('only');
if (!/^[0-9a-f]{7,40}$/.test(COMMIT) || !OUT) { console.error('needs --commit and --out'); process.exit(2); }
const book = resultBook(COMMIT);
const { evidence } = book;
const record = (id, condition, ok, saw) => book.record('route', id, condition, ok, saw);

let n = 0;
const device = () => ({ id: `st-${randomBytes(8).toString('hex')}`, key: randomBytes(24).toString('hex') });
const own = (d) => ({ 'x-shin-device': d.id, 'x-shin-device-key': d.key, 'x-shin-claude': '1', 'x-shin-plus': '1' });
let gtins = ['0068100058611'];
try {
  const db = new DatabaseSync(arg('catalogue'), { readOnly: true });
  const col = db.prepare("select name from pragma_table_info('product')").all().map((r) => r.name).find((c) => /^(gtin|barcode|code)$/.test(c));
  if (col) gtins = db.prepare(`select ${col} as g from product where ${col} is not null limit 400`).all().map((r) => String(r.g));
  db.close();
} catch (err) { console.error(`no catalogue barcodes: ${err.message}`); }
/** Another phone's invite code, for the route that uses one. '' when the server gave none: the row then fails and says so. */
async function friend() {
  const f = device();
  const r = await send({ method: 'GET', path: `/api/referral?deviceId=${f.id}`, headers: own(f) });
  try { return String(JSON.parse(r.text).code ?? ''); } catch { return ''; }
}
/** A phone that agreed to everything, with no scan yet. */
async function bare() {
  const d = device();
  await send({ method: 'POST', path: '/api/consent', body: { deviceId: d.id, accepted: true, aiText: true, improve: true }, headers: own(d) });
  return { d: d.id, device: d, gtin: gtins[n++ % gtins.length], scan: 1, n, friend: await friend() };
}
async function context() {
  const c = await bare();
  const { device: d, gtin, friend: code } = c;
  const r = await send({ method: 'POST', path: '/api/identify', body: { deviceId: d.id, gtin }, headers: own(d) });
  let scan = 0;
  try { const j = JSON.parse(r.text); scan = Number(j.scanId ?? j.scan?.id ?? 0); } catch { /* scan stays 0: the route rows say so */ }
  return { d: d.id, device: d, gtin, scan, n, friend: code };
}

const names = inventory(ROOT).filter((t) => t.kind === 'route').map((t) => t.id).filter((id) => ROUTES[id] && (!ONLY || ONLY.split(',').includes(id)));
const missing = inventory(ROOT).filter((t) => t.kind === 'route' && !ROUTES[t.id]).map((t) => t.id);
if (missing.length) console.log(`NO REQUEST WRITTEN for: ${missing.join(' ')}`);
const alive = async () => (await send({ method: 'GET', path: '/api/health' })).status === 200;

async function normal(id, condition, opts = {}) {
  const c = await context();
  const spec = ROUTES[id](c);
  const r = await send({ ...spec, headers: own(c.device) });
  const why = bad(r, opts.allow503);
  // A warm answer over 1 s is a failure even when it is right: the server answers everyone on one thread.
  const slow = condition === 'normal' && r.ms > 1_000 ? `slow: ${r.ms} ms` : null;
  const ok = !why && !slow && (opts.any || spec.ok.includes(r.status));
  record(id, condition, ok && await alive(), `${r.status} in ${r.ms} ms${why ? `: ${why}` : ok ? '' : slow ? ` ${slow}` : ` not one of ${spec.ok}: ${r.text.slice(0, 120)}`}${c.scan ? '' : ' (no scan id)'}`);
}

/** One route with every outside service in one broken state. A pass needs the right services seen called, not only an answer. */
async function broken(id, condition, s) {
  const c = await bare();
  const caller = CALLERS[id];
  const before = hostsCalled(s).length;
  const said = [];
  const faults = [];
  for (const spec of caller ? caller.requests(c) : [ROUTES[id](c)]) {
    const r = await send({ ...spec, headers: own(c.device) });
    said.push(`${r.status} in ${r.ms} ms`);
    const why = bad(r) ?? (r.ms > 15_000 ? `a shopper waited ${r.ms} ms` : null);
    if (why) faults.push(why);
  }
  const called = [...new Set(hostsCalled(s).slice(before))];
  const missed = (caller?.hosts ?? []).filter((h) => !called.includes(h));
  if (missed.length) faults.push(`never called ${missed.join(', ')}, so nothing was tried`);
  if (!caller && called.length) faults.push(`calls ${called.join(', ')}, which this test does not know about`);
  if (!(await alive())) faults.push('the server no longer answers');
  record(id, condition, faults.length === 0, `${said.join(', ')}; called ${called.join(', ') || 'nothing outside'}${faults.length ? ` BAD ${faults.join(' / ')}` : ''}`);
}

const DONE = {
  normal: (id) => normal(id, 'normal'),
  'no device id': async (id) => {
    const c = await context();
    const spec = ROUTES[id](c);
    const body = spec.body ? { ...spec.body } : undefined;
    if (body) { delete body.deviceId; if (Array.isArray(body.events)) body.events = body.events.map(({ deviceId: _, ...e }) => e); }
    const r = await send({ ...spec, body, path: spec.path.replace(/([?&])deviceId=[^&]*/, '$1') });
    const why = bad(r);
    record(id, 'no device id', !why, `${r.status} in ${r.ms} ms${why ? `: ${why}` : ''}`);
  },
  "someone else's phone": async (id) => {
    const c = await context();
    const spec = ROUTES[id](c);
    const thief = device();
    if (!spec.device) {
      // The row says the route acts for no phone. Shown, not believed: naming the other phone every way there is must get
      // a refusal, or the very answer a stranger gets, with nothing of the other phone in it.
      const named = { ...spec, path: `${spec.path}${spec.path.includes('?') ? '&' : '?'}deviceId=${c.d}`, headers: { 'x-shin-device': c.d, 'x-shin-device-key': thief.key }, ...(spec.body ? { body: { ...spec.body, deviceId: c.d, scanId: c.scan } } : {}) };
      const r = await send(named);
      const stranger = await send({ ...spec, headers: own(device()) });
      const ok = !bad(r) && (r.status === 403 || (r.status === stranger.status && !r.text.includes(c.d)));
      return record(id, "someone else's phone", ok, `naming another phone: ${r.status}, a stranger: ${stranger.status}, the other phone ${r.text.includes(c.d) ? 'IS' : 'is not'} in the answer`);
    }
    const r = await send({ ...spec, headers: own(thief) });
    const none = await send({ ...spec });
    const refused = (x) => x.status === 403 || (spec.dropsInstead && x.status === 200 && /"stored":\s*0/.test(x.text));
    const ok = refused(r) && refused(none);
    record(id, "someone else's phone", ok, `another phone's key: ${r.status}; no key: ${none.status}${ok ? '' : ` ${r.text.slice(0, 120)}`}`);
  },
  'hostile input': async (id) => {
    const c = await context();
    const spec = ROUTES[id](c);
    let sent = 0;
    const faults = [];
    const tryIt = async (req, label) => { const r = await send({ ...req, headers: own(c.device) }); sent++; const w = bad(r); if (w && r.status !== -1) faults.push(`${label}: ${w}`); };
    const fields = spec.body ? Object.keys(spec.body) : [];
    for (const f of fields) for (const v of [...HOSTILE, ...HOSTILE_VALUES]) await tryIt({ ...spec, body: { ...spec.body, [f]: v } }, `${f}=${JSON.stringify(v)?.slice(0, 30)}`);
    for (const v of HOSTILE) {
      const q = encodeURIComponent(v.toWellFormed().slice(0, 300)); // a longer address is the oversized check's business
      await tryIt({ ...spec, path: `${spec.path.split('?')[0]}?q=${q}&cell=${q}&limit=${q}&scope=${q}&gtin=${q}&text=${q}&country=${q}` }, `query ${v.slice(0, 20)}`);
    }
    if (spec.body) for (const raw of ['', '{', '[]', 'null', '"x"', '1', '[[[[', '{"a":'.repeat(2000), '\u0000', '{"deviceId":"x","deviceId":"y"}']) await tryIt({ ...spec, body: undefined, raw }, `raw ${raw.slice(0, 12)}`);
    const up = await alive();
    record(id, 'hostile input', faults.length === 0 && up, `${sent} hostile requests, ${faults.length} bad answers${faults.length ? `: ${faults.slice(0, 3).join(' / ')}` : ''}${up ? '' : '; the server no longer answers'}`);
  },
  'oversized body': async (id) => {
    const c = await context();
    const spec = ROUTES[id](c);
    if (spec.method === 'POST') {
      const r = await send({ ...spec, raw: JSON.stringify({ deviceId: c.d, x: 'a'.repeat(30 * 1024 * 1024) }), body: undefined, headers: own(c.device) });
      // A refused connection part way through a 30 MB body is a refusal too, if the server stays up.
      const cut = r.status === 0 && /ECONNRESET|EPIPE|broke off/.test(r.text);
      // 200 before the body is read is fine when the route never reads one (photo).
      const ok = (cut || [413, 404, 403, 429].includes(r.status) || (r.status === 200 && r.ms < 1_000 && spec.ignoresBody)) && await alive();
      return record(id, 'oversized body', ok, `30 MB body: ${cut ? `cut off (${r.text})` : r.status} in ${r.ms} ms`);
    }
    const r = await send({ ...spec, path: `${spec.path}${spec.path.includes('?') ? '&' : '?'}z=${'a'.repeat(60_000)}`, headers: own(c.device) });
    // Node answers an address past its header limit with 431 and closes at once, so the client can still be writing the
    // 60 KB and see the close first (ECONNRESET / EPIPE, status 0 in 0 ms): a refusal too, if the server stays up. The full
    // test on 2026-12-21 failed a different route each run on exactly that race; 2026-12-03 saw 431 every time.
    const cut = r.status === 0 && /ECONNRESET|EPIPE|broke off/.test(r.text);
    const ok = (cut || r.status === 431 || r.status === 414 || (r.status > 0 && r.status < 500)) && await alive();
    record(id, 'oversized body', ok, `60 KB address: ${cut ? `cut off (${r.text})` : r.status} in ${r.ms} ms`);
  },
  'wrong method': async (id) => {
    const c = await context();
    const spec = ROUTES[id](c);
    const faults = [];
    const seen = [];
    for (const method of ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'TRACE', 'HEAD', 'OPTIONS']) {
      if (method === spec.method) continue;
      const r = await send({ method, path: spec.path, headers: own(c.device), ...(method === 'POST' || method === 'PUT' ? { body: {} } : {}) });
      seen.push(`${method} ${r.status}`);
      const w = bad(r);
      if (w) faults.push(`${method}: ${w}`);
    }
    record(id, 'wrong method', faults.length === 0, `${seen.join(', ')}${faults.length ? ` BAD ${faults.join(' / ')}` : ''}`);
  },
  '50 at once': async (id) => {
    const c = await context();
    const spec = ROUTES[id](c);
    const rs = await Promise.all(Array.from({ length: 50 }, () => send({ ...spec, headers: own(c.device) })));
    const faults = rs.map((r) => bad(r)).filter(Boolean);
    const ms = rs.map((r) => r.ms).sort((a, b) => a - b);
    record(id, '50 at once', faults.length === 0 && ms[49] < 10_000 && await alive(), `slowest ${ms[49]} ms, middle ${ms[25]} ms, ${faults.length} failed${faults.length ? `: ${faults[0]}` : ''}`);
  },
};

/** Waits for the server's own warm-up, asking health all the while: the slowest answer is what a shopper waits after a restart. */
async function warm(s) {
  const t0 = performance.now();
  let slowest = 0;
  while (performance.now() - t0 < 180_000) {
    slowest = Math.max(slowest, (await send({ method: 'GET', path: '/api/health' })).ms);
    if (readFileSync(join(s.dir, 'server.out'), 'utf8').includes('[warm] built')) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  slowest = Math.max(slowest, (await send({ method: 'GET', path: '/api/health' })).ms);
  const took = Math.round((performance.now() - t0) / 1000);
  console.log(`warm after ${took} s, slowest health answer ${slowest} ms`);
  if (!('server:start:answers while warming up' in evidence)) book.record('server', 'start', 'answers while warming up', slowest < 2_000, `health was asked every 0.2 s for the ${took} s of warm-up; the slowest answer took ${slowest} ms`);
}

const nets = [];
async function under(net, body) {
  const s = await start(net);
  nets.push(s);
  await warm(s);
  try {
    await body(s);
    if (s.ended) book.fail(`the copy died under ${net}: ${s.ended}`);
  } finally { await stop(s); }
}

/** A service box is proven by a run in which the server really called that service in that state and no route broke. */
function services() {
  const STATE = { down: 'down', slow: 'slow', garbage: 'garbage answer', limited: 'rate limited', rejected: 'key rejected' };
  for (const [net, condition] of Object.entries(STATE)) {
    const hosts = new Map();
    for (const s of nets.filter((x) => x.net === net)) for (const h of s.hosts ?? []) hosts.set(h, (hosts.get(h) ?? 0) + 1);
    const failing = Object.entries(evidence).filter(([k, v]) => k.startsWith('route:') && k.endsWith(`outside service ${net}`) && !v.ok).length;
    for (const [h, calls] of hosts) book.record('service', h, condition, failing === 0, `called ${calls} times in this state; ${failing} routes broke`);
  }
}

await under('empty', async () => {
  for (const id of names) for (const cond of Object.keys(DONE)) {
    try { await DONE[cond](id); } catch (err) { record(id, cond, false, `the check broke: ${err.message}`); }
  }
});
// --quick (planted bugs): every condition but three of the five outside-service states, which differ least.
for (const net of process.argv.includes('--quick') ? ['down', 'slow'] : ['down', 'slow', 'garbage', 'limited', 'rejected']) await under(net, async (s) => { for (const id of names) await broken(id, `outside service ${net}`, s); });
await under('empty', async (s) => {
  const ctx = new Map();
  for (const id of names) ctx.set(id, await context());
  const lock = new DatabaseSync(s.scans);
  lock.exec('PRAGMA busy_timeout = 8000; BEGIN EXCLUSIVE');
  for (const id of names) {
    const c = ctx.get(id);
    const t = send({ ...ROUTES[id](c), headers: own(c.device) });
    const h = await send({ method: 'GET', path: '/api/health' });
    const r = await t;
    const why = bad(r, true);
    record(id, 'database locked', !why && h.status > 0, `${r.status} in ${r.ms} ms${why ? `: ${why}` : ''}; health ${h.status} in ${h.ms} ms meanwhile`);
  }
  lock.exec('ROLLBACK');
  lock.close();
});

services();
const known = new Set(Object.values(CONDITIONS).flat());
for (const k of Object.keys(evidence)) if (!known.has(k.split(':').pop())) console.log(`extra (not a box): ${k}`);
writeFileSync(OUT, JSON.stringify(evidence, null, 1));
console.log(`${Object.keys(evidence).length} results, ${book.failures()} failed`);
process.exit(book.failures() ? 1 : 0);
