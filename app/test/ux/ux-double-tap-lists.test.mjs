/**
 * A double tap in a list acts on one row (2026-12-27). Every past scan has its Remove in the same place, so the row that
 * slid up under the finger was removed by the second tap, and the Undo bar brought back only that one. A double tap on a
 * row also reached the Remove, or the backdrop, of the window it had just opened.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning, reachVerdict } from './ux-b5-harness.test.mjs';

/** Two taps in one instant of the app's clock, however slow the machine running the test is (a loaded server took over 350 ms between them). */
async function twice(app, pick) {
  const real = Date.now;
  const at = real();
  Date.now = () => at;
  try {
    await app.tap(pick());
    await app.tap(pick());
  } finally { Date.now = real; }
}

globalThis.CSS ??= { escape: (v) => String(v).replace(/["\\]/g, '\\$&') };

async function threeRows(screen) {
  const app = await launchReturning();
  await reachVerdict(app);
  await app.tap('[data-act="dist-save"]');
  const store = await app.mod('store.js');
  const s = store.get();
  const copies = (rows) => [0, 1, 2].map((n) => ({ ...rows[0], id: `${rows[0].id}-${n}`, key: `k${n}`, label: `Thing ${n}` }));
  store.update({ history: copies(s.history), watchlist: copies(s.watchlist) });
  (await app.mod('router.js')).go(screen);
  await app.wait(30);
  return { app, store };
}

test('Past scans: a double tap on Remove removes one scan, and a tap after a moment removes the next', async () => {
  const { app, store } = await threeRows('pastscans');
  assert.equal(app.all('[data-remove]').length, 3, 'setup');
  await twice(app, () => app.all('[data-remove]')[0]);
  assert.equal(store.get().history.length, 2, 'the second tap removed the row that slid up');
  await app.wait(400);
  await app.tap(app.all('[data-remove]')[0]);
  assert.equal(store.get().history.length, 1, 'Remove stopped working');
  await app.tap('[data-act="undo-remove"]');
  assert.equal(store.get().history.length, 2, 'a quick Undo must still count');
  app.stop();
});

test('Saved: a double tap on a row opens it and does not reach the Remove inside', async () => {
  const { app, store } = await threeRows('watchlist');
  const taps = [() => app.all('[data-open]')[0], () => app.find('.pmodal [data-unwatch]')];
  await twice(app, () => taps.shift()());
  assert.equal(store.get().watchlist.length, 3, 'the second tap removed what the first one opened');
  await app.wait(400);
  await app.tap('.pmodal [data-unwatch]');
  assert.equal(store.get().watchlist.length, 2);
  app.stop();
});

test('Removed: a double tap on Restore brings back one', async () => {
  const { app, store } = await threeRows('pastscans');
  for (const h of [...store.get().history]) store.removeScan(h.id);
  (await app.mod('router.js')).go('removed');
  await app.wait(30);
  assert.equal(app.all('[data-restore]').length, 3, 'setup');
  await twice(app, () => app.all('[data-restore]')[0]);
  assert.equal(store.get().history.length, 1);
  await app.wait(400);
  await app.tap(app.all('[data-restore]')[0]);
  assert.equal(store.get().history.length, 2);
  app.stop();
});

test('Removed: a double tap on delete asks, and only a tap after a moment deletes for good', async () => {
  const { app, store } = await threeRows('pastscans');
  store.removeScan(store.get().history[0].id);
  (await app.mod('router.js')).go('removed');
  await app.wait(30);
  await twice(app, () => '[data-del]');
  assert.equal(store.get().removed.length, 1, 'a double tap answered its own question: gone for good');
  assert.ok(app.has('.rrow-del.confirming'), 'it no longer asks');
  await app.wait(400);
  await app.tap('[data-del]');
  assert.equal(store.get().removed.length, 0);
  app.stop();
});
