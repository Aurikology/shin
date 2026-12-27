/** One damaged saved entry must not take the good ones with it (2026-12-27, D-407 and D-408). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning } from './ux/ux-b5-harness.test.mjs';

const at = '2026-12-20T12:00:00Z';
const result = { kind: 'distribution', id: 'g', label: 'Good milk', zone: 'good', confidence: 'medium', centreCents: 599, p10Cents: 499, p90Cents: 699, currency: 'CAD', askingCents: 499, offByPct: -16.7, basis: 'this_product' };
const scan = { id: 'g', at, query: { text: 'Good milk' }, result };
const saved = { id: 'g', label: 'Good milk', askingCents: 499, savedAt: at };
const { drawable } = await import('../public/js/lib/listscreen.js');

test('a row that cannot be drawn is left out and logged; when none can, the screen still says so', () => {
  const said = [];
  const real = console.error;
  console.error = (...a) => said.push(a);
  try {
    const draw = (n) => { if (n < 0) throw new Error('bad row'); return `<${n}>`; };
    assert.deepEqual(drawable([1, -1, 2], draw, 'Test'), [1, 2]);
    assert.equal(said.length, 1);
    assert.deepEqual(drawable([], draw, 'Test'), []);
    assert.throws(() => drawable([-1, -2], draw, 'Test'), /bad row/);
  } finally { console.error = real; }
});

for (const [screen, patch] of [
  ['pastscans', { history: [{ ...scan, id: 'a', at: 'nope' }, {}, { id: 'v', at, query: {}, result: { kind: 'verdict', tier: 'gone' } }, scan] }],
  ['watchlist', { watchlist: [{ ...saved, id: 'a', savedAt: 'nope' }, saved] }],
]) {
  test(`${screen}: the good row is still there beside a damaged one`, async () => {
    const app = await launchReturning();
    const store = await app.mod('store.js');
    store.update(patch);
    const router = await app.mod('router.js');
    router.go(screen);
    await app.wait(50);
    assert.match(app.text(), /Good milk/);
    app.takeErrors();
    app.stop();
  });
}

test('a damaged price report waiting to be sent is dropped when the phone\'s data is read', async () => {
  const app = await launchReturning();
  const store = await app.mod('store.js');
  const key = Object.keys(globalThis.localStorage ?? {}).find((k) => k === 'shin.v1') ?? 'shin.v1';
  for (const corrections of [[null, 7], {}, null]) {
    globalThis.localStorage.setItem(key, JSON.stringify({ ...store.get(), corrections }));
    store.reload();
    assert.equal(store.loadFault(), null);
    assert.deepEqual(store.get().corrections, []);
  }
  app.stop();
});
