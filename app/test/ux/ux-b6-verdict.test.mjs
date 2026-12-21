/**
 * UX build 6, the verdict sheet's first position. Spec: docs/design/ux-evidence-2026-10-09.md
 * section 13, build 6.
 *
 * BLOCKS COVERED: R-40 (what is on the first position, in what order, how tall),
 * R-41 (asking price, keep), R-42 (typical price rounded, labelled, verdict from
 * the rounded value), R-43 (range wording, keep + rounded ends + description),
 * R-44 (four verdict words, keep), R-45 (dots + word + plain reason together),
 * R-52 (market named on the verdict), R-56 (provenance in plain words),
 * R-69 (what low confidence looks like), R-70 (no asking price).
 *
 * EXPECTED TODAY (2026-10-09, before build 6 lands):
 *   RED until built: every test whose name has no "(keep)" in it, except where the
 *                    name says "(defect)".
 *   GREEN:           the "(keep)" tests, which hold what already ships.
 *   RED = DEFECT:    the "(defect)" tests, which are keep-block claims the shipped code
 *                    does not meet. They stay red; each one names the defect.
 *
 * Test names start with the block number and quote the spec's figure ("60%", "34 px",
 * "8 in 10") so a failure line says which promise broke.
 *
 * CONTRACT THE NEW MARKUP IS HELD TO (the spec names the things, not their markup, so
 * these are the only handles this file uses):
 *   - the confidence meter is three elements whose class or data-attribute name has
 *     "conf" and "dot" in it (e.g. class="conf-dot filled"), inside the first position,
 *     within a few hundred characters of the confidence word; "filled" / "on" /
 *     data-filled="true" marks a lit dot;
 *   - the asking price, the typical-price line, the bell, the confidence word, the item
 *     name and the one button are found by their TEXT, in reading order, not by class;
 *   - sizes come from the stylesheet that ships (tokens.css, camera.css) or the element's
 *     own attribute, never from a copy of the number.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  FX, F, NAME, render, verdictWith, shopperBlock, dot, parts, plain, peekFlow, elementAt, elementsMatching, attr, svgOf, svgTexts,
  roundEstimateCents, usd, priceRe, declared, fontOf, px, rootTokens, CSS_FILES, parseRules, decls, money, store, withNow, VC,
} from './ux-b6-support.mjs';

const ZONE_WORD = /(?:Great price!|Good price!|Fair price|Pricey!)/;

/** Index of each landmark in `flow`, in order; fails naming the first missing or out-of-order one. */
function assertOrder(flow, marks, label) {
  let at = -1;
  for (const [name, re] of marks) {
    const m = re.exec(flow.slice(at + 1));
    assert.ok(m, `${label}: "${name}" is missing, or comes before the one above it. First position reads: ${flow}`);
    at = at + 1 + m.index;
  }
}

/** The first position as raw markup with the speech bubble and the face removed (they are Pexi's line, not layout). */
function peekRaw(html) {
  return parts(html).peek
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<p class="bubble-text">[\s\S]*?<\/p>/g, ' ')
    .replace(/<svg[^>]*class="face[^"]*"[\s\S]*?<\/svg>/g, ' ');
}

const buttonsIn = (fragment) => [...fragment.matchAll(/<button\b[\s\S]*?<\/button>/g)].map((m) => m[0]);
const actsIn = (fragment) => [...fragment.matchAll(/<button\b[^>]*data-act="([^"]*)"/g)].map((m) => m[1]);
/** The ruler's three labels, as the page prints them: { Low: "$4.75", Typical: ..., High: ... }. */
const rulerLabels = (html) => Object.fromEntries([...html.matchAll(/<span style="left:[\d.]+%">(\w+)<b>([^<]*)<\/b><\/span>/g)].map((m) => [m[1], m[2]]));
/** The price printed on the receipt, the shopper's own. */
const shownPrice = (html) => /<span class="price">([^<]*)<\/span>/.exec(html)?.[1] ?? null;
const rulerAria = (html) => attr(/<div class="ruler"[^>]*>/.exec(html)[0], 'aria-label');

/* =============================================================== R-40 */

