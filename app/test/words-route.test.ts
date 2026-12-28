/**
 * `POST /api/words` (Jamin, 2026-12-26): anything with words on it gets a price, "and count as one of their
 * scans". Read out of HTTP responses with a fake Claude: what is charged, what is free, whose prices win.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { AddressInfo } from 'node:net';

const dir = mkdtempSync(join(tmpdir(), 'shin-words-route-'));
process.env.SHIN_SCANS = join(dir, 'scans.db');
process.env.SHIN_REPEAT_CACHE = join(dir, 'repeat-cache.db');
process.env.SHIN_GAPS = join(dir, 'gaps.db');
process.env.SHIN_CORRECTIONS = join(dir, 'corrections.db');
process.env.SHIN_PHOTOS = join(dir, 'photos');
process.env.SHIN_CATALOGUE = join(dir, 'no-catalogue.db');
process.env.SHIN_PRICES = join(dir, 'prices.db');
process.env.SHIN_RANGE_ASK_STORE_PATH = join(dir, 'range-ask.json');
process.env.PORT = '0';
process.env.SHIN_CATALOGUE_FIRST = '1';
process.env.SHIN_FREE_SCANS_PER_WEEK = '3';
delete process.env.SHIN_INVITE_CODE;
delete process.env.SHIN_RANGE_ASK_MONTHLY_CAP;
delete process.env.SHIN_RANGE_ASK_CEILING_CENTS;
delete process.env.ANTHROPIC_API_KEY;
process.env.GEMINI_API_KEY = 'test-key-never-sent';

const { openCatalogue, rebuildFts } = await import('../../catalogue/src/schema.ts');
const { rebuildCategoriesFromPaths } = await import('../../catalogue/test/helpers/path-taxonomy.ts');
const { Catalogue } = await import('../../catalogue/src/search.ts');
const { openPrices, recordObservation } = await import('../../price/src/store.ts');
{
  const db = openPrices(process.env.SHIN_PRICES!);
  const today = new Date().toISOString().slice(0, 10);
  const put = (code: string, name: string, cents: number, shop: string, seenOn = today) =>
    recordObservation(db, {
      code, seller: 'openprices', sellerSku: `${code}-${shop}`, sellerName: name, sellerBrand: null, priceCents: cents, kind: 'regular', unitPriceCents: null, unitLabel: null,
      currency: 'CAD', country: 'CA', region: 'Ontario', joinMethod: 'gtin', seenOn, url: null, imageUrl: null, inStock: null, storeName: shop, storeCity: null, storeOsm: null, pageGtin: code,
    } as never);
  for (const [i, shop] of ['Loblaws', 'Metro', 'Voila', 'No Frills'].entries()) {
    put('0057000013165', 'Heinz Tomato Ketchup, 750 mL Squeeze Bottle', 629 + i * 20, shop);
    put('0057000013172', 'Heinz Hot Mustard 750 mL', 629 + i * 20, shop);
    put('0057000013189', 'Heinz Garlic Mayonnaise 400 mL', 2900 + i * 20, shop);
    put('0057000013196', 'Heinz Sweet Relish 375 mL', 499, shop, '2025-01-02');
  }
  db.close();
}

const COLA = '0627990010019';
const catDb = openCatalogue(':memory:');
catDb.prepare(`
  INSERT INTO product (code, name, name_en, name_fr, brands, quantity, size_value,
    size_unit, category_path, leaf_category, allergens, sold_in_canada, source)
  VALUES (?,?,?,NULL,?,?,?,?,?,?,'[]',1,'test')`)
  .run(COLA, 'Maple Cola Classic', 'Maple Cola Classic', 'Fizzco', '2 L', 2000, 'ml', '["en:beverages","en:sodas","en:colas"]', 'en:colas');
rebuildFts(catDb);
rebuildCategoriesFromPaths(catDb);
const off = async () => { throw new Error('vector arm should be off'); };
const catalogue = new Catalogue(catDb, { id: 'test:none', dim: 384, embedPassages: off, embedQuery: off } as unknown as ConstructorParameters<typeof Catalogue>[1]);

const base0 = { tag_price_cents: null, tag_was_cents: null, tag_unit: null, size: null, brand: null, grocery: false, confidence: 'medium' };
const ANSWERS: [RegExp, Record<string, unknown> | Error][] = [
  [/KETCHUP/, { ...base0, what: 'product', name: 'Tomato Ketchup', brand: 'Heinz', grocery: true, size: '750 mL', low_cents: 349, high_cents: 499, unit: '750 mL bottle' }],
  [/YELLOW MUSTARD/, { ...base0, what: 'product', name: 'Yellow Mustard', brand: 'Heinz', grocery: true, size: '750 mL', low_cents: 349, high_cents: 499, unit: '750 mL bottle' }],
  [/GARLIC MAYO/, { ...base0, what: 'product', name: 'Garlic Mayonnaise', brand: 'Heinz', grocery: true, size: '400 mL', low_cents: 499, high_cents: 699, unit: '400 mL jar' }],
  [/RELISH/, { ...base0, what: 'product', name: 'Sweet Relish', brand: 'Heinz', grocery: true, size: '375 mL', low_cents: 349, high_cents: 499, unit: '375 mL jar' }],
  [/SHOE/, { ...base0, what: 'product', name: 'Air Max 90 shoes', brand: 'Nike', low_cents: 15000, high_cents: 19000, unit: 'one pair' }],
  [/ORANGE/, { ...base0, what: 'kind', name: 'cara cara oranges', tag_price_cents: 158, tag_was_cents: 299, tag_unit: 'lb', low_cents: 249, high_cents: 399, unit: 'per lb' }],
  [/PLAIN COLA/, { ...base0, what: 'product', name: 'Maple Cola', brand: 'Fizzco', grocery: true, size: '2 L', low_cents: 199, high_cents: 349, unit: '2 L bottle' }],
  [/COLA/, { ...base0, what: 'product', name: 'Maple Cola Classic', brand: 'Fizzco', grocery: true, size: '2 L', low_cents: 199, high_cents: 349, unit: '2 L bottle' }],
  [/KETTLE/, { ...base0, what: 'kind', name: 'electric kettle', tag_price_cents: 2499, tag_unit: 'each', low_cents: 2500, high_cents: 4500, unit: 'one kettle' }],
  [/YAMAHA/, { ...base0, what: 'unclear', name: null, brand: 'Yamaha', low_cents: null, high_cents: null, unit: null }],
  [/OUTAGE/, new Error('socket closed')],
  [/SORTIE/, { ...base0, what: 'unclear', why_unclear: 'not_for_sale', name: null, low_cents: null, high_cents: null, unit: null }],
  [/GARLIC NAAN/, { ...base0, what: 'unclear', why_unclear: 'several', name: null, low_cents: null, high_cents: null, unit: null }],
  [/X1L TT/, { ...base0, what: 'unclear', why_unclear: 'unreadable', name: null, low_cents: null, high_cents: null, unit: null }],
  [/IPHONE/, { ...base0, what: 'product', why_unclear: 'none', name: 'iPhone 17 256GB', brand: 'Apple', size: '256GB', low_cents: 104900, high_cents: 149900, unit: 'one phone' }],
  [/IPAD/, { ...base0, what: 'product', why_unclear: 'none', name: 'iPad 11-inch', brand: 'Apple', brand_as_read: 'IPAD', low_cents: 49900, high_cents: 64900, unit: 'one tablet' }],
  [/CRYSTAL/, { ...base0, what: 'product', why_unclear: 'none', name: '65" Crystal UHD TV', brand: 'Samsung', size: '65"', low_cents: 69900, high_cents: 99900, unit: 'one TV' }],
  [/GADGET/, { ...base0, what: 'product', why_unclear: 'none', name: 'Gadget 1256 GB', brand: null, size: '256 GB', low_cents: 1000, high_cents: 1500, unit: 'one' }],
  [/WIDGET/, { ...base0, what: 'kind', why_unclear: 'none', name: 'widget', low_cents: null, high_cents: null, unit: null }],
  [/ZORVELLA/, { ...base0, what: 'product', why_unclear: 'none', brand_unknown: true, name: 'hydrating lip oil', brand: 'Zorvella', low_cents: 1000, high_cents: 2500, unit: 'one tube' }],
];
const asked: string[] = [];
const rangeAskProvider = {
  name: 'fake-claude-words',
  async send(req: { user: string }) {
    asked.push(req.user);
    const value = ANSWERS.find(([re]) => re.test(req.user))?.[1];
    if (value instanceof Error || value === undefined) throw value ?? new Error('no answer set');
    return { value, usage: { inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheCreationTokens: null }, provider: 'anthropic', model: 'claude-test' };
  },
};

const { server, setCatalogueForTests, setCatalogueFirstForTests, resetPaidCallLimitersForTests } = await import('../server.ts');
const { warmPriceNames } = await import('../src/own-prices.ts');
const { getScan } = await import('../src/scans.ts');
const { usageFor } = await import('../src/scan-quota.ts');
let base = '';
const seam = (requireClaudeConsent: boolean) => setCatalogueFirstForTests({ searcher: catalogue, db: catDb, rangeAskProvider: rangeAskProvider as never, requireClaudeConsent });
before(async () => {
  if (!server.listening) await new Promise<void>((r) => server.once('listening', () => r()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  setCatalogueForTests(catalogue);
  seam(false);
});
after(async () => {
  setCatalogueForTests(null);
  setCatalogueFirstForTests(null);
  delete process.env.SHIN_CATALOGUE_FIRST;
  delete process.env.SHIN_FREE_SCANS_PER_WEEK;
  await new Promise<void>((r) => server.close(() => r()));
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows keeps the sqlite file locked. */ }
});

