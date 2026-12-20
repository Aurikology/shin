/**
 * A price typed AFTER the answer helps the next shopper exactly as one typed before it did.
 *
 * The receipt design answers at the tap and asks for the price afterwards, so the price no longer rides in the scan
 * request: it arrives at /api/scan-price. Until 2026-12-20 that route wrote the scan row and a shopper report but never
 * filed the price for the next shopper, so moving the question would have stopped every typed price from counting.
 *
 * Over a real socket, on a two-product fixture: one with two shop prices, one with none.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import type { AddressInfo } from 'node:net';

const dir = mkdtempSync(join(tmpdir(), 'shin-late-price-'));
const correctionsPath = join(dir, 'corrections.db');
process.env.SHIN_SCANS = join(dir, 'scans.db');
process.env.SHIN_REPEAT_CACHE = join(dir, 'repeat-cache.db');
process.env.SHIN_GAPS = join(dir, 'gaps.db');
process.env.SHIN_CORRECTIONS = correctionsPath;
process.env.SHIN_PHOTOS = join(dir, 'photos');
process.env.SHIN_CATALOGUE = join(dir, 'no-catalogue.db');
process.env.SHIN_PRICES = join(dir, 'prices.db');
process.env.SHIN_RANGE_ASK_STORE_PATH = join(dir, 'range-ask.json');
process.env.SHIN_CATALOGUE_FIRST = '1';
process.env.PORT = '0';
delete process.env.SHIN_INVITE_CODE;

function withCheck(body: string): string {
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) sum += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
  return body + String((10 - (sum % 10)) % 10);
}
const BARE = withCheck('006810009001'); // no price held
const SHOPS = withCheck('006810009002'); // two shop prices, 599 and 649
const PB = '["en:spreads","en:peanut-butters"]';
const today = new Date().toISOString().slice(0, 10);

const { openCatalogue, rebuildFts } = await import('../../catalogue/src/schema.ts');
const { rebuildCategoriesFromPaths } = await import('../../catalogue/test/helpers/path-taxonomy.ts');
const { Catalogue } = await import('../../catalogue/src/search.ts');
const catDb = openCatalogue(':memory:');
{
  const insert = catDb.prepare(`
    INSERT INTO product (code, name, name_en, name_fr, brands, quantity, size_value,
      size_unit, category_path, leaf_category, allergens, sold_in_canada, source)
    VALUES (?,?,?,NULL,?,?,?,?,?,?,'[]',1,'test')`);
  insert.run(BARE, 'Crunchy Peanut Butter', 'Crunchy Peanut Butter', 'Testco', '1 kg', 1000, 'g', PB, 'en:peanut-butters');
  insert.run(SHOPS, 'Smooth Peanut Butter', 'Smooth Peanut Butter', 'Testco', '1 kg', 1000, 'g', PB, 'en:peanut-butters');
  rebuildFts(catDb);
  rebuildCategoriesFromPaths(catDb);
}
const NO_EMBEDDER = {
  id: 'test:none',
  dim: 384,
  async embedPassages() { throw new Error('vector arm should be off'); },
  async embedQuery() { throw new Error('vector arm should be off'); },
};
const catalogue = new Catalogue(catDb, NO_EMBEDDER as unknown as ConstructorParameters<typeof Catalogue>[1]);

const { openPrices, recordObservation } = await import('../../price/src/store.ts');
{
  const prices = openPrices(process.env.SHIN_PRICES!);
  for (const [seller, store, cents] of [['alpha', 'Alpha One', 599], ['beta', 'Beta One', 649]] as const) {
    recordObservation(prices, {
      code: SHOPS, seller, sellerSku: `SKU-${seller}`, sellerName: `${store} item`, sellerBrand: null, priceCents: cents,
      kind: 'regular', unitPriceCents: null, unitLabel: null, currency: 'CAD', country: 'CA', region: 'ON', joinMethod: 'gtin',
      seenOn: today, url: null, imageUrl: null, inStock: null, storeName: store, storeCity: null, basePriceCents: null,
    });
  }
  prices.close();
}

const { server, setCatalogueForTests, setCatalogueFirstForTests } = await import('../server.ts');
let base = '';
before(async () => {
  if (!server.listening) await new Promise<void>((r) => server.once('listening', () => r()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  setCatalogueForTests(catalogue);
  setCatalogueFirstForTests({ searcher: catalogue, db: catDb });
});
after(async () => {
  setCatalogueForTests(null);
  setCatalogueFirstForTests(null);
  await new Promise<void>((r) => server.close(() => r()));
  try { catDb.close(); rmSync(dir, { recursive: true, force: true }); } catch { /* the OS will take it */ }
});

