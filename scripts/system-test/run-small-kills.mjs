#!/usr/bin/env node
/**
 * Two jobs that end in milliseconds, killed inside their one write: the usage check (killed with half its record written)
 * and logrotate (killed while it copies a 600 MB log). Linux, user pexi, its own folders only:
 *
 *   systemd-run -p User=pexi node scripts/system-test/run-small-kills.mjs --commit SHA --out FILE
 */
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const arg = (n, d = '') => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = join(import.meta.dirname, '..', '..');
const W = mkdtempSync(join(tmpdir(), 'pexi-smallkills-'));
const evidence = {};
const rec = (key, ok, saw) => { evidence[key] = { how: 'full copy of the server', commit: arg('commit'), ok, saw: saw.slice(0, 700), at: new Date().toISOString() }; console.log(`${ok ? 'ok  ' : 'FAIL'} ${key} | ${saw}`); writeFileSync(arg('out'), JSON.stringify(evidence, null, 1)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  // ---- the usage check, killed with half of its record on the disk
  const env = { PATH: process.env.PATH, SHIN_HEALTH_DIR: W, SHIN_DATA_DIR: W, SHIN_DISK_MIN_GB: '0', NODE_NO_WARNINGS: '1' };
  const usage = (extra = []) => spawnSync(process.execPath, [...extra, join(ROOT, 'linux/usage-check.mjs')], { env, encoding: 'utf8', timeout: 30_000 });
  const read = () => { try { return JSON.parse(readFileSync(join(W, 'usage-state.json'), 'utf8')); } catch (e) { return String(e.message).slice(0, 60); } };
  const first = usage(); const before = read();
  writeFileSync(join(W, 'half.mjs'), `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
const real = fs.writeFileSync; fs.writeFileSync = (f, t, ...r) => { if (String(f).includes('usage-state')) { real(f, String(t).slice(0, Math.floor(String(t).length / 2)), ...r); process.kill(process.pid, 'SIGKILL'); } return real(f, t, ...r); }; syncBuiltinESMExports();
`);
  const cut = usage(['--import', `file://${join(W, 'half.mjs')}`]);
  const mid = read(); const next = usage(); const after = read();
  rec('job:pexi-usage:killed half way', first.status === 0 && cut.signal === 'SIGKILL' && typeof mid === 'object' && mid.month === before.month && next.status === 0 && typeof after === 'object' && after.lastTx >= before.lastTx,
    `SIGKILL with half of its record written: the record reads ${typeof mid === 'object' ? 'as before' : `NOT (${mid})`}; the next run exits ${next.status}${next.status ? ` ("${(next.stderr ?? '').trim().split('\n').filter(Boolean).slice(-1)[0]?.slice(0, 120) ?? ''}")` : ''} and the month's count goes on`);

  // ---- logrotate, killed while it copies
  const log = join(W, 'access.log'); const fd = openSync(log, 'w'); const block = Buffer.alloc(1024 * 1024, 'GET /api/health 200 made up line of a log\n');
  for (let i = 0; i < 600; i++) writeSync(fd, block);
  closeSync(fd);
  const size = statSync(log).size;
  writeFileSync(join(W, 'lr.conf'), readFileSync(join(ROOT, 'linux/logrotate.conf'), 'utf8').replaceAll('/var/lib/pexi/access.log', log).replaceAll('/var/log/pexi/*.log', join(W, 'none', '*.log')));
  const y = new Date(Date.now() - 2 * 86_400_000); const st = join(W, 'lr.state');
  writeFileSync(st, `logrotate state -- version 2\n"${log}" ${y.getUTCFullYear()}-${y.getUTCMonth() + 1}-${y.getUTCDate()}-0:0:0\n`);
  const stateBefore = readFileSync(st, 'utf8');
  const p = spawn('/usr/sbin/logrotate', ['-s', st, join(W, 'lr.conf')]);
  const made = () => readdirSync(W).filter((f) => f.startsWith('access.log-'));
  let seen = 0; for (let i = 0; i < 4000 && seen === 0; i++) { const m = made()[0]; if (m && existsSync(join(W, m)) && statSync(join(W, m)).size > 10e6) seen = statSync(join(W, m)).size; else await sleep(2); }
  p.kill('SIGKILL'); await new Promise((r) => p.on('close', r));
  const kept = statSync(log).size; const part = made().map((f) => statSync(join(W, f)).size);
  const again = spawnSync('/usr/sbin/logrotate', ['-s', st, join(W, 'lr.conf')], { encoding: 'utf8' });
  const keptAgain = statSync(log).size;
  // The next day: the archive left by the kill carries yesterday's date, as it then would.
  for (const f of made()) { const d = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10).replaceAll('-', ''); spawnSync('mv', [join(W, f), join(W, `access.log-${d}`)]); }
  writeFileSync(st, stateBefore);
  const tomorrow = spawnSync('/usr/sbin/logrotate', ['-s', st, join(W, 'lr.conf')], { encoding: 'utf8' });
  const full = made().some((f) => statSync(join(W, f)).size === size);
  rec('job:pexi-logrotate:killed half way', seen > 0 && seen < size && kept === size && keptAgain + (again.status === 0 ? size : 0) >= size && tomorrow.status === 0 && full && statSync(log).size === 0,
    `SIGKILL with ${Math.round(seen / 1e6)} of ${Math.round(size / 1e6)} MB copied: the log itself still whole (${kept === size}), part copy ${part.map((x) => Math.round(x / 1e6)).join()} MB; a run the same day exits ${again.status}${again.status ? ` ("${again.stderr.trim().split('\n')[0].slice(0, 110)}")` : ''} with nothing lost; the next day's exits ${tomorrow.status}, the whole log archived (${full}) and the log empty again`);
} finally {
  rmSync(W, { recursive: true, force: true });
}
process.exit(Object.values(evidence).some((e) => !e.ok) ? 1 : 0);
