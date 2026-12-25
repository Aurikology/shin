/**
 * A general price range from Shin's own stored prices. Pure math: no network,
 * no model call, no write.
 *
 * The founders, 2026-09-27: "identify if it is in our catalogue, catalogue has
 * a bunch of categories and a general price range for those categories, use
 * pure math instead of calling apis to generate an avg price range".
 *
 * The ladder, stopping at the first step with enough evidence:
 *
 *   this_product     the product's own recent prices, one per shop.
 *   leaf_category    unit prices of other priced products in the product's
 *                    leaf category, scaled back to this product's size.
 *   parent_category  the same, one step up the category path. Never the
 *                    grandparent (RULINGS, "Product identity and catalogue
 *                    matching": leaf, then parent, never grandparent). The
 *                    parent is the nearest tag in the path that is an ANCESTOR
 *                    of the leaf in the taxonomy (B2, docs/category-safeguards-
 *                    2026-10-08.md), not whichever tag sits before it. With no
 *                    taxonomy the old position rule runs and the step says so:
 *                    `flag: 'parent_unchecked'`. Never silent.
 *   none            with a reason, so the caller can go to the capped model.
 *
 * WHAT THIS READS, AND WHAT IT DOES NOT. Only `observation` in the price
 * database and `product` in the catalogue, both through handles the caller
 * passes in (open them read-only). `observation` has no moderation or source
 * column: its rows are crawled seller pages plus Open Prices crowd receipts
 * (seller 'openprices', photographed with a proof), and it holds no
 * shopper-typed prices at all. Those live in `price/data/corrections.db` and in
 * `app/data/user-catalogue.db` (`user_observation`, trusted = 0), and this file
 * reads neither, so unmoderated typed prices cannot reach a range.
 *
 * MONEY. Every stored amount stays integer cents. The only division is the size
 * scaling on the category steps, and it is rounded once, at the end, to whole
 * cents. Unit prices are ordered by cross-multiplication, not by dividing.
 *
 * PERCENTILES are nearest-rank (the same rule as `spine/src/money.ts`), because
 * every low, median and high on the own-product step is then a price some shop
 * actually charged, never an interpolated one. The one exception is the floor:
 *
 * NEVER ONE PRICE (requirement 3.4, "Every answer is a range"). Shops that agree
 * on a price say what those shops charge, not what the next one will. A range
 * narrower than the item's category spread (leaf, else parent; a pool the width
 * flag calls too wide sets no floor) or than MIN_RANGE_RATIO is widened around
 * its median to that width, the shops' own low and high kept inside, and says
 * so in `widened`. Then its ends are no longer prices a shop charged.
 *
 * ONE DEPARTMENT (requirement 3.3, "Never pool prices across unrelated
 * categories"). A category step reads only products in the item's department
 * (the catalogue row's `source`, catalogue/src/placement.ts); a product with no
 * known department stays in. The item's department is its own row's, else the
 * one department under its deepest priced tag. Unknown, a pool spanning two
 * departments is refused: `mixed_departments`.
 */

import { getHeapStatistics } from 'node:v8';
import type { DatabaseSync } from 'node:sqlite';
import { statSync } from 'node:fs';
import { ageDays, isFutureDated, ratio } from '../../spine/src/money.ts';
import { parseQuantity, toComparison, type ComparisonQuantity, type ComparisonLabel } from '../../catalogue/src/units.ts';
import type { Taxonomy } from '../../catalogue/src/category-taxonomy.ts';
import { departmentOfRow, NO_DEPARTMENT } from '../../catalogue/src/placement.ts';
// width-flag.ts imports nearestRankIndex from this file; both are function declarations, so the cycle is safe.
import { flagWide } from './width-flag.ts';
import { standingRows } from './standing.ts';
import { readPacks, rowSize } from './pack-size.ts';
import { breathe } from '../../catalogue/src/breathe.ts';
import { isExcludedSeller, licensedOnlySql } from '../../catalogue/src/source-rights.ts';

/* ------------------------------------------------------------ thresholds */

/**
 * How far back a price still counts. One quarter: long enough to span several
 * crawl passes and a flyer cycle, short enough that a price from before the
 * last shelf re-price is not quoted as today's.
 */
export const WINDOW_DAYS = 90;

/**
 * D-267 A9: the age a price is read at when its source gave no date and the row carries only the day it
 * was loaded (`seen_on_unknown = 1`). Just over a year: older than any price still called recent (estimate.ts
 * OLD_DAYS), so it is weighted like an old price, never counted as fresh, and never sets "Certain". A load
 * day further back than this is older still and is read as that.
 */
export const UNKNOWN_AGE_DAYS = 366;

/** The age a row is read at: its own, or for a row dated only by its load day at least UNKNOWN_AGE_DAYS. */
export function readAge(age: number, seenOnUnknown: unknown): number {
  return seenOnUnknown === 1 ? Math.max(age, UNKNOWN_AGE_DAYS) : age;
}

/**
 * Own-product step: at least 3 shops, one latest price each. Two numbers are a
 * pair, not a range, and a single chain crawled daily must not be able to pass
 * this alone, which is why the count is of shops and never of rows.
 */
export const MIN_OWN_SHOPS = 3;

/**
 * Category steps: at least 5 priced products. At 5, nearest-rank puts the 25th
 * and 75th percentiles on the 2nd and 4th values, so one outlier product at
 * either end can never set the low or the high. At 4 it would.
 */
export const MIN_CATEGORY_PRODUCTS = 5;

/**
 * 3.4: the verdict's floor under every spread, 0.05 on log price (estimate.ts
 * MIN_SIGMA, design "Spread"; not imported, because estimate.ts imports this
 * file). A test holds the two equal.
 */
