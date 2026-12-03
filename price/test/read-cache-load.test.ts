/**
 * The whole-currency reads while the price file is being loaded (D-295, 2026-12-02). The daily Kroger load changes the
 * file every few seconds for over an hour and adds about 225,000 rows a day: the server must hold one copy, not one per
 * request, and its size must not grow with each day's reload of the same prices. Answers must not change.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openPrices, recordObservation, type ObservationRow } from '../src/store.ts';
import { clearEstimateCache, estimate, estimateCacheStats, estimateHeldRows } from '../src/estimate.ts';
import { stillServes } from '../src/range.ts';

const NOW = '2026-11-28';
function obs(over: Partial<ObservationRow> = {}): ObservationRow {
  return {
    code: '2000000', seller: 'Kroger', sellerSku: 's', sellerName: 'Beans 500 g', sellerBrand: null, priceCents: 400, kind: 'regular',
    unitPriceCents: null, unitLabel: null, currency: 'USD', country: 'US', region: 'OH', joinMethod: 'gtin', seenOn: '2026-11-20', url: null,
    imageUrl: null, inStock: 1 as never, storeName: 'Kroger A', storeCity: null, storeOsm: null, ...over,
  };
}
async function withFile(fill: (db: DatabaseSync) => void, run: (path: string, read: () => DatabaseSync) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'cache-load-'));
  const open: DatabaseSync[] = [];
  try {
    clearEstimateCache();
    const path = join(dir, 'prices.db');
    const w = openPrices(path);
    try {
      w.exec('BEGIN');
      fill(w);
      w.exec('COMMIT');
    } finally {
      w.close();
    }
    await run(path, () => { const d = new DatabaseSync(path, { readOnly: true }); open.push(d); return d; });
  } finally {
    clearEstimateCache();
    for (const d of open) if (d.isOpen) d.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test('requests that arrive while the file keeps changing share one read at a time', async () => {
  await withFile(
    (w) => { for (let n = 0; n < 40_000; n++) recordObservation(w, obs({ code: String(2_000_000 + n), sellerSku: `s${n}` })); },
    async (path, read) => {
      const w = openPrices(path);
      const prices = read();
      const asks: Promise<unknown>[] = [];
      for (let n = 0; n < 6; n++) {
        asks.push(estimate({ name: null, barcode: '2000000', asOf: NOW, currency: 'USD' }, null, { prices, catalogue: null }));
        recordObservation(w, obs({ sellerSku: `new${n}`, code: String(9_000_000 + n) })); // the file is another version now
        await new Promise<void>((r) => { setImmediate(r); });
      }
      const got = await Promise.all(asks);
      w.close();
      assert.equal(estimateCacheStats().misses, 1, 'each request started its own read of every price');
      for (const g of got) assert.deepEqual(g, got[0]);
    },
  );
});

test('a slow read serves its file and day for ten minutes; a new day, another file or a fast read does not', () => {
  const held = { version: 'f|1#c|1#d', same: 'f#c#d', readAt: performance.now(), readMs: 30_000 };
  assert.equal(stillServes(held, { version: 'f|2#c|1#d', same: 'f#c#d' }), true, 'the file moved on: kept for now');
  assert.equal(stillServes({ ...held, readAt: performance.now() - 11 * 60_000 }, { version: 'f|2#c|1#d', same: 'f#c#d' }), false, 'ten minutes are up');
  assert.equal(stillServes(held, { version: 'f|1#c|1#e', same: 'f#c#e' }), false, 'a new day');
  assert.equal(stillServes(held, { version: 'g|1#c|1#d', same: 'g#c#d' }), false, 'another file');
  assert.equal(stillServes({ ...held, readMs: 20 }, { version: 'f|2#c|1#d', same: 'f#c#d' }), false, 'a fast read is repeated on any change');
});

test('reloading the same prices every day does not grow what the server holds', async () => {
  const sizes: number[] = [];
  for (const days of [1, 8]) {
    await withFile(
      (w) => { for (let d = 1; d <= days; d++) for (let n = 0; n < 500; n++) recordObservation(w, obs({ code: String(2_000_000 + n), sellerSku: `s${n}`, seenOn: `2026-11-1${d}` })); },
      async (_path, read) => {
        await estimate({ name: null, asOf: NOW, currency: 'USD' }, null, { prices: read(), catalogue: null });
        sizes.push(estimateHeldRows());
      },
    );
  }
  assert.ok(sizes[1]! <= sizes[0]! * 2, `held ${sizes[0]} rows for one day and ${sizes[1]} for eight`);
});

test('the scanned item keeps its own older prices, in every spelling and from a page barcode, in file order', async () => {
  await withFile(
    (w) => {
      recordObservation(w, obs({ code: '0012345678905', sellerSku: 'a', seenOn: '2026-11-10', priceCents: 300 }));
      recordObservation(w, obs({ code: '0012345678905', sellerSku: 'a', seenOn: '2026-11-11', priceCents: 310 }));
      recordObservation(w, obs({ code: '12345678905', sellerSku: 'b', storeName: 'B', seenOn: '2026-11-12', priceCents: 320 }));
      recordObservation(w, obs({ code: null, sellerSku: 'c', storeName: 'C', seenOn: '2026-11-13', priceCents: 330 }));
      w.exec("UPDATE observation SET page_gtin = '00012345678905' WHERE seller_sku = 'c'");
      recordObservation(w, obs({ code: '000000012345678905', sellerSku: 'd', storeName: 'D', seenOn: '2026-11-14', priceCents: 340 })); // no spelling makes this
    },
    async (_path, read) => {
      const r = await estimate({ name: null, barcode: '012345678905', asOf: NOW, currency: 'USD' }, null, { prices: read(), catalogue: null });
      assert.deepEqual((r as unknown as { verdict: { dots: { cents: number }[] } }).verdict.dots.map((d) => d.cents), [340, 330, 320, 310, 300]);
    },
  );
});

test('a scan looks its own rows up by index, never by reading every row with no barcode', async () => {
  await withFile(
    (w) => {
      recordObservation(w, obs({ code: '0012345678905', sellerSku: 'a' }));
      recordObservation(w, obs({ code: null, sellerSku: 'c', storeName: 'C' }));
      w.exec("UPDATE observation SET page_gtin = '00012345678905' WHERE seller_sku = 'c'");
    },
    async (_path, read) => {
      const db = read();
      const asked: string[] = [];
      const prepare = db.prepare.bind(db);
      db.prepare = ((sql: string) => { asked.push(sql); return prepare(sql); }) as typeof db.prepare;
      await estimate({ name: null, barcode: '012345678905', asOf: NOW, currency: 'USD' }, null, { prices: db, catalogue: null });
      const own = asked.filter((s) => s.includes('page_gtin = ?'));
      assert.equal(own.length, 1, 'the own-row read was not found');
      const plan = (prepare('EXPLAIN QUERY PLAN ' + own[0]).all(...Array(own[0]!.split('?').length - 1).fill('x')) as { detail: string }[]).map((r) => r.detail);
      assert.ok(plan.some((p) => p.includes('observation_rejoinable (page_gtin=?)')), plan.join(' / '));
      assert.ok(!plan.some((p) => p.startsWith('SCAN')), plan.join(' / '));
      assert.ok(!own[0]!.includes('page_gtin IN'), 'a list there makes SQLite read every row with no barcode');
    },
  );
});

test('the product list is built once for a snapshot, and answers the same as building it per scan', async () => {
  await withFile(
    (w) => { for (let n = 0; n < 300; n++) recordObservation(w, obs({ code: String(2_000_000 + n), sellerSku: `s${n}`, priceCents: 200 + n })); },
    async (_path, read) => {
      const db = read();
      const ask = (code: string, extra: object = {}) => estimate({ name: null, barcode: code, asOf: NOW, currency: 'USD' }, null, { prices: db, catalogue: null, ...extra });
      const shared = [];
      for (const c of ['2000000', '2000150', '2000000', '2000299']) shared.push(await ask(c));
      const alone = [];
      for (const c of ['2000000', '2000150', '2000000', '2000299']) { clearEstimateCache(); alone.push(await ask(c, { categoryOfUnbarcoded: () => null })); }
      assert.deepEqual(shared, alone);
    },
  );
});

test('a read that breaks off is not kept: the next request reads the prices', async () => {
  await withFile(
    (w) => { for (let n = 0; n < 60_000; n++) recordObservation(w, obs({ code: String(2_000_000 + n), sellerSku: `s${n}` })); },
    async (_path, read) => {
      const dying = read();
      const first = estimate({ name: null, barcode: '2000000', asOf: NOW, currency: 'USD' }, null, { prices: dying, catalogue: null });
      await new Promise<void>((r) => { setTimeout(r, 120); });
      dying.close();
      await first.catch(() => undefined);
      const r = await estimate({ name: null, barcode: '2000000', asOf: NOW, currency: 'USD' }, null, { prices: read(), catalogue: null });
      assert.equal((r as { verdict: { basis: string } }).verdict.basis, 'own_prices');
      assert.ok(estimateHeldRows() >= 60_000, `the broken read was kept: ${estimateHeldRows()} rows`);
    },
  );
});
