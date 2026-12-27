/**
 * D-354: before anyone accepts the terms, the app already sent its usage events from the terms screen. The server kept
 * none of them, but they left the phone. Nothing of the kind is sent without the shopper's yes, and nothing written down
 * before the yes is sent after it. The record of the choice itself always goes: a withdrawal must be provable.
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { makeStorage } from './mini-dom.mjs';

globalThis.localStorage = makeStorage();
const sent = [];
globalThis.fetch = async (url, init = {}) => {
  if (String(url).includes('/api/event')) {
    const body = JSON.parse(init.body);
    sent.push(...(body.events ?? [body]).map((e) => e.type));
  }
  return new Response('{"stored":true}', { status: 200, headers: { 'content-type': 'application/json' } });
};
const { track, flush } = await import('../public/js/track.js');
const { postEvent } = await import('../public/js/api.js');
const store = await import('../public/js/store.js');
const queued = () => JSON.parse(localStorage.getItem('shin.track.queue') ?? '[]').map((e) => e.type);
const say = (improve, at = new Date()) => store.update({ agreement: improve === null ? null : { improve, improveAt: at.toISOString() } });
beforeEach(async () => { say(null); await flush(); sent.length = 0; });

test('before the terms are accepted, nothing leaves the phone and nothing is kept for later', async () => {
  track('app_open', {});
  await flush();
  void postEvent({ deviceId: 'd', type: 'eye_live' });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(sent, []);
  assert.deepEqual(queued(), []);
});

test('what was written down before the yes is not sent after it; what comes after is', async () => {
  track('tap', {});
  await new Promise((r) => setTimeout(r, 5));
  say(true);
  track('screen_view', {});
  await flush();
  assert.deepEqual(sent, ['screen_view']);
});

test('switched off: only the record of the choice goes', async () => {
  say(true, new Date(Date.now() - 1000));
  track('tap', {});
  say(false);
  track('choice_change', {}); track('tap', {});
  await flush();
  assert.deepEqual(sent, ['choice_change']);
});

test('the phone and the server name the same events as the record of a choice', async () => {
  const { CHOICE_EVENTS } = await import('../public/js/api.js');
  const { CHOICE_EVENT_TYPES } = await import('../src/consent.ts');
  assert.deepEqual([...CHOICE_EVENTS], [...CHOICE_EVENT_TYPES]);
});
