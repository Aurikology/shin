/**
 * A server that freezes is restarted, not only reported. systemd restarts a process that exits; one whose event loop is
 * stuck (an endless loop, a read that never yields) keeps running and answers nobody, and until 2026-12-02 nothing but an
 * email followed it (the dead-man probe alerts; it restarts nothing).
 *
 * The main thread beats a shared counter every second. A worker thread, which a stuck main thread cannot stop, watches
 * it, and when no beat came for FREEZE_MS it says so on stderr and kills the process with SIGKILL: the only signal a stuck
 * process cannot ignore. systemd then starts it again (Restart=always), notify-stop.sh counts it as a crash and alerts,
 * and three in 15 minutes is the safe start (run-server.sh).
 *
 * 60 s is well above the longest freeze ever seen (33 s, D-295, since fixed), so a slow read is not a freeze. A machine
 * that was asleep or paused wakes with both threads late: the worker forgives one check that came late itself, so only a
 * beat missing while the worker kept running counts.
 */
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

export const FREEZE_MS = 60_000;
export const BEAT_MS = 1_000;

let worker: Worker | null = null;

/** Starts the watch. Never a reason the process stays up, and a failure to start it is said once and changes nothing. */
export function startFreezeWatch(limit: number = FREEZE_MS): void {
  if (worker) return;
  try {
    const beat = new Int32Array(new SharedArrayBuffer(4));
    worker = new Worker(fileURLToPath(new URL('./freeze-watch-worker.ts', import.meta.url)), {
      workerData: { beat, limit },
      execArgv: [], // the server's own start options (its heap size) are not the watch's
      resourceLimits: { maxOldGenerationSizeMb: 32 },
    });
    worker.on('error', (err: unknown) => {
      console.error(`[freeze-watch] the watch stopped: ${err instanceof Error ? err.message : String(err)}`);
      worker = null;
    });
    worker.unref();
    setInterval(() => { Atomics.add(beat, 0, 1); }, BEAT_MS).unref();
  } catch (err) {
    console.error(`[freeze-watch] could not start: ${err instanceof Error ? err.message : String(err)}`);
  }
}