export const MIN_RANGE_SIGMA = 0.05;
/** The standard normal's 75th percentile: the quartiles sit this many sigmas from the middle. */
const Z75 = 0.6744897501960817;
/** The narrowest range, high over low: the floor read at the quartiles this file reports, about 1.07x. */
export const MIN_RANGE_RATIO = Math.exp(2 * Z75 * MIN_RANGE_SIGMA);

/* ----------------------------------------------------------------- types */

export interface RangeInput {
  /** Canonical barcode, when known. */
  readonly barcode?: string | null;
  readonly name?: string | null;
  readonly brand?: string | null;
  /** The size as printed, e.g. "500 g" or "6 x 355 ml". */
  readonly size?: string | null;
  /** Deepest category tag, e.g. "en:peanut-butters". */
  readonly leafCategory?: string | null;
  /** Broad to specific, the catalogue's own `category_path` order. */
  readonly categoryPath?: readonly string[] | null;
  /** ISO date the range is for. Prices after it are ignored. */
  readonly asOf: string;
  /** Only prices in this currency are used. Default 'CAD'. */
  readonly currency?: string;
  /** Override WINDOW_DAYS. */
  readonly windowDays?: number;
}

export interface RangeSources {
  /** The price database (`observation` table). Open it read-only. */
  readonly prices: DatabaseSync;
  /** The catalogue (`product` table). Optional: without it only the own-product step can run. */
  readonly catalogue?: DatabaseSync | null;
  /**
   * The category taxonomy the parent rung is read from. Absent or null: the tag
   * before the leaf is used as before, and the step records `parent_unchecked`.
   */
  readonly taxonomy?: Taxonomy | null;
}

export type RangeBasis = 'this_product' | 'leaf_category' | 'parent_category' | 'none';

/** What each step of the ladder found, in order, so a caller can see why it stopped where it did. */
export interface RangeStep {
  readonly basis: Exclude<RangeBasis, 'none'>;
  /** The category tag the step used; null on the own-product step. */
  readonly category: string | null;
  readonly n: number;
  /** `mixed_departments` (3.3): the item's department is unknown and the pool spans two, so it is refused. */
  readonly outcome: 'used' | 'too_few' | 'no_barcode' | 'no_category' | 'no_size' | 'mixed_departments';
  /** `parent_unchecked`: this parent was taken by position and never checked against a taxonomy. */
  readonly flag?: 'parent_unchecked';
}

interface RangeCommon {
  readonly lowCents: number;
  readonly highCents: number;
  readonly medianCents: number;
  /** Shops on the own-product step, products on a category step. */
  readonly n: number;
  /** Distinct `seller` values behind the points (Open Prices counts as one). */
  readonly sellers: number;
  readonly oldest: string;
  readonly newest: string;
  /** high / low, two decimals. 1 means every point agreed. */
  readonly spread: number;
  readonly currency: string;
  readonly windowDays: number;
  readonly tried: readonly RangeStep[];
  /**
   * 3.4: null when the range is the prices as found; otherwise it was narrower
   * than the floor and was widened around its median to `category_spread` (the
   * item's category's own spread) or `minimum` (MIN_RANGE_RATIO).
   */
  readonly widened: 'category_spread' | 'minimum' | null;
}

export interface RangeThisProduct extends RangeCommon {
  readonly basis: 'this_product';
}

export interface RangeCategory extends RangeCommon {
  readonly basis: 'leaf_category' | 'parent_category';
  readonly category: string;
  /** The category's unit prices at the 25th and 75th percentile, whole cents per `label`. */
  readonly unit: { readonly label: ComparisonLabel; readonly lowCents: number; readonly highCents: number };
  /** The size the range was scaled to, as given. */
  readonly scaledTo: { readonly value: number; readonly unit: string };
  /**
   * D-233: the width flag (width-flag.ts) calls this pool too wide to mean
   * anything. The range is still computed, so the math stays testable, but a
   * caller pricing an item with no price of its own must not show it, centre,
   * range or zone (app/src/catalogue-first.ts sets it aside and goes to Claude).
   */
  readonly wide: boolean;
}

export type NoneReason = 'no_barcode_and_no_category' | 'size_unknown' | 'too_few_prices';

export interface RangeNone {
  readonly basis: 'none';
  readonly reason: NoneReason;
  /** Largest n any step reached. */
  readonly n: number;
  readonly spread: null;
  readonly tried: readonly RangeStep[];
}

export type RangeResult = RangeThisProduct | RangeCategory | RangeNone;

/* ------------------------------------------------------------ percentiles */

/**
 * Zero-based index of the nearest-rank percentile `p` (0 to 100) in a sorted
 * list of `n`. Integer arithmetic only.
 */
export function nearestRankIndex(n: number, p: number): number {
  if (n <= 0) throw new Error('percentile of empty set');
  return Math.max(1, Math.floor((p * n + 99) / 100)) - 1;
}

/** 25th, 50th and 75th nearest-rank percentiles of integer cents. */
export function quartiles(values: readonly number[]): { low: number; median: number; high: number } {
  const s = [...values].sort((a, b) => a - b);
  return {
    low: s[nearestRankIndex(s.length, 25)]!,
    median: s[nearestRankIndex(s.length, 50)]!,
    high: s[nearestRankIndex(s.length, 75)]!,
  };
}

/**
 * 3.4: low and high at least `ratio` apart, widened around `median` when they
 * are not. The shops' own ends stay inside; the low rounds down and the high up,
 * so rounding never takes the range back under the floor.
 */
export function atLeastWidth(
  low: number,
  median: number,
  high: number,
  floors: readonly { readonly ratio: number; readonly why: 'category_spread' | 'minimum' }[],
): { lowCents: number; highCents: number; widened: 'category_spread' | 'minimum' | null } {
  const floor = floors.reduce((a, b) => (b.ratio > a.ratio ? b : a));
  if (high > low && high >= low * floor.ratio) return { lowCents: low, highCents: high, widened: null };
  const half = Math.sqrt(floor.ratio);
  const lowCents = Math.max(1, Math.min(low, Math.floor(median / half)));
  let highCents = Math.max(high, Math.ceil(median * half));
  if (highCents < lowCents * floor.ratio) highCents = Math.ceil(lowCents * floor.ratio);
  if (highCents <= lowCents) highCents = lowCents + 1;
  return { lowCents, highCents, widened: floor.why };
}

