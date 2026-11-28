#!/usr/bin/env node
/**
 * The replay: ask a candidate server the questions real shoppers asked and compare its answers with the
 * current server's, with every outside service answered from recordings (scripts/replay/outside-hook.mjs).
 *
 *   node scripts/replay/replay.mjs record --candidate DIR [--sample N] [--claude-sample 50] --settings-from /etc/pexi/pexi.env
 *       One throwaway server with REAL outside calls (capped, see the hook); saves every outside answer.
 *   node scripts/replay/replay.mjs replay --baseline DIR --candidate DIR [--sample 400] [--fault host:kind]
 *       Two throwaway servers, both answering outside calls from recordings only. Every request goes to both.
 *
 * Common options: --log FILE (default /var/lib/pexi/access.log) --recordings DIR (default <e2e>/recordings)
 *   --data-from DIR (small databases are COPIED from here, default /var/lib/pexi) --catalogue FILE --prices FILE
 *   (read-only, default <data-from>/catalogue.db and prices.db) --out DIR --seed N --base-port 4201 --concurrency 2
 *   --cold-profile DIR (CPU profile of the candidate from its start, for cold-start work)
 *
 * WHAT THE LOG CAN AND CANNOT GIVE. access.log holds method, url, status, ip, user agent: no request bodies and
 * no headers except the logged few. So GET routes are replayed exactly; POST routes (identify, consent, event
 * batches) cannot be, and are not here. The x-shin-claude header (which lets a search ask Claude for a range) is
 * not in the log either, so a fixed sample (--claude-sample, default 50) of the unique searches and barcode scans carries it, in
 * record and in replay alike; that sample is the only traffic that reaches Claude.
 *
 * EXIT: 0 no answer got worse; 1 at least one got worse; 2 bad usage or a server would not start;
 *       3 the negative control was not caught, so a pass would mean nothing; 4 a server died during the run.
 *
 * NEGATIVE CONTROL, first in every replay run: a control server (the candidate with break-hook.mjs, which makes
 * /api/search answer "no result") is asked the same searches; every one the baseline answered with results must
 * come out "worse", else exit 3.
 */
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { buildSpawnEnv } from '../load/spawn-env.mjs';
import { classify, dedupe, parseFaults, parseLog, stratify } from './lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOOL_ROOT = resolve(HERE, '..', '..');
const HOOK = pathToFileURL(join(HERE, 'outside-hook.mjs')).href;
const BREAK = pathToFileURL(join(HERE, 'break-hook.mjs')).href;

const argv = process.argv.slice(2);
const mode = argv[0];
function opt(name, fallback) {
  const i = argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const v = argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
}
function die(code, msg) { console.error(`replay: ${msg}`); process.exit(code); }
if (mode !== 'record' && mode !== 'replay') die(2, 'say record or replay (see the top of scripts/replay/replay.mjs)');

const dataFrom = String(opt('data-from', '/var/lib/pexi'));
const logFile = String(opt('log', join(dataFrom, 'access.log')));
const e2eRoot = String(opt('e2e-root', join(dataFrom, 'e2e')));
const recordings = String(opt('recordings', join(e2eRoot, 'recordings')));
const candidateDir = resolve(String(opt('candidate', TOOL_ROOT)));
const baselineDir = mode === 'replay' ? resolve(String(opt('baseline', ''))) : null;
const catalogue = String(opt('catalogue', join(dataFrom, 'catalogue.db')));
const prices = String(opt('prices', join(dataFrom, 'prices.db')));
const seed = Number(opt('seed', 1));
const basePort = Number(opt('base-port', 4201));
const concurrency = Math.max(1, Number(opt('concurrency', 2)));
const claudeSampleN = Number(opt('claude-sample', 50));
const sampleOpt = opt('sample', mode === 'record' ? 'all' : '400');
const faults = parseFaults(opt('fault', ''));
const outDir = String(opt('out', join(e2eRoot, 'runs', `${new Date().toISOString().replace(/[:.]/g, '-')}-${mode}`)));
const settingsFrom = opt('settings-from', '');
if (mode === 'replay' && (!baselineDir || !existsSync(join(baselineDir, 'app', 'server.ts')))) die(2, '--baseline DIR must be a checkout holding app/server.ts');
if (!existsSync(join(candidateDir, 'app', 'server.ts'))) die(2, `--candidate ${candidateDir} holds no app/server.ts`);
if (!existsSync(logFile)) die(2, `no access log at ${logFile}`);
if (!existsSync(catalogue)) console.error(`replay: WARNING no catalogue at ${catalogue}: searches will answer "no match" and prove little`);
mkdirSync(outDir, { recursive: true });
mkdirSync(recordings, { recursive: true });

