/** Products named in any alphabet are told apart (2026-12-27, D-409): the siblings of the shop names in D-394. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { priorPrices, normaliseName } = await import('../public/js/lib/price-history.js');
const { nameLine, nameCarriesSize } = await import('../public/js/lib/product-name.js');

const scan = (text, askingCents, day) => ({ at: `2026-12-${day}T12:00:00Z`, query: { text, askingCents } });

test('two products that share only their size do not share a price history', () => {
  const history = [scan('雪碧 330ml', 199, '20'), scan('可口可乐 330ml', 149, '19'), scan('可口可乐  330ML', 159, '18')];
  assert.deepEqual(priorPrices(history, { names: ['可口可乐 330ml'] }).map((p) => p.cents), [159, 149]);
  assert.deepEqual(priorPrices([scan('김치', 599, '20'), scan('Молоко', 299, '19')], { names: ['김치'] }).map((p) => p.cents), [599]);
});

test('accents, case and punctuation still do not matter', () => {
  assert.equal(normaliseName('Crème Fraîche, 250-mL'), 'creme fraiche 250 ml');
  assert.equal(normaliseName('Œufs'), normaliseName('oeufs'));
});

test('a brand in another alphabet stays in the name, once, and a size is not written twice', () => {
  assert.equal(nameLine({ brand: '李锦记', name: 'Oyster Sauce', size: '510 g' }), '李锦记 Oyster Sauce 510 g');
  assert.equal(nameLine({ brand: '李锦记', name: '李锦记 Oyster Sauce', size: '510 g' }), '李锦记 Oyster Sauce 510 g');
  assert.equal(nameCarriesSize('Kleenex 95 pack', '95 pack'), true);
});

test('the server tells shops apart by the same rule as the phone', async () => {
  const { chainKey } = await import('../src/stores.ts');
  const { makeDocument, makeStorage, installBrowser } = await import('./mini-dom.mjs');
  installBrowser({ doc: makeDocument(), storage: makeStorage() });
  const { fold } = await import('../public/js/shops.js');
  for (const name of ['Marché Adonis', 'Bœuf Nord', '한국식품', 'Русский магазин', 'سوبرماركت', '大统华', 'Loblaws #12']) {
    assert.notEqual(chainKey(name), '', name);
    assert.equal(chainKey(name), fold(name), name);
  }
  assert.notEqual(chainKey('한국식품'), chainKey('갤러리아'));
});
