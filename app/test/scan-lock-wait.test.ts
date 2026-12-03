/**
 * While another process holds the scan file's write lock (a backup, a deletion job, a stuck script), a request must not
 * hold the server's only thread for seconds (D-303: 5 to 15 s a request, so the server looked dead).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { LOCK_WAIT_MS, openScanStore } from '../src/scans.ts';
import { inEventTransaction, recordEvent } from '../src/events.ts';
import { bindDevice, provesDevice } from '../src/device-key.ts';

const headers = { 'x-shin-device': 'lock-test-phone', 'x-shin-device-key': 'a-key-long-enough-for-the-check-0123456789abcdef' };

test('a locked scan file costs one short wait, a known phone costs none, and the next write after the lock lands', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lock-'));
  const file = join(dir, 'scans.db');
  const store = openScanStore(file);
  const other = new DatabaseSync(file);
  try {
    assert.ok(store.db);
    bindDevice(headers);
    assert.equal(provesDevice('lock-test-phone', headers), true, 'the phone is known before the lock');
    const write = () => recordEvent({ deviceId: 'lock-test-phone', type: 'tap', payload: {} });
    assert.ok(write());

    other.exec('BEGIN IMMEDIATE');
    const timed = (f: () => unknown): { ms: number; out: unknown } => {
      const t = performance.now();
      const out = f();
      return { ms: performance.now() - t, out };
    };
    const bind = timed(() => bindDevice(headers));
    assert.ok(bind.ms < 100, `a known phone asks for no write: ${Math.round(bind.ms)} ms`);
    const one = timed(write);
    assert.equal(one.out, null, 'a write that could not land says so');
    assert.ok(one.ms < LOCK_WAIT_MS + 1_000, `one short wait: ${Math.round(one.ms)} ms`);
    const batch = timed(() => assert.throws(() => inEventTransaction(write), /database is locked/));
    assert.ok(batch.ms < LOCK_WAIT_MS + 1_000, `one wait for a whole batch: ${Math.round(batch.ms)} ms`);

    other.exec('ROLLBACK');
    assert.ok(write(), 'the store is still usable');
  } finally {
    other.close();
    store.db?.close();
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows keeps the file */ }
  }
});
