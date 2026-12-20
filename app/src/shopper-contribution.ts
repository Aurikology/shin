/**
 * "You added a price": what an identify answer says about the shelf price the shopper typed on the pad
 * (docs/decisions.md, 2026-11-15, "Shopper prices"). The answer carries:
 *
 *   contributed: boolean      true when THIS request's price was saved for other shoppers
 *   pricesAdded: number       how many prices this device has saved in all, counting this one
 *   contributedWhy?: string   only when a price was typed and not saved:
 *                             'not_identified' | 'weighed_label' | 'already_today' | 'typo_guard'
 *                             | 'probe_device' | 'bad_price' | 'store_unavailable'
 *
 * A price is saved only for a product Pexi identified by its barcode: the catalogue (including loose produce by
 * its PLU), a shop's own row for the barcode, or Open Food Facts. A name Claude read off the pack or a shopper
 * picked from typed text is a guess at the product, so it is never saved against (the typed-name identity work
 * stays out until after launch, docs/decisions.md "Four launch calls"). A weighed label's embedded price is a
 * total for one cut, not a shelf price, so it is not saved either.
 *
 * The product's centre for the typo guard is the one in the answer the shopper just saw: the verdict's centre
 * when it stands on prices for this product (`own_prices`), else the range's median when that range is this
 * product's. A product with neither has no centre, so nothing is guarded.
 *
 * Never throws; a store that cannot be written is `contributed: false`.
 */
import type { DatabaseSync } from 'node:sqlite';
import { saveShopperPrice, shopperPriceCount } from '../../price/src/shopper-prices.ts';
import { canonicalBarcode } from './barcode.ts';
import type { CatalogueAnswer, CatalogueRecord } from './catalogue-first.ts';
import type { ScanRow } from './scans.ts';

export interface ShopperContribution {
  readonly contributed: boolean;
  readonly pricesAdded: number;
  readonly contributedWhy?: string;
}

export function productCentre(answer: Pick<CatalogueAnswer, 'range'>, record: Pick<CatalogueRecord, 'verdict'>): number | null {
  const v = record.verdict;
  if (v && v.basis === 'own_prices' && Number.isFinite(v.centreCents) && v.centreCents > 0) return v.centreCents;
  const r = answer.range;
  if (r && r.basis === 'this_product' && typeof r.medianCents === 'number' && r.medianCents > 0) return r.medianCents;
  return null;
}

/** Whether the answer names the product by its barcode (not by a guess), so a price can be filed under it. */
function identifiedByBarcode(answer: CatalogueAnswer, record: CatalogueRecord): boolean {
  if (!record.resolvedCode) return false;
  if (answer.outcome === 'catalogue_hit') return true;
  if (answer.outcome === 'named_outside_catalogue') return answer.identitySource === 'open_food_facts';
  // A shop's own row for the barcode names it (design case 2).
  return answer.outcome === 'not_in_catalogue' && answer.storeIdentity !== null;
}

/** What decides whether a price may be filed, in plain facts: from an answer just made, or from its scan row. */
export interface ContributionFacts {
  /** The product was named by its barcode (not a guess). */
  readonly identified: boolean;
  /** The code the price is filed under (null when none). */
  readonly code: string | null;
  /** A weighed label's embedded total is on the scan: not a shelf price. */
  readonly weighedLabel: boolean;
  /** The centre of the answer the shopper saw, for the typo guard. */
  readonly centreCents: number | null;
}

export function factsFromAnswer(answer: CatalogueAnswer, record: CatalogueRecord): ContributionFacts {
  return {
    identified: identifiedByBarcode(answer, record),
    code: record.resolvedCode,
    weighedLabel: answer.shelfPrice !== null,
    centreCents: productCentre(answer, record),
  };
}

/**
 * Facts for a scan already on file (`/api/scan-price`): the same four facts the answer gave, read back from the
 * row. `answer_path` is the row's record of how the product was named; only `catalogue_hit`, `open_food_facts`
 * and a shop's own row (`not_in_catalogue` WITH a resolved code) count as named by barcode, exactly as
 * `identifiedByBarcode`. The centre is the verdict's when it stood on own prices (`own_prices`); the rarer
 * range-median centre is not kept on the row, so such a price is not typo-guarded here.
 */