// Deleted with the sheet: "R-40 pass 60%" and "R-40 (keep) pass 72% / 90% / 92%". The verdict is a full page now
// (every part always open, no detents), so those heights have no subject.

test('R-40 page: the verdict is one page with all three parts open, no grabber, and the detent never moves', () => {
  const html = render(FX.HIGH);
  assert.match(html, /<section class="sheet verdict dist vpage"/);
  assert.match(html, /data-detent="peek"/);
  parts(html);
  assert.doesNotMatch(html, /class="grabber|data-act="grab/, 'a grabber is drawn on a page');
});

// Amended 2026-10-13 to RULINGS.md "V1 verdict screen mechanics": no confidence label on the first screen.
test('R-40 order: verdict word, name, price, how far from usual in money, the estimate, the ruler; no confidence label', () => {
  const flow = peekFlow(render(FX.HIGH));
  assertOrder(flow, [
    ['verdict word', /Good price!/],
    ['item name', new RegExp(NAME)],
    ['asking price $4.69', priceRe(469)],
    ['the money line', /You pay \$1\.31 less than usual\./],
    ['the estimate label', /Pexi.s estimate/],
    ['the ruler', /Low \$[\d.,]+ Typical \$[\d.,]+ High \$[\d.,]+/],
  ], 'R-40 high confidence');
  assert.doesNotMatch(flow, /Very sure|Certain|Fairly sure|Not fully confident/, 'a confidence label is on the first position');
  assert.match(flow, /[\u2212+]?\d+ ?% /, 'the percent is on the stamp');
});

// Amended 2026-10-13: low confidence has the same first position as any verdict; the doubt is drawn, not said.
test('R-40 order, low confidence: the same first position, and no not-fully-confident line on it', () => {
  const flow = peekFlow(render(FX.LOW));
  assertOrder(flow, [
    ['verdict word', /Pricey!/],
    ['item name', new RegExp(NAME)],
    ['asking price $15.99', priceRe(1599)],
    ['the money line', /You pay \$2\.99 more than usual\./],
    ['the estimate label', /Pexi.s estimate/],
    ['the ruler', /Low \$[\d.,]+ Typical \$[\d.,]+ High \$[\d.,]+/],
  ], 'R-40 low confidence');
  assert.doesNotMatch(flow, /Not fully confident/);
});

test('R-40 must not show: the brand pink, a savings word, the barcode digits, the thumbs; the feet are Bought and Scan next', () => {
  for (const [name, v] of Object.entries({ HIGH: FX.HIGH, MEDIUM: FX.MEDIUM, LOW: FX.LOW, NO_PRICE: FX.NO_PRICE, SALE: FX.SALE, OUTSIDE: FX.OUTSIDE })) {
    const html = render(v);
    const raw = peekRaw(html);
    assert.doesNotMatch(raw, /thumb/i, `${name}: thumbs are on the first position`);
    assert.doesNotMatch(raw, /brand/i, `${name}: the brand pink is referenced on the first position`);
    const text = plain(raw.replace(/<button\b[\s\S]*?<\/button>/g, ' '));
    assert.doesNotMatch(text, /\bsavings?\b|\byou (?:could |would |will )?sav|\bsaved? \$/i, `${name}: a savings word is on the first position: ${text}`);
    assert.doesNotMatch(text, /\d{8,}/, `${name}: a barcode-length digit run is on the first position: ${text}`);
    const foot = /<div class="v-foot[\s\S]*<\/div>/.exec(html)[0];
    const feet = actsIn(foot);
    assert.deepEqual(feet, v.shopper ? ['dist-bought', 'cancel-scan'] : ['dist-price', 'cancel-scan'], `${name}: the feet are ${feet}`);
  }
});

/* =============================================================== R-41 */

test('R-41 (keep) pass: the asking price is exactly what was typed, to two decimals, never rounded', () => {
  for (const cents of [469, 500, 1999, 5, 12345]) {
    const html = render(FX.HIGH, { typedCents: cents });
    const price = shownPrice(html);
    assert.equal(price, money(cents, 'CAD'), `typed ${cents}: the receipt says ${price}`);
    assert.match(price, /\.\d\d$/, `${price} is not to two decimals`);
    assert.ok(rulerAria(html).includes(money(cents, 'CAD')), `typed ${cents}: the ruler's description does not carry it`);
  }
  assert.equal(money(500, 'CAD'), '$5.00');
  assert.equal(money(1999, 'CAD'), '$19.99', 'a price near $20 stays $19.99');
  assert.equal(money(Number.NaN, 'CAD'), '--', 'a non-number is "--"');
  assert.equal(money(499, ''), '4.99', 'no symbol when the currency is unknown');
});

