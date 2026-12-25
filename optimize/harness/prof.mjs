/** Self and total time per function in a profile. node prof.mjs <profile.json> [rows=25] */
import { readFileSync } from 'node:fs';
const p = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const n = Number(process.argv[3] ?? 25);
const by = new Map(p.nodes.map((x) => [x.id, x]));
const self = new Map();
p.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (p.timeDeltas[i] ?? 0) / 1000));
const name = (x) => `${x.callFrame.functionName || '(anon)'} ${x.callFrame.url.split('/').slice(-2).join('/')}:${x.callFrame.lineNumber + 1}`;
const S = new Map();
const T = new Map();
const walk = (id, stack) => {
  const x = by.get(id);
  const k = name(x);
  let t = self.get(id) ?? 0;
  S.set(k, (S.get(k) ?? 0) + t);
  const fresh = !stack.has(k);
  if (fresh) stack.add(k);
  for (const c of x.children ?? []) t += walk(c, stack);
  if (fresh) { stack.delete(k); T.set(k, (T.get(k) ?? 0) + t); }
  return t;
};
walk(p.nodes[0].id, new Set());
for (const [title, m] of [['SELF', S], ['TOTAL', T]]) {
  console.log(title);
  for (const [k, v] of [...m].sort((a, b) => b[1] - a[1]).slice(0, n)) console.log(`${v.toFixed(0).padStart(8)} ms  ${k}`);
}
