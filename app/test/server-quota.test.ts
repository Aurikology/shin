/**
 * The weekly free-scan limit, Plus and the outcome tap, over a real socket, the way
 * `server-beta-routes.test.ts` does it: the catalogue is faked, everything else is the shipped
 * route. The weeks scans are written to the scan table by the test (see `counted`), because the
 * server counts only a barcode scan that came back named and nothing here has a catalogue.
 */
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { AddressInfo } from 'node:net';

const dir = mkdtempSync(join(tmpdir(), 'shin-quota-'));
process.env.SHIN_SCANS = join(dir, 'scans.db');
process.env.SHIN_REPEAT_CACHE = join(dir, 'repeat-cache.db');
process.env.SHIN_GAPS = join(dir, 'gaps.db');
process.env.SHIN_CORRECTIONS = join(dir, 'corrections.db');
process.env.SHIN_PHOTOS = join(dir, 'photos');
process.env.SHIN_CATALOGUE = join(dir, 'no-catalogue.db');
process.env.PORT = '0';
delete process.env.SHIN_INVITE_CODE;
delete process.env.SHIN_FREE_SCANS_PER_WEEK;
delete process.env.REVENUECAT_SECRET_KEY;
process.env.SHIN_PLUS_TRUST_CLIENT = '1';
process.env.GEMINI_API_KEY = 'test-key-never-sent';

const { server, setCatalogueForTests } = await import('../server.ts');
const { recordScan } = await import('../src/scans.ts');
const { outcomeFor, usageFor, freeScanLimit, setEntitlementFetchForTests, entitlementStartupWarning } = await import(
  '../src/scan-quota.ts'
);

const GTIN = '0068100084245';
let port = 0;

before(async () => {
  if (!server.listening) await new Promise<void>((r) => server.once('listening', () => r()));
  port = (server.address() as AddressInfo).port;
  setCatalogueForTests({ byGtin: () => null });
});

beforeEach(() => {
  delete process.env.SHIN_FREE_SCANS_PER_WEEK;
  delete process.env.REVENUECAT_SECRET_KEY;
  setEntitlementFetchForTests(null);
});

after(async () => {
  setCatalogueForTests(null);
  setEntitlementFetchForTests(null);
  delete process.env.SHIN_FREE_SCANS_PER_WEEK;
  delete process.env.REVENUECAT_SECRET_KEY;
  await new Promise<void>((r) => server.close(() => r()));
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* Windows keeps the sqlite file locked. */
  }
});

const base = () => `http://127.0.0.1:${port}`;

/**
 * What the week counts is a barcode scan that came back named (`usageFor`). Nothing in this file has
 * a catalogue behind it, so the real route answers "type it" and counts nothing; `counted` writes
 * the row a named scan leaves, so the limit has something to count. The route under test is the
 * real one either way: the limit check, the 402 and the quota read are all the shipped code.
 */
function counted(device: string): void {
  recordScan({ deviceId: device, kind: 'barcode', query: GTIN, resolvedCode: GTIN, resolvedLabel: 'Kraft Dinner Original', outcome: 'answered' });
}

