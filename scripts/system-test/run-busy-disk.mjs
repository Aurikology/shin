#!/usr/bin/env node
/**
 * Scans while another process writes hard to the same disk (a backup, the price load, a deploy's tests): the worst wait.
 * On the server machine, with the copies on its real disk:
 *   TMPDIR=/var/tmp/x node scripts/system-test/run-busy-disk.mjs --catalogue F --prices F --usnames F [--for 60]
 * Exits 1 when a scan waited over 2 s. (2026-12-03: 6.0 s a save before D-320.)
 */
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { rmSync } from 'node:fs';
import { start, stop, send, arg } from './copy.mjs';

const s = await start('empty', { extra: { SHIN_WARM_CACHES: 'off' } });
const h = { 'x-shin-device': 'st-disk', 'x-shin-device-key': 'k'.repeat(32) };
const scan = () => send({ method: 'GET', path: '/api/identify?gtin=0068100058611&deviceId=st-disk&countryCode=CA', headers: h });
for (let i = 0; i < 20; i++) await scan();
const round = async (label, seconds) => {
  let worst = 0; let n = 0; let bad = 0; const end = Date.now() + seconds * 1000;
  while (Date.now() < end) { const r = await scan(); n += 1; if (r.status !== 200) bad += 1; worst = Math.max(worst, r.ms); await new Promise((x) => setTimeout(x, 100)); }
  console.log(`${label}: ${n} scans, ${bad} not answered, worst ${Math.round(worst)} ms`);
  return { worst, bad };
};
await round('quiet disk', 8);
const big = join(s.dir, 'big');
const dd = spawn('sh', ['-c', `for i in 1 2 3 4; do dd if=/dev/urandom of=${big} bs=1M count=600 conv=fsync 2>/dev/null; done`], { detached: true });
const busy = await round('busy disk', Number(arg('for', '60')));
try { process.kill(-dd.pid, 'SIGKILL'); } catch { /* finished */ }
rmSync(big, { force: true });
await stop(s);
process.exit(busy.worst < 2000 && busy.bad === 0 ? 0 : 1);
