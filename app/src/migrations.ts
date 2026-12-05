/**
 * The schema of the scan database, as a numbered list instead of a habit.
 *
 * WHY THIS FILE EXISTS. Until today every column added to `scan` after the
 * first release was added by an `addColumnIfMissing` call sitting in
 * `openScanStore`, in the order somebody happened to write it. That works for
 * two columns and it stopped working the night two lanes each added one: the
 * merge kept both calls and nothing anywhere could say which version of the
 * schema a given `scans.db` was at. On one laptop that is a shrug. On the Mac
 * that is about to hold six testers' scans it is the difference between a
 * backup you can restore and a file you have to inspect by hand.
 *
 * ADDITIVE ONLY, and that is a rule rather than a style. Every migration here
 * may add a table, add an index, or add a nullable column. None of them may
 * drop, rename, or retype anything, because the live `app/data/scans.db` was
 * written before any of this existed and a beta cannot afford a schema step
 * that has a failure mode worse than "the column was already there". SQLite's
 * own ALTER TABLE is close to this shape anyway; this file makes the
 * restriction explicit so the next person does not have to rediscover it.
 *
 * IDEMPOTENT BY CONSTRUCTION. Each migration is written so that running it
 * against a database that already has its effect is a no-op: tables are
 * CREATE TABLE IF NOT EXISTS, indexes are CREATE INDEX IF NOT EXISTS, and
 * columns go through `addColumnIfMissing`. That matters because migration 1
 * describes columns that ALREADY EXIST in every database on every machine: it
 * is the retroactive record of the two columns added ad hoc before there was
 * a version, and its whole job is to bring those files up to version 1 without
 * touching them.
 *
 * WHAT A VERSION NUMBER IS HERE. One row in `schema_version` per migration
 * that has been applied, with the name and the time it ran. Not a single
 * mutable number, because a single number tells you where a file got to and
 * never tells you what happened on the way, and the first question anybody
 * asks a database that is behaving oddly is when it changed.
 */

import type { DatabaseSync } from 'node:sqlite';

/**
 * Adds a column an older file does not have yet.
 *
 * Moved here from `scans.ts` on 2026-09-11, unchanged apart from being
 * exported, because it is the primitive every additive migration is built out
 * of and having one copy is the point of this file.
 *
 * There is a live scans.db in app/data written before `failure_class` existed,
 * and CREATE TABLE IF NOT EXISTS will not touch it. Checked with table_info
 * rather than a caught error, because a swallowed ALTER is how a column ends
 * up missing on one machine and present on another with nothing to read back.
 */
