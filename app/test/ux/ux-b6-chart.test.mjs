/**
 * UX build 6, the chart, now the price ruler (2026-12-20: the verdict is a full page; the bell, its store dots,
 * its dot labels and its axis are gone). Spec: docs/design/ux-evidence-2026-10-09.md section 13, build 6.
 *
 * BLOCKS COVERED: R-67 (the shopper's mark), R-46 (every store price, in the list), R-47 (sale prices),
 * R-64 (no tick numbers), R-65 (the typical price is an estimate; doubt is drawn), R-62 (the shopper's mark where it
 * falls), R-66 (solid against hollow).
 *
 * DELETED WITH THE BELL (no subject left): R-67 vertical guide line, 2 px line, 12 px dot, 16 px bold label,
 * currentColor mark parts and the arrow at the edge; R-46 "at most four dot labels" and "long store name cut with a
 * middle ellipsis on a dot label"; R-47 "a sale dot is a diamond" and "the sale dot is labelled Sale on the bell";
 * R-64 "the bell is a normal curve on log price" (bellGeometry and bellHeight are removed; the ruler's own maths is in
 * price-ruler.test.mjs); R-65 "no bold line through the middle"; R-68 chart size minimums, dot size, label size,
 * "four labels on dots" and the 3:1 curve and dot marks; R-66 "12% hollow tint" and "certain and sure share one
 * look" (the sheet's solid look moved into the page).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { priceAge } from '../../public/js/lib/dom.js';
import {
  FX, NAME, render, verdictWith, dot, parts, plain, attr, elementsMatching,
  declared, parseRules, decls, CSS_FILES, THEMES, TIER_IDS, ratio, mix, usd, roundEstimateCents, VC, ALL, peekFlow, px,
} from './ux-b6-support.mjs';

const rulerLabels = (html) => Object.fromEntries([...html.matchAll(/<span style="left:[\d.]+%">(\w+)<b>([^<]*)<\/b><\/span>/g)].map((m) => [m[1], m[2]]));
const markOf = (html) => /<span class="ruler-mark" data-ruler-mark([^>]*)>([^<]*)<\/span>/.exec(html);
const lineOf = (html) => plain(/<p class="vd-line"[\s\S]*?<\/p>/.exec(html)[0]);
const smallOf = (html) => plain(/<p class="vd-small"[\s\S]*?<\/p>/.exec(html)[0]);

/* =============================================================== R-67 */

test('R-67 (re-aimed) the shopper\'s mark is on the ruler, says "You", and sits in the bar of its own word', () => {
  const html = render(FX.HIGH);
  const m = markOf(html);
  assert.ok(m, 'no shopper mark on the ruler');
  assert.equal(m[2], 'You');
  assert.equal(attr(`<x${m[1]}>`, 'data-z'), 'good', 'the mark is not in the zone the headline names');
  assert.equal(html.match(/<span class="ruler-mark"/g).length, 1, 'more than one mark');
});

test("R-67 (D-227) pass: the mark's ink is the field's own --tier-on, and --ink on the hollow one", () => {
  const rules = [...parseRules(CSS_FILES.camera), ...parseRules(CSS_FILES.verdict)].filter((r) => !r.media);
  const colour = (sel) => decls(rules.find((r) => r.sel === sel).body).color;
  assert.equal(colour('.vpage[data-conf="thin"] .v-logo'), 'var(--ink)', 'on the hollow field the logo is in --ink');
  assert.equal(colour('.v-logo'), 'var(--tone-ink)', 'on a solid field the page takes the field\'s own ink');
});

/*
 * D-227. The arithmetic says no one ink can clear 4.5:1 on green and on red, so each field has its own --tier-on
 * (held at 4.5 on the solid fields by tokens.test.mjs) and the hollow field, a tint of the ground, uses --ink.
 */
