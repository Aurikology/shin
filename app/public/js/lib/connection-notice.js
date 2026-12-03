/**
 * THE CONNECTION NOTICE: a pill under the top bar, on every screen, that says
 * the phone has no connection the moment it is lost, and goes away by itself
 * when the connection is back.
 *
 * Aurik, 2026-12-03: "if i disconnect from wifi, pexi doesnt notify the user
 * until they scan something." Before this, nothing listened for the loss: the
 * first sign was a failed scan (api.js identify*, camera/trouble.js
 * `needsConnectionSheet`). RULINGS.md still says Pexi "is not usable offline for
 * now", so this only tells the shopper; it does not make anything work offline.
 *
 * HOW IT KNOWS, cheapest first:
 *   1. The window's `offline` and `online` events, and `navigator.onLine` at
 *      start and whenever the app comes back to the front. These fire on an
 *      iPhone when Wi-Fi drops with no cellular to fall back on.
 *   2. A small question to the server (`probe`, /api/app-status in main.js) at
 *      start, on `online`, on coming back to the front, and every PROBE_MS while
 *      the app is in front. This catches what the events cannot: Wi-Fi joined
 *      with no internet behind it, or cellular data switched off for Pexi, where
 *      `navigator.onLine` stays true. ANY answer from the server, even a 503
 *      "busy", counts as connected; only a failed request or no answer within
 *      PROBE_TIMEOUT_MS counts as no connection. One miss is enough to show the
 *      pill, one answer is enough to clear it.
 *
 * Every listener and timer is removed by `stop()`.
 */

export const PROBE_MS = 60_000;
export const PROBE_TIMEOUT_MS = 8_000;

/**
 * @param {object} o
 * @param {Document} o.doc
 * @param {EventTarget} o.win          receives 'online' / 'offline'
 * @param {{onLine?: boolean}} o.nav
 * @param {() => Promise<unknown>} [o.probe]  resolves when the server answered at all, rejects otherwise
 * @param {string | (() => string)} o.text  the words in the pill, read each time it is shown (the language can change)
 * @param {number} [o.probeMs]
 * @param {number} [o.timeoutMs]
 * @param {(fn: () => void, ms: number) => unknown} [o.setTimer]
 * @param {(id: unknown) => void} [o.clearTimer]
 */
export function startConnectionNotice({
  doc,
  win,
  nav,
  probe,
  text,
  probeMs = PROBE_MS,
  timeoutMs = PROBE_TIMEOUT_MS,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
}) {
  const ac = new AbortController();
  let pill = null;
  let timer = null;
  let stopped = false;
  let asking = 0; // which probe is the newest; an older one's answer is ignored

  function show() {
    if (stopped || pill) return;
    pill = doc.createElement('div');
    pill.className = 'connection-notice';
    pill.setAttribute('role', 'status');
    pill.setAttribute('aria-live', 'polite');
    pill.dataset.connection = 'none';
    pill.textContent = typeof text === 'function' ? text() : text;
    (doc.body ?? doc.documentElement).appendChild(pill);
  }

  function hide() {
    pill?.remove();
    pill = null;
  }

  function hidden() {
    return doc.visibilityState === 'hidden';
  }

  async function ask() {
    if (stopped || !probe) return;
    const mine = ++asking;
    let gaveUp = null;
    const answered = await Promise.race([
      Promise.resolve().then(probe).then(() => true, () => false),
      new Promise((resolve) => { gaveUp = setTimer(() => resolve(false), timeoutMs); }),
    ]);
    clearTimer(gaveUp);
    if (stopped || mine !== asking) return;
    if (answered) hide();
    else show();
  }

  function schedule() {
    clearTimer(timer);
    timer = null;
    if (stopped || !probe || hidden()) return;
    timer = setTimer(() => { void ask(); schedule(); }, probeMs);
  }

  function check() {
    if (nav?.onLine === false) show();
    void ask();
    schedule();
  }

  win.addEventListener('offline', () => { asking++; show(); }, { signal: ac.signal });
  win.addEventListener('online', check, { signal: ac.signal });
  doc.addEventListener('visibilitychange', () => {
    if (hidden()) { clearTimer(timer); timer = null; return; }
    check();
  }, { signal: ac.signal });

  check();

  return {
    get showing() { return pill !== null; },
    stop() {
      stopped = true;
      ac.abort();
      clearTimer(timer);
      hide();
    },
  };
}
