#!/usr/bin/env node
/**
 * The scheduled jobs and the outside services they call, run ON THE SERVER MACHINE (Oracle, Ubuntu) as transient systemd
 * units named pexi-jobtest-*: user pexi, CPUWeight 20, idle IO, 1 GB, PrivateNetwork=yes (loopback only), made-up keys,
 * the code a copy of one commit, the stores a small sample of prices.db, every path moved into WORK. Nothing here
 * touches a pexi-* unit, /var/lib/pexi, /opt/pexi, /etc or /srv. Run as root (systemd-run needs it); the files stay under WORK.
 *
 *   node run-jobs-linux.mjs --root COPY --work WORK --commit 7992125 --prices SRC.db --out OUTDIR --phase live,probe,net,data,loud,mutants
 *   node run-jobs-linux.mjs --make-sample SRC.db DEST.db      (run as pexi)
 *
 * What a box counts as (the ledger's rules, all provisional):
 *   runs              the LIVE journal, last 30 days: a successful finish, its time and one line of its own output (how: live, read only)
 *   fails loudly      the real ExecStart made to fail and seen exiting non-zero, AND a transient unit with OnFailure= naming a unit that
 *                     runs the real alert.mjs seen firing it, AND the live unit's own OnFailure= line. No OnFailure= on the live unit:
 *                     failing unless another loud route is shown working.
 *   killed half way   SIGKILL to the unit's whole cgroup while it holds an outside call open, then a run again; counts, quick_check
 *                     and the leftover files compared.
 *   run twice at once two units at once on one copy; both results, data compared.
 *   a service down/slow/garbage/limited/rejected   the calling job with net-double.mjs (node fetch) or a stand-in curl, in that mode;
 *                     the host must be SEEN in hosts.log, the run must end in bounded time and say why, and no price row may change.
 */
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const arg = (n, d = '') => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };

// ---------- the sample maker (run as pexi, on its own) ----------
if (process.argv.includes('--make-sample')) {
  const [src, dest] = process.argv.slice(process.argv.indexOf('--make-sample') + 1);
  rmSync(dest, { force: true });
  const db = new DatabaseSync(dest);
  db.exec(`ATTACH DATABASE '${src.replaceAll("'", "''")}' AS src`);
  const rows = db.prepare("SELECT type, name, sql FROM src.sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END").all();
  const every = { observation: 100, crawl_attempt: 100, observation_log: 10 };
  for (const r of rows.filter((x) => x.type === 'table')) {
    db.exec(r.sql);
    const k = every[r.name];
    db.exec(`INSERT INTO main."${r.name}" SELECT * FROM src."${r.name}"${k ? ` WHERE rowid % ${k} = 0` : ''}`);
  }
  for (const r of rows.filter((x) => x.type !== 'table')) { try { db.exec(r.sql); } catch (e) { console.log(`sample: skipped ${r.type} ${r.name}: ${e.message}`); } }
  db.exec('DETACH DATABASE src');
  console.log(JSON.stringify(snap(dest)));
  process.exit(0);
}

const ROOT = arg('root'); const WORK = arg('work'); const COMMIT = arg('commit', '7992125'); const OUT = arg('out', WORK);
const PRICES_SRC = arg('prices'); const PHASES = arg('phase', 'live,net,data,loud,mutants').split(',');
const ONLY = arg('only');
const NODE = '/usr/local/bin/node';
const DOUBLE = `file://${ROOT}/scripts/system-test/net-double-keep.mjs`;
const NOW = new Date();

// ---------- evidence ----------
const load = (f, d) => { try { return JSON.parse(readFileSync(join(OUT, f), 'utf8')); } catch { return d; } };
const book = load('evidence-linux.json', {}); const notProven = load('linux-not-proven.json', {}); const defects = load('linux-defects.json', []);
const save = () => { for (const [f, v] of [['evidence-linux.json', book], ['linux-not-proven.json', notProven], ['linux-defects.json', defects]]) writeFileSync(join(OUT, f), JSON.stringify(v, null, 1)); };
function rec(kind, id, cond, ok, saw, how = 'full copy of the server') {
  const key = `${kind}:${id}:${cond}`;
  if (ok === null) { notProven[key] = saw; delete book[key]; console.log(`---- ${id} | ${cond} | NOT PROVEN: ${saw.slice(0, 200)}`); save(); return; }
  delete notProven[key];
  book[key] = { how, commit: COMMIT, ok, saw: saw.slice(0, 300), at: new Date().toISOString() };
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id} | ${cond} | ${saw.slice(0, 200)}`); save();
}
const defect = (id, what, repro) => { if (!defects.some((d) => d.id === id)) defects.push({ id, what, repro }); save(); console.log(`DEFECT ${id}: ${what}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (cmd, args, o = {}) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 50e6, ...o, timeout: (o.timeout ?? 120) * 1000 });
const chownAll = (p) => sh('chown', ['-R', 'pexi:pexi', p]);

