/**
 * A screen that sends the shopper to the camera FOR something gets that thing opened, not a bare camera.
 *
 * "Type a name instead" on the subscription screen asked for the name field (`open: 'type-name'`) and nothing read it: with no
 * free scans left, the one free way on led to a camera that could not scan. The paywall's own tests only checked that it asked.
 * A saved item had no way on at all: its window offered Remove and Close. "Check a new price" opens the pad on that item.
 * NOT seen here: how either looks on a phone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning, typePrice, RETURNING } from './ux-b5-harness.test.mjs';

const CODE = '0068100084245';
const saved = (over = {}) => ({ id: CODE, label: 'Kraft Dinner Original', category: null, lastCents: 199, askingSeller: null, usualCents: 149, savedAt: '2026-12-20T12:00:00.000Z', ...over });
const seedWith = (watchlist) => ({ 'shin.v1': { ...RETURNING['shin.v1'], watchlist } });
const NAME_FIELD = '[data-textroute-input]';
const AGAIN = '[data-act="check-again"]';

test('"Type a name instead" on the subscription screen opens the name field', async () => {
  const app = await launchReturning({ search: '?s=paywall&limit=10&used=10' });
  assert.equal(app.screen, 'paywall');
  await app.tap('[data-act="type-name"]');
  assert.equal(app.screen, 'camera');
  assert.equal(app.has(NAME_FIELD), true, 'the camera opened with no name field');
  // Closed once, it stays closed: the address no longer asks for it.
  await app.tap('[data-act="cancel-scan"]');
  assert.equal(app.state, 'idle');
  assert.doesNotMatch(String(globalThis.location.search), /open=/);
  app.assertNoErrors();
  app.stop();
});

test('a saved item is checked at a new price without its barcode in hand', async () => {
  const app = await launchReturning({ seed: seedWith([saved()]), search: '?s=watchlist' });
  await app.tap(`[data-open="${CODE}"]`);
  await app.tap(AGAIN);
  assert.equal(app.screen, 'camera');
  assert.equal(app.state, 'asking', 'the price pad is not open');
  assert.match(app.text(), /Kraft Dinner/);
  const asked = app.server.callsTo('/api/identify').filter((c) => c.query.gtin === CODE);
  assert.ok(asked.length > 0, 'the saved barcode was not the one asked about');
  await typePrice(app, app.has('[data-pad="."]') ? ['4', '.', '9', '9'] : ['4', '9', '9']);
  assert.equal(app.atVerdict(), true, `no verdict (screen=${app.screen}, state=${app.state})`);
  app.assertNoErrors();
  app.stop();
});

test('what was saved stays as it was saved', async () => {
  const app = await launchReturning({ seed: seedWith([saved()]), search: '?s=watchlist' });
  await app.tap(`[data-open="${CODE}"]`);
  await app.tap(AGAIN);
  await typePrice(app, app.has('[data-pad="."]') ? ['4', '.', '9', '9'] : ['4', '9', '9']);
  const store = await app.mod('store.js');
  const [w] = store.get().watchlist;
  assert.equal(w.lastCents, 199);
  assert.equal(w.usualCents, 149);
  app.stop();
});

test('an item saved by name, with no barcode, offers no check it cannot do', async () => {
  const app = await launchReturning({ seed: seedWith([saved({ id: 'name:Kraft Dinner' })]), search: '?s=watchlist' });
  await app.tap('[data-open="name:Kraft Dinner"]');
  assert.equal(app.has(AGAIN), false);
  app.stop();
});

test('an address with a made-up item opens a plain camera', async () => {
  const app = await launchReturning({ search: '?s=camera&open=price&code=12345' });
  assert.equal(app.state, 'idle');
  assert.equal(app.server.callsTo('/api/identify').length, 0);
  app.assertNoErrors();
  app.stop();
});