let phones = 0;
const newPhone = () => `words-phone-${(phones += 1)}`;
async function words(deviceId: string, lines: string[], more: Record<string, unknown> = {}) {
  const r = await fetch(`${base}/api/words`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ lines, deviceId, countryCode: 'CA', region: 'Ontario', ...more }),
  });
  return { status: r.status, body: (await r.json()) as Record<string, any> };
}
const used = async (deviceId: string) => usageFor(deviceId, 3).used;

test('a pair of shoes gets a price, says what the price is for, and is one scan', async () => {
  const phone = newPhone();
  const { status, body } = await words(phone, ['NIKE', 'SHOE AIR MAX 90']);
  assert.equal(status, 200);
  assert.equal(body.outcome, 'answered');
  assert.equal(body.label, 'Nike Air Max 90 shoes');
  assert.equal(body.words.range.unit, 'one pair');
  assert.equal(body.verdict.basis, 'claude_typical');
  assert.ok(body.verdict.centreCents > 14000 && body.verdict.centreCents < 20000, `centre ${body.verdict.centreCents}`);
  assert.ok(!body.verdict.notes.includes('size_assumed'));
  assert.equal(await used(phone), 1);
  assert.equal(getScan(body.scanId)?.resolved_label, 'Nike Air Max 90 shoes');
});

