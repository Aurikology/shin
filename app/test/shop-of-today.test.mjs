/** The shop a price is filed under is the one the shopper is in now, and any shop name can be picked (2026-12-27). */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map();
globalThis.localStorage ??= { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
let here = { latitude: 44.2312, longitude: -76.486 };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { language: 'en-CA', languages: ['en-CA'], onLine: true, geolocation: { getCurrentPosition: (ok) => ok({ coords: { ...here, accuracy: 20 } }) } } });

const store = await import('../public/js/store.js');
const shops = await import('../public/js/shops.js');
const geocell = await import('../public/js/geocell.js');
const METRO = { id: 'node/1', name: 'Metro', hint: '' };
const HOUR = 3600e3;

/** Runs `fn` with the clock moved on. */
function later(ms, fn) {
  const real = Date.now;
  Date.now = () => real() + ms;
  try { return fn(); } finally { Date.now = real; }
}

test('a shop chosen on one trip is not the shop of the next day, with location off', () => {
  store.setConsent({ location: false });
  shops.chooseShop(METRO);
  assert.equal(shops.chosenName(), 'Metro');
  later(1 * HOUR, () => assert.equal(shops.chosenName(), 'Metro', 'the shop was forgotten in the middle of a trip'));
  later(26 * HOUR, () => {
    assert.equal(shops.chosenFor(), null, 'yesterday\'s shop is still chosen');
    assert.equal(shops.chosenName(), '');
    assert.equal(shops.chosenOsmId(), null);
    assert.equal(shops.chosenShop(), null);
  });
});

test('a shop is dropped once the phone is somewhere else, not at the edge of its own square', async () => {
  store.setConsent({ location: true });
  shops.clearChosen();
  geocell._resetForTests();
  await geocell.refreshCell();
  shops.chooseShop(METRO);
  here = { latitude: 44.2399, longitude: -76.486 }; // the next square over: a big shop sits across the line
  await geocell.refreshCell();
  assert.equal(shops.chosenName(), 'Metro', 'the far end of the same shop lost it');
  here = { latitude: 44.27, longitude: -76.56 };
  await geocell.refreshCell();
  assert.equal(shops.chosenName(), '', 'a price typed across town is filed under the first shop');
});

test('a shop written in any alphabet can be picked, and two of them are two shops', () => {
  for (const name of ['한아름마트', 'سوق العائلة', 'Рынок', '大统华', 'Bœuf Nord']) {
    const list = shops.pickerShops({ query: name, names: ['Loblaws'] });
    assert.deepEqual(list.map((s) => s.name), [name], `${name} cannot be picked`);
  }
  assert.notEqual(shops.textId('한아름마트'), shops.textId('Рынок'));
  assert.equal(shops.fold('Épicerie Métro'), 'epiceriemetro');
  assert.ok(shops.pickerShops({ query: 'boeuf', names: ['Bœuf Nord'] }).some((s) => s.name === 'Bœuf Nord'), 'boeuf does not find Bœuf');
});
