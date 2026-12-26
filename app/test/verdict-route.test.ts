/**
 * THE DISTRIBUTION VERDICT, AT THE SOCKET.
 *
 * docs/verdict-distribution-design-2026-09-30.md, Server unit: every answer
 * that has a scan left carries `verdict` (price/src/estimate.ts), beside the
 * fields older clients read; out of scans stays the paywall. Tests are named by
 * the design case they cover. Everything is read out of HTTP responses and the
 * scan log. No model is called: the Claude range ask gets fake providers, and
 * no socket leaves the machine.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import type { AddressInfo } from 'node:net';

const dir = mkdtempSync(join(tmpdir(), 'shin-verdict-route-'));
const scansPath = join(dir, 'scans.db');
const pricesPath = join(dir, 'prices.db');

process.env.SHIN_SCANS = scansPath;
process.env.SHIN_REPEAT_CACHE = join(dir, 'repeat-cache.db');
process.env.SHIN_GAPS = join(dir, 'gaps.db');
process.env.SHIN_CORRECTIONS = join(dir, 'corrections.db');
process.env.SHIN_PHOTOS = join(dir, 'photos');
process.env.SHIN_CATALOGUE = join(dir, 'no-catalogue.db');
process.env.SHIN_PRICES = pricesPath;
process.env.SHIN_RANGE_ASK_STORE_PATH = join(dir, 'range-ask.json');
process.env.PORT = '0';
process.env.SHIN_CATALOGUE_FIRST = '1';
delete process.env.SHIN_INVITE_CODE;
delete process.env.SHIN_RANGE_ASK_MONTHLY_CAP;
delete process.env.SHIN_RANGE_ASK_CEILING_CENTS;
delete process.env.SHIN_FREE_SCANS_PER_WEEK;
process.env.GEMINI_API_KEY = 'test-key-never-sent';

function withCheck(body: string): string {
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) {
    const d = Number(body[body.length - 1 - i]);
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return body + String((10 - (sum % 10)) % 10);
}

const OWN = withCheck('062699000001'); // Own Vodka 750 ml, one shop
const VODKAS = ['062699000010', '062699000011', '062699000012', '062699000013', '062699000014'].map(withCheck);
const COLA = withCheck('062699000020'); // nobody prices colas: the Claude rung
const SLOW_COLA = withCheck('062699000021');
const WIRE_COLA = withCheck('062699000022');
const STORE_ONLY = withCheck('062699000030'); // a store prices it, the catalogue lacks it (case 2)
const US_ONLY = withCheck('062699000050'); // D-280 probe C: priced only in USD, asked by a CAD shopper
const US_NAMELESS = withCheck('062699000051'); // no catalogue row and no CAD price: only a USD row names it
const MISSING = withCheck('062699000099'); // nothing knows it (case 6)
const ROW_COLA = withCheck('062699000023'); // D-235: the Claude range answer, row checked against the wire
const POOL_SELF = withCheck('062699000040'); // D-235: no price of its own, answered from its leaf's pool
const POOL_OTHERS = ['062699000041', '062699000042', '062699000043', '062699000044', '062699000045', '062699000046'].map(withCheck);
const POOL_PATH = '["en:snacks","en:crackers","en:water-crackers"]';
const VODKA_PATH = '["en:beverages","en:spirits","en:vodkas"]';
const COLA_PATH = '["en:beverages","en:sodas","en:colas"]';

const { openCatalogue, rebuildFts } = await import('../../catalogue/src/schema.ts');
const { rebuildCategoriesFromPaths: rebuildCategories } = await import('../../catalogue/test/helpers/path-taxonomy.ts');
const { Catalogue } = await import('../../catalogue/src/search.ts');

const catDb = openCatalogue(':memory:');
{
  const insert = catDb.prepare(`
    INSERT INTO product (code, name, name_en, name_fr, brands, quantity, size_value,
      size_unit, category_path, leaf_category, allergens, sold_in_canada, source)
    VALUES (?,?,?,NULL,?,?,?,?,?,?,'[]',1,'test')`);
  insert.run(OWN, 'Own Vodka', 'Own Vodka', 'Owner', '750 ml', 750, 'ml', VODKA_PATH, 'en:vodkas');
  VODKAS.forEach((code, i) => insert.run(code, `Vodka Number ${i}`, `Vodka Number ${i}`, `Brand${i}`, '750 ml', 750, 'ml', VODKA_PATH, 'en:vodkas'));
  insert.run(US_ONLY, 'Maple Syrup', 'Maple Syrup', 'Sugarbush', '500 ml', 500, 'ml', '["en:condiments","en:syrups"]', 'en:syrups');
  insert.run(COLA, 'Cola Classic', 'Cola Classic', 'Fizzco', '2 L', 2000, 'ml', COLA_PATH, 'en:colas');
  insert.run(SLOW_COLA, 'Cola Slow', 'Cola Slow', 'Fizzco', '2 L', 2000, 'ml', COLA_PATH, 'en:colas');
  insert.run(WIRE_COLA, 'Cola Wire', 'Cola Wire', 'Fizzco', '2 L', 2000, 'ml', COLA_PATH, 'en:colas');
  insert.run(ROW_COLA, 'Cola Row', 'Cola Row', 'Fizzco', '2 L', 2000, 'ml', COLA_PATH, 'en:colas');
  insert.run(POOL_SELF, 'Water Crackers', 'Water Crackers', 'Crunchy', '200 g', 200, 'g', POOL_PATH, 'en:water-crackers');
  POOL_OTHERS.forEach((code, i) => insert.run(code, `Cracker Number ${i}`, `Cracker Number ${i}`, `Snap${i}`, '200 g', 200, 'g', POOL_PATH, 'en:water-crackers'));
  rebuildFts(catDb);
  rebuildCategories(catDb);
}
const NO_EMBEDDER = {
  id: 'test:none',
  dim: 384,
  async embedPassages() {
    throw new Error('vector arm should be off');
  },
  async embedQuery() {
    throw new Error('vector arm should be off');
  },
};
const catalogue = new Catalogue(catDb, NO_EMBEDDER as unknown as ConstructorParameters<typeof Catalogue>[1]);

const today = new Date().toISOString().slice(0, 10);
const { openPrices, recordObservation } = await import('../../price/src/store.ts');
{
  const prices = openPrices(pricesPath);
  let sku = 0;
  const price = (code: string, seller: string, cents: number, name = 'Item', region: string | null = 'British Columbia') =>
    recordObservation(prices, {
      code,
      seller,
      sellerSku: `SKU-${(sku += 1)}`,
      sellerName: name,
      sellerBrand: null,
      priceCents: cents,
      kind: 'regular',
      unitPriceCents: null,
      unitLabel: null,
      currency: 'CAD',
      country: 'CA',
      region,
      joinMethod: 'gtin',
      seenOn: today,
      url: null,
      imageUrl: null,
      inStock: null,
      storeName: `${seller} store`,
      storeCity: 'Victoria',
      basePriceCents: null,
    });
  price(OWN, 'bcldb', 2400, 'OWN VODKA 750 ML');
  // SHADOW cross-border (D-280 probe C): the same barcode priced in USD. It changes no CAD answer, only the scan row's estimate_cross_border.
  recordObservation(prices, {
    code: OWN, seller: 'usshop', sellerSku: 'SKU-US-1', sellerName: 'OWN VODKA 750 ML', sellerBrand: null, priceCents: 1800, kind: 'regular',
    unitPriceCents: null, unitLabel: null, currency: 'USD', country: 'US', region: null, joinMethod: 'gtin', seenOn: today, url: null,
    imageUrl: null, inStock: null, storeName: 'usshop store', storeCity: 'Seattle', basePriceCents: null,
  });
  [2000, 2200, 2500, 2800, 3000].forEach((c, i) => price(VODKAS[i]!, `shop${i}`, c));
  price(STORE_ONLY, 'bcldb', 2600, 'Vodka Number 750 ml');
  recordObservation(prices, {
    code: US_ONLY, seller: 'usshop', sellerSku: 'SKU-US-2', sellerName: 'Maple Syrup 500 ml', sellerBrand: null, priceCents: 1000, kind: 'regular',
    unitPriceCents: null, unitLabel: null, currency: 'USD', country: 'US', region: null, joinMethod: 'gtin', seenOn: today, url: null,
    imageUrl: null, inStock: null, storeName: 'usshop store', storeCity: 'Seattle', basePriceCents: null,
  });
  [300, 320, 340, 360, 380, 400].forEach((c, i) => price(POOL_OTHERS[i]!, `snack${i}`, c));
  recordObservation(prices, {
    code: US_NAMELESS, seller: 'usshop', sellerSku: 'SKU-US-3', sellerName: 'Maple Candy 200 g', sellerBrand: 'Sugarbush', priceCents: 500, kind: 'regular',
    unitPriceCents: null, unitLabel: null, currency: 'USD', country: 'US', region: null, joinMethod: 'gtin', seenOn: today, url: null,
    imageUrl: null, inStock: null, storeName: 'usshop store', storeCity: 'Seattle', basePriceCents: null,
  });
  prices.close();
}

/* ------------------------------------------------------------- the asks */

