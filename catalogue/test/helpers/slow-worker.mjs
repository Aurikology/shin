/** Stands in for worker.ts: "hang" blocks the thread in native code, as one sqlite query does (terminate cannot end it); "crash" throws outside any handler. */
import { parentPort, workerData } from 'node:worker_threads';
import { spawnSync } from 'node:child_process';

const up = Date.now() + Number(/^boot:([0-9]+)/.exec(workerData.dbPath)?.[1] ?? 0);
while (Date.now() < up) { /* a cold disk */ }

parentPort.on('message', ({ id, job }) => {
  const text = job.query?.text ?? '';
  if (text === 'crash') setImmediate(() => { throw new Error('the thread crashed'); });
  else {
    if (text === 'hang') spawnSync(process.execPath, ['-e', 'setTimeout(() => {}, 3000)']);
    const end = Date.now() + (text === 'busy' ? 220 : 0);
    while (Date.now() < end) { /* working */ }
    parentPort.postMessage({ id, ok: true, value: { text }, ms: 0 });
  }
});
