/**
 * A typed product name, answered from Shin's own data and nothing else.
 *
 * Jamin, 2026-09-23: "typing a product should only search our catalogue and
 * only return when we have both the item and price." No model, no web search,
 * no network: every read here is a local SQLite file, opened read-only.
 *
 * WHERE SHIN HOLDS PRODUCTS WITH PRICES, enumerated 2026-09-23 over every .db
 * file in the repo:
 *   - price/data/prices.db, `observation`: crawled seller prices and Open
 *     Prices crowd receipts. Each row carries the product's own name, a store,
 *     an amount, a currency and the day it was seen. USED.
 *   - app/data/user-catalogue.db: `user_product` (what scans named), with
 *     prices in `user_offer` (the offers a scan's answer carried, currency and
 *     link inside `raw_json`) and `user_observation` (a shelf price a shopper
 *     typed, with the store when they gave one). USED. Every row is untrusted
 *     user data (`trusted = 0`) and is marked so on the way out. Shelf prices
 *     go out only pooled across 5+ shoppers, with no shop or moment
 *     (requirement 5.9, `poolShopperPrices` below).
 *   - catalogue/data/catalogue.db: 5 million products and no price column.
 *     Used only to NAME a product by its code when the caller hands in a probe;
 *     a catalogue product counts only when one of the two stores above has a
 *     price for its code.
 *   - Not used: price/data/corrections.db (one row, no currency column),
 *     app/data/repeat-cache.db and scans.db (stored Gemini answers, whose
 *     offers the user catalogue already keeps), gaps.db and people.db (no prices).
 *
 * A product-only match is not an answer. `match` is null unless a product
 * matched the typed words AND at least one dated price with a currency exists.
 *
 * Never throws. A missing or unreadable file is a source that contributed
 * nothing, named in `unavailable`, and the answer degrades to "no match".
 */
import * as settings from '../../settings/src/index.ts';
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { nameTokens, type CatalogueProbe } from '../../catalogue/src/user-catalogue.ts';
import { parseQuantity, toComparison, type ComparisonQuantity } from '../../catalogue/src/units.ts';
import { canonicalCode } from '../../catalogue/src/barcode.ts';
import { upcAOf, upcEOf } from '../../catalogue/src/upc.ts';
import { isValidGtin } from './barcode.ts';
import { shopperVoiceOff } from './shopper-voice.ts';
import { notPrintout, scanPriceNames, type PriceNameRow } from './own-prices-scan.ts';
import { packageKey, sameProduct, saysOtherVariety, searchWords, type Listing, type ReadPackage } from './package-match.ts';
import { Worker } from 'node:worker_threads';

export const OWN_DATA_SOURCE = 'shin_own_data' as const;

export interface OwnPrice {
  /** The shop, as the source named it. */
  readonly store: string;
  /** In major units (4.99), as a price is shown. */
  readonly amount: number;
  readonly currency: string;
  /** When this price was seen: an ISO date or date-time, exactly as stored. */
  readonly observedAt: string;
  readonly url: string | null;
  readonly kind: 'regular' | 'promotional' | null;
  /** Which of Shin's stores holds it. */
  readonly from: 'prices' | 'user_offer' | 'user_shelf_price';
  /** User data is never fully trusted (Jamin, 2026-09-17); crawled and crowd rows are not checked either. */
  readonly trusted: false;
  /**
   * The province/state the source named, when it named one. Present only on
   * a barcode lookup. Never used to merge rows across regions: two regions
   * that price the same barcode differently are two facts, not one average.
   */
  readonly region?: string | null;
  readonly country?: string | null;
  /**
   * The pre-tax, pre-deposit figure, when the source publishes one separately
   * from `amount`. New Brunswick's liquor list does (its shelf price in
   * `amount` includes HST); British Columbia's does not, and omits this
   * field entirely. `amount` is always the shelf/customer-facing price;
   * this one rides along for a caller that needs the pre-tax figure and is
   * never averaged into `amount`.
   */
  readonly basePriceCents?: number | null;
  /**
   * Requirement 5.9: on a `user_shelf_price` row, how many distinct shoppers
   * the pooled price is the median of (always 5 or more). Absent on every
   * other row.
   */
  readonly pooledShoppers?: number;
}

/* ------------------------------------------------- shoppers' prices, pooled */

/**
 * REQUIREMENT 5.9 (docs/price-category-requirements-2026-10-01.md): "Never let
 * one shopper's store-and-time trail reach anyone else: what is used to answer
 * others is pooled across 5+ shoppers or carries no store-and-time detail."
 *
 * Until 2026-10-09 every row a shopper typed (`user_observation`) went out to
 * whoever asked next as its own offer: the shop they typed and the moment they
 * typed it, one row per shop, with no count of shoppers at all. Now shoppers'
 * prices reach an answer only as ONE pooled row per currency, and only when 5+
 * DISTINCT shoppers (by `device_key`, catalogue/src/user-catalogue.ts) have a
 * price for the product. The pooled row carries neither a shop nor a moment:
 * its store is `POOLED_STORE`, its price the median of each shopper's latest
 * price, and its date only the month of the newest. One phone typing six
 * prices is one shopper; a row with no device key cannot be counted as anybody
 * and is never pooled.
 *
 * The shopper's own report still comes back to that shopper, through
 * `shopperReportFor` (shopper-report.ts), which reads only the asking device's
 * rows. Crawled store prices (`prices`, `user_offer`) are no shopper's trail
 * and are unchanged.
 */