const askCalls: string[] = [];
const fakeClaude = {
  name: 'fake-claude-range',
  async send<T>(req: { user: string }) {
    askCalls.push(req.user);
    return {
      value: { known: true, low_cents: 199, high_cents: 349, currency: 'CAD', unit: 'one 2 L bottle', confidence: 'medium' } as T,
      usage: { inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheCreationTokens: null },
      provider: 'anthropic',
      model: 'claude-haiku-4-5-20251001',
    };
  },
};
/** The provider refusing every call: what a missing key, an outage or a rotated key looks like here. */
const downClaude = {
  name: 'down-claude',
  async send(): Promise<never> {
    throw Object.assign(new Error('401 invalid x-api-key'), { status: 401 });
  },
};
/** Answers long after the verdict stopped waiting: design case 27, "slow". */
const slowClaude = {
  name: 'slow-claude',
  send<T>(req: { user: string }) {
    return new Promise((resolve) => setTimeout(() => resolve(fakeClaude.send<T>(req)), 400));
  },
};

/* -------------------------------------------------------------- server */

const { server, setCatalogueForTests, setCatalogueFirstForTests } = await import('../server.ts');
const { VERDICT_FIELDS } = await import('../../price/src/estimate.ts');

let base = '';
const useClaude = (provider: unknown, claudeWaitMs?: number) =>
  setCatalogueFirstForTests({ searcher: catalogue, db: catDb, rangeAskProvider: provider as never, ...(claudeWaitMs ? { claudeWaitMs } : {}) });

