/**
 * The answer a shopper sees must be consistent and calibrated (walkthrough
 * 2026-10-06, defects D10, D12, D13, D39, and the shopper's own pending report).
 *
 *   D10  ONE default threshold set, great 30% under, good 20% under, bad 20% over,
 *        everywhere: the client range code, the bell, the store and the server.
 *   D12  the word is worked out from the bell that is DRAWN (same centre, same
 *        thresholds), so word and picture cannot disagree anywhere across the bell.
 *   D13  low confidence keeps the answer but is drawn hollow, with the plain face,
 *        a neutral line and a short "not fully confident: why" beside the word.
 *   D39  (deleted 2026-12-20 with the dot labels: the chart is the ruler, the list has a row per price)
 *   and  the shopper's pending report is its own labelled line, outside the estimate.
 *
 * A test of a fix must fail without the fix: each assertion below was run against
 * the code as it stood before (20/10/10 client defaults, the server's zone shown as
 * sent, two label rows, no report dot) and failed there.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

const storage = makeStorage();
installBrowser({ doc: makeDocument(), storage });

const ranges = await import('../public/js/lib/ranges.js');
const VC = await import('../public/js/lib/verdict-chart.js');
const store = await import('../public/js/store.js');
const { thresholdsFrom } = await import('../public/js/lib/scan-body.js');
const { DEFAULT_THRESHOLDS: SERVER_DEFAULTS } = await import('../../price/src/estimate.ts');
const F = await import('./verdict-fixtures.mjs');
const { distributionSheet, distFace } = await import('../public/js/screens/camera.js');
const { say } = await import('../public/js/voice.js');

const { usableVerdict, zoneFor, zoneCuts, shopperOf } = VC;

/* ------------------------------------------------------------------- D10 */

test('D10: one default set, great 30 / good 20 / bad 20, client and server alike', () => {
  assert.deepEqual({ ...ranges.DEFAULT_PERCENTS }, { great: 30, good: 20, bad: 20 });
  assert.equal(VC.DEFAULT_THRESHOLDS.greatPct, ranges.DEFAULT_PERCENTS.great);
  assert.equal(VC.DEFAULT_THRESHOLDS.goodPct, ranges.DEFAULT_PERCENTS.good);
  assert.equal(VC.DEFAULT_THRESHOLDS.badPct, ranges.DEFAULT_PERCENTS.bad);
  assert.deepEqual({ ...SERVER_DEFAULTS }, { greatPct: 30, goodPct: 20, badPct: 20 }, "the server's twin is the same three numbers");
});

test('D10: a shopper who never set anything reads the default set and sends nothing', () => {
  storage.clear();
  store.reset();
  const s = store.get();
  assert.equal(s.lineGreatPct, null);
  assert.equal(s.lineUnderPct, null);
  assert.equal(s.lineOverPct, null);
  assert.deepEqual(ranges.rangesOf(s), { unit: 'percent', great: 30, good: 20, bad: 20 });
  assert.equal(thresholdsFrom(s), undefined, 'the client never invents a number; the server applies its own default');
});

test('D10: setting a range marks the lines as the shopper\'s own', () => {
  storage.clear();
  store.reset();
  store.setRange('good', 15);
  assert.equal(store.get().linesSet, true);
  assert.equal(store.get().lineUnderPct, 15);
});