export const MIN_POOLED_SHOPPERS = 5;
export const POOLED_STORE = 'Pexi shoppers';
/** F10: the shoppers pooled must come from at least this many networks (salted hashes, never addresses). */
export const MIN_POOLED_NETWORKS = 2;
/** F10: a pooled price outside this band of the shop price is dropped, not shown. */
export const POOLED_VS_SHOP_MIN = 0.33;
export const POOLED_VS_SHOP_MAX = 3;

interface ShopperPriceRow {
  readonly price_cents: unknown;
  readonly currency: unknown;
  readonly observed_at: unknown;
  readonly device_key: unknown;
  readonly net_hash?: unknown;
}

function poolShopperPrices(rows: readonly ShopperPriceRow[]): OwnPrice[] {
  if (shopperVoiceOff()) return [];
  // Each shopper's latest price, per currency (two currencies are never one median).
  const byCurrency = new Map<string, Map<string, { cents: number; at: string; net: string | null }>>();
  for (const r of rows) {
    const cents = money(r.price_cents);
    const currency = text(r.currency);
    const at = text(r.observed_at);
    const shopper = text(r.device_key);
    if (cents === null || currency === null || at === null || shopper === null) continue;
    let shoppers = byCurrency.get(currency);
    if (!shoppers) byCurrency.set(currency, (shoppers = new Map()));
    const have = shoppers.get(shopper);
    if (!have || at > have.at) shoppers.set(shopper, { cents, at, net: text(r.net_hash) });
  }
  const out: OwnPrice[] = [];
  for (const [currency, shoppers] of byCurrency) {
    if (shoppers.size < MIN_POOLED_SHOPPERS) continue;
    if (new Set([...shoppers.values()].map((x) => x.net).filter((n) => n !== null)).size < MIN_POOLED_NETWORKS) continue;
    const sorted = [...shoppers.values()].map((s) => s.cents).sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 1 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
    const newest = [...shoppers.values()].reduce((a, s) => (s.at > a ? s.at : a), '');
    out.push({
      store: POOLED_STORE,
      amount: median / 100,
      currency,
      observedAt: newest.slice(0, 7),
      url: null,
      kind: null,
      from: 'user_shelf_price',
      trusted: false,
      pooledShoppers: shoppers.size,
    });
  }
  return out;
}

/**
 * F10: where a shop price exists for the currency, a pooled shoppers' row more than 3x above or under 0.33x of the
 * shop median is dropped. With no shop price there is nothing to hold it against, and it stays.
 */
function dropWildPooled(all: readonly OwnPrice[]): OwnPrice[] {
  const shopByCurrency = new Map<string, number[]>();
  for (const p of all) {
    if (p.from === 'user_shelf_price') continue;
    const list = shopByCurrency.get(p.currency) ?? [];
    list.push(p.amount);
    shopByCurrency.set(p.currency, list);
  }
  return all.filter((p) => {
    if (p.from !== 'user_shelf_price') return true;
    const shop = shopByCurrency.get(p.currency);
    if (!shop || shop.length === 0) return true;
    const sorted = [...shop].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const centre = sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
    return p.amount >= centre * POOLED_VS_SHOP_MIN && p.amount <= centre * POOLED_VS_SHOP_MAX;
  });
}

/** The net_hash column, or NULL where an older file has none (read-only opens do not add columns). */
function netCol(db: DatabaseSync): string {
  const cols = db.prepare('PRAGMA table_info(user_observation)').all() as { name: string }[];
  return cols.some((c) => c.name === 'net_hash') ? 'net_hash' : 'NULL AS net_hash';
}

export interface OwnMatch {
  readonly name: string;
  readonly brand: string | null;
  /** The size as the source printed it, or null. */
  readonly size: string | null;
  readonly code: string | null;
  /** 0 to 1: how much of the product's name the typed words covered. */
  readonly score: number;
  /** Latest price per store, cheapest first. Never empty. */
  readonly prices: readonly OwnPrice[];
  /** Other products (another brand, or another known size) the typed words name as well as this one. */
  readonly rivals?: number;
  /** The shopper typed a size and this product's row printed none, so the two were never compared. */
  readonly sizeUnconfirmed?: boolean;
}

export interface OwnLookupSources {
  readonly pricesDbPath?: string | null;
  /** An already open user catalogue (the server's own handle), read before the path. */
  readonly userCatalogueDb?: DatabaseSync | null;
  readonly userCataloguePath?: string | null;
  /** Names catalogue products from the typed words. Optional; the catalogue has no prices of its own. */
  readonly catalogueProbe?: CatalogueProbe | null;
  /** R15: the prices-file name scan, already done on another thread (see `lookupOwnPricesAsync`). */
  readonly preloadedPriceNames?: readonly PriceNameRow[];
  /** R15: told when the other thread failed and the scan fell back to the main thread. */
  readonly onFault?: (err: unknown) => void;
  /**
   * The shopper's market currency. Prices of any other currency are left out, so a US shopper is never
   * shown a Canadian-dollar price and a Canadian shopper is never shown a US-dollar one. Blank or null
   * reads as CAD, the same default the range estimate uses. Left undefined, nothing is filtered (older
   * callers and tests that never named a market).
   */
  readonly currency?: string | null;
}

/** Only the prices in the shopper's currency; see `OwnLookupSources.currency`. */
export function inMarketCurrency(list: readonly OwnPrice[], currency: string | null | undefined): OwnPrice[] {
  if (currency === undefined) return [...list];
  const want = (currency ?? '').trim().toUpperCase() || 'CAD';
  return list.filter((p) => p.currency.trim().toUpperCase() === want);
}

