/**
 * Words every JavaScript object already carries ("constructor", "__proto__") are words a shopper can type: "constructor
 * set" is a toy. Read out of a plain table they answered a function instead of nothing, and the search threw or the
 * route answered 500 (D-371, 2026-12-26).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ftsTerms, shorthand, typedTokens } from '../src/query-words.ts';
import { countryCodeOf } from '../src/market.ts';

for (const word of ['constructor', '__proto__', 'hasOwnProperty', 'toString']) {
  test(`"${word}" is an ordinary typed word`, () => {
    assert.equal(shorthand(`${word} set`), `${word} set`);
    assert.ok(typedTokens(ftsTerms(`${word} set`)).includes('set'));
    assert.equal(countryCodeOf(word), null);
  });
}

test('control: real shorthand and real countries still resolve', () => {
  assert.notEqual(ftsTerms('pc milk')[0]?.alts.length, 1);
  assert.equal(countryCodeOf('Canada'), 'CA');
});
