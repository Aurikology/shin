// The day turns while phones scan: how long a scan waits, what it answers, how much memory the server takes.
import { start, stop, send, arg } from './copy.mjs';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const shift = join(tmpdir(), `dayshift-${process.pid}.mjs`);
const AT_S = 130;
writeFileSync(shift, `
const Real = Date; let off = 0;
const next = () => { const n = new Real(); return Real.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + 1) - n.getTime() + 1000; };
setTimeout(() => { off = next(); console.log('[dayshift] the day turned'); }, ${AT_S}000).unref();
globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } };
`);
const s = await start('empty', { extra: { NODE_OPTIONS: `--import file://${shift} --max-old-space-size=${arg('heap', '6144')}` } });
const t0 = performance.now();
const at = () => Math.round((performance.now() - t0) / 1000);
const rss = () => { const m = /VmHWM:\s+(\d+)/.exec(readFileSync(`/proc/${s.child.pid}/status`, 'utf8')); const n = /VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${s.child.pid}/status`, 'utf8')); return `rss ${Math.round(n[1] / 1024)} MB, peak ${Math.round(m[1] / 1024)} MB`; };
const h = { 'x-shin-device': 'st-day', 'x-shin-device-key': 'k'.repeat(32) };
const out = () => readFileSync(join(s.dir, 'server.out'), 'utf8');
let worst = { before: 0, after: 0, health: 0 };
let turned = null;
const scans = { n: 0, bad: 0 };
let lastNote = 0;
while (at() < Number(arg('for', '560'))) {
  const r = await send({ method: 'GET', path: '/api/identify?gtin=0068100058611&deviceId=st-day&countryCode=CA', headers: h });
  scans.n += 1; if (r.status !== 200) scans.bad += 1;
  const hl = await send({ method: 'GET', path: '/api/health' });
  if (turned === null && /dayshift\] the day turned/.test(out())) { turned = at(); console.log(`day turned at ${turned} s, ${rss()}`); }
  if (at() > 100) { const k = turned === null ? 'before' : 'after'; if (r.ms > worst[k]) { worst[k] = r.ms; console.log(`at ${at()} s worst scan ${k} the turn: ${r.status} in ${r.ms} ms`); } worst.health = Math.max(worst.health, hl.ms); }
  if (r.status !== 200) console.log(`at ${at()} s scan ${r.status} ${r.text.slice(0, 120)}`);
  if (at() - lastNote >= 60) { lastNote = at(); console.log(`at ${at()} s ${rss()}`); }
  await new Promise((x) => setTimeout(x, 700));
}
console.log(JSON.stringify(worst), rss());
console.log(out().split('\n').filter((l) => /\[warm|dayshift|heap|FATAL/.test(l)).join('\n').slice(0, 1500));
const ok = turned !== null && worst.after > 0 && worst.after < 2000 && worst.health < 1000 && scans.bad === 0;
const peak = /VmHWM:[^0-9]+([0-9]+)/.exec(readFileSync(`/proc/${s.child.pid}/status`, 'utf8'));
if (arg('out')) writeFileSync(arg('out'), JSON.stringify({ 'server:day change:answers through it': { how: 'full copy of the server', commit: arg('commit'), ok, saw: `the clock turned at ${turned} s: ${scans.n} scans, ${scans.bad} not answered, worst before ${worst.before} ms, worst after ${worst.after} ms, health worst ${worst.health} ms, memory peak ${peak ? Math.round(peak[1] / 1024) : '?'} MB`, at: new Date().toISOString() } }, null, 1));
await stop(s);
rmSync(shift, { force: true });
process.exit(0);
