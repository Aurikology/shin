/**
 * WARM CACHES (2026-11-28). The price answers read whole tables once per version and keep them: the estimate's
 * rows (price/src/estimate.ts READ CACHE), the range ladder's category pools (price/src/range.ts POOL CACHE),
 * one of each per currency and day, and the typed-name index (spine/src/sources/observed.ts TEXT INDEX). Built by
 * whichever request first needs a new version, that request waited: a first scan after a restart took 12 to 14 s on
 * the 2-core Oracle server (replay cold start, CPU profile 2026-11-28), and the build runs on the server's only
 * thread, so every other request waited with it. A version changes on a restart, when the price file changes, and
 * at the UTC day change (`asOf` is the UTC date: 19:00 in Toronto, in the evening rush).
 *
 * So the server builds them itself: shortly after it starts and then every few minutes. A pass whose versions are
 * already built costs milliseconds; a pass that finds a new version builds it before a shopper arrives. Each piece
 * yields between steps so a health check or a request is not held through the whole pass. A failure is logged with
 * its tag and the next pass tries again; a scan still builds what it needs itself, exactly as before.
 *
 * Only Pexi's own files are read. Nothing here asks an outside service (the /api/catalogue memo is left out on
 * purpose: building it can reach metered price APIs, and a timer would spend them with nobody using the app).
 * Memory: the cached versions are what the first scans held anyway (one per currency; a new day replaces the old).
 */
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { estimate, estimateCacheStats } from '../../price/src/estimate.ts';
import { allowStandIns, priceRangeFor, rangeCacheStats, readPoolsAside } from '../../price/src/range.ts';
import { ObservedSource } from '../../spine/src/sources/observed.ts';
import * as settings from '../../settings/src/index.ts';

export interface WarmDeps {
  /** The prices file the scans open (PRICES_DB_PATH). */
  readonly pricesPath: string;
  /** The catalogue handle the scans use; read on each pass because it may be attached after start. */
  readonly catalogue: () => DatabaseSync | null;
  /** Has the thread that searches typed names index them (own-prices.ts warmPriceNames); not waited for, it is another thread's work. */
  readonly names?: () => unknown;
  /** Reads the store-name list ahead of its first shopper (D-300). */
  readonly chains?: () => unknown;
  /** The currencies the markets answer in. */
  readonly currencies: readonly string[];
  /** The day the scans would use; tests pass their own. */
  readonly asOf?: () => string;
}

/** Any leaf works: the pools read are the whole currency, not this category. */
const WARM_LEAF = 'en:breads';

const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 250));

/** One pass. Returns what was built (empty when every version was already built) and how long it took. */
export async function warmPriceCaches(deps: WarmDeps): Promise<{ built: string[]; ms: number }> {
  const t0 = performance.now();
  const built: string[] = [];
  if (!existsSync(deps.pricesPath)) return { built, ms: 0 };
  void deps.names?.();
  const asOf = deps.asOf ? deps.asOf() : new Date().toISOString().slice(0, 10);
  const prices = new DatabaseSync(deps.pricesPath, { readOnly: true });
  try {
    for (const currency of deps.currencies) {
      const e0 = estimateCacheStats().misses;
      await estimate({ name: null, asOf, currency }, null, { prices, catalogue: deps.catalogue(), fresh: true });
      if (estimateCacheStats().misses > e0) built.push(`estimate ${currency}`);
      await pause();
      const r0 = rangeCacheStats().misses;
      await readPoolsAside({ prices, catalogue: deps.catalogue() }, currency, asOf, undefined, true);
      // A leaf and a size are what make the ladder read its pools (range.ts: no size, no category step).
      priceRangeFor({ barcode: null, size: '500 g', leafCategory: WARM_LEAF, categoryPath: [WARM_LEAF], asOf, currency }, { prices, catalogue: deps.catalogue() });
      if (rangeCacheStats().misses > r0) built.push(`range ${currency}`);
      await pause();
    }
  } finally {
    try { prices.close(); } catch { /* already closed */ }
  }
  const i0 = performance.now();
  // The server passes PRICES_DB_PATH, the registry source's own default path, so this is the index the scans read.
  const source = new ObservedSource(deps.pricesPath);
  try {
    await source.identify({ text: 'warm', category: 'grocery' });
  } finally {
    source.close();
  }
  if (performance.now() - i0 > 500) built.push('name index');
  await pause();
  const c0 = performance.now();
  await deps.chains?.();
  if (performance.now() - c0 > 100) built.push('store names');
  return { built, ms: Math.round(performance.now() - t0) };
}

/** Every WARM_EVERY_MS, first WARM_FIRST_MS after start. Unref'd: never a reason the process stays up. */
export const WARM_FIRST_MS = 3_000;
export const WARM_EVERY_MS = 5 * 60_000;

/** SHIN_WARM_CACHES=off: no warm-up, the first request builds what it needs, as before. */
export function cacheWarmingOff(env: NodeJS.ProcessEnv = process.env): boolean {
  return (settings.SHIN_WARM_CACHES(env) ?? '').trim().toLowerCase() === 'off';
}

let firstPass: Promise<void> | null = null;
let firstPassDone = false;

/** Has the first warm-up pass finished (built or failed)? Health says it, so a deploy knows when a bridge is ready. */
export function firstWarmDone(): boolean {
  return firstPassDone;
}

/**
 * Starts the warm-up once: the first pass after WARM_FIRST_MS, then every WARM_EVERY_MS. Returns the first pass, so a
 * server that must be warm before it opens the port (src/handoff.ts) can wait for it. A second call returns the same.
 */
export function startCacheWarming(deps: WarmDeps): Promise<void> {
  if (firstPass) return firstPass;
  if (cacheWarmingOff()) {
    firstPassDone = true;
    firstPass = Promise.resolve();
    return firstPass;
  }
  allowStandIns(true); // only where this warm-up reads the new version
  let running = false;
  const pass = async () => {
    if (running) return;
    running = true;
    try {
      const r = await warmPriceCaches(deps);
      if (r.built.length) console.log(`[warm] built ${r.built.join(', ')} in ${(r.ms / 1000).toFixed(1)} s`);
    } catch (err) {
      console.error(`[warm-fault] cache warm-up failed - ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      running = false;
    }
  };
  firstPass = new Promise<void>((done) => {
    setTimeout(() => void pass().finally(() => { firstPassDone = true; done(); }), WARM_FIRST_MS).unref();
  });
  setInterval(pass, WARM_EVERY_MS).unref();
  return firstPass;
}