test('a size the name already says is not said twice', async () => {
  assert.equal((await words(newPhone(), ['IPHONE 17', '256GB'])).body.label, 'Apple iPhone 17 256GB');
  assert.equal((await words(newPhone(), ['IPAD', '11-INCH'])).body.label, 'iPad 11-inch', 'a name with its own capitals keeps them when no maker stands in front');
  assert.equal((await words(newPhone(), ['SAMSUNG', 'CRYSTAL UHD 65"'])).body.label, 'Samsung 65" Crystal UHD TV');
  assert.equal((await words(newPhone(), ['GADGET 1256 GB', '256 GB'])).body.label, 'Gadget 1256 GB 256 GB', 'another number that ends the same is not it');
});

test('a sale tag read off the shelf is the price the answer is about, per pound', async () => {
  const { body } = await words(newPhone(), ['CARA CARA ORANGE', '$1.58 LB', 'Reg $2.99']);
  assert.equal(body.verdict.shopper.cents, 158);
  assert.ok(['great', 'good'].includes(body.verdict.shopper.zone), body.verdict.shopper.zone);
  assert.ok(body.verdict.centreCents >= 249 && body.verdict.centreCents <= 399, `centre ${body.verdict.centreCents}`);
  assert.equal(body.words.tag.unit, 'lb');
});

