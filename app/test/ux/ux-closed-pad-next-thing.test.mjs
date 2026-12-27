/**
 * A pad closed without a price leaves its answer in a pill over the camera (2026-12-20). The next press used to open
 * that same pad again unless another BARCODE had settled, so shoes, fruit or a tag held up next came back as the last
 * product, every time (found by scripts/chaos-walk.mjs --seed 103, 2026-12-27).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning, pressScan, tapOutline, CODE } from './ux-b5-harness.test.mjs';

const padOpen = (app) => app.state === 'asking' && app.has('.padsheet');
const close = (app) => app.tap('[data-act="cancel-scan"]', 'close the pad');

test('after a closed pad, a press at something else looks at it instead of reopening the last product', async () => {
  const app = await launchReturning();
  await pressScan(app, CODE);
  assert.ok(padOpen(app), `the scan opened no pad (state=${app.state}), so this proves nothing`);
  await close(app);
  assert.equal(app.state, 'idle');
  app.hub.ready(null); // the first package has left the frame
  await app.wait(1600); // nobody turns to the next shelf inside the capture lockout
  await app.tap('[data-act="scan-barcode"]', 'scan the next thing');
  await app.wait(300);
  assert.equal(padOpen(app), false, 'the press opened the pad of the product just closed');
  assert.ok(app.find('.scan-code-btn').classList.contains('is-looking'), 'the press is not looking at anything');
  assert.ok(app.has('.held-pill'), 'the last answer went away before anything replaced it');
  app.stop();
});

test('the pill still opens its pad, and so does the same package held up again', async () => {
  const app = await launchReturning();
  await pressScan(app, CODE);
  await close(app);
  app.hub.ready(null);
  await app.tap('[data-act="held-price"]', 'the pill');
  assert.ok(padOpen(app), 'the pill does not open its pad');
  await close(app);
  await pressScan(app, CODE);
  assert.ok(padOpen(app), 'the same package again does not open its pad');
  app.stop();
});

test('an answer nobody has opened yet still opens on the first press', async () => {
  const app = await launchReturning();
  await tapOutline(app, CODE);
  assert.ok(app.has('.held-pill'));
  app.hub.ready(null);
  await app.tap('[data-act="scan-barcode"]', 'Check price');
  assert.ok(padOpen(app), 'Check price after a tapped outline no longer asks its price');
  app.stop();
});