/* ------------------------------------------------------------ settings passed to the servers */

const KEY_NAMES = /^(ANTHROPIC_API_KEY|VOYAGE_API_KEY|BESTBUY_API_KEY|SOLDCOMPS_API_KEY|EBAY_[A-Z_]+|KROGER_[A-Z_]+)$/;
const SKIP_SHIN = /(TOKEN|SECRET|KEY|PASSWORD|URL|HOST|PATH|DIR|STORE|_DB|CATALOGUE$|PRICES|SCANS|CORRECTIONS|GAPS|PEOPLE|PHOTOS|SHUTTER|LOG|PYTHON|REPOSITORY|REMOTE|IMPORT|DEADMAN|ALERT|MAIL|TUNNEL|RESTIC|OFFSITE|DISK|REPEAT_CACHE|INVITE|NETWORK_SALT|HC_)/i;
function readSettings() {
  const flags = {};
  const keys = {};
  if (typeof settingsFrom !== 'string' || !settingsFrom) return { flags, keys };
  for (const raw of readFileSync(settingsFrom, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const name = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!value) continue;
    if (KEY_NAMES.test(name)) keys[name] = value;
    else if (name.startsWith('SHIN_') && !SKIP_SHIN.test(name)) flags[name] = value;
  }
  return { flags, keys };
}
const settings = readSettings();

/* ------------------------------------------------------------ throwaway servers */

// people.db and scans.db are NOT copied: the device secrets live there (the log has none), so every device-bound request would be refused (403)
const SMALL_DBS = ['us-names.db', 'user-catalogue.db', 'corrections.db', 'gaps.db', 'repeat-cache.db'];
const servers = [];

