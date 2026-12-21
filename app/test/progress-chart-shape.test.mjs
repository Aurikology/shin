/**
 * The Progress chart never collapses (2026-11-26, found rendering Progress for the depth pass). The old
 * line chart drew one vertical stroke for a shopper's FIRST Bought mark and for several buys marked in the
 * same instant. The receipt design (2026-12-20) draws the period as six barcodes instead; the same cases
 * must still draw something a shopper can read: a full bar for the span that holds the buys, a stub
 * under every other date, and the tallest bar marked.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });
const { chartHtml } = await import('../public/js/screens/progress.js');

const DAY = 864e5;
const bars = (cents) => cents.map((c, i) => ({ from: Date.UTC(2026, 11, 1) + i * 5 * DAY, to: Date.UTC(2026, 11, 1) + (i + 1) * 5 * DAY, unit: 'day', underCents: c, buys: c ? 1 : 0, ids: [] }));
const heights = (html) => [...html.matchAll(/class="prog-code" style="--h:(\d+)%"/g)].map((m) => Number(m[1]));

test('one buy draws a full bar where it fell and a stub under every other date', () => {
  const html = chartHtml(bars([0, 0, 0, 0, 0, 120]), 'CAD');
  assert.deepEqual(heights(html), [5, 5, 5, 5, 5, 100]);
  assert.match(html, /class="prog-bar on" data-bar="5"/, 'the bar with the buy is not the marked one');
});

test('buys marked in the same instant add up in one bar, never a zero-width one', () => {
  const html = chartHtml(bars([0, 0, 0, 0, 0, 870]), 'CAD');
  assert.equal(heights(html).length, 6, 'six bars, a date under each');
  assert.equal(heights(html)[5], 100);
});

test('control: bars stand in proportion to their totals, and a tapped bar takes the mark', () => {
  const html = chartHtml(bars([100, 200, 0, 400, 0, 0]), 'CAD', 1);
  assert.deepEqual(heights(html), [25, 50, 5, 100, 5, 5]);
  assert.match(html, /class="prog-bar on" data-bar="1" aria-pressed="true"/);
  assert.doesNotMatch(html, /class="prog-bar on" data-bar="3"/, 'the tallest kept the mark after a tap');
});