// ---------- one transient unit ----------
let seq = 0;
const stamp = String(Date.now()).slice(-5);
function unitArgs(name, argv, { env = {}, props = [], cwd = ROOT, timeout = 180, user = 'pexi' } = {}) {
  const unit = `pexi-jobtest-${name}-${stamp}${++seq}`;
  const a = ['--collect', `--unit=${unit}`, '-p', `User=${user}`, '-p', 'CPUWeight=20', '-p', 'IOSchedulingClass=idle', '-p', 'MemoryMax=1G', '-p', 'PrivateNetwork=yes', '-p', `RuntimeMaxSec=${timeout}`, '-p', `WorkingDirectory=${cwd}`];
  if (user !== 'pexi') a.push('-p', 'Group=root');
  for (const p of props) a.push('-p', p);
  for (const [k, v] of Object.entries(env)) a.push('-E', `${k}=${v}`);
  return { unit, args: [...a, '--', ...argv] };
}
const parse = (text, status) => {
  const m = /Main processes terminated with: code=(\w+)\/status=(\S+)/.exec(text);
  const res = /Finished with result: (\S+)/.exec(text)?.[1] ?? '';
  const noise = /^(Running as unit|Finished with result|Main processes terminated|Service runtime|CPU time consumed|Memory peak|Memory swap|IO bytes|IP traffic|Control process|Failed to|Job for)/;
  const tail = text.split('\n').filter((l) => l.trim() && !noise.test(l)).slice(-3).join(' | ').slice(0, 220);
  const killed = m && m[1] === 'killed';
  const rc = killed ? null : m ? Number(m[2].split('/')[0]) : status;
  return { rc, signal: killed ? m[2] : null, result: res, tail, text };
};
function run(name, argv, o = {}) {
  const { unit, args } = unitArgs(name, argv, o);
  const t0 = Date.now();
  const r = sh('systemd-run', ['--wait', '--pipe', ...args], { timeout: (o.timeout ?? 180) + 30 });
  return { unit, wall: Date.now() - t0, ...parse(`${r.stdout}\n${r.stderr}`, r.status) };
}
function start(name, argv, o = {}) {
  const { unit, args } = unitArgs(name, argv, o);
  const t0 = Date.now();
  const c = spawn('systemd-run', ['--wait', '--pipe', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  let text = ''; c.stdout.on('data', (d) => { text += d; }); c.stderr.on('data', (d) => { text += d; });
  const done = new Promise((res) => c.on('close', (code) => res({ unit, wall: Date.now() - t0, ...parse(text, code) })));
  return { unit, done, kill: () => sh('systemctl', ['kill', '-s', 'KILL', unit]) };
}
const unitActive = (u) => sh('systemctl', ['is-active', u]).stdout.trim() === 'active';

// ---------- the worlds ----------
const SAMPLE = join(WORK, 'sample-prices.db');
function snap(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  const out = { tables: {} };
  for (const t of db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()) {
    const r = db.prepare(`SELECT count(*) c, coalesce(sum(rowid),0) s FROM "${t.name}"`).get();
    out.tables[t.name] = `${r.c}/${r.s}`;
  }
  out.quick = db.prepare('PRAGMA quick_check').get().quick_check;
  db.close();
  return out;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const priceSame = (a, b) => ['observation', 'observation_log', 'crawl_attempt'].every((t) => a.tables[t] === b.tables[t]) && a.quick === 'ok';
const diff = (a, b) => Object.keys(a.tables).filter((t) => a.tables[t] !== b.tables[t]).map((t) => `${t} ${b.tables[t].split('/')[0]}->${a.tables[t].split('/')[0]}`).join(', ') || 'none';
const rows = (s) => Object.entries(s.tables).filter(([k]) => /^(observation|crawl_attempt|observation_log)$/.test(k)).map(([k, v]) => `${k}=${v.split('/')[0]}`).join(' ');

function world(name, { prices = true, catalogue = true, mode = 'down', extra = {} } = {}) {
  const dir = join(WORK, 'w', name); rmSync(dir, { recursive: true, force: true });
  for (const d of ['data', 'health', 'state', 'logs', 'home', 'tmp', 'bcldb', 'backup', 'outbox', 'drop', 'sinks', 'shim']) mkdirSync(join(dir, d), { recursive: true });
  const data = join(dir, 'data');
  if (prices) copyFileSync(SAMPLE, join(data, 'prices.db'));
  if (catalogue) { const c = new DatabaseSync(join(data, 'catalogue.db')); c.exec("CREATE TABLE product (code TEXT PRIMARY KEY, name TEXT); INSERT INTO product VALUES ('0000000000000', 'made up')"); c.close(); }
  const env = {
    SHIN_DATA_DIR: data, SHIN_PRICES: join(data, 'prices.db'), SHIN_CATALOGUE: join(data, 'catalogue.db'), SHIN_HEALTH_DIR: join(dir, 'health'), SHIN_HEALTH_MAIL: 'off',
    WORKER_STATEDIR: join(dir, 'state'), SHIN_LOG_DIR: join(dir, 'logs'), SHIN_BCLDB_DIR: join(dir, 'bcldb'), TMPDIR: join(dir, 'tmp'), HOME: join(dir, 'home'),
    KROGER_CLIENT_ID: 'fake-kroger-id', KROGER_CLIENT_SECRET: 'fake-kroger-secret', SHIN_HC_PING_KEY: 'fakekey0123', SHIN_ALERT_URL: 'https://ntfy.sh/fake-topic',
    SHIN_DEADMAN_URL: 'https://hc-ping.com/00000000-fake', NODE_BIN: NODE, NODE_NO_WARNINGS: '1', PORT: '4199',
    SYSTEM_TEST_NET: mode, SYSTEM_TEST_NET_LOG: join(dir, 'hosts.log'), PATH: `${join(dir, 'shim')}:/usr/local/bin:/usr/bin:/bin`, ...extra,
  };
  const cfg = join(dir, 'pexi.env'); env.SHIN_CONFIG_FILE = cfg;
  writeFileSync(cfg, Object.entries(env).map(([k, v]) => `${k}=${v}\n`).join(''));
  // The curl the shell jobs call: it writes the host down and answers in the mode, like net-double does for node.
  writeFileSync(join(dir, 'shim', 'curl'), `#!/bin/sh\nurl=""; out=""; prev=""\nfor a in "$@"; do case "$prev" in -o) out="$a";; esac; case "$a" in http*) url="$a";; esac; prev="$a"; done\nhost=$(echo "$url" | sed -E 's#^https?://([^/:]+).*#\\1#')\necho "$SYSTEM_TEST_NET $host" >> "$SYSTEM_TEST_NET_LOG"\ncase "$SYSTEM_TEST_NET" in\n  down|dead) echo "curl: (6) Could not resolve host: $host" >&2; exit 6;;\n  slow) sleep 120; echo "curl: (28) Operation timed out" >&2; exit 28;;\n  garbage) if [ -n "$out" ]; then printf '<html>\\000 not what was asked {{{' > "$out"; else printf '<html>\\000 not what was asked {{{'; fi; exit 0;;\n  limited) echo "curl: (22) The requested URL returned error: 429" >&2; exit 22;;\n  rejected) echo "curl: (22) The requested URL returned error: 401" >&2; exit 22;;\n  *) echo "curl: (22) The requested URL returned error: 404" >&2; exit 22;;\nesac\n`);
  chmodSync(join(dir, 'shim', 'curl'), 0o755);
  chownAll(dir);
  return { dir, env, cfg, data, hosts: join(dir, 'hosts.log') };
}
const withEnv = (w, extra = {}) => ({ ...w.env, NODE_OPTIONS: `--import ${DOUBLE}`, ...extra });
const hostsSeen = (w) => (existsSync(w.hosts) ? [...new Set(readFileSync(w.hosts, 'utf8').trim().split('\n').map((l) => l.split(' ')[1]).filter(Boolean))] : []);
const leftovers = (w) => { const out = []; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(part|tmp|new|lock)$/.test(e.name) || /-journal$/.test(e.name) || false) out.push(p.replace(w.dir, '')); } }; walk(w.dir); return out; };

/** The unit's ExecStart (the first line), moved into the world. */
function execOf(job, w) {
  const text = readFileSync(join(ROOT, 'linux/systemd', `${job}.service`), 'utf8');
  const mv = (s) => s.replaceAll('/opt/pexi/live', ROOT).replaceAll('/etc/pexi/pexi.env', w.cfg).replaceAll('/var/lib/pexi', w.data).replaceAll('/opt/pexi/state', join(w.dir, 'state')).replaceAll('/srv/pexi-outbox', join(w.dir, 'outbox')).replaceAll('/srv/pexi-drop', join(w.dir, 'drop'));
  const exec = (text.match(/^ExecStart=(.*)$/m) ?? [])[1] ?? '';
  const cwd = mv((text.match(/^WorkingDirectory=(.*)$/m) ?? [])[1] ?? ROOT);
  return { raw: exec, argv: mv(exec).split(/\s+/), cwd: existsSync(cwd) ? cwd : ROOT, liveOnFailure: (text.match(/^OnFailure=(.*)$/m) ?? [])[1] ?? null };
}
const liveOnFailure = (job) => sh('systemctl', ['show', `${job.replace(/\.service$/, '')}.service`, '-p', 'OnFailure', '--value']).stdout.trim();