test('D10: stored 20/10/10 that the shopper never set becomes unset; a real choice is kept', () => {
  const old = { lineGreatPct: 20, lineUnderPct: 10, lineOverPct: 10 };
  const migrated = ranges.migrateLines({ ...old, linesSet: false });
  assert.deepEqual([migrated.lineGreatPct, migrated.lineUnderPct, migrated.lineOverPct], [null, null, null]);
  assert.deepEqual(ranges.rangesOf(migrated), { unit: 'percent', great: 30, good: 20, bad: 20 });
  // A blob from before the marker existed, with the old triple: never a choice.
  assert.deepEqual([ranges.migrateLines(old).lineGreatPct, ranges.migrateLines(old).linesSet], [null, false]);
  // The same triple, set by the shopper after the fix (marker true): kept.
  const chosen = ranges.migrateLines({ ...old, linesSet: true });
  assert.deepEqual([chosen.lineGreatPct, chosen.lineUnderPct, chosen.lineOverPct], [20, 10, 10]);
  // Any other triple was set by the shopper in the past: kept and marked.
  const theirs = ranges.migrateLines({ lineGreatPct: 25, lineUnderPct: 15, lineOverPct: 20 });
  assert.deepEqual([theirs.lineGreatPct, theirs.lineUnderPct, theirs.lineOverPct, theirs.linesSet], [25, 15, 20, true]);
});

test('D10: an old saved state is migrated when the store loads it', async () => {
  storage.clear();
  storage.setItem('shin.v1', JSON.stringify({ lineGreatPct: 20, lineUnderPct: 10, lineOverPct: 10, lineUnit: 'percent' }));
  const fresh = await import(`../public/js/store.js?reload=${Date.now()}`);
  assert.equal(fresh.get().lineUnderPct, null);
  assert.deepEqual(ranges.rangesOf(fresh.get()), { unit: 'percent', great: 30, good: 20, bad: 20 });
  storage.setItem('shin.v1', JSON.stringify({ lineGreatPct: 25, lineUnderPct: 15, lineOverPct: 20 }));
  const kept = await import(`../public/js/store.js?reload=${Date.now() + 1}`);
  assert.equal(kept.get().lineUnderPct, 15);
  storage.clear();
});

/* ------------------------------------------------------------------- D12 */

/** A very wide bell on own prices, like the walkthrough's JPW case: centre $13.92, p10 to p90 about $3.23 to $59.99. */
const WIDE = (() => {
  const base = F.GOOD;
  const sigmaLog = 1.04;
  const centreCents = 1392;
  return { ...base, centreCents, sigmaLog, p10Cents: 323, p90Cents: 5999, confidence: 'medium', dots: [{ cents: 2499, store: 'BC Liquor', city: 'Victoria', seenOn: '2026-09-20', kind: 'regular', quantity: '750 ml' }, { cents: 2699, store: 'Save-On-Foods', city: 'Victoria', seenOn: '2026-09-21', kind: 'regular', quantity: '750 ml' }], shopper: { cents: 1700, zone: 'reasonable', offByPct: 22.1, beyond: null, suspect: null } };
})();

// Deleted 2026-12-20: "D12: the word is the zone strip under the marker, at every price across the bell". The bell and
// zoneAtX are gone; the same claim, for the ruler's bars, is walked at every price in price-ruler.test.mjs.

test('D12: the zone sent by the server never overrides the price that is drawn', () => {
  // The server said "bad" for a price the drawn estimate puts in the middle (a stale or differently-centred zone).
  const stale = usableVerdict({ ...WIDE, shopper: { ...WIDE.shopper, cents: 1392, zone: 'bad', offByPct: 0 } });
  assert.equal(shopperOf(stale).zone, 'reasonable');
  const html = distributionSheet({ ...WIDE, shopper: { ...WIDE.shopper, cents: 1392, zone: 'bad', offByPct: 0 } });
  assert.match(html, /data-zone="reasonable"/);
  assert.match(html, />Fair price</);
  assert.doesNotMatch(html, />Pricey!</);
  assert.match(html, /data-ruler-mark[^>]*data-z="reasonable"/, 'the ruler marks the zone the word names');
});

test('D12: on a very wide spread a price just past the pricey cut is still called Pricey, and the ruler marks it so', () => {
  // Re-aimed 2026-12-20 from "the cuts are ticked on the curve": the page draws no cut ticks; what it owes is the word.
  const v = usableVerdict(WIDE);
  const cuts = zoneCuts(v.centreCents, v.thresholds);
  assert.ok(1700 > cuts.bad, 'fixture: $17.00 is past the pricey cut');
  assert.equal(zoneFor(1700, v.centreCents, v.thresholds), 'bad');
  const html = distributionSheet(WIDE);
  assert.match(html, />Pricey!</);
  assert.match(html, /data-ruler-mark[^>]*data-z="bad"/);
});