before(async () => {
  if (!server.listening) await new Promise<void>((r) => server.once('listening', () => r()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  setCatalogueForTests(catalogue);
  useClaude(fakeClaude);
});

after(async () => {
  setCatalogueForTests(null);
  setCatalogueFirstForTests(null);
  delete process.env.SHIN_CATALOGUE_FIRST;
  delete process.env.SHIN_FREE_SCANS_PER_WEEK;
  await new Promise<void>((r) => server.close(() => r()));
  try {
    catDb.close();
  } catch {
    /* already closed */
  }
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* the OS will take it */
  }
});

async function get(path: string): Promise<{ status: number; body: Record<string, any> }> {
  const r = await fetch(`${base}${path}`);
  return { status: r.status, body: (await r.json()) as Record<string, any> };
}

// A probe device: its typed prices are never saved for other shoppers (decisions 2026-11-15), so no scan changes the next one's answer.
const identify = (gtin: string, extra = '', device = 'probe-verdict-test') =>
  get(`/api/identify?gtin=${gtin}&deviceId=${device}&countryCode=CA&region=British%20Columbia${extra}`);

/** The client's zone-to-tier mapping (public/js/lib/verdict-chart.js ZONE_TIER), written out so the test reads without it. */
const CLIENT_TIER: Record<string, string> = { great: 'good', good: 'good', reasonable: 'fair', bad: 'walk_away' };

function scanRow(id: unknown): Record<string, unknown> {
  assert.equal(typeof id, 'number', 'the answer carried no scanId');
  const db = new DatabaseSync(scansPath, { readOnly: true });
  try {
    return db.prepare('SELECT * FROM scan WHERE id = ?').get(id as number) as Record<string, unknown>;
  } finally {
    db.close();
  }
}

/* --------------------------------------------------------------- tests */

test('wire: the barcode answer carries verdict with exactly the contract field names, beside the older fields', async () => {
  const { status, body } = await identify(OWN, '&shelfPriceCents=2300');
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(body.verdict), [...VERDICT_FIELDS]);
  assert.deepEqual(Object.keys(body.verdict.shopper), ['cents', 'zone', 'offByPct', 'beyond', 'suspect']);
  assert.deepEqual(Object.keys(body.verdict.thresholds), ['greatPct', 'goodPct', 'badPct', 'fromShopper']);
  assert.deepEqual(Object.keys(body.verdict.dots[0]), ['cents', 'store', 'city', 'seenOn', 'kind', 'quantity']);
  assert.deepEqual(Object.keys(body.verdict.perUnit), ['label', 'centreCents']);
  // The older fields other clients read are all still there.
  for (const k of ['kind', 'outcome', 'offerManualEntry', 'catalogueUp', 'barcode', 'identity', 'range', 'rangeSource', 'rangeAskedAt', 'noRangeReason', 'shelfPrice', 'ms', 'scanId']) {
    assert.ok(k in body, `${k} went missing`);
  }
});

