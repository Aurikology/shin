/**
 * Ranking in the index before reading product rows (2026-12-03) changes how long a common word takes and nothing it
 * answers: the rows and their order are those of the join-everything query it stands in front of.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openCatalogue, rebuildFts, EMBED_DIM } from '../src/schema.ts';
import { Catalogue } from '../src/search.ts';
import type { Embedder } from '../src/embed.ts';

const embedder: Embedder = {
  id: 'test:zero',
  dim: EMBED_DIM,
  async embedPassages(texts: string[]) { return texts.map(() => new Float32Array(EMBED_DIM)); },
  async embedQuery() { return new Float32Array(EMBED_DIM); },
};

/** The new first step switched off: what the search answered before it. */
const off = { value: false };

function fixture() {
  const db = openCatalogue(':memory:');
  const insert = db.prepare(`INSERT INTO product (code, name, name_en, name_fr, brands, quantity, size_value,
      size_unit, category_path, leaf_category, allergens, sold_in_canada, source) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  db.exec('BEGIN');
  for (let i = 0; i < 9000; i += 1) {
    // The best names come last, so the first rows met are not the best ones.
    const name = i >= 8900 ? `Water ${i}` : `${i % 7 === 0 ? 'Spring ' : ''}Water ${'flavour '.repeat(i % 5)}number ${i}`;
    // One row in 500 is from the rare source, and they rank worst: long names.
    const rare = i % 500 === 3;
    const shown = rare ? `${name} ${'with many other words in its name '.repeat(4)}` : name;
    insert.run(String(2000000000000 + i), shown, shown, null, `Brand ${i % 11}`, '500 ml', 500, 'ml', '[]', 'en:waters', '[]', 1, rare ? 'openpetfoodfacts' : 'openfoodfacts');
  }
  // A word in over half the rows has no weight at all in the ranking, so others carry other words.
  for (let i = 0; i < 12000; i += 1) insert.run(String(3000000000000 + i), `Biscuit ${i}`, `Biscuit ${i}`, null, 'Acme', null, null, null, '[]', 'en:biscuits', '[]', 1, 'openfoodfacts');
  db.exec('COMMIT');
  rebuildFts(db);
  const ran: string[] = [];
  const prepare = db.prepare.bind(db);
  (db as unknown as { prepare: (sql: string) => unknown }).prepare = (sql: string) => {
    const counted = sql.startsWith('SELECT count(*)');
    if (sql.includes('product_fts MATCH') && !counted) ran.push(sql.includes('JOIN product p ON p.rowid = m.r') ? 'ranked first' : 'every match joined');
    if (off.value && sql.includes('JOIN product p ON p.rowid = m.r')) return { all: () => [] };
    if (off.value && counted) return { get: () => ({ n: Infinity }) };
    return prepare(sql);
  };
  // A new one for each question: a catalogue remembers its answers, and an answer remembered proves nothing here.
  return { fresh: () => new Catalogue(db, embedder), ran };
}
const { fresh, ran } = fixture();
const codes = async (q: Parameters<Catalogue['search']>[0]) => {
  ran.length = 0;
  return (await fresh().search({ limit: 60, vectors: false, ...q })).candidates.map((c) => c.code);
};
test('a common word is ranked in the index and only the best rows are read', async () => {
  const got = await codes({ text: 'water' });
  assert.equal(got.length, 60);
  assert.deepEqual(ran, ['ranked first'], 'every match was joined to its product row');
});

test('the answer is the one every match joined gives, row for row', async () => {
  for (const q of [{ text: 'water' }, { text: 'spring water' }, { text: 'water', sources: ['openfoodfacts'] }, { text: 'water 500ml' }, { text: 'spring water number' }, { text: 'biscuit 11' }, { text: 'water 8950' }]) {
    const a = (await fresh().search({ limit: 60, vectors: false, recordMiss: false, ...q })).candidates.map((c) => c.code);
    off.value = true;
    ran.length = 0;
    const b = (await fresh().search({ limit: 60, vectors: false, recordMiss: false, ...q })).candidates.map((c) => c.code);
    off.value = false;
    assert.ok(ran.includes('every match joined'), 'the old way was not asked');
    assert.ok(a.length > 0, JSON.stringify(q));
    assert.deepEqual(a, b, JSON.stringify(q));
  }
});

test('a filter that drops nearly all of the best falls back to every match, so nothing is lost', async () => {
  const got = await codes({ text: 'water', sources: ['openpetfoodfacts'] });
  assert.equal(got.length, 18, 'the rare source has 18 waters, all ranked below the pool');
  assert.deepEqual(ran, ['ranked first', 'every match joined']);
});

test('a word with few matches answers with all of them, and they are not looked up a second time', async () => {
  const few = await codes({ text: 'biscuit 11' });
  assert.ok(few.length > 0);
  assert.deepEqual(await codes({ text: 'zzwater' }), []);
  assert.ok(ran.length > 0 && ran.every((r) => r === 'ranked first'), ran.join());
});
