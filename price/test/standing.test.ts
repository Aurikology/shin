/** standing.ts: a start reads one or two rows a listing and answers exactly what reading every row answers. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openPrices, recordObservation } from '../src/store.ts';
import { ALIKE, standingNames, standingRows, updateStanding } from '../src/standing.ts';
import { DECIDING, estimate, clearEstimateCache } from '../src/estimate.ts';
import { priceRangeFor, clearRangeCache } from '../src/range.ts';
import { openCatalogue } from '../../catalogue/src/schema.ts';

const TODAY = '2026-12-25';
const day = (back: number) => new Date(Date.parse(TODAY) - back * 864e5).toISOString().slice(0, 10);
const LEAF = 'en:breads';
const CODES = Array.from({ length: 14 }, (_, i) => `00600000000${String(i).padStart(2, '0')}`);

function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function files() {
  const dir = mkdtempSync(join(tmpdir(), 'shin-standing-'));
  const db = openPrices(join(dir, 'prices.db'));
  // Any seller may be written: the registry is another file's test.
  for (const t of db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'observation_source_registered%'").all() as { name: string }[]) db.exec(`DROP TRIGGER ${t.name}`);
  const cat = openCatalogue(join(dir, 'catalogue.db'));
  const p = cat.prepare('INSERT INTO product (code, name, size_value, size_unit, quantity, category_path, leaf_category, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  CODES.forEach((c, i) => p.run(c, `bread ${i}`, 400 + 20 * i, 'g', `${400 + 20 * i} g`, JSON.stringify([LEAF]), LEAF, 'openfoodfacts'));
  return { dir, db, cat, close() { db.close(); cat.close(); rmSync(dir, { recursive: true, force: true }); } };
}

const COLUMNS = ['code', 'seller', 'seller_sku', 'seller_name', 'price_cents', 'kind', 'currency', 'country', 'region', 'join_method', 'seen_on', 'url', 'in_stock', 'store_name',
  'page_gtin', 'base_price_cents', 'is_sale', 'capture_tile_id', 'price_verified', 'seen_on_unknown'];
const put = (db: DatabaseSync, row: Record<string, string | number | null>) => {
  const all: Record<string, string | number | null> = { seller: 'Kroger', seller_name: 'bread', kind: 'regular', currency: 'USD', country: 'US', join_method: 'gtin', price_verified: 0, ...row };
  const names = COLUMNS.filter((c) => all[c] !== undefined);
  db.prepare(`INSERT OR IGNORE INTO observation (${names.join(',')}) VALUES (${names.map(() => '?').join(',')})`).run(...names.map((c) => all[c]!));
};

function randomRow(r: () => number, back: number) {
  const i = Math.floor(r() * CODES.length);
  const shop = Math.floor(r() * 4);
  const odd = r();
  // A listing mostly stays what it is from day to day, as in a real load, and now and then changes.
  const joined = (i + shop) % 4 !== 0;
  return {
    code: joined ? CODES[i]! : i % 2 ? '' : null, page_gtin: joined && r() < 0.98 ? null : CODES[i]!, seller: shop < 3 ? 'Kroger' : 'openprices', seller_sku: `${shop}:${i}`,
    seller_name: `bread ${i} ${r() < 0.95 ? 0 : 1}`, price_cents: odd < 0.02 ? 0 : 200 + Math.floor(r() * 400), kind: r() < 0.95 ? 'regular' : 'promotional', currency: i % 5 ? 'USD' : 'CAD',
    region: r() < 0.97 ? 'OH' : 'TX', store_name: `Shop ${shop % 3}`, seen_on: odd > 0.98 ? 'soon' : odd > 0.96 ? day(-5) : day(back), url: r() < 0.97 ? `https://www.kroger.com/p/${i}` : 'https://shop.example.com/p',
    in_stock: r() < 0.9 ? null : r() < 0.5 ? 0 : 1, base_price_cents: r() < 0.9 ? null : 150 + Math.floor(r() * 300), is_sale: r() < 0.96 ? null : 1,
    capture_tile_id: r() < 0.97 ? null : 1, price_verified: r() < 0.03 ? 1 : 0, seen_on_unknown: r() < 0.97 ? null : 1,
  };
}

/** Every answer a start's reads feed: scans, unknown barcodes and bare names, both currencies. */
async function answers(prices: DatabaseSync, catalogue: DatabaseSync, asOf: string) {
  clearEstimateCache();
  clearRangeCache();
  const out: unknown[] = [];
  for (const currency of ['USD', 'CAD']) {
    for (const code of [...CODES, '0069999999999']) {
      out.push(await estimate({ name: 'bread', barcode: code, asOf, currency, categoryPath: [LEAF] } as never, null, { prices, catalogue }));
      out.push(priceRangeFor({ barcode: code, size: '500 g', leafCategory: LEAF, categoryPath: [LEAF], asOf, currency }, { prices, catalogue }));
    }
    out.push(await estimate({ name: 'bread 3', asOf, currency } as never, null, { prices, catalogue }));
  }
  return JSON.stringify(out);
}

