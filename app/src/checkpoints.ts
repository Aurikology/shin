/**
 * Folds the stores' WALs into their files on a thread of its own, so the server's thread never waits for the disk to do it
 * (catalogue/src/no-disk-wait.ts, D-320). Without it nothing is lost: each connection folds its own at 64 MB.
 */
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { storesToFold } from '../../catalogue/src/no-disk-wait.ts';

export const FOLD_EVERY_MS = 60_000;

let worker: Worker | null = null;
let waiting = 0;

export function startFolding(everyMs: number = FOLD_EVERY_MS): void {
  if (worker) return;
  try {
    worker = new Worker(fileURLToPath(new URL('./checkpoints-worker.ts', import.meta.url)), { execArgv: [], resourceLimits: { maxOldGenerationSizeMb: 32 } });
    worker.on('message', (m: { done?: true; said?: string }) => {
      if (m.done) waiting = 0;
      if (m.said) console.log(m.said);
    });
    worker.on('error', (err: unknown) => {
      console.error(`[fold-fault] the thread that folds the stores stopped: ${err instanceof Error ? err.message : String(err)}`);
      worker = null;
    });
    worker.unref();
    setInterval(() => {
      // One pass at a time: on a disk that answers nothing, passes would queue.
      if (!worker || waiting > 0) return;
      waiting = 1;
      worker.postMessage(storesToFold());
    }, everyMs).unref();
  } catch (err) {
    console.error(`[fold-fault] could not start: ${err instanceof Error ? err.message : String(err)}`);
  }
}