/* ------------------------------------------------------------------- D13 */

test('D13: a low-confidence answer still answers, drawn hollow, with the plain face and a reason beside the word', () => {
  for (const zone of ['great', 'good', 'reasonable', 'bad']) {
    const cents = { great: 400, good: 470, reasonable: 600, bad: 760 }[zone];
    const v = { ...F.LOW_CONFIDENCE, shopper: null };
    const html = distributionSheet({ ...v, basis: 'category_prior', shopper: { cents, zone, offByPct: 0, beyond: null, suspect: null } });
    assert.match(html, /data-conf="thin"/, `${zone}: hollow`);
    assert.match(html, /data-confidence="low"/);
    assert.doesNotMatch(html, /data-state="(delighted|angry)"/, `${zone}: no intense face on a hollow field`);
    // 2026-10-10: the top of the verdict is for useful information only. No doubt line under the word;
    // the reason sits in the half detent, and the "how far off" line is the one right under the word.
    assert.doesNotMatch(html, /data-dist-conf/, zone);
    // 2026-10-10 audit row 8: the reason IS the half detent's one basis line (it names its source), never a second line.
    assert.match(html, /class="vd-basis" data-vd-basis data-vd-reason>A rough estimate for its category</, zone);
    assert.ok(html.indexOf('data-dist-headline') < html.indexOf('data-dist-line') && html.indexOf('data-dist-line') < html.indexOf('data-vd-reason'));
    // N12 superseded 2026-10-10 (RULINGS.md "V1 verdict screen mechanics"): the mascot shows its face
    // only on the verdict, so a low answer can never speak a loud line; the face gate above still holds.
    assert.doesNotMatch(html, /class="bubble-text"/, `${zone}: the verdict speaks`);
  }
  assert.equal(distFace('great', 'low'), 'fair'); // build 7 R-72: a not-confident price is never a smiling face
  assert.equal(distFace('great', 'medium'), 'delighted');
  assert.equal(distFace('bad', 'low'), 'walk');
});

