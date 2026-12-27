/**
 * R15: the thread that runs the typed-name scan (see own-prices-scan.ts) so the server's own thread
 * stays free. Started lazily by `scanPriceNamesOffThread`; one request in, one answer out, the answer
 * carrying the request's id. It opens the prices file read-only for each request (a cheap open) so it
 * never holds a handle that a nightly file swap would leave pointing at the old file.
 *
 * `{ warm: path }` (the server's warm-up) builds the in-memory name index of own-prices-index.ts for that file, a step
 * at a time so a search that arrives meanwhile is answered from the file. A path nobody warmed is always read.
 */
import { parentPort } from 'node:worker_threads';
import { DatabaseSync } from 'node:sqlite';
import { PriceNameIndex } from './own-prices-index.ts';
import { scanPriceNames } from './own-prices-scan.ts';

if (!parentPort) throw new Error('own-prices-worker.ts must be started as a worker');
const port = parentPort;

let index: PriceNameIndex | null = null;
let building = false;

/** Reads what the index has not read yet, and says when it is level with the file. */
function build(): void {
  if (building || !index) return;
  building = true;
  const mine = index;
  const next = () => {
    try {
      if (index === mine && !mine.step()) { setImmediate(next); return; }
      if (index === mine) port.postMessage({ indexed: mine.path });
    } catch (err) {
      port.postMessage({ indexFault: err instanceof Error ? err.message : String(err) });
    }
    building = false;
  };
  setImmediate(next);
}

port.on('message', (msg: { id: number; path: string; like: string | null; also?: string | null; indexOnly?: boolean } | { warm: string }) => {
  if ('warm' in msg) {
    if (index?.path !== msg.warm) { index?.close(); index = new PriceNameIndex(msg.warm); }
    build();
    return;
  }
  let db: DatabaseSync | null = null;
  try {
    let rows: ReturnType<typeof scanPriceNames> | null = null;
    if (index?.path === msg.path) {
      try {
        rows = index.lookup(msg.like, msg.also ?? null);
      } catch (err) {
        port.postMessage({ indexFault: err instanceof Error ? err.message : String(err) });
      }
      if (!index.ready) build(); // the file moved on further than a shopper should wait for
    }
    if (rows === null && msg.indexOnly) rows = [];
    if (rows === null) {
      db = new DatabaseSync(msg.path, { readOnly: true });
      rows = scanPriceNames(db, msg.like);
    }
    port.postMessage({ id: msg.id, rows });
  } catch (err) {
    port.postMessage({ id: msg.id, error: err instanceof Error ? err.message : String(err) });
  } finally {
    try { db?.close(); } catch { /* nothing to close */ }
  }
});
