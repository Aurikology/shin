#!/usr/bin/env node
/**
 * Second pass of the Linux job boxes, run ON THE SERVER as root over a copy of the repo (never a live unit, /opt/pexi, /srv, /var/lib/pexi).
 *   node run-jobs-linux2.mjs --root COPY --work WORK --out OUT --phase load,small [--only name]
 * Why a second pass: the first one killed the price loaders while they waited on the network, before any write. Here the outside world
 * (valid-double.mjs, valid-curl-shim.sh) answers WITH VALID DATA, so the loader is writing when it is killed: proven by row counts that
 * grew between two looks and a -wal file beside the store. Units: systemd-run --collect, user pexi, CPUWeight=20, MemoryMax=2G, PrivateNetwork=yes.
 */
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const arg = (n, d = '') => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = arg('root'); const WORK = arg('work'); const OUT = arg('out', WORK); const COMMIT = '7ca9941';
const MUT = arg('mutdir'); const KP = MUT ? 'MUTANT:' : '';
const PHASES = arg('phase', 'load').split(','); const ONLY = arg('only');
const NODE = '/usr/local/bin/node'; const DOUBLE = `file://${ROOT}/scripts/system-test/valid-double.mjs`;
const SAMPLE = join(WORK, '../work/sample-prices.db');

