/**
 * The names in the prices file, kept in memory by the scan thread so a typed name is found without reading every price.
 *
 * Jamin's phone, 2026-12-26: two typed searches took 12 s each. 6.5 s of that was `scanPriceNames` reading 7.27 million
 * price rows to find the 673 listings with the word in them. The file holds 611,000 different listings; indexed by
 * three-letter runs they answer the same question in 1 to 80 ms and take about 200 MB (measured on the live server).
 *
 * The listings are the scan's own (it promises no order; these come with a barcode first, then oldest first). Until the index is built, and when it cannot be trusted (the file was
 * swapped for another, or shrank), `lookup` answers null and the caller reads the file as before.
 */
import { DatabaseSync } from 'node:sqlite';
import { statSync } from 'node:fs';
import { notPrintout, type PriceNameRow } from './own-prices-scan.ts';

/** Price rows read per step, so a request that arrives while the index is being built is answered between steps. */
export const BUILD_STEP_ROWS = 50_000;
/** Prices added since the index was last read that are taken in while a shopper waits; more are taken in steps. */
const CATCH_UP_ROWS = 50_000;

export class PriceNameIndex {
  readonly path: string;
  readonly #step: number;
  #mem: DatabaseSync | null = null;
  #file = '';
  #readTo = 0;
  #ready = false;

  constructor(path: string, step = BUILD_STEP_ROWS) {
    this.path = path;
    this.#step = step;
  }

  get ready(): boolean { return this.#ready; }

  /** Which file the path points at now: a nightly swap puts another one there. */
  #fileId(): string {
    const s = statSync(this.path, { bigint: true });
    return `${s.dev}:${s.ino}`;
  }

  #start(file: string): DatabaseSync {
    this.close();
    const mem = new DatabaseSync(':memory:');
    mem.exec(`
      CREATE TABLE listing (id INTEGER PRIMARY KEY, code, seller, seller_sku, seller_name, seller_brand);
      CREATE UNIQUE INDEX listing_once ON listing (seller, seller_sku, seller_name, ifnull(seller_brand, ''), seller_brand IS NULL, ifnull(code, ''), code IS NULL);
      CREATE VIEW listing_text AS SELECT id, seller_name || ' ' || coalesce(seller_brand, '') AS name FROM listing;
      CREATE VIRTUAL TABLE word USING fts5(name, content='listing_text', content_rowid='id', tokenize='trigram', detail=none, columnsize=0);`);
    this.#mem = mem;
    this.#file = file;
    this.#readTo = 0;
    return mem;
  }

  /** Reads one step of the prices file. True when there is nothing left to read. */
  step(): boolean {
    const db = new DatabaseSync(this.path, { readOnly: true });
    try {
      const file = this.#fileId();
      const last = Number((db.prepare('SELECT max(rowid) AS n FROM observation').get() as { n: number | null }).n ?? 0);
      const mem = this.#mem !== null && file === this.#file && last >= this.#readTo ? this.#mem : this.#start(file);
      const to = Math.min(last, this.#readTo + this.#step);
      if (to > this.#readTo) {
        const add = mem.prepare('INSERT OR IGNORE INTO listing (code, seller, seller_sku, seller_name, seller_brand) VALUES (?, ?, ?, ?, ?)');
        const addWord = mem.prepare('INSERT INTO word (rowid, name) SELECT id, name FROM listing_text WHERE id = ?');
        mem.exec('BEGIN');
        try {
          const rows = db
            .prepare(
              `SELECT code, seller, seller_sku, seller_name, seller_brand FROM observation
                WHERE rowid > ? AND rowid <= ? AND seller_name <> '(unnamed)'${notPrintout(db)} ORDER BY rowid`,
            )
            .iterate(this.#readTo, to) as Iterable<unknown> as Iterable<PriceNameRow>;
          for (const r of rows) {
            const added = add.run(r.code, r.seller, r.seller_sku, r.seller_name, r.seller_brand);
            if (added.changes) addWord.run(added.lastInsertRowid);
          }
          mem.exec('COMMIT');
        } catch (err) {
          mem.exec('ROLLBACK');
          throw err;
        }
        this.#readTo = to;
      }
      this.#ready = to >= last;
      return this.#ready;
    } finally {
      db.close();
    }
  }

  /** The scan's answer for `%word%` (and `%also%` with it), or null when the file has to be read instead. */
  lookup(like: string | null, also: string | null = null): PriceNameRow[] | null {
    if (!this.#ready || !this.#mem || like === null || like.length < 5) return null;
    const db = new DatabaseSync(this.path, { readOnly: true });
    let last = 0;
    try {
      last = Number((db.prepare('SELECT max(rowid) AS n FROM observation').get() as { n: number | null }).n ?? 0);
    } finally {
      db.close();
    }
    if (this.#fileId() !== this.#file || last < this.#readTo || last - this.#readTo > CATCH_UP_ROWS) {
      this.#ready = false;
      return null;
    }
    while (this.#readTo < last && !this.step());
    return this.#mem
      .prepare(
        `SELECT l.code, l.seller, l.seller_sku, l.seller_name, l.seller_brand FROM word JOIN listing l ON l.id = word.rowid
          WHERE word.name LIKE ?${also ? ' AND word.name LIKE ?' : ''} ORDER BY l.code IS NULL, l.id`,
      )
      .all(...(also ? [like, also] : [like])) as unknown as PriceNameRow[];
  }

  close(): void {
    this.#mem?.close();
    this.#mem = null;
    this.#ready = false;
  }
}