export interface OwnLookup {
  readonly match: OwnMatch | null;
  /** The stores that were read. */
  readonly searched: readonly string[];
  /** The stores that could not be read (missing file, bad schema). */
  readonly unavailable: readonly string[];
}

export function defaultPricesPath(): string {
  return settings.SHIN_PRICES() ?? fileURLToPath(new URL('../../price/data/prices.db', import.meta.url));
}

/* ------------------------------------------------------------- matching */

/** "chips" and "chip" are one word to a shopper. Short words and "-ss" words are left alone. */
function stem(t: string): string {
  return t.length > 3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t;
}

function tokensOf(s: string | null | undefined): string[] {
  return [...new Set(nameTokens(s ?? '').map(stem))];
}

/** Every typed word the product carries, and the typed words cover at least half of its name. */
const MIN_NAME_COVER = 0.5;
/** Two sizes within 5% are one size (the user catalogue's own rule). */
const SAME_SIZE_RATIO = 1.05;

function scoreOf(q: readonly string[], nameT: readonly string[], brandT: readonly string[]): number | null {
  if (q.length === 0 || nameT.length === 0) return null;
  const all = new Set([...nameT, ...brandT]);
  if (q.some((t) => !all.has(t))) return null;
  const name = new Set(nameT);
  const covered = q.filter((t) => name.has(t)).length;
  if (covered / name.size < MIN_NAME_COVER) return null;
  return q.length / new Set([...q, ...nameT]).size;
}

function sizeFrom(text: string | null | undefined): ComparisonQuantity | null {
  const p = parseQuantity(text);
  return p ? toComparison(p.value, p.unit) : null;
}

function sameSize(a: ComparisonQuantity, b: ComparisonQuantity): boolean {
  if (a.baseUnit !== b.baseUnit) return false;
  const r = a.baseValue / b.baseValue;
  return r <= SAME_SIZE_RATIO && r >= 1 / SAME_SIZE_RATIO;
}

/* --------------------------------------------------------------- prices */

/**
 * Hosts reserved for documentation and tests (RFC 2606 and RFC 6761). A price
 * whose link points there came from a test double, never from a shop: the
 * test suite has written such rows into the live user catalogue.
 */
function reservedHost(url: string | null): boolean {
  if (!url) return false;
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return (
    /(^|\.)example\.(com|net|org)$/.test(host) ||
    /\.(example|test|invalid|localhost)$/.test(host) ||
    host === 'localhost'
  );
}

function money(amount: unknown): number | null {
  return typeof amount === 'number' && Number.isFinite(amount) && amount > 0 ? amount : null;
}

function text(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
}

/** Every spelling a source might store one code under: bare, 8 (short codes only), 12, 13, 14 digits. */
function spellings(bare: string): string[] {
  return [bare, ...(bare.length <= 8 ? [bare.padStart(8, '0')] : []), bare.padStart(12, '0'), bare.padStart(13, '0'), bare.padStart(14, '0')];
}

/**
 * The UPC-E / UPC-A twin of a code, or null (7B.8). A short can's price may be
 * stored under the 8 printed digits and the scan arrive as the 12-digit UPC-A,
 * or the other way round. Uses the catalogue's own `upcAOf`/`upcEOf`; an
 * expansion only counts when its check digit passes. The EAN-8/UPC-E tie is
 * resolved the way `canonicalBarcode` resolves it (app/src/barcode.ts): as a UPC-E.
 */
function upcTwin(bare: string): string | null {
  if (bare.length <= 8) {
    const upca = upcAOf(bare.padStart(8, '0'));
    return upca && isValidGtin(upca) ? upca : null;
  }
  if (bare.length <= 12) {
    const upca = bare.padStart(12, '0');
    return isValidGtin(upca) ? upcEOf(upca) : null;
  }
  // A 13-digit code is a UPC-A only with a leading zero, which `bare` has already lost.
  return null;
}

function padForms(code: string): string[] {
  const d = code.replace(/\D/g, '');
  const bare = d.replace(/^0+/, '') || d;
  const forms = [d, ...spellings(bare)];
  const twin = upcTwin(bare);
  if (twin) forms.push(...spellings(twin.replace(/^0+/, '') || twin));
  return [...new Set(forms)];
}

/**
 * " AND capture_tile_id IS NULL", or "" on a prices file that predates the
 * column (this file is opened read-only, so it is never migrated here).
 *
 * A row with capture_tile_id set was derived from a store printout
 * (price/src/capture-printout.ts). It carries no checked identity - the
 * printout matcher failed its bar and is paused - so it must never be merged
 * into an answer by name and size. Audit 2026-09-28: a printout Rollback at
 * $2.97 became a barcoded Loblaws product's cheapest price that way.
 */
/* `notPrintout` now lives in own-prices-scan.ts, beside the scan that shares it (R15). */

function pricesRows(db: DatabaseSync, where: string, args: string[]): OwnPrice[] {
  const rows = db
    .prepare(
      `SELECT seller, store_name, store_city, price_cents, currency, seen_on, url, kind
         FROM observation WHERE (${where})${notPrintout(db)}`,
    )
    .all(...args) as Record<string, unknown>[];
  const out: OwnPrice[] = [];
  for (const r of rows) {
    const cents = money(r.price_cents);
    const currency = text(r.currency);
    const seen = text(r.seen_on);
    const url = text(r.url);
    if (cents === null || currency === null || seen === null || reservedHost(url)) continue;
    const storeName = text(r.store_name);
    const city = text(r.store_city);
    const store = storeName ? (city ? `${storeName} (${city})` : storeName) : text(r.seller);
    if (store === null) continue;
    const kind = r.kind === 'promotional' ? 'promotional' : r.kind === 'regular' ? 'regular' : null;
    out.push({ store, amount: cents / 100, currency, observedAt: seen, url, kind, from: 'prices', trusted: false });
  }
  return out;
}

