/**
 * D-313: who builds caches before opening the port (src/handoff.ts). The cost of each wrong answer: a live server
 * that waits with no bridge answering is 90 s of refused connections after a crash; a test server that shares the
 * live port takes half the shoppers; a bridge that opens cold is the slow first scan again.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bridgeServing, isBridge, reusePortHere, warmBeforeListening } from '../src/handoff.ts';

const yes = async () => true;
const no = async () => false;

test('the port is shared only on Linux and only when the unit file asks', () => {
  assert.equal(reusePortHere({ SHIN_REUSE_PORT: '1' }, 'linux'), true);
  assert.equal(reusePortHere({}, 'linux'), false, 'a test server on the box must still fail to bind the live port');
  assert.equal(reusePortHere({ SHIN_REUSE_PORT: '1' }, 'win32'), false);
  assert.equal(reusePortHere({ SHIN_REUSE_PORT: '1' }, 'darwin'), false);
});

test('the bridge always warms first; the live server only when a bridge is answering', async () => {
  assert.equal(isBridge({ SHIN_BRIDGE: '1' }), true);
  assert.equal(isBridge({}), false);
  assert.equal(await warmBeforeListening(4173, { SHIN_BRIDGE: '1', SHIN_REUSE_PORT: '1' }, 'linux', no), true);
  assert.equal(await warmBeforeListening(4173, { SHIN_REUSE_PORT: '1' }, 'linux', yes), true);
  assert.equal(await warmBeforeListening(4173, { SHIN_REUSE_PORT: '1' }, 'linux', no), false, 'a crash restart opens at once');
  let asked = false;
  const spy = async () => ((asked = true), true);
  assert.equal(await warmBeforeListening(4173, {}, 'linux', spy), false, 'no port sharing, no waiting');
  assert.equal(asked, false);
});

test('a bridge is recognised only by its own health answer', async () => {
  const answer = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
  assert.equal(await bridgeServing(4173, answer(200, { ok: true, bridge: true })), true);
  assert.equal(await bridgeServing(4173, answer(200, { ok: true, bridge: false })), false, 'the old live server is not a bridge');
  assert.equal(await bridgeServing(4173, answer(200, { ok: true })), false);
  assert.equal(await bridgeServing(4173, answer(503, { bridge: true })), false);
  assert.equal(await bridgeServing(4173, (async () => { throw new Error('ECONNREFUSED'); }) as typeof fetch), false);
  assert.equal(await bridgeServing(4173, (async () => new Response('not json')) as typeof fetch), false);
});
