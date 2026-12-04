/**
 * D-329 (2026-12-03, Aurik's screens): the one-tap "What did you do?" row could never be drawn. It hung off the
 * Gemini sheet's "over_your_line" zone and a priceMatch line, and the server sends neither any more. The answer
 * shoppers get is the distribution sheet, so the row goes there, on the one answer that says look elsewhere:
 * a Bad price Pexi is not unsure of. The tap is the plan's "Acts on it" measure (docs/mvp-plan.md).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { distributionSheet, verdictWith, dot } from './ux/ux-b6-support.mjs';

const dots = [dot(400, 'Walmart', '1L'), dot(450, 'Loblaws', '1L'), dot(500, 'Metro', '1L')];
const at = (cents, confidence = 'medium') =>
  distributionSheet(verdictWith({ centreCents: 450, sigmaLog: 0.09, p10Cents: 400, p90Cents: 500, confidence, n: 3, dots, shopperCents: cents }), { name: 'Milk' });

test('a Bad price draws the "What did you do?" row with its four answers', () => {
  const html = at(900);
  assert.match(html, /data-zone="bad"/, 'the fixture is not a bad price');
  assert.match(html, /data-outcome-row/);
  const acts = [...html.matchAll(/data-act="outcome" data-outcome="([a-z_]+)"/g)].map((m) => m[1]);
  assert.deepEqual(acts, ['bought_elsewhere', 'price_matched', 'bought_here', 'not_bought']);
  // In the half detent, under the share row: a second look, never in the way of the verdict.
  assert.ok(html.indexOf('data-outcome-row') > html.indexOf('<div class="sheet-half">'));
  assert.ok(html.indexOf('data-outcome-row') < html.indexOf('<div class="sheet-full">'));
});

test('no row on a good price, on no shelf price, or on a Bad Pexi is unsure of', () => {
  assert.doesNotMatch(at(410), /data-outcome-row/, 'good');
  assert.doesNotMatch(at(null), /data-outcome-row/, 'no shelf price');
  assert.doesNotMatch(at(900, 'low'), /data-outcome-row/, 'low confidence');
});
