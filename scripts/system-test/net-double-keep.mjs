/**
 * net-double.mjs, plus one thing it cannot do alone: while a call is waiting for an answer, keep the process alive, as a real open
 * socket does. net-double's slow mode waits on timers that are unref'd, so a node job with nothing else to do just exits 0 in
 * silence (seen 2026-12-03: kroger, openprices and alert.mjs "ended" at once with exit 0 in slow mode). Here a slow answer holds
 * the process until the job's own timeout fires, or for 120 s.
 */
import './net-double.mjs';

const inner = globalThis.fetch;
let pending = 0;
let keeper = null;
globalThis.fetch = async (...args) => {
  if (pending++ === 0) keeper = setInterval(() => {}, 1000);
  try { return await inner(...args); } finally { if (--pending === 0) clearInterval(keeper); }
};
