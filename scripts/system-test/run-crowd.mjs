#!/usr/bin/env node
/**
 * A crowd: N phones open Pexi within ten seconds, each scans one real barcode, and each does what the app does when told
 * "busy" (waits the seconds it was given, then asks again). Run beside no other load:
 *
 *   node scripts/system-test/run-crowd.mjs --catalogue F --prices F --usnames F --commit SHA --out FILE [--sizes 500,2000]
 *
 * 500: 99 in 100 get their price within a minute. 2000: the server stays up, 95 in 100 get theirs within three minutes,
 * and a newcomer afterwards is answered in two seconds. Refusals: all 429, each with a retry time, nine in ten inside 2 s.
 */
import { request, Agent } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { start, stop, arg } from './copy.mjs';

const db = new DatabaseSync(arg('prices'), { readOnly: true });
const codes = db.prepare('SELECT DISTINCT code FROM observation WHERE code IS NOT NULL AND length(code) >= 12 AND rowid % 499 = 3 LIMIT 800').all().map((r) => r.code);
db.close();
if (codes.length < 100) { console.error(`only ${codes.length} barcodes`); process.exit(2); }

/** One connection a phone, as a phone does it. */
function ask(path, device, timeoutMs) {
  return new Promise((done) => {
    const t0 = performance.now();
    const end = (o) => done({ ms: performance.now() - t0, ...o });
    const req = request({ host: '127.0.0.1', port: PORT, path, agent: new Agent({ keepAlive: false }), headers: { 'x-shin-device': device, 'x-shin-device-key': 'k'.repeat(32) }, timeout: timeoutMs }, (res) => {
      let text = '';
      res.on('data', (c) => { text += c; });
      res.on('end', () => end({ status: res.statusCode, retry: Number(res.headers['retry-after'] ?? 0), text }));
      res.on('error', (e) => end({ status: 0, why: e.code ?? e.message }));
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'TIMEOUT' })));
    req.on('error', (e) => end({ status: 0, why: e.code ?? e.message }));
    req.end();
  });
}
const PORT = Number(arg('port', '4199'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (list, p) => { const s = [...list].sort((a, b) => a - b); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0); };

async function crowd(n, giveUpMs) {
  const t0 = performance.now();
  const refusals = []; const errors = {}; const took = []; let tries = 0; let badBody = 0;
  await Promise.all(Array.from({ length: n }, async (_, i) => {
    await wait((i / n) * 10_000);
    const from = performance.now();
    const path = `/api/identify?gtin=${codes[i % codes.length]}&deviceId=st-crowd-${n}-${i}&countryCode=${i % 2 ? 'US' : 'CA'}`;
    while (performance.now() - from < giveUpMs) {
      tries += 1;
      const r = await ask(path, `st-crowd-${n}-${i}`, 30_000);
      if (r.status === 200) { took.push(performance.now() - from); return; }
      if (r.status === 429) {
        refusals.push({ ms: r.ms, retry: r.retry });
        if (!/"error"/.test(r.text)) badBody += 1;
        await wait((r.retry || 5) * 1000 * (1 + Math.random() * 0.3));
      } else { const k = r.why ?? r.status; errors[k] = (errors[k] ?? 0) + 1; await wait(3000); }
    }
  }));
  return { n, answered: took.length, p50: pct(took, 0.5), p95: pct(took, 0.95), p99: pct(took, 0.99), tries, refused: refusals.length, noRetry: refusals.filter((r) => !(r.retry > 0)).length, badBody, refusalP90: pct(refusals.map((r) => r.ms), 0.9), errors, took: Math.round((performance.now() - t0) / 1000) };
}

const s = await start('empty', { extra: { SHIN_RATE_DOOR_IP_PER_10MIN: '100000000', SHIN_RATE_DOOR_IP_PER_DAY: '100000000' } });
let died = null;
s.child.on('exit', (c, sig) => { died = `${c ?? sig}`; });
for (let i = 0; i < 400 && !/\[warm\] built/.test(readFileSync(join(s.dir, 'server.out'), 'utf8')); i++) await wait(1000);
const evidence = {};
const rec = (key, ok, saw) => { evidence[key] = { how: 'full copy of the server', commit: arg('commit'), ok, saw, at: new Date().toISOString() }; console.log(`${ok ? 'ok  ' : 'FAIL'} ${key} | ${saw}`); };
const all = [];
for (const n of arg('sizes', '500,2000').split(',').map(Number)) {
  const c = await crowd(n, n > 1000 ? 180_000 : 60_000);
  all.push(c);
  console.log(JSON.stringify(c));
  await wait(3000);
  const after = await ask(`/api/identify?gtin=${codes[7]}&deviceId=st-after&countryCode=CA`, 'st-after', 20_000);
  const ok = died === null && after.status === 200 && after.ms < 2000 && c.answered >= n * (n > 1000 ? 0.95 : 0.99);
  rec(`server:overload:${n} phones`, ok, `${c.answered} of ${n} priced, half within ${c.p50} ms, 95 in 100 within ${c.p95} ms; ${c.refused} told busy, connections lost ${JSON.stringify(c.errors)}; a newcomer 3 s later ${after.status} in ${Math.round(after.ms)} ms; the process ${died === null ? 'never left' : `ended ${died}`}`);
}
const ref = all.reduce((a, c) => a + c.refused, 0);
const worst = Math.max(...all.map((c) => c.refusalP90));
rec('server:overload:refuses cleanly past its limit', ref > 50 && all.every((c) => c.noRetry === 0 && c.badBody === 0 && c.refusalP90 < 2000), `${ref} refusals, all 429 with a retry time and a reason (${all.reduce((a, c) => a + c.noRetry + c.badBody, 0)} without); nine in ten inside ${worst} ms`);
const m = /VmHWM:\s+(\d+)/.exec(readFileSync(`/proc/${s.child.pid}/status`, 'utf8'));
console.log(`memory peak ${m ? Math.round(m[1] / 1024) : '?'} MB`);
writeFileSync(arg('out'), JSON.stringify(evidence, null, 1));
await stop(s);
process.exit(Object.values(evidence).every((e) => e.ok) ? 0 : 1);