export function factsFromScanRow(
  row: { kind: string; query_text: string | null; resolved_code: string | null; answer_path?: string | null; estimate_basis?: string | null; estimate_centre_cents?: number | null },
  weighedLabel: boolean,
): ContributionFacts {
  const path = row.answer_path ?? null;
  const named = path === 'catalogue_hit' || path === 'open_food_facts' || path === 'not_in_catalogue';
  const centre = row.estimate_basis === 'own_prices' && typeof row.estimate_centre_cents === 'number' && row.estimate_centre_cents > 0 ? row.estimate_centre_cents : null;
  return {
    identified: row.kind === 'barcode' && row.resolved_code !== null && named,
    code: row.resolved_code,
    weighedLabel,
    centreCents: centre,
  };
}

export function shopperContribution(s: {
  store: DatabaseSync | null;
  device: string;
  answer: CatalogueAnswer;
  record: CatalogueRecord;
  priced: { cents: number | null; region: string | null; storeName: string | null };
  today: string;
  /** The network this request came from, hashed (network-hash.ts). Null when it could not be made. */
  networkHash?: string | null;
  /** The scan row this price belongs to, so a corrected price replaces it. */
  scanId?: number | null;
}): ShopperContribution {
  return fileShopperPrice({ ...s, facts: factsFromAnswer(s.answer, s.record) });
}

/** The ONE place a shopper's typed price is judged and filed for the next shopper; every route goes through it. */
export function fileShopperPrice(s: {
  store: DatabaseSync | null;
  device: string;
  facts: ContributionFacts;
  priced: { cents: number | null; region: string | null; storeName: string | null };
  today: string;
  networkHash?: string | null;
  scanId?: number | null;
}): ShopperContribution {
  try {
    const count = () => shopperPriceCount(s.store, s.device);
    if (s.priced.cents === null) return { contributed: false, pricesAdded: count() };
    if (s.facts.weighedLabel) return { contributed: false, pricesAdded: count(), contributedWhy: 'weighed_label' };
    if (!s.facts.identified || s.facts.code === null) return { contributed: false, pricesAdded: count(), contributedWhy: 'not_identified' };
    const saved = saveShopperPrice(s.store, {
      deviceId: s.device,
      code: s.facts.code,
      priceCents: s.priced.cents,
      region: s.priced.region,
      store: s.priced.storeName,
      seenOn: s.today,
      centreCents: s.facts.centreCents,
      networkHash: s.networkHash ?? null,
      scanId: s.scanId ?? null,
    });
    if (saved.ok) return { contributed: true, pricesAdded: count() };
    return { contributed: false, pricesAdded: count(), contributedWhy: saved.why };
  } catch (err) {
    console.error(`[shopper-price-fault] contribution_failed ${err instanceof Error ? err.message : String(err)}`);
    return { contributed: false, pricesAdded: 0, contributedWhy: 'store_unavailable' };
  }
}

/**
 * A price typed after its answer (`/api/scan-price`), filed for the next shopper as if it had ridden in the scan. The
 * day is the scan's own, so a price corrected a week later stays one reading of that day and never looks fresh.
 */
export function lateShopperPrice(s: {
  store: DatabaseSync | null;
  device: string;
  scan: ScanRow | null;
  cents: number | null;
  region: string | null;
  storeName: string | null;
  networkHash: string | null;
}): ShopperContribution {
  if (s.scan === null || s.scan.device_id !== s.device) return { contributed: false, pricesAdded: shopperPriceCount(s.store, s.device), contributedWhy: 'not_identified' };
  const read = s.scan.kind === 'barcode' && s.scan.query_text ? canonicalBarcode(s.scan.query_text) : null;
  const weighedLabel = read?.how === 'variable_measure' && (read.variableMeasure?.embeddedPriceCents ?? null) !== null;
  return fileShopperPrice({
    store: s.store,
    device: s.device,
    facts: factsFromScanRow(s.scan, weighedLabel),
    priced: { cents: s.cents, region: s.region, storeName: s.storeName },
    today: s.scan.scanned_at.slice(0, 10),
    networkHash: s.networkHash,
    scanId: s.scan.id,
  });
}