async function identify(device: string, headers: Record<string, string> = {}, extra = '') {
  const res = await fetch(`${base()}/api/identify?gtin=${GTIN}&deviceId=${device}${extra}`, { headers });
  if (res.status === 200) counted(device);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

/* ----------------------------------------------------------------- limit */

test('unset, the limit is off: no 402 however many scans', async () => {
  for (let i = 0; i < 4; i++) assert.equal((await identify('q-off')).status, 200);
  assert.equal(freeScanLimit({}), null);
  assert.equal(freeScanLimit({ SHIN_FREE_SCANS_PER_WEEK: '0' }), null);
  assert.equal(freeScanLimit({ SHIN_FREE_SCANS_PER_WEEK: 'ten' }), null);
  assert.equal(freeScanLimit({ SHIN_FREE_SCANS_PER_WEEK: '10' }), 10);
});

test('set to 0, the limit is off too', async () => {
  process.env.SHIN_FREE_SCANS_PER_WEEK = '0';
  for (let i = 0; i < 3; i++) assert.equal((await identify('q-zero')).status, 200);
});

test('over the limit: 402 scan_limit before anything is looked up', async () => {
  process.env.SHIN_FREE_SCANS_PER_WEEK = '2';
  assert.equal((await identify('q-hit')).status, 200);
  assert.equal((await identify('q-hit')).status, 200);
  const third = await identify('q-hit');
  assert.equal(third.status, 402);
  assert.equal(third.body.error, 'scan_limit');
  assert.equal(third.body.limit, 2);
  assert.equal(third.body.used, 2);
  assert.equal(typeof third.body.resetsAt, 'string');
  // Another device is untouched.
  assert.equal((await identify('q-hit-other')).status, 200);
});

test('the x-shin-device header names the device when no deviceId is sent', async () => {
  process.env.SHIN_FREE_SCANS_PER_WEEK = '1';
  const h = { 'x-shin-device': 'q-header' };
  const first = await fetch(`${base()}/api/identify?gtin=${GTIN}`, { headers: h });
  assert.equal(first.status, 200);
  counted('q-header');
  const second = await fetch(`${base()}/api/identify?gtin=${GTIN}`, { headers: h });
  assert.equal(second.status, 402);
});

test('a failed lookup does not use up a scan', async () => {
  process.env.SHIN_FREE_SCANS_PER_WEEK = '1';
  for (let i = 0; i < 2; i++) {
    const res = await fetch(`${base()}/api/identify?gtin=${GTIN}&deviceId=q-fail`);
    assert.equal(res.status, 200, 'a scan that named nothing was counted against the week');
  }
  assert.equal(usageFor('q-fail', 1).used, 0);
});

test('the window rolls: scans older than seven days stop counting', async () => {
  process.env.SHIN_FREE_SCANS_PER_WEEK = '1';
  assert.equal((await identify('q-roll')).status, 200);
  assert.equal(usageFor('q-roll', 1).used, 1);
  const eightDaysOn = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000);
  assert.equal(usageFor('q-roll', 1, eightDaysOn).used, 0);
});

/* ------------------------------------------------------------------ plus */

test('client-trusted Plus (no RevenueCat key) skips the limit', async () => {
  process.env.SHIN_FREE_SCANS_PER_WEEK = '1';
  assert.equal((await identify('q-plus')).status, 200);
  assert.equal((await identify('q-plus')).status, 402);
  assert.equal((await identify('q-plus', { 'x-shin-plus': '1' })).status, 200);
  assert.ok(entitlementStartupWarning({}));
  assert.equal(entitlementStartupWarning({ REVENUECAT_SECRET_KEY: 'sk' }), null);
});

test('with a RevenueCat key the header is ignored and RevenueCat decides, cached', async () => {
  process.env.SHIN_FREE_SCANS_PER_WEEK = '1';
  process.env.REVENUECAT_SECRET_KEY = 'sk_test_never_sent';
  const asked: string[] = [];
  let active = false;
  setEntitlementFetchForTests(async (url) => {
    asked.push(url);
    const expires = active ? new Date(Date.now() + 86400000).toISOString() : new Date(Date.now() - 1000).toISOString();
    return { ok: true, status: 200, json: async () => ({ subscriber: { entitlements: { plus: { expires_date: expires } } } }) };
  });
  // RevenueCat is asked only about a device that proves who it is, and only for an id of a real shape (security check A7).
  const rc = 'q-rc-device-01';
  const keyed = { 'x-shin-device': rc, 'x-shin-device-key': 'rcKey0123456789abcdef' };
  assert.equal((await identify(rc, keyed)).status, 200);
  assert.equal((await identify(rc, { ...keyed, 'x-shin-plus': '1' })).status, 402, 'the client header was trusted over RevenueCat');
  assert.match(asked[0], /\/v1\/subscribers\/q-rc-device-01$/);
  setEntitlementFetchForTests(async (url) => {
    asked.push(url);
    return {
      ok: true,
      status: 200,
      json: async () => ({ subscriber: { entitlements: { plus: { expires_date: new Date(Date.now() + 86400000).toISOString() } } } }),
    };
  });
  active = true;
  const n = asked.length;
  assert.equal((await identify(rc, keyed)).status, 200);
  assert.equal((await identify(rc, keyed)).status, 200);
  assert.equal(asked.length, n + 1, 'RevenueCat was asked again inside the ten-minute cache');
});

