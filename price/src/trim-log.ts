/**
 * Empties observation_log, the second copy of every price row written (Jamin, 2026-12-02: "we only need the up to date
 * things", then "you can do everything" to deleting this log). It was 1.1 GB of a 1.9 GB file and grew by about 225,000
 * rows a day; no answer reads it. `observation`, the prices themselves, is never touched here.
 *
 * Kept: every 'delete' row (the record that a price was removed, which intake.ts's audit reads) and every row an intake
 * batch points at. Run after each daily load (mac/kroger-refresh.sh). The append-only guard is lifted and put back inside
 * each transaction, so it is never off for another writer. Short transactions: the server reads and writes meanwhile.
 *
 * Usage: node price/src/trim-log.ts --db <prices.db> [--yes]      (without --yes it only counts)
 */
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { parseArgs } from 'node:util';

const GUARD = 'observation_log_no_delete';
const KEEP = `event <> 'delete' AND log_id NOT IN (SELECT log_id FROM intake_batch_row)`;
/** Log ids covered by one transaction. */
const STEP = 20_000;

export function trimmable(db: DatabaseSync): number {
  return Number((db.prepare(`SELECT COUNT(*) AS n FROM observation_log WHERE ${KEEP}`).get() as { n: number }).n);
}

/** Deletes every trimmable log row and marks the file trimmed (store_meta observation_log_trimmed). Returns how many. */
export function trimLog(db: DatabaseSync, step: number = STEP): number {
  const guard = (db.prepare("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = ?").get(GUARD) as { sql: string } | undefined)?.sql;
  if (!guard) throw new Error(`${GUARD} is missing: this is not a price store, or its guard was already off`);
  const ends = db.prepare('SELECT MIN(log_id) AS lo, MAX(log_id) AS hi FROM observation_log').get() as { lo: number | null; hi: number | null };
  let gone = 0;
  if (ends.lo === null || ends.hi === null) return gone;
  for (let from = ends.lo; from <= ends.hi; from += step) {
    db.exec('BEGIN IMMEDIATE');
    try {
      // First batch, before anything goes: the audit must never see a trimmed log it was not told about.
      db.prepare("INSERT OR REPLACE INTO store_meta (key, value) VALUES ('observation_log_trimmed', ?)").run(new Date().toISOString());
      db.exec(`DROP TRIGGER ${GUARD}`);
      gone += Number(db.prepare(`DELETE FROM observation_log WHERE log_id >= ? AND log_id < ? AND log_id <= ? AND ${KEEP}`).run(from, from + step, ends.hi).changes);
      db.exec(guard);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return gone;
}

if (import.meta.main ?? process.argv[1]?.endsWith('trim-log.ts')) {
  const { values } = parseArgs({ options: { db: { type: 'string' }, yes: { type: 'boolean' } } });
  if (!values.db || !existsSync(values.db)) {
    console.error('trim-log: --db must name an existing prices.db');
    process.exit(1);
  }
  const db = new DatabaseSync(values.db);
  db.exec('PRAGMA busy_timeout = 30000');
  const prices = () => Number((db.prepare('SELECT COUNT(*) AS n FROM observation').get() as { n: number }).n);
  const before = prices();
  const n = trimmable(db);
  if (!values.yes) console.log(`trim-log: ${n} log rows would go; ${before} prices stay (pass --yes to delete)`);
  else {
    const gone = trimLog(db);
    console.log(`trim-log: ${gone} log rows deleted; prices ${before} before, ${prices()} after`);
  }
  db.close();
}
