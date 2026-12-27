/** D-371 on the phone and in the shop names: "constructor" names no country and no shop, and never throws. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findCountry } from '../public/js/lib/countries.js';
import { normaliseBanner } from '../src/price-match.ts';

test('a word every object carries is not a country or a shop', () => {
  for (const w of ['constructor', '__proto__']) {
    assert.equal(findCountry(w), null, w);
    assert.equal(normaliseBanner(w), null, w);
  }
  assert.equal(findCountry('Canada')?.code, 'CA');
});
