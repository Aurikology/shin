/**
 * The jobs that wait for the phone (2026-12-27): run again when the shopper comes back to Pexi, or the connection does.
 * They used to run only when Pexi was opened from nothing, and a phone keeps an app alive for days: a purchase a parent had
 * approved, and a price typed with no signal, waited all that time. At most once in `everyMs`, so a glance at another app costs nothing.
 */
export const EVERY_MS = 60_000;

/** @returns {() => void} stops listening */
export function whenBack(run, { doc = globalThis.document, win = globalThis.window, now = () => Date.now(), everyMs = EVERY_MS } = {}) {
  const ac = new AbortController();
  let last = now(); // the launch itself has just run them
  const back = () => {
    if (doc.visibilityState === 'hidden') return;
    const at = now();
    if (at >= last && at - last < everyMs) return; // a clock set back must not stop them for good
    last = at;
    run();
  };
  doc.addEventListener('visibilitychange', back, { signal: ac.signal });
  win.addEventListener('online', back, { signal: ac.signal });
  return () => ac.abort();
}
