/**
 * The list of price rows that can still matter, so a restart reads one or two rows per listing and not every day ever
 * loaded (Jamin, 2026-12-25; the daily Kroger load adds about 225,000 rows a day, nearly all of them yesterday's price).
 *
 * Kept, per run of rows alike in every column that decides anything (ALIKE): the first and the newest. The rows between
 * lose to the newest whatever the day, and the first keeps the order in which products and shops are met. A row that is
 * odd in any way (no whole price, an unreadable or future date) is always kept. So the list may hold too much, never too
 * little, and whoever reads it still applies every rule to the rows it gets.
 *
 * Exact at any moment: rows loaded after the list was brought up to date are read as well, and when a listed row is
 * changed or removed, triggers put that listing's whole history back on the list. standingRows answers null when there is
 * no list to trust (never made, made for other columns, asked about a day before it, rowids moved because the table was rebuilt); the
 * caller then reads everything, as before.
 *
 * One known difference: once a run's first row is older than the reader's window, that product or shop is met at its
 * newest row instead, which can only change the order they are met in.
 *
 * Usage, after each load: node price/src/standing.ts --db <prices.db>
 */
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { parseArgs } from 'node:util';

/** Every column estimate.ts and range.ts decide by, but for the row's own price and day, and the text the name index is made of. test/standing.test.ts holds them to it. */
export const ALIKE = ['seller', 'seller_sku', 'currency', 'code', 'page_gtin', 'kind', 'is_sale', 'region', 'store_name', 'store_osm',
  'url', 'capture_tile_id', 'price_verified', 'in_stock', 'seen_on_unknown', 'seller_name', 'seller_brand'] as const;
const VERSION = ALIKE.join(',');
/** Rows brought in by one transaction: the server writes to the same file. */
const STEP = 5_000;

// NOT EXISTS and not OR IGNORE: inside a trigger SQLite follows the conflict rule of the statement that fired it, so an
// upsert of a listed row failed on the list's own key and took the whole load down with it (D-400).
const putBack = (row: 'OLD' | 'NEW') => `INSERT INTO standing (cur, rid, sold_by, item) SELECT o.currency, o.rowid, o.seller, o.seller_sku FROM observation o
  WHERE o.seller = ${row}.seller AND o.seller_sku = ${row}.seller_sku AND o.rowid <= (SELECT through FROM standing_state)
    AND NOT EXISTS (SELECT 1 FROM standing s WHERE s.cur = o.currency AND s.rid = o.rowid);`;
const listed = (row: 'OLD' | 'NEW') => `WHEN ${row}.rowid <= (SELECT through FROM standing_state)`;
/** `standing_on_*` were the rules before D-400. */
const TRIGGERS = `
DROP TRIGGER IF EXISTS standing_on_delete; DROP TRIGGER IF EXISTS standing_on_update; DROP TRIGGER IF EXISTS standing_on_insert;
CREATE TRIGGER IF NOT EXISTS standing_put_delete AFTER DELETE ON observation ${listed('OLD')} BEGIN DELETE FROM standing WHERE cur = OLD.currency AND rid = OLD.rowid; ${putBack('OLD')} END;
CREATE TRIGGER IF NOT EXISTS standing_put_update AFTER UPDATE ON observation ${listed('OLD')} BEGIN ${putBack('OLD')} ${putBack('NEW')} END;
CREATE TRIGGER IF NOT EXISTS standing_put_insert AFTER INSERT ON observation ${listed('NEW')} BEGIN ${putBack('NEW')} END;`;
const DDL = `
CREATE TABLE IF NOT EXISTS standing (cur TEXT NOT NULL, rid INTEGER NOT NULL, sold_by TEXT NOT NULL, item TEXT NOT NULL, PRIMARY KEY (cur, rid)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS standing_by_item ON standing(sold_by, item);
CREATE TABLE IF NOT EXISTS standing_state (one INTEGER PRIMARY KEY CHECK (one = 1), version TEXT NOT NULL, built_on TEXT NOT NULL,
  through INTEGER NOT NULL, sold_by TEXT, item TEXT, seen_on TEXT);`;

