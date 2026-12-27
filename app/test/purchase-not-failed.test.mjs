/**
 * Purchases that are not failures (2026-12-26): a child's purchase waiting for a parent (Ask to Buy) and a plan this store account
 * already holds both said "The purchase did not go through", which asks the shopper to pay again. And a second tap on Share
 * while the sheet was opening said the sharing failed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });
const purchases = await import('../public/js/purchases.js');
const { isDismissal } = await import('../public/js/lib/native-share.js');
const { TABLES } = await import('../public/js/ui-strings.js');

const store = (code, active) => {
  purchases.resetPurchasesForTests();
  const calls = [];
  const customerInfo = { entitlements: { active: active ? { plus: { isActive: true } } : {} } };
  const plugin = {
    configure: async () => {}, isConfigured: async () => ({ isConfigured: true }), setLogLevel: async () => {}, logIn: async () => ({ customerInfo }),
    purchasePackage: async () => { throw Object.assign(new Error('store said no'), { code }); },
    restorePurchases: async () => { calls.push('restore'); return { customerInfo }; },
    getCustomerInfo: async () => ({ customerInfo }),
  };
  return { calls, win: { SHIN_RC_KEYS: { ios: 'appl_test' }, Capacitor: { getPlatform: () => 'ios', isNativePlatform: () => true, isPluginAvailable: () => true, Plugins: { Purchases: plugin } } } };
};

test('a purchase waiting for approval is pending, not failed, and turns nothing on', async () => {
  const out = await purchases.subscribe({}, store('20', false).win);
  assert.deepEqual([out.pending, out.plus, out.cancelled], [true, false, false]);
  for (const lang of Object.keys(TABLES)) assert.ok(TABLES[lang].paywall_pending, `${lang} has no words for it`);
});

test('a plan this account already holds turns Plus on', async () => {
  const s = store('6', true);
  assert.equal((await purchases.subscribe({}, s.win)).plus, true);
  assert.deepEqual(s.calls, ['restore']);
});

test('control: a real failure still throws, and so does "already bought" with nothing to restore', async () => {
  await assert.rejects(purchases.subscribe({}, store('2', false).win));
  await assert.rejects(purchases.subscribe({}, store('6', false).win));
});

test('a second tap on Share while the sheet is opening is not a failure', () => {
  assert.equal(isDismissal(new Error("Can't share while sharing is in progress")), true);
  assert.equal(isDismissal(Object.assign(new Error('An earlier share has not yet completed.'), { name: 'InvalidStateError' })), true);
  assert.equal(isDismissal(new Error('disk full')), false);
});
