/**
 * RULINGS "A price range is about the item, or it is not shown" (2026-12-26): a product with no price and nothing
 * similar has no range. Until then it had a fixed one, $5.76 to $17.35 over anything at all (Jamin at Costco: "why would
 * pexi give a broad guess"). The width of a range drawn from similar items is held in wide-pool-answer.test.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lastRungRange } from '../src/catalogue-first.ts';

test('nothing known about the price is no range, in either currency', () => {
  assert.equal(lastRungRange(null, 'CAD'), null);
  assert.equal(lastRungRange(null, 'USD'), null);
});
