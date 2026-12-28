/** The price a phone reads off a shelf tag, and the watch that offers it (docs/decisions.md, "The thing says what it is, the tag says what it costs"). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sizedLines, tagPrice, watchTag } from '../public/js/tag-price.js';

/** One line of a tag: its words, how tall, how far down and how far in. */
const L = (text, h, y, x = 0) => ({ text, h, y, x, r: x + text.length * h * 0.5 });

test('the biggest price on a tag is the price', () => {
  for (const [lines, want, what] of [
    [[L('Sunkist Navel Orange', 20, 10), L('$2.59', 60, 60), L('($5.71 Kg)', 20, 110)], 259, 'the orange tag of 2026-12-27'],
    [[L('RITZ CRACKERS', 20, 10), L('4', 90, 80), L('99', 45, 65, 50), L('$1.25 / 100g', 14, 140)], 499, 'small raised cents'],
    [[L('PORK CUTLETS', 20, 10), L('$3.97', 80, 80), L('WAS $5.49', 25, 140)], 397, 'on sale'],
    [[L('Dollar shop', 20, 10), L('99¢', 70, 80)], 99, 'cents only'],
    [[L('Yogurt', 20, 10), L('3/5.00', 70, 80), L('31.45', 22, 140), L('PER OZ', 14, 141, 70)], 167, 'three for five dollars'],
    [[L('TIDE', 20, 10), L('$1299', 70, 80)], 1299, 'the point was not read'],
    [[L('Lait 2 L', 20, 10), L('6,49 $', 70, 80)], 649, 'French'],
    [[L('2 FOR', 40, 10), L('$5.00', 80, 80), L('$2.99 EA', 25, 150)], 250, 'two for five, on two lines'],
    [[L('2 POUR', 40, 80), L('5,00 $', 80, 80, 130)], 250, 'the same side by side'],
    [[L('3/$5', 80, 60)], 167, 'a slash and a dollar sign'], [[L('2 for 5', 80, 60)], 250, 'no dollar sign'],
  ]) assert.equal(tagPrice(lines), want, what);
});

test('no price is offered when the tag does not make one clear', () => {
  for (const [lines, what] of [
    [[L('Ataulfo Mango', 20, 10), L('$5.9', 60, 60), L('[$1', 20, 110)], 'the mango tag of 2026-12-27, cut off'],
    [[L('$3.49', 60, 60), L('$4.29', 58, 200)], 'two tags in view'],
    [[L('SAVE $2.00', 80, 60), L('$7.99', 40, 140)], 'the saving is the biggest'],
    [[L('$1.43', 46, 60), L('PerOUNCE', 31, 61, 130)], 'only a price by weight was read'],
    [[L('NET WT', 40, 10), L('450', 38, 60)], 'a weight is not a price'],
    [[1.99, 2.49, 3.29, 4.99, 5.49, 6.79, 8.88].map((p, i) => L(String(p), 20 + i * 8, i * 60)), 'a receipt'],
    [[L('SAVE', 40, 10), L('$2.00', 80, 80), L('$7.99', 40, 160)], 'the saving, its word above it'],
    [[L('ÉCONOMISEZ', 30, 10), L('2,00 $', 80, 80)], 'the same in French'],
    [[L('$0.69', 80, 60), L('lb', 25, 115), L('$1.52/kg', 20, 150)], 'by the pound, said under it'],
    [[L('$1.99', 80, 60), L('per 100 g', 25, 115)], 'by 100 g, said under it'], [[L('8,80 $', 80, 60), L('le kg', 25, 115)], 'by the kilo in French'],
    [[L('1 299,99 $', 80, 60)], 'over a thousand'], [[L('3,25 %', 80, 60)], 'fat in milk'], [[L('6/33 cL', 80, 60)], 'a pack of six'],
    [[L('12/27/26', 80, 60)], 'a date'], [[L('10/25', 80, 60)], 'a short date'], [[L('5/8"', 80, 60)], 'a size in inches'], [[L('Calories', 40, 10), L('200', 80, 80)], 'calories'],
    [[], 'nothing'],
  ]) assert.equal(tagPrice(lines), null, what);
});

test('a price that asks for more than the thing itself is not offered (D-404)', () => {
  for (const words of ['MUST BUY 3', 'WHEN YOU BUY 2', 'BUY 1 GET 1', "À L'ACHAT DE 2", 'ACHETEZ 2', 'COUPON', 'AFTER REBATE', 'STARTING AT', 'À partir de', 'from $9.99', 'dès 9,99 $', '/month', 'par mois', '/mo.']) {
    assert.equal(tagPrice([L(words, 24, 10), L('$4.99', 80, 80)]), null, `${words} above it`);
    assert.equal(tagPrice([L('$4.99', 80, 60), L(words, 24, 115)]), null, `${words} under it`);
  }
  assert.equal(tagPrice([L('BEST BEFORE', 20, 10), L('12.27', 60, 60)]), null, 'a best-before date');
  assert.equal(tagPrice([L('MEILLEUR AVANT', 20, 10), L('12.27', 60, 60)]), null, 'the same in French');
});

