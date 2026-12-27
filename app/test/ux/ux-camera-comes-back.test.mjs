/**
 * The camera going away and coming back while the scan screen is open: refused after a call, or switched on in Settings
 * after a "no". The screen says what is true at each step, and the picture returns with no tap.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning } from './ux-b5-harness.test.mjs';

function comeBack() {
  const doc = globalThis.document;
  const ev = new Event('visibilitychange');
  doc.hidden = true; doc.visibilityState = 'hidden'; doc.dispatchEvent(ev);
  doc.hidden = false; doc.visibilityState = 'visible'; doc.dispatchEvent(new Event('visibilitychange'));
}
const OFF = /Turn it on in Settings|Switch it on in Settings/;

test('the phone takes the camera and refuses it: the screen says so, and says how to scan again once it is back', async () => {
  const app = await launchReturning();
  assert.equal(app.cam.dataset.camera, 'live');
  app.hub.handlers.onCameraLost(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
  await app.wait(20);
  assert.equal(app.cam.dataset.camera, 'drawn');
  assert.match(app.text(), OFF);
  app.hub.handlers.onCameraBack();
  await app.wait(20);
  assert.equal(app.cam.dataset.camera, 'live');
  assert.doesNotMatch(app.text(), OFF, 'it still says the camera is off');
  app.stop();
});

test('camera switched on in Settings: coming back opens it with no tap; still off, and nothing moves', async () => {
  const app = await launchReturning();
  let state = 'denied';
  const nav = globalThis.navigator;
  nav.mediaDevices = { getUserMedia: async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); } };
  nav.permissions = { query: async () => ({ state }) };
  const attach = app.hub.attach;
  app.hub.attach = async (...a) => ({ ...(await attach(...a)), live: false });
  await app.tap('[data-act="progress"]');
  const { replace } = await app.mod('router.js');
  replace('camera');
  await app.wait(30);
  assert.equal(app.cam.dataset.camera, 'drawn', 'setup: the camera is not off');
  app.hub.attach = attach;
  const opened = app.hub.attached;

  comeBack();
  await app.wait(30);
  assert.equal(app.hub.attached, opened, 'still switched off, and the screen was drawn again');

  state = 'granted';
  comeBack();
  await app.wait(30);
  assert.equal(app.cam.dataset.camera, 'live');
  assert.equal(app.hub.attached, opened + 1);
  app.stop();
});
