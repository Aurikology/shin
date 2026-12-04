/**
 * The second planted-bug batch (2026-12-04), price side: two of the seven slips today's tests missed. Each test failed
 * with its slip planted before it was kept.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { sameSize, SAME_SIZE } from '../src/pack-size.ts';
import { compareToStored } from '../src/hammer-sanity.ts';
import { toComparison } from '../../catalogue/src/units.ts';

test('N06: sizes within 5% are one size, and 6% apart are two, either way round', () => {
  const g = (n: number) => toComparison(n, 'g')!;
  assert.equal(SAME_SIZE, 0.05);
  assert.equal(sameSize(g(1000), g(1050)), true);
  assert.equal(sameSize(g(1050), g(1000)), true);
  assert.equal(sameSize(g(1000), g(1060)), false);
  assert.equal(sameSize(g(1060), g(1000)), false);
  assert.equal(sameSize(g(1000), g(1100)), false, 'a tenth bigger is another size');
});

test('N07: a price that falls to a tenth counts as a wild move, as one that rises ten times does', () => {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE observation (seller TEXT, seller_sku TEXT, price_cents INTEGER)");
  const put = db.prepare("INSERT INTO observation VALUES ('hammer', ?, ?)");
  put.run('a', 1000);
  put.run('b', 1000);
  put.run('c', 1000);
  const r = compareToStored(db, [{ sku: 'a', cents: 100 }, { sku: 'b', cents: 10_000 }, { sku: 'c', cents: 1100 }]);
  assert.equal(r.compared, 3);
  assert.equal(r.over10x, 2, 'the fall and the rise, not the 10% change');
});