/**
 * The screen (app/public/js/lib/verdict-chart.js) is built against the hand-made
 * fixtures in test/verdict-fixtures.mjs. A real response must have the same
 * field names and the same value types, nested, or the screen draws garbage.
 */
const NULLABLE = new Set(['perUnit', 'scaledTo', 'biggerPack', 'shopper', 'suspect', 'beyond', 'city', 'quantity', 'centreCents']);
function sameShape(real: unknown, fixture: unknown, path: string): void {
  if (real === null || fixture === null) {
    const key = path.split('.').pop()!.replace(/\[\d+\]$/, '');
    assert.ok(NULLABLE.has(key) || (real === null && fixture === null), `${path} is null on one side only`);
    return;
  }
  if (Array.isArray(fixture)) {
    assert.ok(Array.isArray(real), `${path} is not an array`);
    if (fixture.length > 0 && (real as unknown[]).length > 0) sameShape((real as unknown[])[0], fixture[0], `${path}[0]`);
    return;
  }
  if (typeof fixture === 'object') {
    assert.equal(typeof real, 'object', `${path} is not an object`);
    assert.deepEqual(Object.keys(real as object).sort(), Object.keys(fixture as object).sort(), `${path} field names differ from the screen fixtures`);
    for (const k of Object.keys(fixture as object)) sameShape((real as Record<string, unknown>)[k], (fixture as Record<string, unknown>)[k], `${path}.${k}`);
    return;
  }
  assert.equal(typeof real, typeof fixture, `${path} is ${typeof real}, the screen expects ${typeof fixture}`);
}

test('wire: real server verdicts have the field names and value types of the screen lane fixtures', async () => {
  const fixturesModule = './verdict-fixtures.mjs'; // plain JS, no declaration file
  const fixtures = (await import(fixturesModule)) as Record<string, any>;
  const priced = (await identify(OWN, '&shelfPriceCents=2300')).body.verdict;
  const unpriced = (await identify(OWN)).body.verdict;
  const claude = (await identify(WIRE_COLA)).body.verdict;
  for (const [name, fx] of Object.entries(fixtures.ALL as Record<string, any>)) {
    const real = fx.shopper ? priced : unpriced;
    sameShape(real, fx, `verdict(${name})`);
  }
  sameShape(claude, fixtures.LOW_CONFIDENCE, 'verdict(claude)');
  // The fixtures' enumerations: the server speaks only these words.
  assert.ok(['own_prices', 'other_size', 'leaf_category', 'parent_category', 'brand_markup', 'claude_typical', 'category_prior', 'department_prior', 'cross_border'].includes(priced.basis));
  assert.ok(['great', 'good', 'reasonable', 'bad'].includes(priced.shopper.zone));
});

test('case 1 and 14: a catalogue barcode with one own price is blended with its leaf, and the scan row records basis, confidence and zone', async () => {
  const asks = askCalls.length;
  const { body } = await identify(OWN, '&shelfPriceCents=2300');
  const v = body.verdict;
  assert.equal(v.basis, 'own_prices');
  // RULINGS "A price range is never wider than one product's prices across shops": one shop takes the shop-to-shop spread
  assert.equal(v.spreadFrom, 'shop_spread');
  assert.equal(v.n, 1);
  assert.equal(v.confidence, 'low'); // D-258: one own price is few prices, never "Fairly sure"
  assert.equal(v.centreCents, Math.round(Math.exp((Math.log(2400) + Math.log(2500)) / 2)));
  assert.equal(v.shopper.cents, 2300);
  assert.equal(askCalls.length, asks, 'Claude was asked although Pexi had a price');
  const row = scanRow(body.scanId);
  assert.equal(row.estimate_basis, 'own_prices');
  assert.equal(row.estimate_confidence, 'low');
  assert.equal(row.estimate_zone, v.shopper.zone);
  assert.equal(row.estimate_centre_cents, v.centreCents);
  // Shadow cross-border (D-280 probe C): logged on the scan row from the USD price, never in the response.
  assert.deepEqual(JSON.parse(row.estimate_cross_border as string), {
    fromCurrency: 'USD', n: 1, medianOtherCents: 1800, lowCents: 1494, highCents: 3060, ratioSource: 'probe-c-2026-11-25',
  });
  assert.ok(!JSON.stringify(body).includes('crossBorder'), 'the shadow range reached the shopper');
  assert.equal(row.estimate_sigma_log, v.sigmaLog);
});

