/**
 * WORDS TO A PRICE (src/words-ask.ts). A fake Claude behind the provider seam, a temp store, no network. What
 * these prove: which words are sent, and that a size or a tag price Claude did not read off them is never kept.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { askWords, cleanLines, looksLikeReceipt, packCount, priceWasRead, readWordsAnswer, sizeWasRead, weightOf, withoutKiloTwin } from '../src/words-ask.ts';
import { monthlyRangeCalls } from '../src/range-ask-store.ts';
import type { Provider } from '../src/provider.ts';

const CARTON = {
  what: 'product', name: '2% milk', brand: 'Natrel', grocery: true, size: '1 L', tag_price_cents: null, tag_was_cents: null, tag_unit: null,
  low_cents: 299, high_cents: 449, unit: '1 L carton', confidence: 'high',
};
const store = () => join(mkdtempSync(join(tmpdir(), 'shin-words-')), 'range-ask.json');
function fake(value: unknown) {
  const sent: { user: string; images: unknown[]; system: string }[] = [];
  const provider = {
    name: 'fake',
    async send(req: { user: string; images: unknown[]; system: string }) {
      sent.push(req);
      if (value instanceof Error) throw value;
      return { value, usage: { inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheCreationTokens: null }, provider: 'anthropic', model: 'claude-test' };
    },
  };
  return { provider: provider as unknown as Provider, sent };
}

test('a read package comes back named and priced, in the market asked for', async () => {
  const { provider, sent } = fake(CARTON);
  const got = await askWords(['NATREL', '2%', '1 L'], 'CA', { provider, storePath: store() });
  assert.ok(got.ok);
  assert.equal(got.reading.name, '2% milk');
  assert.equal(got.reading.size, '1 L');
  assert.deepEqual([got.reading.range?.lowCents, got.reading.range?.highCents, got.reading.range?.currency], [299, 449, 'CAD']);
  assert.deepEqual(sent[0].images, [], 'a picture is never sent');
  assert.match(sent[0].user, /Country: Canada/);
  const us = fake(CARTON);
  const there = await askWords(['NATREL'], 'US', { provider: us.provider, storePath: store() });
  assert.ok(there.ok);
  assert.equal(there.reading.range?.currency, 'USD');
  assert.match(us.sent[0].user, /United States/);
});

test('the same words are paid for once', async () => {
  const { provider, sent } = fake(CARTON);
  const storePath = store();
  const now = () => Date.parse('2026-12-26T12:00:00Z');
  await askWords(['NATREL', '1 L'], 'CA', { provider, storePath, now });
  const again = await askWords(['Natrel', '1 l'], 'CA', { provider, storePath, now });
  assert.ok(again.ok && again.cached);
  assert.equal(sent.length, 1);
  assert.equal(monthlyRangeCalls(storePath, now()).calls, 1);
});

test('a thing named with its price left out is asked once more, and a blank is never kept', async () => {
  // "LEGO, STAR WARS, 75375, 921 pcs", live 2026-12-26: named, "high", both prices null, and kept that way for every later press.
  const blank = { ...CARTON, low_cents: null, high_cents: null };
  const inTurn = (...values: unknown[]) => {
    const f = fake(CARTON);
    const send = f.provider.send.bind(f.provider);
    f.provider.send = (async (req: never) => ({ ...(await send(req)), value: await Promise.resolve(values[Math.min(f.sent.length, values.length) - 1]).then((v) => { if (v instanceof Error) throw v; return v; }) })) as never;
    return f;
  };
  const ask = (f: ReturnType<typeof fake>, storePath: string, more: object = {}) => askWords(['NATREL', '1 L'], 'CA', { provider: f.provider, storePath, ...more });

  const mended = inTurn(blank, CARTON);
  const kept = store();
  const got = await ask(mended, kept);
  assert.ok(got.ok);
  assert.deepEqual([got.reading.range?.lowCents, mended.sent.length, monthlyRangeCalls(kept, Date.now()).calls], [299, 2, 2], 'both asks are counted');
  assert.ok((await ask(mended, kept)).ok);
  assert.equal(mended.sent.length, 2, 'the priced answer is kept');

  const never = inTurn(blank);
  const empty = store();
  const none = await ask(never, empty);
  assert.ok(none.ok);
  assert.deepEqual([none.reading.name, none.reading.range, none.reading.why, never.sent.length], ['2% milk', null, 'unknown', 2], 'twice at most, and the name is still given');
  await ask(never, empty);
  assert.equal(never.sent.length, 4, 'the next press asks again');

  const broke = await ask(inTurn(blank, new Error('socket')), store());
  assert.ok(broke.ok, 'a second ask that fails leaves the first answer');
  assert.equal(broke.reading.name, '2% milk');

  let at = Date.parse('2026-12-26T12:00:00Z');
  const slow = inTurn(blank, CARTON);
  await ask(slow, store(), { now: () => (at += 6_000) });
  assert.equal(slow.sent.length, 1, 'no second ask when the first used up the time');

  const sign = inTurn({ ...blank, what: 'unclear', why_unclear: 'not_for_sale', name: null });
  const signs = store();
  await ask(sign, signs);
  await ask(sign, signs);
  assert.equal(sign.sent.length, 1, 'a sign is an answer, and is kept');
});

test('no words, no market and a used-up month never call Claude', async () => {
  const { provider, sent } = fake(CARTON);
  assert.deepEqual(await askWords(['12345', '--'], 'CA', { provider, storePath: store() }), { ok: false, reason: 'no_name' });
  assert.equal((await askWords(['milk'], 'FR', { provider, storePath: store() })).ok, false);
  const capped = await askWords(['milk'], 'CA', { provider, storePath: store(), monthlyCap: 0 });
  assert.deepEqual(capped, { ok: false, reason: 'monthly_cap_reached' });
  assert.equal(sent.length, 0);
});

test('Claude down or answering nonsense is a reason, never a throw', async () => {
  const down = await askWords(['milk'], 'CA', { provider: fake(new Error('socket')).provider, storePath: store() });
  assert.equal(down.ok, false);
  const odd = await askWords(['milk'], 'CA', { provider: fake({ what: 'poem' }).provider, storePath: store() });
  assert.deepEqual(odd, { ok: false, reason: 'invalid_json' });
});

test('a size Claude did not read is dropped, one it read is kept', () => {
  assert.equal(readWordsAnswer({ ...CARTON, size: '2 L' }, ['NATREL', '1 L'], 'CAD', 1e6)?.size, null);
  assert.equal(readWordsAnswer(CARTON, ['NATREL 1L'], 'CAD', 1e6)?.size, '1 L');
  assert.equal(sizeWasRead('1.89 L', ['1,89 L']), true);
  assert.equal(sizeWasRead('99 g', ['990 g']), false);
  assert.equal(sizeWasRead('large', ['large']), false);
});

test('a tag price has to be in the words, in any way a tag prints it', () => {
  assert.equal(priceWasRead(158, ['Cara Cara Orange $1.58 LB', 'Reg $2.99']), true);
  assert.equal(priceWasRead(499, ['4', '99']), true);
  assert.equal(priceWasRead(499, ['499']), true);
  assert.equal(priceWasRead(250, ['2 FOR $5']), true);
  assert.equal(priceWasRead(167, ['3/$5.00']), true);
  assert.equal(priceWasRead(500, ['$5']), true);
  assert.equal(priceWasRead(99, ['99¢']), true);
  assert.equal(priceWasRead(499, ['1499']), false);
  assert.equal(priceWasRead(349, ['NATREL 1 L']), false);
  const made = readWordsAnswer({ ...CARTON, tag_price_cents: 349, tag_unit: 'each' }, ['NATREL', '1 L'], 'CAD', 1e6);
  assert.equal(made?.tag, null);
});

test('a price per pound is only ever beside a range per pound', () => {
  const orange = { ...CARTON, name: 'cara cara oranges', brand: null, size: null, tag_price_cents: 158, tag_was_cents: 299, tag_unit: 'lb', low_cents: 249, high_cents: 399, unit: 'per lb' };
  const words = ['Cara Cara Orange', '$1.58 LB', 'Reg $2.99'];
  const lb = readWordsAnswer(orange, words, 'CAD', 1e6);
  assert.deepEqual(lb?.tag, { cents: 158, wasCents: 299, unit: 'lb' });
  assert.equal(lb?.range?.per, 'lb');
  assert.equal(readWordsAnswer({ ...orange, unit: '3 lb bag' }, words, 'CAD', 1e6)?.tag, null);
  assert.equal(readWordsAnswer({ ...orange, tag_unit: 'each' }, words, 'CAD', 1e6)?.tag, null);
  assert.deepEqual(['per lb', '/kg', 'one pound', 'per 100 g', '3 lb bag', '100 g bar', 'one pair'].map(weightOf), ['lb', 'kg', 'lb', '100g', null, null, null]);
});

test('unclear keeps the brand and nothing else, so a keyboard has no price', () => {
  const got = readWordsAnswer({ ...CARTON, what: 'unclear', tag_price_cents: 999, tag_unit: 'each' }, ['9 99', 'YAMAHA'], 'CAD', 1e6);
  assert.deepEqual([got?.what, got?.brand, got?.tag, got?.range, got?.name], ['unclear', 'Natrel', null, null, null]);
});

test('a range upside down, free or absurd is no range', () => {
  for (const bad of [{ low_cents: 500, high_cents: 400 }, { low_cents: 0 }, { high_cents: 1e9 }, { low_cents: 2.5 }]) {
    assert.equal(readWordsAnswer({ ...CARTON, ...bad }, ['1 L'], 'CAD', 1e6)?.range, null, JSON.stringify(bad));
  }
});

test('card numbers, phone numbers and emails never leave', () => {
  assert.deepEqual(cleanLines(['4500 1234 5678 9010', 'call 604-555-0199 now', 'me@example.com', 'MILK', 'MILK', 7]), ['call now', 'MILK']);
  assert.deepEqual(cleanLines(['0 55773 00079 5', '750 ml']), ['750 ml']);
  assert.ok(cleanLines(Array.from({ length: 90 }, (_, i) => `line number ${i} of a long label`)).join('').length <= 700);
});

test('a phone number in brackets or dots, a card printed over two lines and a prescription line never leave', () => {
  assert.deepEqual(cleanLines(['(416) 555-1234', '416.555.1234', '+1 (800) 555 0199', 'Tel 555-0199', 'MILK']), ['Tel', 'MILK']);
  assert.deepEqual(cleanLines(['4500 1234', '5678 9010', 'VISA']), ['VISA']);
  assert.deepEqual(cleanLines(['Rx 7654321 JANE DOE', 'Rx only', 'ADVIL']), ['Rx only', 'ADVIL']);
  // Prices, model numbers and short digit lines stay.
  assert.deepEqual(cleanLines(['$1.99 $2.49 $3.99', '75192', '1 58', 'DCD771', '1,299.99']), ['$1.99 $2.49 $3.99', '75192', '1 58', 'DCD771', '1,299.99']);
});

test('dollars over a thousand and French whole dollars are prices; a weight or a percentage is not', () => {
  assert.equal(priceWasRead(129999, ['SONY TV', '$1,299.99']), true);
  assert.equal(priceWasRead(129999, ['1 299,99 $']), true);
  assert.equal(priceWasRead(500, ['5 $']), true);
  assert.equal(priceWasRead(500, ['$5.']), true);
  assert.equal(priceWasRead(549, ['5,49 $ / kg']), true);
  assert.equal(priceWasRead(158, ['DCD771', '1 58']), true);
  assert.equal(priceWasRead(250, ['250 g']), false);
  assert.equal(priceWasRead(99, ['99 % natural']), false);
  assert.equal(priceWasRead(99, ['99 ct']), false);
  assert.equal(priceWasRead(29900, ['$1,299.00']), false);
  assert.equal(priceWasRead(500, ['$5.49']), false);
});

test('a weight is a weight in French too', () => {
  assert.deepEqual(['la livre', 'par livre', 'une livre', 'le kg', 'le kilo', 'au kg', 'les 100 g', 'sac de 3 lb'].map(weightOf), ['lb', 'lb', 'lb', 'kg', 'kg', 'kg', '100g', null]);
});

test('a tag that prints one price by the pound and by the kilogram is sent as one price', () => {
  assert.deepEqual(withoutKiloTwin(['Lean Ground Beef', '15.41/kg', '6.99/lb']), ['Lean Ground Beef', '6.99/lb']);
  assert.deepEqual(withoutKiloTwin(['Pommes Gala', '2,49 $ / lb', '5,49 $ / kg']), ['Pommes Gala', '2,49 $ / lb']);
  assert.deepEqual(withoutKiloTwin(['BOEUF', '6,99', 'lb', '15,41', 'kg']), ['BOEUF', '6,99', 'lb']);
  assert.deepEqual(withoutKiloTwin(['Gala $2.49 lb $5.49 kg']), ['Gala $2.49 lb']);
  // Two prices that are not the same price, and a bag's weight, are left as they were read.
  assert.deepEqual(withoutKiloTwin(['Beef 6.99/lb', 'Pork 9.99/kg']), ['Beef 6.99/lb', 'Pork 9.99/kg']);
  assert.deepEqual(withoutKiloTwin(['Rice', '8 kg', '12.99']), ['Rice', '8 kg', '12.99']);
});

test('what the range is for is what Claude says it is, brought to the unit on the tag', () => {
  const apple = { ...CARTON, what: 'kind', name: 'Pommes Gala', brand: null, size: null, tag_price_cents: 249, tag_unit: 'lb', low_cents: 249, high_cents: 349 };
  const words = ['Pommes Gala', '2,49 $ / lb'];
  const lb = readWordsAnswer({ ...apple, range_for: 'lb', unit: '1 lb (454 g) de pommes Gala' }, words, 'CAD', 1e6);
  assert.deepEqual([lb?.range?.per, lb?.range?.lowCents, lb?.tag?.cents], ['lb', 249, 249]);
  const kg = readWordsAnswer({ ...apple, range_for: 'kg', low_cents: 1100, high_cents: 1700, unit: '1 lb' }, words, 'CAD', 1e6);
  assert.deepEqual([kg?.range?.per, kg?.range?.lowCents, kg?.range?.highCents, kg?.range?.unit, kg?.tag?.unit], ['lb', 499, 771, '1 lb', 'lb']);
  // A pound of butter is a pack at its own price; a two pound bag is never set beside the price of one pound.
  const pack = { ...CARTON, name: 'butter', tag_price_cents: 599, tag_unit: 'each', range_for: 'lb', unit: '1 lb' };
  const butter = readWordsAnswer({ ...pack, size: '1 lb' }, ['Butter', '1 lb', '5.99'], 'CAD', 1e6);
  assert.deepEqual([butter?.range?.per, butter?.tag?.cents], [null, 599]);
  const bag = readWordsAnswer({ ...pack, size: '2 lb' }, ['Carrots', '2 lb', '5.99'], 'CAD', 1e6);
  assert.deepEqual([bag?.range?.per, bag?.tag], ['lb', null]);
});

test('a case is priced as a case: the printed count goes to Claude as a fact of its own', async () => {
  // Jamin's box at Costco, 2026-12-26: "12 CANS CANETTES" was among the words, and one can was priced.
  assert.equal(packCount(['WHITE PEACH', '12 CANS CANETTES', '330 mL']), 12);
  for (const [line, n] of [['24 x 330 mL', 24], ['6-pack', 6], ['Paquet de 8', 8], ['30 ct', 30], ['12 rouleaux', 12]] as const) assert.equal(packCount([line]), n, line);
  for (const line of ['330 mL', '$12 cans', '1 bottle', 'ITM. / ART. 2127666', '2% milk', '2.12 Bars', 'Vitamin C 500 mg']) assert.equal(packCount([line]), null, line);
  const { provider, sent } = fake(CARTON);
  await askWords(['CHI FOREST', '12 CANS CANETTES', '330 mL'], 'CA', { provider, storePath: store() });
  assert.match(sent[0].user, /12 in the pack\. Price all 12 together/);
  assert.match(sent[0].system, /range is for the whole pack/);
  const single = fake(CARTON);
  await askWords(['NATREL', '1 L'], 'CA', { provider: single.provider, storePath: store() });
  assert.doesNotMatch(single.sent[0].user, /in the pack/);
});

test('a size nobody read is said to be the usual one', () => {
  const water = { ...CARTON, size: null, unit: 'one 500 mL bottle' };
  assert.equal(readWordsAnswer(water, ['CHI FOREST', 'ZERO'], 'CAD', 1e6)?.range?.unit, 'one 500 mL bottle, the usual size');
  assert.equal(readWordsAnswer(water, ['CHI FOREST', 'ZERO'], 'CAD', 1e6, true)?.range?.unit, 'one 500 mL bottle, le format habituel');
  assert.equal(readWordsAnswer(water, ['CHI FOREST', '500 mL'], 'CAD', 1e6)?.range?.unit, 'one 500 mL bottle');
  assert.equal(readWordsAnswer({ ...water, unit: 'one pair' }, ['SHOES'], 'CAD', 1e6)?.range?.unit, 'one pair');
});

test('nothing priced always says why, and never invents a reason', async () => {
  const none = { ...CARTON, what: 'unclear', name: null, brand: null, low_cents: null, high_cents: null };
  for (const why of ['not_for_sale', 'several', 'unreadable', 'unknown']) {
    assert.equal(readWordsAnswer({ ...none, why_unclear: why }, ['EXIT'], 'CAD', 1e6)?.why, why);
  }
  for (const odd of ['none', 'because', undefined, 7]) assert.equal(readWordsAnswer({ ...none, why_unclear: odd }, ['EXIT'], 'CAD', 1e6)?.why, 'unknown', String(odd));
  const named = readWordsAnswer({ ...CARTON, low_cents: null, high_cents: null }, ['NATREL'], 'CAD', 1e6);
  assert.deepEqual([named?.name, named?.why], ['2% milk', 'unknown'], 'named, but nobody can say its price');
  assert.equal(readWordsAnswer({ ...CARTON, why_unclear: 'not_for_sale' }, ['NATREL'], 'CAD', 1e6)?.why, null, 'a priced thing has no reason');
  const { provider, sent } = fake({ ...none, why_unclear: 'not_for_sale' });
  const got = await askWords(['EXIT', 'SORTIE'], 'CA', { provider, storePath: store() });
  assert.ok(got.ok && got.reading.why === 'not_for_sale');
  assert.match(sent[0].system, /why_unclear says why/);
});

test('a brand Claude has never heard of is said, only when a brand was read', () => {
  assert.equal(readWordsAnswer({ ...CARTON, brand: 'Zorvella', brand_unknown: true }, ['ZORVELLA'], 'CAD', 1e6)?.brandUnknown, true);
  assert.equal(readWordsAnswer({ ...CARTON, brand: null, brand_unknown: true }, ['lip oil'], 'CAD', 1e6)?.brandUnknown, false);
  assert.equal(readWordsAnswer(CARTON, ['NATREL'], 'CAD', 1e6)?.brandUnknown, false);
});

test('a brand is one that was read, never a famous one Claude thought of', () => {
  const brand = (over: object, lines: string[]) => readWordsAnswer({ ...CARTON, ...over }, lines, 'CAD', 1e6)?.brand;
  const box = ['MOOBLINS', 'BLIND BOX'];
  assert.equal(brand({ brand: 'Pop Mart', brand_as_read: 'MOOBLINS', brand_unknown: true }, box), 'Mooblins');
  assert.equal(brand({ brand: 'Pop Mart', brand_as_read: 'MOOBLINS', brand_unknown: false }, box), 'Mooblins', 'also when Claude says it knows the brand');
  assert.equal(brand({ brand: null, brand_as_read: 'MOOBLINS', brand_unknown: true }, box), 'Mooblins');
  assert.equal(brand({ brand: "TRUNKLEBY'S", brand_as_read: "TRUNKLEBY'S", brand_unknown: true }, ["TRUNKLEBY'S", 'HOT SAUCE']), "Trunkleby's");
  assert.equal(brand({ brand: 'Heinz', brand_as_read: 'HE1NZ', brand_unknown: false }, ['HE1NZ', 'KETCHUP']), 'Heinz', 'a misread letter is still corrected');
  assert.equal(brand({ brand: 'Coca-Cola', brand_as_read: 'COKE', brand_unknown: false }, ['COKE', '2 L']), 'Coca-Cola');
  assert.equal(brand({ brand: 'LG', brand_as_read: 'LG', brand_unknown: false }, ['LG', 'TV']), 'LG', 'a brand it knows keeps its own spelling');
  assert.equal(brand({ brand: 'DEWALT', brand_as_read: 'DEWALT', brand_unknown: false }, ['DEWALT']), 'DEWALT');
  assert.equal(brand({ brand: 'Sony', brand_as_read: null, brand_unknown: false }, ['WH-1000XM5']), 'Sony', 'a brand told from a model number stays');
  assert.equal(brand({ brand: 'Zorvella', brand_as_read: 'NOT THERE', brand_unknown: true }, ['LIP OIL']), null, 'a brand said to be read that was not');
});

test('the answers that called an unheard-of brand Pop Mart, as Claude gave them live', () => {
  const called = (over: object, lines: string[]) => {
    const got = readWordsAnswer({ ...CARTON, size: null, unit: 'one', brand_unknown: false, ...over }, lines, 'CAD', 1e6);
    return [got?.brand, got?.name, got?.brandUnknown];
  };
  const box = ['MOOBLINS', 'BLIND BOX', 'SERIES 3'];
  assert.deepEqual(called({ brand: 'Pop Mart', brand_unknown: true, brand_as_read: 'MOOBLINS', name: 'Moobin Series 3 blind box' }, box), ['Mooblins', 'Series 3 blind box', true]);
  assert.deepEqual(called({ brand: 'Pop Mart', brand_unknown: true, brand_as_read: 'MOOBLINS', name: 'Blind Box figure' }, box), ['Mooblins', 'Blind Box figure', true]);
  assert.deepEqual(called({ brand: 'Pop Mart', brand_unknown: true, brand_as_read: 'MOOBLINS', name: 'Labubu Monsters blind box' }, box), ['Mooblins', 'blind box', true]);
  assert.deepEqual(called({ brand: 'Pop Mart', brand_unknown: true, brand_as_read: 'MOOBLINS', name: 'Moobin' }, ['MOOBLINS', 'Series 3', 'Collectible blind box']), ['Mooblins', 'Collectible blind box', true], 'a name made up whole');
  assert.deepEqual(called({ brand: 'Pop Mart', brand_as_read: 'MOOBLINS', name: 'Blind Box figure' }, box), ['Mooblins', 'Blind Box figure', false], 'never Pop Mart, whatever Claude says it knows');
  // The owner in place of the brand, live: Nutella and Kindle were called brands nobody has heard of.
  assert.deepEqual(called({ brand: 'Ferrero', brand_as_read: 'NUTELLA', name: 'Hazelnut spread' }, ['NUTELLA', '725 g']), ['Nutella', 'spread', false]);
  assert.deepEqual(called({ brand: 'Amazon', brand_as_read: 'KINDLE', name: 'Paperwhite e-reader' }, ['KINDLE', 'PAPERWHITE', '16GB']), ['Kindle', 'Paperwhite e-reader', false]);
  assert.deepEqual(called({ brand: 'POP MART', brand_as_read: 'POP MART', name: 'Molly Moobubbles Blind Box' }, box), [null, 'Blind Box', false], 'it said it read a brand that is not there');
  // The unheard-of brand was in the name too, which had passed for a line Claude knows (the private try, 2026-12-26: 1 answer in 12).
  assert.deepEqual(called({ brand: 'Pop Mart', brand_as_read: 'MOOBLINS', name: 'Mooblins blind box' }, box), [null, 'Mooblins blind box', false]);
  assert.deepEqual(called({ brand: 'Pop Mart', brand_unknown: true, brand_as_read: 'MOOBLINS', name: 'Mooblins blind box' }, box), ['Mooblins', 'Mooblins blind box', true]);
  // So a maker nobody read is left off its own lines as well: the name says it all.
  assert.deepEqual(called({ brand: 'Pop Mart', brand_as_read: 'LABUBU', name: 'Labubu The Monsters blind box' }, ['LABUBU', 'BLIND BOX']), [null, 'Labubu The Monsters blind box', false]);
  assert.deepEqual(called({ brand: 'Apple', brand_as_read: 'IPHONE', name: 'iPhone 17' }, ['IPHONE 17', '256GB']), [null, 'iPhone 17', false]);
  assert.deepEqual(called({ brand: 'Sony', brand_as_read: 'WH-1000XM5', name: 'WH-1000XM5 headphones' }, ['WH-1000XM5']), ['Sony', 'WH-1000XM5 headphones', false], 'a model number keeps its maker, and is said once');
  // What must not change: a misread letter, a short form, a brand told from a model number.
  assert.deepEqual(called({ brand: 'Quaker', brand_as_read: 'OUAKER', name: 'Instant Oatmeal' }, ['OUAKER', 'INSTAN OATMEA']), ['Quaker', 'Instant Oatmeal', false]);
  assert.deepEqual(called({ brand: 'Quaker', brand_as_read: 'QUAKER', name: 'Instant Oatmeal' }, ['OUAKER', 'INSTAN OATMEA']), ['Quaker', 'Instant Oatmeal', false]);
  assert.deepEqual(called({ brand: 'Heinz', brand_as_read: 'HEINZ', name: 'Tomato Ketchup' }, ['HE1NZ', 'TOMATO KETCHUP']), ['Heinz', 'Tomato Ketchup', false]);
  assert.deepEqual(called({ brand: 'Coca-Cola', brand_as_read: 'C0CA-C0LA', name: 'Cola' }, ['C0CA-C0LA']), ['Coca-Cola', 'Cola', false]);
  assert.deepEqual(called({ brand: 'Coca-Cola', brand_as_read: 'COKE', name: 'Cola' }, ['COKE']), ['Coca-Cola', 'Cola', false]);
  assert.deepEqual(called({ brand: 'Sony', brand_as_read: 'WH-1000XM5', name: 'Wireless noise-cancelling headphones' }, ['WH-1000XM5', 'WIRELESS HEADPHONES']), ['Sony', 'WH-1000XM5 Wireless noise-cancelling headphones', false]);
  assert.deepEqual(called({ brand: "Levi's", brand_as_read: '501', name: 'Original jeans' }, ['501 ORIGINAL', 'W32 L32']), ["Levi's", '501 Original jeans', false]);
  assert.deepEqual(called({ brand: 'Amazon Kindle', brand_as_read: 'KINDLE', name: 'Paperwhite e-reader' }, ['KINDLE', 'PAPERWHITE']), ['Amazon Kindle', 'Paperwhite e-reader', false]);
  assert.deepEqual(called({ brand: 'Nike', brand_as_read: 'AIR FORCE 1', name: "Air Force 1 '07 sneakers" }, ["AIR FORCE 1 '07"]), ['Nike', "Air Force 1 '07 sneakers", false]);
  assert.deepEqual(called({ brand: 'Nike', brand_as_read: null, name: 'Air Max 90 Shoes' }, ['AIR MAX 90']), ['Nike', 'Air Max 90 Shoes', false]);
});

test('an answer called unclear that names what was read and prices it is given', () => {
  const toy = { ...CARTON, what: 'unclear', why_unclear: 'unknown', brand: null, brand_as_read: 'GRUNKLETS', brand_unknown: true, name: 'Plush toy', size: null, low_cents: 1500, high_cents: 3500, unit: 'one' };
  const read = (over: object) => readWordsAnswer({ ...toy, ...over }, ['GRUNKLETS', 'PLUSH TOY', 'AGES 3+'], 'CAD', 1e6);
  const got = read({});
  assert.deepEqual([got?.what, got?.why, got?.brand, got?.name, got?.brandUnknown, got?.range?.lowCents], ['product', null, 'Grunklets', 'Plush toy', true, 1500]);
  assert.equal(read({ name: 'Cereal bar' })?.range, null, 'a guess at a thing nobody read');
  assert.equal(read({ low_cents: null, high_cents: null })?.why, 'unknown');
  assert.equal(read({ why_unclear: 'not_for_sale' })?.why, 'not_for_sale');
});

test('one name with one size is never called a shelf or a sign', () => {
  const why = (over: object, lines: string[]) => readWordsAnswer({ ...CARTON, what: 'unclear', name: null, brand: null, low_cents: null, high_cents: null, ...over }, lines, 'CAD', 1e6)?.why;
  assert.equal(why({ why_unclear: 'several', size: '400 g' }, ['HONEY ZORBS', 'CEREAL', '400 g']), 'unknown');
  assert.equal(why({ why_unclear: 'several', size: null }, ['CEREAL', 'GRANOLA BARS']), 'several');
  assert.equal(why({ why_unclear: 'not_for_sale', size: null }, ['EXIT 42']), 'not_for_sale');
  assert.equal(why({ why_unclear: 'several', size: '24ct' }, ['BANANAS 1.99', 'EGGS 24CT 7.49', 'MILK 2% 5.89', 'BREAD 3.49']), 'several', 'a flyer');
  assert.equal(why({ why_unclear: 'several', size: '12 oz' }, ['COFFEE 12 oz', 'TEA', 'SOUP', 'BAGEL', 'WRAP']), 'several');
});

test('a receipt is several things, known without asking Claude', async () => {
  const receipts = [
    ['COSTCO WHOLESALE', 'MEMBER 1118', 'BANANAS 1.99', 'EGGS 24CT 7.49', 'SUBTOTAL 9.48', 'TOTAL 9.48'],
    ['MAXI', 'LAIT 2% 4,99', 'PAIN 3,49', 'SOUS-TOTAL 8,48', 'TPS 0,00'],
    ['LAIT 4,99', 'PAIN 3,49', 'TOTAL 8,48 $', 'INTERAC'],
    ['MILK 4.99', 'BREAD 3.49', 'TOTAL', '8.48', 'VISA'],
  ];
  for (const lines of receipts) assert.equal(looksLikeReceipt(lines), true, lines.join('|'));
  const things = [
    ['Total', 'Whole Grain Cereal', '4.99', '453 g'], ['TOTAL 0%', 'Greek yogurt', '5.49', 'was 6.49'], ['Colgate Total', '3.99', 'tax incl. 4.51'],
    ['Natrel', '4.99', '0.25 / 100 mL'], ['VISA', 'Gift card', '$50.00'], ['Total fat 3 g', 'Sodium 12 mg', '4.99', '3.99'],
  ];
  for (const lines of things) assert.equal(looksLikeReceipt(lines), false, lines.join('|'));
  const { provider, sent } = fake(CARTON);
  const got = await askWords(receipts[0], 'CA', { provider, storePath: store() });
  assert.ok(got.ok);
  assert.deepEqual([got.reading.what, got.reading.why, got.reading.range, sent.length], ['unclear', 'several', null, 0]);
});