/** Offers and shelf prices the user catalogue holds under one ref ('u:<id>' or 'c:<code>'). */
function userRows(db: DatabaseSync, ref: string, productId: number | null, code: string | null): OwnPrice[] {
  const out: OwnPrice[] = [];
  // Latest per retailer and link, in SQL: one product has held 13,000 offer rows.
  const offers = db
    .prepare(
      `SELECT retailer, price, json_extract(raw_json, '$.currency') AS currency,
              json_extract(raw_json, '$.url') AS url, MAX(observed_at) AS observed_at
         FROM user_offer WHERE ref = ? AND price IS NOT NULL AND retailer IS NOT NULL
        GROUP BY lower(trim(retailer)), json_extract(raw_json, '$.url')`,
    )
    .all(ref) as Record<string, unknown>[];
  for (const r of offers) {
    const amount = money(r.price);
    const currency = text(r.currency);
    const seen = text(r.observed_at);
    const store = text(r.retailer);
    const url = text(r.url);
    if (amount === null || currency === null || seen === null || store === null || reservedHost(url)) continue;
    out.push({ store, amount, currency, observedAt: seen, url, kind: null, from: 'user_offer', trusted: false });
  }
  // Requirement 5.9: shoppers' typed prices only as a pool of 5+ shoppers (`poolShopperPrices`).
  const shelf = db
    .prepare(
      `SELECT currency, price_cents, observed_at, device_key, ${netCol(db)}
         FROM user_observation
        WHERE ${productId !== null ? 'product_id = ?' : 'catalogue_code = ?'}
          AND price_cents IS NOT NULL AND currency IS NOT NULL`,
    )
    .all(productId !== null ? productId : (code ?? '')) as unknown as ShopperPriceRow[];
  out.push(...poolShopperPrices(shelf));
  return out;
}

/** One price per store: the latest; on the same day, the lower one (what a shopper paid that day). */
function latestPerStore(all: readonly OwnPrice[]): OwnPrice[] {
  const by = new Map<string, OwnPrice>();
  for (const p of all) {
    const key = p.store.toLowerCase().replace(/\s+/g, ' ').trim();
    const have = by.get(key);
    if (
      !have ||
      p.observedAt > have.observedAt ||
      (p.observedAt === have.observedAt && p.amount < have.amount)
    ) {
      by.set(key, p);
    }
  }
  return [...by.values()].sort((a, b) => a.amount - b.amount || a.store.localeCompare(b.store));
}

/**
 * One price per store PER REGION: the latest there, ties broken low. Unlike
 * `latestPerStore`, the same store name in two regions stays two rows, because
 * a region can price the same barcode on a different tax basis (New
 * Brunswick's shelf price is tax-inclusive, British Columbia's is not) and
 * averaging them would compare a tax-in figure to a tax-out one.
 */
function latestPerStoreRegion(all: readonly OwnPrice[]): OwnPrice[] {
  const by = new Map<string, OwnPrice>();
  for (const p of all) {
    const key = `${(p.region ?? '').toLowerCase().trim()}|${p.store.toLowerCase().replace(/\s+/g, ' ').trim()}`;
    const have = by.get(key);
    if (
      !have ||
      p.observedAt > have.observedAt ||
      (p.observedAt === have.observedAt && p.amount < have.amount)
    ) {
      by.set(key, p);
    }
  }
  return [...by.values()].sort((a, b) => a.amount - b.amount || a.store.localeCompare(b.store));
}

/* ------------------------------------------------------------ candidates */

interface Candidate {
  readonly name: string;
  readonly brand: string | null;
  readonly sizeText: string | null;
  readonly size: ComparisonQuantity | null;
  readonly code: string | null;
  readonly score: number;
  /** Same words and same size: two rows for one product, merged. */
  readonly identity: string;
  readonly prices: () => OwnPrice[];
}

function openReadOnly(path: string | null | undefined): DatabaseSync | null {
  if (!path || !existsSync(path)) return null;
  return new DatabaseSync(path, { readOnly: true });
}

/** A LIKE prefilter on the longest plain-ASCII typed word, so a big table is not read whole. */
function likeWord(q: readonly string[]): string | null {
  const plain = q.filter((t) => /^[a-z0-9]+$/.test(t)).sort((a, b) => b.length - a.length);
  return plain.length ? `%${plain[0]}%` : null;
}

/* ------------------------------------------------ R15: the scan, off the server's thread */

const SCAN_TIMEOUT_MS = 20_000;
let scanWorker: Worker | null = null;
let scanSeq = 0;
const indexWaiting: ((ready: boolean) => void)[] = [];
const scanWaiting = new Map<number, { resolve: (rows: PriceNameRow[]) => void; reject: (err: Error) => void; timer: NodeJS.Timeout }>();

function failAllScans(err: Error): void {
  for (const done of indexWaiting.splice(0)) done(false);
  for (const [id, w] of scanWaiting) {
    clearTimeout(w.timer);
    scanWaiting.delete(id);
    w.reject(err);
  }
}

/** Keeps the process waiting for the worker only while a scan is out; Node re-refs a worker on its message traffic. */
function holdWorker(w: Worker): void {
  if (scanWaiting.size > 0 || indexWaiting.length > 0) w.ref();
  else w.unref();
}

