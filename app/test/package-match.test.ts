/** The package Claude read against the listings Pexi holds prices for: same product, or nothing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packageKey, sameProduct, saysOtherVariety, searchWords, type ReadPackage } from '../src/package-match.ts';

const pack = (brand: string, name: string, size: string, lines: string[] = []): ReadPackage => ({ brand, name, size, lines });
const same = (p: ReadPackage, name: string, brand: string | null = null) => {
  const k = packageKey(p);
  return k !== null && sameProduct(k, { name, brand });
};

test('the same product, however each shop writes it', () => {
  assert.ok(same(pack('Heinz', 'Tomato Ketchup', '750 mL', ['HEINZ', 'SQUEEZE BOTTLE']), 'Heinz Tomato Ketchup, 750 mL Squeeze Bottle'));
  assert.ok(same(pack('Heinz', 'Tomato Ketchup', '1 L'), 'Heinz/ Tomato Ketchup 1l', 'Heinz'));
  assert.ok(same(pack('Doritos', 'Nacho Cheese tortilla chips', '235 g'), 'Doritos Nacho Cheese flavoured Tortilla Chips 235g'));
  assert.ok(same(pack('PC', 'Italian Sausage Pasta Sauce', '650 ml'), 'Italian Sausage Pasta Sauce 650ml', "President's Choice"));
  assert.ok(same(pack('Fairlife', 'Chocolate Protein Shake', '340 ml x 18'), 'Fairlife Chocolate Protein Shake 18 x 340 ml'));
});

test('another flavour, diet or fat is another product, both ways', () => {
  assert.ok(!same(pack('Doritos', 'Nacho Cheese tortilla chips', '235 g'), 'Doritos Cool Ranch flavoured Tortilla Chips 235g'));
  assert.ok(!same(pack('Kikkoman', 'Soy Sauce', '296 ml'), 'Kikkoman Less Sodium Soy Sauce 296 ml'));
  assert.ok(!same(pack('Kikkoman', 'Less Sodium Soy Sauce', '296 ml'), 'Kikkoman Soy Sauce 296 ml'));
  assert.ok(!same(pack('Natrel', '2% Milk', '4 L'), 'Natrel 1% Milk 4L'));
  assert.ok(!same(pack('Natrel', 'Milk', '4 L'), 'Natrel Organic Milk 4L'));
});

test('a variety printed on the package that Claude left out is still a variety', () => {
  assert.ok(same(pack('Rockstar', 'Fruit Punch energy drink', '473 mL', ['ROCKSTAR', 'FRUIT PUNCH']), 'Rockstar Fruit Punch Energy Drink 473 mL'));
  assert.ok(!same(pack('Rockstar', 'Fruit Punch energy drink', '473 mL', ['ROCKSTAR', 'ZERO', 'FRUIT PUNCH']), 'Rockstar Fruit Punch Energy Drink 473 mL'));
});

test('another size, or one against a case, is another product', () => {
  assert.ok(!same(pack('Heinz', 'Tomato Ketchup', '750 mL'), 'Heinz Tomato Ketchup 1 L'));
  assert.ok(!same(pack('Coca-Cola', 'Zero Sugar', '355 mL'), 'Coca-Cola Zero Sugar 12 x 355 ml'));
  assert.ok(!same(pack('Coca-Cola', 'Zero Sugar', '12 x 355 mL'), 'Coca-Cola Zero Sugar 355 ml'));
  assert.ok(!same(pack('Fairlife', 'Chocolate Protein Shake', '340 ml x 18'), 'Fairlife Chocolate Protein Shake 340 ml'));
  assert.ok(!same(pack('Barilla', 'Spaghetti', '1 kg'), 'Barilla Spaghetti 2 x 500 g'));
  assert.ok(!same(pack('Quaker', 'Granola Bars', '6 x 26 g'), 'Quaker Granola Bars 12 x 26 g'));
  assert.equal(packageKey(pack('Coca-Cola', 'Zero Sugar', '355 mL', ['COCA-COLA', '12 PACK'])), null);
  assert.equal(packageKey(pack('Heinz', 'Tomato Ketchup', '')), null);
});

test('another maker is another product', () => {
  assert.ok(!same(pack('Trunkleby', 'Tomato Ketchup', '750 mL'), 'Heinz Tomato Ketchup 750 mL'));
  assert.ok(!same(pack('Compliments', 'Tomato Ketchup', '750 mL'), 'Tomato Ketchup 750 mL', 'Selection'));
  assert.ok(!same(pack('Oreo', 'ice cream', '1.5 L'), 'Oreo Ice Cream 1.5 L', 'Breyers'));
  assert.ok(!same(pack('Heinz', 'Tomato Ketchup', '750 mL'), 'Tomato Ketchup 750 mL'));
});

test('a barcode another shop lists as another variety is not used', () => {
  const k = packageKey(pack('Philadelphia', 'Cream Cheese', '227 g'))!;
  const l = { name: 'Philadelphia Cream Cheese 227g', brand: null };
  assert.ok(saysOtherVariety(k, l, { name: 'Low Fat Cream Cheese, 227g', brand: 'Philadelphia' }));
  assert.ok(!saysOtherVariety(k, l, { name: 'Phila Crm Chs Brick 227g', brand: 'Philadelphia' }));
});

test('listings are searched for by one word of the brand and one of the name', () => {
  assert.deepEqual(searchWords(packageKey(pack("Hellmann's", 'Real Mayonnaise', '890 ml'))!), ['hellmann', 'mayonnaise']);
  assert.deepEqual(searchWords(packageKey(pack('PC', 'mixed berries', '600 g'))!), ['mixed']);
});
