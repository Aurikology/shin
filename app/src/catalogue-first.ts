/**
 * CATALOGUE FIRST: a barcode is named by Shin's own catalogue and priced by
 * Shin's own prices; when Shin has no price, Claude, with no web search, is
 * asked for a typical range, capped per month. No answer a shopper sees comes
 * from Gemini.
 *
 * RULINGS.md "Catalogue first; Claude, with no web search, is the capped
 * price-range fallback": "Shin names a product from its own catalogue: a
 * barcode by lookup; anything else by reading every piece of text on the object
 * ... returning the top 3 for the shopper to pick ... manual entry when nothing
 * matches. The price range comes from Shin's own data by math". Jamin,
 * 2026-09-28: "We are not using gemini at all for the client side answers".
 *
 * That setting is SHIN_CATALOGUE_FIRST, ON by default since 2026-09-28 (Jamin:
 * "switch on the setting to allow testers to see it"); '0', 'off' or 'false'
 * turns it off, and then nothing in this file runs and `/api/identify`
 * answers exactly as it did before (pinned by
 * test/catalogue-first-route.test.ts). With it on:
 *
 *   BARCODE (`/api/identify?gtin=`), `answerBarcodeFromCatalogue`:
 *     1. the canonical barcode (app/src/barcode.ts `canonicalBarcode`) is looked
 *        up with `Catalogue.byGtin` (catalogue/src/search.ts), the same lookup
 *        the server's `fastLookup` already holds;
 *     2. found: the catalogue row IS the identity. `priceRangeFor`
 *        (price/src/range.ts) computes the range from Shin's own prices. When
 *        its basis is `none`, `askRange` is called once if the caller passed
 *        one; the server passes the capped Claude ask, no web search
 *        (identify/src/range-ask.ts `askTypicalRange`), and only when the range
 *        ladder has no range of its own (requirement 6.1). If that ask fails for
 *        any reason, or no ask is passed, the range comes from the prices of
 *        similar items (`lastRungRange`, low confidence), and with none of those
 *        there is no range (RULINGS "A price range is about the item, or it is
 *        not shown", 2026-12-26). `noRangeReason` keeps the reason code
 *        (`no_shin_prices` when no ask was passed);
 *     3. not found: before anything says so, the item is named elsewhere
 *        (RULINGS.md "A scan never ends with no result", 2026-10-10), in
 *        order: a live Open Food Facts lookup (identity only), a reading
 *        Claude already made of this pack, then the camera frame sent to the
 *        cheapest Claude, no web search, to read the name, brand and size
 *        (`deps.nameElsewhere`, wired in server.ts; the frame comes by
 *        `POST /api/identify/pack`). A name found takes step 2's price ladder
 *        as `named_outside_catalogue`, with `identitySource` saying who named
 *        it. Only when every step failed is it `not_in_catalogue` with manual
 *        entry offered, and `noNameReasons` says why. The Gemini scan call
 *        (`runGeminiScan`) is never made anywhere on this path.
 *
 *   TEXT (`POST /api/match-text`), `matchText`: the lines read off a pack or a
 *     shelf tag go to `topMatchesFromText` (catalogue/src/text-match.ts) with
 *     `recordMiss: false`, and the top 3 come back plus any shelf price read.
 *     The shopper picks one and the client calls the barcode path with that
 *     candidate's barcode.
 *
 * THE ANSWER SHAPE, for the client lane. A barcode on the new path answers:
 *
 *   {
 *     kind: 'catalogue',
 *     outcome: 'catalogue_hit' | 'not_in_catalogue' | 'named_outside_catalogue' | 'frame_wanted',
 *     offerManualEntry: boolean,      // true when nothing named it: not_in_catalogue with no storeIdentity
 *     identitySource?: 'open_food_facts' | 'claude_reading' | 'shopper_picks',   // named_outside_catalogue only
 *     noNameReasons?: string[],       // a miss after the naming steps ran: why each failed
 *     catalogueUp: boolean,           // false: the catalogue is not attached at all, or its lookup threw
 *                                     // ([catalogue-fault] lookup_failed): "we did not look", never "never seen"
 *     barcode: string,                // the canonical digits that were looked up
 *     identity: null | {
 *       name: string, brand: string | null, size: string | null,
 *       barcode: string,              // the catalogue row's own code
 *       category: null | { tag: string, name: string },   // the row's leaf category
 *     },
 *     range: null | {
 *       lowCents: number, highCents: number,
 *       medianCents: number | null,   // null for gemini_typical
 *       n: number | null,             // shops (this_product) or products (category); null for gemini_typical
 *       basis: 'this_product' | 'leaf_category' | 'parent_category' | 'gemini_typical'
 *              | a verdict basis ('category_prior', 'department_prior', ...) | 'fixed_prior',   // last rungs, 3.1
 *       confidence?: 'low',           // last-rung ranges only
 *       category: null | { tag: string, name: string },   // set for the two category bases
 *       currency: string,
 *       unit: string | null,          // gemini_typical only: what one price buys, as the model said
 *     },
 *     rangeSource: 'shin_prices' | 'claude_typical' | 'shin_estimate' | 'fixed_prior' | null,
 *     rangeAskedAt: string | null,    // ISO time of the Claude ask, claude_typical only
 *     noRangeReason: string | null,   // why range is null, e.g. 'monthly_cap_reached'
 *     shelfPrice: null | { cents: number, from: 'weighed_label' },
 *     verdict: null | Verdict,        // price/src/estimate.ts, the design's response contract
 *     storeIdentity: null | { name, brand, size, barcode },   // design case 2 only
 *     ms: number,
 *     scanId?: number,
 *     contributed: boolean,           // the shelf price typed with this request was saved for other shoppers
 *     pricesAdded: number,            // how many prices this device has saved in all, counting this one
 *     contributedWhy?: string,        // a price was typed and not saved: not_identified | weighed_label | already_today
 *                                     //   | typo_guard | probe_device | bad_price | store_unavailable
 *   }
 * (`preview=1` answers `{ kind, outcome, barcode, identity, preview: true, priceKnown: boolean }`: a shop or shopper
 * price is on file for the product. Both are the shopper-prices decision, docs/decisions.md 2026-11-15.)
 *
 * `rangeSource` (and the scan row's `range_source`) says which model answered:
 * `claude_typical` since D-231 (2026-10-10), because the range ask has been
 * Claude since 2026-09-28. Old rows are left as written: `gemini_typical` on a
 * row scanned from 2026-09-28 until this fix is the same Claude ask under its
 * old label (app/src/migrations.ts, version 18, says how to read it).
 * The range's `basis` keeps `gemini_typical` as a historical wire value, not a
 * statement of which model answered: it is what the client
 * (app/public/js/lib/catalogue-range.js) and the native copies built from it
 * already read, so renaming it waits for a client release that reads both.
 *
 * `POST /api/match-text` answers:
 *
 *   {
 *     kind: 'text_match',
 *     catalogueUp: boolean,
 *     candidates: [ { barcode: string | null, productId: string, name: string,
 *                     brand: string | null, size: string | null, score: number } ],  // 0 to 3
 *     shelfPrice: null | { cents: number, forCount: number, text: string },
 *     ms: number,
 *     scanId?: number,
 *   }
 */

import type { DatabaseSync } from 'node:sqlite';
import * as settings from '../../settings/src/index.ts';
import { parentOf, priceRangeFor, readPoolsAside, type RangeResult } from '../../price/src/range.ts';
import type { RangeAskFailure, RangeAskResult, RangeIdentity } from '../../identify/src/range-ask.ts';
import type { CanonicalBarcode } from './barcode.ts';
import type { PluRef } from '../../price/src/plu.ts';
import {
  estimate,
  EMPTY_PRIOR,
  MAX_SIGMA,
  Z10,
  type Basis,
  type ClaudeAskContext,
  type EstimateDeps,
  type EstimateItem,
  type EstimateTrace,
  type Verdict,
} from '../../price/src/estimate.ts';
import { isNeverSentToAModel } from '../../catalogue/src/source-rights.ts';
import { adShortName } from '../../catalogue/src/display-name.ts';
import { onceAsk, shownRange, type RangeAskOutcome } from './distribution.ts';
import { positionalParent, type CategoryFaultKind, type CategoryGuard } from './category-guard.ts';

/* ---------------------------------------------------------------- settings */

/** SHIN_CATALOGUE_FIRST: on unless it reads '0', 'off' or 'false'. Read per call, so a test can flip it. */
export function catalogueFirstOn(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (settings.SHIN_CATALOGUE_FIRST(env) ?? '').trim().toLowerCase();
  return !(v === '0' || v === 'off' || v === 'false');
}

/** Claude estimates a UTC month. 10,000 since 2026-11-21 (Jamin), from 1,000, with the move to Haiku 5.5. */
export const RANGE_ASK_DEFAULT_MONTHLY_CAP = 10_000;
export const RANGE_ASK_DEFAULT_CEILING_CENTS = 2_000_000;