test('a price the shopper typed for a thing beats the one on its tag', async () => {
  const { body } = await words(newPhone(), ['KETTLE', '$24.99'], { shelfPriceCents: 1999 });
  assert.equal(body.words.tag.cents, 2499);
  assert.equal(body.verdict.shopper.cents, 1999);
});

test('a product the catalogue holds is answered as its own barcode', async () => {
  const { body } = await words(newPhone(), ['FIZZCO', 'MAPLE COLA CLASSIC', '2 L']);
  assert.equal(body.ownMatch?.code, COLA);
  assert.ok(body.verdict);
});

test('a product whose name says more than the package did is not named as that product', async () => {
  // The catalogue's only cola is "Maple Cola Classic"; nobody read "Classic", so it may be another one.
  const { body } = await words(newPhone(), ['FIZZCO', 'PLAIN COLA', '2 L']);
  assert.equal(body.label, 'Fizzco Maple Cola 2 L');
  assert.equal(body.ownMatch ?? null, null);
  assert.ok(body.verdict);
});

test('a package the stores price is answered from those prices, without saying it is that barcode', async () => {
  const cold = await words(newPhone(), ['HEINZ', 'TOMATO KETCHUP', '750 mL']);
  // Nobody waits for the name index. It starts building when the server does, so on a slow or busy machine it can already be done
  // here (2026-12-28): either way the first press is answered, from the range or from the stores.
  assert.ok(['claude_typical', 'own_prices'].includes(cold.body.verdict.basis), `basis ${cold.body.verdict.basis}`);
  assert.equal(await warmPriceNames(process.env.SHIN_PRICES!), true);
  const { body } = await words(newPhone(), ['HEINZ', 'TOMATO KETCHUP', '750 mL']);
  assert.equal(body.verdict.basis, 'own_prices');
  assert.ok(body.verdict.centreCents >= 629 && body.verdict.centreCents <= 689, `centre ${body.verdict.centreCents}`);
  assert.equal(body.verdict.currency, 'CAD');
  assert.notEqual(body.verdict.confidence, 'high');
  assert.equal(body.label, 'Heinz Tomato Ketchup 750 mL');
  assert.equal(body.ownMatch ?? null, null);
  assert.equal((getScan(body.scanId) as unknown as Record<string, unknown>).range_source, 'shin_prices');
  assert.equal(getScan(body.scanId)?.resolved_code, null);
});

test('no store price for another variety, a price far from what it should cost, old prices, or a U.S. shopper', async () => {
  const basis = async (lines: string[], more = {}) => (await words(newPhone(), lines, more)).body.verdict.basis;
  assert.notEqual(await basis(['HEINZ', 'YELLOW MUSTARD', '750 mL']), 'own_prices');
  assert.notEqual(await basis(['HEINZ', 'GARLIC MAYO', '400 mL']), 'own_prices');
  assert.notEqual(await basis(['HEINZ', 'SWEET RELISH', '375 mL']), 'own_prices');
  assert.notEqual(await basis(['HEINZ', 'TOMATO KETCHUP', '750 mL'], { countryCode: 'US', region: 'Ohio' }), 'own_prices');
});

test('Claude is asked once for an answer, never twice', async () => {
  const before = asked.length;
  await words(newPhone(), ['FIZZCO', 'MAPLE COLA', 'CLASSIC', '2 L']);
  assert.equal(asked.length, before + 1);
});

test('a brand alone is free, and hands back what was read', async () => {
  const phone = newPhone();
  const { body } = await words(phone, ['YAMAHA']);
  assert.deepEqual([body.outcome, body.prefill, body.verdict ?? null], ['unclear', 'Yamaha', null]);
  assert.equal(await used(phone), 0);
});

