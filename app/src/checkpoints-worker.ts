/** The folding half of checkpoints.ts: see there. */
import { parentPort } from 'node:worker_threads';
import { basename } from 'node:path';
import { foldIfDue } from '../../catalogue/src/no-disk-wait.ts';

parentPort?.on('message', (files: string[]) => {
  for (const file of files) {
    try {
      const t = performance.now();
      if (foldIfDue(file) === 'folded') parentPort?.postMessage({ said: `[fold] ${basename(file)} in ${Math.round(performance.now() - t)} ms` });
    } catch (err) {
      parentPort?.postMessage({ said: `[fold-fault] ${basename(file)}: ${err instanceof Error ? err.message : String(err)}` });
    }
  }
  parentPort?.postMessage({ done: true });
});
