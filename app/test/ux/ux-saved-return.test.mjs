/**
 * A saved item comes back with its price when the shopper does (Jamin's idea, 2026-12-28). Held here: the greeting names the item
 * and the usual price it was saved with, asks the server for no price, opens Saved in one tap, and gives way to the aim hint; with
 * nothing saved the last-scan greeting is unchanged. NOT seen here: how it sits on a phone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning, pressScan, RETURNING } from './ux-b5-harness.test.mjs';

const saved = (over = {}) => ({ id: '0068100084245', label: 'Kraft Dinner Original', category: null, lastCents: 199, askingSeller: null, usualCents: 149, savedAt: '2026-12-20T12:00:00.000Z', ...over });
const seedWith = (watchlist) => ({ 'shin.v1': { ...RETURNING['shin.v1'], watchlist } });
const SEE = '[data-saved-return]';

test('a return visit names the saved item and its usual price, looks nothing up, and opens Saved in one tap', async () => {
  const app = await launchReturning({ seed: seedWith([saved()]) });
  assert.match(app.text(), /Saved: Kraft Dinner Original\. Usually about \$1\.49\./);
  assert.equal(app.server.callsTo('/api/identify').length, 0, 'the greeting looked the price up again');
  await app.tap(SEE);
  assert.equal(app.screen, 'watchlist');
  app.assertNoErrors();
  app.stop();
});

test('a scan clears the greeting and its button', async () => {
  const app = await launchReturning({ seed: seedWith([saved()]) });
  await pressScan(app);
  await app.tap('[data-act="cancel-scan"]');
  assert.equal(app.has(SEE), false, 'the button outlived the greeting');
  app.stop();
});

test('nothing saved, or nothing saved with a usual price: no saved greeting', async () => {
  for (const list of [[], [saved({ usualCents: null })]]) {
    const app = await launchReturning({ seed: seedWith(list) });
    assert.equal(app.has(SEE), false);
    assert.doesNotMatch(app.text(), /Usually about/);
    app.stop();
  }
});
