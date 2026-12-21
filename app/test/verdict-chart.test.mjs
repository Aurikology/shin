/**
 * THE PRICE VERDICT BELL: the curve math, the contract-to-screen mapping, and
 * the sheet that draws it.
 *
 * RULINGS.md "V1 verdict screen mechanics" (Jamin, 2026-09-30): "an animated
 * normal distribution chart and where their product price falls on it. It
 * will ALWAYS provide the answer(unless the user runs out of scans)", and "The
 * verdict speaks his words against the shopper's own thresholds". Built to
 * docs/verdict-distribution-design-2026-09-30.md, "The response contract",
 * against the fixtures in test/verdict-fixtures.mjs. What this file holds shut:
 *
 *   - the bell is an exact normal on LOG price: its 10th and 90th percentiles
 *     are exp(mu -/+ 1.2816 sigmaLog), checked against the normal CDF;
 *   - the server's numbers are drawn as sent; the client never works out a
 *     centre or a spread, only a zone for a price typed after the answer;
 *   - his four zones at his default thresholds, inclusive on the named side;
 *   - every case in the design's list the screen owns: no price yet, suspect,
 *     beyond (pinned, with the multiple), sale dots apart, dot labels, the
 *     bigger pack, notes, low or medium confidence, a better answer later;
 *   - every answer that carries a verdict ends in the bell on every route
 *     (barcode, typed, price), never in a refusal sheet;
 *   - both languages, no em dash, never "saved";
 *   - the motion is CSS that rests on its final state, off under
 *     prefers-reduced-motion, and the shopper's dot never slides.
 *
 * NOT VERIFIED HERE: how it looks. The Playwright walk at 390 x 844 is.
 */
import { test } from 'node:test';
import { cameraSource } from './camera-source.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cell = new Map();
globalThis.localStorage = {
  getItem: (k) => (cell.has(k) ? cell.get(k) : null),
  setItem: (k, v) => cell.set(k, String(v)),
  removeItem: (k) => cell.delete(k),
};
function inLocale(id, fn) {
  cell.set('shin.locale', id);
  try {
    return fn();
  } finally {
    cell.delete('shin.locale');
  }
}

const VC = await import('../public/js/lib/verdict-chart.js');
const {
  Z90, Z99, usableVerdict, zoneFor, shopperFor, shopperOf, multipleOf, ZONE_TIER, DEFAULT_THRESHOLDS,
} = VC;
const F = await import('./verdict-fixtures.mjs');
const { distributionSheet, catalogueSheet, distFace } = await import('../public/js/screens/camera.js');
const { t } = await import('../public/js/ui-strings.js');