test('R-67 [A] pass 3:1 / 4.5: the mark clears 3:1 as a graphic and 4.5 as bold text on every verdict field, both themes', () => {
  const bad = [];
  for (const [theme, T] of THEMES) {
    for (const tier of TIER_IDS) {
      const solid = T[`--${tier}`];
      const hollow = mix(solid, T['--ground'], 0.12);
      for (const [fill, field, ink] of [['solid', solid, T[`--${tier}-on`]], ['hollow', hollow, T['--ink']]]) {
        const r = ratio(ink, field);
        if (r < 4.5) bad.push(`${theme}/${tier}/${fill}: ${ink} on ${field} = ${r.toFixed(2)}`);
      }
    }
  }
  assert.deepEqual(bad, [], 'the mark misses the floor on these (the label needs 4.5, the line and dot 3.0, and 4.5 clears both)');
});

test('R-67 pass: far past the end the money line says how much, and "3x the typical price" comes before the estimate label', () => {
  const html = render(FX.OUTSIDE);
  assert.match(lineOf(html), /^You pay \$11\.99 more than usual\.$/);
  assert.equal(smallOf(html), '3x the typical price \u00b7 Pexi\u2019s estimate', `the small line reads ${smallOf(html)}`);
  assert.match(html, /data-pinned="high"/, 'the mark is not pinned at the high end');
  assert.match(html, /<span class="price">\$17\.99<\/span>/, 'the price itself is not printed');
});

test('R-67 (keep) pass: within 15% of the typical price the mark is still drawn', () => {
  const html = render(FX.NEAR);
  assert.ok(markOf(html), 'no mark near the typical price');
  assert.equal(markOf(html)[2], 'You');
  assert.match(html, /<span class="price">\$5\.80<\/span>/);
});

test('R-67 pass: within 1% of the typical price the page says "Right at the typical price." and no multiple', () => {
  const html = render(verdictWith({ confidence: 'high', n: 4, dots: FX.HIGH.dots, shopperCents: 599 }));
  assert.equal(lineOf(html), 'Right at the typical price.');
  assert.doesNotMatch(smallOf(html), /typical price \u00b7/, 'a multiple is printed beside a price at the typical one');
});

/* =============================================================== R-46 */

