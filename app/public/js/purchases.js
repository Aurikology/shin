/**
 * Pexi Plus purchases, through RevenueCat's native plugin (2026-09-21,
 * docs/mvp-plan.md "Subscription").
 *
 * HOW THE PLUGIN IS REACHED WITHOUT A BUNDLER. This app is plain ES modules
 * served as they are, so `import { Purchases } from '@revenuecat/purchases-capacitor'`
 * cannot resolve here. Inside the wrapper, native/scripts/sync-web.mjs puts
 * Capacitor's own browser build (`@capacitor/core/dist/capacitor.js`) in front
 * of main.js, which gives `window.Capacitor.registerPlugin`. RevenueCat's JS
 * package is a thin wrapper over `registerPlugin('Purchases')` with the same
 * method names and the same argument objects, so registering it here reaches
 * the same native code.
 *
 * IN A PLAIN BROWSER there is no native plugin and nothing to buy with:
 * `purchasesPlugin()` answers null and the subscription screen says
 * "Subscribe in the app" instead of failing.
 *
 * THE APP USER ID IS THE DEVICE ID (device.js), the same one every API call
 * carries, so the server can look the subscription up for the device that is
 * asking to skip the limit.
 *
 * THE KEYS are RevenueCat's public SDK keys, one per store, set on
 * `window.SHIN_RC_KEYS = { ios, android }` by sync-web.mjs from
 * native/config/revenuecat.config.json (gitignored; the committed file is the
 * .example beside it). Public SDK keys are meant to ship inside an app; they
 * are kept out of git anyway so nobody copies a real one into a test.
 *
 * Every function takes `win` so a test can hand it a fake window.
 */

import { getDeviceId } from './device.js';
import { PLUS } from './plus-config.js';
import { readSetting, writeSetting } from './lib/persistence.js';

const PLUS_KEY = 'shin.plus';

/** 'ios', 'android' or 'web'. Anything Capacitor does not report as a store platform is the web. */
export function platformOf(win = globalThis.window) {
  const cap = win?.Capacitor;
  const p = typeof cap?.getPlatform === 'function' ? cap.getPlatform() : 'web';
  return p === 'ios' || p === 'android' ? p : 'web';
}

/** The native Purchases plugin, or null in a browser or a wrapper built without it. */
export function purchasesPlugin(win = globalThis.window) {
  const cap = win?.Capacitor;
  if (!cap || platformOf(win) === 'web') return null;
  if (typeof cap.isPluginAvailable === 'function' && !cap.isPluginAvailable('Purchases')) return null;
  if (cap.Plugins?.Purchases) return cap.Plugins.Purchases;
  if (typeof cap.registerPlugin === 'function') return cap.registerPlugin('Purchases');
  return null;
}

/** Whether this device's Plus entitlement was last seen active. Read on every API call. */
export function plusActive() {
  return readSetting(PLUS_KEY, '') === '1';
}

function rememberPlus(on) {
  writeSetting(PLUS_KEY, on ? '1' : '0');
  return on;
}

/** Whether a RevenueCat CustomerInfo holds the active `plus` entitlement. */
export function entitlementActive(customerInfo) {
  return Boolean(customerInfo?.entitlements?.active?.[PLUS.entitlement]);
}

let configured = null;

/**
 * Configures RevenueCat once per page, and answers the plugin, or null when
 * there is no store here (a browser) or no key for this platform. A failed
 * configure is not cached, so the next screen open tries again.
 */
export function ensureConfigured(win = globalThis.window) {
  const plugin = purchasesPlugin(win);
  if (!plugin) return Promise.resolve(null);
  const key = win?.SHIN_RC_KEYS?.[platformOf(win)];
  if (typeof key !== 'string' || key.trim() === '') return Promise.resolve(null);
  if (!configured) {
    configured = Promise.resolve(plugin.configure({ apiKey: key.trim(), appUserID: getDeviceId().id }))
      .then(() => plugin)
      .catch((err) => {
        configured = null;
        throw err;
      });
  }
  return configured;
}

/** For tests: forget the configured plugin. */
export function resetPurchasesForTests() {
  configured = null;
}

