/**
 * The bars on a store's own shelf tag. Btrust's tags (26 photos Jamin took, 2026-12-27) print 14 digits in Code 128: the
 * product's barcode without its last digit, zeros in front. Pexi refused them as misreads, so no tag in the shop named its product.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalBarcode } from '../src/barcode.ts';
import { answerBarcodeFromCatalogue, catalogueHitIdentity, type BarcodeDeps } from '../src/catalogue-first.ts';
import { extractGtin } from '../src/eye/barcode.ts';
import { hasValidCheckDigit, storesOwnCode } from '../public/js/lib/gtin.js';

const strip = (s: string) => s.replace(/^0+/, '');

/** Tag digits, and the product barcode the names file holds for that product. */
const TAGS: ReadonlyArray<readonly [string, string]> = [
  ['00073796400086', '737964000868'], // Mang Tomas All Purpose Sauce
  ['00085722800051', '857228000516'], // cremini
  ['00003338345080', '33383450803'], // white mushrooms
  ['00006143088502', '61430885025'], // SweeTango apples
  ['00697227130304', '6972271303040'], // a 13 digit product code
];

test('the phone completes a tag code that lost its last digit, and only that', () => {
  for (const [tag, full] of TAGS) {
    const read = extractGtin(tag, 'Code128');
    assert.equal(strip(read), full);
    assert.ok(hasValidCheckDigit(read), `${read} would still be turned away as a misread`);
  }
  for (const [text, format, why] of [
    ['00073796400086', 'ITF14', 'ITF has no checksum of its own, so this may be a misread'],
    ['737964000867', 'UPCA', 'a misread product barcode'],
    ['10073796400086', 'Code128', 'a case code, not a padded tag'],
    ['00074880175998', 'Code128', 'already whole'],
    ['SKU-123456789012', 'Code128', 'not digits'],
  ] as const) assert.equal(extractGtin(text, format), text, why);
});

test('the server reads the same tag code the same way', () => {
  for (const [tag, full] of TAGS) assert.equal(strip(canonicalBarcode(tag)!.gtin), full);
  assert.equal(canonicalBarcode('737964000867'), null, 'a misread 12 digit barcode is still refused');
  assert.equal(canonicalBarcode('00020822200000')!.how, 'variable_measure', 'the store\'s weighed oxtail');
  assert.equal(canonicalBarcode('00020822200000')!.variableMeasure!.embeddedPriceCents, null, 'a tag\'s zeros are no price');
  assert.equal(canonicalBarcode('00000000006044'), null, 'a store\'s own number is no product');
});

const row = (code: string, name: string) => ({ code, name, brands: null, quantity: null, leafCategory: null, categoryPath: [] as string[] });
const deps = (rows: Record<string, ReturnType<typeof row>>): BarcodeDeps => ({
  lookup: { byGtin: (c: string) => rows[strip(c)] ?? null }, prices: null, catalogue: null, country: 'CA', currency: 'CAD', asOf: '2026-12-27',
});

test('a tag code that looks whole by chance is tried as printed, then completed', async () => {
  // One tag code in ten ends in a digit that happens to check: the curry's and the enoki's do.
  const c = canonicalBarcode('00007488017599')!;
  assert.equal(strip(c.gtin), '7488017599');
  assert.equal(strip(c.alternate!.gtin), '74880175998');
  const curry = deps({ '74880175998': row('0074880175998', 'Hot Golden Curry') });
  assert.equal(catalogueHitIdentity(c, curry.lookup)?.name, 'Hot Golden Curry');
  assert.equal((await answerBarcodeFromCatalogue(c, curry)).answer.identity?.name, 'Hot Golden Curry');
  const whole = deps({ '7488017599': row('007488017599', 'As printed'), '74880175998': row('0074880175998', 'Hot Golden Curry') });
  assert.equal(catalogueHitIdentity(c, whole.lookup)?.name, 'As printed');
});

test('a produce number on a tag is that produce, sold by the pound', () => {
  assert.equal(canonicalBarcode('00000000004961')!.alternate?.plu?.code, '4961');
  assert.equal(canonicalBarcode('00000000004011')!.plu?.code ?? canonicalBarcode('00000000004011')!.alternate?.plu?.code, '4011');
});

test('a store\'s own number is told apart, so the words on the tag are read instead', () => {
  for (const own of ['00000000006044', '00000000006045', '00000000006021', '00000000050291', '00000000061311']) {
    assert.equal(storesOwnCode(own), true, own);
    assert.equal(storesOwnCode(extractGtin(own, 'Code128')), true, `${own} as the phone passes it on`);
  }
  for (const not of ['00000000004961', '00000000049610', '00000000004011', '00000000940115', '00073796400086', '00020822200000', '000000040112', '96385074', '737964000868', null, '']) {
    assert.equal(storesOwnCode(not as string), false, String(not));
  }
});

/* Jamin in a shoe shop, build 24, 2026-12-28: 27 of 29 presses read the shop's square code and called it a damaged barcode. */
test('a shop code with letters in it is the shop\'s own, so the words are read', () => {
  for (const own of ['HOKA-0056-00-0', 'TIMB-0033-01-0', 'https://example.com/shoes']) {
    assert.equal(storesOwnCode(extractGtin(own, 'DataMatrix')), true, own);
  }
});

test('a product number inside a square code is taken out of it', () => {
  assert.equal(extractGtin('(01)00841432014131(13)260817(10)034420', 'DataMatrix'), '00841432014131');
  assert.equal(extractGtin('\u001d010084143201413113260817', 'DataMatrix'), '00841432014131');
  assert.equal(extractGtin('https://zs.yishutec.com/gtin/6917074111188', 'QRCode'), '6917074111188');
  assert.equal(extractGtin('https://id.gs1.org/01/00841432014131/10/A1', 'QRCode'), '00841432014131');
  // One whose check digit fails is not a product number.
  assert.equal(extractGtin('https://example.com/gtin/6917074111187', 'QRCode'), 'https://example.com/gtin/6917074111187');
});