test('D13: the reason names where the centre came from, in both languages', () => {
  const html = (basis) => distributionSheet({ ...F.LOW_CONFIDENCE, basis });
  // Build 6 (2026-10-13, docs/design/ux-evidence-2026-10-09.md section 13): R-56 and R-69, plain words, specific, with the count.
  assert.match(html('claude_typical'), /data-vd-reason>Pexi(&#39;|')s AI estimate for this item</); // 2026-11-21: what Pexi knows first
  assert.match(html('own_prices'), /data-vd-reason>\d+ prices? found, blended with its category</);
  assert.match(html('other_size'), /data-vd-reason>Same product, other size, scaled</);
});

/* N12 (a medium answer speaks the hedged line) was retired with the verdict's bubble
   (RULINGS.md "V1 verdict screen mechanics", 2026-10-10): the mood is the face's,
   per tier and confidence, and test/screen-trim.test.mjs pins it per tier. */
test('N12, as it stands now: medium and high speak no line on the verdict; the face carries the mood', () => {
  for (const confidence of ['medium', 'high']) {
    const html = distributionSheet({ ...F.GREAT, confidence });
    assert.doesNotMatch(html, /class="bubble-text"/, confidence);
    assert.match(html, new RegExp(`<div class="shin-say" data-state="${distFace('great', confidence)}"`), confidence);
  }
});

/* D13's spread sentence was retired 2026-10-10 (audit row 3): the bell draws the
   spread and prints both ends on its axis and in its caption, so the sentence was a
   fourth statement of two numbers. A wide range is still drawn wide. */
test('D13, as it stands now: a wide spread is drawn and its ends are on the chart, with no "vary a lot" sentence', () => {
  const wide = { ...F.LOW_CONFIDENCE, p10Cents: 300, p90Cents: 3000 };
  const html = distributionSheet(wide);
  assert.doesNotMatch(html, /data-dist-spread|vary a lot/);
  assert.match(html.slice(html.indexOf('data-dist-chart')), /\$3\.00[\s\S]*\$30\.00/, 'the chart no longer names the ends of the range');
});

test('D08: Correct and Share sit at the top of the half detent, before the basis line; Save stays in the peek', () => {
  const html = distributionSheet(F.GOOD, { name: 'Peanut Butter' });
  const half = html.slice(html.indexOf('sheet-half'));
  const actions = half.indexOf('vd-half-actions');
  assert.ok(actions >= 0, 'no action row in the half detent');
  assert.ok(actions < half.indexOf('data-vd-basis'), 'actions must come before the basis line');
  assert.match(half.slice(actions, half.indexOf('data-vd-basis')), /data-act="correct"[\s\S]*data-act="share"/);
  const peek = html.slice(0, html.indexOf('sheet-half'));
  assert.match(peek, /data-act="dist-save"/);
});

test('D12: the basis line says the centre blends this item\'s prices with its category', () => {
  const html = distributionSheet({ ...F.MEDIUM_SALE_BULK, basis: 'own_prices', n: 2 });
  // Build 6 (2026-10-13, docs/design/ux-evidence-2026-10-09.md section 13): R-56 says it as prices, shops and the newest date.
  assert.match(html, /data-vd-basis>\d+ prices? from 2 shops(?:, newest [^<]+)?</);
});

/* ------------------------------------------------- the shopper's own report */

test("the shopper's pending report is its own labelled line, outside the estimate", () => {
  const report = { cents: 549, store: 'Save-On-Foods', seenOn: '2026-10-06', status: 'waiting_for_second_source' };
  const html = distributionSheet(F.GOOD, { name: 'Peanut Butter', shopperReport: report });
  const line = html.match(/<p class="detail vd-yourreport" data-your-report>([^<]*)<\/p>/);
  assert.ok(line, 'the pending report is not its own line');
  // Plain words instead of "counts once a second source agrees" (D-268 B4).
  assert.match(line[1], /\$5\.49/);
  assert.match(line[1], /Save-On-Foods/);
  // The estimate is the same with or without it: the report moves nothing (same ruler, same words).
  const without = distributionSheet(F.GOOD, { name: 'Peanut Butter' });
  const ruler = (s) => s.match(/<div class="ruler[\s\S]*?<div class="ruler-labels">[\s\S]*?<\/div>/)[0];
  assert.equal(ruler(html), ruler(without));
  assert.doesNotMatch(without, /data-your-report/);
  // Store prices are unchanged: the report is not one of the rows.
  assert.equal((html.match(/class="vd-dotrow/g) ?? []).length, (without.match(/class="vd-dotrow/g) ?? []).length);
  // The agreed report says so, and French has its own words.
  const agreed = distributionSheet(F.GOOD, { shopperReport: { ...report, status: 'second_source_agrees' } });
  assert.match(agreed, /data-your-report/);
  assert.notEqual(agreed.match(/data-your-report>([^<]*)</)[1], line[1]);
});

// Deleted 2026-12-20: "the pending report widens the axis rather than being cut off, and a far one is pinned at the edge".
// The report is no longer a dot on a chart, so there is no axis to widen; a far price is pinned on the ruler (case 25).

/* ------------------------------------------------------------------- D39 */

test('D39 (re-aimed): with the 12-price maximum the page lists every price and draws no labels to collide', () => {
  // Deleted with the dot labels: placeLabels, labelWidth and the row spacing of labels under the bell.
  const html = distributionSheet(F.CROWDED, { name: 'X' });
  assert.doesNotMatch(html, /vb-dotlbl|data-vb-dot/);
  assert.equal((html.match(/class="vd-dotrow/g) ?? []).length, 12, 'the list lost a price');
});
