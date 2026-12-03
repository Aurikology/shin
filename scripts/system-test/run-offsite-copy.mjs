#!/usr/bin/env node
/**
 * The off-site copy and its restore test on a local restic repository, killed half way and started twice; and the off-site
 * service (Cloudflare R2) failing in each way, as a stand-in the copy script is pointed at. Linux, private network:
 *
 *   systemd-run -p User=pexi -p PrivateNetwork=yes node scripts/system-test/run-offsite-copy.mjs --commit SHA --out FILE
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const arg = (n, d = '') => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = join(import.meta.dirname, '..', '..');
const W = mkdtempSync(join(tmpdir(), 'pexi-offsitecopy-'));
const P = (...a) => join(W, ...a);
const LIMIT_S = Number(arg('limit', '200'));
const evidence = {};
const rec = (key, ok, saw) => { evidence[key] = { how: 'full copy of the server', commit: arg('commit'), ok, saw: saw.slice(0, 700), at: new Date().toISOString() }; console.log(`${ok ? 'ok  ' : 'FAIL'} ${key} | ${saw}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- a nightly backup, made by the real backup script from small stores, with one big file so a copy takes a while
for (const d of ['data', 'backup', 'health', 'restore', 'cache', 'home']) mkdirSync(P(d));
for (const f of ['scans.db', 'people.db', 'corrections.db', 'gaps.db']) {
  const db = new DatabaseSync(P('data', f)); db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, b BLOB)');
  const ins = db.prepare('INSERT INTO t (b) VALUES (?)');
  db.exec('BEGIN'); for (let i = 0; i < (f === 'scans.db' ? 3000 : 20); i++) ins.run(randomBytes(40_000)); db.exec('COMMIT'); db.close();
}
writeFileSync(P('pw'), randomBytes(12).toString('hex'));
const conf = (repo) => {
  writeFileSync(P('config.env'), [`SHIN_BACKUP_DIR=${P('backup')}`, `SHIN_SCANS=${P('data/scans.db')}`, `SHIN_PEOPLE=${P('data/people.db')}`, `SHIN_CORRECTIONS=${P('data/corrections.db')}`, `SHIN_GAPS=${P('data/gaps.db')}`,
    `SHIN_DATA_DIR=${P('data')}`, `SHIN_RESTIC_REPOSITORY=${repo}`, `SHIN_RESTIC_PASSWORD_FILE=${P('pw')}`, `SHIN_HEALTH_DIR=${P('health')}`, `SHIN_RESTORE_TEST_DIR=${P('restore')}`, ''].join('\n'));
};
const ENV = { PATH: process.env.PATH, HOME: P('home'), TMPDIR: P('home'), SHIN_CONFIG_FILE: P('config.env'), RESTIC_CACHE_DIR: P('cache'), AWS_ACCESS_KEY_ID: 'test', AWS_SECRET_ACCESS_KEY: 'test', NODE_NO_WARNINGS: '1' };
const launch = (script, ...args) => spawn('/bin/sh', [join(ROOT, 'mac', script), ...args], { env: ENV, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
const done = (p, limit = LIMIT_S) => new Promise((ok) => {
  const t0 = Date.now(); let out = ''; let cut = false;
  const t = setTimeout(() => { cut = true; try { process.kill(-p.pid, 'SIGTERM'); } catch { /* gone */ } setTimeout(() => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* gone */ } }, 15_000).unref(); }, limit * 1000);
  p.stdout.on('data', (b) => { out += b; }); p.stderr.on('data', (b) => { out += b; });
  p.on('close', (c, sig) => { clearTimeout(t); ok({ code: c ?? sig, out, cut, s: Math.round((Date.now() - t0) / 1000) }); });
});
const run = (script, ...args) => done(launch(script, ...args));
const health = (job) => { try { return JSON.parse(readFileSync(P('health', `${job}.json`), 'utf8')); } catch { return null; } };
const restic = (...a) => { const r = spawnSync('restic', ['-r', P('repo'), '--password-file', P('pw'), ...a], { env: ENV, encoding: 'utf8' }); return { code: r.status, out: `${r.stdout}${r.stderr}` }; };
const snaps = () => { try { return JSON.parse(restic('snapshots', '--json', '--no-lock').out).length; } catch { return -1; } };
const sound = () => restic('check', '--read-data', '--no-lock').code === 0;

