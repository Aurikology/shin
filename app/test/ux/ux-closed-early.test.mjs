/**
 * A search the shopper closed is over (Aurik, 2026-12-26: "prioritize taking care of edge cases and unpredictable things
 * the user does while using pexi"). The answer of a closed search used to land anyway: the subscription screen
 * opened over the live camera, the next item's typed price was filed against the old scan, and a name typed off a
 * trouble sheet drew its answer over whatever the shopper had moved on to.
 *
 * REAL: the camera screen and every module under public/js (ux-b5-harness). STUBBED: the reader and the server, whose
 * answer each test holds back until the shopper has gone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning, status, settle, verdictAt, CODE, identifyRoute, pressScan } from './ux-b5-harness.test.mjs';

const FIELD = '[data-textroute-input]';
const SUBMIT = '[data-form="textroute"] button[type="submit"]';
const NO_PRICE = { ownData: true, found: false, catalogueUp: true, product: null, verdict: null, range: null };
const LIMIT = status(402, { error: 'scan_limit', limit: 10, used: 10, resetsAt: '2027-01-01T00:00:00.000Z' });

/** A server whose typed searches wait until `let(answer)` is called. Barcodes answer at once. */
function holding(first = []) {
  const waiting = [];
  const barcode = identifyRoute();
  const route = async (call) => {
    if (call.query.gtin) return barcode(call);
    if (first.length) return first.shift();
    return new Promise((resolve) => { waiting.push(resolve); });
  };
  return { route, waiting, async let(answer) { assert.ok(waiting.length, 'setup: no typed search is out'); waiting.shift()(answer); await settle(10); } };
}

/** Types a name on the camera, skips the price, and leaves the search out. */
async function search(app, text = 'zebra mug') {
  await app.tap('[data-act="manual-search"]');
  await app.type(FIELD, text);
  await app.tap(SUBMIT);
  await app.tap('[data-act="pad-skip"]');
  await app.wait(20);
}

test('a closed search that comes back over the weekly limit does not open the subscription screen', async () => {
  const held = holding();
  const app = await launchReturning({ server: { '/api/identify': held.route } });
  await search(app);
  assert.equal(app.state, 'reading', `setup: the search is not out (state=${app.state})`);
  await app.tap('[data-act="cancel-scan"]');
  assert.equal(app.state, 'idle');
  await held.let(LIMIT);
  await app.wait(50);
  assert.equal(app.screen, 'camera', 'the subscription screen opened on a shopper who had closed the search');
  app.takeErrors();
  app.stop();
});

test('control: the same answer to a search still open does open it', async () => {
  const held = holding();
  const app = await launchReturning({ server: { '/api/identify': held.route } });
  await search(app);
  await held.let(LIMIT);
  await app.wait(50);
  assert.equal(app.screen, 'paywall');
  app.takeErrors();
  app.stop();
});

test('a closed search never takes the price typed for the next item', async () => {
  const held = holding();
  const app = await launchReturning({ server: { '/api/identify': held.route } });
  await search(app);
  await app.tap('[data-act="cancel-scan"]');
  await app.wait(1700); // the scan control's own pause between captures
  await pressScan(app, CODE);
  for (const k of app.has('[data-pad="."]') ? ['4', '.', '9', '9'] : ['4', '9', '9']) await app.key(k);
  await app.tap('[data-act="pad-confirm"]');
  await app.wait(50);
  assert.equal(app.atVerdict(), true, `setup: the second scan has no verdict (state=${app.state})`);
  await held.let({ ...NO_PRICE, scanId: 900 });
  await app.wait(50);
  const filed = app.server.callsTo('/api/scan-price').map((c) => c.body?.scanId);
  assert.ok(!filed.includes(900), `the $4.99 of the scanned item was filed against the closed search: ${filed}`);
  assert.equal(app.atVerdict(), true, 'the closed search replaced the answer on screen');
  app.takeErrors();
  app.stop();
});

test('a name typed off a trouble sheet: the wait is shown, and closing it means the answer stays away', async () => {
  const held = holding([{ failure: 'model_timeout', catalogueUp: true, product: null }]);
  const app = await launchReturning({ server: { '/api/identify': held.route } });
  await search(app, 'zebra mug');
  assert.equal(app.state, 'result', `setup: no trouble sheet (state=${app.state})`);
  await app.tap('[data-act="typeit"]');
  await app.type(FIELD, 'blue mug');
  await app.tap(SUBMIT);
  await app.wait(20);
  assert.equal(app.state, 'reading', `nothing on screen says the second search is under way (state=${app.state})`);
  await app.tap('[data-act="cancel-scan"]');
  assert.equal(app.state, 'idle');
  await held.let({ ownData: true, catalogueUp: true, product: null, identity: null, verdict: await verdictAt(null), scanId: 901 });
  await app.wait(50);
  assert.equal(app.state, 'idle', `the closed search drew its answer over the camera (state=${app.state})`);
  app.takeErrors();
  app.stop();
});

/** An unknown barcode, and typed names that find a price only when they say "rice". */
function unknownBarcode() {
  return async (call) => {
    if (call.query.gtin) return { kind: 'catalogue', outcome: 'not_in_catalogue', offerManualEntry: true, catalogueUp: true, barcode: call.query.gtin, identity: null, range: null, verdict: null, ...(call.query.preview === '1' ? { preview: true } : {}) };
    return /rice/.test(call.query.text ?? '') ? { ownData: true, catalogueUp: true, product: null, verdict: await verdictAt(null), scanId: 7 } : NO_PRICE;
  };
}

for (const [typed, next, why] of [['asdf', 'texting', 'a slip that found no price is asked again'], ['jasmine rice', 'asking', 'a name that found a price still answers for the barcode (N08)']]) {
  test(`an unknown barcode named "${typed}": the next scan of it: ${why}`, async () => {
    const app = await launchReturning({ server: { '/api/identify': unknownBarcode(), '/api/words': { outcome: 'not_asked', reason: 'off' } } });
    await pressScan(app, CODE);
    await app.wait(700);
    assert.equal(app.state, 'texting', `setup: the name was not asked (state=${app.state})`);
    await app.type(FIELD, typed);
    await app.tap(SUBMIT);
    await app.wait(100);
    assert.equal(app.state, 'result', `setup: the name led nowhere (state=${app.state})`);
    await app.tap('[data-act="cancel-scan"]');
    app.hub.lost();
    await app.wait(1700);
    await pressScan(app, CODE);
    await app.wait(900);
    assert.equal(app.state, next, `state=${app.state}: ${app.text().replace(/\s+/g, ' ').slice(0, 200)}`);
    app.takeErrors();
    app.stop();
  });
}