test('every column a price is judged by is in the list\'s test of likeness', () => {
  const own = new Set(['rowid', 'price_cents', 'base_price_cents', 'seen_on']);
  assert.deepEqual(DECIDING.filter((c) => !own.has(c) && !(ALIKE as readonly string[]).includes(c)), []);
});

for (const seed of (process.env.STANDING_SEEDS ?? '1,2,3').split(',').map(Number)) {
  test(`random loads, corrections and removals: the same answers with the list and without (seed ${seed})`, async () => {
    const f = files();
    try {
      const r = rng(seed);
      let listed = 0;
      for (let round = 0; round < 4; round += 1) {
        for (let i = 0; i < 260; i += 1) put(f.db, randomRow(r, 40 - round * 8 - Math.floor(r() * 8)));
        const edit = (sql: string) => f.db.prepare(sql).run(`${Math.floor(r() * 4)}:${Math.floor(r() * CODES.length)}`);
        const check = async (when: string, trusted = true) => {
          assert.equal(standingRows(f.db, 'rowid', 'USD', TODAY) !== null, trusted, `round ${round}, ${when}: the list is used`);
          const withList = await answers(f.db, f.cat, TODAY);
          f.db.exec('ALTER TABLE standing_state RENAME TO standing_state_away');
          const without = await answers(f.db, f.cat, TODAY);
          const every = f.db.prepare('SELECT rowid, seller_name FROM observation WHERE code IS NOT NULL ORDER BY rowid').all().map((x) => Object.values(x));
          f.db.exec('ALTER TABLE standing_state_away RENAME TO standing_state');
          assert.equal(withList, without, `round ${round}, ${when}`);
          if (!trusted) return;
          const names = [...standingNames(f.db, 'rowid, seller_name', 'AND code IS NOT NULL')!].map((x) => Object.values(x));
          const firsts = (rows: unknown[][]) => [...new Map(rows.map((x) => [x[1], x[0]] as const).reverse())].sort();
          assert.deepEqual(firsts(names), firsts(every), `round ${round}, ${when}: the first row of each name`);
        };
        listed = updateStanding(f.db, TODAY, 97).listed;
        await check('brought up to date');
        put(f.db, randomRow(r, 0));
        await check('a row loaded since');
        // The row the list ends at stays, or the list is rightly not trusted: that is the last round's case.
        const end = `rowid <> ${(f.db.prepare('SELECT through FROM standing_state').get() as { through: number }).through}`;
        edit(`DELETE FROM observation WHERE seller_sku = ? AND seen_on > '${day(12)}' AND ${end}`);
        edit(`DELETE FROM observation WHERE seller_sku = ? AND ${end}`);
        edit("UPDATE observation SET kind = 'promotional' WHERE seller_sku = ? AND price_cents % 2 = 0");
        edit("UPDATE observation SET price_cents = 333, seller_sku = seller_sku || 'x' WHERE seller_sku = ? AND " + end);
        await check('corrections and removals since');
        if (round < 3) continue;
        f.db.exec('DELETE FROM observation WHERE rowid IN (SELECT rowid FROM observation ORDER BY rowid DESC LIMIT 3)');
        put(f.db, randomRow(r, 0));
        await check('the last listed row gone', false);
      }
      const rows = (f.db.prepare('SELECT count(*) AS n FROM observation').get() as { n: number }).n;
      assert.ok(listed < rows * 0.6, `${listed} of ${rows}`);
    } finally {
      f.close();
    }
  });
}

test('thirty days of one listing are two rows to a start, and a price change moves the newest', () => {
  const f = files();
  try {
    for (let d = 30; d > 0; d -= 1) put(f.db, { code: CODES[0]!, seller_sku: 'a', price_cents: 300 + d, seen_on: day(d) });
    assert.deepEqual(updateStanding(f.db, TODAY), { rows: 30, listed: 2, fresh: true });
    put(f.db, { code: CODES[0]!, seller_sku: 'a', price_cents: 299, seen_on: TODAY });
    assert.deepEqual(updateStanding(f.db, TODAY), { rows: 1, listed: 2, fresh: false });
    assert.deepEqual([...standingRows(f.db, 'price_cents', 'USD', TODAY)!].map((r) => ({ ...r })[0]), [330, 299]);
  } finally {
    f.close();
  }
});