async function startServer(name, dir, port, { hookMode, extraImports = [], fault = '' }) {
  const dataDir = mkdtempSync(join(outDir, `data-${name}-`));
  for (const f of SMALL_DBS) for (const suffix of ['', '-wal']) {
    const src = join(dataFrom, f + suffix);
    if (existsSync(src)) { try { copyFileSync(src, join(dataDir, f + suffix)); } catch (e) { console.error(`replay: could not copy ${src}: ${e.message}`); } }
  }
  const { pathSettings } = await import(pathToFileURL(join(dir, 'app', 'test', 'setup', 'data-paths.mjs')).href);
  const readOnlyKept = new Set(['SHIN_CATALOGUE', 'SHIN_PRICES']);
  const writes = {};
  for (const s of await pathSettings()) if (!readOnlyKept.has(s.env)) writes[s.env] = join(dataDir, s.name);
  const env = buildSpawnEnv(process.env, { writes, catalogue, port, dataDir, invite: '' });
  env.SHIN_PRICES = prices;
  for (const [k, v] of Object.entries(settings.flags)) if (!(k in env)) env[k] = v;
  for (const k of Object.keys(env)) if (KEY_NAMES.test(k)) delete env[k];
  if (hookMode === 'record') Object.assign(env, settings.keys);
  else for (const k of Object.keys(settings.keys)) if (/^(ANTHROPIC_API_KEY|VOYAGE_API_KEY|BESTBUY_API_KEY|SOLDCOMPS_API_KEY)$/.test(k)) env[k] = 'replay-placeholder-not-a-real-key'; // only keys the live server has, so the same sources are switched on as in the record run
  const eventLog = join(outDir, `outside-${name}.jsonl`);
  env.E2E_MODE = hookMode;
  env.E2E_RECORDINGS = recordings;
  env.E2E_EVENT_LOG = eventLog;
  if (hookMode === 'replay') env.E2E_OFF_GAP_MS = String(opt('off-gap-ms', 150));
  if (fault) env.E2E_FAULT = fault;
  // --cold-profile DIR: a CPU profile of the candidate from its start (written when it stops), to see what a cold first answer waits on
  const prof = name === 'candidate' && opt('cold-profile', '') ? ['--cpu-prof', `--cpu-prof-dir=${resolve(String(opt('cold-profile', '')))}`] : [];
  const args = [...prof, '--import', HOOK, ...extraImports.flatMap((u) => ['--import', u]), 'server.ts'];
  const child = spawn(process.execPath, args, { cwd: join(dir, 'app'), env, stdio: ['ignore', 'ignore', 'pipe'] });
  const tail = [];
  child.stderr.on('data', (d) => { for (const l of String(d).split('\n')) if (l.trim()) { tail.push(l); if (tail.length > 12) tail.shift(); } });
  const s = { name, dir, port, child, dataDir, eventLog, tail, base: `http://127.0.0.1:${port}` };
  servers.push(s);
  const until = Date.now() + 180_000;
  while (Date.now() < until) {
    if (child.exitCode !== null) die(2, `${name} server exited at start: ${tail.join(' | ')}`);
    try { const r = await fetch(`${s.base}/api/health`); if (r.status === 200) return s; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  die(2, `${name} server did not answer /api/health in 180 s: ${tail.join(' | ')}`);
}

function stopAll() {
  for (const s of servers) { if (s.child.exitCode === null) s.child.kill(); }
  for (const s of servers) { try { rmSync(s.dataDir, { recursive: true, force: true }); } catch { /* temp */ } }
}
process.on('exit', stopAll);
process.on('SIGINT', () => process.exit(130));
process.on('SIGTERM', () => process.exit(143));

/* ------------------------------------------------------------ asking */

async function ask(server, req) {
  const headers = {};
  if (req.claude) headers['x-shin-claude'] = '1';
  const t0 = performance.now();
  try {
    const res = await fetch(server.base + req.url, { headers, signal: AbortSignal.timeout(60_000) });
    const buf = Buffer.from(await res.arrayBuffer());
    const ms = performance.now() - t0;
    const ctype = res.headers.get('content-type') || '';
    const out = { status: res.status, ctype, ms, size: buf.length, hash: createHash('sha256').update(buf).digest('hex').slice(0, 16) };
    if (res.status >= 400) out.snippet = buf.toString('utf8', 0, 160);
    if (/json/i.test(ctype)) { try { out.json = JSON.parse(buf.toString('utf8')); } catch { /* keep the hash */ } }
    return out;
  } catch (e) {
    return { error: e?.name === 'TimeoutError' ? 'no answer in 60 s' : String(e?.message ?? e), ms: performance.now() - t0 };
  }
}

function diedCheck() {
  for (const s of servers) if (s.child.exitCode !== null) { console.error(`replay: the ${s.name} server died during the run: ${s.tail.join(' | ')}`); process.exit(4); }
}

async function mapLimit(items, limit, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const mine = items[i]; i += 1; await fn(mine); }
  }));
}

