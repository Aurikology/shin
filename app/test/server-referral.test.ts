/**
 * Gap 104, referrals (Aurik 2026-12-04, "referrals get free scan"), over a real socket like
 * server-quota.test.ts: each phone has an invite code; a new phone that enters one gets REWARD free
 * scans and so does the code's owner; a free scan is spent only past the week's free limit.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { AddressInfo } from 'node:net';

const dir = mkdtempSync(join(tmpdir(), 'shin-referral-'));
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
const { scanLimitRefusal } = await import('../src/scan-quota.ts');
const { REWARD, MAX_REWARDED, creditsFor, SETTLE_MS } = await import('../src/referral.ts');

const GTIN = '0068100084245';
let port = 0;
before(async () => {
  if (!server.listening) await new Promise<void>((r) => server.once('listening', () => r()));
  port = (server.address() as AddressInfo).port;
  setCatalogueForTests({ byGtin: () => null });
});
after(async () => {
  setCatalogueForTests(null);
  delete process.env.SHIN_FREE_SCANS_PER_WEEK;
  await new Promise<void>((r) => server.close(() => r()));
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows keeps the sqlite file locked. */ }
});

const base = () => `http://127.0.0.1:${port}`;
const keyed = (d: string) => ({ 'x-shin-device': d, 'x-shin-device-key': `${d}-key-0123456789abcdef` });
async function state(d: string) {
  const res = await fetch(`${base()}/api/referral?deviceId=${d}`, { headers: keyed(d) });
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}
async function use(d: string, code: unknown) {
  const res = await fetch(`${base()}/api/referral/redeem`, {
    method: 'POST',
    headers: { ...keyed(d), 'content-type': 'application/json' },
    body: JSON.stringify({ deviceId: d, code }),
  });
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}
const counted = (d: string) => recordScan({ deviceId: d, kind: 'barcode', query: GTIN, resolvedCode: GTIN, resolvedLabel: 'Kraft Dinner Original', outcome: 'answered' });

test('a phone gets one six-letter code, the same every time, and needs its secret to see it', async () => {
  const a = await state('ref-owner-a');
  assert.equal(a.status, 200);
  assert.match(a.body.code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal((await state('ref-owner-a')).body.code, a.body.code);
  assert.equal(a.body.credits, 0);
  assert.equal(a.body.reward, REWARD);
  const stranger = await fetch(`${base()}/api/referral?deviceId=ref-owner-a`, { headers: keyed('ref-someone-else') });
  assert.equal(stranger.status, 403);
});

test('a new phone using a code: both get the free scans, once', async () => {
  const { code } = (await state('ref-owner-b')).body;
  const ok = await use('ref-new-b', code.toLowerCase().replace(/(...)/, '$1-'));
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.credits, REWARD);
  assert.equal((await state('ref-owner-b')).body.credits, REWARD);
  assert.equal((await state('ref-owner-b')).body.invited, 1);
  const again = await use('ref-new-b', code);
  assert.equal(again.status, 409);
  assert.equal(again.body.reason, 'already_used');
  assert.equal((await state('ref-owner-b')).body.credits, REWARD, 'no second reward');
});

test('refused: own code, unknown, malformed, and two phones trading codes', async () => {
  const own = (await state('ref-self')).body.code;
  assert.equal((await use('ref-self', own)).body.reason, 'own_code');
  assert.equal((await use('ref-x', 'ZZZZZZ')).body.reason, 'unknown_code');
  assert.equal((await use('ref-x', '12')).body.reason, 'bad_code');
  const c1 = (await state('ref-trade-1')).body.code;
  const c2 = (await state('ref-trade-2')).body.code;
  assert.equal((await use('ref-trade-2', c1)).status, 200);
  assert.equal((await use('ref-trade-1', c2)).body.reason, 'mutual');
});

test(`the owner earns for ${MAX_REWARDED} new phones; the ones after still get theirs`, async () => {
  const { code } = (await state('ref-popular')).body;
  for (let i = 0; i < MAX_REWARDED + 2; i += 1) assert.equal((await use(`ref-fan-${i}`, code)).status, 200);
  const s = (await state('ref-popular')).body;
  assert.equal(s.credits, REWARD * MAX_REWARDED);
  assert.equal(s.invited, MAX_REWARDED + 2);
  assert.equal((await state(`ref-fan-${MAX_REWARDED + 1}`)).body.credits, REWARD);
});

test('free scans are spent only past the week, one per scan, and the quota counts them', async () => {
  process.env.SHIN_FREE_SCANS_PER_WEEK = '2';
  const d = 'ref-spender';
  const { code } = (await state('ref-giver')).body;
  await use(d, code);
  counted(d);
  assert.equal(await scanLimitRefusal(d, {}), null, 'inside the week');
  assert.equal((await state(d)).body.credits, REWARD, 'nothing spent inside the week');
  counted(d);
  const q = (await (await fetch(`${base()}/api/quota?deviceId=${d}`, { headers: keyed(d) })).json()) as Record<string, any>;
  assert.equal(q.remaining, REWARD);
  assert.equal(q.bonus, REWARD);
  for (let i = 0; i < REWARD; i += 1) {
    assert.equal(await scanLimitRefusal(d, {}), null, `free scan ${i + 1}`);
    counted(d);
  }
  assert.equal((await state(d)).body.credits, 0);
  const refused = await scanLimitRefusal(d, {});
  assert.equal(refused?.error, 'scan_limit');
  delete process.env.SHIN_FREE_SCANS_PER_WEEK;
});

const tick = () => new Promise((r) => setTimeout(r, 5));

test('a free scan spent on a lookup that never answered comes back; one that answered stays spent', async () => {
  process.env.SHIN_FREE_SCANS_PER_WEEK = '1';
  const { code } = (await state('ref-giver')).body;
  const unlucky = 'ref-unlucky';
  await use(unlucky, code);
  counted(unlucky);
  await tick(); // the gate comes after the scan before it, never in the same millisecond
  const t = new Date();
  assert.equal(await scanLimitRefusal(unlucky, {}, process.env, t), null, 'let through on a free scan');
  assert.equal(creditsFor(unlucky, t), REWARD - 1, 'spent at the gate');
  // The lookup failed: no counted scan follows. Once the spend is old enough to settle, it is refunded.
  const later = new Date(t.getTime() + SETTLE_MS + 1000);
  assert.equal(creditsFor(unlucky, later), REWARD, 'refunded');
  assert.equal(creditsFor(unlucky, later), REWARD, 'refunded once, not twice');

  const lucky = 'ref-lucky';
  await use(lucky, code);
  counted(lucky);
  await tick();
  const t2 = new Date();
  assert.equal(await scanLimitRefusal(lucky, {}, process.env, t2), null);
  await tick();
  counted(lucky);
  assert.equal(creditsFor(lucky, new Date(t2.getTime() + SETTLE_MS + 1000)), REWARD - 1, 'answered, so spent');
  delete process.env.SHIN_FREE_SCANS_PER_WEEK;
});