/* ---------------------------------------------------------- departments */

/** A catalogue `source`'s department, null when it names none. */
export function departmentOf(source: string | null | undefined, rowDepartment?: string | null): string | null {
  if (!source) return null;
  const d = departmentOfRow(source, rowDepartment);
  return d === NO_DEPARTMENT ? null : d;
}

/**
 * The department of an item with no catalogue row of its own: walking its path
 * from the deepest tag up, the first tag with any product of known department
 * names it if they all agree, and leaves it unknown if they do not.
 */
function departmentFromPath(departments: Pools['departments'], path: readonly string[]): string | null {
  for (let i = path.length - 1; i >= 0; i -= 1) {
    const found = departments.get(path[i]!);
    if (found) return found.size === 1 ? [...found][0]! : null;
  }
  return null;
}

/* ---------------------------------------------------------------- codes */

/** Leading zeros stripped: the key two spellings of one barcode share. */
function codeKey(code: string): string {
  const d = code.trim();
  if (!/^\d+$/.test(d)) return d;
  return d.replace(/^0+/, '') || d;
}

/** Every spelling a code may be stored under: as given, bare, 8, 12, 13, 14 digits. */
function spellings(code: string): string[] {
  const d = code.trim();
  if (!/^\d+$/.test(d)) return [d];
  const bare = codeKey(d);
  const out = [d, bare, bare.padStart(12, '0'), bare.padStart(13, '0'), bare.padStart(14, '0')];
  if (bare.length <= 8) out.push(bare.padStart(8, '0'));
  return [...new Set(out)];
}

/* ---------------------------------------------------------------- faults */

/*
 * A BAD ROW NEVER REACHES THE SHOPPER, BUT IT IS NEVER SILENT EITHER.
 *
 * range.ts runs in front of a shopper, so a value it cannot read (a link that is not a URL, a
 * date that is not a date, a category path that is not JSON) must not throw or change the
 * answer. Each such value is counted by kind and logged once as `[range-fault] <kind> <detail>`;
 * `rangeFaults()` is what `/api/health` shows. A repeat of the same value counts every time but
 * logs once, because one bad row in a big category is read on every request. Same shape as the
 * `[category-fault]` lines of app/src/category-guard.ts.
 */
const faultCounts: Record<string, number> = {};
const faultLogged = new Set<string>();

function warnRangeFault(kind: string, detail: string): void {
  faultCounts[kind] = (faultCounts[kind] ?? 0) + 1;
  const line = `[range-fault] ${kind} ${detail.slice(0, 200)}`;
  if (faultLogged.has(line)) return;
  if (faultLogged.size >= 1000) faultLogged.clear();
  faultLogged.add(line);
  console.warn(line);
}

/** Unreadable values met since start, by kind. Empty means none, not "not checked". */
export function rangeFaults(): Record<string, number> {
  return { ...faultCounts };
}

/** TEST ONLY: forget the counts and the lines already logged. */
export function resetRangeFaultsForTests(): void {
  for (const k of Object.keys(faultCounts)) delete faultCounts[k];
  faultLogged.clear();
}

/* --------------------------------------------------------------- prices */

interface Obs {
  readonly key: string;
  readonly seller: string;
  readonly shop: string;
  readonly cents: number;
  readonly seenOn: string;
  /** Seen while the shop listed it out of stock (`in_stock = 0`): still a real price (D-267 A4). */
  readonly outOfStock: boolean;
  /** The shop's own size for the row (pack-size.ts `rowSize`), or null. */
  readonly size: ComparisonQuantity | null;
  readonly sizeText: string | null;
}

/** Hosts reserved for documentation and tests: a row linking there came from a test double. */
function reservedHost(url: string | null): boolean {
  if (!url) return false;
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch (err) {
    // Kept, as before: a link we cannot read cannot be shown to come from a test double.
    warnRangeFault('unparseable_url', `${url} (${err instanceof Error ? err.message : String(err)})`);
    return false;
  }
  return /(^|\.)example\.(com|net|org)$/.test(host) || /\.(example|test|invalid|localhost)$/.test(host) || host === 'localhost';
}

/**
 * `reservedHost`, asked once per host and not once per link: a daily load has a new link on every row and a few hosts. A
 * link that is not plainly http(s)://host/ is asked about whole, as before.
 */
export function perHost(reserved: (url: string | null) => boolean): (url: string | null) => boolean {
  const held = new Map<string, boolean>();
  return (url) => {
    const host = url === null ? undefined : /^https?:\/\/[a-z0-9.-]+(?=\/|$)/.exec(url)?.[0];
    if (host === undefined) return reserved(url);
    let got = held.get(host);
    if (got === undefined) {
      if (!URL.canParse(host)) return reserved(url);
      got = reserved(host);
      held.set(host, got);
    }
    return got;
  };
}

/** `seller|place` with the place lower-cased and trimmed, worked out once per pair: millions of rows name a few thousand shops. */
export function shopNamer(): (seller: string, place: unknown) => string {
  const held = new Map<string, Map<unknown, string>>();
  return (seller, place) => {
    let places = held.get(seller);
    if (!places) held.set(seller, (places = new Map()));
    let shop = places.get(place);
    if (shop === undefined) places.set(place, (shop = `${seller}|${String(place).toLowerCase().trim()}`));
    return shop;
  };
}

/**
 * Joined, regular-price rows in the window and currency. Sale prices are left
 * out (requirement 3.6): the question is what the thing normally costs, and a
 * sale price would drag the low end below any shelf's regular tag. A sale is
 * the source's own mark, the rule estimate.ts reads: kind 'promotional', or
 * is_sale = 1 (a sale tag or a printed "was" price). A printout row (one read
 * off a store printout, `capture_tile_id` set) counts only when its price was
 * verified, and never as the item's own price (`own`), as in estimate.ts.
 */
