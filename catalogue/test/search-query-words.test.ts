/**
 * D-269 typed search, the 2026-11-27 rerun of the bug sweep's 191-query battery (docs/bug-sweep-2026-11-11.md,
 * family 4) against the live catalogue: 25 of 191 still failed. Each test below is a shape from that run, on a
 * tiny hand-built catalogue as in search-typed-ranking.test.ts, and each was red before query-words.ts and the
 * sized pass in search.ts:
 *   - "oj", "pb", "tp" answered a soybean paste, a Ben & Jerry's flavour and a toothpaste;
 *   - "2%", "1%", "m&m's" and "m & m" found nothing (one-character tokens were all dropped);
 *   - "kelloggs corn flakes" answered Frosted Flakes, "natures path" a croissant ("Kellogg's" is kellogg + s);
 *   - "pc ketchup" answered Heinz (no row is tokenised "pc"; the brand is "President's Choice");
 *   - "apple" answered a Larabar while rows named "Apples" sat in the pool;
 *   - "water 500ml" answered watermelon water: sixty watermelon rows outranked the plain 500 ml waters on words.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openCatalogue, rebuildFts } from '../src/schema.ts';
import { rebuildCategoriesFromPaths as rebuildCategories } from './helpers/path-taxonomy.ts';
import { Catalogue } from '../src/search.ts';
import type { Embedder } from '../src/embed.ts';
import { ftsTerms, joinTerms, shorthand, singularName } from '../src/query-words.ts';

const noVectors: Embedder = {
  id: 'test:none',
  dim: 384,
  embedPassages: async () => [],
  embedQuery: async () => new Float32Array(384),
};

// code, name, name_en, brands, quantity, size_value, size_unit, category_path
type R = [string, string, string | null, string | null, string | null, number | null, string | null, string];
const ROWS: R[] = [
  ['8801000000001', 'OJ CHEONGGUKJANG', 'OJ CHEONGGUKJANG', null, '330G', 330, 'g', '[]'],
  ['0062639361068', 'Orange Juice', 'Orange Juice', 'Western Family', '1.54 litre', 1540, 'ml', '["en:beverages","en:juices"]'],
  ['0076840100001', 'pb', 'pb', "Ben & Jerry's", null, null, null, '[]'],
  ['0063100000002', 'Peanut Butter', 'Peanut Butter', 'Kraft', '1 kg', 1000, 'g', '["en:spreads"]'],
  ['0035000000003', 'Colgate tp sensitive whitening', 'Colgate tp sensitive whitening', null, null, null, null, '[]'],
  ['0096619960095', 'Toilet paper', 'Toilet paper', 'Kirkland', null, null, null, '["en:household"]'],
  ['0063124202200', '2% Milk', '2% Milk', 'Scotsburn', '2 litres', 2000, 'ml', '["en:dairies","en:milks"]'],
  ['0068700100001', '1% Milk', '1% Milk', 'Natrel', '4 L', 4000, 'ml', '["en:dairies","en:milks"]'],
  ['0040000000004', "M&M'S", "M&M'S", "M&M's", null, null, null, '["en:snacks"]'],
  ['0064100143111', 'Corn Flakes', 'Corn Flakes', "Kellogg's", '600 g', 600, 'g', '["en:cereals"]'],
  ['0064100000005', 'Frosted Flakes Cereal Multigrain Less Sugar', 'Frosted Flakes Cereal Multigrain Less Sugar', 'Kelloggs', '338g', 338, 'g', '["en:cereals"]'],
  ['0058449192145', 'Coconut Chia Granola', 'Coconut Chia Granola', "Nature's Path", null, null, null, '["en:cereals"]'],
  ['0070000000006', 'Croissants natures', 'Croissants natures', null, null, null, null, '[]'],
  ['0060383052706', 'Tomato Ketchup', 'Tomato Ketchup', "President's Choice", '1 L', 1000, 'ml', '["en:condiments","en:ketchup"]'],
  ['0005732401000', 'Heinz Ketchup 2.84l', 'Ketchup', 'Heinz', '2.84l', 2840, 'ml', '["en:condiments","en:ketchup"]'],
  ['0033383440897', 'Apples', 'Apples', null, '3 lb', 3, 'lb', '[]'],
  ['0021908100007', 'Apple Pomme', 'Apple', 'Larabar', '5 x 45 g', 225, 'g', '[]'],
  ['0062639196998', 'Spring Water', 'Spring Water', 'Western Family', '500 ml', 500, 'ml', '["en:beverages","en:waters"]'],
];
// The live catalogue holds 338 Nature's Path rows; five here, so the every-word pass has enough to answer with.
for (const n of ['Heritage Flakes', 'Pumpkin Seed Granola', 'Mesa Sunrise', 'Flax Plus Waffles']) {
  ROWS.push([`00584490${String(ROWS.length).padStart(5, '0')}`, n, n, "Nature's Path", null, null, null, '["en:cereals"]']);
}
// Sixty-five watermelon waters, each naming the stem three times, as the live rows do: more than the sixty rows
// one word pass hands to the ranking (RETRIEVE_N), and every one of them a better bm25 match for "water*".
for (let i = 0; i < 65; i += 1) {
  ROWS.push([`09000000${String(i).padStart(5, '0')}`, `Water Watermelon Water ${i}`, `Water Watermelon Water ${i}`, null, '1 L', 1000, 'ml', '[]']);
}

function fixture(): Catalogue {
  const db = openCatalogue(':memory:');
  const insert = db.prepare(`
    INSERT INTO product (code, name, name_en, name_fr, brands, quantity, size_value,
      size_unit, category_path, leaf_category, allergens, sold_in_canada, source)
    VALUES (?,?,?,NULL,?,?,?,?,?,NULL,'[]',1,'test')`);
  for (const r of ROWS) insert.run(...r);
  rebuildFts(db);
  rebuildCategories(db);
  return new Catalogue(db, noVectors);
}

const cat = fixture();
const top = async (text: string) => (await cat.search({ text, vectors: false, limit: 5, recordMiss: false })).candidates;
const label = (c: { name?: string; brands: string | null; quantity: string | null }) => `${c.brands ?? ''} ${c.name ?? ''} ${c.quantity ?? ''}`.trim();

test('shorthand: "oj", "pb" and "tp" answer what a shopping list means by them', async () => {
  assert.equal((await top('oj'))[0]?.code, '0062639361068', (await top('oj')).map(label).join(' | '));
  assert.equal((await top('pb'))[0]?.code, '0063100000002', (await top('pb')).map(label).join(' | '));
  assert.equal((await top('tp'))[0]?.code, '0096619960095', (await top('tp')).map(label).join(' | '));
});

test('a lone fat percentage is milk: "2%" and "1%" find their milk', async () => {
  assert.equal((await top('2%'))[0]?.code, '0063124202200');
  assert.equal((await top('1%'))[0]?.code, '0068700100001');
  assert.equal((await top('2% milk'))[0]?.code, '0063124202200', 'the 2 of "2%" is kept, so 2% milk leads 1% milk');
});

test('letter pairs: "m&m\'s", "m & m", "m&ms" and "mms" find M&M\'S', async () => {
  for (const q of ["m&m's", 'm & m', 'm&ms', 'mms']) assert.equal((await top(q))[0]?.code, '0040000000004', q);
});

test('possessives typed without the apostrophe: "kelloggs corn flakes" and "natures path"', async () => {
  assert.equal((await top('kelloggs corn flakes'))[0]?.code, '0064100143111', (await top('kelloggs corn flakes')).map(label).join(' | '));
  const np = await top('natures path');
  assert.equal(np[0]?.brands, "Nature's Path", np.map(label).join(' | '));
});

test('"pc ketchup" reaches President\'s Choice', async () => {
  assert.equal((await top('pc ketchup'))[0]?.code, '0060383052706', (await top('pc ketchup')).map(label).join(' | '));
});

test('"apple": a row named "Apples" is named exactly', async () => {
  assert.equal((await top('apple'))[0]?.code, '0033383440897', (await top('apple')).map(label).join(' | '));
});

test('"water 500ml": the 500 ml water is found past sixty better word matches', async () => {
  const r = await top('water 500ml');
  assert.equal(r[0]?.code, '0062639196998', r.map(label).join(' | '));
});

test('query-words: the pieces', () => {
  assert.equal(shorthand('oj'), 'orange juice');
  assert.equal(shorthand('oj 1l'), 'orange juice 1l');
  assert.equal(shorthand('ojibwa'), 'ojibwa', 'only whole words');
  assert.equal(shorthand('tp-link router'), 'tp-link router', 'a hyphenated name is not shorthand');
  assert.equal(shorthand('pb&j'), 'pb&j');
  assert.equal(shorthand('2%'), '2% milk');
  assert.equal(shorthand('lait 2%'), 'lait 2%', 'a percentage with words is left alone');
  assert.equal(singularName('kellogg s corn flakes'), 'kellogg corn flake');
  assert.equal(singularName('swiss glass hummus'), 'swiss glass hummus');
  assert.equal(joinTerms(ftsTerms('kelloggs corn flakes'), 'AND', 3), '("kelloggs" OR "kellogg") AND "corn" AND "flakes"*');
  assert.equal(joinTerms(ftsTerms('eggs'), 'OR', 3), '"eggs"*', 'the last word is not widened');
  assert.equal(joinTerms(ftsTerms("m&m's"), 'OR', 3), '"m m s"');
  assert.equal(joinTerms(ftsTerms('pc ketchup'), 'AND', 3), '("pc" OR NEAR("president" "choice", 1)) AND "ketchup"*');
  assert.equal(joinTerms(ftsTerms('2% milk'), 'AND', 3), '"2" AND "milk"*');
});
