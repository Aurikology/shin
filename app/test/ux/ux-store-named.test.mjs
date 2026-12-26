/**
 * 2026-12-26: a barcode with no catalogue row that a store prices and names (1 in 8 of the U.S. codes tried live, and the
 * BC liquor rows). The server called it `not_in_catalogue` with `offerManualEntry`, which the phone reads as "nothing can
 * name this". The answers below are the server's own for 0028400705769, cut to what the screen reads.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning, pressScan, verdictAt, CODE } from './ux-b5-harness.test.mjs';

const STORE_NAMED = { name: 'White Corn Tortilla Chips', brand: 'Santitas', size: null, barcode: CODE };

/** `offer` and `previewOutcome`: what the server says of a store-named barcode. */
const server = ({ offer, previewOutcome }) => async (call) => (call.query.preview === '1'
  ? { kind: 'catalogue', outcome: previewOutcome, barcode: CODE, identity: STORE_NAMED, preview: true, priceKnown: true }
  : {
    kind: 'catalogue', outcome: 'not_in_catalogue', offerManualEntry: offer, catalogueUp: true, barcode: CODE, identity: null,
    storeIdentity: STORE_NAMED, range: null, rangeSource: null, verdict: await verdictAt(null),
  });

test('a product only a store names keeps its price pad open, named, and is never called unknown', async () => {
  const app = await launchReturning({ server: { '/api/identify': server({ offer: false, previewOutcome: 'named_outside_catalogue' }) } });
  await pressScan(app, CODE);
  assert.equal(app.has('[data-pad="4"]'), true, `the price pad is gone: ${app.text().slice(0, 300)}`);
  assert.match(app.text(), /White Corn Tortilla Chips/);
  assert.doesNotMatch(app.text(), /doesn't know this one/);
  app.stop();
});
