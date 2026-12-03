/**
 * No store a request writes to waits for the disk on the server's only thread (D-320: 6.0 s a save while one other process
 * wrote hard; 1 ms with synchronous = NORMAL). Each store's own connection is asked what it runs with.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openScanStore } from '../src/scans.ts';
import { notePerson } from '../src/admin.ts';
import { openCorrectionStore } from '../../price/src/corrections.ts';
import { openGapLog } from '../../catalogue/src/gaps.ts';
import { createUserCatalogue } from '../../catalogue/src/user-catalogue.ts';

test('every store a request writes to is in WAL mode and does not wait for the disk at a save', () => {
  const dir = mkdtempSync(join(tmpdir(), 'no-wait-'));
  const opened = new Set<DatabaseSync>();
  const real = DatabaseSync.prototype.exec;
  DatabaseSync.prototype.exec = function (this: DatabaseSync, sql: string) {
    opened.add(this);
    return real.call(this, sql);
  };
  const closers: { close(): void }[] = [];
  try {
    const stores: Record<string, () => unknown> = {
      scans: () => openScanStore(join(dir, 'scans.db')),
      corrections: () => openCorrectionStore(join(dir, 'corrections.db')),
      gaps: () => openGapLog(join(dir, 'gaps.db')),
      'user catalogue': () => createUserCatalogue(join(dir, 'user.db')),
      people: () => notePerson('no-wait-phone', 'someone', { SHIN_PEOPLE_DB: join(dir, 'people.db') }),
    };
    for (const [name, open] of Object.entries(stores)) {
      opened.clear();
      open();
      assert.ok(opened.size > 0, `${name}: no connection was seen, so nothing was checked`);
      for (const db of opened) {
        closers.push(db);
        const mode = (db.prepare('PRAGMA journal_mode').get() as { journal_mode: string }).journal_mode;
        const sync = (db.prepare('PRAGMA synchronous').get() as { synchronous: number }).synchronous;
        assert.equal(mode, 'wal', name);
        assert.equal(sync, 1, `${name} waits for the disk at every save (synchronous ${sync})`);
      }
    }
  } finally {
    DatabaseSync.prototype.exec = real;
    for (const db of closers) try { db.close(); } catch { /* already closed */ }
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