test('D-280 probe C: a CAD shopper on a barcode priced only in USD is answered from it (cross_border), range exact, and the scan row records it', async () => {
  const { body } = await identify(US_ONLY, '&shelfPriceCents=1200');
  const v = body.verdict;
  assert.equal(v.basis, 'cross_border');
  assert.equal(v.currency, 'CAD');
  // USD 1000 x [0.83, 1.70]
  assert.equal(v.p10Cents, 830);
  assert.equal(v.p90Cents, 1700);
  assert.equal(v.confidence, 'low');
  assert.ok(v.notes.includes('few_prices'));
  assert.ok(!JSON.stringify(body).includes('crossBorder'), 'the cross-border trace reached the shopper');
  const row = scanRow(body.scanId);
  assert.equal(row.estimate_basis, 'cross_border');
  assert.equal(row.range_basis, 'cross_border');
  assert.deepEqual(JSON.parse(row.estimate_cross_border as string), {
    fromCurrency: 'USD', n: 1, medianOtherCents: 1000, lowCents: 830, highCents: 1700, ratioSource: 'probe-c-2026-11-25',
  });
});

test('case 33: the shopper own thresholds replace the defaults', async () => {
  const t = encodeURIComponent(JSON.stringify({ unit: 'percent', great: 3, good: 1, bad: 50 }));
  const { body } = await identify(OWN, `&shelfPriceCents=2300&thresholds=${t}`);
  assert.deepEqual(body.verdict.thresholds, { greatPct: 3, goodPct: 1, badPct: 50, fromShopper: true });
  assert.equal(body.verdict.shopper.zone, 'great');
});

test('case 2: a barcode missing from the catalogue that a store prices answers under the store name, with a verdict', async () => {
  const { body } = await identify(STORE_ONLY);
  assert.equal(body.outcome, 'not_in_catalogue');
  assert.deepEqual(body.storeIdentity, { name: 'Vodka Number 750 ml', brand: null, size: '750 ml', barcode: STORE_ONLY });
  assert.equal(body.verdict.basis, 'own_prices');
  assert.equal(body.verdict.spreadFrom, 'shop_spread');
  // Sorted into its category: the one store price (2600) is blended toward the cheaper vodka leaf, not left alone.
  assert.ok(body.verdict.centreCents < 2600 && body.verdict.centreCents > 2000, 'the store name was not sorted into its category');
  const row = scanRow(body.scanId);
  assert.equal(row.outcome, 'answered');
  assert.equal(row.estimate_basis, 'own_prices');
});

/**
 * D-235: the scan row records what the sheet showed. The verdict's rung is the tier, the shopper's
 * zone is the zone, and range_source and range_basis say where the shown range came from.
 */
test('D-235: a barcode answered from its category pool records tier, zone, range source and basis as sent', async () => {
  const { body } = await identify(POOL_SELF, '&shelfPriceCents=250');
  assert.equal(body.verdict.basis, 'leaf_category');
  assert.equal(body.rangeSource, 'shin_prices');
  const row = scanRow(body.scanId);
  assert.equal(row.verdict_tier, CLIENT_TIER[body.verdict.shopper.zone]);
  assert.equal(row.verdict_zone, body.verdict.shopper.zone);
  assert.equal(row.range_source, body.rangeSource);
  assert.equal(row.range_basis, body.range.basis);
});