test('R-41 (look re-aimed): the price figure is bold with tabular figures, and is itself the button that changes it', () => {
  assert.ok(/tabular-nums|var\(--figures\)/.test(declared('price', 'font-variant-numeric') ?? ''), 'tabular figures on the price');
  const html = render(FX.HIGH);
  assert.match(html, /<button type="button" class="v-price"[^>]*data-act="dist-price"[^>]*><span class="price">\$4\.69<\/span>/);
  assert.match(plain(/<button type="button" class="v-price"[\s\S]*?<\/button>/.exec(html)[0]), /\$4\.69 Change the price/);
});

/* =============================================================== R-42 */

const STEPS = [
  [437, 'under $10: nearest 5 cents'],
  [996, 'under $10: nearest 5 cents, near the top'],
  [1237, '$10 to $100: nearest 10 cents'],
  [12349, 'above $100: nearest dollar'],
];

test('R-42 pass 5 cents / 10 cents / $1: the typical price is rounded, on the page and in the ruler', () => {
  for (const [centre, why] of STEPS) {
    const rounded = roundEstimateCents(centre);
    const html = render(verdictWith({ centreCents: centre, sigmaLog: 0.2, confidence: 'high', n: 4, dots: FX.HIGH.dots, shopperCents: Math.round(centre * 0.9) }));
    const flow = peekFlow(html);
    assert.match(rulerLabels(html).Typical, priceRe(rounded), `${why}: the ruler's typical price reads ${rulerLabels(html).Typical}`);
    assert.doesNotMatch(flow, priceRe(centre), `${why}: the unrounded ${usd(centre)} is still on the page`);
    assert.doesNotMatch(rulerAria(html), priceRe(centre), `${why}: the ruler's description carries the unrounded estimate`);
  }
});

test('R-42 (keep) label: the typical price is worded as an estimate', () => {
  for (const [name, v] of Object.entries({ HIGH: FX.HIGH, LOW: FX.LOW, NO_PRICE: FX.NO_PRICE })) {
    const html = render(v);
    assert.match(html, /<span class="vd-estimate" data-vd-estimate>Pexi.s estimate<\/span>/, `${name}: the estimate label is gone`);
    assert.match(peekFlow(html), /Pexi.s estimate/, `${name}: the estimate label is gone`);
  }
});

test('R-42 pass: the verdict zone is computed from the rounded estimate, so the screen reproduces the verdict', () => {
  // centre 437 -> shown $4.35. The "good" cut is 20% under: 349.6 on 437 but 348.0 on 435.
  // A shelf price of 349 is "good" against the exact centre and "fair" against the number on screen.
  const v = verdictWith({ centreCents: 437, sigmaLog: 0.2, confidence: 'high', n: 4, dots: FX.HIGH.dots, shopperCents: 349 });
  assert.equal(v.shopper.zone, 'good', 'fixture: the server, working from the exact centre, says good');
  const html = render(v);
  assert.match(html, /data-zone="reasonable"/, 'the sheet kept the exact-centre zone instead of the one the shown $4.35 gives');
  assert.match(plain(parts(html).peek), /Fair price/);
  assert.doesNotMatch(plain(parts(html).peek), /Good price/);
});

