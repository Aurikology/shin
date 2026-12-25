/** Freezes the judge: SHA-256 of the harness files and the campaign data. node seal.mjs <write|check> <data dir> */
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const [what, data] = process.argv.slice(2);
const dir = fileURLToPath(new URL('.', import.meta.url));
const sum = (f) => new Promise((ok, no) => { const h = createHash('sha256'); createReadStream(f).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', no); });
const now = {};
for (const f of readdirSync(dir).filter((x) => /\.m[jt]s$/.test(x)).sort()) now[`harness/${f}`] = await sum(join(dir, f));
for (const f of ['catalogue.db', 'prices.db', 'questions.json']) now[`data/${f}`] = await sum(join(data, f));
const file = join(dir, 'SEAL.json');
if (what === 'write') { writeFileSync(file, `${JSON.stringify(now, null, 1)}\n`); console.log('sealed'); } else {
  const was = JSON.parse(readFileSync(file, 'utf8'));
  const changed = Object.keys({ ...was, ...now }).filter((k) => was[k] !== now[k]);
  if (changed.length) { console.error(`SEAL BROKEN: ${changed.join(', ')}`); process.exit(1); }
  console.log('seal holds');
}