type Body = Record<string, any>;
async function scan(gtin: string, device: string, { price = 0, from = '' } = {}): Promise<Body> {
  const r = await fetch(`${base}/api/identify?gtin=${gtin}&deviceId=${device}&countryCode=CA&region=Ontario${price ? `&shelfPriceCents=${price}` : ''}`, {
    headers: from ? { 'cf-connecting-ip': from } : {},
  });
  assert.equal(r.status, 200);
  return (await r.json()) as Body;
}
async function late(device: string, scanId: number, priceCents: number, from = ''): Promise<Body> {
  const r = await fetch(`${base}/api/scan-price`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(from ? { 'cf-connecting-ip': from } : {}) },
    body: JSON.stringify({ deviceId: device, scanId, priceCents, countryCode: 'CA', region: 'Ontario' }),
  });
  assert.equal(r.status, 200);
  return (await r.json()) as Body;
}
function filed(device: string): Body[] {
  const db = new DatabaseSync(correctionsPath, { readOnly: true });
  try {
    return db.prepare('SELECT * FROM shopper_price WHERE device_id = ? ORDER BY id').all(device) as Body[];
  } catch {
    return [];
  } finally {
    db.close();
  }
}

test('a price sent after the answer is filed as one sent with the scan is: same product, region, network and day', async () => {
  const early = await scan(BARE, 'lp-early', { price: 649, from: '203.0.113.9' });
  assert.equal(early.contributed, true);
  const answer = await scan(BARE, 'lp-late', { from: '203.0.113.9' });
  assert.equal(answer.contributed, false, 'nothing was typed yet');
  const res = await late('lp-late', answer.scanId, 649, '203.0.113.9');
  assert.equal(res.stored, true);
  assert.equal(res.contributed, true, JSON.stringify(res));
  assert.equal(res.pricesAdded, 1);
  const same = ({ code, price_cents, region, seen_on, net_hash }: Body) => ({ code, price_cents, region, seen_on, net_hash });
  assert.equal(filed('lp-late').length, 1);
  assert.deepEqual(same(filed('lp-late')[0]!), same(filed('lp-early')[0]!));
});

test('three late prices from two networks become the next shopper\'s answer, as early ones do', async () => {
  // lp-early and lp-late above share one network; this third phone is on another.
  const third = await scan(BARE, 'lp-third', { from: '198.51.100.77' });
  assert.notEqual(third.verdict?.basis, 'own_prices');
  assert.equal((await late('lp-third', third.scanId, 639, '198.51.100.77')).contributed, true);
  const next = await scan(BARE, 'lp-next');
  assert.equal(next.verdict.basis, 'own_prices');
  assert.equal(next.verdict.centreCents, 649);
});

test('the same price twice files once, and a corrected price replaces the first', async () => {
  const { scanId } = await scan(SHOPS, 'lp-fix');
  assert.equal((await late('lp-fix', scanId, 699)).contributed, true);
  assert.equal((await late('lp-fix', scanId, 699)).contributed, true);
  assert.deepEqual(filed('lp-fix').map((r) => r.price_cents), [699]);
  const fixed = await late('lp-fix', scanId, 599);
  assert.equal(fixed.contributed, true);
  assert.equal(fixed.pricesAdded, 1, 'still one voice');
  assert.deepEqual(filed('lp-fix').map((r) => r.price_cents), [599]);
});

test('a price that rode in the scan and is then sent again, as the app does today, is still one price', async () => {
  const { scanId, contributed } = await scan(SHOPS, 'lp-both', { price: 620 });
  assert.equal(contributed, true);
  assert.equal((await late('lp-both', scanId, 620)).contributed, true);
  assert.deepEqual(filed('lp-both').map((r) => r.price_cents), [620]);
  assert.equal((await late('lp-both', scanId, 640)).contributed, true, 'a correction of that same scan');
  assert.deepEqual(filed('lp-both').map((r) => r.price_cents), [640]);
});

test('another phone\'s scan is refused and nothing is filed', async () => {
  const { scanId } = await scan(SHOPS, 'lp-owner');
  const res = await late('lp-thief', scanId, 620);
  assert.equal(res.stored, false);
  assert.notEqual(res.contributed, true);
  assert.equal(filed('lp-thief').length + filed('lp-owner').length, 0);
});

test('the typo guard judges a late price by the answer the shopper saw', async () => {
  const { scanId } = await scan(SHOPS, 'lp-typo');
  const res = await late('lp-typo', scanId, 6200);
  assert.equal(res.stored, true, 'the scan keeps what was typed');
  assert.equal(res.contributed, false);
  assert.equal(res.contributedWhy, 'typo_guard');
  assert.equal(filed('lp-typo').length, 0);
});
