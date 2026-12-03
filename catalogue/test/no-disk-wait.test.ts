/** The WAL of a store is folded in off the server's thread, at a quiet moment, and without one when it is too big (D-320). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CHECKPOINT_BYTES, FORCE_BYTES, foldIfDue, noDiskWait, probeDisk, storesToFold } from '../src/no-disk-wait.ts';

const MB = 1024 * 1024;
const size = (f: string) => { try { return statSync(f).size; } catch { return 0; } };

test('a store is not folded while small or the disk is busy, is when due, and a big one whatever the disk', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fold-'));
  const file = join(dir, 's.db');
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA journal_mode = WAL');
    noDiskWait(db, file);
    assert.ok(storesToFold().includes(file));
    db.exec('CREATE TABLE t (b BLOB)');
    const put = db.prepare('INSERT INTO t VALUES (zeroblob(1000000))');
    const quiet = () => 1;
    const busy = () => 5_000;
    assert.equal(foldIfDue(file, quiet), 'small');
    for (let i = 0; i < 30 && size(`${file}-wal`) < CHECKPOINT_BYTES; i++) put.run();
    assert.ok(size(file) < MB, 'a save folded the store itself, on its own thread');
    assert.equal(foldIfDue(file, busy), 'busy');
    assert.ok(size(file) < MB, 'folded on a busy disk');
    assert.equal(foldIfDue(file, quiet), 'folded');
    assert.ok(size(file) > CHECKPOINT_BYTES - MB, 'folded, but the rows are not in the file');
    put.run();
    assert.ok(size(`${file}-wal`) < 2 * MB + MB, `the WAL was not cut back: ${size(`${file}-wal`)}`);
    assert.equal(foldIfDue(file, quiet), 'small');
    for (let i = 0; i < 90 && size(`${file}-wal`) < FORCE_BYTES; i++) put.run();
    assert.equal(foldIfDue(file, busy), 'folded', 'a WAL past the limit waits for a quiet disk for ever');
    const n = (db.prepare('SELECT count(*) n FROM t').get() as { n: number }).n;
    assert.ok(n > 40);
    assert.equal((db.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check, 'ok');
    assert.ok(probeDisk(file) >= 0);
    assert.equal(size(`${file}.probe`), 0, 'the probe file stayed behind');
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