function readObservations(db: DatabaseSync, codes: readonly string[] | null, currency: string, asOf: string, windowDays: number): Obs[] {
  const out: Obs[] = [];
  finish(observationSteps(db, codes, currency, asOf, windowDays, (o) => out.push(o)));
  return out;
}

/** The same read, stopping every STEP_ROWS rows so a whole-currency read can let other requests run (readPoolsAside). */
function* observationSteps(db: DatabaseSync, codes: readonly string[] | null, currency: string, asOf: string, windowDays: number, take: (o: Obs) => void): Generator<void, void> {
  const where = codes === null ? 'code IS NOT NULL' : `code IN (${codes.map(() => '?').join(',')})`;
  // A price file older than the printout and sale columns reads them as absent.
  const have = new Set((db.prepare('PRAGMA table_info(observation)').all() as { name: string }[]).map((c) => c.name));
  const col = (name: string) => (have.has(name) ? name : `NULL AS ${name}`);
  // A product's own rows carry their shop size (pack-size.ts); the category pools never read it.
  const own = codes !== null;
  const columns = `code, seller, region, store_name, store_osm, price_cents, seen_on, url, ${col('is_sale')}, ${col('capture_tile_id')},
            ${col('price_verified')}, ${col('in_stock')}, ${col('seen_on_unknown')}${own ? `, ${col('seller_name')}, ${col('parsed_size')}` : ''}`;
  const all = (): Iterable<unknown[]> => {
    const read = db.prepare(`SELECT ${columns} FROM observation WHERE ${where} AND kind = 'regular' AND currency = ?`);
    read.setReturnArrays(true); // lists cost under half of what objects do
    return read.iterate(...(codes ?? []), currency) as unknown as Iterable<unknown[]>;
  };
  // A whole currency is read off the list of rows that can still matter, where there is one (standing.ts).
  const rows = (own ? null : standingRows(db, columns, currency, asOf, `AND ${where} AND kind = 'regular'`)) ?? all();
  const reserved = perHost(reservedHost);
  const shopOf = shopNamer();
  /** A day's age, null for one that is ahead: a table of millions of rows holds a few hundred days. */
  const ages = new Map<string, number | null>();
  // One row at a time, and one copy of each repeated text (the estimate's readRows does the same, and says why).
  const texts = new Map<string, string>();
  const one = (s: string): string => {
    const have = texts.get(s);
    if (have !== undefined) return have;
    texts.set(s, s);
    return s;
  };
  let seenRows = 0;
  for (const [code, seller, region, storeName, storeOsm, cents, seen, url, isSale, tile, verified, inStock, seenOnUnknown, sellerName, parsedSize] of rows) {
    if (++seenRows % STEP_ROWS === 0) yield;
    if (isSale === 1) continue;
    if (tile !== null && (own || verified !== 1)) continue;
    if (typeof cents !== 'number' || !Number.isInteger(cents) || cents <= 0) continue;
    if (typeof seen !== 'string' || typeof code !== 'string' || typeof seller !== 'string') continue;
    if (isExcludedSeller(seller)) continue; // the kill switch (source-rights.ts)
    if (reserved(typeof url === 'string' ? url : null)) continue;
    let age = ages.get(seen);
    if (age === undefined) {
      // isFutureDated reads a date it cannot parse as future-dated, so this row would be dropped
      // without a word; say so first. The price is still not used.
      if (Number.isNaN(Date.parse(seen))) {
        warnRangeFault('unparseable_seen_on', `${code} ${seen}`);
        continue;
      }
      try {
        age = isFutureDated(seen, asOf) ? null : ageDays(seen, asOf);
      } catch (err) {
        warnRangeFault('unparseable_as_of', `${asOf} (${err instanceof Error ? err.message : String(err)})`);
        continue;
      }
      ages.set(seen, age);
    }
    if (age === null || readAge(age, seenOnUnknown) > windowDays) continue;
    // The shop, not the publisher: Open Prices publishes many shops under one seller string.
    const sized = own ? rowSize(typeof parsedSize === 'string' ? parsedSize : null, typeof sellerName === 'string' ? sellerName : null) : null;
    take({
      key: one(codeKey(code)),
      seller: one(seller),
      shop: shopOf(seller, storeOsm ?? storeName ?? region ?? ''),
      cents,
      seenOn: one(seen),
      outOfStock: inStock === 0,
      size: sized?.q ?? null,
      sizeText: sized?.text ?? null,
    });
  }
}

/**
 * The file behind a handle, stamped by size and time of the file and its write-ahead log: 'none' for
 * no handle, null for one with no file (`:memory:`, every test fixture), which is never cached.
 */
export function fileStamp(db: DatabaseSync | null | undefined): string | null {
  if (!db) return 'none';
  // A closed handle is never cached (location() would throw); a missing file is an answer, not an error.
  if (!db.isOpen) return null;
  const file = db.location();
  if (!file) return null;
  const main = statSync(file, { throwIfNoEntry: false });
  if (!main) return null;
  const w = statSync(`${file}-wal`, { throwIfNoEntry: false });
  // An empty log holds nothing: the first read creates one, and must not count as a change.
  const wal = !w || w.size === 0 ? '-' : `${w.size}:${w.mtimeMs}`;
  return `${file}|${main.size}:${main.mtimeMs}|${wal}`;
}

/** Rows between two stops of a read that can stop: a few milliseconds of work. */
const STEP_ROWS = 1_000;

/** A read that can stop, run in one go. */
function finish<T>(steps: Generator<void, T>): T {
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
  }
}

const REREAD_AFTER_MS = 10 * 60_000;
const SLOW_READ_MS = 1_000;

