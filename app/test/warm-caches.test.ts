/**
 * The cache warm-up (src/warm-caches.ts): a first pass builds each currency's estimate rows and range pools, a
 * second pass on the same files and day builds nothing, a changed price file is built again, and a missing price
 * file is a quiet no-op. After the warm pass, the same reads a scan makes are cache hits, not misses.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openPrices, recordObservation, type ObservationRow } from '../../price/src/store.ts';
import { clearRangeCache, priceRangeFor, rangeCacheStats } from '../../price/src/range.ts';
import { clearEstimateCache, estimateCacheStats } from '../../price/src/estimate.ts';
import { warmPriceCaches } from '../src/warm-caches.ts';

const PATH = ['en:breads'];
const obs = (over: Partial<ObservationRow>): ObservationRow => ({
  code: null, seller: 'Walmart', sellerSku: 'sku', sellerName: 'Whole wheat bread', sellerBrand: null, priceCents: 300, kind: 'regular',
  unitPriceCents: null, unitLabel: null, currency: 'CAD', country: 'CA', region: null, joinMethod: 'gtin', seenOn: '2026-09-20',
  url: null, imageUrl: null, inStock: null, ...over,
});

function files(dir: string): { prices: string; catalogue: string } {
  const prices = join(dir, 'prices.db');
  const catalogue = join(dir, 'catalogue.db');
  const cat = new DatabaseSync(catalogue);
  cat.exec(`CREATE TABLE product (code TEXT PRIMARY KEY, name TEXT NOT NULL, quantity TEXT, size_value REAL, size_unit TEXT,
    category_path TEXT NOT NULL DEFAULT '[]', leaf_category TEXT)`);
  const ins = cat.prepare('INSERT INTO product (code, name, quantity, size_value, size_unit, category_path, leaf_category) VALUES (?,?,?,?,?,?,?)');
  const w = openPrices(prices);
  for (let n = 1; n <= 6; n++) {
    const code = String(2000 + n).padStart(13, '0');
    ins.run(code, `bread ${n}`, '675 g', 675, 'g', JSON.stringify(PATH), 'en:breads');
    recordObservation(w, obs({ code, sellerSku: `c${n}`, priceCents: 250 + n * 20 }));
    recordObservation(w, obs({ code, sellerSku: `u${n}`, priceCents: 200 + n * 20, currency: 'USD', country: 'US' }));
  }
  w.close();
  cat.close();
  return { prices, catalogue };
}

test('a first pass builds both currencies, a second builds nothing, and a scan after it reads from the cache', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'warm-caches-'));
  const f = files(dir);
  const catalogue = new DatabaseSync(f.catalogue, { readOnly: true });
  try {
    clearRangeCache();
    clearEstimateCache();
    const deps = { pricesPath: f.prices, catalogue: () => catalogue, currencies: ['CAD', 'USD'], asOf: () => '2026-09-27' };
    const first = await warmPriceCaches(deps);
    for (const piece of ['estimate CAD', 'range CAD', 'estimate USD', 'range USD']) assert.ok(first.built.includes(piece), `${piece} built (${first.built})`);
    const second = await warmPriceCaches(deps);
    assert.deepEqual(second.built.filter((b) => b !== 'name index'), [], 'nothing rebuilt on the same files and day');

    const misses = rangeCacheStats().misses;
    const prices = new DatabaseSync(f.prices, { readOnly: true });
    const r = priceRangeFor({ barcode: String(2001).padStart(13, '0'), leafCategory: 'en:breads', categoryPath: PATH, asOf: '2026-09-27', currency: 'CAD' }, { prices, catalogue });
    prices.close();
    assert.equal(rangeCacheStats().misses, misses, 'the scan-shaped read was a cache hit');
    assert.ok(r, 'the range ladder answered');

    const w = openPrices(f.prices);
    recordObservation(w, obs({ code: String(2001).padStart(13, '0'), sellerSku: 'new', priceCents: 333 }));
    w.close();
    const third = await warmPriceCaches(deps);
    assert.ok(third.built.includes('estimate CAD') && third.built.includes('range CAD'), `a changed file is built again (${third.built})`);
    assert.ok(estimateCacheStats().slots >= 2);
  } finally {
    catalogue.close();
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows keeps read handles until exit */ }
  }
});

test('no price file: nothing to build, no throw', async () => {
  const r = await warmPriceCaches({ pricesPath: join(tmpdir(), 'no-such-prices.db'), catalogue: () => null, currencies: ['CAD'] });
  assert.deepEqual(r.built, []);
});
