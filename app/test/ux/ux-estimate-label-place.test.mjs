/**
 * D-268 B8 (2026-11-11 walk, f3-28): the label "Pexi's estimate" sat between
 * the verdict word and the shopper's own price, directly above "$6.99 On the
 * tag", so it read as a label on the shopper's own price. The label belongs to
 * the verdict word (Jamin's App Store list item 10: "great price" is a claim,
 * so it is marked as Pexi's estimate), so it now sits right above that word.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { render, FX, parts } from './ux-b6-support.mjs';

test('D-268 B8: "Pexi\'s estimate" labels the verdict word, never the shopper\'s own tag price', () => {
  const peek = parts(render(FX.HIGH)).peek;
  const label = peek.indexOf('data-vd-estimate');
  const word = peek.indexOf('data-dist-headline');
  const tag = peek.indexOf('class="vd-ask"');
  assert.ok(label > -1 && word > -1 && tag > -1, 'the label, the word or the tag price is missing');
  // Amended 2026-12-10 (Aurik, C2: the price leads): the label may never touch the tag price, so it follows the
  // verdict word, on the line that says how far off the typical price it is, before the item's name.
  assert.ok(tag < word, 'the price on the tag leads the sheet');
  assert.ok(word < label, 'the estimate label sits between the tag price and the verdict word again');
  assert.ok(label < peek.indexOf('data-dist-name'), 'the estimate label must stay with the verdict, above the name');
});