/**
 * Whether a held read still answers for this file and day: its own version, or a slow read less than
 * REREAD_AFTER_MS old. Used by these pools and by the READ CACHE in estimate.ts.
 */
export function stillServes(held: { version: string; same: string; readAt: number; readMs: number }, want: { version: string; same: string }): boolean {
  return held.version === want.version || (held.same === want.same && held.readMs >= SLOW_READ_MS && performance.now() - held.readAt < REREAD_AFTER_MS);
}

/**
 * STAND-IN (D-313, 2026-12-03). When the day turns (19:00 in Toronto) or a load changes the file, what is held goes out
 * of date and the next scan waited while two million rows were read again: 18 s. Where the warm-up runs, it reads the
 * new version itself (`fresh`), and until that is done a scan is answered from the version before: the same file, the
 * same day or the day before, so a price's age is off by a day at most. Past STAND_IN_MS the scan reads for itself, as
 * before, so a warm-up that stopped working cannot leave old prices standing. Off unless the warm-up runs (no test and no
 * script has one).
 */
const STAND_IN_MS = 20 * 60_000;
let standIns = false;
let slowMs = SLOW_READ_MS;
export function allowStandIns(on: boolean, readsSlowerThanMs = SLOW_READ_MS): void {
  standIns = on;
  slowMs = readsSlowerThanMs;
}

/** Whether a held read that no longer serves may answer once more, while the warm-up reads the new one. */
export function standsIn(held: { same: string; readMs: number; staleSince?: number }, want: { same: string }): boolean {
  if (!standIns || held.readMs < slowMs) return false;
  const cut = (s: string): [string, string] => [s.slice(0, s.lastIndexOf('#')), s.slice(s.lastIndexOf('#') + 1)];
  const [file, day] = cut(held.same);
  const [wantFile, wantDay] = cut(want.same);
  if (file !== wantFile) return false;
  const days = (Date.parse(wantDay) - Date.parse(day)) / 86_400_000;
  if (days !== 0 && days !== 1) return false;
  held.staleSince ??= performance.now();
  return performance.now() - held.staleSince < STAND_IN_MS;
}

/**
 * Whether the old version may be kept while the new one is read beside it. Two versions at once ran the server out of heap
 * on 2026-11-28 (limit 2.2 GB, four kept), so it takes half the heap free; without that the old one goes first and scans wait.
 */
export function roomForTwo(): boolean {
  const h = getHeapStatistics();
  return h.used_heap_size < h.heap_size_limit * 0.5;
}


/*
 * POOL CACHE. The category pools are every regular price in the currency plus the catalogue rows
 * behind them, the same for every answer on the same files, currency, day and window. Reading them
 * per answer was 1.35 s and about 250,000 rows (Mac probe A, 2026-11-25), so they are kept: one version (files and
 * day) per currency and window, the older dropped before the newer is read. Holding old versions too (4 slots until
 * 2026-11-28) ran the live server out of heap at the UTC day change; see READ CACHE in estimate.ts. Past POOL_SLOTS
 * currency-and-window pairs, least recent dropped. Callers only read the lists, never change them.
 */
const POOL_SLOTS = 4;
/**
 * Every priced product with a size, by leaf and by each tag of its path, in the order the price file first names them (the
 * width flag's draws depend on it), so an answer reads its own shelf and not every product twice. `departments`: the known
 * departments under each tag.
 */
type Pools = {
  readonly byLeaf: ReadonlyMap<string, readonly ProductPoint[]>;
  readonly byTag: ReadonlyMap<string, readonly ProductPoint[]>;
  readonly departments: ReadonlyMap<string, ReadonlySet<string>>;
};
const poolCache = new Map<string, Pools & { version: string; same: string; readAt: number; readMs: number; staleSince?: number }>();
let poolStats = { hits: 0, misses: 0 };

/** Pool-cache hits and misses since start (or the last clear), for probes and the health check. */
export function rangeCacheStats(): { hits: number; misses: number; slots: number } {
  return { ...poolStats, slots: poolCache.size };
}

/** Drops the pool cache (tests, and a caller that knows the files changed in place). */
export function clearRangeCache(): void {
  poolCache.clear();
  poolStats = { hits: 0, misses: 0 };
}

function categoryPools(sources: RangeSources, currency: string, asOf: string, windowDays: number): Pools {
  return finish(poolSteps(sources, currency, asOf, windowDays));
}

const beingRead = new Map<string, Promise<void>>();
const READ_SLICE_MS = 50;

/**
 * Reads the category pools ahead of `priceRangeFor`, letting other requests run every READ_SLICE_MS, so the call that
 * follows finds them kept. Read in one go they held the server's only thread 5 s (CAD) and 9 s (USD) after every restart
 * and at every UTC day change, which is 19:00 in Toronto (D-304). Callers at the same time wait for one read. Nothing to
 * read ahead for a handle with no file or no catalogue: the range reads it itself, as before.
 */
export function readPoolsAside(sources: RangeSources, currency: string, asOf: string, windowDays: number = WINDOW_DAYS, fresh = false): Promise<void> {
  const p = fileStamp(sources.prices);
  const c = fileStamp(sources.catalogue);
  if (p === null || p === 'none' || c === null || c === 'none') return Promise.resolve();
  const key = `${currency}#${windowDays}#${p.split('|')[0]}#${c.split('|')[0]}#${asOf}`;
  const old = fresh ? undefined : poolCache.get(`${currency}#${windowDays}`);
  if (old && standsIn(old, { same: `${p.split('|')[0]}#${c.split('|')[0]}#${asOf}` })) return Promise.resolve();
  const running = beingRead.get(key);
  if (running) return running;
  const read = (async () => {
    const steps = poolSteps(sources, currency, asOf, windowDays, fresh);
    let since = performance.now();
    while (!steps.next().done) {
      if (performance.now() - since <= READ_SLICE_MS) continue;
      await breathe();
      since = performance.now();
    }
  })().finally(() => { beingRead.delete(key); });
  beingRead.set(key, read);
  return read;
}