/** A price file whose list still has the old rules gets the new ones, whoever opens it: the load that would have failed on them repairs them first. */
export function repairStanding(db: DatabaseSync): void {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'trigger' AND name = 'standing_on_update'").get()) return;
  db.exec(`BEGIN IMMEDIATE; ${TRIGGERS} COMMIT;`);
}

interface State { version: string; built_on: string; through: number; sold_by: string | null; item: string | null; seen_on: string | null }

/** The list's state when the list can be trusted for this day, else null. */
function stateFor(db: DatabaseSync, day: string): State | null {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'standing_state'").get()) return null;
  const s = db.prepare('SELECT * FROM standing_state').get() as State | undefined;
  if (!s || s.version !== VERSION || day < s.built_on) return null;
  if (s.through === 0) return s;
  // Rebuilding the table closes the gaps between rowids, so the last listed row would sit somewhere else.
  const last = db.prepare('SELECT seller, seller_sku, seen_on FROM observation WHERE rowid = ?').get(s.through) as { seller: string; seller_sku: string; seen_on: string } | undefined;
  return last && last.seller === s.sold_by && last.seller_sku === s.item && last.seen_on === s.seen_on ? s : null;
}

/** `SELECT columns` over the rows holding the first of every listing name, whatever the currency or day, in rowid order; null as below. */
export function standingNames(db: DatabaseSync, columns: string, and: string): Iterable<unknown[]> | null {
  return read(db, '9999-12-31', [
    `SELECT ${columns} FROM standing CROSS JOIN observation ON rowid = rid WHERE rid <= ? ${and} ORDER BY rid`,
    `SELECT ${columns} FROM observation WHERE rowid > ? ${and} ORDER BY rowid`,
  ], []);
}

/**
 * `SELECT columns` over every row of a currency that can matter on `asOf`, in rowid order, each as a list; null when there
 * is no list to trust. One open read keeps the list and the rows after it on one version of the file, so read it to the
 * end or stop the loop: that closes it.
 */
export function standingRows(db: DatabaseSync, columns: string, currency: string, asOf: string, and = ''): Iterable<unknown[]> | null {
  return read(db, asOf.slice(0, 10), [
    `SELECT ${columns} FROM standing CROSS JOIN observation ON rowid = rid WHERE rid <= ? AND cur = ? AND currency = cur ${and} ORDER BY rid`,
    `SELECT ${columns} FROM observation WHERE rowid > ? AND currency = ? ${and} ORDER BY rowid`,
  ], [currency]);
}

/** The listed rows, then those loaded since. */
function read(db: DatabaseSync, day: string, parts: readonly string[], args: readonly string[]): Iterable<unknown[]> | null {
  const hold = db.prepare('SELECT 1 FROM sqlite_master').iterate();
  hold.next();
  const state = stateFor(db, day);
  if (state === null) { hold.return?.(); return null; }
  return (function* () {
    try {
      for (const sql of parts) {
        const part = db.prepare(sql);
        part.setReturnArrays(true);
        yield* part.iterate(state.through, ...args) as unknown as Iterable<unknown[]>;
      }
    } finally {
      hold.return?.();
    }
  })();
}

type Item = { rid: number; cents: unknown; seen: unknown; alike: string };

/** The rows of one listing that stay: the odd ones, and of each run of like rows the first and the newest. */
function staying(rows: readonly Item[], today: string): Set<number> {
  const stay = new Set<number>();
  const runs = new Map<string, { first: number; newest: Item }>();
  for (const r of rows) {
    const plain = typeof r.cents === 'number' && Number.isInteger(r.cents) && r.cents > 0
      && typeof r.seen === 'string' && /^\d{4}-\d\d-\d\d$/.test(r.seen) && !Number.isNaN(Date.parse(r.seen)) && r.seen <= today;
    if (!plain) { stay.add(r.rid); continue; }
    const run = runs.get(r.alike);
    if (!run) runs.set(r.alike, { first: r.rid, newest: r });
    else {
      run.first = Math.min(run.first, r.rid);
      if ((r.seen as string) > (run.newest.seen as string)) run.newest = r;
    }
  }
  for (const { first, newest } of runs.values()) stay.add(first).add(newest.rid);
  return stay;
}

