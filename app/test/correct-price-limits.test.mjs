/**
 * The report form's price (2026-12-26): a thumb left on "9" typed a price of any length, which was filed, and "0" lit Save
 * for a price the server always refuses. The same limits as the camera's pad.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextTyped, gateReason } from '../public/js/screens/correct.js';

const type = (keys) => [...keys].reduce(nextTyped, '');

test('a long press stops at $99,999.99, and ordinary prices type as before', () => {
  assert.equal(type('999999999999'), '99999');
  assert.equal(type('99999.999'), '99999.99');
  assert.equal(type('4.99'), '4.99');
  assert.equal(type('0.99'), '0.99');
  assert.equal(type('0049'), '49');
  assert.equal(type('.5'), '5');
  assert.equal(nextTyped('4.99', '⌫'), '4.9');
});

test('zero is no price', () => {
  for (const t of ['', '0', '0.', '0.00']) assert.ok(gateReason(t, 'Loblaws'), t);
  assert.equal(gateReason('0.01', 'Loblaws'), null);
  assert.equal(gateReason('4.99', 'Loblaws'), null);
  assert.ok(gateReason('4.99', '  '));
});