function* poolSteps(sources: RangeSources, currency: string, asOf: string, windowDays: number, fresh = false): Generator<void, Pools> {
  const p = fileStamp(sources.prices);
  const c = fileStamp(sources.catalogue);
  const slot = `${currency}#${windowDays}`;
  const version = p === null || c === null ? null : `${p}#${c}#${asOf}`;
  const held = version !== null ? poolCache.get(slot) : undefined;
  // The file and day, without the file's size and time: a slow read is not repeated for ten minutes because the file moved on.
  const same = version === null ? '' : `${p!.split('|')[0]}#${c!.split('|')[0]}#${asOf}`;
  if (held && stillServes(held, { version: version!, same })) {
    poolStats.hits++;
    poolCache.delete(slot);
    poolCache.set(slot, held);
    return held;
  }
  if (held && !fresh && standsIn(held, { same })) {
    poolStats.hits++;
    return held;
  }
  // The older version goes before the new one is read, unless it stands in meanwhile.
  if (version !== null && !(fresh && held && standsIn(held, { same }) && roomForTwo())) poolCache.delete(slot);
  const t0 = performance.now();
  // A category answer reads only each shop's latest price (categoryRange), so an older one is dropped as it is read.
  const priced = new Map<string, Map<string, Obs>>();
  yield* observationSteps(sources.prices, null, currency, asOf, windowDays, (o) => {
    const shops = priced.get(o.key);
    if (!shops) priced.set(o.key, new Map([[o.shop, o]]));
    else keepLatest(shops, o);
  });
  const catalogue = yield* catalogueSteps(sources.catalogue!, [...priced.keys()]);
  const pools = yield* shelfSteps(priced, catalogue);
  if (version !== null) {
    poolStats.misses++;
    poolCache.set(slot, { ...pools, version, same, readAt: performance.now(), readMs: performance.now() - t0 });
    while (poolCache.size > POOL_SLOTS) poolCache.delete(poolCache.keys().next().value!);
  }
  return pools;
}

/**
 * One price per shop: the latest; on the same day, a listing not marked out of stock before one that is
 * (D-267 A4: the price a shopper can buy there), then the lower.
 */
function latestPerShop(obs: readonly Obs[]): Obs[] {
  const by = new Map<string, Obs>();
  for (const o of obs) keepLatest(by, o);
  return [...by.values()];
}

function keepLatest(by: Map<string, Obs>, o: Obs): void {
  const have = by.get(o.shop);
  if (!have || o.seenOn > have.seenOn) by.set(o.shop, o);
  else if (o.seenOn === have.seenOn) {
    const stock = Number(have.outOfStock) - Number(o.outOfStock);
    if (stock > 0 || (stock === 0 && o.cents < have.cents)) by.set(o.shop, o);
  }
}

function dates(points: readonly Obs[]): { oldest: string; newest: string } {
  const d = points.map((p) => p.seenOn).sort();
  return { oldest: d[0]!, newest: d[d.length - 1]! };
}

/* ------------------------------------------------------------ catalogue */

interface CatalogueRow {
  readonly key: string;
  readonly size: ComparisonQuantity | null;
  readonly leaf: string | null;
  readonly path: readonly string[];
  readonly department: string | null;
}

function sizeOf(value: unknown, unit: unknown, quantity: unknown): ComparisonQuantity | null {
  const fromCols = toComparison(typeof value === 'number' ? value : null, typeof unit === 'string' ? unit : null);
  if (fromCols) return fromCols;
  const p = parseQuantity(typeof quantity === 'string' ? quantity : null);
  return p ? toComparison(p.value, p.unit) : null;
}

function parsePath(v: unknown, code: string): string[] {
  if (typeof v !== 'string') return [];
  try {
    const p = JSON.parse(v) as unknown;
    return Array.isArray(p) ? p.filter((t): t is string => typeof t === 'string') : [];
  } catch (err) {
    // The product is treated as having no path, as before.
    warnRangeFault('unparseable_category_path', `${code} ${v.slice(0, 60)} (${err instanceof Error ? err.message : String(err)})`);
    return [];
  }
}

function readCatalogue(db: DatabaseSync, codes: readonly string[]): Map<string, CatalogueRow> {
  return finish(catalogueSteps(db, codes));
}

function* catalogueSteps(db: DatabaseSync, codes: readonly string[]): Generator<void, Map<string, CatalogueRow>> {
  const out = new Map<string, CatalogueRow>();
  // An older catalogue may have no `source`: every row then has no known department.
  const hasSource = (db.prepare('PRAGMA table_info(product)').all() as { name: string }[]).some((c) => c.name === 'source');
  // A catalogue built before the per-row department column has none: the source's department stands.
  const hasDepartment = (db.prepare('PRAGMA table_info(product)').all() as { name: string }[]).some((c) => c.name === 'department');
  const all = [...new Set(codes.flatMap(spellings))];
  for (let i = 0; i < all.length; i += 500) {
    if (i > 0) yield;
    const chunk = all.slice(i, i + 500);
    const rows = db
      .prepare(
        `SELECT code, size_value, size_unit, quantity, category_path, leaf_category, ${hasSource ? 'source' : 'NULL AS source'}, ${hasDepartment ? 'department' : 'NULL AS department'}
           FROM product WHERE code IN (${chunk.map(() => '?').join(',')})${hasSource ? ` AND ${licensedOnlySql()}` : ''}`,
      )
      .all(...chunk) as Record<string, unknown>[];
    for (const r of rows) {
      const key = codeKey(String(r.code));
      if (out.has(key)) continue;
      out.set(key, {
        key,
        size: sizeOf(r.size_value, r.size_unit, r.quantity),
        leaf: typeof r.leaf_category === 'string' ? r.leaf_category : null,
        path: parsePath(r.category_path, String(r.code)),
        department: departmentOf(typeof r.source === 'string' ? r.source : null, typeof r.department === 'string' ? r.department : null),
      });
    }
  }
  return out;
}

