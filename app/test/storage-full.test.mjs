/**
 * A phone whose storage is full (2026-12-26). Every save after it filled up was lost at the next launch and nothing said so.
 * Now the row photos give way, and what the shopper did is kept: scans, saved items, Bought marks, settings.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeStorage, makeDocument, installBrowser } from './mini-dom.mjs';

const storage = makeStorage();
installBrowser({ doc: makeDocument(), storage });
let room = Infinity;
const put = storage.setItem.bind(storage);
storage.setItem = (k, v) => {
  if (String(v).length > room) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
  put(k, v);
};
const store = await import('../public/js/store.js');
const saved = () => JSON.parse(storage.getItem('shin.v1'));
const photo = `data:image/jpeg;base64,${'A'.repeat(4000)}`;

test('a full phone keeps the scan, the Bought mark and the setting, and lets old photos go', () => {
  for (let i = 0; i < 60; i += 1) store.recordVerdict({ kind: 'distribution', id: `p${i}` }, { text: `thing ${i}`, askingCents: 100 + i }, { thumb: photo, answered: true });
  const first = store.get().history.at(-1).id;
  room = JSON.stringify(store.get()).length + 100; // the next row does not fit
  const last = store.recordVerdict({ kind: 'distribution', id: 'late' }, { text: 'the late one', askingCents: 499 }, { thumb: photo, answered: true });
  store.setBought(first, true);
  store.update({ torchThreshold: 77 });
  const s = saved();
  assert.equal(s.history.length, 61, 'a scan was lost');
  assert.equal(s.history[0].id, last, 'the newest scan was not saved');
  assert.equal(s.history[0].thumb, photo, 'the newest scan lost its photo');
  assert.equal(s.history.at(-1).bought, true, 'the Bought mark was not saved');
  assert.equal(s.torchThreshold, 77, 'the setting was not saved');
  assert.ok(s.history.filter((h) => h.thumb).length < 61, 'nothing gave way');
});

test('much fuller: all photos go before any row does', () => {
  room = 30_000;
  store.update({ torchThreshold: 78 });
  const s = saved();
  assert.equal(s.torchThreshold, 78);
  assert.equal(s.history.length, 61);
  assert.equal(s.history.filter((h) => h.thumb).length, 0);
});

test('blocked storage still runs, as before', () => {
  storage.setItem = () => { throw Object.assign(new Error('no'), { name: 'SecurityError' }); };
  store.update({ torchThreshold: 79 });
  assert.equal(store.get().torchThreshold, 79);
});