function readEvents(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}
function summariseEvents(events) {
  const by = {};
  const misses = new Map();
  let usd = 0;
  for (const e of events) {
    by[e.outcome] = (by[e.outcome] ?? 0) + 1;
    if (e.outcome === 'miss') misses.set(`${e.method} ${e.host}${e.path}`, (misses.get(`${e.method} ${e.host}${e.path}`) ?? 0) + 1);
    if (typeof e.usd === 'number') usd += e.usd;
  }
  const claudeLive = events.filter((e) => e.outcome === 'live' && e.host === 'api.anthropic.com').length;
  return { total: events.length, by, misses: [...misses.entries()].map(([k, n]) => ({ call: k, times: n })), claudeLive, claudeUsd: Number(usd.toFixed(4)) };
}

/* ------------------------------------------------------------ the sample */

const { entries, bad } = parseLog(readFileSync(logFile, 'utf8'));
const unique = dedupe(entries);
const routeCounts = {};
for (const u of unique) routeCounts[u.route] = (routeCounts[u.route] ?? 0) + 1;
const h = (s) => createHash('sha256').update(`${seed}|claude|${s}`).digest().readUInt32BE(0);
// the routes that can reach Claude (a typed search asks for a range; a barcode scan can too)
const claudeRoutes = new Set(['/api/search', '/api/identify']);
const claudeCandidates = unique.filter((u) => claudeRoutes.has(u.route)).sort((a, b) => h(a.key) - h(b.key));
const claudePick = claudeCandidates.slice(0, claudeSampleN);
const claudeSet = new Set(claudePick.map((u) => u.key));
let sample = sampleOpt === 'all' ? unique : stratify(unique, Number(sampleOpt), { seed });
const have = new Set(sample.map((u) => u.key));
for (const u of claudePick) if (!have.has(u.key)) sample.push(u);
const requests = sample.map((u) => ({ url: u.url, route: u.route, claude: claudeSet.has(u.key), liveStatus: u.liveStatus }));
console.log(`log: ${entries.length} lines (${bad} unreadable), ${unique.length} unique GET /api/ requests over ${Object.keys(routeCounts).length} routes; using ${requests.length}, of which ${requests.filter((r) => r.claude).length} may reach Claude`);
console.log('POST routes (identify, consent, events/batch) are NOT replayed: the log holds no request bodies.');

/* ------------------------------------------------------------ record */

