/** The shop-name list is read from the price file once a day, not once a request (D-300). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { keptChains } from '../src/stores.ts';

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
