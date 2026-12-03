/**
 * The catalogue as something an HTTP handler can call without freezing.
 *
 * `worker.ts` explains why a search cannot run on the same thread that answers
 * barcodes: `node:sqlite` is synchronous, and a text search's vector arm was
 * measured at 735 ms with only 6% of the catalogue embedded, heading toward
 * roughly twelve seconds finished. This file is the other half: the client
 * that owns the worker, gives every request an id, and resolves the matching
 * promise when the worker answers, in whatever order the jobs finish.
 *
 * Barcode lookups do NOT go through here. They are 0.2 ms of synchronous work
 * against their own read-only handle (`app/server.ts`'s `fastLookup`), and
 * routing them through this worker would put them in the same single-threaded
 * queue as whatever slow search is already running, which defeats the entire
 * point. This service exists for the one thing that actually needs to get off
 * the request thread: text search.
 */

import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import type { SearchQuery, SearchResult, NeighbourRing } from './search.ts';
import type { Job } from './worker.ts';

interface WorkerReply {
  readonly id: number;
  readonly ok: boolean;
  readonly value?: unknown;
  readonly error?: string;
  readonly ms: number;
  /** The worker's count of misses it could not write down, and why (search.ts gapsDropped). */
  readonly gaps?: { readonly dropped: number; readonly why: string };
}

export interface CatalogueService {
  /** Resolves once the embedder is loaded, so the first real search does not pay for it. */
  readonly ready: Promise<void>;
  search(query: SearchQuery): Promise<SearchResult>;
  ring(categoryPath: readonly string[], want: number, exclude?: string): Promise<NeighbourRing | null>;
  /** Terminates the worker. Used by tests; the app process never calls this. */
  close(): Promise<number>;
  /** The latest count of misses the worker could not write to the gap log, and why; zero and empty until a reply says otherwise. */
  gaps(): { readonly dropped: number; readonly why: string };
}

/**
 * Starts one worker against `dbPath` and returns a client for it.
 *
 * One worker, not a pool: this app serves one till warmed, and a second
 * concurrent photo search queueing behind the first is an honest queue, not a
 * bug. If concurrent search volume ever justifies a pool, the queueing shows
 * up as `ms` on the slower request, which is the signal to add one.
 * (One in use at a time; a thread stuck in a search is replaced, see inside.)
 */
/** See the note inside `send`. The number the comments that promised it chose. */
export const SEARCH_TIMEOUT_MS = 5_000;

/**
 * `warm` false skips the boot pre-load of the embedding model (D40). The caller
 * says false when meaning search is off: nothing will embed a query, so loading
 * the model only costs memory and, on a machine whose model file is damaged,
 * logs a load failure about a feature that is not running.
 */