export function addColumnIfMissing(db: DatabaseSync, table: string, column: string, decl: string): void {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[];
  if (columns.some((c) => c.name === column)) return;
  /*
   * The read above and the write below are not one operation. Two processes
   * opening this file at once can both see no column and both try to add it;
   * the busy timeout serialises the write, so the loser's ALTER runs after
   * the winner's committed and fails with `duplicate column name`. Without
   * this catch that throw escaped into the open, nulled the handle, and
   * turned the whole scan log off for the life of the process (D-057 as
   * merged). A column somebody else added is success; anything else is
   * rethrown, since a table that cannot take it is not a log this code can
   * use. Answered by re-reading the table, not by matching message text.
   */
  try {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${decl}`);
  } catch (err) {
    const again = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[];
    if (!again.some((c) => c.name === column)) throw err;
  }
}

export interface Migration {
  /** Unique, ascending, and never reused once it has shipped. */
  readonly version: number;
  /** What it did, in words, so `schema_version` reads as a history. */
  readonly name: string;
  apply(db: DatabaseSync): void;
}

const VERSION_DDL = `
CREATE TABLE IF NOT EXISTS schema_version (
  version    INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  applied_at TEXT NOT NULL
) STRICT;
`;

/**
 * The list. Append only, and never renumber: a version that has run on any
 * machine is a fact about that file, and changing what a number means turns
 * every recorded row into a lie.
 */
export const SCAN_MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'the two columns added before there was a version',
    apply(db) {
      // Both are in the base DDL for a fresh file, so this is entirely about
      // databases written before 2026-09-08. It is a no-op everywhere else.
      addColumnIfMissing(db, 'scan', 'category', 'TEXT');
      addColumnIfMissing(db, 'scan', 'failure_class', 'TEXT');
    },
  },
  {
    version: 2,
    name: 'the complete scan record',
    apply(db) {
      /*
       * Plan item 9. Before this, a scan row said what was asked and what came
       * back and nothing about the conditions the answer was produced under,
       * so a beta could tell you that 40% of photo scans were refused and
       * nothing about whether the slow ones were the wrong ones.
       *
       * Every column is nullable and every one of them stays null unless
       * something actually measured it. A zero in a latency column would be a
       * measurement; a null is the absence of one, and the two must not be the
       * same value (HARD RULE 3 in the agent repo, and the reason
       * `scan-summary.ts` reports a null rate rather than 0%).
       */
      // 9a. Where the photo was written, relative to the photos directory.
      // Null when there was no photo or when the device had not consented.
      addColumnIfMissing(db, 'scan', 'photo_path', 'TEXT');
      // 9b. The model's own output as JSON: what it read, brand, size,
      // confidence, the candidates it was choosing between and which one it
      // chose. Today only the chosen label survives the request.
      addColumnIfMissing(db, 'scan', 'model_json', 'TEXT');
      // 9c. The price somebody typed off the tag for this scan, in cents.
      addColumnIfMissing(db, 'scan', 'typed_price_cents', 'INTEGER');
      // 9d. The verdict as it was SHOWN, not as it could be recomputed. A
      // verdict is a function of the price evidence at that moment, and the
      // evidence moves; re-deriving it next week answers a different question
      // from the one the tester saw.
      addColumnIfMissing(db, 'scan', 'verdict_tier', 'TEXT');
      addColumnIfMissing(db, 'scan', 'verdict_confidence', 'TEXT');
      addColumnIfMissing(db, 'scan', 'verdict_sellers', 'INTEGER');
      // 9e. The conditions.
      addColumnIfMissing(db, 'scan', 'app_version', 'TEXT');
      addColumnIfMissing(db, 'scan', 'platform', 'TEXT');
      addColumnIfMissing(db, 'scan', 'latency_ms', 'INTEGER');
      // Cents, as a REAL, because one identification costs a fraction of one
      // cent and an INTEGER column would record every call as zero.
      addColumnIfMissing(db, 'scan', 'model_cost_cents', 'REAL');
    },
  },
  {
    version: 3,
    name: 'scan rating',
    apply(db) {
      /*
       * Plan item 8a. One rating per scan, which is why `scan_id` is the
       * primary key rather than a column with an index: "a second tap
       * overwrites" is the product rule, and a table that can hold two rows
       * for one scan makes that rule something the route has to remember
       * instead of something the schema enforces.
       *
       * `device_id` is kept even though the scan row already has one. It is
       * who rated, which is not the same fact as who scanned, and on the day
       * accounts exist those two can differ.
       *
       * No foreign key. The rest of this database has none either, and the
       * route checks that the scan exists before it writes; a constraint here
       * would turn a rating for a scan that was dropped (the scan log drops
       * rather than throws, by design) into an exception on a path whose whole
       * job is to be unfailing.
       */
      db.exec(`
        CREATE TABLE IF NOT EXISTS scan_rating (
          scan_id   INTEGER PRIMARY KEY,
          device_id TEXT NOT NULL,
          rating    TEXT NOT NULL CHECK (rating IN ('up', 'down')),
          reason    TEXT,
          rated_at  TEXT NOT NULL
        ) STRICT;
      `);
      db.exec('CREATE INDEX IF NOT EXISTS scan_rating_device ON scan_rating(device_id, rated_at);');
    },
  },
  {
    version: 4,
    name: 'event log',
    apply(db) {
      /*
       * Plan item 10a. One table for client events and server events both,
       * because the question a beta asks is "what happened, in order" and two
       * tables would mean interleaving them by hand every time.
       *
       * `payload` is JSON text rather than columns. This table has to take an
       * event type nobody has thought of yet without a migration, which is the
       * one place in this database where that is the right trade: nothing
       * queries inside the payload, the export dumps it whole, and a schema
       * per event type would be a schema change per screen.
       */
      db.exec(`
        CREATE TABLE IF NOT EXISTS event (
          id         INTEGER PRIMARY KEY,
          device_id  TEXT NOT NULL,
          type       TEXT NOT NULL,
          payload    TEXT,
          created_at TEXT NOT NULL
        ) STRICT;
      `);
      // The export reads a date range across every device; the profile screen
      // and any per-device question read newest-first under one device.
      db.exec('CREATE INDEX IF NOT EXISTS event_created ON event(created_at);');
      db.exec('CREATE INDEX IF NOT EXISTS event_device ON event(device_id, id DESC);');
    },
  },
  {
    version: 5,
    name: 'consent',
    apply(db) {
      /*
       * Plan item 6c. One row per device holding the two answers and when they
       * were last changed.
       *
       * BOTH DEFAULT OFF and the default is the ABSENCE of a row, not a row of
       * zeroes. A device that has never answered and a device that answered no
       * are the same thing to the server (keep nothing), and writing a row for
       * the first would claim a choice nobody made.
       *
       * ONLY THE CURRENT ANSWER IS KEPT. A history of consent changes is a
       * better record and it is also a second thing to delete when somebody
       * asks to be forgotten; the beta's promise is "off means nothing is
       * kept", and an audit trail of when you said no is still something kept.
       * The event log records the change as an event, which is where a
       * question about the sequence belongs.
       */
      db.exec(`
        CREATE TABLE IF NOT EXISTS consent (
          device_id  TEXT PRIMARY KEY,
          photos     INTEGER NOT NULL CHECK (photos IN (0, 1)),
          location   INTEGER NOT NULL CHECK (location IN (0, 1)),
          updated_at TEXT NOT NULL
        ) STRICT;
      `);
    },
  },
  {
    version: 6,
    name: 'the store a scan happened in',
    apply(db) {
      /*
       * Plan item 11b and 11c. The cell is the coarse square the phone was in,
       * never coordinates; `stores.ts` snaps anything it is handed onto a
       * 0.01 degree grid before it reaches this column, so a client that sent
       * six decimal places does not get six decimal places stored.
       *
       * The store is an OpenStreetMap id and the name as OSM had it, copied
       * rather than referenced, because the answer to "which shop was this
       * price in" has to survive OSM renaming or deleting the node.
       */
      addColumnIfMissing(db, 'scan', 'cell', 'TEXT');
      addColumnIfMissing(db, 'scan', 'store_id', 'TEXT');
      addColumnIfMissing(db, 'scan', 'store_name', 'TEXT');
    },
  },
  {
    version: 7,
    name: 'user id, nullable everywhere, and the device link table',
    apply(db) {
      /*
       * Plan item 12. There are no accounts and there is no sign-up screen.
       * The columns go in now anyway, and that is the point of the item: the
       * alternative is adding them on the day accounts ship, to tables that by
       * then hold a beta's worth of rows, in the same change that has to
       * backfill them. Nullable, unread, and unwritten until then.
       *
       * The link table is deliberately empty. One device can belong to one
       * user at a time and one user can have several devices, so the device is
       * the key.
       */
      addColumnIfMissing(db, 'scan', 'user_id', 'TEXT');
      addColumnIfMissing(db, 'scan_rating', 'user_id', 'TEXT');
      addColumnIfMissing(db, 'event', 'user_id', 'TEXT');
      addColumnIfMissing(db, 'consent', 'user_id', 'TEXT');
      db.exec(`
        CREATE TABLE IF NOT EXISTS device_user (
          device_id  TEXT PRIMARY KEY,
          user_id    TEXT NOT NULL,
          linked_at  TEXT NOT NULL
        ) STRICT;
      `);
      db.exec('CREATE INDEX IF NOT EXISTS device_user_user ON device_user(user_id);');
    },
  },
  {
    version: 8,
    name: 'exact location alongside the coarse cell',
    apply(db) {
      /*
       * Founder's word, 2026-09-14: "build everything for collecting
       * EVERYTHING". `cell` (migration 6) is the kilometre grid square,
       * coarse by construction and the only thing `stores.ts` will ever read
       * back. These four columns are the reading it was snapped from: the
       * latitude and longitude the device's own GPS reported, the accuracy
       * the OS attached to that reading, and when it was taken -- kept
       * alongside the cell rather than instead of it, because the cell is
       * still what a shop lookup matches against and the exact fix is what
       * training and answering other shoppers wants.
       *
       * Nullable, like every column in migration 2's complete scan record:
       * written only when location consent is on (default true, see
       * `consent.ts`) and the OS actually granted a position, never a zero
       * standing in for "nobody measured this".
       */
      addColumnIfMissing(db, 'scan', 'exact_lat', 'REAL');
      addColumnIfMissing(db, 'scan', 'exact_lon', 'REAL');
      addColumnIfMissing(db, 'scan', 'exact_accuracy', 'REAL');
      addColumnIfMissing(db, 'scan', 'exact_at', 'TEXT');
    },
  },
  {
    version: 9,
    name: 'grounded results kept per owner, and the two price preferences',
    apply(db) {
      /*
       * THE GROUNDED COLUMNS. Everything about why they exist, and why the
       * retention window is a constant rather than a setting, is in
       * `grounded-record.ts`, which is the only file that reads or writes
       * `grounded_json`. Three columns and not one JSON blob because two of
       * them are read by a sweep that must not parse text to decide anything.
       *
       * `grounded_at` IS THE FETCH TIME AND NOT `scanned_at`, which is the
       * whole reason it is a column of its own next to a table that already
       * records when the person scanned. The two-year clock in Google's terms
       * runs from when we received the Grounded Result, so a scan taken today
       * and re-priced in a year starts a new clock in a year, and reusing
       * `scanned_at` would have expired it on arrival.
       *
       * `grounded_shown` is 0 on every write and 1 only from
       * `markGroundedShown`, which the server calls from the one helper that
       * builds a response carrying a grounded block. It is therefore a record
       * that an answer left the server, and the hour-old reaper reads it to
       * find text no end user was ever shown.
       *
       * NULLABLE, like every column added after the first release. A row
       * written before today has no grounded text, which is exactly what a
       * null says.
       */
      addColumnIfMissing(db, 'scan', 'grounded_json', 'TEXT');
      addColumnIfMissing(db, 'scan', 'grounded_at', 'TEXT');
      addColumnIfMissing(db, 'scan', 'grounded_shown', 'INTEGER');
      /*
       * Both sweeps ask the same question -- which rows still hold text, and
       * how old is it -- on a table that grows with every scan a beta makes.
       * Indexed on the pair they filter on so the daily pass does not read
       * every row a device has ever written to find the handful past their
       * date.
       */
      db.exec('CREATE INDEX IF NOT EXISTS scan_grounded_age ON scan(grounded_shown, grounded_at);');

      /*
       * THE FIRST PER-DEVICE PREFERENCE, AND THEREFORE THE FIRST PREFERENCE
       * STORE. Checked before it was written: `admin.ts` holds `device_person`
       * in a separate people database, and that table answers one question
       * only, which invite link a device came through. It is attribution, not
       * preference, it is read-only to the app, and it lives in a file the app
       * opens read-only. There was no preference store in this repo, so this
       * is one.
       *
       * A TABLE AND NOT TWO MORE COLUMNS ON `scan`. A preference is a fact
       * about a device that outlives any one scan; putting it on the scan row
       * would write today's setting onto a thousand rows and leave "what is it
       * set to now" as a query for the newest row, which is wrong the moment a
       * row fails to write.
       *
       * TEN AND TEN ARE THE DEFAULTS, in the column declarations rather than
       * in a reader, so a row inserted by anything at all gets them. They are
       * percentages: how far under a reference price counts as good, and how
       * far over counts as high.
       */
      db.exec(`
        CREATE TABLE IF NOT EXISTS device_preference (
          device_id      TEXT PRIMARY KEY,
          good_under_pct REAL NOT NULL DEFAULT 10,
          high_over_pct  REAL NOT NULL DEFAULT 10,
          updated_at     TEXT NOT NULL
        ) STRICT;
      `);
    },
  },
  {
    version: 10,
    name: 'what a grounded call cost, recorded rather than estimated',
    apply(db) {
      /*
       * RULE 4, AND THE ONLY PART OF A SCAN NOBODY WAS KEEPING.
       *
       * `model_cost_cents` already exists and is NOT this. That column holds
       * `estimatedCostCents` -- a flat per-tier figure typed into
       * `model-cost.ts` and charged identically whatever the vendor did. It is
       * an estimate of the IDENTIFICATION call and it is not measured.
       *
       * These three are the grounded PRICE search, measured from what Google
       * actually reported: the model that answered, the tokens it billed, and
       * how many searches it ran. Separate columns rather than overwriting the
       * estimate, because a scan makes both calls and collapsing them would
       * lose the ability to say which half costs what -- which is the exact
       * question the flash-lite-versus-flash decision turns on.
       *
       * WHY THIS IS NOT ANALYSIS OF A GROUNDED RESULT: every figure here
       * describes OUR request and OUR bill. A token count is the size of the
       * envelope, not a fact about any Link or Suggestion inside it, and
       * `grounded.ts`'s `provenanceOf` already makes exactly this argument for
       * counting searches. Nothing here can be joined back to content: the
       * text lives in `grounded_json` under its own two-year clock and these
       * columns outlive it on purpose, so a cost history survives the reaper.
       *
       * REAL AND NOT INTEGER for the cents, because one call costs a fraction
       * of one cent -- 0.2238 of a cent on flash-lite for a typical answer --
       * and an integer column would record every scan as costing zero, which
       * is the same class of mistake as D-117 one layer down.
       *
       * Nullable like every column added after the first release. A scan that
       * made no grounded call has no grounded cost, and that is what a null
       * says; a zero would be a measurement.
       */
      addColumnIfMissing(db, 'scan', 'grounded_cost_cents', 'REAL');
      addColumnIfMissing(db, 'scan', 'grounded_model', 'TEXT');
      addColumnIfMissing(db, 'scan', 'grounded_queries', 'INTEGER');
    },
  },
  {
    version: 11,
    name: 'every rating kept, not only the latest',
    apply(db) {
      /*
       * Beta gap item 13, his word 2026-09-17: "all user data should be
       * recorded", and a rating is the one thing here that is the person's own
       * reading of an answer. `scan_rating` (migration 3) has the scan id as its
       * primary key, so a second tap replaced the first and the first was gone
       * for good. That table STAYS, unchanged, as the LATEST rating per scan:
       * every existing reader (`ratingFor`, `ratingCounts`, the profile screen)
       * asks "what is this scan's rating now" and keeps getting the same
       * answer. This is the history beside it, one row per tap, written by
       * `ratings.ts` in the same transaction as the latest.
       *
       * `undone_at` is set, never a delete, when the person taps undo inside
       * the four-second window: the tap happened and the retraction happened,
       * and both are worth knowing. The latest table still loses its row on an
       * undo, which is what undo means to every reader of it.
       *
       * Additive only. Existing latest ratings are copied in as the first
       * history row of their scan so the history is complete from the day it
       * exists; `NOT EXISTS` makes the copy a no-op on a re-run.
       */
      db.exec(`
        CREATE TABLE IF NOT EXISTS scan_rating_history (
          id        INTEGER PRIMARY KEY,
          scan_id   INTEGER NOT NULL,
          device_id TEXT NOT NULL,
          rating    TEXT NOT NULL CHECK (rating IN ('up', 'down')),
          reason    TEXT,
          rated_at  TEXT NOT NULL,
          undone_at TEXT,
          user_id   TEXT
        ) STRICT;
      `);
      db.exec('CREATE INDEX IF NOT EXISTS scan_rating_history_scan ON scan_rating_history(scan_id, id);');
      db.exec('CREATE INDEX IF NOT EXISTS scan_rating_history_device ON scan_rating_history(device_id, rated_at);');
      db.exec(`
        INSERT INTO scan_rating_history (scan_id, device_id, rating, reason, rated_at, user_id)
        SELECT scan_id, device_id, rating, reason, rated_at, user_id FROM scan_rating
        WHERE NOT EXISTS (SELECT 1 FROM scan_rating_history h WHERE h.scan_id = scan_rating.scan_id);
      `);
    },
  },
  {
    version: 12,
    name: 'every Gemini request and response stored whole, and the hidden math check',
    apply(db) {
      /*
       * Beta gap items 12 and 14, Jamin's rule 4 ("we will record EVERYTHING"):
       * until now a scan row kept a derived summary of what Gemini said, so a
       * wrong answer could not be traced to the exact prompt that produced it.
       *
       * One row per Gemini call, linked to the scan and to the model that
       * answered. `request_json` is the body as sent with the image bytes
       * replaced by a stub (hash and size), because the photo itself lives in
       * the photos folder only with consent; `prompt_text` is the exact
       * user-turn prompt; `response_raw` is the whole HTTP reply as received.
       * `input_ref` is the barcode digits or the image reference, which is what
       * a mismatch is marked with.
       *
       * `math_check` is the hidden re-check of Gemini's arithmetic: 'pending'
       * until the background pass has run, then 'ok', 'mismatch', 'partial'
       * (nothing disagreed but the dollar-mode zone was skipped, reasons in
       * `math_mismatches`) or 'unchecked' (the answer carried no math). Nothing here is ever shown to
       * a user. `grounded` marks a call that used Google Search: a mark for the
       * grounded-results terms, never a block (rule 5).
       *
       * `scan_id` is NULL when the scan log dropped its own write; the call is
       * kept anyway. Additive only.
       */
      db.exec(`
        CREATE TABLE IF NOT EXISTS gemini_call (
          id              INTEGER PRIMARY KEY,
          scan_id         INTEGER,
          device_id       TEXT NOT NULL,
          model           TEXT NOT NULL,
          model_family    TEXT NOT NULL,
          model_via       TEXT NOT NULL,
          scan_type       TEXT NOT NULL,
          requested_at    TEXT NOT NULL,
          ms              INTEGER,
          request_json    TEXT NOT NULL,
          system_text     TEXT,
          prompt_text     TEXT NOT NULL,
          input_ref       TEXT,
          thresholds_json TEXT,
          shelf_price_cents INTEGER,
          response_raw    TEXT,
          answer_text     TEXT,
          http_status     INTEGER,
          parse_status    TEXT,
          failure_class   TEXT,
          input_tokens    INTEGER,
          output_tokens   INTEGER,
          search_queries  INTEGER,
          billing_basis   TEXT,
          low_confidence  INTEGER NOT NULL DEFAULT 0,
          grounded        INTEGER NOT NULL DEFAULT 0,
          math_check      TEXT NOT NULL DEFAULT 'pending',
          math_mismatches TEXT,
          math_checked_at TEXT
        ) STRICT;
      `);
      db.exec('CREATE INDEX IF NOT EXISTS gemini_call_scan ON gemini_call(scan_id);');
      db.exec('CREATE INDEX IF NOT EXISTS gemini_call_math ON gemini_call(math_check);');
      db.exec('CREATE INDEX IF NOT EXISTS gemini_call_model ON gemini_call(model, requested_at);');
    },
  },
  {
    version: 13,
    name: 'the good-deal verdict as its own field, and the over-cap mark',
    apply(db) {
      /*
       * Audit rows 20 and 16 and 32 (2026-09-19). Row 20: Jamin wants "whether it
       * was a good deal" saved as data. Until now it was only derivable, from the
       * thresholds plus the zone buried in `gemini_call.answer_text`. Now the scan
       * row carries it as fields: `verdict_zone` is the zone Gemini returned for
       * the shelf price against the user's own lines ('under_your_line', 'middle',
       * 'over_your_line', NULL when there was no shelf price or no verdict), and
       * `verdict_thresholds_json` is the thresholds that were used ({underPct,
       * overPct, source}). Rows before this migration stay NULL: nothing is
       * backfilled, because a backfill would be Shin's own reading of an old
       * answer and not what was recorded that day.
       *
       * Rows 16 and 32: crossing the daily soft spend cap never refuses a scan any
       * more. `over_cap` is 1 on a scan made past the soft cap (or stopped at the
       * hard ceiling), 0 otherwise. Additive only.
       */
      addColumnIfMissing(db, 'scan', 'verdict_zone', 'TEXT');
      addColumnIfMissing(db, 'scan', 'verdict_thresholds_json', 'TEXT');
      addColumnIfMissing(db, 'scan', 'over_cap', 'INTEGER NOT NULL DEFAULT 0');
    },
  },
  {
    version: 14,
    name: 'the demo scan is marked, never counted as a real one',
    apply(db) {
      /*
       * Item 19 (docs/scanner-build-order-2026-09-19.md section 19). A demo
       * scan (`/api/identify/demo`, server.ts) returns a fixed sample answer
       * with no provider call, and it still writes a row (rule 4, "record
       * everything"), but every reader that computes a rate over real scans
       * has to be able to tell it apart. A dedicated column rather than a
       * reused value of `source`: `source` is free text nothing enforces,
       * and a reader that does not know 'demo' is a value it must exclude
       * would silently count it. `is_demo` is a column every existing
       * `SELECT *` already sees.
       */
      addColumnIfMissing(db, 'scan', 'is_demo', 'INTEGER NOT NULL DEFAULT 0');
    },
  },
  {
    version: 15,
    name: 'background enrichment writes beside the shown value',
    apply(db) {
      /*
       * Item 11 (docs/scanner-build-order-2026-09-19.md section 11), ruling 7
       * (docs/decisions.md, "Nine rulings", 2026-09-19): a later, better
       * answer from a background pass (the repeat-scan cache's refresh, item
       * 1) is written HERE, never into verdict_zone/typed_price_cents, which
       * stay exactly what the person was shown. See scans.ts's `enrichScan`.
       */
      addColumnIfMissing(db, 'scan', 'enriched_price_cents', 'INTEGER');
      addColumnIfMissing(db, 'scan', 'enriched_verdict_zone', 'TEXT');
      addColumnIfMissing(db, 'scan', 'enriched_checked_at', 'TEXT');
      addColumnIfMissing(db, 'scan', 'enriched_updated_at', 'TEXT');
    },
  },
  {
    version: 16,
    name: 'the price verifier\'s mark, beside the call it checked',
    apply(db) {
      /*
       * Ruling 3 (docs/decisions.md, "Nine rulings so the competitor-survey
       * build could start", 2026-09-19): identify/src/providers/
       * price-verifier.ts fetches the one cited, allowlisted retailer page
       * (if any) and reports whether it agrees with the price Gemini stated.
       * A CHECK, never a second call, and it never changes what a scan
       * already showed -- this is where its answer is recorded, on the same
       * `gemini_call` row `math_check` already marks, same shape.
       *
       * `price_verify_check` is 'agree', 'mismatch', 'unavailable' (the fetch
       * itself failed, timed out, or returned something unusable) or
       * 'not_verifiable' (no offer was both cited and on the allowlist, or no
       * price could be read off the page) -- the last is the common case and
       * not an error. `price_verify_retailer` and `price_verify_url` name the
       * one page checked; `price_verify_page_cents` is what this file parsed
       * off it, `price_verify_stated_cents` is what Gemini said, and
       * `price_verify_reason` carries the free-text reason for anything short
       * of an agreement. Nothing here is ever shown to a user. Wiring the
       * call itself is app/server.ts's job (see `schedulePriceVerify`).
       * Additive only.
       */
      addColumnIfMissing(db, 'gemini_call', 'price_verify_check', 'TEXT');
      addColumnIfMissing(db, 'gemini_call', 'price_verify_retailer', 'TEXT');
      addColumnIfMissing(db, 'gemini_call', 'price_verify_url', 'TEXT');
      addColumnIfMissing(db, 'gemini_call', 'price_verify_page_cents', 'INTEGER');
      addColumnIfMissing(db, 'gemini_call', 'price_verify_stated_cents', 'INTEGER');
      addColumnIfMissing(db, 'gemini_call', 'price_verify_reason', 'TEXT');
      addColumnIfMissing(db, 'gemini_call', 'price_verify_checked_at', 'TEXT');
    },
  },
  {
    version: 17,
    name: 'the general category Gemini sorted the scan into',
    apply(db) {
      /*
       * Commit 65c2082: the one Gemini scan call now names a general category
       * for the product (`SCAN_CATEGORIES` in identify/src/providers/
       * gemini-scan.ts: grocery, household, personal_care, and so on), and
       * the rule "record everything the user does" wants it kept.
       *
       * A NEW COLUMN AND NOT `category`. `category` already means something
       * else: the five-kind price-engine verdict from `category-map.ts`, and
       * its one reader is `recentCategories`, which feeds the routing prior
       * in catalogue/src/routing.ts. Writing Gemini's fourteen-value list
       * into it would hand that prior votes in a vocabulary it has never
       * heard of, and "grocery" would silently mean two different things in
       * one column depending on the row's date.
       *
       * Nullable, like every column added after the first release. Null on
       * every row written before this, on every scan that did not go through
       * the Gemini call, on a cached answer from before 65c2082, and on any
       * answer where Gemini named nothing or named something off the list.
       * Additive only.
       */
      addColumnIfMissing(db, 'scan', 'scan_category', 'TEXT');
    },
  },
  {
    version: 18,
    name: 'which catalogue-first path answered, and where its range came from',
    apply(db) {
      /*
       * RULINGS.md "Catalogue first; Gemini is a capped fallback, never the
       * identity" (both founders, 2026-09-27), behind SHIN_CATALOGUE_FIRST, and
       * "Record everything the user does". A scan on the new path says which
       * path answered and where the range came from, so the founders can see
       * how often the catalogue alone was enough before deciding the flip.
       *
       *   answer_path       'catalogue_hit', 'not_in_catalogue' or 'text_match'.
       *                     Null on every row from the older paths.
       *   range_source      'shin_prices', 'claude_typical' or 'none'. Null on
       *                     the older paths and on a text_match row. Reading old
       *                     rows (D-231, 2026-10-10): 'gemini_typical' was the
       *                     label for the model's range until that fix, and the
       *                     model has been Claude since 2026-09-28, so a
       *                     'gemini_typical' row scanned on or after that day is
       *                     a Claude answer. Old rows are not rewritten.
       *   range_basis       priceRangeFor's basis: this_product, leaf_category,
       *                     parent_category or none.
       *   range_miss_reason Why no range was given (the ask's reason code, for
       *                     example monthly_cap_reached). Null when one was.
       *   match_lines       POST /api/match-text only: how many lines arrived.
       *   match_candidates  How many candidates were returned (0 to 3).
       *   match_price_read  1 when a shelf price was read off the text, else 0.
       *
       * Nullable, additive only, like every column added after the first release.
       */
      addColumnIfMissing(db, 'scan', 'answer_path', 'TEXT');
      addColumnIfMissing(db, 'scan', 'range_source', 'TEXT');
      addColumnIfMissing(db, 'scan', 'range_basis', 'TEXT');
      addColumnIfMissing(db, 'scan', 'range_miss_reason', 'TEXT');
      addColumnIfMissing(db, 'scan', 'match_lines', 'INTEGER');
      addColumnIfMissing(db, 'scan', 'match_candidates', 'INTEGER');
      addColumnIfMissing(db, 'scan', 'match_price_read', 'INTEGER');
    },
  },
  {
    version: 19,
    name: 'the distribution verdict as shown: basis, confidence, zone, centre and spread',
    apply(db) {
      /*
       * docs/verdict-distribution-design-2026-09-30.md, Server unit: "the scan
       * row records basis, confidence, zone". Kept apart from `verdict_zone`
       * and `verdict_confidence` (migrations 2 and 13), which hold the Gemini
       * path's own vocabulary ('under_your_line', ...); the two never share a
       * column, so no reader sees one word mean two things by row date.
       *
       *   estimate_basis        own_prices, other_size, leaf_category,
       *                         parent_category, brand_markup, claude_typical,
       *                         category_prior or department_prior
       *                         (global_prior on rows before 2026-10-13).
       *   estimate_confidence   high, medium or low.
       *   estimate_zone         great, good, reasonable or bad; null with no shelf price.
       *   estimate_centre_cents the centre shown, whole cents.
       *   estimate_sigma_log    the spread shown, on log price.
       *
       * Build plan G: "Log exactly what was shown, for scoring." Nullable,
       * additive only.
       */
      addColumnIfMissing(db, 'scan', 'estimate_basis', 'TEXT');
      addColumnIfMissing(db, 'scan', 'estimate_confidence', 'TEXT');
      addColumnIfMissing(db, 'scan', 'estimate_zone', 'TEXT');
      addColumnIfMissing(db, 'scan', 'estimate_centre_cents', 'INTEGER');
      addColumnIfMissing(db, 'scan', 'estimate_sigma_log', 'REAL');
    },
  },
  {
    version: 20,
    name: 'shown answers never edited, the shopper\'s own call, picks and consent on each scan, no exact position',
    apply(db) {
      /*
       * docs/price-category-requirements-2026-10-01.md 3.9, 5.1, 5.6; plan
       * docs/price-category-plan-2026-10-02.md Part 6. Additive: new nullable
       * columns, two new tables, and triggers. Nothing existing is dropped,
       * retyped or rewritten; no old row is touched.
       *
       * 5.1, THE SHOPPER'S OWN CALL. great, good, reasonable or bad (the
       * verdict's four words), when it was given, and whether it was given
       * before the verdict was shown (5.8 counts only those). Written once.
       *
       * 5.1, CONSENT ON EACH ROW. The device's photo and location answers at
       * the moment the scan was written, 0 when it had never answered
       * (consent is off by default, migration 5). Written at insert by
       * `recordScan`, never after.
       *
       * 5.1, PICKS. Which product the shopper picked from a list a scan
       * offered. Its own append-only table because one scan can offer a list
       * twice ("not this?" after a pick).
       */
      addColumnIfMissing(db, 'scan', 'shopper_call', "TEXT CHECK (shopper_call IN ('great', 'good', 'reasonable', 'bad'))");
      addColumnIfMissing(db, 'scan', 'shopper_call_at', 'TEXT');
      addColumnIfMissing(db, 'scan', 'shopper_call_before_verdict', 'INTEGER');
      addColumnIfMissing(db, 'scan', 'consent_photos', 'INTEGER');
      addColumnIfMissing(db, 'scan', 'consent_location', 'INTEGER');
      db.exec(`
        CREATE TABLE IF NOT EXISTS scan_pick (
          id          INTEGER PRIMARY KEY,
          scan_id     INTEGER NOT NULL,
          device_id   TEXT NOT NULL,
          picked_code TEXT NOT NULL,
          source      TEXT,
          picked_at   TEXT NOT NULL
        ) STRICT;
      `);
      db.exec('CREATE INDEX IF NOT EXISTS scan_pick_scan ON scan_pick(scan_id);');

      /*
       * 3.9, A BETTER ANSWER GOES BESIDE. When a later request produces a
       * different answer for a scan that already showed one (a second
       * `/api/price` with another shelf price, a Gemini re-run on an attached
       * scan), the new answer is a row here, with what produced it, and the
       * scan row keeps exactly what was shown.
       */
      db.exec(`
        CREATE TABLE IF NOT EXISTS scan_later_answer (
          id          INTEGER PRIMARY KEY,
          scan_id     INTEGER NOT NULL,
          device_id   TEXT,
          via         TEXT NOT NULL,
          answer_json TEXT NOT NULL,
          recorded_at TEXT NOT NULL
        ) STRICT;
      `);
      db.exec('CREATE INDEX IF NOT EXISTS scan_later_answer_scan ON scan_later_answer(scan_id);');

      /*
       * 3.9, THE DATABASE REFUSES THE EDIT. Plan: "Database triggers forbid
       * editing a shown answer." A shown field that holds a value may never
       * take another; a field still NULL may be filled once (a typed row
       * written before its verdict was known, which `/api/price` names later).
       * Writing the same value again is not an edit.
       *
       * NOT in the list, each on purpose: typed_price_cents (the shopper's own
       * input, re-typed on a correction), photo_path and grounded_* (cleared
       * on consent withdrawal and by the retention sweep, which the law and
       * Google's terms require), store and cell (a fact about the visit, filled
       * after the scan), latency and cost, over_cap, corrected_code, user_id,
       * and the enriched_* columns (the beside-columns of migration 15).
       * `outcome` may only move to 'corrected' (a correction marks the scan; it
       * does not rewrite the answer).
       */
      const shown = [
        'query_text', 'resolved_code', 'resolved_label', 'confidence', 'source', 'category', 'scan_category',
        // Not failure_class: our side's classification of a refusal, read only by the defect log, never shown.
        'model_json',
        'verdict_tier', 'verdict_confidence', 'verdict_sellers', 'verdict_zone', 'verdict_thresholds_json',
        'estimate_basis', 'estimate_confidence', 'estimate_zone', 'estimate_centre_cents', 'estimate_sigma_log',
        'answer_path', 'range_source', 'range_basis', 'range_miss_reason', 'match_lines', 'match_candidates', 'match_price_read',
        // Written once by the shopper or at insert, never rewritten.
        'shopper_call', 'shopper_call_at', 'shopper_call_before_verdict', 'consent_photos', 'consent_location',
      ];
      const fixed = ['device_id', 'kind', 'scanned_at', 'is_demo'];
      const when = [
        ...fixed.map((c) => `NEW.${c} IS NOT OLD.${c}`),
        ...shown.map((c) => `(OLD.${c} IS NOT NULL AND NEW.${c} IS NOT OLD.${c})`),
        "(NEW.outcome IS NOT OLD.outcome AND NEW.outcome IS NOT 'corrected')",
      ].join('\n             OR ');
      db.exec(`
        CREATE TRIGGER IF NOT EXISTS scan_shown_answer_immutable
        BEFORE UPDATE ON scan FOR EACH ROW
        WHEN ${when}
        BEGIN
          SELECT RAISE(ABORT, 'shown answer is never edited (requirement 3.9)');
        END;
      `);
      for (const table of ['scan_later_answer', 'scan_pick']) {
        db.exec(`
          CREATE TRIGGER IF NOT EXISTS ${table}_append_only
          BEFORE UPDATE ON ${table} FOR EACH ROW
          BEGIN
            SELECT RAISE(ABORT, 'a stored shown answer, later answer or pick is never edited (requirement 3.9)');
          END;
        `);
      }

      /*
       * 5.6, NO EXACT POSITION, BY CONSTRUCTION. Migration 8's four columns stay
       * (additive only) and the database now refuses any value in them, on
       * insert and on any update that would write a new one. An old row that
       * already holds a value is not rewritten here and does not block other
       * updates to that row. The event log refuses a payload carrying a key
       * that names a position; `recordEvent` scrubs before it gets here, so
       * this firing means a writer went around it.
       */
      const exact = ['exact_lat', 'exact_lon', 'exact_accuracy', 'exact_at'];
      db.exec(`
        CREATE TRIGGER IF NOT EXISTS scan_no_exact_position_insert
        BEFORE INSERT ON scan FOR EACH ROW
        WHEN ${exact.map((c) => `NEW.${c} IS NOT NULL`).join(' OR ')}
        BEGIN
          SELECT RAISE(ABORT, 'an exact position is never stored (requirement 5.6)');
        END;
      `);
      db.exec(`
        CREATE TRIGGER IF NOT EXISTS scan_no_exact_position_update
        BEFORE UPDATE ON scan FOR EACH ROW
        WHEN ${exact.map((c) => `(NEW.${c} IS NOT NULL AND NEW.${c} IS NOT OLD.${c})`).join(' OR ')}
        BEGIN
          SELECT RAISE(ABORT, 'an exact position is never stored (requirement 5.6)');
        END;
      `);
      const keyList = POSITION_KEYS.map((k) => `'${k}'`).join(', ');
      const hasPositionKey = `NEW.payload IS NOT NULL AND json_valid(NEW.payload) AND EXISTS (
            SELECT 1 FROM json_tree(NEW.payload)
             WHERE typeof(key) = 'text'
               AND replace(replace(replace(lower(key), '_', ''), '-', ''), ' ', '') IN (${keyList}))`;
      db.exec(`
        CREATE TRIGGER IF NOT EXISTS event_no_exact_position_insert
        BEFORE INSERT ON event FOR EACH ROW
        WHEN ${hasPositionKey}
        BEGIN
          SELECT RAISE(ABORT, 'an exact position is never stored (requirement 5.6)');
        END;
      `);
      db.exec(`
        CREATE TRIGGER IF NOT EXISTS event_no_exact_position_update
        BEFORE UPDATE OF payload ON event FOR EACH ROW
        WHEN NEW.payload IS NOT OLD.payload AND ${hasPositionKey}
        BEGIN
          SELECT RAISE(ABORT, 'an exact position is never stored (requirement 5.6)');
        END;
      `);
    },
  },
  {
    version: 21,
    name: 'a row past its retention period may have its device id removed, and nothing else',
    apply(db) {
      /*
       * Jamin's App Store list, 2026-11-05, item 8: after 24 months a scan keeps its answer and loses
       * its device id (src/retention.ts). Migration 20's triggers refuse every edit to those rows, as
       * they should. These are the same triggers with one exception: the id may become `removed:...`.
       * Any other edit, and any other value for the id, is still refused.
       */
      const row = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = 'scan_shown_answer_immutable'").get() as { sql: string } | undefined;
      if (row) {
        const fixed = 'NEW.device_id IS NOT OLD.device_id';
        if (!row.sql.includes(fixed)) throw new Error('migration 21: scan_shown_answer_immutable has changed shape');
        db.exec('DROP TRIGGER scan_shown_answer_immutable');
        db.exec(row.sql.replace(fixed, "(NEW.device_id IS NOT OLD.device_id AND NEW.device_id NOT LIKE 'removed:%')"));
      }
      const appendOnly: Record<string, readonly string[]> = {
        scan_pick: ['id', 'scan_id', 'picked_code', 'source', 'picked_at'],
        scan_later_answer: ['id', 'scan_id', 'via', 'answer_json', 'recorded_at'],
      };
      for (const [table, columns] of Object.entries(appendOnly)) {
        const when = [
          ...columns.map((c) => `NEW.${c} IS NOT OLD.${c}`),
          "(NEW.device_id IS NOT OLD.device_id AND NEW.device_id NOT LIKE 'removed:%')",
        ].join(' OR ');
        db.exec(`DROP TRIGGER IF EXISTS ${table}_append_only`);
        db.exec(`
          CREATE TRIGGER ${table}_append_only
          BEFORE UPDATE ON ${table} FOR EACH ROW
          WHEN ${when}
          BEGIN
            SELECT RAISE(ABORT, 'a stored shown answer, later answer or pick is never edited (requirement 3.9)');
          END;
        `);
      }
    },
  },
  {
    version: 22,
    name: 'a pick records whether the product was offered and the network it came from, and an offer table says what a device was offered',
    apply(db) {
      /*
       * Security finding F3 (2026-11-16): two free phones could rename an unknown barcode by posting a pick for
       * any catalogue code. A pick now counts toward a learned link only when the code was one of the matches
       * the server offered that device (`scan_offer`, written by /api/search and /api/match-text), and the link
       * needs 3 devices from 2 networks (`net_hash`: a salted hash of the IPv4 /24 or IPv6 /48, never the
       * address). Both columns are NULL on a pick made before this, and such a pick counts for nothing.
       * Neither column is in migration 21's append-only list; the retention sweep sets `net_hash` to NULL with
       * the device id.
       */
      addColumnIfMissing(db, 'scan_pick', 'offered', 'INTEGER');
      addColumnIfMissing(db, 'scan_pick', 'net_hash', 'TEXT');
      db.exec(`
        CREATE TABLE IF NOT EXISTS scan_offer (
          id         INTEGER PRIMARY KEY,
          device_id  TEXT NOT NULL,
          code_key   TEXT NOT NULL,
          offered_at TEXT NOT NULL
        ) STRICT;
        CREATE INDEX IF NOT EXISTS scan_offer_device ON scan_offer(device_id, code_key);
        CREATE INDEX IF NOT EXISTS scan_offer_at ON scan_offer(offered_at);
      `);
    },
  },
  {
    version: 23,
    name: 'a scan records the market its answer was shaped for (country and currency), so the miss and wrong-range rates can be split by market',
    apply(db) {
      /*
       * Before this the request resolved the market, shaped the answer for it, and threw it away, so the scan log
       * could not say which market a no-result or a wrong range came from. Both columns are nullable: NULL on every
       * row written before this and on any scan whose request resolved no market. NULL means unknown, never CA.
       */
      addColumnIfMissing(db, 'scan', 'country', 'TEXT');
      addColumnIfMissing(db, 'scan', 'currency', 'TEXT');
    },
  },
  {
    version: 24,
    name: 'a scan records the shadow cross-border price range the estimate computed (D-280 probe C), never shown',
    apply(db) {
      /* JSON text of price/src/estimate.ts EstimateTrace.crossBorder; NULL when there was none and on every older scan. */
      addColumnIfMissing(db, 'scan', 'estimate_cross_border', 'TEXT');
    },
  },
  {
    version: 25,
    name: 'consent keeps two optional choices with their times: help improve Pexi, and typed text to Claude (legal review A G1 to G3)',
    apply(db) {
      /*
       * 2026-11-26. Apple 5.1.1(ii) and 5.1.2(i), Quebec P-39.1 s.14: what the service does not need to answer a
       * scan is its own choice, off until the shopper says yes, withdrawable any time. NULL is "never asked"
       * and reads as no on the server. `improve` gates usage recording beyond the answer (the event table);
       * `ai_text` gates a typed search going to Anthropic's Claude. Each carries the time it was last set.
       */
      addColumnIfMissing(db, 'consent', 'improve', 'INTEGER CHECK (improve IN (0, 1))');
      addColumnIfMissing(db, 'consent', 'improve_at', 'TEXT');
      addColumnIfMissing(db, 'consent', 'ai_text', 'INTEGER CHECK (ai_text IN (0, 1))');
      addColumnIfMissing(db, 'consent', 'ai_text_at', 'TEXT');
    },
  },
  {
    version: 26,
    name: 'referrals: one invite code per phone, who used whose code, and the free scans each has left (gap 104)',
    apply(db) {
      /* 2026-12-04, Aurik: "referrals get free scan". src/referral.ts reads and writes these three. */
      db.exec(`CREATE TABLE IF NOT EXISTS referral_code (
        device_id  TEXT PRIMARY KEY,
        code       TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL
      )`);
      db.exec(`CREATE TABLE IF NOT EXISTS referral (
        invitee    TEXT PRIMARY KEY,
        referrer   TEXT NOT NULL,
        rewarded   INTEGER NOT NULL CHECK (rewarded IN (0, 1)),
        created_at TEXT NOT NULL
      )`);
      db.exec('CREATE INDEX IF NOT EXISTS referral_by_referrer ON referral(referrer)');
      db.exec(`CREATE TABLE IF NOT EXISTS referral_credit (
        device_id  TEXT PRIMARY KEY,
        credits    INTEGER NOT NULL DEFAULT 0 CHECK (credits >= 0)
      )`);
    },
  },
  {
    version: 27,
    name: 'referrals: each free scan spent, so one spent on a lookup that never answered comes back (gap 104)',
    apply(db) {
      /* 2026-12-05. src/referral.ts settleSpends pairs each spend with the counted scan that followed it. */
      db.exec(`CREATE TABLE IF NOT EXISTS referral_spend (
        id         INTEGER PRIMARY KEY,
        device_id  TEXT NOT NULL,
        spent_at   TEXT NOT NULL,
        settled    INTEGER NOT NULL DEFAULT 0 CHECK (settled IN (0, 1)),
        scan_id    INTEGER
      )`);
      db.exec('CREATE INDEX IF NOT EXISTS referral_spend_open ON referral_spend(device_id, settled)');
    },
  },
];

/**
 * JSON keys that name an exact position, lowercased with `_`, `-` and spaces
 * removed (so `exact_lat`, `Lat` and `located-at` all match). Shared by the
 * event trigger above and `scrubPosition` in events.ts, so the database and
 * the code refuse the same list. `location` is NOT here: the consent event's
 * own `location: true` is the shopper's answer, not a place.
 */
export const POSITION_KEYS: readonly string[] = [
  'lat', 'lng', 'lon', 'long', 'latitude', 'longitude', 'accuracy', 'altitude', 'altitudeaccuracy', 'heading',
  'coords', 'coordinates', 'gps', 'geo', 'geolocation', 'position',
  'exactlat', 'exactlon', 'exactlng', 'exactaccuracy', 'exactat', 'locatedat',
];

/** What `schema_version` says this database is at. 0 means nothing has run. */
export function schemaVersion(db: DatabaseSync): number {
  db.exec(VERSION_DDL);
  const row = db.prepare('SELECT MAX(version) AS v FROM schema_version').get() as unknown as
    | { v: number | null }
    | undefined;
  return Number(row?.v ?? 0);
}

export interface MigrationResult {
  readonly from: number;
  readonly to: number;
  /** The names of the migrations this call ran, in order. Empty is the normal case. */
  readonly applied: readonly string[];
}

/**
 * Runs every migration above the database's current version, in order.
 *
 * ONE TRANSACTION PER MIGRATION, not one for the batch. SQLite's DDL is
 * transactional, so a migration that throws half way through leaves nothing
 * behind and does not record its version; the next start tries it again. A
 * single transaction around all of them would mean one bad migration rolls
 * back six good ones on every start, forever.
 *
 * THROWS. This is the one thing in the scan-log path that is allowed to,
 * because a database whose shape is unknown is not something to write scans
 * into and hope. `openScanStore` catches it, nulls the handle and counts every
 * later write as a drop, which is the contract it already keeps for a file it
 * could not open at all.
 */
export function runMigrations(
  db: DatabaseSync,
  migrations: readonly Migration[] = SCAN_MIGRATIONS,
  now: Date = new Date(),
): MigrationResult {
  const from = schemaVersion(db);
  const pending = [...migrations].filter((m) => m.version > from).sort((a, b) => a.version - b.version);
  const applied: string[] = [];
  for (const migration of pending) {
    db.exec('BEGIN IMMEDIATE');
    try {
      migration.apply(db);
      db.prepare('INSERT INTO schema_version (version, name, applied_at) VALUES (?, ?, ?)').run(
        migration.version,
        migration.name,
        now.toISOString(),
      );
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* Already rolled back by the failure itself. Nothing to add. */
      }
      throw err;
    }
    applied.push(migration.name);
  }
  return { from, to: schemaVersion(db), applied };
}