const load = (f, d) => { try { return JSON.parse(readFileSync(join(OUT, f), 'utf8')); } catch { return d; } };
const book = load('evidence-linux2.json', {}); const np = load('linux-not-proven2.json', {});
const save = () => { writeFileSync(join(OUT, 'evidence-linux2.json'), JSON.stringify(book, null, 1)); writeFileSync(join(OUT, 'linux-not-proven2.json'), JSON.stringify(np, null, 1)); };
function rec(key0, ok, saw, how = 'full copy of the server', commit = COMMIT) {
  const key = KP + key0;
  if (ok === null) { np[key] = saw; delete book[key]; console.log(`NOT PROVEN ${key}: ${saw.slice(0, 160)}`); save(); return; }
  delete np[key]; book[key] = { how, commit, ok, saw: saw.slice(0, 600), at: new Date().toISOString() };
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${key} | ${saw.slice(0, 300)}`); save();
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (c, a, o = {}) => spawnSync(c, a, { encoding: 'utf8', maxBuffer: 50e6, ...o, timeout: (o.timeout ?? 120) * 1000 });

// ---- one transient unit
let seq = 0; const stamp = String(Date.now()).slice(-5);
function unitArgs(name, argv, { env = {}, cwd = ROOT, timeout = 600, user = 'pexi' } = {}) {
  const unit = `pexi-jobtest2-${name}-${stamp}${++seq}`;
  const a = ['--collect', `--unit=${unit}`, '-p', `User=${user}`, '-p', 'CPUWeight=20', '-p', 'MemoryMax=2G', '-p', 'PrivateNetwork=yes', '-p', `RuntimeMaxSec=${timeout}`, '-p', `WorkingDirectory=${cwd}`];
  for (const [k, v] of Object.entries(env)) a.push('-E', `${k}=${v}`);
  return { unit, args: [...a, '--', ...argv] };
}
const parse = (text, status) => {
  const m = /Main processes terminated with: code=(\w+)\/status=(\S+)/.exec(text);
  const noise = /^(Running as unit|Finished with result|Main processes terminated|Service runtime|CPU time consumed|Memory peak|Memory swap|IO bytes|IP traffic|Control process|Failed to|Job for)/;
  const tail = text.split('\n').filter((l) => l.trim() && !noise.test(l)).slice(-3).join(' | ').slice(0, 220);
  const killed = m && m[1] === 'killed';
  return { rc: killed ? null : m ? Number(m[2].split('/')[0]) : status, signal: killed ? m[2] : null, tail, text };
};
function start(name, argv, o = {}) {
  const { unit, args } = unitArgs(name, argv, o); const t0 = Date.now();
  const c = spawn('systemd-run', ['--wait', '--pipe', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  let text = ''; c.stdout.on('data', (d) => { text += d; }); c.stderr.on('data', (d) => { text += d; });
  const done = new Promise((res) => c.on('close', (code) => res({ unit, wall: Date.now() - t0, ...parse(text, code) })));
  return { unit, done, kill: () => sh('systemctl', ['kill', '-s', 'KILL', unit]) };
}
const run = (name, argv, o) => start(name, argv, o).done;
const chownAll = (p) => sh('chown', ['-R', 'pexi:pexi', p]);

// ---- stores
const q = (path, sql) => { const db = new DatabaseSync(path, { readOnly: true }); try { return db.prepare(sql).get(); } finally { db.close(); } };
const counts = (path, seller) => { try { return { obs: q(path, `SELECT count(*) c FROM observation WHERE seller='${seller}'`).c, log: q(path, `SELECT count(*) c FROM observation_log WHERE seller='${seller}'`).c, all: q(path, 'SELECT count(*) c FROM observation').c }; } catch (e) { return { obs: -1, log: -1, all: -1, err: String(e.message) }; } };
const quick = (path) => { try { return q(path, 'PRAGMA quick_check').quick_check; } catch (e) { return `error ${e.message}`; } };
const halfRows = (path) => { try { return q(path, "SELECT count(*) c FROM observation WHERE price_cents IS NULL OR seller_sku IS NULL OR seller IS NULL OR seen_on IS NULL").c; } catch { return -1; } };

const CSV_ROWS = Number(arg('csvrows', 12000));
function world(name) {
  const dir = join(WORK, 'w2', name); rmSync(dir, { recursive: true, force: true });
  for (const d of ['data', 'health', 'state', 'logs', 'home', 'tmp', 'bcldb', 'shim']) mkdirSync(join(dir, d), { recursive: true });
  const data = join(dir, 'data'); copyFileSync(SAMPLE, join(data, 'prices.db'));
  const c = new DatabaseSync(join(data, 'catalogue.db')); c.exec("CREATE TABLE product (code TEXT PRIMARY KEY, name TEXT); INSERT INTO product VALUES ('0000000000000', 'made up')"); c.close();
  let s = 'PRODUCT_BASE_UPC_NO,PRODUCT_SKU_NO,PRODUCT_LONG_NAME,PRODUCT_PRICE\n';
  for (let i = 0; i < CSV_ROWS; i++) s += `${990000000000 + i * 7},SKU${i},Made up wine ${i},${5 + (i % 90)}.99\n`;
  writeFileSync(join(dir, 'made-up.csv'), s);
  copyFileSync(join(ROOT, 'scripts/system-test/valid-curl-shim.sh'), join(dir, 'shim', 'curl')); chmodSync(join(dir, 'shim', 'curl'), 0o755);
  const env = {
    SHIN_DATA_DIR: data, SHIN_PRICES: join(data, 'prices.db'), SHIN_CATALOGUE: join(data, 'catalogue.db'), SHIN_HEALTH_DIR: join(dir, 'health'), SHIN_HEALTH_MAIL: 'off',
    SHIN_LOG_DIR: join(dir, 'logs'), SHIN_BCLDB_DIR: join(dir, 'bcldb'), TMPDIR: join(dir, 'tmp'), HOME: join(dir, 'home'), KROGER_CLIENT_ID: 'fake-id', KROGER_CLIENT_SECRET: 'fake-secret',
    NODE_BIN: NODE, NODE_NO_WARNINGS: '1', VD_LOG: join(dir, 'hosts.log'), VD_CSV: join(dir, 'made-up.csv'), VD_MODE: 'ok', VD_OP_PAGES: '60', PATH: `${join(dir, 'shim')}:/usr/local/bin:/usr/bin:/bin`,
    SHIN_DEADMAN_URL: 'https://hc-ping.com/00000000-fake', SHIN_HC_PING_KEY: 'fakekey0123',
  };
  const cfg = join(dir, 'pexi.env'); env.SHIN_CONFIG_FILE = cfg; writeFileSync(cfg, Object.entries(env).map(([k, v]) => `${k}=${v}\n`).join(''));
  chownAll(dir);
  return { dir, env: { ...env, NODE_OPTIONS: `--import ${DOUBLE}` }, cfg, db: join(data, 'prices.db'), hosts: join(dir, 'hosts.log') };
}
const JOBS = {
  'pexi-bcldb': { seller: 'bcldb', script: 'mac/bcldb-refresh.sh', host: 'catalogue.data.gov.bc.ca' },
  'pexi-openprices': { seller: 'openprices', script: 'mac/openprices-refresh.sh', host: 'prices.openfoodfacts.org' },
  'pexi-kroger': { seller: 'Kroger', script: 'mac/kroger-refresh.sh', host: 'api.kroger.com' },
};
const argvOf = (j, w) => ['/bin/sh', join(ROOT, JOBS[j].script), w.cfg];

async function phaseLoad() {
  for (const job of Object.keys(JOBS)) {
    if (ONLY && job !== ONLY) continue;
    const J = JOBS[job]; const id = job.replace('pexi-', '');
    // reference: one clean run alone
    const wr = world(`${id}-ref`); const b = counts(wr.db, J.seller); const t0 = Date.now();
    const ref = await run(`${id}-ref`, argvOf(job, wr), { env: wr.env });
    const r = counts(wr.db, J.seller); const refRows = r.obs - b.obs; const refMs = Date.now() - t0;
    console.log(`reference ${job}: exit ${ref.rc} in ${Math.round(refMs / 1000)} s, rows ${b.obs}->${r.obs}, log ${b.log}->${r.log}; "${ref.tail.slice(0, 120)}"`);
    if (ref.rc !== 0 || refRows <= 0) { for (const c of ['killed half way', 'run twice at once']) rec(`job:${job}:${c}`, null, `the double did not give a clean valid run (exit ${ref.rc}, new rows ${refRows}: "${ref.tail.slice(0, 150)}"); the reference run has to write rows first`); continue; }
    // killed while writing
    const w = world(`${id}-kill`); const base = counts(w.db, J.seller); const u = start(`${id}-kill`, argvOf(job, w), { env: w.env });
    let c1 = null; let c2 = null; let wal = false; let grew = false;
    for (let i = 0; i < 1200 && !grew; i++) {
      await sleep(250); const c = counts(w.db, J.seller);
      if (c.obs > base.obs) { if (!c1) c1 = { ...c, at: Date.now() }; else if (c.obs > c1.obs && Date.now() - c1.at >= 1000) { c2 = c; grew = true; } }
    }
    wal = existsSync(`${w.db}-wal`);
    if (!grew) { u.kill(); await u.done; rec(`job:${job}:killed half way`, null, `rows never grew between two looks (first ${c1?.obs}, base ${base.obs}); not killed mid-write`); }
    else {
      u.kill(); const k = await u.done; await sleep(500);
      const mid = counts(w.db, J.seller); const qc = quick(w.db); const half = halfRows(w.db);
      const dObs = mid.obs - base.obs; const dLog = mid.log - base.log;
      const again = await run(`${id}-kill2`, argvOf(job, w), { env: w.env }); const fin = counts(w.db, J.seller); const qc2 = quick(w.db);
      const ok = k.signal !== null && wal && grew && mid.obs < b.obs + refRows && qc === 'ok' && half === 0 && dObs === dLog && again.rc === 0 && qc2 === 'ok' && fin.obs - base.obs === refRows;
      rec(`job:${job}:killed half way`, ok, `SIGKILL (${k.signal}) while writing: rows grew ${c1.obs}->${c2.obs} in ${((Date.now() - c1.at) / 1000).toFixed(1)} s before the kill, -wal present ${wal}; after kill +${dObs} of ${refRows} rows, log +${dLog}, quick_check ${qc}, half rows ${half}; rerun exit ${again.rc} "${again.tail.slice(0, 60)}", rows +${fin.obs - base.obs} (clean run alone +${refRows}), quick_check ${qc2}`);
    }
    // twice at once, same store
    const w2 = world(`${id}-twice`); const b2 = counts(w2.db, J.seller);
    const [a, c] = await Promise.all([run(`${id}-ta`, argvOf(job, w2), { env: w2.env }), run(`${id}-tb`, argvOf(job, w2), { env: w2.env })]);
    const f2 = counts(w2.db, J.seller); const qc3 = quick(w2.db); const refused = [a, c].filter((x) => x.rc !== 0);
    const ok2 = qc3 === 'ok' && f2.obs - b2.obs === refRows && refused.length <= 1 && refused.every((x) => x.rc !== null && x.tail.length > 8) && halfRows(w2.db) === 0;
    rec(`job:${job}:run twice at once`, ok2, `two units on one store: exits ${a.rc} and ${c.rc} ("${(refused[0] ?? a).tail.slice(0, 90)}"); new rows ${f2.obs - b2.obs} (one run alone: ${refRows}), log +${f2.log - b2.log}, quick_check ${qc3}`);
  }
}
// ---- the small jobs: usage (with a real network interface), outbox x5, deadman 429/401, rollback alert text
const readable = (p) => { try { JSON.parse(readFileSync(p, 'utf8')); return true; } catch { return false; } };
async function phaseSmall() {
  { const w = world('usage'); const env = { ...w.env, SHIN_HEALTH_DIR: join(w.dir, 'health') }; delete env.NODE_OPTIONS;
    const argv = [NODE, `${ROOT}/linux/usage-check.mjs`]; const o = { env, cwd: ROOT };
    const mk = (n) => { const { unit, args } = unitArgs(n, argv, o); const i = args.indexOf('PrivateNetwork=yes'); args[i] = 'PrivateNetwork=no'; return { unit, args }; };
    const go = (n) => new Promise((res) => { const { args } = mk(n); const c = spawn('systemd-run', ['--wait', '--pipe', ...args], { stdio: ['ignore', 'pipe', 'pipe'] }); let t = ''; c.stdout.on('data', (d) => { t += d; }); c.stderr.on('data', (d) => { t += d; }); c.on('close', (code) => res({ ...parse(t, code) })); });
    const alone = await go('usage-alone'); rmSync(join(w.dir, 'health'), { recursive: true, force: true }); mkdirSync(join(w.dir, 'health')); chownAll(w.dir);
    const results = []; for (let t = 0; t < 5; t++) { rmSync(join(w.dir, 'health', 'usage-state.json'), { force: true }); results.push(await Promise.all([go(`usage-a${t}`), go(`usage-b${t}`)])); }
    const okFile = readable(join(w.dir, 'health', 'usage-state.json')); const bad = results.filter(([a, b]) => a.rc !== 0 || b.rc !== 0).length;
    rec('job:pexi-usage:run twice at once', alone.rc === 0 && okFile && bad === 0, `5 trials, two units at once, host network visible (PrivateNetwork=no; reads /proc and /sys only): alone exit ${alone.rc}; pairs with a non-zero exit ${bad} of 5; usage-state.json readable JSON after ${okFile}; "${results[0][0].tail.slice(0, 100)}"`); }
  { let okAll = 0; const seen = [];
    for (let t = 0; t < 5; t++) {
      const w = world(`ob${t}`); const bk = join(w.dir, 'var-lib/backup/20261203-040000'); mkdirSync(bk, { recursive: true }); writeFileSync(join(bk, 'manifest.tsv'), 'a\n'); sh('sh', ['-c', `head -c 120000000 /dev/urandom > ${bk}/big.bin`]);
      const sc = join(w.dir, 'outbox.sh'); writeFileSync(sc, readFileSync(join(MUT || ROOT, 'linux/outbox.sh'), 'utf8').replaceAll('/var/lib/pexi', join(w.dir, 'var-lib')).replaceAll('/srv/pexi-outbox', join(w.dir, 'outbox')).replaceAll('chown -R ubuntu:ubuntu', 'chown -R pexi:pexi')); chownAll(w.dir);
      const [a, b] = await Promise.all([run(`ob${t}a`, ['/bin/sh', sc], { env: w.env, user: 'root' }), run(`ob${t}b`, ['/bin/sh', sc], { env: w.env, user: 'root' })]);
      const copies = sh('sh', ['-c', `find ${w.dir}/outbox -name big.bin | wc -l`]).stdout.trim(); const size = sh('sh', ['-c', `stat -c %s ${w.dir}/outbox/nightly/big.bin`]).stdout.trim(); const tmp = existsSync(join(w.dir, 'outbox', 'nightly.tmp'));
      const good = a.rc === 0 && b.rc === 0 && copies === '1' && size === '120000000' && !tmp; if (good) okAll++; seen.push(`${a.rc}/${b.rc} copies ${copies} size ${size}${tmp ? ' TMP LEFT' : ''}`);
    }
    rec('job:pexi-outbox:run twice at once', okAll === 5, `5 trials, two outbox.sh at once on one 120 MB backup (the flock version): ${okAll} of 5 clean (both exit 0, exactly one nightly/big.bin of the right size, no nightly.tmp); per trial exit/exit: ${seen.join('; ')}`); }
  for (const [mode, label, code] of [['limited', 'rate limited', '429'], ['rejected', 'key rejected', '401']]) {
    const w = world(`dm-${mode}`); const e = { ...w.env, VD_MODE: mode, PORT: '4199' };
    const r = await run(`dm-${mode}`, [NODE, `${ROOT}/scripts/${MUT ? 'deadman-probe-old' : 'deadman-probe'}.mjs`], { env: e }); const seen = existsSync(w.hosts) ? readFileSync(w.hosts, 'utf8').trim().split('\n') : [];
    rec(`service:hc-ping.com:${label}`, r.rc !== 0 && r.rc !== null && /refused|could not be sent|HTTP/.test(r.tail) && seen.some((l) => /hc-ping.com/.test(l)), `deadman-probe with the host answering ${code}: exit ${r.rc}, says "${r.tail.slice(0, 140)}"; hc-ping.com seen in the host log: ${seen.some((l) => /hc-ping.com/.test(l))}`); }
  { const w = world('rb'); mkdirSync(join(w.dir, 'drop')); writeFileSync(join(w.dir, 'drop', 'ROLLBACK'), ''); mkdirSync(join(w.dir, 'outbox')); mkdirSync(join(w.dir, 'bin'));
    writeFileSync(join(w.dir, 'bin/systemctl'), '#!/bin/sh\nexit 0\n'); chmodSync(join(w.dir, 'bin/systemctl'), 0o755);
    writeFileSync(join(w.dir, 'bin/sudo'), '#!/bin/sh\n[ "$1" = "-u" ] && shift 2\nexec "$@"\n'); chmodSync(join(w.dir, 'bin/sudo'), 0o755);
    const sc = join(w.dir, 'rb.sh'); writeFileSync(sc, readFileSync(join(MUT || ROOT, 'linux/rollback-trigger.sh'), 'utf8').replaceAll('/srv/pexi-drop', join(w.dir, 'drop')).replaceAll('/srv/pexi-outbox', join(w.dir, 'outbox')).replaceAll('/opt/pexi/live', ROOT).replaceAll('/etc/pexi/pexi.env', w.cfg).replaceAll('/var/lib/pexi', join(w.dir, 'none')).replaceAll('./07-backup.sh', './no-such-backup.sh')); chownAll(w.dir);
    const r = await run('rb', ['/bin/sh', sc], { env: { ...w.env, PATH: `${join(w.dir, 'bin')}:${w.env.PATH}`, VD_MODE: 'ok' }, user: 'root' });
    const bad = /not found/.test(r.text); const whole = existsSync(w.hosts) && /the Mac must use its nightly outbox copy/.test(readFileSync(w.hosts, 'utf8'));
    rec('job:pexi-rollback:alert text whole', !bad && whole && r.rc !== 0, `the whole sentence "...the Mac must use its nightly outbox copy" reached the alert body: ${whole}; ROLLBACK marker, final backup failing (no backup script in the copy folder): exit ${r.rc}; "not found" anywhere in the output: ${bad}; output tail "${r.tail.slice(0, 160)}"; alert reached ${existsSync(w.hosts) ? readFileSync(w.hosts, 'utf8').trim().split('\n').join(',') : 'no host'}`); }
}
mkdirSync(WORK, { recursive: true }); mkdirSync(OUT, { recursive: true }); mkdirSync(join(WORK, 'w2'), { recursive: true }); chownAll(WORK);
const phases = { load: phaseLoad, small: phaseSmall };
for (const p of PHASES) if (phases[p]) await phases[p]();
save();
