/** A price file without one of the first columns is a fault, and is read as one; a column added later may be missing. */
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openPrices, recordObservation } from '../src/store.ts';
import { clearEstimateCache, estimate } from '../src/estimate.ts';

const CODE = '0064100238220';

async function basisWithout(column: string | null): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'missing-column-'));
  const file = join(dir, 'prices.db');
  try {
    const made = openPrices(':memory:');
    for (const [i, seller] of ['a', 'b', 'c', 'd', 'e', 'f'].entries()) {
      recordObservation(made, {
        code: CODE, seller, sellerSku: `s${i}`, sellerName: 'Corn Flakes 500 g', sellerBrand: 'K', priceCents: 400 + i, kind: 'regular', unitPriceCents: null,
        unitLabel: null, currency: 'CAD', country: 'CA', region: null, joinMethod: 'gtin', seenOn: '2026-12-20', url: null, imageUrl: null, inStock: null,
      });
    }
    // The same table with the column left out, rather than dropped: an index or a view may name it.
    const names = (made.prepare('PRAGMA table_info(observation)').all() as { name: string }[]).map((c) => c.name).filter((n) => n !== column);
    const file2 = new DatabaseSync(file);
    file2.exec(`CREATE TABLE observation (${names.join(', ')})`);
    const put = file2.prepare(`INSERT INTO observation VALUES (${names.map(() => '?').join(',')})`);
    for (const r of made.prepare(`SELECT ${names.join(', ')} FROM observation`).all()) put.run(...(Object.values(r) as string[]));
    file2.close();
    made.close();
    clearEstimateCache();
    const prices = new DatabaseSync(file, { readOnly: true });
    const { verdict } = await estimate({ barcode: CODE, name: 'Corn Flakes 500 g', currency: 'CAD', asOf: '2026-12-25' }, null, { prices, catalogue: null });
    prices.close();
    return verdict.basis;
  } finally {
    clearEstimateCache();
    rmSync(dir, { recursive: true, force: true });
  }
}

test('a price file missing a first column is not read as if the column were empty; one added later may be missing', async () => {
  mock.method(console, 'error', () => {});
  mock.method(console, 'warn', () => {});
  try {
    assert.equal(await basisWithout(null), 'own_prices');
    assert.equal(await basisWithout('store_city'), 'own_prices');
    // The link is what a shop we may not use is known by (source-rights.ts).
    for (const column of ['url', 'kind', 'region', 'seller_name', 'seller_brand', 'seller_sku']) assert.notEqual(await basisWithout(column), 'own_prices', column);
  } finally {
    mock.restoreAll();
  }
});
