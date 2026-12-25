/**
 * One measured run of one copy of the code: starts its real server on the campaign data, times the start, then asks
 * the fixed questions one at a time. Prints one JSON file: times, memory, and every answer with ids and times removed.
 *
 *   node optimize/harness/run.mjs <code root> <data dir> <out.json> [passes=3]
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const [root, data, out, passes = '3'] = process.argv.slice(2);
const Q = JSON.parse(readFileSync(join(data, 'questions.json'), 'utf8'));
const dir = mkdtempSync(join(tmpdir(), 'shin-bench-'));
const port = await new Promise((ok) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const env = {
  PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: dir, TMP: dir, PORT: String(port), NODE_OPTIONS: '',
  SHIN_DATA_DIR: dir, SHIN_PRICES: resolve(data, 'prices.db'), SHIN_CATALOGUE: resolve(data, 'catalogue.db'), SHIN_CATALOGUE_FIRST: '1', SHIN_VECTORS: 'off',
  SHIN_FREE_SCANS_PER_WEEK: '10000000', SHIN_FREE_SCANS_PER_IP_DAY: '10000000', SHIN_RATE_DOOR_IP_PER_10MIN: '100000000', SHIN_RATE_DOOR_IP_PER_DAY: '100000000',
  ...(process.env.BENCH_PROF ? { BENCH_PROF: process.env.BENCH_PROF } : {}),
  SHIN_PHOTOS: join(dir, 'photos'), SHIN_RANGE_ASK_STORE_PATH: join(dir, 'range-ask.json'),
};
for (const f of ['SCANS', 'GAPS', 'CORRECTIONS', 'REPEAT_CACHE']) env[`SHIN_${f}`] = join(dir, `${f.toLowerCase()}.db`);
const guard = pathToFileURL(fileURLToPath(new URL('./guard.mjs', import.meta.url))).href;
// A copy without its own libraries uses this repo's.
env.BENCH_ROOT = `${pathToFileURL(resolve(root)).href}/`;
env.BENCH_LIBS = new URL('../../', import.meta.url).href;
const t0 = performance.now();
const child = spawn(process.execPath, ['--no-warnings', '--import', guard, 'server.ts'], { cwd: join(root, 'app'), env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
/** Closes one stretch of the profile, when BENCH_PROF names where to write it. */
const mark = (name) => (process.env.BENCH_PROF ? new Promise((r) => { child.once('message', r); child.send(name); }) : undefined);
let log = '';
let blocked = 0;
for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { blocked += (String(d).match(/\[bench-guard\]/g) ?? []).length; log = (log + d).slice(-6000); });
const base = `http://127.0.0.1:${port}`;
const DROP = new Set(['scanId', 'scan_id', 'ms', 'latencyMs', 'tookMs', 'timing', 'timings', 'elapsedMs']);
const clean = (v) => Array.isArray(v) ? v.map(clean) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !DROP.has(k)).map(([k, x]) => [k, clean(x)])) : v;
const ask = async (path) => {
  const s = performance.now();
  const r = await fetch(base + path, { headers: { 'x-shin-device': 'bench', 'x-shin-device-key': 'k'.repeat(32) } });
  const text = await r.text();
  return { ms: performance.now() - s, status: r.status, body: clean(JSON.parse(text)) };
};
const res = { root, times: {}, answers: {}, statuses: {}, start: {} };
const note = (kind, key, r) => {
  (res.times[kind] ??= {}); (res.times[kind][key] ??= []).push(r.ms);
  res.statuses[r.status] = (res.statuses[r.status] ?? 0) + 1;
  (res.answers[`${kind.replace('.first', '')} ${key}`] ??= []).push(JSON.stringify(r.body));
};
try {
  for (let up = false; ;) {
    if (child.exitCode !== null) throw new Error(`the server stopped: ${log}`);
    if (performance.now() - t0 > 240_000) throw new Error(`not warm after 240 s: ${log}`);
    const h = await ask('/api/health').catch(() => null);
    if (h && !up) { up = true; res.start.healthMs = performance.now() - t0; }
    if (h?.body.warm) { res.start.warmMs = performance.now() - t0; break; }
    await new Promise((r) => setTimeout(r, 100));
  }
  await mark('start');
  for (let p = 0; p < Number(passes); p += 1) {
    for (const s of Q.scans) note(p === 0 ? 'scan.first' : 'scan', `${s.gtin} ${s.countryCode}`, await ask(`/api/identify?gtin=${s.gtin}&deviceId=bench&countryCode=${s.countryCode}`));
    for (const q of Q.searches) note(p === 0 ? 'search.first' : 'search', q, await ask(`/api/search?q=${encodeURIComponent(q)}&deviceId=bench&limit=5`));
  }
  await mark('scans');
  res.peakMb = (await new Promise((r) => { child.once('message', r); child.send('peak'); })).peakMb;
  res.blocked = blocked;
} finally {
  child.kill('SIGKILL');
  if (child.exitCode === null && child.signalCode === null) await new Promise((r) => child.once('exit', r));
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* Windows may still hold a file */ }
}
writeFileSync(out, JSON.stringify(res));
const flat = (k) => Object.values(res.times[k] ?? {}).flat().sort((x, y) => x - y);
const line = Object.keys(res.times).map((k) => { const f = flat(k); return `${k} p50 ${f[f.length >> 1].toFixed(1)} p95 ${f[Math.floor(f.length * 0.95)].toFixed(1)}`; }).join(' | ');
console.log(`${root.split(/[\\/]/).slice(-1)[0]}: health ${Math.round(res.start.healthMs)} warm ${Math.round(res.start.warmMs)} ms | ${line} | blocked ${blocked} | ${JSON.stringify(res.statuses)}`);
