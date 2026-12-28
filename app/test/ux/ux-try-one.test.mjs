/**
 * "Nothing handy? Try one" (Aurik, 2026-12-27): a first visit with nothing to scan can see a sample answer. Held here: it is
 * marked as an example, asks the server for no price, leaves nothing in Past scans, and is gone after a first real reading.
 * NOT seen here: how it sits on a phone (scripts/phone-walk.mjs photographs that).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning, pressScan } from './ux-b5-harness.test.mjs';

const OFFER = '[data-act="try-one"]';

test('the example is marked, asks for no price, is not a past scan, and goes back to the camera', async () => {
  const app = await launchReturning();
  assert.equal(app.has(OFFER), true, 'a first visit was not offered the example');
  await app.tap(OFFER);
  assert.equal(app.has('[data-example]'), true, 'the example did not open');
  assert.match(app.text(), /This is an example, not a real price\. It used no scan\./);
  assert.equal(app.text().match(/DEMO/g)?.length, 2, 'the price and the verdict each carry the badge');
  assert.equal(app.server.callsTo('/api/identify').length, 0, 'the example asked the server for a price');
  const { store } = await import('../../public/js/store.js').then((m) => ({ store: m }));
  assert.equal(store.get().history.length, 0, 'the example was written to Past scans');
  await app.tap('[data-example] .pill.solid');
  assert.equal(app.has('[data-example]'), false, 'the example did not close');
  assert.equal(app.has(OFFER), true, 'nothing real was read yet, so the offer stays');
  app.assertNoErrors();
  app.stop();
});

test('a first real barcode takes the offer away, on this visit and the next', async () => {
  const app = await launchReturning();
  await pressScan(app);
  assert.equal(app.has(OFFER), false, 'the offer outlived a real reading');
  app.stop();
  const next = await launchReturning({ seed: { 'pexi.tip.firstScanSeen': '1' } });
  assert.equal(next.has(OFFER), false, 'a phone that has scanned was offered the example');
  next.stop();
});
