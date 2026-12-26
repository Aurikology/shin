/**
 * The in-memory name index gives the scan's own answer, listing for listing, without reading the prices file through.
 * Jamin's phone, 2026-12-26: two typed searches took 12 s each, 6.5 s of it one read of 7.27 million prices.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { openPrices } from '../../price/src/store.ts';
import { PriceNameIndex } from '../src/own-prices-index.ts';
import { scanPriceNames } from '../src/own-prices-scan.ts';
import { lookupOwnPrices, lookupOwnPricesAsync, warmPriceNames } from '../src/own-prices.ts';

const dir = mkdtempSync(join(tmpdir(), 'pexi-name-index-'));
after(() => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows keeps the file a moment */ } });

const INSERT = `INSERT INTO observation (code, seller, seller_sku, seller_name, seller_brand, price_cents, kind, currency, country, join_method, seen_on)
   VALUES (?, ?, ?, ?, ?, ?, 'shelf', 'CAD', 'CA', 'gtin', ?)`;
type Row = [string | null, string, string, string, string | null, number, string];
function file(name: string, rows: Row[]): string {
  const path = join(dir, name);
  const db = openPrices(path, { enforceSources: false });
  const ins = db.prepare(INSERT);
  db.exec('BEGIN');
  for (const r of rows) ins.run(...r);
  db.exec('COMMIT');
  db.close();
  return path;
}
const ROWS: Row[] = [];
for (let i = 0; i < 3000; i += 1) {
  ROWS.push([
    i % 7 === 0 ? null : String(100000000000 + (i % 900)).padStart(13, '0'), ['walmart.ca', 'loblaws'][i % 2]!, `sku${i % 1200}`,
    i % 50 === 0 ? '(unnamed)' : `${['Milk', 'BUTTER 100%', "Bick's Relish", 'Crème Brûlée', 'Water_Zero'][i % 5]} ${1 + (i % 4)} L`,
    ['Neilson', 'Natrel', null, '', 'Neilson'][i % 5]!, 200 + i, `2026-11-0${1 + (i % 9)}`,
  ]);
}
const WORDS = ['%milk%', '%natrel%', '%100%', '%relish%', '%zero%', '%zzq%', '%neil%', '%unnamed%'];
const key = (r: object) => JSON.stringify(Object.values(r));
const same = (a: readonly object[] | null, b: readonly object[], why = '') => assert.deepEqual((a ?? []).map(key).sort(), b.map(key).sort(), why);
const scan = (path: string, like: string) => { const db = new DatabaseSync(path, { readOnly: true }); try { return scanPriceNames(db, like); } finally { db.close(); } };

test('the index answers as the scan does, listing for listing, and only once it is whole', () => {
  const path = file('same.db', ROWS);
  const index = new PriceNameIndex(path, 700);
  assert.equal(index.lookup('%milk%'), null, 'it answered before it had read anything');
  assert.equal(index.step(), false);
  assert.equal(index.lookup('%milk%'), null, 'it answered from part of the file');
  while (!index.step());
  for (const w of WORDS) same(index.lookup(w), scan(path, w), w);
  assert.equal(index.lookup(null), null, 'no word to look for: the file is read');
  index.close();
});

test('a price that arrives later is found, and a file put in its place is read afresh', () => {
  const path = file('moves.db', ROWS.slice(0, 200));
  const index = new PriceNameIndex(path);
  while (!index.step());
  const db = openPrices(path, { enforceSources: false });
  db.prepare(INSERT).run('0884400029386', 'costco.ca', '2127666', 'Sparkling Water White Peach 12 x 330 mL', 'Chi Forest', 1599, '2026-12-26');
  db.close();
  assert.equal(index.lookup('%forest%')?.length, 1);
  const other = file('other.db', ROWS.slice(0, 300));
  copyFileSync(other, join(dir, 'swap.db'));
  renameSync(join(dir, 'swap.db'), path);
  assert.equal(index.lookup('%forest%'), null, 'names of the old file were given for the new one');
  while (!index.step());
  same(index.lookup('%milk%'), scan(path, '%milk%'));
  index.close();
});

test('the server\'s typed lookup gives the same answer with the index on', async () => {
  const path = file('served.db', ROWS);
  const sources = { pricesDbPath: path, userCatalogueDb: null, userCataloguePath: null, catalogueProbe: null };
  assert.equal(await warmPriceNames(path), true);
  for (const q of ['natrel butter 3 L', 'bicks relish 1 L', 'zero water 1 L', 'zzqqxx marmalade']) {
    const [indexed, read] = [await lookupOwnPricesAsync(q, sources), lookupOwnPrices(q, sources)];
    // Equal listings are told apart by nothing but the order they came in; the index puts one with a barcode first.
    assert.deepEqual({ ...indexed.match, code: null }, { ...read.match, code: null }, q);
    if (indexed.match) assert.ok(indexed.match.code, `${q}: a listing with no barcode was chosen over its equal with one`);
  }
  assert.equal(await warmPriceNames(join(dir, 'nothing-here.db')), false, 'a file that is not there was called indexed');
  assert.equal((await lookupOwnPricesAsync('natrel butter 3 L', sources)).match?.name, 'BUTTER 100% 3 L', 'and searches still answer');
});
