/**
 * The text index in observed.ts must pick exactly the row the old full scan picked: the highest token overlap
 * with the query, the first row in table order on a tie, nothing below the 0.5 floor, unjoined rows never.
 * Checked here against a brute-force scan over a generated file with many ties, repeated query words and
 * words no row has, and once more after the file changes (the index must be rebuilt, not served stale).
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ObservedSource } from '../src/sources/observed.ts';
import { overlap } from '../src/sources/source.ts';

const DIR = mkdtempSync(join(tmpdir(), 'shin-observed-index-'));
after(() => {
  try {
    rmSync(DIR, { recursive: true, force: true });
  } catch {
    // best-effort: on Windows the sources' open read-only handles keep the files locked until exit
  }
});

const WORDS = ['milk', 'whole', 'organic', 'bread', 'rye', 'cheese', 'aged', 'cheddar', 'poäng', 'chips', 'salt', '2%', '1.5l', 'Brand-X'];

/** A small seeded random generator, so a failure repeats. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

function makeDb(path: string, n: number, rand: () => number): void {
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE observation (
    code TEXT, seller TEXT NOT NULL, seller_sku TEXT NOT NULL, seller_name TEXT NOT NULL, seller_brand TEXT,
    price_cents INTEGER NOT NULL, kind TEXT NOT NULL, unit_price_cents INTEGER, unit_label TEXT,
    join_method TEXT NOT NULL, seen_on TEXT NOT NULL, url TEXT, currency TEXT,
    PRIMARY KEY (seller, seller_sku, seen_on))`);
  const ins = db.prepare(`INSERT INTO observation VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  for (let i = 0; i < n; i++) addRow(ins, i, rand);
  db.close();
}

function pick(rand: () => number, k: number): string {
  return Array.from({ length: k }, () => WORDS[Math.floor(rand() * WORDS.length)]).join(' ');
}

function addRow(ins: ReturnType<DatabaseSync['prepare']>, i: number, rand: () => number, name?: string): void {
  const joined = rand() > 0.15;
  const code = joined ? String(1000000000000 + i) : null;
  ins.run(code, 'walmart.ca', `sku-${i}`, name ?? pick(rand, 1 + Math.floor(rand() * 4)), rand() > 0.5 ? pick(rand, 1) : null,
    199, 'regular', null, null, joined ? 'gtin' : 'none', '2026-11-01', null, 'CAD');
}

/** The old behaviour, written out: every joined row in table order, strictly better replaces. */
type Joined = { code: string; seller_name: string; seller_brand: string | null };
function joinedRows(path: string): Joined[] {
  const db = new DatabaseSync(path, { readOnly: true });
  const rows = db.prepare('SELECT code, seller_name, seller_brand FROM observation WHERE code IS NOT NULL ORDER BY rowid').all() as Joined[];
  db.close();
  return rows;
}

function bruteForce(rows: Joined[], text: string): string | null {
  let best: string | null = null;
  let bestScore = 0;
  for (const r of rows) {
    const s = overlap(text, `${r.seller_name} ${r.seller_brand ?? ''}`);
    if (s > bestScore) { bestScore = s; best = r.code; }
  }
  return bestScore >= 0.5 ? best : null;
}

test('the indexed text match picks the same row as the full scan, ties and repeats included', async () => {
  const path = join(DIR, 'gen.db');
  const rand = rng(7);
  makeDb(path, 400, rand);
  const queries = [...Array.from({ length: 300 }, () => pick(rand, 1 + Math.floor(rand() * 4))), 'milk milk', 'POANG', 'unknownword', 'milk unknownword', '!!!', 'brand x'];
  const src = new ObservedSource(path);
  const rows = joinedRows(path);
  let matched = 0;
  for (const q of queries) {
    const got = (await src.identify({ text: q, category: 'grocery' }))?.gtin ?? null;
    if (got !== null) matched += 1;
    assert.equal(got, bruteForce(rows, q), `query "${q}"`);
  }
  assert.ok(matched > 100, `the fixture must exercise real matches, not only misses (${matched})`);
});

test('a changed file is re-indexed: a new best row is found, not the stale answer', async () => {
  const path = join(DIR, 'change.db');
  makeDb(path, 50, rng(11));
  const before = await new ObservedSource(path).identify({ text: 'zebra crackers', category: 'grocery' });
  assert.equal(before, null);
  const db = new DatabaseSync(path);
  addRow(db.prepare(`INSERT INTO observation VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`), 999, () => 0.9, 'Zebra Crackers');
  db.close();
  const afterChange = await new ObservedSource(path).identify({ text: 'zebra crackers', category: 'grocery' });
  assert.equal(afterChange?.gtin, String(1000000000000 + 999));
});