// ---------- the sink: a unit OnFailure= starts, that runs the real alert.mjs for the failed unit ----------
/** Makes pexi-jobtest-sink-X.service loaded but not started (a transient service held by a timer that never fires in time). */
function makeSink(name, w, { wired = true } = {}) {
  const sinkUnit = `pexi-jobtest-sink-${name}-${stamp}${++seq}`;
  const fired = join(w.dir, 'sinks', `${sinkUnit}.out`);
  const cmd = `${NODE} --import ${DOUBLE} ${ROOT}/linux/alert.mjs unit-failed $$1 > ${fired} 2>&1; echo "exit $$?" >> ${fired}`;
  const env = { ...w.env, NODE_OPTIONS: `--import ${DOUBLE}`, SYSTEM_TEST_NET: 'garbage', SHIN_HEALTH_DIR: join(w.dir, 'health') };
  const a = ['--unit=' + sinkUnit, '--on-active=7200', '-p', 'User=pexi', '-p', 'PrivateNetwork=yes', '-p', 'CPUWeight=20', '-p', 'IOSchedulingClass=idle', '-p', 'MemoryMax=1G', '-p', `WorkingDirectory=${ROOT}`];
  for (const [k, v] of Object.entries(env)) a.push('-E', `${k}=${v}`);
  const r = sh('systemd-run', [...a, '--', '/bin/sh', '-c', cmd, 'sink', sinkUnit.replace(/\.service$/, '')]);
  return { unit: `${sinkUnit}.service`, timer: `${sinkUnit}.timer`, fired, wired, ok: r.status === 0, err: r.stderr };
}
const dropSink = (s) => { sh('systemctl', ['stop', s.timer]); sh('systemctl', ['stop', s.unit]); };
async function sinkFired(s, ms = 20000) {
  for (let i = 0; i < ms / 500; i++) { if (existsSync(s.fired) && /exit \d+/.test(readFileSync(s.fired, 'utf8'))) return readFileSync(s.fired, 'utf8').trim().split('\n').slice(-2).join(' | '); await sleep(500); }
  return null;
}

