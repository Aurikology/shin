/**
 * Old against new, taking turns (old new new old) so a machine that speeds up or slows down hits both. Refuses to give
 * times when any answer differs. The interval is a bootstrap over questions of new / old (each question's middle time):
 * it does not know about a machine that slowed down for one run, so each pair of runs is shown too. Believe neither alone.
 *
 *   node optimize/harness/score.mjs <old root> <new root> <data dir> <work dir> [passes=3]
 *   ... <work dir> again      reads the four runs already in the work dir
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const [oldRoot, newRoot, data, work, passes = '3'] = process.argv.slice(2);
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
execFileSync(process.execPath, [here('./seal.mjs'), 'check', data], { stdio: 'inherit' });
const runs = { old: [], new: [] };
for (const [i, side] of ['old', 'new', 'new', 'old'].entries()) {
  const out = join(work, `score-${i}-${side}.json`);
  if (passes !== 'again') process.stdout.write(execFileSync(process.execPath, [here('./run.mjs'), side === 'old' ? oldRoot : newRoot, data, out, passes], { encoding: 'utf8' }));
  runs[side].push(JSON.parse(readFileSync(out, 'utf8')));
}
const all = [...runs.old, ...runs.new];
const answers = (r) => JSON.stringify(Object.keys(r.answers).sort().map((k) => [k, [...new Set(r.answers[k])]]));
if (new Set(all.map(answers)).size !== 1) { console.error('ANSWERS DIFFER: run diff.mjs on the score files. No times are given.'); process.exit(1); }
console.log(`answers: ${Object.keys(all[0].answers).length} questions, the same in all four runs`);
const mid = (xs) => { const s = [...xs].sort((a, b) => a - b); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
const at = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const rnd = (() => { let a = 7; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
for (const kind of Object.keys(all[0].times)) {
  const per = (side) => Object.fromEntries(Object.keys(all[0].times[kind]).map((q) => [q, mid(runs[side].flatMap((r) => r.times[kind][q]))]));
  const [o, n] = [per('old'), per('new')];
  const qs = Object.keys(o);
  const stat = (p) => {
    const boots = Array.from({ length: 2000 }, () => { const pick = qs.map(() => qs[Math.floor(rnd() * qs.length)]); return at(pick.map((q) => n[q]), p) / at(pick.map((q) => o[q]), p); });
    return `${at(Object.values(o), p).toFixed(1)} -> ${at(Object.values(n), p).toFixed(1)} ms, ratio ${(at(Object.values(n), p) / at(Object.values(o), p)).toFixed(2)} [${at(boots, 0.025).toFixed(2)}, ${at(boots, 0.975).toFixed(2)}]`;
  };
  const one = (r) => at(Object.values(r.times[kind]).map(mid), 0.5);
  const pairs = runs.old.map((o, i) => (one(runs.new[i]) / one(o)).toFixed(2)).join(', ');
  console.log(`${kind.padEnd(13)} p50 ${stat(0.5)}, by pair ${pairs} | p95 ${stat(0.95)}`);
}
for (const k of ['healthMs', 'warmMs']) console.log(`${k.padEnd(13)} old ${runs.old.map((r) => Math.round(r.start[k])).join(', ')} | new ${runs.new.map((r) => Math.round(r.start[k])).join(', ')}`);
console.log(`peak memory   old ${runs.old.map((r) => r.peakMb).join(', ')} | new ${runs.new.map((r) => r.peakMb).join(', ')} MB`);