function wholeOr(raw: string | undefined, fallback: number): number {
  const t = (raw ?? '').trim();
  if (t === '') return fallback;
  const n = Number(t);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

/**
 * The monthly cap fails CLOSED: unset or empty is the documented default, but a
 * value that is set and is not a whole number >= 0 ('abc', '-3', '1.5') is 0,
 * so a typo turns the paid ask off rather than opening it to 10,000 a month.
 */
function capOr(raw: string | undefined, fallback: number): number {
  const t = (raw ?? '').trim();
  if (t === '') return fallback;
  const n = Number(t);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

/**
 * The three range-ask settings, as `askTypicalRange`'s deps. The store path is
 * left undefined when unset, so range-ask.ts keeps its own default
 * (`identify/data/range-ask.json`) as the one source of that path.
 */
export function rangeAskSettings(env: NodeJS.ProcessEnv = process.env): {
  monthlyCap: number;
  ceilingCents: number;
  storePath: string | undefined;
} {
  return {
    monthlyCap: capOr(settings.SHIN_RANGE_ASK_MONTHLY_CAP(env), RANGE_ASK_DEFAULT_MONTHLY_CAP),
    ceilingCents: wholeOr(settings.SHIN_RANGE_ASK_CEILING_CENTS(env), RANGE_ASK_DEFAULT_CEILING_CENTS),
    storePath: settings.SHIN_RANGE_ASK_STORE_PATH(env)?.trim() || undefined,
  };
}

export const PACK_READ_DEFAULT_MONTHLY_CAP = 300;

/**
 * The frame-read settings (RULINGS.md "A scan never ends with no result"), as
 * `readPack`'s deps. The cap fails closed exactly as the range ask's does; the
 * store path is left undefined when unset so pack-read.ts keeps its default.
 */
export function packReadSettings(env: NodeJS.ProcessEnv = process.env): { monthlyCap: number; storePath: string | undefined } {
  return {
    monthlyCap: capOr(settings.SHIN_PACK_READ_MONTHLY_CAP(env), PACK_READ_DEFAULT_MONTHLY_CAP),
    storePath: settings.SHIN_PACK_READ_STORE_PATH(env)?.trim() || undefined,
  };
}

/* ------------------------------------------------------------------ faults */

/*
 * A CATALOGUE THAT FAILED MUST NEVER READ AS A CATALOGUE THAT HAS NOTHING.
 *
 * Both faults below sit in front of a shopper, so neither throws and neither blocks the answer.
 * Each is logged once as `[catalogue-fault] <kind> <reason>` and counted; `catalogueFaults()` is
 * what `/api/health` shows, beside the `[category-fault]` counts of category-guard.ts.
 */
const faultCounts: Record<string, number> = {};

function warnCatalogueFault(kind: string, detail: string): void {
  faultCounts[kind] = (faultCounts[kind] ?? 0) + 1;
  console.warn(`[catalogue-fault] ${kind} ${detail}`);
}

/** Lookups and brand reads that failed since start, by kind. Empty means none. */
export function catalogueFaults(): Record<string, number> {
  return { ...faultCounts };
}

/** TEST ONLY: forget the counts. */
export function resetCatalogueFaultsForTests(): void {
  for (const k of Object.keys(faultCounts)) delete faultCounts[k];
}

/* ------------------------------------------------------------------- types */

export interface CategoryRef {
  readonly tag: string;
  readonly name: string;
}

export interface CatalogueIdentity {
  readonly name: string;
  readonly brand: string | null;
  readonly size: string | null;
  readonly barcode: string;
  readonly category: CategoryRef | null;
  /**
   * Loose produce only (a PLU, price/src/plu.ts): `unit` is 'lb' (the price is per pound, the phone offers an amount
   * picker), `plu` the code as printed on the sticker ('3110', '94011'), `organic` true for the 9-prefixed code.
   * `barcode` is the PLU's one key. Absent on every packaged product.
   */
  readonly unit?: 'lb';
  readonly plu?: string;
  readonly organic?: boolean;
}

/** The identity a PLU resolves to, from the PLU list alone. */
export function pluIdentity(plu: PluRef): CatalogueIdentity {
  return { name: plu.name, brand: null, size: null, barcode: plu.key, category: null, unit: 'lb', plu: plu.code, organic: plu.organic };
}

export interface CatalogueRange {
  readonly lowCents: number;
  readonly highCents: number;
  readonly medianCents: number | null;
  readonly n: number | null;
  /**
   * The first four are the range ladder's and Claude's. The rest are the LAST RUNGS: when
   * neither Pexi's prices nor Claude gave a range, the range is the prices of similar items, p10 to
   * p90, under that ladder's basis (`category_prior`, `department_prior`, ..., or `fixed_prior` when
   * that ladder set its pool aside). With no similar item there is no range (2026-12-26). Those always carry `confidence: 'low'`. A client that does not
   * know a basis does not draw it (catalogue-range.js `usableRange`) and says `noRangeReason` instead.
   */
  readonly basis: 'this_product' | 'leaf_category' | 'parent_category' | 'gemini_typical' | Basis | 'fixed_prior';
  readonly category: CategoryRef | null;
  readonly currency: string;
  readonly unit: string | null;
  /** Present on a last-rung range only, always 'low' (requirement 1.8). */
  readonly confidence?: 'low';
}

/**
 * `claude_slow`: the ask outlived the verdict's wait; the answer went out without it.
 * `pool_too_wide` (D-233): the only Pexi basis was a category pool too wide to mean anything, and
 * Claude did not answer, so there is no range and no verdict: the estimate is too thin to judge a price.
 */
export type NoRangeReason = RangeAskFailure | 'rate_limited' | 'no_shin_prices' | 'claude_slow' | 'pool_too_wide' | 'unusable_claude_range';

export interface CatalogueAnswer {
  readonly kind: 'catalogue';
  /**
   * `named_outside_catalogue`: the catalogue lacks it and Open Food Facts or Claude's reading of the pack
   * named it (`identitySource` says which). `frame_wanted`: nothing named it yet and the client said it holds
   * a frame, so it is asked to send it to `POST /api/identify/pack` before anything says "not found".
   */
  readonly outcome: 'catalogue_hit' | 'not_in_catalogue' | 'named_outside_catalogue' | 'frame_wanted';
  readonly offerManualEntry: boolean;
  readonly catalogueUp: boolean;
  readonly barcode: string;
  readonly identity: CatalogueIdentity | null;
  readonly range: CatalogueRange | null;
  /**
   * `shin_estimate`: a last-rung range from the verdict ladder's bell over Pexi's data;
   * `national_average`: the verdict's bell when it stood on Statistics Canada's average (`nationalAverage` says which);
   * `fixed_prior`: a bell around the middle of similar items' prices (the name on the wire is historic).
   */
  readonly rangeSource: 'shin_prices' | 'claude_typical' | 'shin_estimate' | 'national_average' | 'fixed_prior' | null;
  readonly rangeAskedAt: string | null;
  /**
   * Why neither Pexi's own prices nor Claude gave a range. Kept when a last-rung range stands in,
   * so the reason is never lost and a client that cannot draw that range still says it.
   */
  readonly noRangeReason: NoRangeReason | null;
  readonly shelfPrice: { readonly cents: number; readonly from: 'weighed_label' } | null;
  /**
   * Loose produce (a PLU): 'lb', the whole answer is per pound (`verdict.perUnit.label` is 'per lb'). Absent on every
   * packaged product. The same word is on `identity.unit`.
   */
  readonly unit?: 'lb';
  /**
   * The price verdict as a distribution (docs/verdict-distribution-design-2026-09-30.md,
   * price/src/estimate.ts). Set on every catalogue hit; on a barcode missing
   * from the catalogue, set only when Shin holds a store price for it (design
   * case 2), else null and the client asks for the name (case 6).
   */
  readonly verdict: Verdict | null;
  /**
   * Design case 2: a barcode the catalogue lacks but a store prices, named by
   * the store's own product name. Null on every other answer.
   */
  readonly storeIdentity: { readonly name: string; readonly brand: string | null; readonly size: string | null; readonly barcode: string } | null;
  /** Who named an item the catalogue lacks. Absent on a catalogue hit and on a miss. */
  readonly identitySource?: NamedElsewhere['source'];
  /** Why nothing named the item, one code per step tried (`off_not_found`, `no_frame`, `claude_monthly_cap_reached`). Present only after those steps ran. */
  readonly noNameReasons?: readonly string[];
  /**
   * D-233: the category pool set aside as too wide to price this item (width-flag.ts), with the
   * prices it holds, ascending, scaled to this item's size: context for "Prices Pexi has seen",
   * never a centre, a range or a zone. Present only when a pool was set aside.
   */
  readonly widePool?: { readonly category: CategoryRef | null; readonly n: number; readonly cents: readonly number[] };
  /**
   * The verdict stood on Statistics Canada's monthly average (basis `national_average`): which of its
   * products, the place (a province, or Canada) and the month, and the average as StatCan prints it for
   * its own size. The client words its source line from these. Present only then.
   */
  readonly nationalAverage?: {
    readonly product: string;
    readonly place: string;
    readonly month: string;
    readonly averageCents: number;
    /** A premium version (organic, free-run ...): its own measured factor was used. */
    readonly premium: boolean;
    /** The item had no size, so the product's own size (a dozen, 454 g) was assumed and the range is wider. */
    readonly sizeAssumed: boolean;
  };
}

/** What the scan row gets beside the answer (migration 18). */
export interface CatalogueRecord {
  readonly resolvedCode: string | null;
  readonly resolvedLabel: string | null;
  readonly outcome: 'answered' | 'refused';
  readonly failureClass: 'not_in_catalogue' | 'no_price' | null;
  readonly answerPath: 'catalogue_hit' | 'not_in_catalogue' | 'open_food_facts' | 'claude_reading' | 'shopper_picks' | 'frame_wanted';
  readonly rangeSource: 'shin_prices' | 'claude_typical' | 'none' | null;
  readonly rangeBasis: string | null;
  readonly rangeMissReason: string | null;
  /** The verdict shown, or null (migration 19 records its basis, confidence and zone). */
  readonly verdict: Verdict | null;
  /** Design case 9: the catalogue and the store row disagree on size; the caller logs it. */
  readonly conflict: EstimateTrace['conflict'];
  /** SHADOW (D-280 probe C): the estimate's cross-border range, written on the scan row, never shown. */
  readonly crossBorder?: EstimateTrace['crossBorder'];
  /**
   * Category faults the serve-time check found on this answer (category-guard.ts).
   * Present only when there are some; absent means none were found OR the check
   * was off, which `/api/health` says separately.
   */
  readonly categoryFaults?: readonly CategoryFaultKind[];
}

/** A name for a barcode the catalogue lacks, found by Open Food Facts or read off the pack by Claude. */
export interface NamedElsewhere {
  readonly name: string;
  readonly brand: string | null;
  readonly size: string | null;
  readonly source: 'open_food_facts' | 'claude_reading' | 'shopper_picks';
}

/**
 * What the steps after a catalogue miss found: a name, or every reason they did not, in the order tried.
 * `frameWanted`: the next step needs the camera frame, and the client said it holds one.
 */
export type NameElsewhereResult =
  | { readonly ok: true; readonly named: NamedElsewhere }
  | { readonly ok: false; readonly reasons: readonly string[]; readonly frameWanted: boolean };

/** The fields of a catalogue row this path reads. `Catalogue.byGtin`'s `Candidate` has all of them. */
export interface CatalogueRow {
  readonly code: string;
  readonly name: string;
  readonly nameEn?: string | null;
  readonly brands: string | null;
  readonly quantity: string | null;
  readonly sizeValue?: number | null;
  readonly sizeUnit?: string | null;
  readonly leafCategory: string | null;
  readonly categoryPath: readonly string[];
  /** `product.source` of the catalogue row, when the lookup gives it (catalogue/src/source-rights.ts says what a source allows). */
  readonly source?: string | null;
}

export interface BarcodeDeps {
  /** `Catalogue.byGtin`, as the server's `fastLookup` holds it. Null when no catalogue is attached. */
  readonly lookup: { byGtin(code: string): unknown } | null;
  /** The price database, read-only. Null when it could not be opened: the ladder is then `none`. */
  readonly prices: DatabaseSync | null;
  /** The catalogue handle `priceRangeFor` reads categories from. Optional. */
  readonly catalogue: DatabaseSync | null;
  /** The market's ISO country code, or null when unknown (never defaulted). */
  readonly country: string | null;
  /** Currency of the prices used. */
  readonly currency: string;
  /** ISO date the range is for. */
  readonly asOf: string;
  /**
   * One capped Claude range ask, no tools, or absent for none. The server wraps
   * `askTypicalRange` with its settings and the paid-call limiter. No shopper
   * answer comes from Gemini (Jamin, 2026-09-28).
   */
  readonly askRange?: (identity: RangeIdentity) => Promise<RangeAskResult | { ok: false; reason: 'rate_limited' }>;
  /** The shopper's province or state as they chose it ("British Columbia"), or null. */
  readonly region?: string | null;
  /** The shelf price and the shopper's own lines, when the request carried them. */
  readonly shopper?: { readonly cents: number; readonly thresholds?: unknown } | null;
  /** Places a name in a category (the catalogue search), for design cases 2 and 5. */
  readonly sortName?: EstimateDeps['sortName'];
  /** How long the verdict waits for Claude before moving down the ladder. */
  readonly claudeWaitMs?: number;
  /**
   * The Statistics Canada rung (price/src/statcan.ts), or absent for none. The server passes it only when
   * the client said it can show that source (`knows=national_average`): a build that cannot word it
   * refuses a basis it does not know, so for that build the ladder stays exactly as it was.
   */
  readonly nationalAverage?: EstimateDeps['nationalAverage'];
  /**
   * The serve-time category safeguard (category-guard.ts). When an answer used a
   * parent rung it checks the parent against the taxonomy, logs and counts any
   * fault, and never changes the answer. Absent: no check, and no claim of one.
   */
  readonly categoryGuard?: CategoryGuard;
  /**
   * The steps after a catalogue miss (RULINGS.md "A scan never ends with no result"): a live Open Food Facts
   * lookup, a saved Claude reading, the frame read by Claude. The server wires them; absent, a miss is a miss.
   */
  readonly nameElsewhere?: (gtin: string, opts?: { readonly freeOnly?: boolean; /** A store's own scale label: no public list may name it. */ readonly storeOwn?: boolean }) => Promise<NameElsewhereResult>;
  /**
   * Learned barcode links (docs/decisions.md 2026-11-15): the catalogue code shoppers' picks have tied to a barcode
   * the catalogue lacks (`learnedPickFor`, scans.ts, holds the trust rule), or null. Asked only on a catalogue miss
   * with no store price, so it never overrides a barcode the catalogue knows. Absent: no learned links.
   */
  readonly learnedPick?: (gtin: string) => string | null;
  /**
   * Shoppers' prices for a product as one voice (price/src/shopper-prices.ts), handed to the estimate for a product the
   * catalogue names. Absent: no shopper prices (decisions 2026-11-15, "Shopper prices").
   */
  readonly shopperVoice?: EstimateDeps['shopperVoice'];
  /**
   * How sure Pexi is that this barcode is the shopper's product (see `Identity`). Absent: a scanned or
   * picked barcode, which is `sure`. A barcode that came from a loose text match must say `guess`.
   */
  readonly identity?: Identity;
}

/**
 * The verdict a shopper may be shown from an estimate (D-233). A too-thin one
 * (the only pool was too wide and Claude did not answer) is null: its bell is a
 * prior, and a client places a typed price on any bell it is handed, so the
 * only way to show no zone is to send no verdict. Logged loudly and counted
 * with the reason. Every route that answers from `estimate` goes through here.
 */
export function shownVerdict(est: Awaited<ReturnType<typeof estimate>> | null, where: string): Verdict | null {
  if (!est) return null;
  // 3.3: no price in the item's department and no Claude answer: the bell is the fixed empty prior, so no
  // verdict either. Missing data, not a fault, so it is not logged; the scan row records the miss.
  if (est.trace.noPrices) return null;
  const thin = est.trace.tooThin;
  if (!thin) return est.verdict;
  const w = est.trace.widePool;
  const pool = w ? `${w.rung} ${w.tag} n=${w.n} ${w.cents[0]}..${w.cents[w.cents.length - 1]} cents` : 'a pool';
  warnCatalogueFault('pool_too_wide', `${where} estimate too thin: ${pool} set aside as too wide, Claude ${thin.why}; no verdict shown`);
  return null;
}

/**
 * HOW SURE PEXI IS THAT THIS IS THE PRODUCT (bug sweep 2026-11-11, D-270; Jamin: one fix for the
 * whole class, not one per route). `sure`: the product was identified by a barcode, a shopper's
 * pick, or a typed name the catalogue resolved to one product of one size. `guess`: anything
 * else, e.g. a loose text match ("milk" matched to a coconut milk) or a pack-text best guess.
 */
export type IdentityGrade = 'sure' | 'guess';
export interface Identity {
  readonly grade: IdentityGrade;
  /** The shopper's own words, which a guess is priced from instead of the guessed product. */
  readonly words?: string | null;
}

/**
 * THE ONE PLACE A GUESSED PRODUCT IS KEPT FROM BEING PRICED AS THAT PRODUCT. Every route into
 * `estimate` comes through here. A guess is priced as the kind of thing the shopper's words name
 * (no barcode, brand or size from the guessed product, so none of its own prices), and its answer
 * is never more than "Not fully confident"; it still answers (RULINGS "Always answer"). A caller
 * that states no identity gets `guess`: a new route cannot overclaim by forgetting to say.
 */
function itemFor(item: EstimateItem, identity: Identity | undefined): EstimateItem {
  if (identity?.grade === 'sure') return item;
  const words = identity?.words?.trim() || item.name || null;
  return {
    barcode: null,
    name: words,
    brand: null,
    size: null,
    leafCategory: null,
    categoryPath: null,
    region: item.region ?? null,
    country: item.country ?? null,
    currency: item.currency ?? null,
    asOf: item.asOf,
    ...(item.weighed !== undefined ? { weighed: item.weighed } : {}),
    ...(item.weighedUnit !== undefined ? { weighedUnit: item.weighedUnit } : {}),
  };
}

/** A barcode the shopper scanned or picked: the strongest identity there is. */
const BARCODE_IN_HAND: Identity = { grade: 'sure' };

/** The verdict, never a throw: an estimate that fails for any reason is null and the answer still goes out. */
export async function safeEstimate(
  item: EstimateItem,
  shopper: Parameters<typeof estimate>[1],
  deps: Parameters<typeof estimate>[2],
  identity?: Identity,
): Promise<Awaited<ReturnType<typeof estimate>> | null> {
  try {
    const est = await estimate(itemFor(item, identity), shopper, deps);
    if (identity?.grade === 'sure' || est.verdict.confidence === 'low') return est;
    return { ...est, verdict: { ...est.verdict, confidence: 'low' } };
  } catch (err) {
    // Never blocks the shopper, never silent: the fault is logged with the fixed tag.
    console.error(`[category-fault] estimate_failed - ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

/**
 * The category guard's taxonomy, never a throw. A guard that throws is logged and counted
 * (`taxonomy_failed`) and the ladders run without a taxonomy, which they already handle by flagging
 * `parent_unchecked`. Found by the 3.1 random-input test: a throwing guard took the whole answer down.
 */
function safeTaxonomy(guard: CategoryGuard | undefined): ReturnType<CategoryGuard['taxonomy']> {
  if (!guard) return null;
  try {
    return guard.taxonomy() ?? null;
  } catch (err) {
    warnCatalogueFault('taxonomy_failed', err instanceof Error ? err.message : String(err));
    return null;
  }
}

/**
 * THE LAST RUNGS (requirement 3.1). Called only when neither
 * Pexi's own prices (the range ladder) nor Claude gave a range. In order:
 *   1. the verdict ladder's own bell, p10 to p90, under its basis: the item's own prices, another
 *      size, its category, its brand, the widest category it sits in, or every priced product in its
 *      department. This is still Pexi's data (`shin_estimate`);
 *   2. a too-thin estimate (D-233: its only pool was set aside as too wide): the broad guess around the
 *      MIDDLE of that pool's prices, still `fixed_prior`, so no verdict, no typical price and no zone word
 *      is ever read off it. Until 2026-12-25 it was the fixed $10 bell, which ignored the similar prices
 *      Pexi held (Jamin's Coconut Palm drink: shelf $4.00, similar items from $4.09, shown "$5.76 to
 *      $17.35"). Measured that day on 218 priced products with their own price held out: the fixed bell
 *      held the real price 31% of the time, the pool's middle 73% (typical miss x2.51 against x1.39);
 *   3. nothing at all: null, no range. Until 2026-12-26 this was the fixed $10 bell, the same "$5.76 to $17.35"
 *      over a case of water as over anything else (Jamin: "why would pexi give a broad guess"; RULINGS "A price
 *      range is about the item, or it is not shown").
 * Every last-rung range is `confidence: 'low'` (1.8). Never throws.
 */
export function lastRungRange(
  est: Awaited<ReturnType<typeof estimate>> | null,
  currency: string,
): { range: CatalogueRange; source: 'shin_estimate' | 'national_average' | 'fixed_prior' } | null {
  const v = est?.verdict ?? null;
  const cur = v?.currency || (currency ?? '').trim().toUpperCase() || 'CAD';
  // D-233: a too-thin bell is drawn from a prior, so it is never the range; rung 2 or 3 below answers.
  if (v && !est!.trace.noPrices && !est!.trace.tooThin && Number.isFinite(v.p10Cents) && Number.isFinite(v.p90Cents)) {
    const low = Math.max(1, Math.round(v.p10Cents));
    const high = Math.max(low, Math.round(v.p90Cents));
    return {
      range: { lowCents: low, highCents: high, medianCents: Math.round(v.centreCents) || null, n: v.n, basis: v.basis, category: null, currency: cur, unit: null, confidence: 'low' },
      // Statistics Canada's average is public data, not Pexi's: the answer says so.
      source: v.basis === 'national_average' ? 'national_average' : 'shin_estimate',
    };
  }
  // RULINGS "A price range is never wider than one product's prices across shops": this bell is held to
  // MAX_SIGMA like the verdict's (it was $2.78 to $36.02 before 2026-11-15). The doubt is said by `confidence: 'low'`.
  const sigma = Math.min(EMPTY_PRIOR.sigmaLog, MAX_SIGMA);
  // Only a category's own prices: a brand pool is a markup guess, and was not what was measured.
  const wide = est?.trace.tooThin ? est.trace.widePool : null;
  const pool = wide && wide.rung !== 'brand_markup' ? [...wide.cents].sort((a, b) => a - b) : [];
  if (pool.length === 0) return null;
  const half = Math.floor(pool.length / 2);
  const centre = pool.length % 2 ? pool[half]! : Math.sqrt(pool[half - 1]! * pool[half]!);
  const low = Math.max(1, Math.round(centre * Math.exp(-Z10 * sigma)));
  const high = Math.max(low, Math.round(centre * Math.exp(Z10 * sigma)));
  return {
    range: { lowCents: low, highCents: high, medianCents: null, n: pool.length, basis: 'fixed_prior', category: null, currency: cur, unit: null, confidence: 'low' },
    source: 'fixed_prior',
  };
}

/** The answer's `nationalAverage` field, when the shown verdict stood on Statistics Canada's average. */
function nationalAverageOf(
  verdict: Verdict | null,
  est: Awaited<ReturnType<typeof estimate>> | null,
): { nationalAverage?: NonNullable<CatalogueAnswer['nationalAverage']> } {
  const na = est?.trace.nationalAverage ?? null;
  if (!verdict || verdict.basis !== 'national_average' || !na) return {};
  return {
    nationalAverage: {
      product: na.product,
      place: na.place,
      month: na.month,
      averageCents: na.averageCents,
      premium: na.premium === true,
      sizeAssumed: na.sizeAssumed === true,
    },
  };
}

/** A Claude range a shopper may be shown: whole positive cents, low <= high, in the answer's currency. */
export function usableClaudeRange(r: unknown, currency: string): r is { lowCents: number; highCents: number; currency: string; unit: string; askedAt: string } {
  if (!r || typeof r !== 'object') return false;
  const x = r as { lowCents?: unknown; highCents?: unknown; currency?: unknown };
  const want = (currency ?? '').trim().toUpperCase() || 'CAD';
  return (
    Number.isInteger(x.lowCents) &&
    Number.isInteger(x.highCents) &&
    (x.lowCents as number) > 0 &&
    (x.lowCents as number) <= (x.highCents as number) &&
    x.currency === want
  );
}

/* ----------------------------------------------------------------- helpers */

/** "en:peanut-butters" -> "Peanut butters". Same rule as search.ts's labelForTag, which this avoids importing (it loads the vector extension). */
export function categoryName(tag: string): string {
  const label = tag.toLowerCase().replace(/^[a-z]{2}:/, '').replace(/-/g, ' ');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/**
 * A category as the English-UI shopper reads it (D38). The catalogue's leaf is
 * often a French Open Food Facts tag ("fr:boisson-alcoolisee", 503 thousand
 * products), and stripping the prefix showed French words to an English reader.
 * A non-English tag is replaced by the nearest English ancestor on the row's own
 * path ("en:alcoholic-beverages"); with no English ancestor the name is empty, and
 * the sheet then says the shorter line with no category in it rather than a
 * French one.
 */
export function categoryRef(tag: string | null | undefined, path: readonly string[] = []): CategoryRef | null {
  if (!tag) return null;
  if (!/^[a-z]{2}:/i.test(tag) || /^en:/i.test(tag)) return { tag, name: categoryName(tag) };
  // Start at the tag's own place on the path (its nearest ancestor), else at the leaf end.
  const at = path.lastIndexOf(tag);
  for (let i = at >= 0 ? at - 1 : path.length - 1; i >= 0; i--) {
    const up = path[i];
    if (typeof up === 'string' && /^en:/i.test(up)) return { tag: up, name: categoryName(up) };
  }
  return { tag, name: '' };
}

function isRow(v: unknown): v is CatalogueRow {
  return !!v && typeof v === 'object' && typeof (v as CatalogueRow).code === 'string' && typeof (v as CatalogueRow).name === 'string';
}

/**
 * A row as the price ladder reads it: a field of the wrong type is read as absent, never trusted
 * into a `.length` or a `.split`. Found by the 3.1 random-input test (a row with no category path
 * threw before any rung ran).
 */
function normaliseRow(row: CatalogueRow): CatalogueRow {
  const s = (v: unknown): string | null => (typeof v === 'string' ? v : null);
  const path = Array.isArray(row.categoryPath) ? row.categoryPath.filter((t): t is string => typeof t === 'string') : [];
  return {
    code: row.code,
    name: row.name,
    nameEn: s(row.nameEn),
    brands: s(row.brands),
    quantity: s(row.quantity),
    sizeValue: typeof row.sizeValue === 'number' ? row.sizeValue : null,
    sizeUnit: s(row.sizeUnit),
    leafCategory: s(row.leafCategory),
    categoryPath: path,
    source: s(row.source),
  };
}

function identityOf(row: CatalogueRow): CatalogueIdentity {
  const brand = (row.brands ?? '').split(',')[0]?.trim() || null;
  const size =
    row.quantity?.trim() ||
    (typeof row.sizeValue === 'number' && row.sizeUnit ? `${row.sizeValue} ${row.sizeUnit}` : null);
  const leaf = row.leafCategory ?? row.categoryPath[row.categoryPath.length - 1] ?? null;
  return { name: (row.nameEn ?? row.name).trim(), brand, size, barcode: row.code, category: categoryRef(leaf, row.categoryPath) };
}

/**
 * An identity as the shopper reads it: a name that reads like an advert is shortened to brand, product and
 * size (catalogue/src/display-name.ts adShortName). DISPLAY ONLY: pricing and matching read the identity
 * `identityOf` built, never this one.
 */
export function shownIdentity<T extends { name: string; brand: string | null; size: string | null }>(id: T): T {
  const name = adShortName(id.name, id.brand, id.size);
  return name === id.name ? id : { ...id, name };
}

/** The same for the bare name a typed answer prints (`ownMatch`, the grounded block). */
export function shownName(name: string, brand: string | null, size: string | null): string {
  return adShortName(name, brand, size);
}

function labelOf(id: CatalogueIdentity): string {
  const withBrand = id.brand && !id.name.toLowerCase().includes(id.brand.toLowerCase()) ? `${id.brand} ${id.name}` : id.name;
  return [withBrand, id.size].filter(Boolean).join(' ');
}

function fromShinPrices(r: Exclude<RangeResult, { basis: 'none' }>, path: readonly string[] = []): CatalogueRange {
  return {
    lowCents: r.lowCents,
    highCents: r.highCents,
    medianCents: r.medianCents,
    n: r.n,
    basis: r.basis,
    category: r.basis === 'this_product' ? null : categoryRef(r.category, path),
    currency: r.currency,
    unit: null,
  };
}

/* ------------------------------------------------------------------ barcode */

/**
 * D-262: what a barcode the catalogue knows IS, from its catalogue row alone. The preview (`preview=1`,
 * the name on the price pad) needs nothing more, and taking the full answer for it ran the whole price
 * ladder (the verdict estimate and the range card, which reads every price in the window for the category
 * pools) only to throw the result away: the live Oreo preview took 3.3 s. Null when the catalogue does
 * not hold the code or the lookup throws; the caller then takes the full answer, which logs a failed
 * lookup loudly and names a miss from a store price or Open Food Facts.
 */
export function catalogueHitIdentity(barcode: CanonicalBarcode, lookup: BarcodeDeps['lookup']): CatalogueIdentity | null {
  // Loose produce is named from the PLU list, no catalogue needed.
  if (barcode.how === 'plu' && barcode.plu) return pluIdentity(barcode.plu);
  if (!lookup) return null;
  let hit: unknown;
  try {
    hit = lookup.byGtin(barcode.gtin);
  } catch (err) {
    // Loud, then the full answer takes over (category check A7: no silent catch here).
    console.error('catalogue preview lookup failed:', err);
    return null;
  }
  if (isRow(hit)) return shownIdentity(identityOf(normaliseRow(hit)));
  // An 8-digit code read as UPC-E that the catalogue does not hold: its EAN-8 reading may be the one it has (barcode.ts `alternate`).
  return barcode.alternate ? catalogueHitIdentity(barcode.alternate, lookup) : null;
}

/**
 * The catalogue-first answer to one scanned barcode. Never throws: a broken
 * price file is a `none` ladder, a failed ask is a reason code.
 */
export async function answerBarcodeFromCatalogue(
  barcode: CanonicalBarcode,
  deps: BarcodeDeps,
): Promise<{ answer: CatalogueAnswer; record: CatalogueRecord }> {
  const first = await answerOneReading(barcode, deps, false);
  const alt = barcode.alternate;
  // An 8-digit code that reads as a UPC-E and as an EAN-8: when the UPC-E expansion found nothing anywhere (catalogue,
  // store price, US index, Open Food Facts, saved reading), the EAN-8 reading gets the same free steps before "not found".
  if (!alt || first.answer.verdict || (first.answer.outcome !== 'not_in_catalogue' && first.answer.outcome !== 'frame_wanted')) return first;
  const second = await answerOneReading(alt, deps, true);
  return second.answer.outcome === 'catalogue_hit' || second.answer.outcome === 'named_outside_catalogue' ? second : first;
}

/** One reading of a barcode, answered. `freeOnly`: the retry of a second reading, which never spends a Claude call. */
async function answerOneReading(
  barcode: CanonicalBarcode,
  deps: BarcodeDeps,
  freeOnly: boolean,
): Promise<{ answer: CatalogueAnswer; record: CatalogueRecord }> {
  const embedded = barcode.how === 'variable_measure' ? (barcode.variableMeasure?.embeddedPriceCents ?? null) : null;
  const shelfPrice = embedded !== null ? { cents: embedded, from: 'weighed_label' as const } : null;

  /*
   * Loose produce: a PLU is named by the PLU list and priced per lb through the ordinary ladder, keyed by the PLU's
   * one key (the key its Project Hammer prices are stored under). It is a hit as far as the shopper is concerned.
   */
  if (barcode.how === 'plu' && barcode.plu) {
    const id = pluIdentity(barcode.plu);
    const out = await priceIdentity({ code: id.barcode, name: id.name, brands: null, quantity: null, leafCategory: null, categoryPath: [] }, id.barcode, id.barcode, deps, null, 'lb', {
      outcome: 'catalogue_hit',
      answerPath: 'catalogue_hit',
      identitySource: null,
    });
    return { answer: { ...out.answer, unit: 'lb', identity: { ...(out.answer.identity ?? id), unit: 'lb', plu: id.plu, organic: id.organic } }, record: out.record };
  }

  let row: CatalogueRow | null = null;
  // True when the lookup itself threw: the catalogue was asked and could not answer, which is
  // not the same as answering "never seen". It reads as `catalogueUp: false` ("we did not look").
  let lookupFailed = false;
  if (deps.lookup) {
    try {
      const hit = deps.lookup.byGtin(barcode.gtin);
      row = isRow(hit) ? normaliseRow(hit) : null;
    } catch (err) {
      row = null;
      lookupFailed = true;
      warnCatalogueFault('lookup_failed', `${barcode.gtin} ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (!row) {
    /*
     * Design case 2: a barcode the catalogue lacks can still be one a store
     * prices (7,211 BC liquor rows). Its verdict is built from that price under
     * the store's own product name, sorted into a category by name.
     */
    let verdict: Verdict | null = null;
    let storeIdentity: CatalogueAnswer['storeIdentity'] = null;
    let storeEstimate: Awaited<ReturnType<typeof estimate>> | null = null;
    if (deps.prices) {
      const est = await safeEstimate(
        {
          barcode: barcode.gtin,
          region: deps.region ?? null,
          country: deps.country,
          currency: deps.currency,
          asOf: deps.asOf,
        },
        deps.shopper ?? null,
        {
          prices: deps.prices,
          catalogue: deps.catalogue,
          sortName: deps.sortName,
          taxonomy: safeTaxonomy(deps.categoryGuard),
          ...(deps.nationalAverage ? { nationalAverage: deps.nationalAverage } : {}),
        },
        deps.identity ?? BARCODE_IN_HAND,
      );
      // A barcode named only by the other currency's rows (price/src/estimate.ts names it from them) has no dots here:
      // its verdict is the cross_border range, and it is named all the same.
      if (est && est.trace.name && (est.verdict.dots.length > 0 || est.verdict.basis === 'cross_border')) {
        verdict = est.verdict;
        storeIdentity = { name: est.trace.name, brand: est.trace.brand, size: est.trace.size, barcode: barcode.gtin };
        storeEstimate = est;
      }
    }

    /*
     * RULINGS.md "A scan never ends with no result" (2026-10-10): when nothing
     * of Pexi's names the barcode, it is named elsewhere before "not found" is
     * ever said, in order: a live Open Food Facts lookup, a reading Claude
     * already made of this pack, then the frame sent to Claude to read now
     * (`deps.nameElsewhere`, wired in server.ts). A name found there takes the
     * ordinary price ladder below (`answerNamedItem`). Typing the name is the
     * last step, and the reasons every step failed travel on the answer.
     */
    let noName: Extract<NameElsewhereResult, { ok: false }> | null = null;
    // Shoppers' picks: the product 2 or more devices named for this very barcode, found in the catalogue by its own code.
    const learned = !verdict && deps.lookup && deps.learnedPick ? learnedNamed(barcode.gtin, deps) : null;
    if (learned) return answerNamedItem(learned, barcode.gtin, barcode.gtin, deps, shelfPrice, barcode.how === 'variable_measure');
    if (!verdict && deps.nameElsewhere) {
      let named: NameElsewhereResult;
      try {
        named = await deps.nameElsewhere(barcode.gtin, { freeOnly, storeOwn: barcode.how === 'variable_measure' });
      } catch (err) {
        warnCatalogueFault('name_elsewhere_failed', `${barcode.gtin} ${err instanceof Error ? err.message : String(err)}`);
        named = { ok: false, reasons: ['name_elsewhere_threw'], frameWanted: false };
      }
      if (named.ok) return answerNamedItem(named.named, barcode.gtin, barcode.gtin, deps, shelfPrice, barcode.how === 'variable_measure');
      noName = named;
    }

    if (noName?.frameWanted) {
      // The client holds a frame and has not sent it: it is asked for it, and nothing here says "not found" yet.
      return {
        answer: {
          ...emptyAnswer(barcode.gtin, deps.lookup !== null && !lookupFailed, shelfPrice),
          outcome: 'frame_wanted',
          offerManualEntry: false,
          noNameReasons: noName.reasons,
        },
        record: { ...missRecord(null, null), answerPath: 'frame_wanted', rangeMissReason: `no_name:${noName.reasons.join(',')}` },
      };
    }
    // 3.1: a store-named item (design case 2) is named, so it carries a range: its verdict's own bell.
    const storeRange = storeEstimate ? lastRungRange(storeEstimate, deps.currency) : null;
    return {
      answer: {
        ...emptyAnswer(barcode.gtin, deps.lookup !== null && !lookupFailed, shelfPrice),
        verdict,
        storeIdentity,
        // A store named it, so there is no name to ask for. The phone reads `true` as "nothing can name this" and takes
        // the price pad away before the shopper has typed (2026-12-26, 1 in 8 of the U.S. codes tried live).
        offerManualEntry: storeIdentity === null,
        ...(storeRange ? { range: storeRange.range, rangeSource: storeRange.source } : {}),
        ...(noName ? { noNameReasons: noName.reasons } : {}),
        ...nationalAverageOf(verdict, storeEstimate),
      },
      record: {
        ...missRecord(verdict, storeIdentity ? [storeIdentity.name, storeIdentity.size].filter(Boolean).join(' ') : null),
        resolvedCode: storeIdentity ? barcode.gtin : null,
        rangeMissReason: noName ? `no_name:${noName.reasons.join(',')}` : null,
      },
    };
  }

  return priceIdentity(row, row.code, barcode.gtin, deps, shelfPrice, barcode.how === 'variable_measure', {
    outcome: 'catalogue_hit',
    answerPath: 'catalogue_hit',
    identitySource: null,
  });
}

/** The product shoppers' picks tied to this barcode, named from its catalogue row, or null. Never throws. */
function learnedNamed(gtin: string, deps: BarcodeDeps): NamedElsewhere | null {
  try {
    const code = deps.learnedPick?.(gtin) ?? null;
    if (!code || code === gtin) return null;
    const hit = deps.lookup?.byGtin(code);
    if (!isRow(hit)) return null;
    const id = identityOf(normaliseRow(hit));
    return { name: id.name, brand: id.brand, size: id.size, source: 'shopper_picks' };
  } catch (err) {
    warnCatalogueFault('learned_pick_failed', `${gtin} ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

/** A miss answer with nothing in it yet: the shape every not-found answer starts from. */
function emptyAnswer(barcode: string, catalogueUp: boolean, shelfPrice: CatalogueAnswer['shelfPrice']): CatalogueAnswer {
  return {
    kind: 'catalogue',
    outcome: 'not_in_catalogue',
    offerManualEntry: true,
    catalogueUp,
    barcode,
    identity: null,
    range: null,
    rangeSource: null,
    rangeAskedAt: null,
    noRangeReason: null,
    shelfPrice,
    verdict: null,
    storeIdentity: null,
  };
}

function missRecord(verdict: Verdict | null, label: string | null): CatalogueRecord {
  return {
    resolvedCode: null,
    resolvedLabel: label,
    outcome: verdict ? 'answered' : 'refused',
    failureClass: verdict ? null : 'not_in_catalogue',
    answerPath: 'not_in_catalogue',
    // D-235: a store-only answer has no range field, but its verdict is shown, and the row says what it stood on.
    rangeSource: shownRange(verdict)?.rangeSource ?? null,
    rangeBasis: shownRange(verdict)?.rangeBasis ?? null,
    rangeMissReason: null,
    verdict,
    conflict: null,
  };
}

/**
 * D-235: what the scan row says the shown range came from. The range ladder's own rung when it set the range
 * (`shin_prices`), `claude_typical` for Claude's answer, and otherwise the rung the shown verdict stood on: the
 * verdict ladder and the range ladder can disagree (a wide leaf pool set aside while the verdict stands on its
 * parent), and the row records what the sheet showed, never `none` beside a verdict.
 */
function recordedRange(
  rangeSource: CatalogueAnswer['rangeSource'],
  usable: RangeResult | null,
  laddered: boolean,
  verdict: Verdict | null,
  lastRung: CatalogueRange | null = null,
): { rangeSource: NonNullable<CatalogueRecord['rangeSource']>; rangeBasis: string | null } {
  if (rangeSource === 'shin_prices' && usable) return { rangeSource, rangeBasis: usable.basis };
  if (rangeSource === 'claude_typical') return { rangeSource, rangeBasis: 'claude_typical' };
  const shown = shownRange(verdict);
  if (shown) return shown;
  // 3.1: a last-rung range, recorded the way a prior verdict is (source 'none', its basis named).
  if (lastRung) return { rangeSource: 'none', rangeBasis: lastRung.basis };
  return { rangeSource: 'none', rangeBasis: laddered ? 'none' : null };
}

/**
 * A name found outside the catalogue (Open Food Facts, or Claude's reading of
 * the pack), priced by the same ladder a catalogue hit takes: Pexi's own
 * prices, the category the name sorts into, the brand, then the one capped
 * Claude range ask. `answerBarcode` is what the answer shows as the barcode;
 * `priceBarcode` is the code prices are looked up by, null for a misread (a
 * reading whose check digit failed is no product's code, and its prices would
 * be some other product's). Never throws.
 */
export async function answerNamedItem(
  named: NamedElsewhere,
  answerBarcode: string,
  priceBarcode: string | null,
  deps: BarcodeDeps,
  shelfPrice: CatalogueAnswer['shelfPrice'] = null,
  weighed = false,
): Promise<{ answer: CatalogueAnswer; record: CatalogueRecord }> {
  const row: CatalogueRow = {
    code: answerBarcode,
    name: named.name,
    nameEn: null,
    brands: named.brand,
    quantity: named.size,
    leafCategory: null,
    categoryPath: [],
  };
  // Shoppers' picks are never sure: the name is priced as the kind of thing it names, answered "Not fully confident".
  const priced: BarcodeDeps =
    named.source === 'shopper_picks'
      ? { ...deps, identity: { grade: 'guess', words: [named.brand, named.name, named.size].filter(Boolean).join(' ') } }
      : deps;
  return priceIdentity(row, priceBarcode, answerBarcode, priced, shelfPrice, weighed, {
    outcome: 'named_outside_catalogue',
    answerPath: named.source,
    identitySource: named.source,
  });
}

/** One identity through the price ladder: the catalogue hit's path, and the named item's. */
async function priceIdentity(
  row: CatalogueRow,
  priceBarcode: string | null,
  answerBarcode: string,
  deps: BarcodeDeps,
  shelfPrice: CatalogueAnswer['shelfPrice'],
  weighed: boolean | 'lb',
  how: {
    outcome: 'catalogue_hit' | 'named_outside_catalogue';
    answerPath: CatalogueRecord['answerPath'];
    identitySource: NamedElsewhere['source'] | null;
  },
): Promise<{ answer: CatalogueAnswer; record: CatalogueRecord }> {
  let identity = identityOf(row);

  let range: CatalogueRange | null = null;
  let rangeSource: CatalogueAnswer['rangeSource'] = null;
  let rangeAskedAt: string | null = null;
  let noRangeReason: NoRangeReason | null = null;

  /*
   * The verdict first. Its ladder asks Claude only when Shin's own data cannot
   * answer (own prices, other sizes, the leaf, the parent, the brand); the one
   * ask it makes is shared with the older `range` field below, so a scan never
   * spends two cap slots.
   */
  /*
   * Open Icecat's licence bars machine learning and generative AI (clause 10, decision 2026-11-05): a product whose
   * identity rests only on an Icecat row is never described to Claude. With no ask, the ladders below run on Pexi's
   * own data and the last rung gives it the broad-guess range a product with no price gets (D-241).
   */
  const once = isNeverSentToAModel(row.source) ? null : onceAsk(deps.askRange, identity.category?.name ?? null);
  const taxonomy = safeTaxonomy(deps.categoryGuard);
  let verdict: Verdict | null = null;
  let conflict: EstimateTrace['conflict'] = null;

  /*
   * The range ladder over Pexi's own prices, for the category the item stands in: its own, or, for a
   * name from outside the catalogue, the one the verdict ladder sorted it into. Memoised on that
   * category, so the 6.1 gate below and the answer read the very same result.
   */
  const ladderMemo = new Map<string, RangeResult | null>();
  const categoryOf = (sortedBy: ClaudeAskContext['sorted']): { leafCategory: string | null; categoryPath: readonly string[] } => {
    const s = !row.leafCategory && row.categoryPath.length === 0 ? sortedBy : null;
    return s
      ? { leafCategory: s.leafCategory ?? s.categoryPath[s.categoryPath.length - 1] ?? null, categoryPath: s.categoryPath }
      : { leafCategory: row.leafCategory, categoryPath: row.categoryPath };
  };
  // Read before the ladder, which reads them in one go: on the day's first scan that held every other request (D-304).
  if (deps.prices) {
    try {
      await readPoolsAside({ prices: deps.prices, catalogue: deps.catalogue }, deps.currency, deps.asOf);
    } catch (err) {
      // The ladder reads for itself below; the fault is logged with the fixed tag, never swallowed.
      console.error(`[category-fault] range_read_ahead_failed ${row.code} - ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  const rangeLadder = (sortedBy: ClaudeAskContext['sorted']): RangeResult | null => {
    if (!deps.prices) return null;
    const c = categoryOf(sortedBy);
    const key = JSON.stringify([c.leafCategory, c.categoryPath]);
    if (ladderMemo.has(key)) return ladderMemo.get(key)!;
    let result: RangeResult | null;
    try {
      result = priceRangeFor(
        {
          barcode: priceBarcode,
          name: identity.name,
          brand: identity.brand,
          size: identity.size,
          leafCategory: c.leafCategory,
          categoryPath: c.categoryPath,
          asOf: deps.asOf,
          currency: deps.currency,
        },
        // The taxonomy the category guard loaded: the parent rung is the taxonomy parent. Without one the ladder
        // falls back to the position rule and records `parent_unchecked` on the step (never silent).
        { prices: deps.prices, catalogue: deps.catalogue, taxonomy },
      );
    } catch (err) {
      // The answer goes on without a range, but the fault is logged with the fixed tag, never swallowed.
      console.error(`[category-fault] range_failed ${row.code} - ${err instanceof Error ? err.message : String(err)}`);
      result = null;
    }
    ladderMemo.set(key, result);
    return result;
  };
  /** D-233's rule, in one place: the item's own prices always stand; a category pool only when neither ladder set one aside. */
  const shinRangeStands = (ladder: RangeResult | null, poolSetAside: boolean): boolean => {
    if (ladder === null || ladder.basis === 'none') return false;
    if (ladder.basis === 'this_product') return true;
    return !(poolSetAside || ladder.wide);
  };

  /*
   * REQUIREMENT 6.1, "Call Claude only when the catalogue cannot produce a range ... 0 calls where a
   * range existed". The verdict ladder reaches its Claude rung by its own tests (size band, unit
   * family), which are stricter than the range ladder's; before this gate it could spend a paid call
   * on an item the range ladder then priced from Pexi's own data, and the answer threw Claude's away.
   * Now the rung is refused (`range_existed`, no call, no cap slot) whenever the range ladder, for the
   * same category, already stands by the same rule the answer uses below.
   */
  const askClaude: EstimateDeps['askClaude'] | undefined = once
    ? async (id, ctx) => {
        if (shinRangeStands(rangeLadder(ctx?.sorted ?? null), ctx?.poolSetAside ?? false)) {
          return { ok: false, reason: 'range_existed' };
        }
        return once.askClaude(id);
      }
    : undefined;

  const est = await safeEstimate(
    {
      barcode: priceBarcode,
      name: identity.name,
      brand: identity.brand,
      size: identity.size,
      leafCategory: row.leafCategory,
      categoryPath: row.categoryPath,
      region: deps.region ?? null,
      country: deps.country,
      currency: deps.currency,
      asOf: deps.asOf,
      weighed: weighed !== false,
      ...(weighed === 'lb' ? { weighedUnit: 'lb' as const } : {}),
    },
    deps.shopper ?? null,
    {
      prices: deps.prices,
      catalogue: deps.catalogue,
      taxonomy,
      ...(askClaude ? { askClaude } : {}),
      sortName: deps.sortName,
      ...(deps.claudeWaitMs !== undefined ? { claudeWaitMs: deps.claudeWaitMs } : {}),
      ...(deps.nationalAverage ? { nationalAverage: deps.nationalAverage } : {}),
      ...(deps.shopperVoice ? { shopperVoice: deps.shopperVoice } : {}),
    },
    deps.identity ?? BARCODE_IN_HAND,
  );
  verdict = shownVerdict(est, row.code);
  conflict = est?.trace.conflict ?? null;
  // Design case 9 (review 2026-11-21, Coca-Cola "710 ml" priced as the 6-pack): when the shops sell this barcode as
  // another pack than the catalogue's size, the verdict prices that pack, and the answer names it, never the catalogue's.
  if (conflict && verdict && est?.trace.size) identity = { ...identity, size: est.trace.size };
  // D-233: the pool the verdict ladder set aside as too wide, and whether that left it too thin to judge.
  const wide = est?.trace.widePool ?? null;
  const thin = est?.trace.tooThin ?? null;

  // A name from outside the catalogue has no category of its own; the one the verdict sorted it into is the range's too.
  const sorted = !row.leafCategory && row.categoryPath.length === 0 ? (est?.trace.sorted ?? null) : null;
  const { leafCategory, categoryPath } = categoryOf(sorted);
  if (sorted) identity = { ...identity, category: categoryRef(leafCategory, categoryPath) };

  const ladder: RangeResult | null = rangeLadder(sorted);

  /*
   * D-233: a category pool too wide to mean anything sets no range. The range
   * ladder flags its own pools (`wide`, width-flag.ts), and when the verdict
   * ladder set one aside, a category range is set aside with it, so the range
   * and the verdict never disagree about whether the pool is usable. The
   * item's own prices (`this_product`) are never set aside.
   */
  const categoryLadder = ladder !== null && (ladder.basis === 'leaf_category' || ladder.basis === 'parent_category') ? ladder : null;
  const poolTooWide = wide !== null || (categoryLadder?.wide ?? false);
  const ladderUsable = shinRangeStands(ladder, wide !== null);
  let claudeWhy: string | null = null;
  if (ladderUsable) {
    range = fromShinPrices(ladder as Exclude<RangeResult, { basis: 'none' }>, categoryPath);
    rangeSource = 'shin_prices';
  } else if (!once || !once.started()) {
    // No ask was passed, or the verdict answered from Shin's own data and never needed one.
    noRangeReason = poolTooWide ? 'pool_too_wide' : 'no_shin_prices';
    claudeWhy = once ? 'not_asked' : 'no_ask';
  } else if (once.settled() === undefined) {
    // The verdict stopped waiting (design case 27, "slow"); the ask carries on and saves its answer as data.
    noRangeReason = poolTooWide ? 'pool_too_wide' : 'claude_slow';
    claudeWhy = 'timeout';
  } else {
    const asked: RangeAskOutcome = once.settled()!;
    if (asked.ok && !usableClaudeRange(asked.range, deps.currency)) {
      // The ask validates its own answer; this is the second lock at the door the shopper sees, for any ask
      // wired in later. A range with no bounds, low above high, or another currency is never shown.
      noRangeReason = poolTooWide ? 'pool_too_wide' : 'unusable_claude_range';
      claudeWhy = 'unusable_range';
    } else if (asked.ok) {
      range = {
        lowCents: asked.range.lowCents,
        highCents: asked.range.highCents,
        medianCents: null,
        n: null,
        basis: 'gemini_typical',
        category: null,
        currency: asked.range.currency,
        unit: asked.range.unit,
      };
      // D-231: the ask is Claude's, and the row says so (the range's `basis` above stays the historical wire value).
      rangeSource = 'claude_typical';
      rangeAskedAt = asked.range.askedAt;
    } else {
      noRangeReason = poolTooWide ? 'pool_too_wide' : asked.reason;
      claudeWhy = asked.reason;
    }
  }
  /*
   * The scan row says which way it went: `pool_too_wide` when the pool was set
   * aside and Claude answered, `pool_too_wide:<why>` when nothing did (the
   * verdict ladder's own reason first, it is the one that decided the verdict).
   */
  const rangeMissReason: string | null = poolTooWide
    ? range
      ? 'pool_too_wide'
      : `pool_too_wide:${thin?.why ?? claudeWhy ?? 'unknown'}`
    : noRangeReason;
  if (poolTooWide && !range && !thin) {
    // The range ladder alone set a pool aside and no range came back: said once, loudly, like the verdict's.
    warnCatalogueFault('pool_too_wide', `${row.code} range set aside as too wide, Claude ${claudeWhy ?? 'unknown'}; no range shown`);
  }

  // 3.1: neither Pexi's prices nor Claude gave a range, so the last rungs do when they can; `noRangeReason` keeps why.
  const last = range ? null : lastRungRange(est, deps.currency);
  if (last) {
    range = last.range;
    rangeSource = last.source;
  }

  /*
   * The category safeguard. When the range or the verdict stood on a PARENT
   * rung, the parent must be an ancestor of the leaf in the taxonomy. A fault is
   * logged, counted and put on the record; the answer above is not touched.
   * The range's parent is the one the ladder reports; the verdict's is picked by
   * the same rule the verdict ladder uses (`parentOf`: the taxonomy parent, or
   * the tag before the leaf when no taxonomy was given).
   */
  const categoryFaults: CategoryFaultKind[] = [];
  if (deps.categoryGuard) {
    // The guard watches the answer and never changes it, so a guard that throws is logged and the answer goes out.
    try {
      const at = positionalParent(leafCategory, categoryPath);
      const verdictParent = parentOf(at.leaf, categoryPath, taxonomy).parent;
      const checks: [('range' | 'verdict'), string | null][] = [];
      if (ladderUsable && ladder!.basis === 'parent_category') checks.push(['range', ladder!.category]);
      if (verdict && verdict.basis === 'parent_category') checks.push(['verdict', verdictParent]);
      for (const [via, parent] of checks) {
        const f = deps.categoryGuard.check({ via, barcode: row.code, leaf: at.leaf, parent });
        if (f && !categoryFaults.includes(f)) categoryFaults.push(f);
      }
    } catch (err) {
      warnCatalogueFault('guard_failed', `${row.code} ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return {
    answer: {
      kind: 'catalogue',
      outcome: how.outcome,
      offerManualEntry: false,
      catalogueUp: true,
      barcode: answerBarcode,
      identity: shownIdentity(identity),
      range,
      rangeSource,
      rangeAskedAt,
      noRangeReason,
      shelfPrice,
      verdict,
      storeIdentity: null,
      ...(how.identitySource ? { identitySource: how.identitySource } : {}),
      ...(wide ? { widePool: { category: categoryRef(wide.tag, categoryPath), n: wide.n, cents: wide.cents } } : {}),
      ...nationalAverageOf(verdict, est),
    },
    record: {
      resolvedCode: row.code,
      resolvedLabel: labelOf(identity),
      outcome: 'answered',
      // Named, but no price of any kind to say: not one of the shopper's free scans (scan-quota.ts counts rows with none).
      failureClass: range || verdict ? null : 'no_price',
      answerPath: how.answerPath,
      ...recordedRange(
        rangeSource,
        ladderUsable ? ladder : null,
        ladder !== null,
        verdict,
        rangeSource === 'shin_estimate' || rangeSource === 'national_average' || rangeSource === 'fixed_prior' ? range : null,
      ),
      rangeMissReason,
      verdict,
      conflict,
      ...(est?.trace.crossBorder ? { crossBorder: est.trace.crossBorder } : {}),
      ...(categoryFaults.length > 0 ? { categoryFaults } : {}),
    },
  };
}

/* -------------------------------------------------------------------- text */

/** At most this many lines per call: a busy cereal box reads as 30 to 40. */
export const MAX_MATCH_LINES = 60;
/** At most this many characters per line: a real printed line is far shorter. */
export const MAX_MATCH_LINE_CHARS = 200;

/** `{ lines: string[] }`, 1 to MAX_MATCH_LINES strings of at most MAX_MATCH_LINE_CHARS each, or the reason it is not. */
export function readMatchTextBody(body: unknown): { ok: true; lines: string[] } | { ok: false; error: string } {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'body must be a JSON object' };
  const lines = (body as Record<string, unknown>).lines;
  if (!Array.isArray(lines)) return { ok: false, error: 'lines must be an array of strings' };
  if (lines.length === 0) return { ok: false, error: 'lines is empty' };
  if (lines.length > MAX_MATCH_LINES) return { ok: false, error: `lines has more than ${MAX_MATCH_LINES} entries` };
  for (const l of lines) {
    if (typeof l !== 'string') return { ok: false, error: 'lines must be an array of strings' };
    if (l.length > MAX_MATCH_LINE_CHARS) return { ok: false, error: `a line is longer than ${MAX_MATCH_LINE_CHARS} characters` };
  }
  return { ok: true, lines: lines as string[] };
}

export interface MatchTextCandidate {
  readonly barcode: string | null;
  readonly productId: string;
  readonly name: string;
  readonly brand: string | null;
  readonly size: string | null;
  readonly score: number;
}

export interface MatchTextAnswer {
  readonly kind: 'text_match';
  readonly catalogueUp: boolean;
  readonly candidates: readonly MatchTextCandidate[];
  readonly shelfPrice: { readonly cents: number; readonly forCount: number; readonly text: string } | null;
}

export interface MatchTextDeps {
  /** Anything with `Catalogue.search`'s shape: the server's worker service, or a `Catalogue` in a test. Null when not attached. */
  readonly searcher: { search(q: unknown): Promise<unknown> } | null;
  /** The catalogue handle the brand lookup reads. Optional: without it no brand is detected. */
  readonly catalogue: DatabaseSync | null;
}

/**
 * The top 3 catalogue rows the text supports, plus any shelf price read.
 * Never writes a miss (`recordMiss: false`). Throws only when the searcher
 * itself rejects (a worker timeout); the server turns that into an empty list.
 */
export async function matchText(lines: readonly string[], deps: MatchTextDeps): Promise<MatchTextAnswer> {
  if (!deps.searcher) return { kind: 'text_match', catalogueUp: false, candidates: [], shelfPrice: null };
  // Loaded here, not at the top: text-match.ts imports search.ts, which loads the vector extension.
  const { topMatchesFromText, brandLookupFromDb } = await import('../../catalogue/src/text-match.ts');
  let brands;
  try {
    brands = deps.catalogue ? brandLookupFromDb(deps.catalogue) : undefined;
  } catch (err) {
    // The match still runs, without brands; the fault is said out loud so a catalogue that
    // lost its text index does not just look like a catalogue with no brand in the text.
    brands = undefined;
    warnCatalogueFault('brand_lookup_failed', err instanceof Error ? err.message : String(err));
  }
  const result = await topMatchesFromText(lines, {
    catalogue: deps.searcher as Parameters<typeof topMatchesFromText>[1]['catalogue'],
    ...(brands ? { brands } : {}),
    recordMiss: false,
  });
  return {
    kind: 'text_match',
    catalogueUp: true,
    candidates: result.candidates.map((c) => ({
      barcode: c.barcode,
      productId: c.productId,
      name: c.name,
      brand: c.brand,
      size: c.size,
      score: c.score,
    })),
    shelfPrice: result.shelfPrice
      ? { cents: result.shelfPrice.cents, forCount: result.shelfPrice.forCount, text: result.shelfPrice.text }
      : null,
  };
}

/* ---------------------------------------------------------- typed name, D04 */

/**
 * A catalogue row as the typed-name search returns it: the fields the resolver
 * reads, and the ones the client's pick list shows. `Catalogue.search`'s
 * `Candidate` has all of them.
 */
export interface TypedRow {
  readonly code: string;
  readonly name: string;
  readonly nameEn?: string | null;
  readonly brands: string | null;
  readonly quantity: string | null;
  readonly leafCategory?: string | null;
  readonly categoryPath?: readonly string[];
  /** `product.source`, when the search gives it. */
  readonly source?: string | null;
}

/** Lower case, accents off, apostrophes dropped ("Tater's" is "taters"), split on anything else. */
function wordsOf(s: string | null | undefined): string[] {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * Whether a product's name says something the words never did: "100% Italian Extra Virgin Olive Oil" for a bottle
 * that reads "Extra Virgin Olive Oil" (live, 2026-12-26). It may be another product, so it is not named as this one.
 */
export function saysMoreThan(words: string, row: TypedRow): boolean {
  const read = new Set([...wordsOf(words), ...wordsOf(row.brands), ...wordsOf(row.quantity)]);
  const joined = [...read].join('');
  const small = new Set(['a', 'an', 'the', 'of', 'and', 'with', 'in', 'de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'et', 'au', 'aux', 'en']);
  const more = (name: string) => wordsOf(name).some((w) => !small.has(w) && !read.has(w) && !read.has(`${w}s`) && !read.has(w.replace(/s$/, '')) && !(w.length > 3 && joined.includes(w)));
  // The row's name in either language will do: a French package never says the English one.
  return more(row.name) && (!row.nameEn || more(row.nameEn));
}

function brandWordsOf(row: TypedRow): string {
  return wordsOf((row.brands ?? '').split(',')[0]).join(' ');
}

function nameWordsOf(row: TypedRow): string[] {
  return wordsOf(row.nameEn ?? row.name);
}

/** Whether every word the shopper typed is a word of this row's brand, name or size. */
function coversTyped(typed: readonly string[], row: TypedRow): boolean {
  const have = new Set([...brandWordsOf(row).split(' '), ...nameWordsOf(row), ...wordsOf(row.quantity)]);
  return typed.length > 0 && typed.every((w) => have.has(w));
}

/**
 * Whether two words are one typing slip apart: a letter added, dropped or changed, or two neighbours swapped.
 * Letters only and at least five long, so a short word ("mild" for "milk") or a number ("500" for "600") never
 * counts as a typo of another.
 */
export function oneEditApart(a: string, b: string): boolean {
  if (a === b || a.length < 5 || b.length < 5 || !/^[a-z]+$/.test(a) || !/^[a-z]+$/.test(b)) return false;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  if (i === a.length || i === b.length) return true; // one extra letter at the end
  if (a.length === b.length) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true; // one letter changed
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); // two neighbours swapped
  }
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return long.slice(i + 1) === short.slice(i);
}

/**
 * Like coversTyped, but ONE typed word may be a one-edit slip of a word the row has. Every other word must be
 * exact, so a query with two wrong words, or a wrong word that is no near word of this row, covers nothing.
 */
function coversTypedWithOneSlip(typed: readonly string[], row: TypedRow): boolean {
  const have = [...new Set([...brandWordsOf(row).split(' '), ...nameWordsOf(row), ...wordsOf(row.quantity)])];
  const set = new Set(have);
  let slips = 0;
  for (const w of typed) {
    if (set.has(w)) continue;
    slips += 1;
    if (slips > 1 || !have.some((h) => oneEditApart(w, h))) return false;
  }
  return typed.length > 0;
}

/** The same product spelled twice: one brand, one name once punctuation is gone. */
function sameIdentity(a: TypedRow, b: TypedRow): boolean {
  return brandWordsOf(a) === brandWordsOf(b) && nameWordsOf(a).join(' ') === nameWordsOf(b).join(' ');
}

export interface TypedResolution {
  /** The row the typed words name, or null: the shopper is to pick, or nothing matched. */
  readonly row: TypedRow | null;
  /** Which rule decided, for the log and the tests. */
  readonly rule: 'search_confident' | 'covers_all_words_no_rival' | 'one_edit_typo_no_rival' | 'ambiguous' | 'no_match';
}

/**
 * Whether a typed name resolves to ONE catalogue product (design case 7 says
 * the shopper picks one of three; this decides when the server may take the
 * pick on the shopper's behalf, for the call that arrives without one).
 *
 * Resolved when, in the order the search returned them:
 *   1. the search itself banded the result `confident`; or
 *   2. the top row carries every typed word (brand, name or size) AND no other
 *      row in the list carries them all unless it is the same product spelled
 *      differently (same brand, same name once apostrophes and accents are
 *      gone: Open Food Facts holds "Tasti Taters" and "Tasti Tater's 800g" as
 *      two rows of one product).
 * Anything else with candidates is `ambiguous`: two different products carry
 * the typed words, so naming one would be a guess the shopper never made, and
 * the caller answers from the typed words alone (case 8) while offering the
 * candidates. No candidates is `no_match`.
 */
export function resolveTypedName(
  text: string,
  rows: readonly TypedRow[],
  band: string = 'ambiguous',
  /** The words the search actually answered, when it corrected a misspelt word of the text. */
  correctedTo: string | null = null,
): TypedResolution {
  const top = rows[0];
  if (!top) return { row: null, rule: 'no_match' };
  if (band === 'confident') return { row: top, rule: 'search_confident' };
  const typed = wordsOf(correctedTo ?? text);
  if (!coversTyped(typed, top)) {
    /*
     * A typo keeps the search's band at ambiguous on purpose, and the typed word is not a word of the row, so the
     * strict test failed and the shopper's product went to a guess (answer-key scenario typed_typo, 2026-11-23:
     * 10 of 10). One slip in one word is still the product when the top row is the only product the words reach
     * that way: another product covering the words exactly or with one slip, or two wrong words, stays ambiguous.
     */
    if (!coversTypedWithOneSlip(typed, top)) return { row: null, rule: 'ambiguous' };
    const slipRival = rows.slice(1).some((r) => (coversTyped(typed, r) || coversTypedWithOneSlip(typed, r)) && !sameIdentity(top, r));
    return slipRival ? { row: null, rule: 'ambiguous' } : { row: top, rule: 'one_edit_typo_no_rival' };
  }
  const rival = rows.slice(1).some((r) => coversTyped(typed, r) && !sameIdentity(top, r));
  return rival ? { row: null, rule: 'ambiguous' } : { row: top, rule: 'covers_all_words_no_rival' };
}

/**
 * How sure a typed name's product is (D-270). Sure only when the catalogue resolved the words to
 * one product AND, when the shopper typed no size, no other row the words cover is another size
 * ("kraft dinner" covers the 225 g box and the 12-pack: which one is a guess). A code that came
 * from anywhere else, such as the loose own-price text match, is a guess.
 */
export function typedIdentity(
  text: string,
  rows: readonly TypedRow[],
  resolution: TypedResolution | null,
  /** The own-price text match (own-prices.ts), when the catalogue resolved nothing. */
  match: { readonly score: number; readonly size: string | null; readonly rivals?: number; readonly sizeUnconfirmed?: boolean } | null = null,
): Identity {
  const guess: Identity = { grade: 'guess', words: text };
  const typed = wordsOf(text);
  const norm = (q: string | null | undefined) => String(q ?? '').toLowerCase().replace(/\s+/g, '');
  // The size is unsettled when the shopper typed none and another product the words name comes in
  // another size (the 225 g box and the 12-pack). A row with no size settles nothing either way.
  const otherSizeThan = (size: string | null | undefined, except: TypedRow | null) =>
    !/\d/.test(text) &&
    norm(size) !== '' &&
    rows.some((r) => r !== except && coversTyped(typed, r) && norm(r.quantity) !== '' && norm(r.quantity) !== norm(size));
  const top = resolution?.row;
  if (!top) {
    // The text match is sure only when the typed words ARE the product's name (score 1: none of its
    // name words left uncovered) and its size is settled.
    // And it is the ONLY product the words name, with the typed size confirmed (answer key, 2026-11-12:
    // 30 typed asks answered as another brand or size with confidence high; see own-prices.ts rivals).
    const whole = match !== null && match.score >= 0.999 && !match.rivals && !match.sizeUnconfirmed;
    return whole && !otherSizeThan(match.size, null) ? { grade: 'sure' } : guess;
  }
  if (otherSizeThan(top.quantity, top)) return guess;
  return brandlessRival(text, rows, top) ? guess : { grade: 'sure' };
}

/**
 * Launch check 2026-11-14: a name typed without a brand was answered "sure" as one brand's product while
 * another brand sells the same name and size ("Zesty Italian 475ml" as Selection's). True when the typed words
 * name no brand (none of the top row's brand words was typed) and another row of a DIFFERENT brand carries all
 * the typed words (size included, "475 ml" read as "475ml") with a name about as long as the top's.
 */
function brandlessRival(text: string, rows: readonly TypedRow[], top: TypedRow): boolean {
  const typed = wordsOf(text.replace(/(\d)\s+(ml|cl|l|g|kg|oz|lb|lbs)\b/gi, '$1$2'));
  const brandWords = brandWordsOf(top).split(' ').filter(Boolean);
  if (brandWords.some((w) => typed.includes(w))) return false;
  const topLen = nameWordsOf(top).length;
  return rows.some(
    (r) =>
      r !== top &&
      brandWordsOf(r) !== brandWordsOf(top) &&
      coversTyped(typed, r) &&
      Math.abs(nameWordsOf(r).length - topLen) <= 1,
  );
}

/** One pick-list row as the shopper reads it: `pickCandidate` with an advert-style name shortened. */
export function shownCandidate(row: TypedRow): ReturnType<typeof pickCandidate> {
  return shownIdentity(pickCandidate(row));
}

/** What the client's pick list needs of one row. */
export function pickCandidate(row: TypedRow): {
  barcode: string;
  name: string;
  brand: string | null;
  size: string | null;
  category: CategoryRef | null;
} {
  const id = identityOf({
    code: row.code,
    name: row.name,
    nameEn: row.nameEn ?? null,
    brands: row.brands,
    quantity: row.quantity,
    leafCategory: row.leafCategory ?? null,
    categoryPath: row.categoryPath ?? [],
  });
  return { barcode: id.barcode, name: id.name, brand: id.brand, size: id.size, category: id.category };
}
