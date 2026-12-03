/** The watching half of freeze-watch.ts: see there. */
import { writeSync } from 'node:fs';
import { workerData } from 'node:worker_threads';

const { beat, limit } = workerData as { beat: Int32Array; limit: number };
const EVERY = Math.min(1_000, Math.max(50, Math.floor(limit / 10)));

let seen = Atomics.load(beat, 0);
let stillFor = 0;
let lastCheck = performance.now();

setInterval(() => {
  const now = performance.now();
  const since = now - lastCheck;
  lastCheck = now;
  const n = Atomics.load(beat, 0);
  if (n !== seen) {
    seen = n;
    stillFor = 0;
    return;
  }
  // Time this thread itself lost (the machine paused) is not the main thread's freeze: count a normal step instead.
  stillFor += Math.min(since, EVERY * 2);
  if (stillFor < limit) return;
  try {
    writeSync(2, `FATAL: the server has not run its event loop for ${Math.round(stillFor / 1000)} s: frozen, restarting it\n`);
  } catch {
    /* the message is a courtesy; the restart is not */
  }
  process.kill(process.pid, 'SIGKILL');
}, EVERY);
