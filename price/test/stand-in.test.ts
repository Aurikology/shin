/**
 * When the day turns or a load changes the price file, a scan is answered from the version before while the warm-up reads
 * the new one (D-313: the first scan after 19:00 in Toronto waited 18 s). Only for a day, only for 20 minutes, only
 * where the warm-up runs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openPrices } from '../src/store.ts';
import { allowStandIns, clearRangeCache, priceRangeFor, rangeCacheStats, readPoolsAside } from '../src/range.ts';
import { clearEstimateCache, estimate, estimateCacheStats } from '../src/estimate.ts';

const DAY = '2026-11-28';
const NEXT = '2026-11-29';
const AFTER = '2026-11-30';

async function withFiles(run: (s: { prices: DatabaseSync; catalogue: DatabaseSync }, path: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'stand-in-'));
  const path = join(dir, 'prices.db');
  const w = openPrices(path);
  w.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 40000)
    INSERT INTO observation (code, seller, seller_sku, seller_name, price_cents, kind, currency, country, join_method, seen_on, store_name)
    SELECT printf('%013d', 2000000 + i % 3000), 'Kroger', 'sku' || i, 'Bread number ' || i, 200 + i % 400, 'regular', 'CAD', 'CA', 'gtin', '2026-11-20', 'Shop ' || (i % 40) FROM n`);
  w.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  w.close();
  const cat = new DatabaseSync(join(dir, 'catalogue.db'));
  cat.exec(`CREATE TABLE product (code TEXT PRIMARY KEY, name TEXT NOT NULL, quantity TEXT, size_value REAL, size_unit TEXT, category_path TEXT NOT NULL DEFAULT '[]', leaf_category TEXT);
    WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 2999)
    INSERT INTO product SELECT printf('%013d', 2000000 + i), 'bread ' || i, '675 g', 675, 'g', '["en:breads"]', 'en:breads' FROM n`);
  const prices = new DatabaseSync(path, { readOnly: true });
  try {
    clearRangeCache();
    clearEstimateCache();
    allowStandIns(true, 0);
    await run({ prices, catalogue: cat }, path);
  } finally {
    allowStandIns(false);
    prices.close();
    cat.close();
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may still hold the file */ }
  }
}

type Src = { prices: DatabaseSync; catalogue: DatabaseSync };
/** What a scan does: the estimate, then the category range, as catalogue-first.ts asks for them. */
const est = (s: Src, asOf: string) => estimate({ name: 'Bread', asOf, currency: 'CAD' }, null, s);
async function range(s: Src, asOf: string): Promise<void> {
  await readPoolsAside(s, 'CAD', asOf);
  priceRangeFor({ barcode: null, size: '500 g', leafCategory: 'en:breads', categoryPath: ['en:breads'], asOf, currency: 'CAD' }, s);
}
/** A whole scan; returns how many reads of the price file it took. */
async function scan(s: Src, asOf: string): Promise<number> {
  const before = estimateCacheStats().misses + rangeCacheStats().misses;
  await est(s, asOf);
  await range(s, asOf);
  return estimateCacheStats().misses + rangeCacheStats().misses - before;
}
/** What the warm-up does. */
const warmEst = (s: Src, asOf: string) => estimate({ name: null, asOf, currency: 'CAD' }, null, { ...s, fresh: true });
const warmRange = (s: Src, asOf: string) => readPoolsAside(s, 'CAD', asOf, undefined, true);
async function warm(s: Src, asOf: string): Promise<void> {
  await warmEst(s, asOf);
  await warmRange(s, asOf);
}

test('the day after, a scan reads nothing; once the warm-up has read the new day, that one answers', async () => {
  await withFiles(async (s) => {
    await warm(s, DAY);
    assert.equal(await scan(s, NEXT), 0, 'answered by the day before');
    const before = estimateCacheStats().misses;
    for (const [read, ask] of [[warmEst, est], [warmRange, range]] as const) {
      let read_ = false;
      const reading = read(s, NEXT).then(() => { read_ = true; });
      await ask(s, NEXT);
      assert.equal(read_, false, `${read.name}: a scan is answered while the new day is still being read`);
      await reading;
    }
    assert.ok(estimateCacheStats().misses > before, 'the warm-up read the new day though the old one could answer');
    assert.equal(await scan(s, AFTER), 0, 'the new day is now the one held, so the day after it stands in');
  });
});

test('a load changed the file: the scan reads nothing until the warm-up has', async () => {
  await withFiles(async (s, path) => {
    await warm(s, DAY);
    utimesSync(path, new Date(), new Date(Date.now() + 5_000));
    assert.equal(await scan(s, DAY), 0);
  });
});

test('two days on, with it switched off, or after 20 minutes, the scan reads for itself', async (t) => {
  await withFiles(async (s) => {
    await warm(s, DAY);
    assert.ok(await scan(s, AFTER) > 0, 'two days old is not stood in for');
  });
  await withFiles(async (s) => {
    await warm(s, DAY);
    allowStandIns(false);
    assert.ok(await scan(s, NEXT) > 0, 'no warm-up, no stand-in');
  });
  await withFiles(async (s) => {
    await warm(s, DAY);
    assert.equal(await scan(s, NEXT), 0);
    const real = performance.now.bind(performance);
    t.mock.method(performance, 'now', () => real() + 21 * 60_000);
    assert.ok(await scan(s, NEXT) > 0, 'a warm-up that never came does not leave old prices standing');
    t.mock.restoreAll();
  });
});