/* ------------------------------------------------------------- category */

interface ProductPoint {
  readonly key: string;
  readonly family: ComparisonQuantity['family'];
  readonly department: string | null;
  /** This product's own middle price in the window, lower middle on an even count. */
  readonly cents: number;
  readonly base: number;
  readonly sellers: readonly string[];
  readonly oldest: string;
  readonly newest: string;
}

/** Stops every STEP_ROWS products, as the reads do. */
function* shelfSteps(priced: ReadonlyMap<string, ReadonlyMap<string, Obs>>, catalogue: ReadonlyMap<string, CatalogueRow>): Generator<void, Pools> {
  const byLeaf = new Map<string, ProductPoint[]>();
  const byTag = new Map<string, ProductPoint[]>();
  const departments = new Map<string, Set<string>>();
  const put = (m: Map<string, ProductPoint[]>, k: string, p: ProductPoint) => {
    const have = m.get(k);
    if (have) have.push(p);
    else m.set(k, [p]);
  };
  let done = 0;
  for (const [key, latest] of priced) {
    if (++done % STEP_ROWS === 0) yield;
    const row = catalogue.get(key);
    if (!row?.size) continue;
    const shops = [...latest.values()];
    const point: ProductPoint = {
      key,
      family: row.size.family,
      department: row.department,
      cents: shops.map((s) => s.cents).sort((a, b) => a - b)[nearestRankIndex(shops.length, 50)]!,
      base: row.size.baseValue,
      sellers: shops.map((s) => s.seller),
      ...dates(shops),
    };
    if (row.leaf !== null) put(byLeaf, row.leaf, point);
    for (const tag of new Set(row.path)) put(byTag, tag, point);
  }
  for (const row of catalogue.values()) {
    if (++done % STEP_ROWS === 0) yield;
    if (row.department === null) continue;
    for (const tag of row.path) {
      const have = departments.get(tag);
      if (have) have.add(row.department);
      else departments.set(tag, new Set([row.department]));
    }
  }
  return { byLeaf, byTag, departments };
}