test('R-42 pass: the percent and the money line are worked out from the rounded estimate', () => {
  // centre 102 -> shown $1.00. A shelf price of 80 is exactly 20% under $1.00 and 21.6% under the exact 102.
  const v = verdictWith({ centreCents: 102, sigmaLog: 0.1, confidence: 'high', n: 4, dots: [dot(100, 'Metro', '1 kg'), dot(104, 'Sobeys', '1 kg')], shopperCents: 80 });
  assert.equal(v.shopper.offByPct, -21.6, 'fixture: the server sends the exact-centre figure');
  const html = render(v);
  const flow = peekFlow(html);
  assert.match(html, /data-dist-pct>\u221220<em>%<\/em>/, `the percent should be 20 (from $1.00). Line: ${flow}`);
  assert.doesNotMatch(flow, /2[12]\.?\d* ?%/, 'the exact-centre percent leaked onto the screen');
  assert.match(plain(/data-dist-line[\s\S]*?<\/p>/.exec(html)[0]), /You pay \$0\.20 less than usual\./, 'the money line is not worked from $1.00');
});

/* =============================================================== R-43 */

// 2026-12-20: the range and typical price are the ruler's labels Low / Typical / High; the 8 in 10 sentence
// is the aria-label on the ruler. The old range line and the data-dist-typical / data-dist-range elements are gone.
test('R-43 (changed 2026-12-20) pass: the range is the ruler\'s Low and High, no caption under it', () => {
  for (const [name, v] of Object.entries({ HIGH: FX.HIGH, LOW: FX.LOW, NO_PRICE: FX.NO_PRICE })) {
    const html = render(v);
    const l = rulerLabels(html);
    assert.deepEqual(Object.keys(l), ['Low', 'Typical', 'High'], `${name}: the ruler's labels are ${Object.keys(l)}`);
    assert.doesNotMatch(html, /<figcaption/, `${name}: the report-like caption is back`);
    assert.doesNotMatch(html, /data-dist-typical|data-dist-range|class="vd-chart/, `${name}: the old range line is back`);
  }
});

test('R-43 pass: both ends of the range are rounded the way the typical price is', () => {
  for (const v of [FX.HIGH, FX.LOW, FX.NO_PRICE, verdictWith({ centreCents: 437, sigmaLog: 0.2, dots: FX.HIGH.dots, shopperCents: 400 })]) {
    const l = rulerLabels(render(v));
    assert.equal(l.Low, usd(roundEstimateCents(v.p10Cents)), `centre ${v.centreCents}: the low end is ${l.Low}`);
    assert.equal(l.High, usd(roundEstimateCents(v.p90Cents)), `centre ${v.centreCents}: the high end is ${l.High}`);
    assert.equal(l.Typical, usd(roundEstimateCents(v.centreCents)), `centre ${v.centreCents}: the typical price is ${l.Typical}`);
  }
});

test('R-43 pass: the ruler has an accessible description that says the same sentence', () => {
  for (const v of [FX.HIGH, FX.NO_PRICE]) {
    const lo = usd(roundEstimateCents(v.p10Cents));
    const hi = usd(roundEstimateCents(v.p90Cents));
    const label = rulerAria(render(v));
    assert.ok(label.includes(`Pexi's estimate of 8 in 10 prices, ${lo} to ${hi}`), `the description is "${label}"`);
  }
});

/* =============================================================== R-44 */

test('R-44 (keep) pass: four words, sentence case, never an icon, never shouting caps', () => {
  const cases = { great: 399, good: 469, reasonable: 600, bad: 760 };
  const words = { great: 'Great price!', good: 'Good price!', reasonable: 'Fair price', bad: 'Pricey!' };
  for (const [zone, cents] of Object.entries(cases)) {
    const html = render(verdictWith({ confidence: 'high', n: 4, dots: FX.HIGH.dots, shopperCents: cents }));
    const h = /<h2 class="vword"[^>]*>([^<]*)<\/h2>/.exec(html);
    assert.ok(h, `${zone}: no verdict word heading`);
    assert.equal(h[1], words[zone]);
    assert.equal(h[1], h[1][0].toUpperCase() + h[1].slice(1).toLowerCase(), 'sentence case');
  }
  assert.ok(!/uppercase/.test(declared('vword', 'text-transform') ?? ''), 'the verdict word is never shouting caps');
});

test('R-44 (keep) pass 108 px: the share card sets the word at 108', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../public/js/screens/share.js', import.meta.url), 'utf8');
  assert.match(src, /verdict:\s*108,/);
});