test('a tag with a member price is left to the shopper, whichever price is bigger (D-410)', () => {
  for (const words of ['MEMBER PRICE', 'Members only', 'PRIX MEMBRE', 'NON-MEMBER $6.99', 'Prix des membres', 'WITH CARD', 'with your card', 'AVEC LA CARTE', 'avec votre carte', 'CLUB PRICE', 'Price valid withMVP Card']) {
    assert.equal(tagPrice([L(words, 24, 10), L('$4.99', 80, 80), L('$6.99', 40, 150)]), null, `${words} above it`);
    assert.equal(tagPrice([L('$4.99', 80, 60), L(words, 24, 115)]), null, `${words} under it`);
  }
  for (const words of ["MEMBER'S MARK", "Member'sMark", 'LIMIT5PERMEMBERSHIP', 'Birthday card', 'Remember me', 'CLUB SANDWICH', 'Club soda']) {
    assert.equal(tagPrice([L(words, 24, 10), L('$4.99', 80, 80)]), 499, `${words} is not a member price`);
  }
});

test('ordinary words near a price do not silence it', () => {
  for (const words of ['LIMIT 2', 'CLEARANCE', 'JUICE FROM CONCENTRATE', 'BEST BUY', 'Monterey Jack', 'Moisturizer', 'Desserts', 'Mott\'s 6 pack']) {
    assert.equal(tagPrice([L(words, 24, 10), L('$4.99', 80, 80)]), 499, words);
  }
});

test('the lines keep their size from the phone, and one with no box is left out', () => {
  assert.deepEqual(sizedLines({ blocks: [{ lines: [{ text: ' $3.99 ', boundingBox: { left: 5, right: 65, top: 10, bottom: 40 } }, { text: 'x' }] }] }), [{ text: '$3.99', h: 30, y: 25, x: 5, r: 65 }]);
  assert.deepEqual(sizedLines(null), []);
});

const seen = (text) => ({ blocks: [{ lines: [{ text, boundingBox: { left: 0, right: 100, top: 0, bottom: 40 } }] }] });
function watching(looks) {
  const log = [];
  let give;
  const reader = { start: (f) => { give = f; }, stop: () => log.push('stop') };
  const stop = watchTag({ reader, onPrice: (c) => log.push(c), setTimer: () => 1, clearTimer: () => {} });
  for (const l of looks) give([l], seen(l));
  return { log, stop };
}

test('two looks in a row have to agree, and it is said once', () => {
  assert.deepEqual(watching(['$3.99']).log, []);
  assert.deepEqual(watching(['$3.99', '$8.99', '$3.99']).log, []);
  assert.deepEqual(watching(['$8.99', '$3.99', '$3.99', '$3.99']).log, ['stop', 399]);
});

test('a stopped watch stays quiet, and a browser has nothing to look with', () => {
  const { log, stop } = watching(['$3.99']);
  stop(); stop();
  assert.deepEqual(log, ['stop']);
  assert.equal(watchTag({ reader: null, onPrice: () => {} }), null);
});

/** The Btrust tags of 2026-12-27, sized as they were read off the photos. */
const KUMQUAT = [L('Kumquat', 66, 10), L('Save $1.01/lb', 37, 260, 900), L('$3.98', 211, 400, 300), L('/1b', 52, 440, 850), L('Weekly:$8.77/kg', 26, 560, 900), L('Reg:$4.99/lb $11.0/kg', 26, 620, 900)];
const ORANGE = [L('BlueJay Sweet Orange', 70, 10), L('$2.59', 105, 300, 400), L('/Lb', 43, 310, 670), L('[$5.71/Kg]', 31, 380, 500)];
const OXTAIL = [L('Fresh Beef OX Tail', 89, 10), L('$13.99', 99, 300, 400), L('[$30.84/Kg]', 32, 380, 500)];

test('a price per pound is offered for a thing sold by the pound, and never as the price of a pack', () => {
  for (const [lines, want, what] of [[KUMQUAT, 398, 'the l read as a 1'], [ORANGE, 259, 'beside'], [OXTAIL, 1399, 'no "/lb" read: the price per kilo gives it away']]) {
    assert.equal(tagPrice(lines, { perLb: true }), want, what);
    assert.equal(tagPrice(lines), null, `${what}, for a pack`);
  }
});

test('for a thing sold by the pound, any other price stays quiet', () => {
  for (const [lines, what] of [
    [[L('SweeTango', 80, 10), L('$4.99', 194, 300), L('/Ea', 45, 330, 500), L('2lb', 31, 120)], 'a bag'],
    [[L('NET WEIGHT', 42, 10), L('$5.99/lb', 43, 60), L('1.940 lb', 39, 120), L('11.62', 68, 300)], 'a pack label: the total is the biggest'],
    [[L('$2.59', 105, 300, 0), L('/Lb', 43, 310, 270), L('$2.99', 100, 300, 900), L('/Lb', 43, 310, 1170)], 'two tags'],
    [[L('$8.77/kg', 100, 60)], 'only the kilo price'],
  ]) assert.equal(tagPrice(lines, { perLb: true }), null, what);
});

test('small tags far behind do not hide the tag in front', () => {
  const behind = ['$7.99', '$10.99', '$12.99', '$9.99', '$6.99', '$4.99', '$2.98'].map((p, i) => L(p, 22, 20, i * 150));
  assert.equal(tagPrice([...behind, L('Apples', 60, 200), L('$5.49', 90, 400)]), 549);
  assert.equal(tagPrice([...behind, ...ORANGE], { perLb: true }), 259);
});
