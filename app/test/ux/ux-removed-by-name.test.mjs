/**
 * Recently removed, for a thing saved by its name (2026-12-27). Its id is "name:kraft dinner", and the row's key was cut at
 * every colon, so Restore and Delete for good did nothing at all. And an item removed, saved again and then restored was in
 * Saved twice.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning, reachVerdict } from './ux-b5-harness.test.mjs';

globalThis.CSS ??= { escape: (v) => String(v).replace(/["\\]/g, '\\$&') };
const ID = 'name:soap: lavender';

async function removedOne() {
  const app = await launchReturning();
  await reachVerdict(app);
  await app.tap('[data-act="dist-save"]');
  const store = await app.mod('store.js');
  store.update((s) => ({ ...s, watchlist: [{ ...s.watchlist[0], id: ID, label: 'Soap: lavender' }] }));
  store.toggleWatch({ id: ID });
  (await app.mod('router.js')).go('removed');
  await app.wait(30);
  assert.deepEqual([store.get().watchlist.length, store.get().removed.length], [0, 1], 'setup');
  return { app, store };
}

test('Restore brings back a thing saved by name', async () => {
  const { app, store } = await removedOne();
  await app.tap('[data-restore]');
  assert.deepEqual(store.get().watchlist.map((w) => w.id), [ID]);
  assert.equal(store.get().removed.length, 0);
  app.stop();
});

test('Delete for good deletes a thing saved by name, on the second tap', async () => {
  const { app, store } = await removedOne();
  await app.tap('[data-del]');
  assert.equal(store.get().removed.length, 1, 'one tap only asks');
  await app.wait(400);
  await app.tap('[data-del]');
  assert.equal(store.get().removed.length, 0);
  app.stop();
});

test('removed, saved again, then restored: in Saved once, and the newer save is the one kept', async () => {
  const { app, store } = await removedOne();
  const old = store.get().removed[0];
  store.toggleWatch({ id: ID, label: 'Soap: lavender', lastCents: 499 });
  assert.equal(store.get().removed.length, 0, 'it is saved, so it is not also a removed item');
  // A phone that already holds both, from before the fix.
  store.update((s) => ({ ...s, removed: [old] }));
  store.restoreRemoved('watch', ID);
  assert.deepEqual(store.get().watchlist.map((w) => w.lastCents), [499]);
  assert.equal(store.get().removed.length, 0);
  // A phone that already shows it twice is put right when Pexi opens.
  store.update((s) => ({ ...s, watchlist: [...s.watchlist, { ...old, savedAt: old.savedAt }] }));
  store.reload();
  assert.deepEqual(store.get().watchlist.map((w) => w.lastCents), [499]);
  app.stop();
});
