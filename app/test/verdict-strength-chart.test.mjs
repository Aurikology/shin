/**
 * D-270 A8 (bug sweep 2026-11-11, family 5; review 2026-11-21 old-lists 2): "Nx the typical price" beside a
 * pinned shelf price reads as a measured multiple. On an estimate (Claude's range, a prior, a size assumed:
 * confidence low) or a range wider than 2.25x (p90/p10) it is not measured, so the page prints the price
 * alone. A measured range keeps the multiple. Red on the code before the fix.
 *
 * Re-aimed 2026-12-20 for the verdict page: the multiple is the first part of the small line under the money
 * sentence ("3x the typical price" before "Pexi's estimate"), and the price is on the receipt.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const cell = new Map();
globalThis.localStorage = {
  getItem: (k) => (cell.has(k) ? cell.get(k) : null),
  setItem: (k, v) => cell.set(k, String(v)),
  removeItem: (k) => cell.delete(k),
};
const { usableVerdict } = await import('../public/js/lib/verdict-chart.js');
const { distributionSheet } = await import('../public/js/screens/camera.js');
const F = await import('./verdict-fixtures.mjs');

const MULTIPLE = '3x the typical price';
const small = (html) => html.match(/<p class="vd-small"[\s\S]*?<\/p>/)[0].replace(/<[^>]+>/g, ' ').replace(/[ \t\r\n]+/g, ' ').trim();
const priceOf = (html) => html.match(/<span class="price">([^<]*)<\/span>/)?.[1];

test('A8: a pinned price on an AI estimate prints no "Nx the typical price"', () => {
  const html = distributionSheet({ ...F.LOW_CONFIDENCE, shopper: { ...F.LOW_CONFIDENCE.shopper, cents: 9999, zone: 'bad', beyond: 'high' } });
  assert.doesNotMatch(small(html), /the typical price/, 'the multiple is printed beside an estimate');
  assert.equal(priceOf(html), '$99.99', 'the price itself is still drawn');
  assert.match(html, /data-pinned="high"/, 'the price is still pinned at the end');
});

test('A8: a pinned price on a range wider than 2.25x prints no multiple, even at medium confidence', () => {
  const wide = { ...F.BEYOND_HIGH, confidence: 'medium', sigmaLog: 0.4, p10Cents: Math.round(599 * Math.exp(-1.2816 * 0.4)), p90Cents: Math.round(599 * Math.exp(1.2816 * 0.4)) };
  const v = usableVerdict(wide);
  assert.ok(v.p90Cents / v.p10Cents > 2.25);
  const html = distributionSheet(wide);
  assert.doesNotMatch(small(html), /the typical price/);
  assert.equal(priceOf(html), '$17.99');
});

test('A8: control, a measured range keeps the multiple', () => {
  const html = distributionSheet(F.BEYOND_HIGH);
  assert.equal(small(html), `${MULTIPLE} \u00b7 Pexi\u2019s estimate`);
});
