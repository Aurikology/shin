import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { badEvidence, cannotReason, gateFault, score } from '../system-test/ledger.mjs';
import { boxes, inventory } from '../system-test/inventory.mjs';

const ROOT = join(import.meta.dirname, '..', '..');
const now = Date.parse('2026-12-03T12:00:00Z');
const good = { how: 'full copy of the server', commit: '9053394', ok: true, saw: 'answered 400 with a plain message', at: '2026-12-03T10:00:00Z' };
const box = { kind: 'route', id: '/api/x', risk: 'crash', condition: 'normal', key: 'route:/api/x:normal' };

test('only a real run counts: reading the code, no commit, no date, nothing seen or an old run does not', () => {
  assert.equal(badEvidence(good, now), null);
  for (const change of [{ how: 'read the code' }, { commit: '' }, { saw: 'ok' }, { ok: 'yes' }, { at: 'today' }, { at: '2026-10-01T00:00:00Z' }, { at: '2027-01-01T00:00:00Z' }]) {
    assert.notEqual(badEvidence({ ...good, ...change }, now), null, JSON.stringify(change));
  }
});

test('every box starts unproven, a failing run is a failure, and the gate needs all three numbers', () => {
  const s0 = score([box], {}, [], now);
  assert.equal(s0.proven, 0);
  assert.match(gateFault(s0), /not proven/);
  assert.equal(score([box], { [box.key]: { ...good, ok: false } }, [], now).failing, 1);
  const s1 = score([box], { [box.key]: good }, [], now);
  assert.match(gateFault(s1), /no planted bug/);
  assert.equal(gateFault(score([box], { [box.key]: good }, [{ caught: true }], now)), null);
});

test('the inventory reads the product: the kinds that bit us are in it, and every key is unique', () => {
  const inv = inventory(ROOT);
  const has = (kind, id) => inv.some((t) => t.kind === kind && t.id === id);
  assert.ok(has('route', '/api/identify') && has('permission', 'NSLocationWhenInUseUsageDescription') && has('service', 'api.anthropic.com') && has('job', 'pexi-kroger') && has('plugin', '@capacitor/geolocation'));
  for (const kind of ['route', 'setting', 'screen', 'button', 'job', 'permission', 'plugin', 'service', 'table']) assert.ok(inv.filter((t) => t.kind === kind).length >= 3, kind);
  const keys = boxes(ROOT).map((b) => b.key);
  assert.equal(new Set(keys).size, keys.length);
});

test('a box listed as impossible is counted apart, needs a real reason, and never hides a failing run', () => {
  const b = { key: 'k', kind: 'job', id: 'x', risk: 'crash', condition: 'runs' };
  const why = { why: 'a second copy of it would take real customers\' requests', on: '2026-12-03' };
  const s = score([b], {}, [{ caught: true }], Date.now(), { k: why });
  assert.deepEqual([s.proven, s.cannot, s.failing], [0, 1, 0]);
  assert.equal(gateFault(s), null);
  for (const bad of [{ why: 'no', on: '2026-12-03' }, { why: why.why }, {}, null]) {
    assert.equal(cannotReason(bad), null);
    assert.match(gateFault(score([b], {}, [{ caught: true }], Date.now(), { k: bad })), /not proven/);
  }
  const failed = { how: 'real phone', commit: 'abcdef1', ok: false, saw: 'it crashed on launch', at: new Date().toISOString() };
  assert.equal(score([b], { k: failed }, [], Date.now(), { k: why }).failing, 1);
});
