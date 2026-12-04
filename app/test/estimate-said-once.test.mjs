/**
 * D-334's leftover (2026-12-04, Aurik's screens): the share card, Saved and Past scans carry the label "Pexi's
 * estimate" over the verdict word and then the line under it said "33% over the typical price, Pexi's estimate
 * $3.55": the same two words twice in three lines. Under the label the line gives the typical price alone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });
const { answerLine, answerEstimateLabel } = await import('../public/js/lib/history-answer.js');
const { setLocale } = await import('../public/js/ui-strings.js');

const zoned = { zone: 'bad', askingCents: 473, offByPct: 33, centreCents: 355, p10Cents: 320, p90Cents: 390, currency: 'CAD' };

for (const [loc, label] of [['en', /estimate/i], ['fr', /estimation/i]]) {
  test(`${loc}: under the estimate label the line names the typical price once, without the label again`, () => {
    setLocale(loc);
    assert.match(answerEstimateLabel(zoned), label, 'the label is drawn');
    const line = answerLine(zoned);
    assert.doesNotMatch(line, label, line);
    assert.match(line, /33/);
    assert.match(line, /3[.,]55/);
    setLocale('en');
  });
}

test('with no zone there is no label, so the line keeps saying whose estimate it is', () => {
  setLocale('en');
  const plain = { ...zoned, zone: null };
  assert.equal(answerEstimateLabel(plain), '');
  assert.match(answerLine(plain), /Pexi.s estimate/);
});
