/**
 * Builds the campaign's input: a made-up catalogue and price table shaped like the live ones (many products per
 * category with a long tail, a third of price rows with no joined barcode, several shops and days per product).
 * Same seed, same rows. Touches nothing but <out dir>.
 *
 *   node --no-warnings optimize/harness/make-data.mts <out dir> [products=250000] [price rows=700000]
 */
import { existsSync, mkdirSync, statfsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openPrices } from '../../price/src/store.ts';
import { openCatalogue, rebuildFts } from '../../catalogue/src/schema.ts';

const [dir, np = '250000', nr = '700000'] = process.argv.slice(2);
if (!dir) throw new Error('usage: make-data.mts <out dir> [products] [price rows]');
const PRODUCTS = Number(np);
const ROWS = Number(nr);
mkdirSync(dir, { recursive: true });
for (const f of ['catalogue.db', 'prices.db']) if (existsSync(join(dir, f))) throw new Error(`${join(dir, f)} exists; delete it yourself first`);
const disk = statfsSync(dir);
const free = Number(disk.bavail) * Number(disk.bsize);
if (free - (PRODUCTS * 700 + ROWS * 330) < 2.5e9) throw new Error(`only ${(free / 1e9).toFixed(2)} GB free: building this would leave under 2.5 GB`);