export function startCatalogueService(
  dbPath: string,
  opts: { warm?: boolean; /** Tests only. */ workerUrl?: URL; /** Tests only. */ timeoutMs?: number } = {},
): CatalogueService {
  const timeoutMs = opts.timeoutMs ?? SEARCH_TIMEOUT_MS;

  /*
   * A THREAD STUCK IN ONE SEARCH IS REPLACED (2026-12-03, Aurik: "If i search up 'water', it just loads forever").
   * `node:sqlite` cannot be interrupted, so a search past the ceiling used to keep the one thread busy after its
   * shopper had been told "error", and every other shopper's search queued behind it and timed out too. Now a new
   * thread takes over at once, with whatever was waiting; the stuck one ends by itself when its query returns. One
   * stuck thread at a time, so a flood of slow words cannot pile up threads. A thread that crashed is replaced too:
   * before, nothing started another and every later search timed out until the server was restarted.
   */
  interface Waiting {
    readonly resolve: (v: unknown) => void;
    readonly reject: (e: Error) => void;
    readonly job: Job;
    /** The thread it was given to, and how many replies that thread had sent by then. */
    worker: Worker;
    repliesThen: number;
  }
  let nextId = 1;
  const pending = new Map<number, Waiting>();
  /** The jobs each live thread has answered; null until it is up. */
  const replies = new Map<Worker, number | null>();
  let stuck: Worker | null = null;
  let closing = false;
  let gaps = { dropped: 0, why: '' };

  function startWorker(): Worker {
    const w = new Worker(opts.workerUrl ?? fileURLToPath(new URL('./worker.ts', import.meta.url)), { workerData: { dbPath } });
    replies.set(w, null);
    w.on('message', (msg: WorkerReply) => {
      replies.set(w, msg.id === 0 ? 0 : (replies.get(w) ?? 0) + 1);
      if (msg.gaps) gaps = { dropped: msg.gaps.dropped, why: msg.gaps.why };
      const p = pending.get(msg.id);
      if (!p || p.worker !== w) return; // A reply to a request nobody is waiting on any more; drop it.
      pending.delete(msg.id);
      if (msg.ok) p.resolve(msg.value);
      else p.reject(new Error(msg.error));
    });
    // A crashed worker would otherwise leave every in-flight request hanging
    // forever, which is a stuck request pretending to be a slow one. Fail them
    // all loudly instead, so the caller gets a 500 rather than a timeout.
    w.on('error', (err) => {
      for (const [id, p] of pending) {
        if (p.worker !== w) continue;
        p.reject(err instanceof Error ? err : new Error(String(err)));
        pending.delete(id);
      }
      if (worker === w) lost = true;
    });
    w.on('exit', () => {
      replies.delete(w);
      if (stuck === w) stuck = null;
      if (worker === w) lost = true;
    });
    // Answered once the thread is up: until then it is starting, on a cold disk perhaps slowly, and replacing it would only start over.
    w.postMessage({ id: 0, job: { kind: 'gtin', code: '0' } satisfies Job });
    return w;
  }

  /** True when the current thread has crashed: the next job starts another, so a thread that cannot start is not retried in a loop. */
  let lost = false;
  let worker = startWorker();

  function give(id: number, p: Waiting): void {
    p.worker = worker;
    p.repliesThen = replies.get(worker) ?? 0;
    worker.postMessage({ id, job: p.job });
  }

  /** The thread answered nothing since this job reached it: it is inside one search and cannot be reached. */
  function replaceIfStuck(p: Waiting): void {
    const w = p.worker;
    const answered = replies.get(w) ?? null;
    if (closing || w !== worker || stuck !== null || answered !== p.repliesThen) return;
    console.error(`[catalogue] the search thread was stuck in a ${p.job.kind} for ${timeoutMs} ms; another took over`);
    stuck = w;
    worker = startWorker();
    void w.terminate();
    for (const [id, q] of pending) if (q.worker === w) give(id, q);
  }

  function send<T>(job: Job): Promise<T> {
    const id = nextId;
    nextId += 1;
    return new Promise<T>((resolve, reject) => {
      /*
       * THE FIVE-SECOND TIMEOUT THAT THREE COMMENTS IN app/server.ts PROMISED
       * AND NOTHING IMPLEMENTED, added 2026-09-09.
       *
       * `/api/identify` and `/api/search` both documented a 5 second ceiling
       * on this worker, and `/api/alternatives` documented why it is exempt
       * from that ceiling. There was no ceiling. A worker that never replied
       * -- a hung SQLite lock, a crashed embedder, a message lost on
       * terminate -- left the request awaiting forever, and the screen on the
       * working sheet the comments name as the thing to guard against. The
       * `error` handler above covers a worker that CRASHES; this covers one
       * that merely stops answering, which no event announces. A comment
       * reporting a guard that was never installed is D-051's shape.
       *
       * Cleared on settle. On timeout the pending entry is dropped, so a late
       * reply finds nothing and is ignored rather than resolving a promise
       * that already rejected. Five seconds is the number the comments
       * chose: a text search is 24 to 113 ms measured, so this is not a
       * budget, it is the line between slow and gone.
       */
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`catalogue worker did not answer a ${job.kind} within ${timeoutMs} ms`));
        replaceIfStuck(entry);
      }, timeoutMs);
      timer.unref();
      if (lost && !closing) { lost = false; worker = startWorker(); }
      const entry: Waiting = {
        resolve: (v: unknown) => { clearTimeout(timer); (resolve as (v: unknown) => void)(v); },
        reject: (e: Error) => { clearTimeout(timer); reject(e); },
        job,
        worker,
        repliesThen: 0,
      };
      pending.set(id, entry);
      give(id, entry);
    });
  }

  /*
   * D-129. The warm job is a PRE-LOAD: worker.ts calls it "one tiny embed,
   * purely to pull the ONNX model into memory before a person is waiting on
   * it". Failing it should cost a slow first query. It was killing the
   * server at boot instead.
   *
   * Loading an ONNX model off a cold disk can take longer than
   * SEARCH_TIMEOUT_MS, so `send` rejects; NOTHING awaits `ready` -- the field
   * is declared on the interface and has no consumer anywhere in the repo --
   * so the rejection is unhandled and Node 24 exits the process. Measured on
   * this machine 2026-09-19: `node app/server.ts` prints its banner, prints
   * `meaning search off: 0 rows embedded`, and then dies on
   * "catalogue worker did not answer a warm within 5000 ms".
   *
   * THE SERVER WAS DYING WAITING FOR A SUBSYSTEM IT HAD JUST TURNED OFF.
   * With no rows embedded, meaning search does not run at all, so the model
   * being warmed is one no query will use.
   *
   * This is the same unhandled-rejection death `app/test/hostile-request
   * .test.mjs` was written for on 2026-09-08, in a second place: there a
   * malformed Host header threw outside a try, here a pre-load misses a
   * deadline. Both end with the process gone for everybody.
   */
  const ready = (opts.warm === false ? Promise.resolve(undefined) : send<{ warm: boolean; embedder: string }>({ kind: 'warm' }))
    .then(() => undefined)
    .catch((err: unknown) => {
      // Named on stderr rather than swallowed: a warm that never lands means
      // every first query pays the model load, and that is worth seeing.
      console.error(
        `catalogue warm did not land, serving anyway: ${err instanceof Error ? err.message : String(err)}`,
      );
    });

  return {
    ready,
    search: (query) => send<SearchResult>({ kind: 'search', query }),
    ring: (categoryPath, want, exclude) =>
      send<NeighbourRing | null>({ kind: 'ring', categoryPath, want, exclude }),
    close: () => { closing = true; return worker.terminate(); },
    gaps: () => gaps,
  };
}