/** RevenueCat's ISO 8601 `subscriptionPeriod` for the two plans, as the word the screen prints. */
const PERIODS = Object.freeze({ P1M: 'month', P1Y: 'year' });

/**
 * The two plans, with the store's own price strings, or why there are none.
 *
 *   { store: false }                    no store here: say "Subscribe in the app"
 *   { store: true, plans: [] }          the store answered with nothing to sell
 *   { store: true, plans: [{ id, priceString, pkg, title?, period? }, ...] }
 *
 * `title` is the product's own title and `period` its billing period ('month'
 * or 'year', from `subscriptionPeriod`); each is left off when the store sends
 * none, and the screen then falls back to the plan id.
 *
 * Throws when the store could not be reached; the screen offers Try again.
 * The offering is `PLUS.offering` ("default"), falling back to the current
 * one. A package is matched by product id first (Android ids carry a base
 * plan after a colon, `pexi_plus_monthly:monthly`), then by RevenueCat's own
 * monthly/annual slot. A package with no price string is left out rather than
 * drawn with a blank price.
 */
export async function loadPlans(win = globalThis.window) {
  const plugin = await ensureConfigured(win);
  if (!plugin) return { store: false, plans: [] };
  const offerings = await plugin.getOfferings();
  const offering = offerings?.all?.[PLUS.offering] ?? offerings?.current ?? null;
  const pkgs = Array.isArray(offering?.availablePackages) ? offering.availablePackages : [];
  const byProduct = (id) => pkgs.find((p) => {
    const pid = p?.product?.identifier;
    return typeof pid === 'string' && (pid === id || pid.startsWith(`${id}:`));
  });
  const plans = [];
  /*
   * `skipped` names every plan the store could not give a usable price string
   * for (RULINGS.md "Errors never go unnoticed"): the screen still shows what
   * did load, and reports each one, so a plan that vanished is never silent.
   * `perMonthString` is the store's own per-month figure for the yearly plan
   * (RevenueCat `product.pricePerMonthString`), never computed here; a store
   * that sends none gets no equivalent line.
   */
  const skipped = [];
  for (const [id, productId, slot] of [['monthly', PLUS.products.monthly, 'monthly'], ['yearly', PLUS.products.yearly, 'annual']]) {
    const pkg = byProduct(productId) ?? offering?.[slot] ?? null;
    const priceString = pkg?.product?.priceString;
    if (typeof priceString === 'string' && priceString.trim() !== '') {
      const per = pkg.product.pricePerMonthString;
      const plan = { id, priceString: priceString.trim(), pkg };
      const title = pkg.product.title;
      if (typeof title === 'string' && title.trim() !== '') plan.title = title.trim();
      const period = PERIODS[pkg.product.subscriptionPeriod];
      if (period) plan.period = period;
      if (id === 'yearly' && typeof per === 'string' && per.trim() !== '') plan.perMonthString = per.trim();
      // The store's own number and currency, for the yearly-against-monthly line (yearlySavingPercent); never typed here.
      const amount = Number(pkg.product.price);
      if (Number.isFinite(amount) && amount > 0) plan.priceAmount = amount;
      const cur = pkg.product.currencyCode;
      if (typeof cur === 'string' && cur.trim() !== '') plan.currency = cur.trim().toUpperCase();
      plans.push(plan);
    } else {
      skipped.push({ id, reason: pkg ? 'package has no usable priceString' : 'no package for this plan in the offering' });
    }
  }
  await markTrials(plugin, plans);
  return { store: true, plans, skipped };
}

/*
 * The free trial (2026-11-11, the Cal AI-style paywall). A trial is an
 * introductory offer set on the product in App Store Connect / Play Console,
 * never in this app, so the screen only ever shows one the store reports:
 * `product.introPrice` with a price of 0, and this account still eligible for
 * it (RevenueCat `checkTrialOrIntroductoryPriceEligibility`, status 2). Anything
 * else (no offer, a paid intro price, already used, eligibility unknown or the
 * check failing) shows no trial: a paywall that promises a free trial the store
 * then charges for is the one thing review rejects and shoppers remember.
 */