try {
  conf(P('repo'));
  const bk = await run('07-backup.sh', P('config.env'));
  const init = await run('14-offsite-backup.sh', '--init');
  let r = await run('14-offsite-backup.sh');
  let rt = await run('15-restore-test.sh');
  if (r.code !== 0 || rt.code !== 0 || snaps() !== 1) { console.error(`STOP the ordinary copy and restore did not work here: backup ${bk.code}, init ${init.code}, copy ${r.code}, restore ${rt.code}, snapshots ${snaps()}\n${bk.out.slice(-300)}\n${init.out.slice(-300)}\n${r.out.slice(-500)}\n${rt.out.slice(-700)}`); process.exit(2); }
  console.log(`an ordinary copy and restore work here: copy ${r.s} s, restore ${rt.s} s`);

  // ---- the copy killed while it writes
  const touchBackup = async () => { const db = new DatabaseSync(P('data/scans.db')); const ins = db.prepare('UPDATE t SET b=? WHERE id=?'); db.exec('BEGIN'); for (let i = 1; i <= 3000; i++) ins.run(randomBytes(40_000), i); db.exec('COMMIT'); db.close(); await wait(1100); return run('07-backup.sh', P('config.env')); };
  await touchBackup();
  const packs = () => { let k = 0; for (const d of readdirSync(P('repo/data'))) k += readdirSync(P('repo/data', d)).length; return k; };
  const p0 = packs(); const s0 = snaps();
  let p = launch('14-offsite-backup.sh'); const ended = done(p);
  let grew = false;
  for (let i = 0; i < 400 && !grew; i++) { await wait(25); grew = packs() > p0 + 1; }
  process.kill(-p.pid, 'SIGKILL'); await ended;
  const killedAt = { packsWritten: packs() - p0, newSnapshot: snaps() > s0, oldStillSound: sound() };
  r = await run('14-offsite-backup.sh');
  rt = await run('15-restore-test.sh');
  rec('job:pexi-offsite:killed half way', grew && !killedAt.newSnapshot && killedAt.oldStillSound && snaps() === s0 + 1 && health('offsite')?.ok === true && rt.code === 0 && sound(),
    `SIGKILL after ${killedAt.packsWritten} new files were in the repository: no half snapshot (${!killedAt.newSnapshot}), every byte of the earlier one reads back (${killedAt.oldStillSound}); the next run exits ${r.code} ("${r.out.trim().split('\n').at(-1)}"), snapshots ${s0} to ${snaps()}, restore test exit ${rt.code}`);

  // ---- two copies at once
  await touchBackup();
  const s1 = snaps();
  const two = await Promise.all([run('14-offsite-backup.sh'), run('14-offsite-backup.sh')]);
  const after = await run('14-offsite-backup.sh');
  rec('job:pexi-offsite:run twice at once', sound() && snaps() >= s1 + 1 && after.code === 0 && two.some((x) => x.code === 0 || /locked/.test(x.out)), `two together: exits ${two.map((x) => x.code).join(' and ')} (${two.map((x) => (/already locked/.test(x.out) ? 'told the repository was in use' : x.out.trim().split('\n').at(-1))).join('; ')}); snapshots ${s1} to ${snaps()}, every byte reads back, a run after them exits ${after.code}`);

  // ---- the restore test killed while it restores, and twice
  p = launch('15-restore-test.sh'); const e2 = done(p); let seen = 0;
  for (let i = 0; i < 400 && !seen; i++) { await wait(20); seen = readdirSync(P('restore')).length; }
  await wait(150); process.kill(-p.pid, 'SIGKILL'); await e2;
  const left = readdirSync(P('restore')).length;
  for (const d of readdirSync(P('restore'))) spawnSync('touch', ['-d', '5 hours ago', P('restore', d)]);
  rt = await run('15-restore-test.sh');
  const leftAfter = readdirSync(P('restore')).length;
  rec('job:pexi-restoretest:killed half way', seen > 0 && left === 1 && leftAfter === 0 && rt.code === 0 && health('restore-test')?.ok === true && sound(), `SIGKILL while it restored: the repository is untouched and sound, ${left} half folder stayed behind (five hours pass), the next run exits ${rt.code}, folders after it ${leftAfter}`);
  const t2 = await Promise.all([run('15-restore-test.sh'), run('15-restore-test.sh')]);
  rec('job:pexi-restoretest:run twice at once', t2.every((x) => x.code === 0) && sound(), `two together: exits ${t2.map((x) => x.code).join(' and ')}, each in its own folder; repository sound`);

  // ---- R2 failing in each way
  let mode = 'up';
  const r2 = createServer((q, s) => {
    if (mode === 'slow') return;
    if (mode === 'limited') { s.writeHead(429, { 'content-type': 'application/xml', 'retry-after': '1' }); return s.end('<Error><Code>SlowDown</Code><Message>Reduce your request rate.</Message></Error>'); }
    if (mode === 'rejected') { s.writeHead(403, { 'content-type': 'application/xml' }); return s.end('<Error><Code>InvalidAccessKeyId</Code><Message>The access key does not exist</Message></Error>'); }
    s.writeHead(200, { 'content-type': 'text/html' }); s.end('<html>not a bucket</html>');
  });
  await new Promise((x) => r2.listen(4395, '127.0.0.1', x));
  for (const [m, label] of [['down', 'down'], ['garbage', 'garbage answer'], ['rejected', 'key rejected'], ['limited', 'rate limited'], ['slow', 'slow']]) {
    mode = m;
    conf(`s3:http://127.0.0.1:${m === 'down' ? 4495 : 4395}/pexi-backups`);
    rmSync(P('health/offsite.json'), { force: true });
    const x = await run('14-offsite-backup.sh');
    const h = health('offsite');
    rec(`service:r2.cloudflarestorage.com:${label}`, x.code !== 0 && h?.ok === false && x.s < LIMIT_S + 15, x.cut ? `no answer at all: still waiting after ${LIMIT_S} s, then ended as the unit's own one-hour limit ends it (SIGTERM): gone ${x.s - LIMIT_S} s later, exit ${x.code}, and the health mark says ok=${h?.ok}` : `ended by itself in ${x.s} s with exit ${x.code}: "${x.out.trim().split('\n').filter(Boolean).at(-1)?.slice(0, 160)}"; the health mark says ok=${h?.ok}`);
  }
  r2.closeAllConnections?.(); r2.close();
} finally {
  if (!process.argv.includes('--keep')) rmSync(W, { recursive: true, force: true });
}
if (arg('out')) writeFileSync(arg('out'), JSON.stringify(evidence, null, 1));
process.exit(Object.values(evidence).every((e) => e.ok) ? 0 : 1);
