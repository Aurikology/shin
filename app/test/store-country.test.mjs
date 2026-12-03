/** D-299: the market follows the country of the phone's store account, American or Canadian, and nothing else moves it. */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser, makeDocument, makeStorage } from './mini-dom.mjs';

const storage = makeStorage();
installBrowser({ doc: makeDocument(), storage });
const calls = [];
globalThis.fetch = async (url, init = {}) => { calls.push({ url: String(url), init }); return { ok: true, status: 200, json: async () => ({ product: null }) }; };

const { FLAGS } = await import('../public/js/flags.js');
const { applyFlags, followStoreCountry, servedCountry } = await import('../public/js/flags-boot.js');
const { resetPurchasesForTests, purchasesPlugin } = await import('../public/js/purchases.js');
const store = await import('../public/js/store.js');
const api = await import('../public/js/api.js');

/** A phone whose store account answers `storefront` (a function). */
const phone = (storefront, platform = 'ios') => ({
  SHIN_RC_KEYS: { ios: 'k', android: 'k' },
  Capacitor: { getPlatform: () => platform, isPluginAvailable: () => true, Plugins: { Purchases: { configure: async () => {}, ...(storefront ? { getStorefront: storefront } : {}) } } },
});
const code = () => store.market().code;

beforeEach(() => { resetPurchasesForTests(); storage.setItem('shin.storeCountry', ''); applyFlags(); });

test('an American account gets the American market and dollars on the wire, at once and on the next launch', async () => {
  assert.equal(code(), 'CA');
  for (const said of ['USA', 'US', 'usa']) assert.equal(await followStoreCountry(phone(async () => ({ countryCode: said }))), 'US', said);
  assert.deepEqual([code(), store.market().currency], ['US', 'USD']);
  calls.length = 0;
  await api.identify({ gtin: '0123456789012' });
  const u = new URL(calls[0].url, 'http://x');
  assert.deepEqual([u.searchParams.get('countryCode'), u.searchParams.get('currency')], ['US', 'USD']);
  applyFlags(); // the next launch, before the store answers
  assert.equal(code(), 'US');
});

test('a Canadian account stays Canadian, and moving the account moves the market back', async () => {
  await followStoreCountry(phone(async () => ({ countryCode: 'USA' }), 'ios'));
  resetPurchasesForTests();
  assert.equal(await followStoreCountry(phone(async () => ({ countryCode: 'CA' }), 'android')), 'CA');
  assert.equal(code(), 'CA');
});

test('no store, an old plugin, an error, silence or another country leaves the market as it was', async () => {
  await followStoreCountry(phone(async () => ({ countryCode: 'USA' })));
  const others = [undefined, {}, phone(null), phone(async () => { throw new Error('no'); }), phone(async () => null), phone(async () => ({})), phone(async () => ({ countryCode: 'FRA' })), phone(async () => ({ countryCode: 'constructor' }))];
  for (const win of others) {
    resetPurchasesForTests();
    assert.equal(await followStoreCountry(win), null);
    assert.equal(code(), 'US');
  }
  assert.equal(servedCountry('__proto__'), null);
  storage.setItem('shin.storeCountry', 'nonsense');
  applyFlags();
  assert.equal(code(), 'CA', 'a spoiled stored value is Canada');
});

test('with the market picker on, the store does not move a person\'s own choice', async () => {
  applyFlags({ ...FLAGS, market: true });
  store.setMarket('France', 'EUR');
  assert.equal(await followStoreCountry(phone(async () => ({ countryCode: 'USA' })), { ...FLAGS, market: true }), null);
  assert.equal(store.market().country, 'France');
});

test('a phone build without the purchases plugin has none, and nothing is called on it', () => {
  const asked = [];
  const cap = (has) => ({ Capacitor: { getPlatform: () => 'ios', isPluginAvailable: (n) => { asked.push(n); return has; }, registerPlugin: () => ({ proxy: true }) } });
  assert.equal(purchasesPlugin(cap(false)), null);
  assert.deepEqual(asked, ['Purchases']);
  assert.deepEqual(purchasesPlugin(cap(true)), { proxy: true });
});
