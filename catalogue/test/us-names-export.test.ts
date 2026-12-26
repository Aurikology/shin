/**
 * `src/add_us_export.py`: the U.S. products the Parquet leaves out (Lay's Classic and Dasani were, 2026-12-26),
 * added from Open Food Facts' daily export. A made-up seven-row export, a temp index, plain Python, no network.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';

const here = fileURLToPath(new URL('.', import.meta.url));
const ADDER = join(here, '..', 'src', 'add_us_export.py');
const python = [process.env.SHIN_PYTHON, 'python3', 'python', 'py'].filter((c): c is string => Boolean(c))
  .find((py) => spawnSync(py, ['-I', '-c', 'import sqlite3, gzip'], { encoding: 'utf8' }).status === 0);

const HEAD = ['code', 'url', 'product_name', 'quantity', 'brands', 'categories_tags', 'countries_tags'];
const ROWS = [
  ['0028400090858', 'u', 'Classic  Potato Chips', '8 oz', "Lay's,Frito-Lay", 'en:snacks,en:salty-snacks,en:crisps,en:potato-crisps', 'en:united-states'],
  ['0049000027624', 'u', 'Purified Water 12" bottle', '', 'Dasani', '', 'en:france,en:united-states'],
  ['0049000028911', 'u', 'A worse name for a row already held', '', '', '', 'en:united-states'],
  ['3017620422003', 'u', 'Nutella', '400 g', 'Ferrero', '', 'en:france'],
  ['0070000000001', 'u', '', '', 'Nameless', '', 'en:united-states'],
  ['12', 'u', 'Too short to be a barcode', '', '', '', 'en:united-states'],
  ['0028400090896', 'cut short'],
];

function run(rows: string[][], cut = false) {
  const dir = mkdtempSync(join(tmpdir(), 'shin-us-export-'));
  const index = join(dir, 'us-names.db');
  const file = join(dir, 'products.csv.gz');
  copyFileSync(join(here, 'fixtures', 'us-names-index.db'), index);
  const packed = gzipSync([HEAD, ...rows].map((r) => r.join('\t')).join('\n') + '\n');
  writeFileSync(file, cut ? packed.subarray(0, packed.length - 20) : packed);
  const was = readFileSync(index);
  const r = spawnSync(python!, ['-I', ADDER, index, file], { encoding: 'utf8' });
  const db = new DatabaseSync(index, { readOnly: true });
  const all = db.prepare('SELECT key, name, brand, quantity, categories FROM us_name').all() as Record<string, unknown>[];
  db.close();
  return { status: r.status, by: new Map(all.map((x) => [x.key, { ...x }])), same: readFileSync(index).equals(was), left: readdirSync(dir).sort() };
}

test('a U.S. product the first source left out is added, and what was there is kept', { skip: python ? false : 'no Python here' }, () => {
  const { status, by } = run(ROWS);
  assert.equal(status, 0);
  assert.deepEqual(by.get('28400090858'), { key: '28400090858', name: 'Classic Potato Chips', brand: "Lay's", quantity: '8 oz', categories: 'en:potato-crisps,en:crisps,en:salty-snacks' });
  assert.equal(by.get('49000027624')?.name, 'Purified Water 12" bottle', 'a quotation mark must not swallow the rows after it');
  assert.equal(by.get('49000028911')?.name, 'Cola Test');
  for (const key of ['3017620422003', '70000000001', '12', '28400090896']) assert.equal(by.has(key), false, key);
});

test('an export cut short, or one that adds nothing, leaves the index as it was', { skip: python ? false : 'no Python here' }, () => {
  for (const got of [run(ROWS, true), run(ROWS.slice(3))]) {
    assert.notEqual(got.status, 0);
    assert.equal(got.same, true);
    assert.deepEqual(got.left, ['products.csv.gz', 'us-names.db']);
  }
});
