/**
 * A price file with a month of daily loads, and how long a start's two whole-currency reads take on it with and without
 * the list of standing prices (price/src/standing.ts).   node --no-warnings optimize/harness/history.mts <out dir> [days=30] [listings=60000]
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openPrices } from '../../price/src/store.ts';
import { openCatalogue } from '../../catalogue/src/schema.ts';
import { updateStanding } from '../../price/src/standing.ts';
import { estimate, clearEstimateCache } from '../../price/src/estimate.ts';
import { readPoolsAside, clearRangeCache } from '../../price/src/range.ts';

const [dir, days = '30', listings = '60000'] = process.argv.slice(2);
if (!dir) throw new Error('usage: history.mts <out dir> [days] [listings]');
mkdirSync(dir, { recursive: true });
const file = join(dir, 'history.db');
if (existsSync(file)) throw new Error(`${file} exists; delete it yourself first`);
const TODAY = '2026-12-25';
const db = openPrices(file);
db.exec('PRAGMA synchronous = OFF');
for (const t of db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger'").all() as { name: string }[]) db.exec(`DROP TRIGGER "${t.name}"`);
const ins = db.prepare(`INSERT INTO observation (code, seller, seller_sku, seller_name, price_cents, kind, currency, country, region, join_method, seen_on, url, store_name, page_gtin) VALUES (?, 'Kroger', ?, ?, ?, ?, ?, 'US', 'OH', 'gtin', ?, ?, ?, ?)`);
const load = (d: number) => {
  const seen = new Date(Date.parse(TODAY) - d * 864e5).toISOString().slice(0, 10);
  db.exec('BEGIN');
  for (let i = 0; i < Number(listings); i += 1) {
    const code = String(60000000000 + Math.floor(i / 6)).padStart(13, '0');
    ins.run(code, `${i % 6}:${code}`, `Bread number ${i} 500 g`, 200 + ((i * 7 + Math.floor((d + i) / 9) * 13) % 700), (i + d) % 40 === 0 ? 'promotional' : 'regular', i % 10 ? 'USD' : 'CAD', seen, `https://www.kroger.com/p/${code}`, `Shop ${i % 6}`, code);
  }
  db.exec('COMMIT');
};
for (let d = Number(days); d > 0; d -= 1) load(d);
const cat = openCatalogue(join(dir, 'history-catalogue.db'));
async function start(label: string) {
  const read = new DatabaseSync(file, { readOnly: true });
  const out: string[] = [];
  for (const currency of ['USD', 'CAD']) {
    clearEstimateCache(); clearRangeCache();
    let t = performance.now();
    await estimate({ name: null, asOf: TODAY, currency } as never, null, { prices: read, catalogue: cat });
    out.push(`${currency} estimate ${Math.round(performance.now() - t)} ms`);
    t = performance.now();
    await readPoolsAside({ prices: read, catalogue: cat }, currency, TODAY, undefined, true);
    out.push(`shelves ${Math.round(performance.now() - t)} ms`);
  }
  read.close();
  console.log(`${label}: ${out.join(', ')}`);
}
await start('every row   ');
await start('every row   ');
let t = performance.now();
let r = updateStanding(db, TODAY);
console.log(`list made in ${((performance.now() - t) / 1000).toFixed(1)} s: ${r.listed} of ${r.rows}`);
await start('with the list');
await start('with the list');
load(0);
t = performance.now();
r = updateStanding(db, TODAY);
console.log(`one more day brought in, ${((performance.now() - t) / 1000).toFixed(1)} s: ${r.listed} listed`);
await start('with the list');
db.close(); cat.close();