test('R-46 (keep) every store price carries store, quantity, price and date, in the list', () => {
  for (const [name, v] of Object.entries({ HIGH: FX.HIGH, SALE: FX.SALE })) {
    const html = render(v);
    const half = parts(html).half;
    assert.doesNotMatch(html, /data-vb-dot|vb-dotlbl|<circle class="vb-dot/, `${name}: dots are drawn on the page`);
    v.dots.forEach((d, i) => {
      for (const [what, text] of [['store', d.store], ['quantity', d.quantity], ['price', usd(d.cents)], ['date', d.seenOn]]) {
        // The list prints the date by the one rule every list uses (R-55, build 7), never the raw ISO day.
        const shown = what === 'date' ? priceAge(text).label : text;
        assert.ok(plain(half).includes(shown), `${name} row ${i}: the list lacks the ${what} (${shown})`);
      }
    });
  }
});

test('R-46 pass: a row per price, in the list, however many prices there are', () => {
  const many = verdictWith({
    centreCents: 1000, sigmaLog: 0.5, confidence: 'high', n: 12,
    dots: Array.from({ length: 12 }, (_, i) => dot(Math.round(Math.exp(Math.log(1000) + (i - 5.5) * 0.18)), `S${i + 1}`, '1 kg')),
    shopperCents: 900,
  });
  const rows = elementsMatching(parts(render(many)).half, /<li class="vd-dotrow[^"]*"[^>]*>/);
  assert.equal(rows.length, 12);
});

test('R-46 pass 72 px: a list row is 72 px tall with the price right-aligned in its own element and "Sale" as a tag', () => {
  const html = render(FX.SALE);
  const { half } = parts(html);
  const rows = elementsMatching(half, /<li class="vd-dotrow[^"]*"[^>]*>/);
  assert.equal(rows.length, 3, 'a row per price');
  const h = px(declared('vd-dotrow', 'min-height')) ?? px(declared('vd-dotrow', 'height'));
  assert.equal(h, 72, `a row is ${h} px tall`);
  const d = FX.SALE.dots[0];
  const row = rows[0].html;
  const els = elementsMatching(row, /<(?:span|div|p|b|small)\b[^>]*>/).map((e) => plain(e.html));
  assert.ok(els.includes(usd(d.cents)), `the price ${usd(d.cents)} is not an element of its own (elements: ${JSON.stringify(els)})`);
  const lineTwo = els.find((t) => t.includes(d.quantity) && t.includes(priceAge(d.seenOn).label));
  assert.ok(lineTwo && !lineTwo.includes(usd(d.cents)), 'quantity and date are not a line of their own');
  const saleRow = rows.find((r) => /sale/i.test(attr(r.open, 'class')));
  assert.ok(elementsMatching(saleRow.html, /<(?:span|b|small)\b[^>]*>/).some((e) => plain(e.html) === 'Sale'), '"Sale" is not a tag of its own on the sale row');
});

/* =============================================================== R-47 */

test('R-47 pass: the sale row is the one labelled with the word "Sale", and no other row is', () => {
  const { half } = parts(render(FX.SALE));
  const rows = elementsMatching(half, /<li class="vd-dotrow[^"]*"[^>]*>/);
  const sale = rows.filter((r) => /\bsale\b/i.test(attr(r.open, 'class')));
  assert.equal(sale.length, 1, 'one sale row');
  assert.match(plain(sale[0].html), /\bSale\b/);
  for (const r of rows.filter((x) => !sale.includes(x))) assert.doesNotMatch(plain(r.html), /\bSale\b/, 'a regular row says Sale');
});

test('R-47 pass: the caption under the list says "Sale prices are not in the estimate."', () => {
  const { half } = parts(render(FX.SALE));
  const after = plain(half.slice(half.indexOf('</ul>', half.indexOf('data-vd-dots'))));
  assert.match(after, /Sale prices are not in the estimate\./, `after the list the sheet says: ${after}`);
});

test('R-47 (keep) pass: a sale price never moves the estimate', () => {
  const without = { ...FX.SALE, dots: FX.SALE.dots.filter((d) => d.kind !== 'sale') };
  const a = render(FX.SALE);
  const b = render(without);
  assert.deepEqual(rulerLabels(a), rulerLabels(b), 'the ruler\'s labels changed when a sale price was removed');
  assert.equal(lineOf(a), lineOf(b), 'the money line changed');
  assert.equal(/<div class="ruler-scale"[^>]*>/.exec(a)[0], /<div class="ruler-scale"[^>]*>/.exec(b)[0], 'the shopper\'s mark moved');
  assert.match(plain(parts(a).half), /\bSale\b/, 'the list does not say which row is the sale');
});

/* =============================================================== R-64 */

test('R-64 (keep) pass: no axis numerals; the only dollar labels on the ruler are Low, Typical and High', () => {
  for (const [name, v] of Object.entries(FX)) {
    const html = render(v);
    const ruler = /<div class="ruler"[\s\S]*?<\/div>\s*<\/div>/.exec(html)[0];
    const labels = [...ruler.matchAll(/<b>([^<]*)<\/b>/g)].map((m) => m[1]);
    assert.equal(labels.length, 3, `${name}: ${labels.length} dollar labels, want 3`);
    for (const l of labels) assert.match(l, /^\$\d/, `${name}: a bare number "${l}" is drawn as a tick label`);
    assert.doesNotMatch(ruler.replace(/<div class="ruler-labels">[\s\S]*$/, ''), />\s*[\d.,$]+\s*</, `${name}: a number sits on the ruler's bars`);
  }
});

test('R-64 (keep) pass: the spec\'s widths, the 10th to 90th range is exp(2 x 1.2816 x spread) times', () => {
  const times = (s) => Math.exp(2 * VC.Z90 * s);
  assert.equal(times(0.15).toFixed(2), '1.47');
  assert.equal(times(0.3).toFixed(2), '2.16');
  assert.equal(times(0.5).toFixed(1), '3.6');
});

/* =============================================================== R-65 */

test('R-65 (keep) pass: the typical price is always worded as an estimate', () => {
  for (const [name, v] of Object.entries({ HIGH: FX.HIGH, LOW: FX.LOW, NO_PRICE: FX.NO_PRICE })) {
    const html = render(v);
    assert.match(smallOf(html), /Pexi.s estimate/, `${name}: the estimate label is gone`);
    const aria = attr(/<div class="ruler"[^>]*>/.exec(html)[0], 'aria-label');
    assert.match(aria, /Pexi estimates the typical price at \$[\d.,]+/, `${name}: the ruler does not word the typical price as an estimate: ${aria}`);
  }
});

test('R-65 (keep) pass: at low confidence the face is plain and the range is wide', () => {
  const low = render(FX.LOW);
  assert.doesNotMatch(low, /data-state="(?:delighted|angry)"/);
  const ratioOf = (v) => v.p90Cents / v.p10Cents;
  assert.ok(ratioOf(FX.LOW) > 1.5 * ratioOf(FX.HIGH), 'fixture: the low-confidence range is wider in dollars');
  const l = rulerLabels(low);
  assert.equal(l.Low, usd(roundEstimateCents(FX.LOW.p10Cents)));
  assert.equal(l.High, usd(roundEstimateCents(FX.LOW.p90Cents)), 'both dollar ends are written on the first position');
});

/* =============================================================== R-62 */

test('R-62 (re-aimed): the ruler stays: bars from cheap to dear, the shopper\'s mark where it falls, a slider to try a price', () => {
  const html = render(FX.HIGH);
  assert.equal(html.match(/<i data-tick="\d" data-z="\w+"><\/i>/g).length, 55, '55 bars');
  assert.match(html, /<input type="range" class="ruler-try" data-ruler /);
  const v = VC.usableVerdict(FX.HIGH);
  assert.equal(v.shopper.zone, 'good');
  assert.equal(attr(`<x${markOf(html)[1]}>`, 'data-z'), 'good');
  assert.equal(attr(/<input type="range"[^>]*>/.exec(html)[0], 'aria-valuetext'), '$4.69, Good price', 'the slider does not say the shopper\'s own price and word');
});

/* =============================================================== R-66 */

test('R-66 (keep) pass: only three fills ever reach a verdict page: certain, sure, thin, for high, medium, low', () => {
  const seen = new Map();
  // The going-rate card (no shelf price) is not a verdict and has no colour field (R-70).
  for (const [, v] of ALL.filter(([, x]) => x.shopper)) seen.set(v.confidence, new Set([...(seen.get(v.confidence) ?? []), /data-conf="(\w+)"/.exec(render(v))[1]]));
  assert.deepEqual([...seen.get('high')], ['certain']);
  assert.deepEqual([...seen.get('medium')], ['sure']);
  assert.deepEqual([...seen.get('low')], ['thin']);
});

test('R-66 (re-aimed) pass 2 px: the hollow page frames the picture with a 2 px border in the hue, and its bars are hollow', () => {
  const rules = parseRules(CSS_FILES.verdict).filter((r) => !r.media);
  const frame = rules.find((r) => r.sel === '.vpage[data-conf="thin"] .v-pic::before');
  assert.ok(frame, 'no frame rule for the hollow page');
  assert.match(decls(frame.body).border, /^2px solid var\(--tier\)$/);
  const bars = rules.find((r) => r.sel === '.vpage[data-conf="thin"] .ruler-scale i');
  assert.match(decls(bars.body).background, /transparent/, 'the hollow bars are filled');
});