test('Claude down is free and says so, and can be tried again', async () => {
  const phone = newPhone();
  const { status, body } = await words(phone, ['OUTAGE'], { requestId: 'req-outage-1' });
  assert.deepEqual([status, body.outcome], [200, 'not_asked']);
  assert.equal(await used(phone), 0);
  const before = asked.length;
  await words(phone, ['OUTAGE'], { requestId: 'req-outage-1' });
  assert.equal(asked.length, before + 1);
});

test('the same press sent twice is one scan', async () => {
  const phone = newPhone();
  const [a, b] = await Promise.all([1, 2].map(() => words(phone, ['SHOE'], { requestId: 'req-double-1' })));
  assert.equal(a.body.scanId, b.body.scanId);
  assert.equal(await used(phone), 1);
});

test('the scan after the last free one is refused before Claude is asked', async () => {
  const phone = newPhone();
  for (let i = 0; i < 3; i += 1) assert.equal((await words(phone, ['SHOE', `row ${i}`])).status, 200);
  const before = asked.length;
  const { status, body } = await words(phone, ['SHOE', 'one more']);
  assert.deepEqual([status, body.error, body.used], [402, 'scan_limit', 3]);
  assert.equal(asked.length, before);
});

test('fixing the name of an answer is free, only on your own answer, and not for ever', async () => {
  const phone = newPhone();
  const first = await words(phone, ['SHOE', 'fix me']);
  for (let i = 0; i < 5; i += 1) {
    const fixed = await words(phone, ['MAPLE COLA', `try ${i}`], { fixScanId: first.body.scanId });
    assert.equal(fixed.body.outcome, 'answered');
  }
  assert.equal(await used(phone), 1);
  await words(phone, ['MAPLE COLA', 'sixth'], { fixScanId: first.body.scanId });
  assert.equal(await used(phone), 2, 'a sixth fix is a scan of its own');
  const other = newPhone();
  await words(other, ['MAPLE COLA', 'theirs'], { fixScanId: first.body.scanId });
  assert.equal(await used(other), 1, "another phone's answer does not make this one free");
});

test('a name typed by hand is free, as every typed name is', async () => {
  const phone = newPhone();
  const { body } = await words(phone, ['SHOE typed by hand'], { typed: true });
  assert.equal(body.outcome, 'answered');
  assert.equal(await used(phone), 0);
});

test('no yes to Claude: nothing is sent, nothing is charged', async () => {
  seam(true);
  try {
    const phone = newPhone();
    const before = asked.length;
    const { body } = await words(phone, ['SHOE', 'no consent']);
    assert.deepEqual([body.outcome, body.reason], ['not_asked', 'no_permission']);
    assert.equal(asked.length, before);
    assert.equal(await used(phone), 0);
  } finally {
    seam(false);
  }
});

test('a French shopper gets the unit in French, and never the English answer kept from before', async () => {
  await words(newPhone(), ['SHOE both languages']);
  const before = asked.length;
  const r = await fetch(`${base}/api/words`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-shin-lang': 'fr' },
    body: JSON.stringify({ lines: ['SHOE both languages'], deviceId: newPhone(), countryCode: 'CA', region: 'Quebec' }),
  });
  assert.equal(((await r.json()) as { outcome: string }).outcome, 'answered');
  assert.equal(asked.length, before + 1);
  assert.match(asked.at(-1) ?? '', /Shopper reads: French/);
});

test('no phone id, no words and a wrong method are refused', async () => {
  assert.equal((await words('', ['SHOE'])).status, 403);
  assert.equal((await words(newPhone(), [])).status, 400);
  assert.equal((await fetch(`${base}/api/words`)).status, 405);
});

test('a fix sent the way the app sends it leaves the typed-name allowance alone, and a fix of a fix is free too', async () => {
  const phone = newPhone();
  const first = await words(phone, ['SHOE']);
  let last = first.body.scanId;
  for (let i = 0; i < 5; i += 1) {
    const fixed = await words(phone, ['SHOE', `again ${i}`], { typed: true, fixScanId: last });
    assert.equal(fixed.body.outcome, 'answered', `fix ${i + 1}`);
    last = fixed.body.scanId;
  }
  // Three typed asks a week here: all three are still there after five fixes.
  for (let i = 0; i < 3; i += 1) assert.equal((await words(phone, ['SHOE', `typed ${i}`], { typed: true })).body.outcome, 'answered', `typed ${i + 1}`);
  // The five are shared by the whole chain: a sixth fix is an ordinary typed ask, and that allowance is now used.
  assert.equal((await words(phone, ['SHOE', 'sixth'], { typed: true, fixScanId: last })).body.outcome, 'not_asked');
});