function startScanWorker(): Worker {
  const w = new Worker(new URL('./own-prices-worker.ts', import.meta.url));
  /* ref only while a scan is out (see `holdWorker`); an idle worker must never keep the server or a test run alive */
  w.on('message', (msg: { id: number; rows?: PriceNameRow[]; error?: string; indexed?: string; indexFault?: string }) => {
    if (msg.indexed !== undefined || msg.indexFault !== undefined) {
      if (msg.indexFault !== undefined) console.error(`[own-prices] the name index is not in use, typed searches read the whole file: ${msg.indexFault}`);
      const waiting = indexWaiting.splice(0);
      for (const done of waiting) done(msg.indexed !== undefined);
      holdWorker(w);
      return;
    }
    const waiting = scanWaiting.get(msg.id);
    if (!waiting) return;
    clearTimeout(waiting.timer);
    scanWaiting.delete(msg.id);
    holdWorker(w);
    if (msg.error !== undefined) waiting.reject(new Error(msg.error));
    else waiting.resolve(msg.rows ?? []);
  });
  w.on('error', (err) => {
    if (scanWorker === w) scanWorker = null;
    failAllScans(err instanceof Error ? err : new Error(String(err)));
  });
  w.on('exit', () => {
    if (scanWorker === w) scanWorker = null;
    failAllScans(new Error('the price scan thread stopped'));
  });
  return w;
}

/**
 * Has the scan thread index the names in this prices file (own-prices-index.ts), or catch up with it. Resolves true once
 * searches use the index, false when it could not be built; either way every search is still answered.
 */
export function warmPriceNames(path: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      scanWorker ??= startScanWorker();
      indexWaiting.push(resolve);
      scanWorker.postMessage({ warm: path });
      holdWorker(scanWorker);
    } catch {
      resolve(false);
    }
  });
}

/** A listing search a scan waits for: past this the scan is answered without it. The thread is left alone. */
const PACKAGE_WAIT_MS = 400;

/** The listings with both words in them, from the name index alone: none while it is being built, never a read of the whole file. */
function indexedListings(path: string, like: string, also: string | null): Promise<PriceNameRow[]> {
  return new Promise((resolve, reject) => {
    scanWorker ??= startScanWorker();
    const id = (scanSeq += 1);
    const timer = setTimeout(() => { scanWaiting.delete(id); resolve([]); }, PACKAGE_WAIT_MS);
    timer.unref();
    scanWaiting.set(id, { resolve, reject, timer });
    scanWorker.postMessage({ id, path, like, also, indexOnly: true });
    holdWorker(scanWorker);
  });
}

/** Two barcodes of one package may differ this much in price; further apart, one of them is something else. */
const SAME_PACKAGE_SPREAD = 1.25;
/** Older than this and the answer would be marked as old prices (price/src/estimate.ts OLD_DAYS): Claude's range is used. */
const PACKAGE_MAX_DAYS = 365;

/**
 * The barcode whose Canadian store prices stand behind a package Claude read (package-match.ts), or null. When
 * several barcodes are the same package it is the one the most stores price. The caller prices it; it does not
 * say the package IS that barcode.
 */
export async function pricedPackage(read: ReadPackage, path: string = defaultPricesPath()): Promise<string | null> {
  const key = packageKey(read);
  const search = key ? searchWords(key) : null;
  if (!key || !search || !existsSync(path)) return null;
  const rows = await indexedListings(path, `%${search[0]}%`, search[1] ? `%${search[1]}%` : null);
  const matched = new Map<string, Listing>();
  for (const r of rows) {
    const l = { name: r.seller_name, brand: r.seller_brand };
    if (r.code && !matched.has(r.code) && sameProduct(key, l)) matched.set(r.code, l);
  }
  if (matched.size === 0) return null;
  const db = openReadOnly(path);
  if (!db) return null;
  try {
    const since = new Date(Date.now() - PACKAGE_MAX_DAYS * 86_400_000).toISOString().slice(0, 10);
    const priced: { code: string; shops: number; mid: number }[] = [];
    for (const [code, l] of matched) {
      const forms = padForms(code);
      const where = `code IN (${forms.map(() => '?').join(',')})`;
      const names = db.prepare(`SELECT DISTINCT seller_name AS name, seller_brand AS brand FROM observation WHERE ${where} AND currency = 'CAD'${notPrintout(db)}`).all(...forms) as unknown as Listing[];
      if (names.some((o) => saysOtherVariety(key, l, o))) continue;
      const shops = latestPerStore(pricesRows(db, `${where} AND currency = 'CAD' AND kind = 'regular' AND seen_on >= ?`, [...forms, since]));
      if (shops.length > 0) priced.push({ code, shops: shops.length, mid: shops[Math.floor(shops.length / 2)]!.amount });
    }
    if (priced.length === 0) return null;
    const mids = priced.map((p) => p.mid);
    if (Math.max(...mids) > Math.min(...mids) * SAME_PACKAGE_SPREAD) return null;
    return priced.sort((a, b) => b.shops - a.shops)[0]!.code;
  } finally {
    db.close();
  }
}