/** a.cents / a.base against b.cents / b.base, by cross-multiplying. */
function byUnitPrice(a: ProductPoint, b: ProductPoint): number {
  const d = a.cents * b.base - b.cents * a.base;
  return d !== 0 ? d : a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

function categoryRange(
  basis: 'leaf_category' | 'parent_category',
  tag: string,
  target: ComparisonQuantity,
  selfKey: string | null,
  pools: Pools,
  currency: string,
  windowDays: number,
  tried: RangeStep[],
  unchecked = false,
  department: string | null = null,
): RangeCategory | null {
  const flag = unchecked ? { flag: 'parent_unchecked' as const } : {};
  const points: ProductPoint[] = [];
  const seen = new Set<string>();
  for (const point of (basis === 'leaf_category' ? pools.byLeaf : pools.byTag).get(tag) ?? []) {
    // The product itself is left out: this step runs because its own evidence was too thin.
    if (point.key === selfKey || point.family !== target.family) continue;
    // 3.3: another department's product never joins this pool.
    if (department !== null && point.department !== null && point.department !== department) continue;
    if (point.department !== null) seen.add(point.department);
    points.push(point);
  }
  if (department === null && seen.size > 1) {
    tried.push({ basis, category: tag, n: points.length, outcome: 'mixed_departments', ...flag });
    return null;
  }
  if (points.length < MIN_CATEGORY_PRODUCTS) {
    tried.push({ basis, category: tag, n: points.length, outcome: 'too_few', ...flag });
    return null;
  }
  tried.push({ basis, category: tag, n: points.length, outcome: 'used', ...flag });
  // D-233: the width flag on the pool's own prices at this size (p90/p10 above 1.5x by bootstrap, width-flag.ts).
  const wide = flagWide(points.map((pt) => (pt.cents * target.baseValue) / pt.base));
  points.sort(byUnitPrice);
  const at = (p: number) => points[nearestRankIndex(points.length, p)]!;
  // The one rounding: stored cents times a size ratio, to whole cents.
  const scale = (pt: ProductPoint) => Math.round((pt.cents * target.baseValue) / pt.base);
  const perUnit = (pt: ProductPoint) => Math.round((pt.cents * target.perQuantity) / pt.base);
  const lo = at(25);
  const hi = at(75);
  const medianCents = scale(at(50));
  const { lowCents, highCents, widened } = atLeastWidth(scale(lo), medianCents, scale(hi), [{ ratio: MIN_RANGE_RATIO, why: 'minimum' }]);
  const allDates = points.flatMap((p) => [p.oldest, p.newest]).sort();
  return {
    basis,
    category: tag,
    lowCents,
    highCents,
    medianCents,
    n: points.length,
    sellers: new Set(points.flatMap((p) => p.sellers)).size,
    oldest: allDates[0]!,
    newest: allDates[allDates.length - 1]!,
    spread: ratio(highCents, lowCents),
    currency,
    windowDays,
    unit: { label: target.label, lowCents: perUnit(lo), highCents: perUnit(hi) },
    scaledTo: target.original,
    wide,
    tried,
    widened,
  };
}

/**
 * The parent rung of a leaf. With a taxonomy: the nearest tag before the leaf in
 * the path (or the nearest of all, when the leaf is not in the path) that is a
 * strict ancestor of the leaf. Without one: the tag before the leaf, flagged
 * `unchecked` so the step records it.
 */
export function parentOf(leaf: string | null, path: readonly string[], taxonomy: Taxonomy | null): { parent: string | null; unchecked: boolean } {
  if (!leaf) return { parent: null, unchecked: false };
  const idx = path.lastIndexOf(leaf);
  if (!taxonomy) {
    const parent = idx > 0 ? path[idx - 1]! : null;
    return { parent, unchecked: parent !== null };
  }
  for (let i = (idx >= 0 ? idx : path.length) - 1; i >= 0; i--) {
    if (taxonomy.isAncestor(path[i]!, leaf)) return { parent: path[i]!, unchecked: false };
  }
  return { parent: null, unchecked: false };
}

/* ------------------------------------------------------------------ main */

/**
 * The general price range for one product, from Shin's own stored prices.
 * Never calls out; reads only the two handles given.
 */
export function priceRangeFor(input: RangeInput, sources: RangeSources): RangeResult {
  const currency = input.currency ?? 'CAD';
  const windowDays = input.windowDays ?? WINDOW_DAYS;
  const tried: RangeStep[] = [];
  const barcode = input.barcode?.trim() ? input.barcode.trim() : null;
  const selfKey = barcode ? codeKey(barcode) : null;

  // The catalogue's own row fills whatever the caller left out.
  const selfRow = barcode && sources.catalogue ? readCatalogue(sources.catalogue, [barcode]).get(selfKey!) ?? null : null;
  const path = input.categoryPath && input.categoryPath.length > 0 ? input.categoryPath : selfRow?.path ?? [];
  const leaf = input.leafCategory ?? selfRow?.leaf ?? path[path.length - 1] ?? null;
  const fromText = parseQuantity(input.size ?? null);
  const target = (fromText ? toComparison(fromText.value, fromText.unit) : null) ?? selfRow?.size ?? null;

  // The category pools, read once, lazily: the own step needs them only for its floor.
  const { parent, unchecked } = parentOf(leaf, path, sources.taxonomy ?? null);
  let pools: { shelves: Pools; department: string | null } | null = null;
  const readPools = () => {
    if (pools) return pools;
    const shelves = categoryPools(sources, currency, input.asOf, windowDays);
    pools = { shelves, department: selfRow?.department ?? departmentFromPath(shelves.departments, path) };
    return pools;
  };

  // Step 1: this product.
  let best = 0;
  if (barcode) {
    // Only the rows of the pack the shops sell this barcode as (pack-size.ts, as the verdict ladder reads them):
    // a 6-pack listing is never a price of the bottle, nor the bottle of the 6-pack.
    // When the shops sell it as another pack than the size asked for, those are that pack's prices, never this
    // size's: the category answers at this size (catalogue-first asks for the shops' pack when it names it).
    const packs = readPacks(readObservations(sources.prices, spellings(barcode), currency, input.asOf, windowDays), target);
    const ownRows = packs.conflict ? [] : packs.keep;
    const shops = latestPerShop(ownRows);
    best = shops.length;
    if (shops.length >= MIN_OWN_SHOPS) {
      tried.push({ basis: 'this_product', category: null, n: shops.length, outcome: 'used' });
      const q = quartiles(shops.map((s) => s.cents));
      // 3.4: never narrower than the item's category (leaf, else parent; a too-wide pool sets no floor), nor the minimum.
      const floors: { ratio: number; why: 'category_spread' | 'minimum' }[] = [{ ratio: MIN_RANGE_RATIO, why: 'minimum' }];
      if (leaf && target && sources.catalogue) {
        const p = readPools();
        const quiet: RangeStep[] = [];
        const cat =
          categoryRange('leaf_category', leaf, target, selfKey, p.shelves, currency, windowDays, quiet, false, p.department) ??
          (parent ? categoryRange('parent_category', parent, target, selfKey, p.shelves, currency, windowDays, quiet, unchecked, p.department) : null);
        if (cat && !cat.wide && cat.highCents > cat.lowCents) floors.push({ ratio: cat.highCents / cat.lowCents, why: 'category_spread' });
      }
      const w = atLeastWidth(q.low, q.median, q.high, floors);
      return {
        basis: 'this_product',
        lowCents: w.lowCents,
        highCents: w.highCents,
        medianCents: q.median,
        n: shops.length,
        sellers: new Set(shops.map((s) => s.seller)).size,
        ...dates(shops),
        spread: ratio(w.highCents, w.lowCents),
        currency,
        windowDays,
        tried,
        widened: w.widened,
      };
    }
    tried.push({ basis: 'this_product', category: null, n: shops.length, outcome: 'too_few' });
  } else {
    tried.push({ basis: 'this_product', category: null, n: 0, outcome: 'no_barcode' });
  }

  // Steps 2 and 3: the category, leaf then parent, never further.
  const parentStep = (outcome: RangeStep['outcome']): RangeStep => ({ basis: 'parent_category', category: parent, n: 0, outcome, ...(unchecked ? { flag: 'parent_unchecked' as const } : {}) });
  const none = (reason: NoneReason): RangeNone => ({ basis: 'none', reason, n: best, spread: null, tried });

  if (!leaf || !sources.catalogue) {
    tried.push({ basis: 'leaf_category', category: leaf, n: 0, outcome: 'no_category' });
    return none(barcode ? 'too_few_prices' : 'no_barcode_and_no_category');
  }
  if (!target) {
    tried.push({ basis: 'leaf_category', category: leaf, n: 0, outcome: 'no_size' });
    if (parent) tried.push(parentStep('no_size'));
    return none('size_unknown');
  }

  const { shelves, department } = readPools();

  const leafRange = categoryRange('leaf_category', leaf, target, selfKey, shelves, currency, windowDays, tried, false, department);
  if (leafRange) return leafRange;
  best = Math.max(best, tried[tried.length - 1]!.n);

  if (!parent) {
    tried.push({ basis: 'parent_category', category: null, n: 0, outcome: 'no_category' });
    return none('too_few_prices');
  }
  const parentRange = categoryRange('parent_category', parent, target, selfKey, shelves, currency, windowDays, tried, unchecked, department);
  if (parentRange) return parentRange;
  best = Math.max(best, tried[tried.length - 1]!.n);
  return none('too_few_prices');
}