test('R-44 (changed): with no shopper price the headline is "Target price", never a verdict word', () => {
  const html = render(FX.NO_PRICE);
  const word = /<h2 class="vword[^"]*"[^>]*>([^<]*)<\/h2>/.exec(html)[1];
  assert.equal(word, 'Target price');
  assert.doesNotMatch(word, ZONE_WORD);
});

/* =============================================================== R-45 */

/*
 * R-45 amended 2026-10-13 to RULINGS.md "V1 verdict screen mechanics" (2026-10-10): the word, its three
 * dots and the low-confidence reason are together, as the spec says, but in the half position beside the
 * provenance row, where the ruling puts the reason; the first position carries no doubt line.
 */
/** The raw half position around the confidence word. */
function confRegion(html, wordRe) {
  const raw = parts(html).half;
  const i = raw.search(wordRe);
  assert.ok(i >= 0, `the confidence word ${wordRe} is not in the half position. It reads: ${plain(raw)}`);
  return raw.slice(Math.max(0, i - 700), i + 700);
}
const DOT_TAG = /<[a-z]+\b[^>]*(?:conf[\w-]*dot|dot[\w-]*conf)[^>]*>/gi;
const lit = (tag) => /\b(?:filled|on)\b/.test(attr(tag, 'class') ?? '') || /data-(?:filled|on)="true"/.test(tag);

const LEVELS = [
  // Amended 2026-11-25: f23fd5e (Jamin) renamed the high word "Certain" to "Very sure".
  ['high', FX.HIGH, /Very sure/, 3],
  ['medium', FX.MEDIUM, /Fairly sure/, 2],
  ['low', FX.LOW, /Not fully confident/, 1],
];

test('R-45 pass: the half position says the confidence in a word: Very sure, Fairly sure, Not fully confident', () => {
  for (const [level, v, re] of LEVELS) {
    assert.match(plain(parts(render(v)).half), re, `${level}: the confidence word is missing`);
    assert.doesNotMatch(peekFlow(render(v)), re, `${level}: the confidence word is on the first position`);
  }
});

test('R-45 pass: a three-dot meter sits with the word, lit 3 / 2 / 1 for high / medium / low', () => {
  for (const [level, v, re, litCount] of LEVELS) {
    const region = confRegion(render(v), re);
    const dots = region.match(DOT_TAG) ?? [];
    assert.equal(dots.length, 3, `${level}: ${dots.length} confidence dots beside the word, the spec wants 3`);
    assert.equal(dots.filter(lit).length, litCount, `${level}: ${dots.filter(lit).length} lit dots, want ${litCount}`);
  }
});

test('R-45 pass 10 px / 6 px: each dot is 10 px across with 6 px between', () => {
  const region = confRegion(render(FX.HIGH), /Very sure/);
  const first = (region.match(DOT_TAG) ?? [])[0];
  assert.ok(first, 'no confidence dot to measure');
  const tok = (attr(first, 'class') ?? '').split(/\s+/).find((c) => /dot/.test(c));
  const inline = attr(first, 'style') ?? '';
  const size = (p) => px(declared(tok, p)) ?? Number((new RegExp(`${p}:\\s*(\\d+(?:\\.\\d+)?)px`).exec(inline) ?? [])[1] ?? NaN);
  assert.equal(size('width'), 10, 'dot width');
  assert.equal(size('height'), 10, 'dot height');
  const gaps = [declared(tok, 'margin-right'), declared(tok, 'margin-inline-end'), declared(tok, 'margin')].filter(Boolean).join(' ');
  const container = (attr(elementAt(region, region.indexOf(region.match(/<[a-z]+\b[^>]*conf[\w-]*(?:meter|dots)[^>]*>/i)?.[0] ?? '\u0000')), 'class') ?? '').split(/\s+/)[0];
  assert.ok(/\b6px\b|\b3px\b/.test(gaps) || px(declared(container, 'gap')) === 6, `no 6 px gap between dots (dot margins "${gaps}", container gap ${declared(container, 'gap')})`);
});

test('R-45 pass: never a number like "62%" for confidence', () => {
  for (const [level, v, re] of LEVELS) {
    const region = plain(confRegion(render(v), re));
    assert.doesNotMatch(region, /\d+\s?%/, `${level}: a percentage sits by the confidence word: ${region}`);
  }
});