/** Runs `scanPriceNames` on a worker thread. Rejects on a worker fault or after SCAN_TIMEOUT_MS. */
export function scanPriceNamesOffThread(path: string, like: string | null): Promise<PriceNameRow[]> {
  return new Promise((resolve, reject) => {
    try {
      scanWorker ??= startScanWorker();
      const id = (scanSeq += 1);
      const timer = setTimeout(() => {
        scanWaiting.delete(id);
        // A scan this slow is stuck or the table is far past what this was built for: stop the thread.
        const stuck = scanWorker;
        scanWorker = null;
        void stuck?.terminate();
        const slow = new Error(`the price scan did not finish in ${SCAN_TIMEOUT_MS / 1000} s`);
        slow.name = 'ScanTimeout';
        reject(slow);
      }, SCAN_TIMEOUT_MS);
      timer.unref();
      scanWaiting.set(id, { resolve, reject, timer });
      scanWorker.postMessage({ id, path, like });
      holdWorker(scanWorker);
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

/**
 * `lookupOwnPrices` with the one scan that grows with the table done on another thread (R15). The
 * answer is the same; the difference is that the server can answer other requests while it waits.
 * A worker fault is reported to `sources.onFault` and the scan then runs on this thread, which is
 * slower but correct, so a broken worker never turns into "no prices".
 */
export async function lookupOwnPricesAsync(typed: string, sources: OwnLookupSources = {}): Promise<OwnLookup> {
  const q = tokensOf(typed);
  const path = sources.pricesDbPath ?? defaultPricesPath();
  if (!q.some((t) => t.length >= 3) || !existsSync(path) || sources.preloadedPriceNames) return lookupOwnPrices(typed, sources);
  let rows: PriceNameRow[] | undefined;
  try {
    rows = await scanPriceNamesOffThread(path, likeWord(q));
  } catch (err) {
    try { sources.onFault?.(err); } catch { /* a faulty reporter must not break a lookup */ }
    // A scan that already ran out of time is not run again on this thread: that would block it for as long again.
    if (err instanceof Error && err.name === 'ScanTimeout') rows = [];
  }
  return lookupOwnPrices(typed, rows ? { ...sources, preloadedPriceNames: rows } : sources);
}

export function lookupOwnPrices(typed: string, sources: OwnLookupSources = {}): OwnLookup {
  const searched: string[] = [];
  const unavailable: string[] = [];
  const q = tokensOf(typed);
  const qSize = sizeFrom(typed);
  if (!q.some((t) => t.length >= 3)) return { match: null, searched, unavailable };
  const like = likeWord(q);
  const candidates: Candidate[] = [];
  const identityOf = (nameT: string[], brandT: string[], size: ComparisonQuantity | null) =>
    `${[...new Set([...nameT, ...brandT])].sort().join(' ')}|${size ? `${Math.round(size.baseValue)}${size.baseUnit}` : ''}`;

  const consider = (c: Omit<Candidate, 'score' | 'identity' | 'size'> & { size?: ComparisonQuantity | null }) => {
    const nameT = tokensOf(c.name);
    const brandT = tokensOf(c.brand?.split(',')[0]);
    const score = scoreOf(q, nameT, brandT);
    if (score === null) return;
    const size = c.size ?? sizeFrom(c.sizeText ?? c.name);
    if (qSize && size && !sameSize(qSize, size)) return;
    candidates.push({ ...c, size, score, identity: identityOf(nameT, brandT, size) });
  };

  let prices: DatabaseSync | null = null;
  let user: DatabaseSync | null = null;
  let ownUser = false;
  try {
    // 1. The crawled and crowd prices file.
    try {
      prices = openReadOnly(sources.pricesDbPath ?? defaultPricesPath());
      if (!prices) throw new Error('missing');
      // R15: `lookupOwnPricesAsync` hands in the rows its worker thread already scanned; otherwise scan here.
      const rows = (sources.preloadedPriceNames ?? scanPriceNames(prices, like)) as unknown as Record<string, unknown>[];
      const db = prices;
      for (const r of rows) {
        const code = text(r.code);
        const seller = String(r.seller);
        const sku = String(r.seller_sku);
        consider({
          name: String(r.seller_name),
          brand: text(r.seller_brand),
          sizeText: null,
          code,
          prices: () =>
            code
              ? pricesRows(db, `code IN (${padForms(code).map(() => '?').join(',')})`, padForms(code))
              : pricesRows(db, 'seller = ? AND seller_sku = ?', [seller, sku]),
        });
      }
      searched.push('prices');
    } catch {
      unavailable.push('prices');
    }

    // 2. The user catalogue.
    try {
      user = sources.userCatalogueDb ?? null;
      if (!user) {
        user = openReadOnly(sources.userCataloguePath);
        ownUser = user !== null;
      }
      if (!user) throw new Error('missing');
      const rows = user
        .prepare(
          `SELECT id, name, brand, orig_value, orig_unit FROM user_product
            ${like ? "WHERE lower(name || ' ' || coalesce(brand, '')) LIKE ?" : ''}`,
        )
        .all(...(like ? [like] : [])) as Record<string, unknown>[];
      const db = user;
      for (const r of rows) {
        const id = Number(r.id);
        const origValue = typeof r.orig_value === 'number' ? r.orig_value : null;
        const origUnit = text(r.orig_unit);
        consider({
          name: String(r.name),
          brand: text(r.brand),
          sizeText: origValue !== null && origUnit ? `${origValue} ${origUnit}` : null,
          size: toComparison(origValue, origUnit),
          code: null,
          prices: () => userRows(db, `u:${id}`, id, null),
        });
      }
      searched.push('user_catalogue');
    } catch {
      unavailable.push('user_catalogue');
    }

    // 3. The big catalogue, for names only: its products are priced by code from the two stores above.
    if (sources.catalogueProbe) {
      try {
        const hits = sources.catalogueProbe({ gtin: null, name: typed, brand: null, tokens: nameTokens(typed) });
        for (const h of hits) {
          consider({
            name: h.name,
            brand: h.brands,
            sizeText: null,
            size: toComparison(h.sizeValue, h.sizeUnit),
            code: h.code,
            prices: () => [
              ...(prices ? pricesRows(prices, `code IN (${padForms(h.code).map(() => '?').join(',')})`, padForms(h.code)) : []),
              ...(user ? userRows(user, `c:${h.code}`, null, h.code) : []),
            ],
          });
        }
        searched.push('catalogue');
      } catch {
        unavailable.push('catalogue');
      }
    }

    // Best first; only a candidate with at least one price can answer.
    candidates.sort((a, b) => b.score - a.score);
    const priced = new Map<Candidate, OwnPrice[]>();
    const pricesFor = (c: Candidate): OwnPrice[] => {
      let got = priced.get(c);
      if (!got) {
        try {
          got = inMarketCurrency(c.prices(), sources.currency);
        } catch {
          got = [];
        }
        priced.set(c, got);
      }
      return got;
    };
    const best = candidates.find((c) => pricesFor(c).length > 0);
    if (!best) return { match: null, searched, unavailable };
    const all = candidates.filter((c) => c.identity === best.identity).flatMap((c) => pricesFor(c));
    const list = latestPerStore(dropWildPooled(all));
    if (list.length === 0) return { match: null, searched, unavailable };
    /*
     * Whether the words single out this product (answer key on the real catalogue, 2026-11-12: "Coconut
     * Milk 400 ml" was answered as Aroy-D's with confidence high while Thai Kitchen's carries the same
     * words; "Tilda Jasmine Rice" as the 250 g bag beside a 907 g one). A rival scores as well and is
     * another brand, or the same brand in another known size. Priced or not: it is still another product.
     */
    const brandKey = (c: Candidate) => tokensOf(c.brand?.split(',')[0]).join(' ');
    const rivals = new Set(
      candidates
        .filter(
          (c) =>
            c !== best &&
            c.score >= best.score - 1e-9 &&
            (brandKey(c) !== brandKey(best) || (c.size !== null && best.size !== null && !sameSize(c.size, best.size))),
        )
        .map((c) => c.identity),
    ).size;
    return {
      match: {
        name: best.name,
        brand: best.brand,
        size: best.sizeText ?? (best.size ? `${best.size.original.value} ${best.size.original.unit}` : null),
        code: best.code,
        score: Math.round(best.score * 1000) / 1000,
        prices: list,
        rivals,
        // The shopper typed a size and this row printed none, so the size was never compared ("Bick's Sweet
        // Green Relish 500ml" answered as the 375 ml jar, 2026-11-12).
        sizeUnconfirmed: qSize !== null && best.size === null,
      },
      searched,
      unavailable,
    };
  } catch {
    return { match: null, searched, unavailable };
  } finally {
    try {
      prices?.close();
    } catch {
      /* already closed */
    }
    if (ownUser) {
      try {
        user?.close();
      } catch {
        /* already closed */
      }
    }
  }
}

/* -------------------------------------------------------- barcode lookup */

/**
 * A scanned barcode, answered from Shin's own data and nothing else.
 *
 * 2026-09-26: two price loads put about 14,000 priced barcodes into
 * `price/data/prices.db`, and nothing in the app could read a price by
 * barcode. This is that read path. Unlike `lookupOwnPrices`, no catalogue row
 * is required or read: most of these barcodes are products the big catalogue
 * does not hold, and that is the case that matters.
 *
 * TWO STORES, both read:
 *   - `observation` in the price file. A barcode lives in `code` only when
 *     the crawl joined the row to a catalogue product; most rows never
 *     joined and keep the barcode in `page_gtin` instead, `code` left NULL
 *     (store.ts's own convention, not a defect). Reading `code` alone would
 *     answer for a few hundred barcodes instead of thousands (checked
 *     2026-09-26: only 323 of BC's 7,555 rows join; 6,108 of New Brunswick's
 *     6,741 are page_gtin-only), so both columns are matched.
 *   - the user catalogue's typed shelf prices (`user_observation`), reached
 *     two ways: by `catalogue_code` when a shopper's scan joined to the big
 *     catalogue, and by `user_product.gtin` -> `product_id` when it did not
 *     (the branch `recordUserScan` takes for a product the catalogue never
 *     named - the same case that matters here).
 *
 * The incoming barcode is canonicalised (`canonicalCode`) and then tried in
 * every spelling a source might hold (bare, 8 for a short code, 12, 13, 14
 * digits), because `page_gtin` is the seller's own unnormalised claim and
 * `user_product.gtin` is stored with its leading zeros stripped. The code's
 * UPC-E / UPC-A twin is tried in the same spellings (`upcTwin`), so a price
 * stored under the short printed code is found from the long one and back.
 *
 * REGIONS ARE NEVER BLENDED. New Brunswick's shelf price is tax-inclusive
 * (`price_cents`, exposed as `amount`, same meaning `amount` carries
 * everywhere else in this file) with the tax-exclusive figure alongside it in
 * `base_price_cents` (exposed as `basePriceCents`); British Columbia
 * publishes only the tax-exclusive figure. Rows are deduped to one per store
 * PER REGION, latest first, never merged across regions.
 *
 * Same rules as `lookupOwnPrices`: never throws, a missing file is a named
 * `unavailable` source, and a price with no currency or no date is not an
 * answer.
 */
export function lookupOwnPricesByBarcode(code: string, sources: OwnLookupSources = {}): OwnLookup {
  const searched: string[] = [];
  const unavailable: string[] = [];
  const canon = canonicalCode((code ?? '').trim());
  if (canon.replace(/\D/g, '') === '') return { match: null, searched, unavailable };
  const forms = padForms(canon);
  const placeholders = forms.map(() => '?').join(',');

  let prices: DatabaseSync | null = null;
  let user: DatabaseSync | null = null;
  let ownUser = false;
  try {
    const all: OwnPrice[] = [];
    let name: string | null = null;
    let brand: string | null = null;
    let sizeText: string | null = null;
    let foundCode: string | null = null;

    // 1. The crawled and crowd prices file: `code` (joined) or `page_gtin`
    // (the far larger unjoined population) matched in every spelling.
    try {
      prices = openReadOnly(sources.pricesDbPath ?? defaultPricesPath());
      if (!prices) throw new Error('missing');
      const rows = prices
        .prepare(
          `SELECT seller, seller_name, seller_brand, store_name, store_city, price_cents, base_price_cents,
                  currency, country, region, seen_on, url, kind, code, page_gtin
             FROM observation
            WHERE (code IN (${placeholders})${forms.map(() => ' OR (code IS NULL AND page_gtin = ?) OR (code IS NOT NULL AND page_gtin = ?)').join('')})${notPrintout(prices)}
            ORDER BY rowid`,
        )
        // An equality per page barcode, each inside a partial index (observation_rejoinable, observation_page_joined):
        // "OR page_gtin IN (...)" has no index and read every price, 480 ms with the server stopped (2026-12-02).
        .all(...forms, ...forms.flatMap((f) => [f, f])) as Record<string, unknown>[];
      for (const r of rows) {
        const cents = money(r.price_cents);
        const currency = text(r.currency);
        const seen = text(r.seen_on);
        const url = text(r.url);
        if (cents === null || currency === null || seen === null || reservedHost(url)) continue;
        const storeName = text(r.store_name);
        const city = text(r.store_city);
        const store = storeName ? (city ? `${storeName} (${city})` : storeName) : text(r.seller);
        if (store === null) continue;
        const kind = r.kind === 'promotional' ? 'promotional' : r.kind === 'regular' ? 'regular' : null;
        all.push({
          store,
          amount: cents / 100,
          currency,
          observedAt: seen,
          url,
          kind,
          from: 'prices',
          trusted: false,
          region: text(r.region),
          country: text(r.country),
          basePriceCents: r.base_price_cents === null || r.base_price_cents === undefined ? null : money(r.base_price_cents),
        });
        if (name === null) {
          name = text(r.seller_name);
          brand = text(r.seller_brand);
          foundCode = text(r.code) ?? text(r.page_gtin);
        }
      }
      searched.push('prices');
    } catch {
      unavailable.push('prices');
    }

    // 2. The user catalogue's typed shelf prices.
    try {
      user = sources.userCatalogueDb ?? null;
      if (!user) {
        user = openReadOnly(sources.userCataloguePath);
        ownUser = user !== null;
      }
      if (!user) throw new Error('missing');

      // 2a. The scan that typed this shelf price joined to the big catalogue.
      const byCode = user
        .prepare(
          `SELECT currency, price_cents, observed_at, device_key, ${netCol(user)}
             FROM user_observation
            WHERE catalogue_code IN (${placeholders})
              AND price_cents IS NOT NULL AND currency IS NOT NULL`,
        )
        .all(...forms) as unknown as ShopperPriceRow[];

      // 2b. It did not: the barcode lives on `user_product.gtin` (stored bare,
      // leading zeros stripped by recordUserScan's own normalizeGtin).
      const products = user
        .prepare(`SELECT id, name, brand, orig_value, orig_unit FROM user_product WHERE gtin IN (${placeholders})`)
        .all(...forms) as Record<string, unknown>[];
      let byProduct: ShopperPriceRow[] = [];
      if (products.length > 0) {
        const idPlaceholders = products.map(() => '?').join(',');
        byProduct = user
          .prepare(
            `SELECT currency, price_cents, observed_at, device_key, ${netCol(user)}
               FROM user_observation
              WHERE product_id IN (${idPlaceholders})
                AND price_cents IS NOT NULL AND currency IS NOT NULL`,
          )
          .all(...products.map((p) => Number(p.id))) as unknown as ShopperPriceRow[];
        if (name === null) {
          const p = products[0];
          name = text(p.name);
          brand = text(p.brand);
          const origValue = typeof p.orig_value === 'number' ? p.orig_value : null;
          const origUnit = text(p.orig_unit);
          sizeText = origValue !== null && origUnit ? `${origValue} ${origUnit}` : null;
        }
      }

      // Requirement 5.9: never one shopper's shop and moment; only a pool of 5+ shoppers, with neither.
      all.push(...poolShopperPrices([...byCode, ...byProduct]));
      searched.push('user_catalogue');
    } catch {
      unavailable.push('user_catalogue');
    }

    const inMarket = inMarketCurrency(all, sources.currency);
    if (inMarket.length === 0) return { match: null, searched, unavailable };
    const list = latestPerStoreRegion(dropWildPooled(inMarket));
    if (list.length === 0) return { match: null, searched, unavailable };
    return {
      match: {
        // No fabricated name: when neither store named the product, the
        // barcode itself is the only fact on hand.
        name: name ?? canon,
        brand,
        size: sizeText,
        code: foundCode ?? canon,
        score: 1,
        prices: list,
      },
      searched,
      unavailable,
    };
  } catch {
    return { match: null, searched, unavailable };
  } finally {
    try {
      prices?.close();
    } catch {
      /* already closed */
    }
    if (ownUser) {
      try {
        user?.close();
      } catch {
        /* already closed */
      }
    }
  }
}
