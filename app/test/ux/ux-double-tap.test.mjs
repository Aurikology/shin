/**
 * A nervous double tap on a switch means "on", not "on and off again" (Aurik, 2026-12-26: "unpredictable things the user does while
 * using pexi"). Two quick taps on Mark as bought or Save left the purchase unrecorded, with nothing said. A later tap still turns it off.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning, reachVerdict } from './ux-b5-harness.test.mjs';

for (const [act, name] of [['dist-bought', 'Mark as bought'], ['dist-save', 'Save']]) {
  test(`${name}: a double tap keeps it on, and a tap after a moment turns it off`, async () => {
    const app = await launchReturning();
    await reachVerdict(app);
    const on = () => app.find(`[data-act="${act}"]`).getAttribute('aria-pressed');
    assert.equal(on(), 'false', 'setup: it is on already');
    await app.tap(`[data-act="${act}"]`);
    await app.tap(`[data-act="${act}"]`);
    assert.equal(on(), 'true', 'the second tap of a double tap undid the first');
    await app.wait(450);
    await app.tap(`[data-act="${act}"]`);
    assert.equal(on(), 'false', 'it can no longer be turned off');
    app.takeErrors();
    app.stop();
  });
}

globalThis.CSS ??= { escape: (v) => String(v).replace(/["\\]/g, '\\$&') }; // every phone has it; the fake browser does not

test('Progress: a double tap on a Bought switch keeps it on', async () => {
  const app = await launchReturning();
  await reachVerdict(app);
  await app.tap('[data-act="cancel-scan"]');
  await app.tap('[data-act="progress"]');
  await app.wait(50);
  const on = () => app.find('[data-bought]').getAttribute('aria-checked');
  assert.equal(on(), 'false');
  await app.tap('[data-bought]');
  await app.tap('[data-bought]');
  assert.equal(on(), 'true', 'the second tap of a double tap undid the first');
  await app.wait(450);
  await app.tap('[data-bought]');
  assert.equal(on(), 'false');
  app.takeErrors();
  app.stop();
});