test('D-235: verdict_tier is the tier the sheet showed (good, fair, walk_away), for a good, a reasonable and a bad answer', async () => {
  const seen = new Map<string, string>();
  for (const cents of [1500, 2450, 4500]) {
    const { body } = await identify(OWN, `&shelfPriceCents=${cents}`);
    const zone = body.verdict.shopper.zone as string;
    const row = scanRow(body.scanId);
    assert.equal(row.verdict_tier, CLIENT_TIER[zone], `${cents} cents, zone ${zone}`);
    assert.notEqual(row.verdict_tier, body.verdict.basis, 'verdict_tier must not carry the basis');
    seen.set(zone, String(row.verdict_tier));
  }
  assert.deepEqual([...new Set(seen.values())].sort(), ['fair', 'good', 'walk_away']);
});

test('D-235: the server tier mapping agrees with the one the client draws its sheet with', async () => {
  const chartModule = '../public/js/lib/verdict-chart.js'; // plain JS, no declaration file
  const { ZONE_TIER } = (await import(chartModule)) as { ZONE_TIER: Record<string, string> };
  const { tierOfZone } = await import('../src/distribution.ts');
  for (const zone of ['great', 'good', 'reasonable', 'bad']) assert.equal(tierOfZone(zone), ZONE_TIER[zone], zone);
  assert.equal(tierOfZone(null), 'unknown');
});

test('D-235: a Claude-range answer records tier, zone, range source and basis as sent', async () => {
  const { body } = await identify(ROW_COLA, '&shelfPriceCents=150');
  assert.equal(body.verdict.basis, 'claude_typical');
  assert.equal(body.rangeSource, 'claude_typical');
  const row = scanRow(body.scanId);
  assert.equal(row.verdict_tier, CLIENT_TIER[body.verdict.shopper.zone]);
  assert.equal(row.verdict_zone, body.verdict.shopper.zone);
  assert.equal(row.range_source, 'claude_typical');
  assert.equal(row.range_basis, 'claude_typical');
});

test('D-235: a store-only barcode (named outside the catalogue) records the rung its verdict stood on', async () => {
  const { body } = await identify(STORE_ONLY, '&shelfPriceCents=2000');
  const row = scanRow(body.scanId);
  assert.equal(row.verdict_tier, CLIENT_TIER[body.verdict.shopper.zone]);
  assert.equal(row.verdict_zone, body.verdict.shopper.zone);
  assert.equal(row.range_source, 'shin_prices');
  assert.equal(row.range_basis, body.verdict.basis);
});

test('a CAD shopper on a barcode with no catalogue row and no CAD price, known only from USD rows, gets a named cross_border answer', async () => {
  const { body } = await identify(US_NAMELESS, '&shelfPriceCents=600');
  assert.equal(body.outcome, 'not_in_catalogue');
  assert.deepEqual(body.storeIdentity, { name: 'Maple Candy 200 g', brand: 'Sugarbush', size: '200 g', barcode: US_NAMELESS });
  assert.equal(body.offerManualEntry, false, 'a product a store names was offered as one nothing can name');
  const preview = (await identify(US_NAMELESS, '&preview=1')).body;
  assert.equal(preview.outcome, 'named_outside_catalogue', 'the quick name answer called a named product unknown');
  assert.equal(preview.identity.name, 'Maple Candy 200 g');
  const v = body.verdict;
  assert.equal(v.basis, 'cross_border');
  assert.equal(v.currency, 'CAD');
  // USD 500 x [0.83, 1.70]
  assert.equal(v.p10Cents, 415);
  assert.equal(v.p90Cents, 850);
  assert.ok(v.shopper, 'the typed price is placed on the range');
  assert.equal(body.range.lowCents, 415);
  assert.equal(body.range.highCents, 850);
  const row = scanRow(body.scanId);
  assert.equal(row.outcome, 'answered');
  assert.equal(row.estimate_basis, 'cross_border');
  assert.ok(!JSON.stringify(body).includes('crossBorder'), 'the cross-border trace reached the shopper');
});

test('case 6: a barcode nothing knows asks for the name, with no verdict and no Claude ask', async () => {
  const asks = askCalls.length;
  const { body } = await identify(MISSING);
  assert.equal(body.outcome, 'not_in_catalogue');
  assert.equal(body.offerManualEntry, true);
  assert.equal(body.verdict, null);
  assert.equal(askCalls.length, asks);
});

test('case 3 and 5: a known product with no Pexi price asks Claude once, shared by verdict and range', async () => {
  const asks = askCalls.length;
  const { body } = await identify(COLA);
  assert.equal(askCalls.length, asks + 1, 'one scan, one ask');
  assert.equal(body.verdict.basis, 'claude_typical');
  assert.ok(Math.abs(body.verdict.p10Cents - 199) <= 1 && Math.abs(body.verdict.p90Cents - 349) <= 1);
  assert.equal(body.rangeSource, 'claude_typical');
  assert.equal(body.range.lowCents, 199);
});

