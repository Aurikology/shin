/** A search asked again gets the same answer without the index being read; a miss, a changed file and a new question do not. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openCatalogue, openCatalogueReadOnly, rebuildFts, EMBED_DIM } from '../src/schema.ts';
import { Catalogue } from '../src/search.ts';
import type { Embedder } from '../src/embed.ts';

const embedder: Embedder = {
  id: 'test:zero',
  dim: EMBED_DIM,
  async embedPassages(texts: string[]) { return texts.map(() => new Float32Array(EMBED_DIM)); },
  async embedQuery() { return new Float32Array(EMBED_DIM); },
};

test('the same search is answered once, until the file changes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'shin-remember-'));
  const file = join(dir, 'catalogue.db');
  const writer = openCatalogue(file);
  const add = (code: string, name: string) => writer.prepare(`INSERT INTO product (code, name, name_en, brands, category_path, leaf_category, allergens, sold_in_canada, source)
      VALUES (?,?,?,'Acme','[]','en:x','[]',1,'openfoodfacts')`).run(code, name, name);
  for (let i = 0; i < 20; i += 1) add(String(2000000000000 + i), `Oat drink ${i}`);
  for (let i = 0; i < 40; i += 1) add(String(3000000000000 + i), `Biscuit ${i}`);
  rebuildFts(writer);
  const db = openCatalogueReadOnly(file);
  let reads = 0;
  const prepare = db.prepare.bind(db);
  (db as unknown as { prepare: (sql: string) => unknown }).prepare = (sql: string) => { if (sql.includes('product_fts MATCH')) reads += 1; return prepare(sql); };
  try {
    const cat = new Catalogue(db, embedder);
    const ask = async (text: string, limit = 5) => { reads = 0; return cat.search({ text, limit, vectors: false, recordMiss: false }); };

    const first = await ask('oat drink');
    assert.ok(reads > 0 && first.candidates.length > 0);
    const plain = JSON.stringify(first);
    (first.candidates as unknown[]).length = 0; // What a caller does to its copy is its own business.
    assert.equal(JSON.stringify(await ask('oat drink')), plain);
    assert.equal(reads, 0, 'the index was read again for the same question');

    assert.notEqual((await ask('oat drink', 2)).candidates.length, JSON.parse(plain).candidates.length);
    assert.ok(reads > 0, 'another question took this one\'s answer');

    await ask('zzqqxx');
    await ask('zzqqxx');
    assert.ok(reads > 0, 'a miss was remembered, so the log would not count it');

    add('2000000000099', 'Oat drink');
    rebuildFts(writer);
    assert.ok((await cat.search({ text: 'oat drink', limit: 60, vectors: false })).candidates.some((c) => c.code === '2000000000099'));
    const after = await ask('oat drink');
    assert.ok(reads > 0, 'the answer from before the file changed was given');
    assert.ok(after.candidates.some((c) => c.code === '2000000000099'));

    // Written through the connection that searches, which SQLite's own version number does not count.
    const own = new Catalogue(writer, embedder);
    const has = async (code: string) => (await own.search({ text: 'oat drink', limit: 60, vectors: false, recordMiss: false })).candidates.some((c) => c.code === code);
    assert.equal(await has('2000000000098'), false);
    add('2000000000098', 'Oat drink vanilla');
    rebuildFts(writer);
    assert.equal(await has('2000000000098'), true, 'the answer from before its own write was given');
  } finally {
    db.close();
    writer.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