/** Makes the list or brings it up to date, in short transactions. Any one of them leaves it exact. */
export function updateStanding(db: DatabaseSync, today: string = new Date().toISOString().slice(0, 10), step: number = STEP): { rows: number; listed: number; fresh: boolean } {
  const inOne = <T>(work: () => T): T => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const got = work();
      db.exec('COMMIT');
      return got;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };
  const fresh = inOne(() => {
    db.exec(DDL + TRIGGERS);
    if (stateFor(db, today) !== null) return false;
    db.exec('DELETE FROM standing; DELETE FROM standing_state');
    db.prepare('INSERT INTO standing_state (one, version, built_on, through) VALUES (1, ?, ?, 0)').run(VERSION, today);
    return true;
  });
  const columns = `rowid, price_cents, seen_on, ${ALIKE.join(', ')}`;
  const next = db.prepare(`SELECT ${columns} FROM observation WHERE rowid > ? ORDER BY rowid LIMIT ?`);
  const held = db.prepare(`SELECT ${columns} FROM standing CROSS JOIN observation ON rowid = rid WHERE sold_by = ? AND item = ? AND rid <= ? ORDER BY rid`);
  next.setReturnArrays(true);
  held.setReturnArrays(true);
  const add = db.prepare('INSERT OR IGNORE INTO standing (cur, rid, sold_by, item) VALUES (?, ?, ?, ?)');
  const drop = db.prepare('DELETE FROM standing WHERE cur = ? AND rid = ?');
  const move = db.prepare('UPDATE standing_state SET through = ?, built_on = ?, sold_by = ?, item = ?, seen_on = ?');
  const itemOf = (r: unknown[]): Item => ({ rid: r[0] as number, cents: r[1], seen: r[2], alike: JSON.stringify(r.slice(3)) });
  let rows = 0;
  while (inOne(() => {
    const { through } = db.prepare('SELECT through FROM standing_state').get() as { through: number };
    const batch = next.all(through, step) as unknown as unknown[][];
    if (batch.length === 0) return false;
    const listings = new Map<string, unknown[][]>();
    for (const r of batch) {
      const k = JSON.stringify([r[3], r[4]]);
      const got = listings.get(k);
      if (got) got.push(r);
      else listings.set(k, [r]);
    }
    for (const mine of listings.values()) {
      const [, , , seller, sku] = mine[0]! as string[];
      const before = held.all(seller!, sku!, through) as unknown as unknown[][];
      const stay = staying([...before, ...mine].map(itemOf), today);
      for (const r of before) if (!stay.has(r[0] as number)) drop.run(r[5] as string, r[0] as number);
      for (const r of mine) if (stay.has(r[0] as number)) add.run(r[5] as string, r[0] as number, seller!, sku!);
    }
    const last = batch.at(-1)!;
    move.run(last[0] as number, today, last[3] as string, last[4] as string, last[2] as string);
    rows += batch.length;
    return true;
  })) { /* the next step */ }
  return { rows, listed: Number((db.prepare('SELECT count(*) AS n FROM standing').get() as { n: number }).n), fresh };
}

if (import.meta.main ?? process.argv[1]?.endsWith('standing.ts')) {
  const { values } = parseArgs({ options: { db: { type: 'string' } } });
  if (!values.db || !existsSync(values.db)) {
    console.error('standing: --db must name an existing prices.db');
    process.exit(1);
  }
  const db = new DatabaseSync(values.db);
  db.exec('PRAGMA busy_timeout = 30000');
  const t0 = performance.now();
  const r = updateStanding(db);
  const all = Number((db.prepare('SELECT count(*) AS n FROM observation').get() as { n: number }).n);
  console.log(`standing: ${r.fresh ? 'made' : 'brought up to date'} from ${r.rows} rows in ${((performance.now() - t0) / 1000).toFixed(1)} s; ${r.listed} of ${all} prices are read at a start`);
  db.close();
}
