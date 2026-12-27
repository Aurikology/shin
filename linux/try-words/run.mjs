/**
 * One private round, on the server, inside the sandbox remote.sh makes: a throwaway Pexi with empty data answers the lists in things.mjs.
 *
 * Every question it sends to Claude goes through the relay below, which counts the requests themselves. The app's own monthly count
 * cannot do this job: its daily share lets a cap of 200 ask as few as 50 on the first of a month, and a retry elsewhere would not show.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { THINGS } from './things.mjs';

/** Jamin, 2026-12-26: a round asks Claude at most this many times. */
export const ROUND_CAP = 200;

/** Passes requests on to Claude until `cap` of them have been sent, then refuses. Resolves once it is listening. */
export async function makeRelay({ upstream = 'https://api.anthropic.com', cap = ROUND_CAP } = {}) {
  const count = { sent: 0, refused: 0, input: 0, output: 0 };
  const server = createServer((req, res) => {
    const parts = [];
    req.on('data', (d) => parts.push(d));
    req.on('end', async () => {
      const say = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(body); };
      if (count.sent >= cap) {
        count.refused += 1;
        return say(403, JSON.stringify({ type: 'error', error: { type: 'permission_error', message: `this round's ${cap} questions are used` } }));
      }
      count.sent += 1;
      try {
        const headers = { ...req.headers };
        for (const h of ['host', 'connection', 'content-length', 'accept-encoding', 'transfer-encoding']) delete headers[h];
        const r = await fetch(upstream + req.url, { method: req.method, headers, ...(parts.length ? { body: Buffer.concat(parts) } : {}) });
        const text = await r.text();
        try {
          const u = JSON.parse(text).usage;
          count.input += (u?.input_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0);
          count.output += u?.output_tokens ?? 0;
        } catch { /* An answer with no usage in it still counts as sent. */ }
        say(r.status, text);
      } catch {
        say(502, '{"type":"error","error":{"type":"api_error","message":"no answer"}}');
      }
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { base: `http://127.0.0.1:${server.address().port}`, count, close: () => { server.closeAllConnections(); server.close(); } };
}

/** What is wrong with one answer, or ''. */
export function faultOf(body, ok, want) {
  const r = body?.range ?? body?.verdict?.range ?? body?.words?.range ?? null;
  const got = body?.outcome === 'answered' ? (body.words?.brandUnknown ? 'brand' : 'price') : body?.outcome === 'unclear' ? body.why : `${body?.outcome}:${body?.reason ?? body?.failure}`;
  const faults = [];
  if (!ok.includes(got)) faults.push(`ended as ${got}, wanted ${ok.join(' or ')}`);
  if (want && r && (r.highCents < want[0] || r.lowCents > want[1])) faults.push(`price outside $${want[0] / 100} to $${want[1] / 100}`);
  if (want && got === 'price' && !r) faults.push('no price');
  return { got, range: r, fault: faults.join('; ') };
}

/** What Claude itself said about these words, before Pexi's own checks changed it: the last row for them in the answer log. */
export function saidOf(dir, lines) {
  const item = lines.join(' / ').slice(0, 200);
  const logs = readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.answers.jsonl'));
  const rows = logs.flatMap((f) => readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  const raw = rows.filter((r) => r.item === item).at(-1)?.raw;
  return raw ? JSON.stringify({ what: raw.what, why: raw.why_unclear, read: raw.brand_as_read, unknown: raw.brand_unknown, brand: raw.brand, name: raw.name }) : 'nothing logged';
}

async function phone(base, lang) {
  const id = `probe-try-${randomBytes(4).toString('hex')}`;
  const headers = { 'content-type': 'application/json', origin: 'capacitor://localhost', 'x-shin-device': id, 'x-shin-device-key': randomBytes(16).toString('hex'), 'x-shin-claude': '1', 'x-shin-lang': lang };
  const post = async (path, body) => {
    const t = Date.now();
    const r = await fetch(base + path, { method: 'POST', headers, body: JSON.stringify({ deviceId: id, ...body }) });
    return { ms: Date.now() - t, body: await r.json().catch(() => null) };
  };
  await post('/api/consent', { accepted: true, photos: true, location: true, improve: false, aiText: true });
  return post;
}

async function main() {
  const { lists = [], only = '', cap = ROUND_CAP } = JSON.parse(Buffer.from(process.argv[2] ?? 'e30=', 'base64').toString('utf8'));
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('no Claude key');
  const repo = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const names = lists.length ? lists : Object.keys(THINGS);
  const wanted = only ? new RegExp(only, 'i') : null;
  const todo = names.flatMap((list) => {
    if (!THINGS[list]) throw new Error(`no list called ${list}; there are ${Object.keys(THINGS).join(', ')}`);
    return THINGS[list].filter(([n]) => !wanted || wanted.test(n)).map((t) => [list, ...t]);
  });
  if (!todo.length) throw new Error('nothing matches');

  const relay = await makeRelay({ cap: Math.min(cap, ROUND_CAP), ...(process.env.TRY_UPSTREAM ? { upstream: process.env.TRY_UPSTREAM } : {}) });
  const data = mkdtempSync(join(process.env.TRY_DATA ?? tmpdir(), 'pexi-try-'));
  mkdirSync(join(data, 'home'));
  const { pathSettings } = await import(pathToFileURL(join(repo, 'app/test/setup/data-paths.mjs')).href);
  // The server prints the port it was given, not the one it got, so a free one is found first.
  const port = await new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => r(p)); }); });
  // Written out in full: nothing this process holds reaches the server except what is named here.
  const env = {
    PATH: process.env.PATH, ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot, TEMP: data, TMP: data } : {}), HOME: join(data, 'home'),
    NODE_NO_WARNINGS: '1', ANTHROPIC_API_KEY: key, ANTHROPIC_BASE_URL: relay.base, PORT: String(port), SHIN_CATALOGUE_FIRST: '1', SHIN_WARM_CACHES: 'off',
    SHIN_FREE_SCANS_PER_WEEK: '9999', SHIN_FREE_SCANS_PER_IP_DAY: '9999', SHIN_RATE_CODE_PER_10MIN: '99999', SHIN_RATE_CODE_PER_DAY: '99999',
    SHIN_RATE_IP_PER_10MIN: '99999', SHIN_RATE_IP_PER_DAY: '99999',
  };
  for (const s of await pathSettings()) env[s.env] = join(data, s.name);

  const server = spawn(process.execPath, ['server.ts'], { cwd: join(repo, 'app'), env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  const base = await new Promise((ok, no) => {
    const see = (d) => { log = (log + d).slice(-4000); if (log.includes(`http://localhost:${port}`)) ok(`http://127.0.0.1:${port}`); };
    server.stdout.on('data', see); server.stderr.on('data', see);
    server.once('exit', (c) => no(new Error(`the private copy stopped (${c}): ${log}`)));
    setTimeout(() => no(new Error(`the private copy did not start: ${log}`)), 60_000).unref();
  });

  let wrong = 0; const times = [];
  try {
    const groups = [];
    for (const lang of ['en', 'fr']) { const l = todo.filter((t) => t[5] === lang); for (let i = 0; i < l.length; i += 8) groups.push([lang, l.slice(i, i + 8)]); }
    // Four phones at a time: the shoppers' questions share this key's speed limit.
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let g = groups.shift(); g; g = groups.shift()) {
        const post = await phone(base, g[0]);
        for (const [list, name, lines, ok, want] of g[1]) {
          const { ms, body } = await post('/api/words', { lines, countryCode: 'CA', region: 'ON', requestId: randomBytes(8).toString('hex') });
          const { got, range, fault } = faultOf(body, ok, want);
          times.push(ms); if (fault) wrong += 1;
          console.log(`${fault ? 'MISS' : 'ok  '} ${`${list}/${name}`.padEnd(30)} ${String(got).padEnd(13)} ${body?.label ?? body?.words?.name ?? '-'} | ${range ? `$${range.lowCents / 100} to $${range.highCents / 100}, ${range.per ?? range.unit ?? ''}` : '-'}${fault ? ` | ${fault} | Claude said ${saidOf(data, lines)}` : ''}`);
        }
      }
    }));
  } finally { server.removeAllListeners('exit'); server.kill('SIGKILL'); relay.close(); }
  times.sort((a, b) => a - b);
  const { sent, refused, input, output } = relay.count;
  console.log(`\n${todo.length} things, ${wrong} missed; middle answer ${times[times.length >> 1]} ms, slowest ${times.at(-1)} ms`);
  console.log(`asked Claude ${sent} times (the round's limit is ${Math.min(cap, ROUND_CAP)}${refused ? `; ${refused} REFUSED at it, so this round is not complete` : ''}); ${input} tokens in, ${output} out`);
  if (refused) process.exitCode = 3;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main().then(() => process.exit(), (e) => { console.error(`try-words: ${e.message}`); process.exit(1); });