if (mode === 'record') {
  const rec = await startServer('record', candidateDir, basePort, { hookMode: 'record' });
  let done = 0;
  const statuses = {};
  const errorKinds = new Map();
  await mapLimit(requests, concurrency, async (req) => {
    const r = await ask(rec, req);
    const k = r.error ? 'error' : String(r.status);
    statuses[k] = (statuses[k] ?? 0) + 1;
    if (r.snippet) { const ek = `${req.route} ${r.status}: ${r.snippet}`; errorKinds.set(ek, (errorKinds.get(ek) ?? 0) + 1); }
    done += 1;
    if (done % 250 === 0) { console.log(`  ${done}/${requests.length} sent`); diedCheck(); }
  });
  const ev = summariseEvents(readEvents(rec.eventLog));
  let bytes = 0; let files = 0;
  for (const f of readdirSync(recordings)) { try { bytes += readFileSync(join(recordings, f)).length; files += 1; } catch { /* raced */ } }
  const summary = { mode, requests: requests.length, statuses, outside: ev, errorKinds: [...errorKinds.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => ({ n, k })), recordingsFiles: files, recordingsMB: Number((bytes / 1e6).toFixed(2)) };
  writeFileSync(join(outDir, 'record-summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  console.log(`recordings: ${files} files, ${(bytes / 1e6).toFixed(2)} MB in ${recordings}; Anthropic live calls ${ev.claudeLive}, estimated spend $${ev.claudeUsd}`);
  process.exit(0);
}

/* ------------------------------------------------------------ replay */

const base = await startServer('baseline', baselineDir, basePort, { hookMode: 'replay' });
const cand = await startServer('candidate', candidateDir, basePort + 1, { hookMode: 'replay', fault: faults.length ? String(opt('fault', '')) : '' });

// 1. negative control, before anything else
console.log('\nnegative control: a control server with /api/search broken on purpose must be caught');
const control = await startServer('control', candidateDir, basePort + 2, { hookMode: 'replay', extraImports: [BREAK] });
const controlReqs = requests.filter((r) => r.route === '/api/search').slice(0, 40);
let controlWithResults = 0; let controlCaught = 0;
await mapLimit(controlReqs, concurrency, async (req) => {
  const b = await ask(base, req);
  if (!Array.isArray(b.json?.candidates) || b.json.candidates.length === 0) return;
  controlWithResults += 1;
  const c = await ask(control, req);
  if (classify(b, c).cls === 'worse') controlCaught += 1;
});
control.child.kill();
servers.splice(servers.indexOf(control), 1);
console.log(`  baseline answered ${controlWithResults} of ${controlReqs.length} control searches with results; the broken server was caught on ${controlCaught}`);
if (controlWithResults === 0 || controlCaught !== controlWithResults) {
  console.error(controlWithResults === 0
    ? 'replay: NEGATIVE CONTROL NOT PROVEN: the baseline gave no search a result, so a "no result" break could not show. Check the catalogue is loaded (/api/health catalogueUp).'
    : `replay: NEGATIVE CONTROL NOT CAUGHT on ${controlWithResults - controlCaught} of ${controlWithResults} searches. A pass from this run would mean nothing.`);
  process.exit(3);
}

// 1b. equal warm-up. The baseline has just answered the control searches; the candidate has answered nothing, so its
// first answers would pay the cold start (seen 2026-11-28: a first scan took 37 s against 0.4 s) and show as "slower".
// The candidate gets the same searches, then both get the same few scans, so both have the same history before the
// comparison. The candidate's cold times are reported on their own: they are what a shopper waits after a restart.
const warmScans = requests.filter((r) => r.route === '/api/identify').slice(0, 5);
const coldStart = { firstSearchMs: null, firstScanMs: null };
for (const req of controlReqs) {
  const r = await ask(cand, req);
  coldStart.firstSearchMs ??= Math.round(r.ms);
}
for (const req of warmScans) {
  await ask(base, req);
  const r = await ask(cand, req);
  coldStart.firstScanMs ??= Math.round(r.ms);
}
console.log(`  warm-up done; candidate cold start: first search ${coldStart.firstSearchMs} ms, first scan ${coldStart.firstScanMs} ms`);

// 2. the real comparison
const results = [];
let n = 0;
await mapLimit(requests, concurrency, async (req) => {
  const flip = n % 2 === 0;
  n += 1;
  const a = await ask(base, req);
  const c = flip ? await ask(cand, req) : null;
  const b = await ask(base, req);
  const cc = c ?? (await ask(cand, req));
  let v = classify(a, cc, b);
  let flaky = false;
  if (v.cls !== 'identical') {
    // a real difference persists: ask both again, keep the faster time of each, and trust the second look
    const a2 = await ask(base, req);
    const c2 = await ask(cand, req);
    const v2 = classify({ ...a2, ms: Math.min(a.ms, a2.ms) }, { ...c2, ms: Math.min(cc.ms, c2.ms) }, b);
    if (v2.cls !== v.cls) flaky = true;
    v = v2;
  }
  results.push({ req, flaky, ...v, baseStatus: a.error ? 'error' : a.status, candStatus: cc.error ? 'error' : cc.status, baseMs: Math.round(a.ms), candMs: Math.round(cc.ms) });
  if (results.length % 250 === 0) { console.log(`  ${results.length}/${requests.length} compared`); diedCheck(); }
});
diedCheck();

// 3. the report
const byRoute = {};
for (const r of results) {
  const g = (byRoute[r.req.route] ??= { identical: 0, changed: 0, worse: 0, examples: { changed: [], worse: [] } });
  g[r.cls] += 1;
  if (r.cls !== 'identical' && g.examples[r.cls].length < 5) g.examples[r.cls].push({ url: r.req.url, baseStatus: r.baseStatus, candStatus: r.candStatus, reasons: r.reasons, diffs: r.diffs, baseMs: r.baseMs, candMs: r.candMs });
}
const totals = { identical: 0, changed: 0, worse: 0 };
for (const r of results) totals[r.cls] += 1;
const flakyCount = results.filter((r) => r.flaky).length;
const evBase = summariseEvents(readEvents(base.eventLog));
const evCand = summariseEvents(readEvents(cand.eventLog));
const faultNote = faults.length ? { fault: String(opt('fault', '')), faultedCalls: Object.entries(evCand.by).filter(([k]) => k.startsWith('fault:')).reduce((a, [, v]) => a + v, 0) } : null;
const report = {
  mode, baseline: baselineDir, candidate: candidateDir, uniqueInLog: unique.length, compared: results.length,
  negativeControl: { searchesWithResults: controlWithResults, caught: controlCaught }, coldStart, totals, byRoute,
  outside: { baseline: evBase, candidate: evCand }, claudeLiveCalls: 0, claudeUsd: 0, fault: faultNote,
  notCovered: ['POST routes (log has no bodies)', 'request headers other than x-shin-claude', 'answers that depend on the outside world changing after recording'],
};
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
const lines = [];
lines.push(`replay report: ${results.length} unique requests; identical ${totals.identical}, changed ${totals.changed}, worse ${totals.worse}`);
lines.push(`flaky (first look different, second look not): ${flakyCount}`);
lines.push(`negative control: caught ${controlCaught}/${controlWithResults}`);
lines.push(`candidate cold start (before warm-up): first search ${coldStart.firstSearchMs} ms, first scan ${coldStart.firstScanMs} ms`);
if (faultNote) lines.push(`fault run: ${faultNote.fault}; the candidate's outside calls hit by it: ${faultNote.faultedCalls}`);
lines.push(`outside calls, baseline: ${JSON.stringify(evBase.by)}; candidate: ${JSON.stringify(evCand.by)}; Claude live calls 0 (replay never calls out)`);
if (evBase.misses.length || evCand.misses.length) lines.push(`MISSES (no recording; failed like a dead network): baseline ${evBase.misses.length} kinds, candidate ${evCand.misses.length} kinds`);
for (const [route, g] of Object.entries(byRoute).sort()) {
  lines.push(`\n${route}: identical ${g.identical}, changed ${g.changed}, worse ${g.worse}`);
  for (const cls of ['worse', 'changed']) for (const ex of g.examples[cls]) lines.push(`  ${cls}: ${ex.url} [${ex.baseStatus} -> ${ex.candStatus}, ${ex.baseMs} -> ${ex.candMs} ms] ${[...ex.reasons, ...(ex.diffs.length ? [`differs at ${ex.diffs.slice(0, 4).join(', ')}`] : [])].join('; ')}`);
}
for (const m of [...evBase.misses.map((x) => ({ ...x, side: 'baseline' })), ...evCand.misses.map((x) => ({ ...x, side: 'candidate' }))].slice(0, 30)) lines.push(`miss (${m.side}) x${m.times}: ${m.call}`);
writeFileSync(join(outDir, 'report.txt'), `${lines.join('\n')}\n`);
console.log(`\n${lines.join('\n')}\n\nfull report: ${join(outDir, 'report.txt')} and report.json`);

if (faults.length) {
  const fiveXX = results.filter((r) => r.candStatus === 'error' || (typeof r.candStatus === 'number' && r.candStatus >= 500)).length;
  console.log(`fault run: ${totals.changed + totals.worse} answers differ from the healthy baseline, ${fiveXX} of them are errors or 5xx`);
  process.exit(fiveXX > 0 ? 1 : 0);
}
process.exit(totals.worse > 0 ? 1 : 0);
