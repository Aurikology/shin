/**
 * The price ruler (lib/price-ruler.js): the bar under the marker always has the colour of the word, every word has
 * bars of its own, and a price being tried moves the marker and never the bars.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { BARS, STEPS, rulerGeometry, placeOn, priceAtStep, spreadPercents, rulerHtml } from '../public/js/lib/price-ruler.js';
import { asShown, usableVerdict, zoneFor } from '../public/js/lib/verdict-chart.js';
import { verdictWith } from './ux/ux-b6-support.mjs';

const CASES = [
  ['a narrow spread', { sigmaLog: 0.05 }],
  ['the usual spread', { sigmaLog: 0.18 }],
  ['a wide spread', { sigmaLog: 0.6, confidence: 'low' }],
  ['strict thresholds', { thresholds: { greatPct: 8, goodPct: 4, badPct: 5 } }],
  ['loose thresholds', { thresholds: { greatPct: 60, goodPct: 35, badPct: 70 } }],
  ['a cheap item', { centreCents: 45 }],
  ['a dear item', { centreCents: 23999 }],
].map(([name, over]) => [name, asShown(usableVerdict(verdictWith({ shopper: null, ...over })))]);

for (const [name, v] of CASES) {
  test(`D12: at every price the bar under the marker has the colour of the word (${name})`, () => {
    for (let k = 0.1; k < 6; k *= 1.01) {
      const cents = Math.max(1, Math.round(v.centreCents * k));
      const g = rulerGeometry(v, cents);
      const word = zoneFor(cents, v.centreCents, v.thresholds);
      assert.equal(g.bars[g.mark.bar].zone, word, `${cents} against ${v.centreCents} is ${word}`);
      const where = Math.min(1, Math.max(0, g.at(cents))) * (BARS - 1);
      assert.ok(Math.abs(g.mark.bar - where) <= 1, `${cents}: the marker is ${Math.abs(g.mark.bar - where)} bars from the price`);
    }
  });

  test(`every word has bars, cheap to dear, with the typical price in the middle (${name})`, () => {
    const { bars } = rulerGeometry(v);
    assert.equal(bars.length, BARS);
    for (const zone of ['great', 'good', 'reasonable', 'bad']) assert.ok(bars.some((b) => b.zone === zone), `no bar for ${zone}`);
    for (let i = 1; i < BARS; i += 1) assert.ok(bars[i].tick >= bars[i - 1].tick, `bar ${i} steps back`);
    assert.equal(bars[(BARS - 1) / 2].zone, 'reasonable');
  });
}

test('a price far off the axis is held at the edge, on the colour of its own word', () => {
  const v = CASES[1][1];
  const high = rulerGeometry(v, v.centreCents * 20).mark;
  assert.deepEqual(high, { bar: BARS - 1, zone: 'bad', pinned: 'high' });
  const low = rulerGeometry(v, 1).mark;
  assert.deepEqual(low, { bar: 0, zone: 'great', pinned: 'low' });
});

test('trying a price: the bars stay, the marker moves, and both ends of the slider are reachable words', () => {
  const v = CASES[1][1];
  const g = rulerGeometry(v, 499);
  const lo = priceAtStep(v, 0, 499);
  const hi = priceAtStep(v, STEPS, 499);
  assert.equal(zoneFor(lo, v.centreCents, v.thresholds), 'great');
  assert.equal(zoneFor(hi, v.centreCents, v.thresholds), 'bad');
  const bars = (html) => html.match(/data-tick="\d"/g).join();
  assert.equal(bars(rulerHtml(v, { cents: hi, anchorCents: 499 })), bars(rulerHtml(v, { cents: 499 })));
  assert.ok(placeOn(g, v, hi).bar > placeOn(g, v, 499).bar);
  let last = 0;
  for (let s = 0; s <= STEPS; s += 1) {
    const c = priceAtStep(v, s, 499);
    assert.ok(c >= last, 'a step to the right is never cheaper');
    last = c;
  }
});

test('the three labels never touch and never leave the ruler', () => {
  for (const xs of [[0.5, 0.5, 0.5], [0, 0.5, 1], [0.45, 0.5, 0.95], [0.02, 0.5, 0.55]]) {
    const [a, b, c] = spreadPercents(xs);
    assert.ok(b - a >= 31 && c - b >= 31 && a >= 13 && c <= 87, JSON.stringify([a, b, c]));
  }
});

test('the slider is a real, named control that says the price it stands on', () => {
  const html = rulerHtml(CASES[1][1], { cents: 499, tryLabel: 'Try another price', value: '$4.99, Fair price', alt: 'A "quoted" <alt>' });
  assert.match(html, /<input type="range"[^>]*aria-label="Try another price" aria-valuetext="\$4\.99, Fair price"/);
  assert.match(html, /aria-label="A &quot;quoted&quot; &lt;alt&gt;"/);
});
