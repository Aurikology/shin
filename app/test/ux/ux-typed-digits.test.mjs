/**
 * What shoppers do with the name field that is not typing a name (2026-12-26): the digits under a barcode the camera would not
 * read went out as a product name and found nothing, and Search on an empty field did nothing at all.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning, CODE, KD } from './ux-b5-harness.test.mjs';

const FIELD = '[data-textroute-input]';
const SUBMIT = '[data-form="textroute"] button[type="submit"]';
const lookups = (app, key) => app.server.callsTo('/api/identify').filter((c) => c.query[key]);

for (const typed of [CODE, '0 068100 084245', '0068100-084245']) {
  test(`"${typed}" typed as a name is scanned as the barcode it is`, async () => {
    const app = await launchReturning();
    await app.tap('[data-act="manual-search"]');
    await app.type(FIELD, typed);
    await app.tap(SUBMIT);
    await app.wait(60);
    assert.equal(app.state, 'asking', `the price was not asked (state=${app.state})`);
    assert.equal(lookups(app, 'text').length, 0, 'the digits were searched as a name');
    assert.ok(lookups(app, 'gtin').some((c) => c.query.gtin.replace(/^0+/, '') === CODE.replace(/^0+/, '')), 'the barcode was never looked up');
    assert.match(app.text(), new RegExp(KD.name), 'the product is not named');
    app.takeErrors();
    app.stop();
  });
}

test('control: digits that are no barcode stay a name', async () => {
  const app = await launchReturning();
  await app.tap('[data-act="manual-search"]');
  await app.type(FIELD, '0068100084240');
  await app.tap(SUBMIT);
  await app.wait(60);
  assert.equal(lookups(app, 'gtin').length, 0);
  app.takeErrors();
  app.stop();
});

test('Search on an empty field puts the cursor back in it', async () => {
  const app = await launchReturning();
  await app.tap('[data-act="manual-search"]');
  app.find(FIELD).blur?.();
  let focused = 0;
  const field = app.find(FIELD);
  const was = field.focus.bind(field);
  field.focus = (...a) => { focused += 1; return was(...a); };
  await app.tap(SUBMIT);
  assert.equal(app.state, 'texting');
  assert.ok(focused > 0, 'nothing happened');
  app.stop();
});