test('a listed price that is removed or corrected leaves the one before it standing', () => {
  for (const edit of [
    "DELETE FROM observation WHERE seller_sku = 'a' AND price_cents = 301",
    "UPDATE observation SET kind = 'promotional' WHERE seller_sku = 'a' AND price_cents = 301",
    "UPDATE observation SET seller_sku = 'c' WHERE seller_sku = 'a' AND price_cents = 301",
  ]) {
    const f = files();
    try {
      for (let d = 9; d > 0; d -= 1) for (const s of ['a', 'b']) put(f.db, { code: CODES[0]!, seller_sku: s, price_cents: 300 + d, seen_on: day(d) });
      updateStanding(f.db, TODAY);
      f.db.exec(edit);
      const a = [...standingRows(f.db, 'price_cents', 'USD', TODAY, "AND seller_sku = 'a' AND kind = 'regular'")!].map((r) => Object.values(r)[0]);
      assert.ok(a.includes(302), `${edit}: ${a.join()}`);
      put(f.db, { code: CODES[0]!, seller_sku: 'a', price_cents: 310, seen_on: TODAY });
      updateStanding(f.db, TODAY);
      const after = [...standingRows(f.db, 'price_cents', 'USD', TODAY, "AND seller_sku = 'a' AND kind = 'regular'")!].map((r) => Object.values(r)[0]);
      assert.deepEqual(after, [309, 310], 'and the next load makes it short again');
    } finally {
      f.close();
    }
  }
});

test('a new row under a row number that was used before is read', () => {
  const f = files();
  try {
    for (let d = 9; d > 0; d -= 1) put(f.db, { code: CODES[0]!, seller_sku: 'a', price_cents: 300 + d, seen_on: day(d) });
    updateStanding(f.db, TODAY);
    f.db.exec('DELETE FROM observation WHERE rowid >= 8');
    put(f.db, { code: CODES[1]!, seller_sku: 'new', price_cents: 777, seen_on: day(1) }); // rowid 8
    put(f.db, { code: CODES[0]!, seller_sku: 'a', price_cents: 301, seen_on: day(1) }); // rowid 9, as the list ended
    assert.ok([...standingRows(f.db, 'price_cents', 'USD', TODAY)!].some((r) => Object.values(r)[0] === 777));
  } finally {
    f.close();
  }
});

test('a list that cannot be trusted is not used, and the next run makes it again', () => {
  const f = files();
  try {
    const used = (asOf = TODAY) => { const got = standingRows(f.db, 'rowid', 'USD', asOf); return got === null ? false : [...got].length > 0; };
    for (let d = 9; d > 0; d -= 1) for (const s of ['a', 'b']) put(f.db, { code: CODES[0]!, seller_sku: s, price_cents: 300 + d, seen_on: day(d) });
    assert.equal(used(), false, 'never made');
    updateStanding(f.db, TODAY);
    assert.equal(used(), true);
    assert.equal(used(day(1)), false, 'asked about a day before it was made: a dropped row could be the newest there');
    f.db.exec("DELETE FROM observation WHERE seller_sku = 'a' AND seen_on < '2026-12-20'");
    assert.equal(used(), true, 'a removal alone is followed');
    f.db.exec('VACUUM');
    assert.equal(used(), true, 'this SQLite keeps rowids through a VACUUM');
    f.db.exec("UPDATE standing_state SET through = through - 1");
    assert.equal(used(), false, 'the row the list ends at is not the one it ended at: rowids moved');
    assert.equal(updateStanding(f.db, TODAY).fresh, true);
    assert.equal(used(), true);
    f.db.exec("UPDATE standing_state SET version = 'other columns'");
    assert.equal(used(), false);
  } finally {
    f.close();
  }
});

/** The weekly price load of 2026-12-27 stopped here: a day already on the list came round again (D-400). */
test('a price loaded again for a day already on the list replaces it, also on a file made before the fix', () => {
  const f = files();
  try {
    const again = (cents: number) => recordObservation(f.db, {
      code: null, seller: 'Loblaws', sellerSku: 'a1', sellerName: 'bread', sellerBrand: null, priceCents: cents, kind: 'regular', unitPriceCents: null, unitLabel: null,
      currency: 'CAD', country: 'CA', region: null, joinMethod: 'name', seenOn: day(1), url: null, imageUrl: null, inStock: null,
    } as never);
    const listedCents = () => [...standingRows(f.db, 'price_cents', 'CAD', TODAY)!].map((r) => r[0]);
    again(399);
    updateStanding(f.db, TODAY);
    again(449);
    assert.deepEqual(listedCents(), [449]);

    f.db.exec(`DROP TRIGGER standing_put_update; CREATE TRIGGER standing_on_update AFTER UPDATE ON observation BEGIN
      INSERT OR IGNORE INTO standing (cur, rid, sold_by, item) SELECT currency, rowid, seller, seller_sku FROM observation WHERE seller = NEW.seller; END;`);
    assert.throws(() => again(459), /UNIQUE constraint failed: standing/, 'the old rule is what stopped the load');
    openPrices(join(f.dir, 'prices.db')).close(); // any job that opens the file repairs it, as the weekly loads do
    again(469);
    assert.deepEqual(listedCents(), [469]);
  } finally { f.close(); }
});
