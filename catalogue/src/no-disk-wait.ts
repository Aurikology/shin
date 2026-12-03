/**
 * A store a request writes to never makes the server's only thread wait for the disk (D-320). With one other process writing
 * hard (a backup, the price load, a deploy's tests; measured on the server 2026-12-03) a save waited 6.0 s, and with that
 * gone the tidy-up after every 1,000 saved pages still waited 5.6 s, while everybody waited with it.
 *
 * So: synchronous = NORMAL, whose saves do not wait (in WAL mode it cannot damage the file, and a crash of the server loses
 * nothing; only the machine losing power can lose the last seconds of rows), and the tidy-up (the checkpoint, which copies
 * the WAL into the file and waits for the disk) runs on a thread of its own (checkpoints.ts), at a moment the disk answers
 * quickly. The connection's own checkpoint stays as the backstop, at 64 MB in place of 4.
 */
import { closeSync, fsyncSync, openSync, rmSync, statSync, writeSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** The connection's own checkpoint, in pages of 4 KB. */
export const BACKSTOP_PAGES = 16_000;
/** The WAL is folded in past this size, when the disk is quiet. */
export const CHECKPOINT_BYTES = 8 * 1024 * 1024;
/** Past this size it is folded in even when the disk is not. */
export const FORCE_BYTES = 40 * 1024 * 1024;
/** A quiet disk takes a small write in less than this. */
export const QUIET_MS = 60;

const files = new Set<string>();

/** Call straight after `PRAGMA journal_mode = WAL`. */
export function noDiskWait(db: DatabaseSync, path: string): void {
  // The size limit cuts the WAL back when it starts again, so its size says how much is waiting to be folded in.
  db.exec(`PRAGMA synchronous = NORMAL; PRAGMA wal_autocheckpoint = ${BACKSTOP_PAGES}; PRAGMA journal_size_limit = 1048576`);
  if (path !== ':memory:') files.add(resolve(path));
}

export function storesToFold(): string[] {
  return [...files];
}

/** How long the disk under `file` takes to keep one small write now. */
export function probeDisk(file: string): number {
  const probe = `${file}.probe`;
  const fd = openSync(probe, 'w');
  try {
    const t = performance.now();
    writeSync(fd, 'x');
    fsyncSync(fd);
    return performance.now() - t;
  } finally {
    closeSync(fd);
    rmSync(probe, { force: true });
  }
}

/** Folds one store's WAL into its file if it is due. Blocks on the disk: only ever off the server's thread. */
export function foldIfDue(file: string, probe: (f: string) => number = probeDisk): 'small' | 'busy' | 'folded' {
  let bytes = 0;
  try {
    bytes = statSync(`${file}-wal`).size;
  } catch {
    return 'small';
  }
  if (bytes < CHECKPOINT_BYTES) return 'small';
  if (bytes < FORCE_BYTES && probe(file) > QUIET_MS) return 'busy';
  const db = new DatabaseSync(file);
  try {
    // PASSIVE never makes a writer or a reader wait. The file keeps its size and is written from its start again.
    db.exec('PRAGMA busy_timeout = 0');
    db.prepare('PRAGMA wal_checkpoint(PASSIVE)').get();
  } finally {
    db.close();
  }
  return 'folded';
}
