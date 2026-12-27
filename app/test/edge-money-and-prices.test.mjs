/**
 * Prices and purchases that arrive late (2026-12-27).
 *  - "Too many right now" (429) threw a typed price away for good, as if the server had read it and said no.
 *  - A price typed with no signal carried the phone's place at the time it was SENT, so a shop's price could be filed at a home.
 *  - Money taken, and Plus a moment behind it, read as "The purchase did not go through".
 *  - A purchase a parent approved while Pexi sat in the background turned nothing on until the app was closed and opened.
 *  - The invite box cut a pasted message to its first eight letters.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });
const store = await import('../public/js/store.js');
const reports = await import('../public/js/price-report.js');
const corrections = await import('../public/js/corrections.js');
const purchases = await import('../public/js/purchases.js');
const { whenBack } = await import('../public/js/lib/when-back.js');
const { inviteCodeIn } = await import('../public/js/lib/invite-code.js');
const { paywallBody } = await import('../public/js/screens/paywall.js');
const { TABLES } = await import('../public/js/ui-strings.js');

const PRICE = { code: '0068100084245', label: 'Peanut butter', amountCents: 499, seller: 'Metro' };
const answer = (status, body) => { globalThis.fetch = async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }); };

test('a price refused with 429 is kept and goes out later; a price the server read and declined is not', async () => {
  store.update({ corrections: [] });
  answer(429, { error: 'That is a lot of prices for one day.' });
  const out = await reports.fileReport(PRICE);
  assert.deepEqual([out.stored, out.network, out.why], [false, false, 'That is a lot of prices for one day.'], 'the screen still says why');
  assert.equal(store.pendingCorrections().length, 1, 'the price was thrown away');
  assert.equal((await corrections.flushCorrections()).pending, 1, 'the queue threw it away');
  answer(200, { stored: true, id: 1 });
  assert.equal((await corrections.flushCorrections()).sent, 1);
  answer(413, { error: 'too large' });
  await reports.fileReport(PRICE);
  assert.equal(store.pendingCorrections().length, 0, 'a real no must leave the queue');
});

test('a price keeps the place it was typed in, and none once location is off', async () => {
  const geo = await import('../public/js/geocell.js');
  store.update({ corrections: [] });
  store.setConsent({ location: true });
  const sent = [];
  globalThis.fetch = async (_u, init) => { sent.push(JSON.parse(init.body)); throw new TypeError('no signal'); };
  await reports.fileReport(PRICE);
  const typedAt = geo.currentCell() ?? null;
  store.update((s) => ({ ...s, corrections: s.corrections.map((c) => { assert.ok('cell' in c, 'the place was not kept with the price'); assert.equal(c.cell, typedAt); return { ...c, cell: '43.65,-79.38' }; }) }));
  await corrections.flushCorrections();
  assert.equal(sent.at(-1).cell, '43.65,-79.38', 'it was sent with where the phone is now');
  store.setConsent({ location: false });
  await corrections.flushCorrections();
  assert.equal(sent.at(-1).cell, null);
  // A price kept by an older version does not know its place, so it says none.
  store.setConsent({ location: true });
  store.update((s) => ({ ...s, corrections: s.corrections.map(({ cell, ...c }) => c) }));
  await corrections.flushCorrections();
  assert.equal(sent.at(-1).cell, null);
});

const shop = ({ bought = {}, restored = {} }) => {
  purchases.resetPurchasesForTests();
  const info = (active) => ({ customerInfo: { entitlements: { active } } });
  const plugin = { configure: async () => {}, purchasePackage: async () => info(bought), restorePurchases: async () => info(restored), getCustomerInfo: async () => info(restored) };
  return { SHIN_RC_KEYS: { ios: 'appl_test' }, Capacitor: { getPlatform: () => 'ios', isPluginAvailable: () => true, Plugins: { Purchases: plugin } } };
};
const PLUS_ON = { plus: { isActive: true } };

test('a purchase the store took is looked up once more, and is never called a failure', async () => {
  assert.equal((await purchases.subscribe({}, shop({ restored: PLUS_ON }))).plus, true);
  const late = await purchases.subscribe({}, shop({}));
  assert.deepEqual([late.plus, late.paid, late.cancelled], [false, true, false]);
  for (const lang of Object.keys(TABLES)) assert.ok(TABLES[lang].paywall_paid_waiting, `${lang} has no words for it`);
  const html = paywallBody('paid', { message: TABLES.en.paywall_paid_waiting });
  assert.match(html, /data-act="restore"/);
  assert.doesNotMatch(html, /data-act="subscribe"/, 'it must not offer to charge again');
});

test('coming back to Pexi runs the late jobs, but not on every glance', () => {
  const doc = new EventTarget(); doc.visibilityState = 'visible';
  const win = new EventTarget();
  let now = 1_000_000;
  let runs = 0;
  whenBack(() => { runs += 1; }, { doc, win, now: () => now, everyMs: 60_000 });
  const show = (v) => { doc.visibilityState = v; doc.dispatchEvent(new Event('visibilitychange')); };
  show('hidden'); assert.equal(runs, 0);
  now += 61_000; show('visible'); assert.equal(runs, 1);
  now += 5_000; show('hidden'); show('visible'); assert.equal(runs, 1, 'a quick glance away');
  now += 61_000; win.dispatchEvent(new Event('online')); assert.equal(runs, 2);
});

test('an invite code is found in the whole message, in both languages, and a code typed any way is left alone', () => {
  for (const lang of Object.keys(TABLES)) assert.equal(inviteCodeIn(TABLES[lang].ref_share_text({ code: 'ABC234', n: 5 })), 'ABC234', lang);
  assert.equal(inviteCodeIn('KMNPQR'), 'KMNPQR');
  assert.equal(inviteCodeIn('abc 234'), 'ABC234');
  assert.equal(inviteCodeIn('ABC-234'), 'ABC234');
  assert.equal(inviteCodeIn('I check prices with Pexi'), null);
});

test('French says "tu" everywhere on the price screens, as the rest of Pexi does', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['price-strings.js', 'paywall-strings.js', 'onboarding-strings.js']) {
    const src = readFileSync(new URL(`../public/js/${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /(^|[\s'"`(])([Vv]otre|[Vv]ous|[Vv]os)\s/m, f);
  }
});
