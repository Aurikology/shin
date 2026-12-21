/**
 * The kit's "Save 37% with yearly vs. 12 monthly payments." line on the Plus screen (PC ruling 2026-12-21: the
 * no-savings rule is about groceries; yearly against twelve of our own monthly payments is a true comparison of our own
 * prices). Pinned: worked out on the phone from the store's own price figures (RevenueCat product.price and
 * currencyCode, never typed numbers), rounded down, and hidden when either price is missing or the currencies differ.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

const storage = makeStorage();
installBrowser({ doc: makeDocument(), storage });

const purchases = await import('../public/js/purchases.js');
const paywallMod = await import('../public/js/screens/paywall.js');
const paywall = paywallMod.default;
const { yearlySavingPercent } = paywallMod;

const settle = () => new Promise((r) => setTimeout(r, 0));
const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

function stubRoot() {
  const body = { innerHTML: '' };
  return {
    innerHTML: '',
    body,
    querySelector: (sel) => (sel === '[data-pw-body]' ? body : null),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}

/** An iPhone build whose RevenueCat offering carries `monthly` and `yearly` as { price, currencyCode, priceString }. */
function phone(monthly, yearly) {
  const pkg = (id, p, period) => ({
    identifier: id,
    product: { identifier: id, subscriptionPeriod: period, ...p },
  });
  const info = { entitlements: { active: {} } };
  const Purchases = {
    configure: async () => {},
    getOfferings: async () => ({ current: null, all: { default: { availablePackages: [pkg('pexi_plus_monthly', monthly, 'P1M'), pkg('pexi_plus_yearly', yearly, 'P1Y')] } } }),
    getCustomerInfo: async () => ({ customerInfo: info }),
  };
  return {
    SHIN_RC_KEYS: { ios: 'appl_test_public', android: 'goog_test_public' },
    Capacitor: { getPlatform: () => 'ios', isPluginAvailable: (n) => n === 'Purchases', Plugins: { Purchases } },
  };
}

async function screen(monthly, yearly) {
  purchases.resetPurchasesForTests();
  storage.setItem('shin.plus', '0');
  const root = stubRoot();
  const stop = paywall.render(root, { params: {}, go() {}, win: phone(monthly, yearly) });
  await settle(); await settle();
  const body = root.body.innerHTML;
  stop();
  return body;
}

test('the percent: yearly against twelve monthly payments, rounded down, from the plans the store gave', () => {
  const plan = (id, priceAmount, currency) => ({ id, priceString: 'x', priceAmount, currency });
  assert.equal(yearlySavingPercent([plan('monthly', 3.99, 'CAD'), plan('yearly', 29.99, 'CAD')]), 37, 'CAD: 47.88 a year monthly against 29.99 is 37.36%, shown 37');
  assert.equal(yearlySavingPercent([plan('monthly', 4.99, 'USD'), plan('yearly', 34.99, 'USD')]), 41, 'USD: 59.88 against 34.99 is 41.57%, rounded down to 41, never up');
  assert.equal(yearlySavingPercent([plan('monthly', 3.99, 'CAD'), plan('yearly', 29.99, 'USD')]), null, 'different currencies say nothing');
  assert.equal(yearlySavingPercent([plan('monthly', undefined, 'CAD'), plan('yearly', 29.99, 'CAD')]), null, 'a missing monthly price says nothing');
  assert.equal(yearlySavingPercent([plan('monthly', 3.99, 'CAD'), plan('yearly', 29.99, undefined)]), null, 'an unnamed currency says nothing');
  assert.equal(yearlySavingPercent([plan('yearly', 29.99, 'CAD')]), null, 'no monthly plan says nothing');
  assert.equal(yearlySavingPercent([plan('monthly', 2, 'CAD'), plan('yearly', 24, 'CAD')]), null, 'no saving says nothing');
  assert.equal(yearlySavingPercent([plan('monthly', 2.5, 'CAD'), plan('yearly', 22.5, 'CAD')]), 25, 'an exact 25 stays 25 (no float slip to 24)');
});

test('on the screen in CAD: the line follows the store figures', async () => {
  const body = await screen({ price: 3.99, currencyCode: 'CAD', priceString: 'CA$3.99' }, { price: 29.99, currencyCode: 'CAD', priceString: 'CA$29.99' });
  assert.match(text(body), /Save 37% with yearly vs\. 12 monthly payments\./);
});

test('on the screen in USD: other store figures give their own percent', async () => {
  const body = await screen({ price: 4.99, currencyCode: 'USD', priceString: '$4.99' }, { price: 34.99, currencyCode: 'USD', priceString: '$34.99' });
  assert.match(text(body), /Save 41% with yearly vs\. 12 monthly payments\./);
});

test('hidden when the store sent no number for one plan, or the two plans are in different currencies', async () => {
  const missing = await screen({ currencyCode: 'CAD', priceString: 'CA$3.99' }, { price: 29.99, currencyCode: 'CAD', priceString: 'CA$29.99' });
  assert.match(text(missing), /CA\$3\.99 a month/, 'the plans still show');
  assert.doesNotMatch(missing, /data-pw-yearsave/, 'a missing price must hide the line');
  const mixed = await screen({ price: 3.99, currencyCode: 'CAD', priceString: 'CA$3.99' }, { price: 29.99, currencyCode: 'USD', priceString: '$29.99' });
  assert.doesNotMatch(mixed, /data-pw-yearsave/, 'different currencies must hide the line');
});

test('no number is typed into the client for this line: it reads the store product only', () => {
  const src = readFileSync(fileURLToPath(new URL('../public/js/screens/paywall.js', import.meta.url)), 'utf8');
  const fn = src.slice(src.indexOf('export function yearlySavingPercent'), src.indexOf('function yearSaveLine'));
  assert.ok(fn.length > 100, 'yearlySavingPercent not found');
  assert.doesNotMatch(fn, /\b(3\.99|29\.99|4\.99|37)\b/, 'a price or the kit percent is typed in');
});