let a = 20261225;
const rnd = (): number => {
  a = (a + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
/** Long tail: low numbers far more often. */
const tail = (n: number): number => Math.min(n - 1, Math.floor(n * rnd() ** 2.6));
const check = (b: string): string => { let s = 0; for (let i = 0; i < b.length; i += 1) s += Number(b[b.length - 1 - i]) * (i % 2 === 0 ? 3 : 1); return b + String((10 - (s % 10)) % 10); };
const day = (back: number): string => new Date(Date.parse('2026-12-24') - back * 864e5).toISOString().slice(0, 10);

const NOUN = ['milk', 'butter', 'cheese', 'bread', 'apple juice', 'orange juice', 'tomato sauce', 'yogurt', 'water', 'coffee', 'tea', 'rice', 'pasta', 'cereal', 'cookies', 'crackers', 'chips', 'peanut butter', 'jam', 'honey', 'soup', 'beans', 'corn', 'tuna', 'chicken', 'beef', 'sausage', 'ice cream', 'chocolate', 'candy', 'soda', 'salsa', 'mustard', 'ketchup', 'mayonnaise', 'olive oil', 'vinegar', 'flour', 'sugar', 'salt'];
const ADJ = ['organic', 'whole', 'light', 'original', 'family size', 'spicy', 'sweet', 'unsalted', 'smoked', 'roasted', 'classic', 'natural', 'crunchy', 'creamy', 'gluten free', 'low fat', 'vanilla', 'strawberry', 'lemon', 'garlic', 'dark', 'white', 'mild', 'old', 'extra'];
const SYL = ['ka', 'ro', 'mi', 'ta', 'len', 'dor', 'vi', 'sun', 'bel', 'mar', 'co', 'ner', 'pol', 'gra', 'fen'];
const BRANDS = Array.from({ length: 1500 }, () => { const w = pick(SYL) + pick(SYL) + (rnd() < 0.5 ? pick(SYL) : ''); return w[0]!.toUpperCase() + w.slice(1); });
const LEAVES = Array.from({ length: 1000 }, (_, i) => {
  const noun = NOUN[i % NOUN.length]!.replace(/ /g, '-');
  const root = `en:group-${i % 14}`;
  const mid = `en:${noun}s`;
  const leaf = i < NOUN.length ? `en:plain-${noun}` : `en:${ADJ[i % ADJ.length]!.replace(/ /g, '-')}-${noun}-${i}`;
  return { noun: NOUN[i % NOUN.length]!, path: [root, mid, leaf], leaf, base: 150 + Math.floor(rnd() * 900), spread: rnd() < 0.5 ? 0.12 : 0.6, solid: rnd() < 0.6 };
});

const c = openCatalogue(join(dir, 'catalogue.db'));
c.exec('PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF; BEGIN');
const insP = c.prepare(`INSERT OR IGNORE INTO product (code, name, name_en, brands, quantity, size_value, size_unit, category_path, leaf_category, sold_in_canada, source, department) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
interface P { code: string; name: string; brand: string; q: string; base: number; leaf: string }
const priced: P[] = [];
const unpriced: P[] = [];
for (let i = 0; i < PRODUCTS; i += 1) {
  const l = LEAVES[tail(LEAVES.length)]!;
  const code = check(String(60000000000 + i * 137).padStart(12, '0'));
  const brand = BRANDS[tail(BRANDS.length)]!;
  const size = pick([100, 250, 355, 454, 500, 750, 900, 1000, 2000]);
  const unit = l.solid ? 'g' : 'ml';
  const name = `${brand} ${pick(ADJ)} ${l.noun}${rnd() < 0.4 ? ` ${pick(ADJ)}` : ''}`;
  const hasLeaf = rnd() < 0.8;
  const hasSize = rnd() < 0.85;
  insP.run(code, name, name, brand, hasSize ? `${size} ${unit}` : null, hasSize ? size : null, hasSize ? unit : null, hasLeaf ? JSON.stringify(l.path) : '[]', hasLeaf ? l.leaf : null, rnd() < 0.3 ? 1 : 0, 'openfoodfacts', rnd() < 0.02 ? 'pet' : null);
  const p = { code, name, brand, q: hasSize ? `${size} ${unit}` : '', base: Math.round(l.base * (size / 500) ** 0.8 * (1 + l.spread * (rnd() * 2 - 1))), leaf: hasLeaf ? l.leaf : '' };
  if (rnd() < 0.35) priced.push(p); else if (unpriced.length < 4000) unpriced.push(p);
}
c.exec('COMMIT');
rebuildFts(c);
c.exec('ANALYZE');
c.close();

const db = openPrices(join(dir, 'prices.db'));
db.exec('PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF');
// The history triggers copy every row into a table no scan reads; dropped to spare the disk.
for (const t of db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger'").all() as { name: string }[]) db.exec(`DROP TRIGGER "${t.name}"`);
const ins = db.prepare(`INSERT OR IGNORE INTO observation (code, seller, seller_sku, seller_name, seller_brand, price_cents, kind, currency, country, region, join_method, seen_on, url, store_name, store_city, page_gtin) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const SHOPS = {
  USD: Array.from({ length: 24 }, (_, i) => ({ id: `014${100 + i}`, name: ['Kroger', 'Ralphs', 'Fred Meyer', 'King Soopers'][i % 4]!, st: ['CA', 'TX', 'OH', 'WA'][i % 4]! })),
  CAD: Array.from({ length: 12 }, (_, i) => ({ id: `ca${i}`, name: ['Save-On-Foods', 'Loblaws', 'Metro', 'No Frills'][i % 4]!, st: ['BC', 'ON', 'QC', 'AB'][i % 4]! })),
};
db.exec('BEGIN');
let rows = 0;
const seen = { USD: new Set<string>(), CAD: new Set<string>() };
while (rows < ROWS) {
  const p = pick(priced);
  const cur = rnd() < 0.65 ? 'USD' as const : 'CAD' as const;
  if (seen[cur].has(p.code)) { if (seen.USD.size + seen.CAD.size > priced.length * 1.9) break; continue; }
  seen[cur].add(p.code);
  const joined = rnd() < 0.67;
  const from = Math.floor(rnd() * 24);
  const shops = 1 + Math.floor(rnd() * 4);
  const days = cur === 'USD' ? 3 : 1 + Math.floor(rnd() * 2);
  const back = cur === 'USD' ? 0 : Math.floor(rnd() * 200);
  for (let s = 0; s < shops; s += 1) {
    const shop = SHOPS[cur][(from + s) % SHOPS[cur].length]!;
    const cents = Math.max(40, Math.round(p.base * (0.88 + rnd() * 0.24)));
    for (let d = 0; d < days; d += 1) {
      ins.run(joined ? p.code : null, cur === 'USD' ? 'Kroger' : 'openprices', `${shop.id}:${p.code}`, `${p.name} ${p.q}`.trim(), p.brand, cents, rnd() < 0.07 ? 'promotional' : 'regular', cur, cur === 'USD' ? 'US' : 'CA', shop.st,
        joined ? 'gtin' : 'unjoined', day(back + d), cur === 'USD' ? `https://www.kroger.com/p/${p.code}` : null, shop.name, `City ${from}`, p.code);
      rows += 1;
    }
  }
}
db.exec('COMMIT');
db.exec('ANALYZE');
const held = db.prepare('SELECT currency, count(*) AS rows, count(DISTINCT code) AS products, sum(code IS NULL) AS unjoined FROM observation GROUP BY currency').all();
db.close();

/* The questions, fixed with the data: products with their own prices, products only their category can answer, and typed words. */
const every = <T>(xs: readonly T[], n: number): T[] => Array.from({ length: n }, (_, i) => xs[Math.floor((i * xs.length) / n)]!);
const scans = [
  ...every(unpriced, 60).map((p) => ({ gtin: p.code, countryCode: 'CA' })),
  ...every(unpriced.slice(7), 40).map((p) => ({ gtin: p.code, countryCode: 'US' })),
  ...every(priced, 30).map((p) => ({ gtin: p.code, countryCode: 'CA' })),
  ...every(priced.slice(11), 30).map((p) => ({ gtin: p.code, countryCode: 'US' })),
];
const searches = [...NOUN.slice(0, 16), ...every(unpriced, 12).map((p) => p.name), 'organic milk', 'dark chocolate', 'choclate', 'strawbery jam', 'zzqqx', 'gluten free pasta', 'ket', 'pean', 'milk 1 l', 'butter 454 g', 'smoked cheese', 'cofee'];
writeFileSync(join(dir, 'questions.json'), `${JSON.stringify({ scans, searches }, null, 1)}\n`);
console.log(JSON.stringify({ products: PRODUCTS, priced: priced.length, rows, held }));