test('case 27: Claude down (a refused key) falls to the priors, and the answer still carries a verdict', async () => {
  useClaude(downClaude);
  try {
    const { body } = await identify(SLOW_COLA);
    assert.ok(['category_prior', 'department_prior'].includes(body.verdict.basis), body.verdict.basis);
    assert.equal(body.verdict.confidence, 'low');
    assert.equal(body.noRangeReason, 'model_error');
  } finally {
    useClaude(fakeClaude);
  }
});

test('case 28: a slow Claude is not waited for; the prior answers and the range says claude_slow', async () => {
  useClaude(slowClaude, 40);
  process.env.SHIN_RANGE_ASK_STORE_PATH = join(dir, 'range-ask-slow.json');
  try {
    const started = Date.now();
    const { body } = await identify(SLOW_COLA, '', 'slow-device');
    assert.ok(Date.now() - started < 5000);
    assert.ok(['category_prior', 'department_prior'].includes(body.verdict.basis));
    assert.equal(body.noRangeReason, 'claude_slow');
  } finally {
    process.env.SHIN_RANGE_ASK_STORE_PATH = join(dir, 'range-ask.json');
    useClaude(fakeClaude);
  }
});

test('case 7: a typed name that matches carries a verdict built as its barcode would be', async () => {
  const { status, body } = await get('/api/identify?text=Vodka%20Number&deviceId=typed-test&countryCode=CA&shelfPriceCents=2500');
  assert.equal(status, 200);
  assert.equal(body.found, true);
  assert.deepEqual(Object.keys(body.verdict), [...VERDICT_FIELDS]);
  assert.equal(body.verdict.basis, 'own_prices');
  assert.equal(body.verdict.shopper.cents, 2500);
  const row = scanRow(body.scanId);
  assert.equal(row.estimate_basis, 'own_prices');
});

test('case 8: a typed name that matches nothing is asked of Claude from the typed words', async () => {
  const asks = askCalls.length;
  const { body } = await get('/api/identify?text=zorbo%20fizz%20drink&deviceId=typed-test&countryCode=CA');
  assert.equal(body.found, false);
  // Count only asks about THIS product, as the read-text test below does: the slow-Claude test before
  // this one leaves an ask that can land late under a loaded full run (2026-10-13, 5 !== 4).
  const mine = askCalls.slice(asks).filter((u) => /Product: zorbo fizz drink/.test(u));
  assert.equal(mine.length, 1);
  assert.equal(body.verdict.basis, 'claude_typical');
});

test('read text: the top candidate carries a verdict, and match-text never asks Claude', async () => {
  const asks = askCalls.length;
  const r = await fetch(`${base}/api/match-text`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ lines: ['Own Vodka', '750 ml'], deviceId: 'text-test', countryCode: 'CA' }),
  });
  assert.equal(r.status, 200);
  const body = (await r.json()) as Record<string, any>;
  assert.ok(body.candidates.length > 0);
  assert.deepEqual(Object.keys(body.verdict), [...VERDICT_FIELDS]);
  // Count only asks about THIS product: an earlier test's Claude ask can land late and
  // made a bare length check fail about 1 run in several (2026-10-08, 4 !== 3).
  assert.deepEqual(askCalls.slice(asks).filter((u) => /own vodka/i.test(u)), []);
  assert.equal(scanRow(body.scanId).estimate_basis, body.verdict.basis);
});

test('case 30: out of scans is the paywall, with no verdict', async () => {
  process.env.SHIN_FREE_SCANS_PER_WEEK = '1';
  try {
    const first = await identify(OWN, '', 'paywall-device');
    assert.equal(first.status, 200);
    assert.ok(first.body.verdict);
    const second = await identify(OWN, '', 'paywall-device');
    assert.equal(second.status, 402);
    assert.equal(second.body.verdict, undefined);
    // Typed searches stay free.
    const typed = await get('/api/identify?text=Vodka%20Number&deviceId=paywall-device&countryCode=CA');
    assert.equal(typed.status, 200);
    assert.ok(typed.body.verdict);
  } finally {
    delete process.env.SHIN_FREE_SCANS_PER_WEEK;
  }
});