test('R-45 pass: on low confidence the reason is in plain words with the count ("1 price found, blended with its category")', () => {
  const half = plain(parts(render(FX.LOW)).half);
  assert.match(half, /Not fully confident 1 price found, blended with its category/, `the half position reads: ${half}`);
});

/* =============================================================== R-52 */

test('R-52 (changed 2026-12-20) pass: with a market known the first screen is still the same money line', () => {
  store.pinMarket('CA');
  try {
    assert.equal(store.market().country, 'Canada', 'fixture: the market is Canada');
    const flow = peekFlow(render(FX.HIGH));
    assert.match(flow, /You pay \$1\.31 less than usual\./, `the line reads: ${flow}`);
    assert.doesNotMatch(flow, /Typical price in Canada, Pexi's estimate/, 'the report-like market caption is back');
  } finally {
    store.pinMarket(null);
  }
});

test('R-52 (changed) pass: with a photo the face sits beside the sentence at 44 px, without one the face is the picture', () => {
  const withPhoto = render(FX.HIGH, { thumb: 'data:image/jpeg;base64,AAAA' });
  const say = /<div class="v-say">[\s\S]*?<p class="vd-line"/.exec(withPhoto)?.[0] ?? '';
  assert.match(say, /class="shin-say[^"]*"/, 'with a photo the face is not beside the sentence');
  // The page asks shinFace for 44, and shin.js floors a face at 48 (its own comment), so the markup says 48.
  const w = Number(/width="(\d+)"/.exec(say)?.[1]);
  assert.ok(w >= 44 && w <= 48, `the face beside the sentence is ${w} px, want the small 44 to 48`);
  assert.match(withPhoto, /<span class="v-photo">/);
  const bare = render(FX.HIGH);
  assert.doesNotMatch(/<div class="v-say">[\s\S]*?<p class="vd-line"/.exec(bare)[0], /shin-say/, 'without a photo the face is beside the sentence too');
  assert.match(/<div class="v-pic">[\s\S]*?<span data-live="stamp"/.exec(bare)[0], /shin-say/, 'without a photo the face is not the picture');
});

test('R-52 (keep) pass: the market picker stays hidden', async () => {
  const { FLAGS } = await import('../../public/js/flags.js');
  assert.equal(FLAGS.market, false, 'the market flag is on; the You row and the picker would show');
});

test('R-52: with no market known the caption never prints "in undefined", "in null" or "in ,"', () => {
  store.pinMarket(null);
  let html = null;
  try {
    html = render(FX.HIGH);
  } catch (e) {
    return; // failing loudly is allowed
  }
  assert.doesNotMatch(plain(html), /\bin (?:undefined|null|NaN)\b|\bin ,/);
});

/* =============================================================== R-56 */

const NOW = '2026-10-09T00:30:00Z';
const PROV = [
  ['own_prices', { n: 3, basis: 'own_prices', confidence: 'high', dots: [dot(549, 'Save-On-Foods', '1 kg', '2026-10-06'), dot(599, 'Walmart', '1 kg', '2026-10-04'), dot(649, 'Metro', '1 kg', '2026-10-02')] }, /3 prices from 3 shops, newest 3 days ago/],
  ['other_size', { n: 1, basis: 'other_size', confidence: 'medium', dots: [] }, /Same product, other size, scaled/],
  ['leaf_category', { n: 0, basis: 'leaf_category', confidence: 'medium', dots: [] }, /Typical for its category/],
  ['brand_markup', { n: 0, basis: 'brand_markup', confidence: 'low', dots: [] }, /The brand's usual markup on its category/],
  // The spec's "Pexi's own estimate" is said as AI's (RULINGS.md "Reviews": the shopper can tell where the info comes from).
  ['claude_typical', { n: 0, basis: 'claude_typical', confidence: 'low', dots: [] }, /Pexi(&#39;|')s AI estimate for this item/],
];

test('R-56 pass: each source says where the estimate came from in plain words, with count and newest date', () => {
  withNow(NOW, () => {
    for (const [basis, over, re] of PROV) {
      const half = plain(parts(render(verdictWith({ ...over, shopperCents: 469 }))).half);
      assert.match(half, re, `${basis}: the provenance row is missing. The half position reads: ${half}`);
    }
  });
});

// Moved 2026-10-10 (RULINGS.md "V1 verdict screen mechanics": the top of the verdict is for useful
// information only). The two thin sources still always say why they are thin, but in the half
// detent beside the provenance row, not on the first position.
test('R-56 (keep) pass: the last two sources always carry their reason in the half position, none on the first', () => {
  for (const basis of ['brand_markup', 'claude_typical']) {
    const over = PROV.find((p) => p[0] === basis)[1];
    const html = render(verdictWith({ ...over, shopperCents: 469 }));
    assert.doesNotMatch(peekFlow(html), /Not fully confident/, `${basis}: the first position carries no doubt line`);
    assert.match(parts(html).half, /data-vd-reason/, `${basis}: the half position carries the reason`);
  }
});

test('R-56 pass: provenance is small type in the muted ink, not mono caps', () => {
  const html = render(FX.HIGH);
  const row = /<[a-z]+ class="([^"]*)"[^>]*data-vd-basis/.exec(html);
  assert.ok(row, 'no provenance row (data-vd-basis) in the half position');
  const cls = row[1].split(/\s+/).pop();
  const size = px(declared(cls, 'font-size')) ?? fontOf(declared(cls, 'font') ?? '').size;
  assert.ok(size >= 12 && size <= 14, `${cls} is ${size} px, want small type`);
  const colour = declared(cls, 'color');
  assert.equal(colour, 'var(--ink-muted)', `${cls} colour is ${colour}`);
  assert.ok(!/uppercase/.test(declared(cls, 'text-transform') ?? ''), 'uppercase');
  assert.ok(!/mono/.test(declared(cls, 'font-family') ?? declared(cls, 'font') ?? ''), 'monospace');
});

/* =============================================================== R-69 */

test('R-69 (keep): low confidence is hollow, keeps the verdict hue, wears a plain face and has no shake', () => {
  for (const cents of [400, 470, 600, 760]) {
    const html = render(verdictWith({ ...FX.LOW, shopperCents: cents }));
    assert.match(html, /data-conf="thin"/, 'hollow');
    assert.doesNotMatch(html, /data-tier="unknown"/, 'a low-confidence verdict keeps its hue');
    assert.doesNotMatch(html, /data-state="(?:delighted|angry)"/, 'no intense face');
    assert.doesNotMatch(html, /shake|buzz|vibrat/i, 'no shake or buzz in the markup');
  }
  const thinRules = [...parseRules(CSS_FILES.camera), ...parseRules(CSS_FILES.verdict)].filter((r) => /data-conf="thin"/.test(r.sel));
  assert.ok(thinRules.length > 0, 'the stylesheet has no hollow rules');
  for (const r of thinRules) assert.doesNotMatch(r.body, /animation[^;]*shake/i, `${r.sel} shakes`);
});

// Reversed 2026-10-10 (Jamin: "the most useless info put at the top of the page"): the reason line
// is in the half position, in plain words with no "Not fully confident:" prefix.
test('R-69 (keep): the reason line is in the half position, not on the first', () => {
  const { peek, half } = parts(render(FX.LOW));
  assert.doesNotMatch(plain(peek), /Not fully confident/);
  assert.match(half, /data-vd-reason/);
  assert.doesNotMatch(plain(half), /Not fully confident:/, 'plain words, no prefix');
});

test('R-69 (re-aimed): the ruler\'s ends say what the engine says and are not clamped to the screen', () => {
  const html = render(verdictWith({ ...FX.LOW, sigmaLog: 0.9, centreCents: 1299, p10Cents: 300, p90Cents: 5600 }));
  const l = rulerLabels(html);
  assert.equal(l.Low, usd(roundEstimateCents(300)));
  assert.equal(l.High, usd(roundEstimateCents(5600)));
  const marks = [...html.matchAll(/<span style="left:([\d.]+)%">/g)].map((m) => Number(m[1]));
  assert.ok(marks.every((x) => x >= 0 && x <= 100), `a label leaves the ruler: ${marks}`);
  assert.ok(Math.max(...marks) - Math.min(...marks) > 30, 'a very wide estimate should draw a wide band');
});

// Amended 2026-10-13: the spec put this line on the first position; RULINGS.md (2026-10-10) moved it to the half.
test('R-69 pass: the reason is specific ("1 price found, blended with its category"), not the generic "few prices"', () => {
  const { peek, half } = parts(render(FX.LOW));
  assert.match(plain(half), /1 price found, blended with its category/);
  assert.doesNotMatch(plain(half), /few prices/i);
  assert.doesNotMatch(plain(peek), /Not fully confident/);
});

/* =============================================================== R-70 */

test('R-70 (keep) pass: no asking price gives the ruler with a Goal mark, no You mark and no verdict word', () => {
  const html = render(FX.NO_PRICE);
  assert.match(html, /<span class="ruler-mark" data-ruler-mark[^>]*>Goal<\/span>/, 'the ruler has no Goal mark');
  assert.doesNotMatch(html, />You<\/span>/, 'a "You" mark is drawn with no price');
  assert.doesNotMatch(plain(parts(html).peek), ZONE_WORD, 'a verdict word appears with no price');
});

test('R-70 pass: no colour field (and still no verdict word)', () => {
  const html = render(FX.NO_PRICE);
  assert.doesNotMatch(plain(parts(html).peek), ZONE_WORD, 'a verdict word appears with no price');
  assert.match(html, /data-conf="reading"/, 'the going-rate card sits on the neutral surface, not a solid or hollow verdict field');
  assert.match(html, /data-zone=""/);
});

test('R-70 pass: the page names the price to aim for, and the range is the ruler\'s rounded ends', () => {
  const html = render(FX.NO_PRICE);
  const line = plain(/<p class="vd-line"[\s\S]*?<\/p>/.exec(html)[0]);
  assert.match(line, /^Aim for \$[\d.,]+ or less\.$/, line);
  const l = rulerLabels(html);
  assert.equal(l.Low, usd(roundEstimateCents(FX.NO_PRICE.p10Cents)));
  assert.equal(l.High, usd(roundEstimateCents(FX.NO_PRICE.p90Cents)));
});

test('R-70 pass: "Based on 4 sellers" in small type', () => {
  const html = render(FX.NO_PRICE);
  assert.match(peekFlow(html), /Based on 4 sellers/);
  const m = /<small class="vd-sellers">Based on 4 sellers/.exec(html);
  assert.ok(m, 'the sellers line is not a <small> in the small line');
  const size = px(declared('vd-small', 'font-size')) ?? fontOf(declared('vd-small', 'font') ?? '').size;
  assert.ok(size != null && size <= 14, `the sellers line is ${size} px, want small type (14 or less)`);
});

test('R-70 pass: one primary button, "Enter shelf price", beside Scan next, and no price form', () => {
  const html = render(FX.NO_PRICE);
  const foot = /<div class="v-foot[\s\S]*<\/div>/.exec(html)[0];
  const buttons = buttonsIn(foot);
  assert.deepEqual(buttons.map((b) => attr(b, 'data-act')), ['dist-price', 'cancel-scan']);
  assert.equal(plain(buttons[0]), 'Enter shelf price');
  assert.doesNotMatch(html, /<form|<input type="(?:text|number)/, 'a price form is still on the card');
});

/* ---------------------------------------------- the same words, the other fixtures */

test('R-40..R-70 (keep): every fixture renders a page with a peek, a half and a full, and prints no placeholder text', () => {
  for (const [name, v] of Object.entries(FX)) {
    const html = render(v);
    parts(html);
    assert.doesNotMatch(plain(html), /\b(?:undefined|null|NaN)\b/, `${name}: placeholder text leaked`);
    // The stamp is a live slot that is empty by design at 100% or more and with no price.
    const bare = html.replace(/<span data-live="stamp"><\/span>/g, '').replace(/<span><\/span>/g, '');
    assert.doesNotMatch(bare, /<(?:h2|p|b|span|li)\b[^>]*>\s*<\/(?:h2|p|b|span|li)>/, `${name}: an empty element was printed`);
  }
  assert.ok(VC && F && shopperBlock && elementsMatching && withNow && CSS_FILES);
});
