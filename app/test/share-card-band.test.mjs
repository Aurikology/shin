/** D-334: on the share card the small estimate label ran into the headline above it and the sentence below it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });
const { BAND } = await import('../public/js/screens/share.js');
const src = readFileSync(new URL('../public/js/screens/share.js', import.meta.url), 'utf8');
const size = (name) => Number(new RegExp(`\\b${name}: (\\d+)`).exec(src)[1]);
// The part of a letter below and above its baseline, as shares of the type size.
const DESCENT = 0.25;
const ASCENT = 0.8;

test('the headline, the estimate label and the sentence do not touch, and the sentence stays in the band', () => {
  assert.ok(BAND.estimate - BAND.estimateSize * ASCENT > BAND.word + size('verdict') * DESCENT, 'the label touches the headline');
  assert.ok(BAND.lineUnderEstimate - size('line') * ASCENT > BAND.estimate + BAND.estimateSize * DESCENT, 'the sentence touches the label');
  assert.ok(BAND.line - size('line') * ASCENT > BAND.word + size('verdict') * DESCENT, 'the sentence touches the headline');
  assert.ok(BAND.lineUnderEstimate + Math.round(size('line') * 1.45) + size('line') * DESCENT < 757, 'two lines leave the band');
});

test('the card draws from those baselines', () => {
  for (const k of ['word', 'estimate', 'line', 'lineUnderEstimate']) assert.match(src, new RegExp(`fillText\\([^\\n]*BAND\\.${k}\\b`), k);
});
