/** How long the phone waits for an answer: a picture on a slow signal gets 75 s, small background calls and the search 15 s, the rest 45 s. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser, makeDocument, makeStorage } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });
let path = '';
let deadline = null;
const realTimeout = globalThis.setTimeout;
const seen = new Map();
globalThis.fetch = async (url) => {
  path = new URL(String(url), 'http://x').pathname;
  seen.set(path, deadline);
  return { ok: true, status: 200, headers: new Headers(), json: async () => ({ product: null, categories: [] }) };
};

const api = await import('../public/js/api.js');
/** The wait set last before the request went out is that request's own. */
globalThis.setTimeout = (f, ms, ...rest) => { if (ms >= 10_000) deadline = ms; return realTimeout(f, ms, ...rest); };

test('a picture being sent waits 75 s, a small background call 15 s, anything else 45 s', async () => {
  await api.identifyPack({ gtin: '0064100238022', frame: 'AAAA' }).catch(() => {});
  await api.uploadShelfFrame({ frame: 'AAAA', width: 1, height: 1, takenAt: 1 });
  await api.attribution().catch(() => {});
  await api.search({ text: 'oats' }).catch(() => {});
  await api.sendCorrection({ clientId: 'c', priceCents: 1 }).catch(() => {});
  assert.deepEqual(Object.fromEntries(seen), {
    '/api/identify/pack': 75_000, '/api/shelf/frame': 75_000, '/api/attribution': 15_000, '/api/search': 15_000, '/api/correction': 45_000,
  });
});
