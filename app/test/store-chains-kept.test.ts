/** The shop-name list is read from the price file once a day, not once a request (D-300). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { chainsFromData, keptChains, refreshChains } from '../src/stores.ts';

test('a second request does not read the file again, a day later it does, and an empty list is not kept', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chains-'));
  const file = join(dir, 'prices.db');
  try {
    assert.deepEqual(keptChains(file, {}, 0), [], 'no file yet');
    const db = new DatabaseSync(file);
    db.exec("CREATE TABLE observation (store_name TEXT); INSERT INTO observation VALUES ('Metro'), ('Metro')");
    const metro = [{ name: 'Metro', count: 2 }];
    assert.deepEqual(keptChains(file, {}, 1_000), metro, 'the empty answer was not kept');
    db.exec("INSERT INTO observation VALUES ('Metro')");
    db.close();
    assert.deepEqual(keptChains(file, {}, 2_000), metro, 'kept');
    assert.deepEqual(keptChains(file, {}, 1_000 + 24 * 60 * 60_000), [{ name: 'Metro', count: 3 }], 'read again a day later');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the warm-up reads the same list in pieces, lets others in between, and only when the kept one is running out', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chains-'));
  const file = join(dir, 'prices.db');
  try {
    const db = new DatabaseSync(file);
    db.exec('CREATE TABLE observation (store_name TEXT); BEGIN');
    const add = db.prepare('INSERT INTO observation VALUES (?)');
    // Two spellings of one shop as often as each other, a blank, and more rows than one piece holds.
    for (let i = 0; i < 45_000; i += 1) add.run(['Metro', 'METRO', ' ', null, `Shop ${i % 90}`, 'Maxi'][i % 6]!);
    db.exec('COMMIT');
    const options = { named: ['Maxi', 'Sobeys'] };
    let others = 0;
    const count = () => { others += 1; again = setImmediate(count); };
    let again = setImmediate(count);
    await refreshChains(file, options, 1_000);
    clearImmediate(again);
    assert.ok(others >= 2, 'nothing else ran while the list was read');
    const whole = chainsFromData(file, options);
    assert.equal(whole[0]?.name, 'METRO');
    assert.deepEqual(keptChains(file, options, 1_001), whole);
    db.exec("INSERT INTO observation VALUES ('Metro')");
    db.close();
    await refreshChains(file, options, 60_000);
    assert.deepEqual(keptChains(file, options, 60_001), whole, 'a fresh list was read again');
    await refreshChains(file, options, 1_000 + 24 * 60 * 60_000 - 5 * 60_000);
    assert.equal(keptChains(file, options, 24 * 60 * 60_000)[0]?.count, whole[0]!.count + 1, 'the list was not renewed in time');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('odd rows neither break the list nor go missing: a name that is not text, a row numbered below one, two spellings used as often', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chains-'));
  const file = join(dir, 'prices.db');
  try {
    const db = new DatabaseSync(file);
    db.exec(`CREATE TABLE observation (store_name TEXT);
      INSERT INTO observation (rowid, store_name) VALUES (-3, 'Metro'), (0, 'Metro'), (1, x'4d6574726f'), (2, 'Shop\u{1F34E}'), (3, 'Shop\uFF01');`);
    db.close();
    assert.deepEqual(chainsFromData(file), [{ name: 'Metro', count: 2 }, { name: 'Shop\uFF01', count: 2 }]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