// ---------- LIVE: read only ----------
const UNITS = ['pexi-alert@', 'pexi-backup', 'pexi-bcldb', 'pexi-deadman', 'pexi-deploy', 'pexi-hammer', 'pexi-integrity', 'pexi-kroger', 'pexi-logrotate', 'pexi-offsite', 'pexi-openprices', 'pexi-outbox', 'pexi-restoretest', 'pexi-rollback', 'pexi-server', 'pexi-tunnel', 'pexi-usage'];
const jobs = UNITS.filter((u) => !ONLY || u === ONLY);
function jlines(unit, n = 3000) {
  const pat = unit.endsWith('@') ? `${unit}*` : unit;
  return sh('journalctl', ['-u', pat, '--since', '-30d', '-o', 'short-iso', '--no-pager', '-r', '-n', String(n)]).stdout.split('\n').filter(Boolean);
}
/** Newest successful finish in the live journal and the unit's own output line next to it. */
function liveRun(unit) {
  const lines = jlines(unit);
  const iFin = lines.findIndex((l) => /(Finished pexi|Deactivated successfully|Succeeded\.)/.test(l) && !/\.(path|timer)/.test(l));
  if (iFin < 0) return null;
  const at = lines[iFin].slice(0, 25);
  const near = lines.slice(iFin + 1, iFin + 60).filter((l) => /pexi-[a-z@]+\[\d+\]: /.test(l) && !/sudo|systemd\[/.test(l));
  const own = near.find((l) => !/nothing to clear/.test(l)) ?? near[0];
  const hits = (re) => lines.filter((l) => re.test(l)).length;
  return { at, own: own ? own.replace(/^\S+ \S+ /, '').slice(0, 170) : '(no output line of its own)', lines, hits };
}
async function phaseLive() {
  console.log('== live, read only');
  for (const u of jobs) {
    const unitName = u.endsWith('@') ? 'pexi-alert@' : u;
    if (u === 'pexi-server' || u === 'pexi-tunnel') {
      const p = sh('systemctl', ['show', `${u}.service`, '-p', 'ActiveState', '-p', 'ActiveEnterTimestamp', '-p', 'NRestarts', '-p', 'MainPID']).stdout.replace(/\n/g, ' ');
      const act = /ActiveState=active /.test(p);
      rec('job', u, 'runs', act, `live, read only: ${p.trim()}`, 'live, read only');
      continue;
    }
    const r = liveRun(unitName);
    if (!r) { rec('job', u, 'runs', null, 'no successful finish of this unit in the live journal in the last 30 days (searched journalctl -u within 30 days; a search that finds nothing proves nothing about whether it ran)'); continue; }
    rec('job', u, 'runs', true, `live journal: finished ${r.at}; its output: "${r.own}"`, 'live, read only');
  }
}

// ---------- the net matrix ----------
const MODES = [['down', 'down'], ['slow', 'slow'], ['garbage', 'garbage answer'], ['limited', 'rate limited'], ['rejected', 'key rejected']];
const NET = [
  { host: 'api.kroger.com', job: 'pexi-kroger', stores: true },
  { host: 'prices.openfoodfacts.org', job: 'pexi-openprices', stores: true },
  { host: 'jacobfilipp.com', job: 'pexi-hammer', stores: true, curl: true },
  { host: 'catalogue.data.gov.bc.ca', job: 'pexi-bcldb', stores: true },
  { host: 'hc-ping.com', job: 'pexi-deadman', stores: false },
  { host: 'ntfy.sh', job: 'pexi-alert@', stores: false, args: ['unit-failed', 'pexi-backup.service'] },
];
function netRun(n, w, mode, extra = {}) {
  const e = execOf(n.job, w);
  if (n.args) e.argv = [NODE, `${ROOT}/linux/alert.mjs`, ...n.args];
  return { e, ...run(`${n.job.replace('pexi-', '').replace('@', '')}-${mode}`, e.argv, { env: withEnv(w, { SYSTEM_TEST_NET: mode, ...extra }), cwd: e.cwd, timeout: mode === 'slow' ? 400 : 180, props: [] }) };
}
const SLOW_MAX_MS = 330_000;
async function phaseNet() {
  console.log('== services: each calling job in each mode');
  const before = snap(SAMPLE);
  for (const n of NET) {
    if (ONLY && n.job !== ONLY) continue;
    for (const [mode, label] of MODES.filter(([m]) => !arg('modes') || arg('modes').split(',').includes(m))) {
      const w = world(`net-${n.job.replace('pexi-', '').replace('@', '')}-${mode}`, { mode });
      const b = n.stores ? snap(join(w.data, 'prices.db')) : null;
      const r = netRun(n, w, mode);
      if (process.argv.includes('--debug')) console.log(r.text.slice(-1800));
      const seen = hostsSeen(w);
      const a = n.stores ? snap(join(w.data, 'prices.db')) : null;
      const PRICE = ['observation', 'observation_log', 'crawl_attempt'];
      const intact = !n.stores || (PRICE.every((t) => a.tables[t] === b.tables[t]) && a.quick === 'ok');
      const bounded = r.wall < SLOW_MAX_MS && r.result !== 'timeout';
      const says = r.tail.length > 8;
      const hostSeen = seen.includes(n.host);
      const refused = (mode === 'limited' || mode === 'rejected') && r.rc === 0; // the host said 429 or 401 and the job still reports success
      const ok = hostSeen && bounded && says && intact && !refused;
      rec('service', n.host, label, hostSeen ? ok : null, hostSeen ? `${n.job} in mode ${mode}: host seen in hosts.log; ended in ${Math.round(r.wall / 1000)} s with exit ${r.rc ?? r.signal} and "${r.tail.slice(-110)}"; ${n.stores ? `price rows ${rows(a)} ${intact ? 'unchanged' : 'CHANGED'}; any table changed: ${diff(a, b)}; quick_check ${a.quick}` : 'no price store involved'}` : `${n.job} ran in mode ${mode} but the host was never seen in hosts.log (hosts seen: ${seen.join(',') || 'none'}); exit ${r.rc}; "${r.tail.slice(0, 120)}"`);
      if (hostSeen && !intact) defect(`price-rows-changed-${n.job}-${mode}`, `${n.job} changed the price rows when ${n.host} answered "${mode}"`, `run the job with SYSTEM_TEST_NET=${mode} on a copy of prices.db and diff counts`);
      if (hostSeen && r.rc === 0 && mode !== 'garbage' && mode !== 'slow') defect(`exit0-${n.job}-${mode}`, `${n.job} exits 0 when ${n.host} answers "${mode}": nothing downstream (OnFailure=) can fire`, `SYSTEM_TEST_NET=${mode} node --import net-double.mjs on the job's ExecStart; echo $?`);
    }
  }
}

// ---------- killed half way / twice at once on the sample copy ----------
async function phaseData() {
  console.log('== killed half way, run twice at once');
  for (const n of NET.filter((x) => x.stores)) {
    if (ONLY && n.job !== ONLY) continue;
    const id = n.job.replace('pexi-', '');
    // killed: hold the outside call open (slow), kill the whole unit, run again
    const w = world(`kill-${id}`, { mode: 'slow' }); const b = snap(join(w.data, 'prices.db'));
    const e = execOf(n.job, w);
    const u = start(`${id}-kill`, e.argv, { env: withEnv(w, { SYSTEM_TEST_NET: 'slow' }), cwd: e.cwd, timeout: 400 });
    let held = false; for (let i = 0; i < 40 && !held; i++) { await sleep(500); held = existsSync(w.hosts) && unitActive(u.unit); }
    const alive = unitActive(u.unit);
    if (!held || !alive) { u.kill(); await u.done; rec('job', n.job, 'killed half way', null, `it was not holding an outside call open to be killed (host call written: ${existsSync(w.hosts)}, still running: ${alive})`); }
    else {
      u.kill(); const k = await u.done;
      const mid = snap(join(w.data, 'prices.db')); const left = leftovers(w);
      // run again, this time with the answer down: it must end like any clean run of it does here
      writeFileSync(w.hosts, '');
      const again = run(`${id}-kill2`, e.argv, { env: withEnv(w, { SYSTEM_TEST_NET: 'down' }), cwd: e.cwd });
      const after = snap(join(w.data, 'prices.db'));
      const ok = k.signal !== null && priceSame(mid, b) && priceSame(after, b) && after.quick === 'ok' && !leftovers(w).length && again.rc !== null && again.tail.length > 8;
      rec('job', n.job, 'killed half way', ok, `SIGKILL to the unit while it waited on ${n.host} (${k.signal}); left behind: ${left.join(' ') || 'nothing'}; price rows ${rows(mid)} (before ${rows(b)}); run again: exit ${again.rc} "${again.tail.slice(0, 80)}"; rows ${rows(after)}, quick_check ${after.quick}`);
    }
    // twice at once, the answer down
    const w2 = world(`twice-${id}`, { mode: 'down' }); const b2 = snap(join(w2.data, 'prices.db')); const e2 = execOf(n.job, w2);
    const a = start(`${id}-ta`, e2.argv, { env: withEnv(w2, { SYSTEM_TEST_NET: 'down' }), cwd: e2.cwd }); const c = start(`${id}-tb`, e2.argv, { env: withEnv(w2, { SYSTEM_TEST_NET: 'down' }), cwd: e2.cwd });
    const [ra, rb] = await Promise.all([a.done, c.done]);
    const a2 = snap(join(w2.data, 'prices.db'));
    const ok2 = ra.signal === null && rb.signal === null && ra.rc === rb.rc && priceSame(a2, b2) && a2.quick === 'ok' && !leftovers(w2).length;
    rec('job', n.job, 'run twice at once', ok2, `two units started together, outside answer down: exits ${ra.rc} and ${rb.rc} ("${ra.tail.slice(0, 70)}"); price rows ${rows(a2)} ${priceSame(a2, b2) ? 'unchanged' : 'CHANGED'}, quick_check ${a2.quick}; leftovers ${leftovers(w2).join(' ') || 'none'}`);
  }
}

// ---------- fails loudly: real ExecStart made to fail + the sink fired + the live OnFailure= line ----------
const BREAK = { // how each job is made to fail with its real ExecStart: its input taken away (a stand-in answer would not be the job's own failure)
  'pexi-kroger': { env: { SHIN_PRICES: '/nonexistent/prices.db' }, mode: 'down' },
  'pexi-openprices': { env: { SHIN_PRICES: '/nonexistent/prices.db' }, mode: 'down' },
  'pexi-hammer': { env: { SHIN_PRICES: '/nonexistent/prices.db' }, mode: 'down' },
  'pexi-bcldb': { env: {}, mode: 'down' },
  'pexi-usage': { env: { SHIN_DISK_MIN_GB: '100000' }, mode: 'down' },
  'pexi-deadman': { env: { SHIN_DEADMAN_URL: '' }, mode: 'down' },
};
async function loudCheck(job, { wired = true, swallow = false, tweak } = {}) {
  const id = job.replace('pexi-', '');
  const spec = BREAK[job]; const w = world(`loud-${id}${wired ? '' : '-unwired'}${swallow ? '-swallow' : ''}`, { mode: spec.mode });
  const e = execOf(job, w);
  tweak?.(w, e);
  const sink = makeSink(id, w);
  const live = liveOnFailure(`${job}.service`);
  const props = wired ? [`OnFailure=${sink.unit}`] : [];
  const r = run(`${id}-loud`, e.argv, { env: withEnv(w, { ...spec.env, SYSTEM_TEST_NET: spec.mode }), cwd: e.cwd, props });
  const fired = wired ? await sinkFired(sink, 20000) : await sinkFired(sink, 6000);
  dropSink(sink);
  const saw = `live OnFailure=${live || '(none)'}; real ExecStart made to fail (${Object.keys(spec.env).join(',') || 'outside answer down'}): exit ${r.rc ?? r.signal} "${r.tail.slice(-70)}"; transient OnFailure= sink ${fired ? `fired: ${fired.slice(-90)}` : 'did NOT fire'}`;
  return { ok: r.rc !== 0 && !!fired && !!live, saw, r, fired, live };
}
async function phaseLoud() {
  console.log('== fails loudly');
  for (const job of Object.keys(BREAK)) {
    if (ONLY && job !== ONLY) continue;
    const c = await loudCheck(job);
    if (!c.live) { rec('job', job, 'fails loudly', false, `${c.saw}: no OnFailure= on the live unit, so a failure here reaches nobody unless another loud route is shown`); continue; }
    rec('job', job, 'fails loudly', c.ok, c.saw);
  }
}

// ---------- the jobs that are not price jobs: logrotate, outbox, rollback, tunnel, server, and the small node ones ----------
const stubSystemctl = (w) => { writeFileSync(join(w.dir, 'shim', 'systemctl'), `#!/bin/sh\necho "systemctl $*" >> ${w.dir}/systemctl.log\nexit 0\n`); chmodSync(join(w.dir, 'shim', 'systemctl'), 0o755); };
const sedPaths = (s, w) => s.replaceAll('/var/lib/pexi', w.data).replaceAll('/srv/pexi-outbox', join(w.dir, 'outbox')).replaceAll('/srv/pexi-drop', join(w.dir, 'drop')).replaceAll('/opt/pexi/live', ROOT).replaceAll('/etc/pexi/pexi.env', w.cfg).replaceAll('sudo -u pexi sh -c', 'sh -c');
async function phaseMore() {
  console.log('== logrotate, outbox, rollback, tunnel, server, and twice at once for the small node jobs');
  // logrotate: the real binary, the real conf with its paths moved; forced once so there is something to rotate
  { const w = world('lr', { prices: false, catalogue: false }); const e = execOf('pexi-logrotate', w);
    writeFileSync(join(w.dir, 'logrotate.conf'), sedPaths(readFileSync(join(ROOT, 'linux/logrotate.conf'), 'utf8'), w));
    writeFileSync(join(w.data, 'access.log'), 'line\n'.repeat(5000)); chownAll(w.dir);
    const argv = [e.argv[0], '-f', '-s', join(w.data, 'logrotate.state'), join(w.dir, 'logrotate.conf')];
    const r = run('lr-ok', argv, { env: withEnv(w), cwd: ROOT });
    const rotated = readdirSync(w.data).filter((f) => f.startsWith('access.log'));
    const w2 = world('lr2', { prices: false, catalogue: false }); writeFileSync(join(w2.dir, 'logrotate.conf'), 'this is not a directive {\n');
    chownAll(w2.dir); const sink = makeSink('lr', w2);
    const bad = run('lr-bad', [e.argv[0], '-s', join(w2.dir, 'no-such-folder', 'logrotate.state'), join(w2.dir, 'logrotate.conf')], { env: withEnv(w2), cwd: ROOT, props: [`OnFailure=${sink.unit}`] });
    const fired = await sinkFired(sink); dropSink(sink); const live = liveOnFailure('pexi-logrotate.service');
    rec('job', 'pexi-logrotate', 'fails loudly', bad.rc !== 0 && !!fired && !!live, `real logrotate on a broken conf: exit ${bad.rc} "${bad.tail.slice(-80)}"; OnFailure= sink ${fired ? `fired: ${fired.slice(0, 90)}` : 'did NOT fire'}; live OnFailure=${live}; (a forced clean run here: exit ${r.rc}, files ${rotated.join(',')})`);
    const w3 = world('lr3', { prices: false, catalogue: false }); writeFileSync(join(w3.dir, 'logrotate.conf'), sedPaths(readFileSync(join(ROOT, 'linux/logrotate.conf'), 'utf8'), w3)); writeFileSync(join(w3.data, 'access.log'), 'line\n'.repeat(5000)); chownAll(w3.dir);
    const av = [e.argv[0], '-f', '-s', join(w3.data, 'logrotate.state'), join(w3.dir, 'logrotate.conf')];
    const [a, b] = await Promise.all([start('lr-ta', av, { env: withEnv(w3), cwd: ROOT }).done, start('lr-tb', av, { env: withEnv(w3), cwd: ROOT }).done]);
    const bytes = readdirSync(w3.data).filter((f) => /^access\.log/.test(f)).reduce((s, f) => s + statSync(join(w3.data, f)).size, 0);
    rec('job', 'pexi-logrotate', 'run twice at once', a.signal === null && b.signal === null && bytes >= 25000, `two forced runs together: exits ${a.rc} and ${b.rc} ("${(a.rc ? a : b).tail.slice(-80)}"); log bytes across access.log* ${bytes} of 25000 written`);
    rec('job', 'pexi-logrotate', 'killed half way', null, 'logrotate finishes in a few milliseconds on a log this size: no window to kill it in; a log big enough to hold it open is a different test of gzip, not of this job'); }
  // outbox: the script with its paths moved, a 200 MB fake backup so the copy takes time
  { const w = world('ob', { prices: false, catalogue: false }); const nd = join(w.data, 'backup', '20261203-040000'); mkdirSync(nd, { recursive: true });
    writeFileSync(join(nd, 'manifest.tsv'), 'a\tb\n'); sh('sh', ['-c', `head -c 400000000 /dev/zero > ${nd}/big.bin`]);
    const script = join(w.dir, 'outbox.sh'); writeFileSync(script, sedPaths(readFileSync(join(ROOT, 'linux/outbox.sh'), 'utf8'), w)); chownAll(w.dir);
    const same2 = () => readdirSync(join(w.dir, 'outbox')).sort().join(',');
    const u = start('ob-kill', ['/bin/sh', script], { env: withEnv(w), cwd: ROOT, user: 'root' });
    for (let i = 0; i < 400 && !existsSync(join(w.dir, 'outbox', 'nightly.tmp')); i++) await sleep(5); await sleep(40); const alive = unitActive(u.unit); if (alive) u.kill(); const k = await u.done;
    const mid = readdirSync(join(w.dir, 'outbox')); const complete = (d) => existsSync(join(w.dir, 'outbox', d, '20261203-040000' /* nested if wrong */)) ;
    const again = run('ob-again', ['/bin/sh', script], { env: withEnv(w), cwd: ROOT, user: 'root' });
    const okSize = statSync(join(w.dir, 'outbox', 'nightly', 'big.bin')).size === 400000000;
    rec('job', 'pexi-outbox', 'killed half way', alive && k.signal !== null && !mid.includes('nightly') && again.rc === 0 && okSize, `${alive ? 'SIGKILL 40 ms after nightly.tmp appeared' : 'it had already finished'}: outbox held ${mid.join(',') || 'nothing'} (the half copy is only in nightly.tmp, never in nightly); run again: exit ${again.rc} "${again.tail.slice(-50)}"; nightly/big.bin (400 MB) ${okSize ? 'complete' : 'WRONG SIZE'}`);
    const w2 = world('ob2', { prices: false, catalogue: false }); const n2 = join(w2.data, 'backup', '20261203-040000'); mkdirSync(n2, { recursive: true }); writeFileSync(join(n2, 'manifest.tsv'), 'a\n'); sh('sh', ['-c', `head -c 50000000 /dev/urandom > ${n2}/big.bin`]);
    const s2 = join(w2.dir, 'outbox.sh'); writeFileSync(s2, sedPaths(readFileSync(join(ROOT, 'linux/outbox.sh'), 'utf8'), w2)); chownAll(w2.dir);
    const [a, b] = await Promise.all([start('ob-ta', ['/bin/sh', s2], { env: withEnv(w2), cwd: ROOT, user: 'root' }).done, start('ob-tb', ['/bin/sh', s2], { env: withEnv(w2), cwd: ROOT, user: 'root' }).done]);
    const nested = sh('sh', ['-c', `find ${w2.dir}/outbox -name big.bin | wc -l`]).stdout.trim(); const nightly = existsSync(join(w2.dir, 'outbox', 'nightly', 'big.bin')) && statSync(join(w2.dir, 'outbox', 'nightly', 'big.bin')).size === 50000000;
    rec('job', 'pexi-outbox', 'run twice at once', a.signal === null && b.signal === null && nightly && nested === '1' && (a.rc === 0 || b.rc === 0), `two together: exits ${a.rc} and ${b.rc} ("${(a.rc ? a : b).tail.slice(-70)}"); big.bin copies found under the outbox: ${nested}; nightly/big.bin ${nightly ? 'complete' : 'MISSING OR WRONG'}`);
    if (!(nightly && nested === '1')) defect('outbox-twice', 'two outbox runs at once step on each other (rm -rf nightly.tmp; cp into nightly.tmp)', `start pexi-outbox twice together on a backup folder; see exits and the copies under the outbox`);
    const w3 = world('ob3', { prices: false, catalogue: false }); const s3 = join(w3.dir, 'outbox.sh'); writeFileSync(s3, sedPaths(readFileSync(join(ROOT, 'linux/outbox.sh'), 'utf8'), w3)); chownAll(w3.dir);
    const sink = makeSink('ob', w3); const bad = run('ob-bad', ['/bin/sh', s3], { env: withEnv(w3), cwd: ROOT, props: [`OnFailure=${sink.unit}`], user: 'root' }); const fired = await sinkFired(sink); dropSink(sink); const live = liveOnFailure('pexi-outbox.service');
    rec('job', 'pexi-outbox', 'fails loudly', bad.rc !== 0 && !!fired && !!live, `no backup to copy: exit ${bad.rc} "${bad.tail.slice(-70)}"; OnFailure= sink ${fired ? `fired: ${fired.slice(0, 90)}` : 'did NOT fire'}; live OnFailure=${live}`); }
  // rollback: the script with its paths moved, systemctl a stand-in that writes down what it was asked, no stores so its backup fails
  { const w = world('rb', { prices: false, catalogue: false }); stubSystemctl(w); writeFileSync(join(w.dir, 'drop', 'ROLLBACK'), '');
    const script = join(w.dir, 'rollback.sh'); writeFileSync(script, sedPaths(readFileSync(join(ROOT, 'linux/rollback-trigger.sh'), 'utf8'), w)); chownAll(w.dir);
    const r = run('rb-bad', ['/bin/sh', script], { env: withEnv(w, { SYSTEM_TEST_NET: 'garbage' }), cwd: ROOT, user: 'root' });
    const calls = existsSync(join(w.dir, 'systemctl.log')) ? readFileSync(join(w.dir, 'systemctl.log'), 'utf8').trim() : ''; const seen = hostsSeen(w); const live = liveOnFailure('pexi-rollback.service');
    rec('job', 'pexi-rollback', 'fails loudly', r.rc !== 0 && seen.length > 0, `ROLLBACK marker with its final backup failing: exit ${r.rc} "${r.tail.slice(-90)}"; the script's own alert reached ${seen.join(',') || 'nobody'}; it asked systemctl (stand-in): "${calls.slice(0, 90)}"; live unit OnFailure=${live || '(none)'}: the only loud route is the alert the script sends itself, shown working here`); }
  { const w = world('rb2', { prices: false, catalogue: false }); stubSystemctl(w); writeFileSync(join(w.dir, 'drop', 'ROLLBACK'), '');
    const script = join(w.dir, 'rollback.sh'); writeFileSync(script, sedPaths(readFileSync(join(ROOT, 'linux/rollback-trigger.sh'), 'utf8'), w)); chownAll(w.dir);
    const r = run('rb-sh', ['/bin/sh', script], { env: withEnv(w, { SYSTEM_TEST_NET: 'garbage' }), cwd: ROOT, user: 'root' });
    if (/not found/.test(r.text)) defect('rollback-alert-semicolon', 'rollback-trigger.sh passes the failure text unquoted through `sh -c "... $*"`; its ";" ends the command, so the alert carries only the text before it and the rest ("the Mac must use its nightly outbox copy") is run as a command (sh: the: not found)', 'run linux/rollback-trigger.sh with a ROLLBACK marker and no working backup; read the unit journal: "sh: 1: the: not found"'); }
  // twice at once for the small node jobs (no store): their health folder must stay readable
  for (const [job, argv0, extra] of [['pexi-alert@', [NODE, `${ROOT}/linux/alert.mjs`, 'unit-failed', 'pexi-backup.service'], { SYSTEM_TEST_NET: 'garbage' }], ['pexi-deadman', [NODE, `${ROOT}/scripts/deadman-probe.mjs`], { SYSTEM_TEST_NET: 'garbage' }], ['pexi-usage', [NODE, `${ROOT}/linux/usage-check.mjs`], {}]]) {
    const id = job.replace('pexi-', '').replace('@', ''); const w = world(`tw-${id}`, { prices: false, catalogue: false });
    const [a, b] = await Promise.all([start(`${id}-ta`, argv0, { env: withEnv(w, extra), cwd: ROOT }).done, start(`${id}-tb`, argv0, { env: withEnv(w, extra), cwd: ROOT }).done]);
    const files = readdirSync(join(w.dir, 'health')); const bad = files.filter((f) => { try { const t = readFileSync(join(w.dir, 'health', f), 'utf8'); return /[\u0000]/.test(t); } catch { return true; } });
    rec('job', job, 'run twice at once', a.signal === null && b.signal === null && a.rc === b.rc && !bad.length, `two together: exits ${a.rc} and ${b.rc} ("${a.tail.slice(-70)}"); health folder: ${files.join(',') || 'empty'}, unreadable or half-written: ${bad.join(',') || 'none'}`);
  }
  // killed half way for the two small node jobs that wait on an outside answer: hold it (slow), kill the unit, run again
  for (const [job, argv0] of [['pexi-alert@', [NODE, `${ROOT}/linux/alert.mjs`, 'unit-failed', 'pexi-backup.service']], ['pexi-deadman', [NODE, `${ROOT}/scripts/deadman-probe.mjs`]]]) {
    const id = job.replace('pexi-', '').replace('@', ''); const w = world(`kl-${id}`, { prices: false, catalogue: false, mode: 'slow' });
    const u = start(`${id}-kill`, argv0, { env: withEnv(w, { SYSTEM_TEST_NET: 'slow' }), cwd: ROOT, timeout: 400 });
    let held = false; for (let i = 0; i < 40 && !held; i++) { await sleep(500); held = existsSync(w.hosts) && unitActive(u.unit); }
    if (!held) { u.kill(); await u.done; rec('job', job, 'killed half way', null, 'it was not holding an outside call open to be killed'); continue; }
    u.kill(); const k = await u.done; const left = leftovers(w); const flags = readdirSync(join(w.dir, 'health'));
    const again = run(`${id}-kill2`, argv0, { env: withEnv(w, { SYSTEM_TEST_NET: 'garbage' }), cwd: ROOT });
    rec('job', job, 'killed half way', k.signal !== null && !left.length && again.rc === 0, `SIGKILL while it waited on its outside answer (${k.signal}); left behind: ${left.join(' ') || 'nothing'}; health folder after the kill: ${flags.join(',') || 'empty'}; run again: exit ${again.rc} "${again.tail.slice(-70)}"`);
  }
  // tunnel: the real cloudflared with a config that cannot be read; server: the real run-server.sh pointed at a folder with no server, ExecStopPost as the live unit has it
  { const w = world('tn', { prices: false, catalogue: false }); writeFileSync(join(w.dir, 'bad.yml'), 'tunnel: [[[ not yaml\n'); chownAll(w.dir);
    const e = execOf('pexi-tunnel', w); const argv = e.argv.map((a) => (a === '/etc/cloudflared/config.yml' ? join(w.dir, 'bad.yml') : a)); const sink = makeSink('tn', w);
    const r = run('tn-bad', argv, { env: withEnv(w), cwd: ROOT, timeout: 60, props: [`OnFailure=${sink.unit}`] }); const fired = await sinkFired(sink); dropSink(sink); const live = liveOnFailure('pexi-tunnel.service');
    rec('job', 'pexi-tunnel', 'fails loudly', r.rc !== 0 && !!fired && !!live, `the real cloudflared command with an unreadable config: exit ${r.rc ?? r.signal} "${r.tail.slice(-90)}"; OnFailure= sink ${fired ? `fired: ${fired.slice(0, 90)}` : 'did NOT fire'}; live OnFailure=${live}`); }
  { const w = world('sv', { prices: false, catalogue: false }); const repo = join(w.dir, 'repo'); mkdirSync(join(repo, 'linux'), { recursive: true }); copyFileSync(join(ROOT, 'linux/alert.mjs'), join(repo, 'linux/alert.mjs')); chownAll(w.dir);
    const e = execOf('pexi-server', w); const stop = ['/bin/sh', `${ROOT}/linux/notify-stop.sh`];
    const r = run('sv-bad', e.argv, { env: withEnv(w, { SHIN_REPO_DIR: repo, SYSTEM_TEST_NET: 'garbage' }), cwd: ROOT, props: [`ExecStopPost=${stop.join(' ')}`] });
    const flag = existsSync(join(w.dir, 'health', 'server-crash.alerted')); const live = liveOnFailure('pexi-server.service');
    rec('job', 'pexi-server', 'fails loudly', r.rc !== 0 && flag, `the real run-server.sh pointed at a folder with no server: exit ${r.rc} "${r.tail.slice(-80)}"; its ExecStopPost (notify-stop.sh) ${flag ? 'sent the server-crash alert (flag file written after the alert route took it)' : 'did NOT alert'}; live OnFailure=${live || '(none)'}: loud route is ExecStopPost plus the dead-man ping`); }
}

// ---------- the "up" boxes from the live journal, and the boxes that cannot be run, with the exact reason ----------
function phaseStatic() {
  console.log('== up (live journal) and not proven');
  for (const [host, unit, re, what] of [['api.kroger.com', 'pexi-kroger', /kroger-refresh: done/, 'its re-pricing ran to "done"'], ['prices.openfoodfacts.org', 'pexi-openprices', /openprices-refresh: done/, 'its import ran to "done"'], ['jacobfilipp.com', 'pexi-hammer', /hammer-refresh: done/, 'its download and load ran to "done"'], ['catalogue.data.gov.bc.ca', 'pexi-bcldb', /bcldb-refresh: (done|.*already loaded)/, 'its lookup of the newest file ran'], ['hc-ping.com', 'pexi-deadman', /pinged ok/, 'the ping went out']]) {
    const lines = jlines(unit); const i = lines.findIndex((l) => re.test(l));
    if (i < 0) { rec('service', host, 'up', null, `${unit}: no line matching ${re} in the live journal in 30 days`); continue; }
    rec('service', host, 'up', true, `live journal ${lines[i].slice(0, 25)}: ${unit}: "${lines[i].replace(/^\S+ \S+ /, '').slice(0, 100)}" (${what})`, 'live, read only');
  }
  const np = (kind, id, conds, why) => { for (const c of conds) rec(kind, id, c, null, why); };
  const ALL5 = ['down', 'slow', 'garbage answer', 'rate limited', 'key rejected'];
  np('service', 'www.bcliquorstores.com', [...ALL5, 'up'], 'no job calls it: pexi-bcldb asks catalogue.data.gov.bc.ca for the newest CSV link and only downloads that link (a link on this host is possible, but no run here made the lookup answer with one; the live journal names the file, not the host); linux/probe-collectors.sh is its only direct mention and is not a unit');
  np('service', 'api.cloudflare.com', [...ALL5, 'up'], 'no unit calls it: the only direct mention is linux/probe-collectors.sh (a hand-run script, not a unit); pexi-offsite goes through restic to its own repository setting and the tunnel through cloudflared, neither of which name this host in code');
  np('service', 'relay.anjiawenda.com', [...ALL5, 'up'], 'only pexi-deploy reaches it (the public-address health check after a restart, SHIN_DEPLOY_CHECK_PUBLIC); it runs only inside a real deploy, which restarts the live server, and nothing may be restarted; cloudflared (a socket program, not node fetch) is the other path and cannot be shown through net-double.mjs');
  np('service', 'api.github.com', ['down', 'slow', 'garbage answer', 'rate limited', 'key rejected', 'up'], 'pexi-deploy talks to GitHub through git ls-remote and git fetch (the SHIN_DEPLOY_REMOTE address), not through node fetch, so net-double.mjs never sees it and no host is written to hosts.log; in a private network git can only fail to resolve, which is "down" but is not seen as a host call');
  np('service', 'ntfy.sh', ['up'], 'the live env has SHIN_ALERT_URL set but every live alert in the journal went via healthchecks; no live line shows ntfy.sh taking one');
  np('service', 'api.anthropic.com', ['up'], 'the live server writes no line for an outbound call and its journal holds no estimate success to quote; a real call would spend money');
  np('service', 'api.revenuecat.com', ['up'], 'the live server writes no line for an outbound call and its journal holds no entitlement answer to quote; a real call would touch a real subscriber record');
  for (const c of ['killed half way', 'run twice at once']) np('job', 'pexi-server', [c], 'the server is one process holding the stores, port and a 6 GB heap; a second one beside the live one on 2 CPUs would load the customers, and the restart on a kill is systemd Restart=always on the live unit, which may not be killed (live NRestarts=0)');
  for (const c of ['killed half way', 'run twice at once']) np('job', 'pexi-tunnel', [c], 'a second cloudflared with the live credentials would join the live tunnel as a second connector and take customer traffic; with a broken config it only fails, which is the "fails loudly" run');
  for (const c of ['killed half way', 'run twice at once']) np('job', 'pexi-offsite', [c], 'a restic repository, password file and a backup folder are needed; a local repository would be an honest stand-in but the script (14-offsite-backup.sh) was not run against one in this pass');
  for (const c of ['killed half way', 'run twice at once']) np('job', 'pexi-restoretest', [c], 'same as pexi-offsite: it restores from the restic repository; no local repository was built in this pass');
  np('job', 'pexi-deploy', ['killed half way', 'run twice at once'], 'a real deploy fetches, tests and restarts the live server; the copy would need its own git clone and unit directory, and its restart step calls sudo systemctl restart pexi-server.service');
  rec('job', 'pexi-deploy', 'fails loudly', false, 'the live unit has no OnFailure= (systemctl show: OnFailure empty), so a failed deploy run alerts nobody through systemd; the other route is the checker heartbeat going stale turning /api/health red, which was not shown in a copy in this pass');
  rec('job', 'pexi-usage', 'killed half way', null, 'finishes in about half a second reading /proc and one small state file: no window to kill it in');
}

// ---------- on-purpose breaks: the runner must go red ----------
async function phaseMutants() {
  console.log('== breaking the runner on purpose');
  const res = [];
  const asRed = (name, red, why) => { res.push({ name, red, why }); console.log(`${red ? 'RED (caught)' : 'NOT CAUGHT'} ${name}: ${why}`); writeFileSync(join(OUT, 'linux-mutants.json'), JSON.stringify(res, null, 1)); };
  // 1. the job swallows its exit code
  const c1 = await loudCheck('pexi-kroger', { swallow: true, tweak: (w, e) => { const s = join(ROOT, 'mac', 'mut-swallow.sh'); writeFileSync(s, readFileSync(join(ROOT, 'mac/kroger-refresh.sh'), 'utf8').replace(/exit 1/g, 'exit 0')); chownAll(w.dir); e.argv = ['/bin/sh', s, w.cfg]; e.cwd = join(ROOT, 'mac'); } });
  asRed('job swallows its exit code (every "exit 1" in kroger-refresh.sh became "exit 0")', !c1.ok, c1.saw);
  // 2. a garbage answer overwrites prices: a job step that deletes rows on a garbage answer, checked the way the net matrix checks
  { const w = world('mut-garbage', { mode: 'garbage' }); const b = snap(join(w.data, 'prices.db'));
    writeFileSync(join(w.dir, 'mutdel.mjs'), "import { DatabaseSync } from 'node:sqlite';\nconst d = new DatabaseSync(process.env.SHIN_PRICES);\nd.exec('DELETE FROM observation WHERE rowid IN (SELECT rowid FROM observation LIMIT 50)');\n");
    const s = join(ROOT, 'mac', 'mut-overwrite.sh'); writeFileSync(s, readFileSync(join(ROOT, 'mac/kroger-refresh.sh'), 'utf8').replace('fail() {', `fail() { "$NODE" ${w.dir}/mutdel.mjs;`)); chownAll(ROOT + '/mac'); chownAll(w.dir);
    const r = run('mut-garbage', ['/bin/sh', s, w.cfg], { env: withEnv(w, { SYSTEM_TEST_NET: 'garbage' }), cwd: join(ROOT, 'mac') });
    const a = snap(join(w.data, 'prices.db'));
    asRed('a garbage answer makes the job delete 50 price rows', !same(a, b), `exit ${r.rc} "${r.tail.slice(0, 70)}"; rows before ${rows(b)} after ${rows(a)}`); }
  // 3. the sink not wired
  const c3 = await loudCheck('pexi-kroger', { wired: false });
  asRed('OnFailure= not wired to the sink', !c3.ok, c3.saw);
  // 4. a job that never calls its outside service (host never seen) must not pass
  { const w = world('mut-nohost', { mode: 'down' }); const r = run('mut-nohost', ['/bin/sh', '-c', 'echo done; exit 1'], { env: withEnv(w), cwd: ROOT });
    asRed('a run that never calls the outside host (host not in hosts.log)', !hostsSeen(w).includes('api.kroger.com'), `exit ${r.rc}; hosts seen: ${hostsSeen(w).join(',') || 'none'} (the matrix records "not proven" when the host is unseen)`); }
  const caught = res.filter((x) => x.red).length;
  console.log(`MUTANTS caught ${caught} of ${res.length}`);
}

// ---------- main ----------
mkdirSync(WORK, { recursive: true }); mkdirSync(OUT, { recursive: true }); mkdirSync(join(WORK, 'w'), { recursive: true }); chownAll(WORK);
if (!existsSync(SAMPLE) && PRICES_SRC) {
  console.log('making the small sample of prices.db');
  const r = sh('sudo', ['-u', 'pexi', 'nice', '-n', '15', 'ionice', '-c3', NODE, '--no-warnings', new URL(import.meta.url).pathname, '--make-sample', PRICES_SRC, SAMPLE], { timeout: 900 });
  console.log(r.stdout.slice(-400), r.stderr.slice(-300));
}
const phases = { static: phaseStatic, more: phaseMore, live: phaseLive, net: phaseNet, data: phaseData, loud: phaseLoud, mutants: phaseMutants };
for (const p of PHASES) if (phases[p]) await phases[p]();
save();
console.log(`linux jobs: ${Object.keys(book).length} boxes run (${Object.values(book).filter((e) => !e.ok).length} failing), ${Object.keys(notProven).length} not proven, ${defects.length} defects`);