const ELIGIBLE = 2;
const UNIT_DAYS = Object.freeze({ DAY: 1, WEEK: 7 });

/** Days of free trial a RevenueCat product offers, or 0. Only a free intro price in days or weeks counts. */
export function trialDaysOf(product) {
  const intro = product?.introPrice;
  if (!intro || Number(intro.price) !== 0) return 0;
  const per = UNIT_DAYS[String(intro.periodUnit ?? '').toUpperCase()];
  const n = Number(intro.periodNumberOfUnits);
  return per && Number.isInteger(n) && n > 0 ? per * n : 0;
}

async function markTrials(plugin, plans) {
  const offered = plans.filter((p) => trialDaysOf(p.pkg?.product) > 0);
  if (!offered.length) return;
  let status = {};
  try {
    if (typeof plugin.checkTrialOrIntroductoryPriceEligibility !== 'function') return;
    status = (await plugin.checkTrialOrIntroductoryPriceEligibility({
      productIdentifiers: offered.map((p) => p.pkg.product.identifier),
    })) ?? {};
  } catch (err) {
    console.error('paywall: trial eligibility could not be checked, so no trial is shown', err);
    return;
  }
  for (const p of offered) {
    if (status[p.pkg.product.identifier]?.status === ELIGIBLE) p.trialDays = trialDaysOf(p.pkg.product);
  }
}

function cancelled(err) {
  return err?.userCancelled === true || err?.code === '1' || err?.code === 1;
}

/** RevenueCat's own codes (PURCHASES_ERROR_CODE). Neither is a failed purchase, and "it did not go through" had people buy again. */
const ALREADY_BOUGHT = '6';
const WAITING_FOR_APPROVAL = '20'; // Ask to Buy, or a card check the bank still has to pass

/** Buys one plan. `{ plus, cancelled }`, with `pending` when somebody else must approve it first and `paid` when it went through but Plus is not on yet; any other failure throws. */
export async function subscribe(pkg, win = globalThis.window) {
  const plugin = await ensureConfigured(win);
  if (!plugin) return { plus: false, cancelled: false, store: false };
  try {
    const out = await plugin.purchasePackage({ aPackage: pkg });
    if (entitlementActive(out?.customerInfo)) return { plus: rememberPlus(true), cancelled: false, store: true };
    /* The store took the purchase and Plus is not on yet. Ask once more; if it is still behind, say so (`paid`), never "it did not
       go through", which has people pay twice. */
    const again = await Promise.resolve(plugin.restorePurchases()).catch(() => null);
    const plus = rememberPlus(entitlementActive(again?.customerInfo));
    return plus ? { plus, cancelled: false, store: true } : { plus, paid: true, cancelled: false, store: true };
  } catch (err) {
    if (cancelled(err)) return { plus: plusActive(), cancelled: true, store: true };
    const code = String(err?.code ?? '');
    if (code === WAITING_FOR_APPROVAL) return { plus: plusActive(), cancelled: false, pending: true, store: true };
    if (code === ALREADY_BOUGHT) {
      const out = await plugin.restorePurchases();
      const plus = rememberPlus(entitlementActive(out?.customerInfo));
      if (plus) return { plus, cancelled: false, store: true };
    }
    throw err;
  }
}

/** Restore purchases. `{ plus }`: whether the store found an active Plus for this account. */
export async function restore(win = globalThis.window) {
  const plugin = await ensureConfigured(win);
  if (!plugin) return { plus: false, store: false };
  const out = await plugin.restorePurchases();
  return { plus: rememberPlus(entitlementActive(out?.customerInfo)), store: true };
}

/**
 * At launch, inside the wrapper only: asks the store whether Plus is active
 * and remembers the answer, so an expiry or a refund is seen without the
 * person opening anything. Never throws; no store means nothing changes.
 */
export async function refreshPlus(win = globalThis.window) {
  try {
    const plugin = await ensureConfigured(win);
    if (!plugin) return plusActive();
    const out = await plugin.getCustomerInfo();
    return rememberPlus(entitlementActive(out?.customerInfo));
  } catch {
    return plusActive();
  }
}