/* ----------------------------------------------------------------- quota */

test('GET /api/quota reports limit, used, remaining, resetsAt and plus', async () => {
  process.env.SHIN_FREE_SCANS_PER_WEEK = '3';
  await identify('q-quota');
  // The quota carries the Plus answer, so it takes the device's secret as well as its id (security check A4).
  const keyed = { 'x-shin-device': 'q-quota', 'x-shin-device-key': 'quotaKey0123456789abc' };
  const res = await fetch(`${base()}/api/quota?deviceId=q-quota`, { headers: keyed });
  assert.equal(res.status, 200);
  const q = (await res.json()) as Record<string, unknown>;
  assert.equal(q.limit, 3);
  assert.equal(q.used, 1);
  assert.equal(q.remaining, 2);
  assert.equal(typeof q.resetsAt, 'string');
  assert.equal(q.plus, false);
  const off = (await (await fetch(`${base()}/api/quota`, { headers: { ...keyed, 'x-shin-plus': '1' } })).json()) as Record<string, unknown>;
  assert.equal(off.plus, true);
  assert.equal(off.limit, null);
  assert.equal(off.remaining, null);
  assert.equal((await fetch(`${base()}/api/quota`)).status, 400);
});

/* --------------------------------------------------------------- outcome */

test('POST /api/scan/:id/outcome stores the outcome with the scan', async () => {
  const { body } = await identify('q-outcome');
  const id = body.scanId as number;
  assert.equal(typeof id, 'number');
  const post = (outcome: unknown, scan: number = id) =>
    fetch(`${base()}/api/scan/${scan}/outcome`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ outcome, deviceId: 'q-outcome' }),
    });
  const ok = await post('price_matched');
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { stored: true });
  assert.equal(outcomeFor(id)?.outcome, 'price_matched');
  assert.equal(outcomeFor(id)?.deviceId, 'q-outcome');
  await post('not_bought');
  assert.equal(outcomeFor(id)?.outcome, 'not_bought', 'a second tap did not replace the first');
  assert.equal((await post('stole_it')).status, 400);
  // A scan that does not exist answers like a scan that is somebody else's, so ids cannot be probed (security check A4).
  assert.equal((await post('bought_here', 999999)).status, 403);
});

test('a subscriber in the billing grace period keeps Plus until it ends, as Apple requires once the grace period is on', async () => {
  const { entitlementActive } = await import('../src/scan-quota.ts');
  const now = new Date('2026-12-10T12:00:00Z');
  const body = (ent: object, subs: object = {}) => ({ subscriber: { entitlements: { plus: ent }, subscriptions: subs } });
  const past = '2026-12-09T12:00:00Z';
  const later = '2026-12-20T12:00:00Z';
  assert.equal(entitlementActive(body({ expires_date: past }), now), false, 'control: lapsed, no grace period');
  assert.equal(entitlementActive(body({ expires_date: past, grace_period_expires_date: null }), now), false);
  assert.equal(entitlementActive(body({ expires_date: past, grace_period_expires_date: later }), now), true, 'in the grace period');
  assert.equal(entitlementActive(body({ expires_date: past, grace_period_expires_date: past }), now), false, 'the grace period is over');
  const byProduct = { expires_date: past, product_identifier: 'm' };
  assert.equal(entitlementActive(body(byProduct, { m: { grace_period_expires_date: later } }), now), true, 'named on the subscription only');
  assert.equal(entitlementActive(body(byProduct, { other: { grace_period_expires_date: later } }), now), false, 'another product\'s');
  assert.equal(entitlementActive(body({ expires_date: past, grace_period_expires_date: 'junk' }), now), false);
});
