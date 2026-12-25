/** Do two runs give the same answers? Lists what changed; exit 1 when anything did. node diff.mjs <a.json> <b.json> */
import { readFileSync } from 'node:fs';
const [a, b] = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8')));
const paths = (x, y, at, out) => {
  if (JSON.stringify(x) === JSON.stringify(y)) return out;
  if (x && y && typeof x === 'object' && typeof y === 'object') for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) paths(x[k], y[k], `${at}.${k}`, out);
  else out.push(at);
  return out;
};
let within = 0;
const bad = {};
if (Object.keys(a.answers).sort().join() !== Object.keys(b.answers).sort().join()) throw new Error('the two runs were asked different questions');
const kinds = {};
for (const k of new Set([...Object.keys(a.answers), ...Object.keys(b.answers)])) {
  const [x, y] = [a.answers[k] ?? [], b.answers[k] ?? []];
  if (new Set(x).size > 1 || new Set(y).size > 1) { within += 1; for (const p of paths(JSON.parse(x[0]), JSON.parse(x.at(-1)), 'within', [])) bad[p] = (bad[p] ?? 0) + 1; }
  if (x.at(-1) !== y.at(-1)) for (const p of paths(JSON.parse(x.at(-1) ?? 'null'), JSON.parse(y.at(-1) ?? 'null'), 'between', [])) bad[p] = (bad[p] ?? 0) + 1;
  const j = JSON.parse(x.at(-1) ?? '{}');
  const kind = `${k.split(' ')[0]} ${j.price?.basis ?? j.verdict?.basis ?? j.estimate?.basis ?? j.band ?? j.status ?? '?'}`;
  kinds[kind] = (kinds[kind] ?? 0) + 1;
}
console.log(JSON.stringify({ questions: Object.keys(a.answers).length, changedOverPasses: within, differing: bad, kinds }, null, 1));
process.exitCode = Object.keys(bad).some((p) => p.startsWith('between')) ? 1 : 0;