test('a price typed for the thing itself is never set against a price per pound', async () => {
  const phone = newPhone();
  const got = await words(phone, ['ORANGE', '$1.58 LB', 'Reg $2.99'], { shelfPriceCents: 60 });
  assert.equal(got.body.words.range.per, 'lb');
  assert.equal(got.body.verdict.shopper.cents, 158);
});

test('every press with no price says why, is free, and is counted under its own name', async () => {
  const phone = newPhone();
  for (const [lines, why, filed] of [
    [['EXIT', 'SORTIE'], 'not_for_sale', 'not_for_sale'],
    [['BUTTER CHICKEN 16.95', 'GARLIC NAAN 3.95'], 'several', 'several_things'],
    [['MILK 4.99', 'EGGS 7.49', 'SUBTOTAL 12.48'], 'several', 'several_things'],
    [['X1L TT', '|||'], 'unreadable', 'words_unreadable'],
    [['YAMAHA'], 'unknown', 'not_in_catalogue'],
    [['WIDGET 9'], 'unknown', 'no_price'],
  ] as const) {
    const { body } = await words(phone, [...lines]);
    assert.deepEqual([body.outcome, body.why, body.verdict ?? null], ['unclear', why, null], lines.join('|'));
    const row = getScan(body.scanId as number) as { failure_class: string; outcome: string };
    assert.deepEqual([row.outcome, row.failure_class], ['refused', filed], lines.join('|'));
  }
  assert.equal(await used(phone), 0);
});

test('a bank card or an ID card from an older build goes to nobody and is not written down', async () => {
  const phone = newPhone();
  const before = asked.length;
  for (const lines of [['VISA', '4111 1111 1111 1111', 'JANE DOE'], ['DRIVER LICENCE', 'ONTARIO', 'DOE JANE']]) {
    const { status, body } = await words(phone, lines);
    assert.deepEqual([status, body.outcome, body.why, body.scanId ?? null, body.prefill], [200, 'unclear', 'private_card', null, '']);
  }
  assert.equal(asked.length, before);
});

test('a brand nobody has heard of is priced as its kind, and says so', async () => {
  const { body } = await words(newPhone(), ['ZORVELLA', 'Hydrating Lip Oil']);
  assert.equal(body.outcome, 'answered');
  assert.equal((body.words as { brandUnknown: boolean }).brandUnknown, true);
  assert.equal(((await words(newPhone(), ['SHOE', 'NIKE'])).body.words as { brandUnknown: boolean }).brandUnknown, false);
});

test('shoppers with no invite code never use up one limit between them; one address still has its own (D-373)', async () => {
  const press = async (ip: string): Promise<number> => {
    const r = await fetch(`${base}/api/words`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
      body: JSON.stringify({ lines: ['MILK 4.99', 'EGGS 7.49', 'SUBTOTAL 12.48'], deviceId: newPhone(), countryCode: 'CA', region: 'Ontario' }),
    });
    await r.arrayBuffer();
    return r.status;
  };
  resetPaidCallLimitersForTests({ SHIN_RATE_CODE_PER_10MIN: '3', SHIN_RATE_CODE_PER_DAY: '3', SHIN_RATE_IP_PER_10MIN: '4' });
  try {
    for (let i = 1; i <= 8; i++) assert.notEqual(await press(`203.0.113.${i}`), 429, `shopper ${i} was refused for what the others did`);
    const one: number[] = [];
    for (let i = 0; i < 5; i++) one.push(await press('198.51.100.7'));
    assert.deepEqual(one.map((s) => s === 429), [false, false, false, false, true]);
  } finally {
    resetPaidCallLimitersForTests({});
  }
});
