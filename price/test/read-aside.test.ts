/**
 * The category pools and the typed-name index are built without holding other requests (D-304: 5, 9 and 15 s of the
 * server's only thread after every restart, and the pools again every day at 19:00 in Toronto), and change no answer.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openPrices } from '../src/store.ts';
import { clearRangeCache, priceRangeFor, rangeCacheStats, readPoolsAside } from '../src/range.ts';
import { ObservedSource, clearObservedTextIndex } from '../../spine/src/sources/observed.ts';

const ASOF = '2026-11-28';
const ROWS = 150_000;

async function withFiles(run: (prices: DatabaseSync, catalogue: DatabaseSync, path: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'aside-'));
  const path = join(dir, 'prices.db');
  const w = openPrices(path);
  const cols = 'code, seller, seller_sku, seller_name, price_cents, kind, currency, country, join_method, seen_on, store_name';
  w.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${ROWS})
    INSERT INTO observation (${cols}) SELECT printf('%013d', 2000000 + i % 3000), 'Kroger', 'sku' || i, 'Bread number ' || i, 200 + i % 400, 'regular', 'CAD', 'CA', 'gtin', '2026-11-20', 'Shop ' || (i % 40) FROM n`);
  w.close();
  const cat = new DatabaseSync(join(dir, 'catalogue.db'));
  cat.exec(`CREATE TABLE product (code TEXT PRIMARY KEY, name TEXT NOT NULL, quantity TEXT, size_value REAL, size_unit TEXT, category_path TEXT NOT NULL DEFAULT '[]', leaf_category TEXT);
    WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 2999)
    INSERT INTO product SELECT printf('%013d', 2000000 + i), 'bread ' || i, '675 g', 675, 'g', '["en:breads"]', 'en:breads' FROM n`);
  const prices = new DatabaseSync(path, { readOnly: true });
  try {
    clearRangeCache();
    clearObservedTextIndex();
    await run(prices, cat, path);
  } finally {
    prices.close();
    cat.close();
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows: a source keeps its handle until it is collected */ }
  }
}

/** The longest time anything else had to wait while `work` ran, and how long the work took. */
async function longestHold(work: () => Promise<unknown>): Promise<{ hold: number; took: number }> {
  let hold = 0;
  let last = performance.now();
  let on = true;
  const turn = (): void => {
    const now = performance.now();
    hold = Math.max(hold, now - last);
    last = now;
    if (on) setImmediate(turn);
  };
  setImmediate(turn);
  const t0 = performance.now();
  await work();
  const took = performance.now() - t0;
  turn();
  on = false;
  return { hold, took };
}

test('the category pools are read in slices, once for everyone, and the range that follows is the same and reads nothing more', async () => {
  await withFiles(async (prices, catalogue) => {
    const ask = () => priceRangeFor({ barcode: null, size: '500 g', leafCategory: 'en:breads', categoryPath: ['en:breads'], asOf: ASOF, currency: 'CAD' }, { prices, catalogue });
    const direct = ask();
    clearRangeCache();
    const r = await longestHold(() => Promise.all([1, 2, 3].map(() => readPoolsAside({ prices, catalogue }, 'CAD', ASOF))));
    assert.equal(rangeCacheStats().misses, 1, 'three callers, one read');
    assert.ok(r.hold < r.took / 3 && r.hold < 1_000, `held ${Math.round(r.hold)} ms of ${Math.round(r.took)} ms`);
    assert.deepEqual(ask(), direct);
    assert.equal(rangeCacheStats().misses, 1, 'the range found the pools kept');
  });
});

test('the typed-name index is built in slices, once for everyone, and finds the same row', async () => {
  await withFiles(async (_prices, _catalogue, path) => {
    const source = new ObservedSource(path);
    const ask = () => source.identify({ text: 'bread number 777', category: 'grocery' });
    let got: unknown[] = [];
    const r = await longestHold(async () => { got = await Promise.all([ask(), ask()]); });
    assert.ok(r.hold < r.took / 3 && r.hold < 1_000, `held ${Math.round(r.hold)} ms of ${Math.round(r.took)} ms`);
    assert.ok(got[0]);
    assert.deepEqual(got[0], got[1]);
    assert.deepEqual(await ask(), got[0]);
  });
});

test('a failed read ahead is not kept, and a handle with no file is left to the range itself', async () => {
  await withFiles(async (prices, catalogue) => {
    const mem = new DatabaseSync(':memory:');
    await readPoolsAside({ prices: mem, catalogue }, 'CAD', ASOF);
    await readPoolsAside({ prices, catalogue: null }, 'CAD', ASOF);
    assert.equal(rangeCacheStats().misses, 0);
    const bad = new DatabaseSync(join(tmpdir(), `bad-${process.pid}.db`));
    await assert.rejects(readPoolsAside({ prices: bad, catalogue }, 'CAD', ASOF));
    await assert.rejects(readPoolsAside({ prices: bad, catalogue }, 'CAD', ASOF));
    bad.close();
    rmSync(join(tmpdir(), `bad-${process.pid}.db`), { force: true });
    mem.close();
  });
});
