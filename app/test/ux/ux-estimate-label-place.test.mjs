/**
 * D-268 B8 (2026-11-11 walk, f3-28): the label "Pexi's estimate" sat between the verdict word and the shopper's own
 * price, directly above "$6.99 On the tag", so it read as a label on the shopper's own price. The label belongs to
 * the estimate (Jamin's App Store list item 10: "great price" is a claim, so it is marked as Pexi's estimate).
 *
 * Re-aimed 2026-12-20 for the verdict page: the label is the small line right under the money sentence, after
 * the price on the receipt, and never inside the price button.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { render, FX, parts } from './ux-b6-support.mjs';

test('D-268 B8: "Pexi\'s estimate" labels the estimate, never the shopper\'s own tag price', () => {
  const peek = parts(render(FX.HIGH)).peek;
  const label = peek.indexOf('data-vd-estimate');
  const word = peek.indexOf('data-dist-headline');
  const price = peek.indexOf('class="v-price"');
  const line = peek.indexOf('data-dist-line');
  assert.ok(label > -1 && word > -1 && price > -1 && line > -1, 'the label, the word, the price or the money line is missing');
  assert.ok(word < price, 'the word leads the page, the price is on the receipt under it');
  assert.ok(price < line && line < label, 'the estimate label follows the money sentence, after the price');
  const priceButton = peek.slice(price, peek.indexOf('</button>', price));
  assert.doesNotMatch(priceButton, /estimate/i, 'the estimate label sits inside the price button');
  assert.ok(label < peek.indexOf('class="ruler'), 'the label must stay above the ruler it describes');
});