const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const unesc = (s) => s?.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const attr = (html, name) => html.match(new RegExp(`<section class="sheet verdict dist[^"]*"[^>]*\\b${name}="([^"]*)"`))?.[1];
const between = (html, marker) => unesc(html.match(new RegExp(`${marker}[^>]*>([^<]*)<`))?.[1]);
const ariaOf = (html) => unesc(html.match(/<div class="ruler[^"]*" role="group" aria-label="([^"]*)"/)?.[1]);
const plainOf = (frag) => unesc(frag.replace(/<[^>]+>/g, ' ').replace(/[ \t\r\n]+/g, ' ').trim());
const lineOf = (html) => plainOf(html.match(/<p class="vd-line"[\s\S]*?<\/p>/)[0]);
const smallOf = (html) => plainOf(html.match(/<p class="vd-small"[\s\S]*?<\/p>/)[0]);
const pctOf = (html) => html.match(/data-dist-pct>([^<]*)</)?.[1];
const labelsOf = (html) => Object.fromEntries([...html.matchAll(/<span style="left:[\d.]+%">(\w+)<b>([^<]*)<\/b><\/span>/g)].map((m) => [m[1], m[2]]));
const NB = ' ';

/** Standard normal CDF (Abramowitz and Stegun 7.1.26, error under 1.5e-7). */
function phi(z) {
  const x = Math.abs(z) / Math.SQRT2;
  const k = 1 / (1 + 0.3275911 * x);
  const erf = 1 - (((((1.061405429 * k - 1.453152027) * k) + 1.421413741) * k - 0.284496736) * k + 0.254829592) * k * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

/* ============================================================== the math == */

test('the constants are the normal\'s own 90th and 99th percentiles, checked against the CDF', () => {
  assert.ok(Math.abs(phi(Z90) - 0.9) < 1e-6);
  assert.ok(Math.abs(phi(Z99) - 0.99) < 1e-6);
  // The control: the 75th-percentile constant, a plausible slip, fails the same check.
  assert.ok(Math.abs(phi(0.6745) - 0.9) > 0.1);
});

test('on the log axis the spread is an exact normal: p10 and p90 are exp(mu -/+ 1.2816 sigma), a tenth of the mass outside each', () => {
  const v = usableVerdict(F.NO_PRICE);
  const mu = Math.log(v.centreCents);
  assert.ok(Math.abs(Math.log(v.p10Cents) - (mu - Z90 * v.sigmaLog)) < 0.002);
  assert.ok(Math.abs(Math.log(v.p90Cents) - (mu + Z90 * v.sigmaLog)) < 0.002);
  assert.ok(Math.abs(phi((Math.log(v.p10Cents) - mu) / v.sigmaLog) - 0.1) < 0.002);
  // And it is NOT symmetric in dollars, which is what a linear-axis bug would draw.
  const up = Math.exp(mu + v.sigmaLog);
  const down = Math.exp(mu - v.sigmaLog);
  assert.ok(up - v.centreCents > v.centreCents - down);
});

test('p10 and p90 are drawn as sent; worked out from mu and sigma only when the wire lacks them', () => {
  const sent = usableVerdict({ ...F.NO_PRICE, p10Cents: 500, p90Cents: 700 });
  assert.equal(sent.p10Cents, 500);
  assert.equal(sent.p90Cents, 700);
  const bare = usableVerdict({ ...F.NO_PRICE, p10Cents: undefined, p90Cents: undefined });
  assert.ok(Math.abs(bare.p10Cents - Math.exp(Math.log(599) - Z90 * 0.18)) < 1e-9);
  // The centre and spread are never changed by the client.
  assert.equal(usableVerdict(F.GOOD).centreCents, F.GOOD.centreCents);
  assert.equal(usableVerdict(F.GOOD).sigmaLog, F.GOOD.sigmaLog);
});

test('a verdict that cannot be drawn is not drawn at all; optional fields default', () => {
  for (const bad of [null, {}, { ...F.GOOD, kind: 'range' }, { ...F.GOOD, centreCents: 0 }, { ...F.GOOD, sigmaLog: -1 }, { ...F.GOOD, sigmaLog: 'x' }, { ...F.GOOD, p10Cents: 900, p90Cents: 100 }]) {
    assert.equal(usableVerdict(bad), null, JSON.stringify(bad)?.slice(0, 60));
  }
  const v = usableVerdict({ kind: 'distribution', centreCents: 500, sigmaLog: 0.2 });
  assert.deepEqual(v.dots, []);
  assert.equal(v.shopper, null);
  assert.deepEqual(v.thresholds, DEFAULT_THRESHOLDS);
  assert.equal(v.confidence, 'low', 'an unstated confidence is never shown as sure');
  const many = usableVerdict({ ...F.CROWDED });
  assert.equal(many.dots.length, 12, 'the contract caps dots at 12');
  assert.deepEqual(usableVerdict({ ...F.GOOD, notes: ['old_prices', 'made_up'] }).notes, ['old_prices']);
});

test('his zones at his default thresholds, each boundary inclusive on the named side', () => {
  const c = 1000;
  assert.equal(zoneFor(700, c), 'great'); // exactly 30% under
  assert.equal(zoneFor(701, c), 'good');
  assert.equal(zoneFor(800, c), 'good'); // exactly 20% under
  assert.equal(zoneFor(801, c), 'reasonable');
  assert.equal(zoneFor(1199, c), 'reasonable');
  assert.equal(zoneFor(1200, c), 'bad'); // exactly 20% over
  // The shopper's own thresholds replace his defaults.
  assert.equal(zoneFor(850, c, { greatPct: 40, goodPct: 10, badPct: 5 }), 'good');
  assert.equal(zoneFor(1060, c, { greatPct: 40, goodPct: 10, badPct: 5 }), 'bad');
  assert.deepEqual(ZONE_TIER, { great: 'good', good: 'good', reasonable: 'fair', bad: 'walk_away' });
});

test('a price typed after the answer: zone, beyond past p1/p99, suspect when x100 or /100 lands inside p10 to p90', () => {
  const v = usableVerdict(F.NO_PRICE);
  const s = shopperFor(469, v);
  assert.equal(s.zone, 'good');
  assert.equal(s.offByPct, -21.7);
  assert.equal(s.beyond, null);
  assert.equal(s.suspect, null);
  const far = shopperFor(1799, v);
  assert.equal(far.beyond, 'high');
  assert.equal(far.suspect, null, 'x100 and /100 of 17.99 land nowhere near');
  const typo = shopperFor(59900, v);
  assert.deepEqual(typo.suspect, { suggestCents: 599 });
  const cents = shopperFor(6, v); // $0.06 for a $5.99 item: read as cents
  assert.deepEqual(cents.suspect, { suggestCents: 600 });
  assert.equal(shopperFor(0, v), null);
  // The server's shopper is drawn as sent, zone filled only when missing.
  assert.equal(shopperOf(usableVerdict(F.GOOD)).zone, 'good');
  assert.equal(shopperOf(usableVerdict({ ...F.GOOD, shopper: { ...F.GOOD.shopper, zone: null } })).zone, 'good');
});

test('the multiple a pinned price is of the typical price', () => {
  assert.equal(multipleOf(1799, 599), '3');
  assert.equal(multipleOf(119, 599), '0.2');
  assert.equal(multipleOf(59900, 599), '100');
  assert.equal(multipleOf(900, 600), '1.5');
});

test('a price past either end of the range is pinned at that end of the ruler; one inside is not', () => {
  // Deleted with the bell: logDomain, the 3 sigma axis span and the dot lanes (no subject). What the page owes is the pin.
  const high = inLocale('en', () => distributionSheet(F.BEYOND_HIGH));
  assert.match(high, /data-ruler-mark[^>]*data-pinned="high"/, 'a beyond-high price is pinned at the right end');
  const low = inLocale('en', () => distributionSheet(F.BEYOND_LOW));
  assert.match(low, /data-ruler-mark[^>]*data-pinned="low"/);
  assert.doesNotMatch(inLocale('en', () => distributionSheet(F.GOOD)), /data-pinned/, 'an ordinary price is pinned');
  assert.equal(usableVerdict(F.BEYOND_HIGH).shopper.beyond, 'high');
});

test('geometry: the ruler runs great, good, reasonable, bad in that order and the zones follow the thresholds', () => {
  const html = inLocale('en', () => distributionSheet(F.MEDIUM_SALE_BULK));
  const zones = [...html.matchAll(/<i data-tick="\d" data-z="(\w+)">/g)].map((m) => m[1]);
  assert.equal(zones.length, 55);
  assert.deepEqual([...new Set(zones)], ['great', 'good', 'reasonable', 'bad']);
  assert.deepEqual([...zones].sort((a, b) => ['great', 'good', 'reasonable', 'bad'].indexOf(a) - ['great', 'good', 'reasonable', 'bad'].indexOf(b)), zones, 'zones are not in order from cheap to dear');
  // Sale prices stay on the list, never in the estimate: the ruler's labels are the same with and without them.
  const v = usableVerdict(F.MEDIUM_SALE_BULK);
  assert.ok(v.dots.some((d) => d.kind === 'sale'));
  const without = inLocale('en', () => distributionSheet({ ...F.MEDIUM_SALE_BULK, dots: F.MEDIUM_SALE_BULK.dots.filter((d) => d.kind !== 'sale') }));
  assert.deepEqual(labelsOf(without), labelsOf(html));
});

test('the list: every price has its row with store, quantity and price, however crowded', () => {
  // Deleted with the bell: placeLabels and spreadLabels (labels on dots no longer exist).
  const html = inLocale('en', () => distributionSheet(F.CROWDED, { name: 'X' }));
  assert.doesNotMatch(html, /data-vb-dot|vb-dotlbl/, 'dots are drawn on the page');
  const rows = html.match(/class="vd-dotrow/g) ?? [];
  assert.equal(rows.length, 12, 'the list has every price');
  const half = html.slice(html.indexOf('<div class="sheet-half">'), html.indexOf('<div class="sheet-full">'));
  assert.ok(/Store \d+/.test(half) && (half.match(/1 kg/g) ?? []).length >= 12, 'a row lacks its store or quantity');
  assert.ok((half.match(/\$\d+\.\d\d/g) ?? []).length >= 12, 'a row lacks its price');
});

/* ======================================================= the screen, case by case == */

test('good, reasonable, bad, great: his word, the tier, one face per tier, the right bubble', () => {
  const cases = [
    [F.GOOD, 'good', 'good', 'good', 'Good price!'],
    [F.REASONABLE, 'reasonable', 'fair', 'fair', 'Fair price'],
    [F.BAD, 'bad', 'walk_away', 'walk', 'Pricey!'],
    [F.GREAT, 'great', 'good', 'delighted', 'Great price!'],
  ];
  for (const [fx, zone, tier, face, word] of cases) {
    const html = inLocale('en', () => distributionSheet(fx, { name: 'Kraft Peanut Butter 1 kg' }));
    assert.equal(attr(html, 'data-zone'), zone);
    assert.equal(attr(html, 'data-tier'), tier);
    assert.match(html, new RegExp(`<div class="shin-say" data-state="${face}"`), zone);
    assert.equal(between(html, 'data-dist-headline'), word);
    assert.equal(between(html, 'data-dist-name'), 'Kraft Peanut Butter 1 kg');
    assert.match(html, new RegExp(`data-ruler-mark data-bar="\\d+" data-z="${zone}"[^>]*>You<`), `${zone}: the You mark is not in its own zone`);
  }
  // Great with low confidence is not the intense face (AVATAR.md's gate).
  assert.equal(distFace('great', 'low'), 'fair'); // build 7 R-72: a not-confident price is never a smiling face
});

// Build 6 (2026-10-13, docs/design/ux-evidence-2026-10-09.md section 13): the line is how far off, then the typical price
// rounded (R-42, 599 shows $6.00 and the percent is from it) with the market named (R-52).
test('the line beside the answer: how far off in money, the percent on the stamp, against Pexi\'s estimate', async (t_) => {
  // Changed 2026-12-20: the sentence is money ("You pay $1.31 less than usual."), the percent is the stamp,
  // the range is the ruler's Low and High, and "Pexi's estimate" is the small line under the sentence.
  const store = await import('../public/js/store.js');
  store.pinMarket('CA');
  t_.after(() => store.pinMarket(null));
  const en = (fx) => inLocale('en', () => distributionSheet(fx));
  assert.equal(lineOf(en(F.GOOD)), 'You pay $1.31 less than usual.');
  assert.equal(pctOf(en(F.GOOD)), '\u221222');
  assert.equal(lineOf(en(F.BAD)), 'You pay $1.49 more than usual.');
  assert.equal(pctOf(en(F.BAD)), '+25');
  assert.equal(lineOf(en(F.FLOOR)), 'Right at the typical price.');
  assert.equal(smallOf(en(F.GOOD)), 'Pexi\u2019s estimate');
  assert.deepEqual(labelsOf(en(F.GOOD)), { Low: '$4.75', Typical: '$6.00', High: '$7.55' });
  const fr = (fx) => inLocale('fr', () => distributionSheet(fx));
  assert.equal(lineOf(fr(F.GOOD)), `Tu paies 1,31${NB}$ de moins que d\u2019habitude.`);
  assert.equal(pctOf(fr(F.GOOD)), '\u221222');
  assert.equal(smallOf(fr(F.GOOD)), 'Estimation de Pexi');
  assert.deepEqual(labelsOf(fr(F.GOOD)), { Bas: `4,75${NB}$`, Habituel: `6,00${NB}$`, Haut: `7,55${NB}$` });
});

test('case 23, no price yet: the ruler, no You mark, a price button; a typed price puts the mark in and places it', () => {
  const html = inLocale('en', () => distributionSheet(F.NO_PRICE, { name: 'Kraft Peanut Butter 1 kg' }));
  assert.match(html, /<div class="ruler"/);
  assert.doesNotMatch(html, />You<\/span>/);
  // R-70: the going-rate card has one button, "Enter shelf price", which opens the pad; no form on the card.
  assert.doesNotMatch(html, /<form|<input type="(?:text|number)/);
  assert.match(html, /data-act="dist-price"[^>]*>Enter shelf price</);
  assert.equal(between(html, 'data-dist-headline'), 'Target price');
  assert.match(lineOf(html), /^Aim for \$[\d.]+ or less\.$/);
  assert.deepEqual(labelsOf(html), { Low: '$4.75', Typical: '$6.00', High: '$7.55' }, 'the range, rounded, is on the card');
  assert.equal(attr(html, 'data-tier'), 'unknown');
  const typed = inLocale('en', () => distributionSheet(F.NO_PRICE, { name: 'Kraft Peanut Butter 1 kg', typedCents: 469, still: true }));
  assert.match(typed, /data-ruler-mark[^>]*>You</);
  assert.equal(attr(typed, 'data-zone'), 'good');
  assert.match(typed, /<span class="price">\$4\.69<\/span>/, 'the typed price is not on the receipt');
  assert.doesNotMatch(typed, /<button type="button" class="cta" data-act="dist-price"/, 'the Enter shelf price button stays after the price is placed');
  assert.match(typed, /<div class="ruler is-still"/, 'the repaint redrew the ruler with its entry motion');
});

test('case 24, suspect: one tap "Did you mean", and the ruler still shows', () => {
  const html = inLocale('en', () => distributionSheet(F.SUSPECT));
  assert.match(html, /<div class="ruler"/);
  assert.match(html, /data-act="dist-suspect" data-cents="599">Did you mean \$5\.99\?</);
  const fr = inLocale('fr', () => distributionSheet(F.SUSPECT));
  assert.match(fr, new RegExp(`>Voulais-tu dire 5,99${NB}\\$${NB}\\?<`)); // French spaces before ? (2026-11-21, ops 17)
  // The tap draws the suggested price in place of the one read.
  const fixed = inLocale('en', () => distributionSheet(F.SUSPECT, { typedCents: 599 }));
  assert.match(fixed, /<span class="price">\$5\.99<\/span>/);
  assert.equal(attr(fixed, 'data-zone'), 'reasonable');
  assert.doesNotMatch(fixed, /dist-suspect/);
});

test('case 25, beyond: pinned at the end of the ruler with the multiple', () => {
  const html = inLocale('en', () => distributionSheet(F.BEYOND_HIGH));
  assert.match(html, /data-ruler-mark[^>]*data-pinned="high"/);
  // The multiple is the small line's first part, before the estimate label (it was the pinned label on the bell).
  assert.equal(smallOf(html), '3x the typical price \u00b7 Pexi\u2019s estimate');
  const low = inLocale('fr', () => distributionSheet(F.BEYOND_LOW));
  assert.match(low, /data-ruler-mark[^>]*data-pinned="low"/);
  assert.equal(smallOf(low), '0,2 fois le prix habituel \u00b7 Estimation de Pexi');
});

// Deleted: D-244 (a pinned label sits above the curve). The bell, its curve and its label are gone; the pin itself is checked in case 25.

test('low confidence carries the reason in the half detent, none under the word; medium and high carry none (D13, 2026-10-10)', () => {
  // The top of the verdict is for useful information only: no doubt line in the peek at any level.
  // Low says in a few words why it is thin, as the one basis line. Medium's "Fairly sure, not
  // certain" named no reason and went with the 2026-10-10 audit (row 8).
  const half = (html) => html.slice(html.indexOf('<div class="sheet-half">'), html.indexOf('<div class="sheet-full">'));
  // Build 6 (2026-10-13, docs/design/ux-evidence-2026-10-09.md section 13): R-45 puts a three-dot meter and its word ("Fairly sure") beside the
  // provenance row at every level; the hedge sentence the audit removed stays gone.
  assert.doesNotMatch(half(inLocale('en', () => distributionSheet(F.MEDIUM_SALE_BULK))), /data-vd-reason|Fairly sure, not certain/);
  assert.match(between(half(inLocale('en', () => distributionSheet(F.LOW_CONFIDENCE))), 'data-vd-reason'), /^.{8,}/);
  assert.doesNotMatch(inLocale('en', () => distributionSheet(F.GOOD)), /data-dist-conf|data-vd-reason/);
  for (const v of [F.MEDIUM_SALE_BULK, F.LOW_CONFIDENCE]) assert.doesNotMatch(inLocale('en', () => distributionSheet(v)), /data-dist-conf/);
  assert.equal(attr(inLocale('en', () => distributionSheet(F.LOW_CONFIDENCE)), 'data-conf'), 'thin');
  assert.equal(attr(inLocale('en', () => distributionSheet(F.GOOD)), 'data-conf'), 'certain');
  assert.match(between(half(inLocale('fr', () => distributionSheet(F.LOW_CONFIDENCE))), 'data-vd-reason'), /^[A-ZÀ-Ý].{8,}/);
});

test('sale dots, the bigger pack, notes and where the estimate came from, in the half detent', () => {
  const html = inLocale('en', () => distributionSheet(F.MEDIUM_SALE_BULK, { name: 'Gin 750 ml' }));
  const half = html.slice(html.indexOf('<div class="sheet-half">'), html.indexOf('<div class="sheet-full">'));
  // Dots are gone from the page: the sale shows as a tagged row in the list.
  assert.match(half, /<li class="vd-dotrow[^"]*\bsale\b[^"]*"/);
  assert.match(plainOf(half), /\bSale\b/);
  assert.equal(between(half, 'data-vd-bigger'), 'A bigger pack, 1.75 L at BC Liquor, works out to $1.31 per 100 ml.');
  assert.deepEqual([...half.matchAll(/data-vd-note="([^"]+)"/g)].map((m) => m[1]), ['old_prices', 'other_region', 'few_prices']);
  // Build 6 (2026-10-13, docs/design/ux-evidence-2026-10-09.md section 13): R-56, the provenance row in plain words.
  assert.equal(between(half, 'data-vd-basis'), 'Typical for its category');
  assert.match(half, /data-act="correct"/, 'Correct is not at half');
  const peek = html.slice(html.indexOf('<div class="sheet-peek'), html.indexOf('<div class="sheet-half">'));
  assert.match(peek, /data-act="dist-save"/, 'the bookmark is not at the top');
  const foot = html.slice(html.indexOf('<div class="v-foot'));
  assert.equal((foot.match(/class="cta"/g) ?? []).length, 1, 'the foot has one primary action');
  const fr = inLocale('fr', () => distributionSheet(F.MEDIUM_SALE_BULK));
  assert.match(fr, new RegExp(`Un plus grand format, 1\\.75 L chez BC Liquor, revient à 1,31${NB}\\$ les 100${NB}ml\\.`));
  assert.match(plainOf(fr.slice(fr.indexOf('<div class="sheet-half">'))), /\bSolde\b/);
});

test('the accessible name says in words where the price falls, English and French', () => {
  // Build 6 (2026-10-13, docs/design/ux-evidence-2026-10-09.md section 13): the estimate and the band ends are rounded (R-42, R-43), and the
  // description ends with the band's own sentence (R-43).
  assert.equal(
    ariaOf(inLocale('en', () => distributionSheet(F.GOOD))),
    "Good price. Your price, $4.69, is 22% under the typical price. Pexi estimates the typical price at $6.00, with 8 in 10 prices between $4.75 and $7.55. Pexi's estimate of 8 in 10 prices, $4.75 to $7.55.",
  );
  assert.equal(
    ariaOf(inLocale('fr', () => distributionSheet(F.BAD))),
    `Trop cher. Ton prix, 7,49${NB}$, est 25${NB}% au-dessus du prix habituel. Pexi estime le prix habituel à 6,00${NB}$, avec 8 prix sur 10 entre 4,75${NB}$ et 7,55${NB}$. L’estimation de Pexi pour 8 prix sur 10, de 4,75${NB}$ à 7,55${NB}$.`,
  );
  assert.equal(ariaOf(inLocale('en', () => distributionSheet(F.NO_PRICE))), "Pexi estimates the typical price at $6.00, with 8 in 10 prices between $4.75 and $7.55. Pexi's estimate of 8 in 10 prices, $4.75 to $7.55.");
});

// Deleted: case 28 (the bell eases between two answers on log price; tweenVerdict is removed with the bell, no subject left).

/* ================================================= every route ends in the bell == */

test('every route that receives a verdict draws the bell before any refusal or failure sheet', () => {
  const src = cameraSource();
  const cat = src.slice(src.indexOf('function showCatalogue('), src.indexOf('function showCatalogue(') + 700);
  assert.match(cat, /if \(usableVerdict\(answer\?\.verdict\)\) \{[\s\S]*showDistribution\(answer\.verdict/);
  const own = src.slice(src.indexOf('function showOwnData('), src.indexOf('function showOwnData(') + 700);
  assert.match(own, /if \(usableVerdict\(id\?\.verdict\)\) \{[\s\S]*showDistribution\(id\.verdict/);
  const proc = src.slice(src.indexOf('step = 2; // Event'), src.indexOf("} else if (result.kind === 'gemini') {"));
  const bell = proc.indexOf('if (usableVerdict(result?.verdict))');
  assert.ok(bell > 0, 'proceed() does not draw a verdict');
  assert.ok(bell < proc.indexOf('refusalSheet('), 'a refusal is drawn before the verdict is looked at');
  assert.match(src, /if \(usableVerdict\(id\?\.verdict\)\) own = id;/);
  // A catalogue answer with a verdict is the bell; without one it is today's sheet, unchanged.
  const withVerdict = catalogueSheet({ kind: 'catalogue', outcome: 'catalogue_hit', identity: { name: 'X', brand: null, size: null, barcode: '1', category: null }, range: null, verdict: F.GOOD });
  assert.doesNotMatch(withVerdict, /data-verdict-bell/, 'catalogueSheet itself draws the old sheet; showCatalogue routes the verdict');
});

/* ===================================================== words and motion == */

const KEYS = ['vd_zone_great', 'vd_zone_good', 'vd_zone_reasonable', 'vd_zone_bad', 'vd_where_under', 'vd_where_over', 'vd_where_about', 'vd_off', 'vd_typical',
    'vd_basis_ai_line', 'vd_suspect', 'vd_multiple', 'vd_band', 'vd_alt_marked', 'vd_alt_bare', 'vd_sale', 'vd_price_label', 'vd_place', 'vd_dots_heading',
    'vd_basis', 'vd_basis_own_prices', 'vd_basis_other_size', 'vd_basis_leaf_category', 'vd_basis_parent_category', 'vd_basis_brand_markup',
    'vd_basis_claude_typical', 'vd_basis_category_prior', 'vd_basis_department_prior', 'vd_basis_global_prior', 'vd_bigger_pack', 'vd_unit_per_100_g', 'vd_unit_per_100_ml',
    'vd_unit_each', 'vd_unit_per_kg', 'vd_note_size_assumed', 'vd_note_other_region', 'vd_note_old_prices', 'vd_note_identity_conflict',
    'vd_note_claude_estimate', 'vd_note_few_prices'];
const FACTS = { pct: '22', centre: '$5.99', where: 'x', price: '$5.99', m: '3', low: '$4.77', high: '$7.52', verdict: 'Good price', asking: '$4.69', from: 'x', n: '4', quantity: '1 kg', store: 'Metro', unit: 'per 100 g' };

test('every bell string exists in both languages, the French is French, no em dash, never "saved"', () => {
  assert.ok(KEYS.length > 30);
  for (const key of KEYS) {
    const en = inLocale('en', () => t(key, FACTS));
    const fr = inLocale('fr', () => t(key, FACTS));
    assert.notEqual(en, key, `${key} missing in English`);
    assert.notEqual(fr, key, `${key} missing in French`);
    assert.notEqual(fr, en, `${key} is English in French`);
    for (const s of [en, fr]) {
      assert.doesNotMatch(s, /\u2014/, `${key} has an em dash`);
      assert.doesNotMatch(s, /\bsav(e|ed|ing|ings)\b|économis/i, `${key} makes a savings claim`);
    }
  }
  for (const id of ['en', 'fr']) {
    for (const fx of Object.values(F.ALL)) {
      const html = inLocale(id, () => distributionSheet(fx, { name: 'Item' }));
      assert.doesNotMatch(html, /\u2014/);
      const visible = html.replace(/<[^>]*>/g, ' ');
      // "Save it" is the watchlist action, not a claim; "saved" never appears.
      assert.doesNotMatch(visible, /\bsaved\b|économisé/i);
    }
  }
});

test('motion: the page\'s motion is CSS that is off under prefers-reduced-motion', () => {
  // Deleted with the bell: the curve, area, band, zone and dot animations and "the dot drops and never slides".
  const css = read('../public/css/screens/verdict.css');
  assert.match(css, /@keyframes v-pop/);
  const reduce = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.ok(reduce.length > 40, 'verdict.css has no reduced-motion block');
  assert.match(reduce, /animation:\s*none/);
  assert.match(reduce, /\.v-photo/, 'the photo still pops under reduced motion');
});
