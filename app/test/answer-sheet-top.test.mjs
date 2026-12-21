/**
 * The answer page's top (comms 2026-11-14, Jamin's build-7 store walk, sections 2 and 3; rebuilt 2026-12-20 as the
 * verdict page): the verdict word on its field, the product name and the price whole on the receipt, the pack photo
 * in the picture, and one money sentence instead of the report-like captions.
 *
 * The 390 x 844 fit is checked in a browser by scripts, not here; this file pins the markup order and wording.
 *
 * DELETED WITH THE BELL: "chart labels: the size is said once", "shops that list different sizes keep the size",
 * "no lone Sale at the edge" and "range ends are not stacked under the price marker" (the dot labels and the axis
 * labels of the chart are gone; the ruler's three labels are covered below, and every price keeps its row in the
 * list, covered in verdict-chart.test.mjs); "C2: --price-fit shrinks a long price clear of the face" (the price is
 * wrapped on its own button now; its whole text is still pinned below).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { distributionSheet, cam, verdictWith, dot, plain } from './ux/ux-b6-support.mjs';

const NUTELLA = verdictWith({
  centreCents: 850,
  sigmaLog: 0.09,
  p10Cents: 795,
  p90Cents: 905,
  confidence: 'medium',
  n: 3,
  dots: [dot(795, 'Walmart', '276g'), dot(850, 'Loblaws', '276g'), dot(905, 'Save-On-Foods', '276g', '2026-11-10', 'sale')],
  shopperCents: 900,
});
const NAME = 'Nutella BISCUITS, Golden Cookies Filled with Rich Hazelnut Spread, Pack of 20 Cookies 276g';
const THUMB = 'data:image/jpeg;base64,AAAA';
const sheet = (v = NUTELLA, o = {}) => distributionSheet(v, { name: NAME, thumb: THUMB, ...o });
const peekOf = (html) => html.slice(html.indexOf('<div class="sheet-peek'), html.indexOf('<div class="sheet-half">'));
const at = (html, needle) => {
  const i = html.indexOf(needle);
  assert.ok(i >= 0, `missing ${needle}`);
  return i;
};
const labelsOf = (html) => Object.fromEntries([...html.matchAll(/<span style="left:[\d.]+%">([^<]+)<b>([^<]*)<\/b><\/span>/g)].map((m) => [m[1], m[2]]));
const lineOf = (html) => plain(html.match(/<p class="vd-line"[\s\S]*?<\/p>/)[0]);

// Amended 2026-12-20 (the receipt design): the word leads on its field, then the picture, the name and the price on
// the paper, how far from usual in money, the estimate label, the ruler, the way to the store prices.
test('the peek reads in the order the shopper needs it: word, name, price, money line, estimate, ruler, more', () => {
  const peek = peekOf(sheet());
  const order = ['data-dist-headline', 'data-dist-name', 'class="price"', 'data-dist-line', 'data-vd-estimate', 'data-dist-chart', 'data-act="dist-more"'].map((n) => at(peek, n));
  assert.deepEqual(order, [...order].sort((a, b) => a - b), `peek order: ${order.join(' < ')}`);
  // The save is the bookmark at the very top and the two buttons stay in the foot.
  assert.ok(at(peek, 'data-act="dist-save"') < at(peek, 'data-dist-headline'));
  assert.match(sheet().slice(sheet().indexOf('<div class="v-foot')), /data-act="dist-bought"[\s\S]*data-act="cancel-scan"/);
});

test('the pack photo sits in the picture beside the percent stamp, not in the price row', () => {
  const html = sheet();
  const row = html.slice(at(html, 'class="v-item"'), at(html, 'class="dashed"'));
  assert.doesNotMatch(row, /scan-thumb/, 'the photo is in the name and price row');
  const pic = html.slice(at(html, 'class="v-pic"'), at(html, 'class="v-paper'));
  assert.match(pic, /<span class="v-photo">[\s\S]*scan-thumb/, 'the photo is not in the picture');
  assert.match(pic, /data-dist-pct/, 'the percent is not stamped on the picture');
});

test('the money sentence and the ruler\'s labels say the usual range, and the report-like captions are gone', () => {
  const html = sheet();
  assert.equal(lineOf(html), 'You pay $0.50 more than usual.');
  assert.deepEqual(labelsOf(html), { Low: '$7.95', Typical: '$8.50', High: '$9.05' });
  assert.doesNotMatch(html, /<figcaption/, 'the page still carries a caption');
  assert.doesNotMatch(plain(html), /Shaded|Typical price in Canada|Usually \$/);
});

test('the range labels are in French too', () => {
  const store = globalThis.localStorage;
  store.setItem('shin.locale', 'fr');
  try {
    const html = sheet();
    assert.match(lineOf(html), /^Tu paies 0,50\s\$ de plus que d.habitude\.$/);
    assert.deepEqual(Object.values(labelsOf(html)).map((v) => v.replace(/\s/g, ' ')), ['7,95 $', '8,50 $', '9,05 $']);
  } finally {
    store.removeItem('shin.locale');
  }
});

test('the going-rate card (no price yet) keeps its range on the ruler and gets no caption either', () => {
  const html = distributionSheet(verdictWith({ centreCents: 850, sigmaLog: 0.09, p10Cents: 795, p90Cents: 905, shopper: null, n: 3 }), { name: NAME });
  assert.deepEqual(labelsOf(html), { Low: '$7.95', Typical: '$8.50', High: '$9.05' });
  assert.match(lineOf(html), /^Aim for \$[\d.]+ or less\.$/);
  assert.doesNotMatch(html, /<figcaption/);
});

test('the typical price and the range are in the ruler\'s description for a screen reader', () => {
  const alt = sheet().match(/<div class="ruler[^"]*" role="group" aria-label="([^"]*)"/)[1];
  assert.match(alt, /\$8\.50/);
  assert.match(alt, /\$7\.95 to \$9\.05/);
});

test('exports used by this file exist', () => {
  assert.equal(typeof cam.distributionSheet, 'function');
});

test('a long price is printed whole on its own button, and a long name stays whole in the markup', () => {
  const html = sheet(NUTELLA, { typedCents: 123456 });
  assert.match(html, /<span class="price">\$1,234\.56<\/span>/, 'the long price is not printed whole');
  assert.match(html, /data-act="dist-price"/, 'the price is not its own button');
  assert.ok(html.includes(NAME), 'the long name was cut in the markup');
  assert.match(sheet(NUTELLA, { typedCents: 900 }), /<span class="price">\$9\.00<\/span>/);
});
