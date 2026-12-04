/**
 * The router, and the screen contract every screen module implements.
 *
 * A screen module default-exports:
 *   { id, title, render(root, ctx) }
 * where `ctx` is { go, params, store, api, shin }. `render` fills `root` and may
 * return a cleanup function.
 *
 * Screens never import one another. They move by calling ctx.go(id, params),
 * which is what keeps the walkthrough's branches (06b off 06, the paywall off
 * 07) from turning into a tangle.
 *
 * Navigation is also an accessibility event, and until 2026-09-06 it was not
 * treated as one (docs/design/FLAWS.md item 4). `paint` emptied #screen, wrote
 * the new screen, set document.title and stopped. Nothing moved focus, so a
 * keyboard user who went camera -> Saved was left on <body> and had to tab from
 * the top of the document to reach the list they had just asked for; nothing
 * announced the change, so a screen reader user got silence -- document.title
 * is announced on a real page load and on nothing else. The three functions
 * below the paint (focus, announce, scroll) are that fix, and they run in that
 * order on purpose: focus first so the reader's cursor is already inside the
 * new screen when the live region speaks.
 */

/*
 * MOVED OUT OF THE COMMENT ABOVE, 2026-09-13. `import { escapeHtml } from
 * './lib/dom.js';` was sitting between two lines of the file's own header
 * comment, which makes it a comment: `escapeHtml` was never bound, and the
 * render-failure branch below that calls it would have thrown a second time
 * on top of the error it was reporting. Nothing caught it because nothing
 * renders that branch in the suite. Found while adding the two imports under
 * it; a one-line move, and it belongs with them.
 */
import { escapeHtml } from './lib/dom.js';
import { t } from './ui-strings.js';
import { applyLang } from './lib/locale.js';
import { mountTags, refreshTag } from './screen-tag-badge.js';
import { FLAGS } from './flags.js';
import { captureDevParam } from './dev-mode.js';

const routes = new Map();
let current = null;
/*
 * Counts paints. A screen that navigates DURING its own render -- share.js
 * does, when the scan it was asked to show is gone -- re-enters `paint`, which
 * renders the next screen and stores that screen's cleanup. Control then
 * returns to the OUTER paint, whose next statement stored its own screen's
 * return value over it: undefined, from a screen that had already handed off.
 * The camera's cleanup was lost that way, so its stream, its eye and its
 * listeners kept running under whatever screen came next, and every return to
 * the camera stacked another set. Each paint takes a number; a render's return
 * value is kept only if no later paint began while it ran.
 */
let paintGen = 0;
let cleanup = null;
let rootEl = null;
let ctxBase = null;
let painted = false;

/*
 * D-242 (2026-10-28): a sheet on the camera (the search, the price pad, a
 * verdict) is one history entry of its own, so Android's back and a browser's
 * back close the sheet and land on the live camera instead of leaving the app.
 * `sheetClose` is what the screen asked to run when back is pressed with its
 * sheet up; `sheetEntry` says the top history entry is the one this router
 * pushed for it. One entry per sheet stack: the pad turning into a verdict
 * reuses it, so one back always reaches the camera.
 *
 * `swallowPop` is set when the screen closes its own sheet (Done, the X): the
 * router pops the entry it pushed, and the popstate that pop fires is not a
 * navigation and must not repaint anything. Without the pop the next back
 * would land on the same camera URL and appear to do nothing.
 */
let sheetClose = null;
let sheetEntry = false;
let swallowPop = 0;

/** The screen opened a sheet: push one entry for it (only one, however many sheets follow). */
export function openSheet(onBack) {
  if (typeof onBack !== 'function') throw new Error('router.openSheet: onBack must be a function');
  sheetClose = onBack;
  if (sheetEntry) return;
  const state = history.state && typeof history.state === 'object' ? history.state : { id: current, params: {} };
  history.pushState({ ...state, sheet: true }, '', location.href);
  sheetEntry = true;
}

/** The screen closed its sheet itself: pop the entry it was given, so the next back is a real one. */
export function closeSheet() {
  sheetClose = null;
  if (!sheetEntry) return;
  sheetEntry = false;
  if (history.state?.sheet) {
    swallowPop += 1;
    history.back();
  }
}

/** Whether a sheet entry is on top of the history right now. For tests and the measurement. */
export function sheetOpen() {
  return sheetEntry;
}

/** A sheet entry about to be left by a forward move: the move replaces it rather than stacking on it. */
function dropSheetEntry() {
  const was = sheetEntry && history.state?.sheet === true;
  sheetClose = null;
  sheetEntry = false;
  return was;
}

/**
 * Where each screen was scrolled to when it was last left.
 *
 * Kept per screen id rather than per history entry: the ids are few and stable,
 * and coming back to Saved from a scan should land where Saved was, whether the
 * back button or a button in the interface brought you there.
 */
const scrollTops = new Map();

/**
 * Which screens have been opened at least once this session.
 *
 * Drives `#screen[data-fresh]`, which is the whole of the entrance animation in
 * shell.css now (FLAWS.md item 9). The old blanket rule replayed a fade-and-rise
 * on every child of every screen on every arrival, including the camera -> Saved
 * -> camera loop the app is mostly made of. An entrance is worth one element the
 * first time you see a screen and worth nothing the twentieth.
 */
const seen = new Set();

/** The scroll container is `.page`, not #screen. #screen is `overflow: hidden`
 *  and the page is absolutely positioned inside it, which is why the old
 *  `rootEl.scrollTop = 0` was a no-op every time it ran. The camera has no
 *  `.page` and scrolls nothing, so this is null there and every caller copes. */
function scroller() {
  return rootEl && rootEl.querySelector('.page');
}

/** The app's name, and the suffix every screen title is hung off. One literal. */
const APP_NAME = 'Pexi';

/**
 * The browser tab's text for a screen title.
 *
 * D-016: the tab read "Pexi · Pexi". Two things were producing the app name and
 * exactly one of them is redundant. The redundant one is the SUFFIX, not the
 * camera's title, and here is why.
 *
 * The camera's registered title being "Pexi" is not an oversight. Every other
 * screen is a place inside the app and is titled after itself ("Saved", "Past
 * scans"). The camera is not a place inside the app, it is the app: it is the
 * cold-start screen, it has no h1, and the honest name of the tab a person
 * opened is the app's name. Retitling it to make the suffix rule uniform would
 * buy uniformity by putting a wrong word in the tab ("Camera · Pexi" names a
 * screen nobody navigated to) and would still leave this function needing to
 * know something, because a screen title that IS the app name can arrive again.
 *
 * So the suffix is the conditional half. It exists to say which app a screen
 * belongs to, and a screen whose title is already the app name has said that.
 * Appending it there adds no information, which is the definition of redundant.
 *
 * Exported and pure so `test/title.test.mjs` can assert it without a DOM.
 */
export function titleFor(screenTitle) {
  if (!screenTitle) return APP_NAME;
  return screenTitle === APP_NAME ? APP_NAME : `${screenTitle} · ${APP_NAME}`;
}

export function register(screen) {
  routes.set(screen.id, screen);
}

/**
 * Screens that exist only while a flag is on. D36 (2026-10-06): the market
 * picker is switched off (flags.js `market`, the market is pinned to Canada),
 * yet `?s=market` still opened it and its choices changed nothing. A screen
 * named here is not routable, by URL, back button or `go`, until its flag is
 * true; the router sends it to the fallback screen like any unknown id.
 */
const FLAG_GATED = Object.freeze({ market: 'market' });

/**
 * Screens the server has switched off (R14, remote-status.js): not routable until a later status says
 * otherwise. Set at start-up from the server's answer; empty means nothing is switched off.
 */
let switchedOff = new Set();
export function setSwitchedOff(ids) {
  switchedOff = new Set(ids);
}

/** Whether `id` may be shown with these flags. Pure, so a test needs no DOM. */
export function screenAllowed(id, flags = FLAGS) {
  if (switchedOff.has(id)) return false;
  const flag = FLAG_GATED[id];
  return !flag || flags[flag] === true;
}

export function screens() {
  return [...routes.values()];
}

export function currentId() {
  return current;
}

export function go(id, params = {}) {
  /*
   * R-35 (2026-10-09, RULINGS.md "Errors never go unnoticed"): an id nobody
   * registered is a mistyped entry, and it used to be a console.warn and a dead
   * tap. It throws now; the throw reaches track.js's window_error listener, so
   * it is recorded. A registered screen that is switched off by a flag is a
   * decision, not a typo, and stays a quiet no-op.
   */
  if (!routes.has(id)) throw new Error(`router.go: no screen is registered as "${id}"`);
  if (!screenAllowed(id)) {
    console.warn(`screen "${id}" is switched off`);
    return;
  }
  const next = new URLSearchParams();
  next.set('s', id);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) next.set(k, String(v));
  }
  /* D-242: leaving the camera from an open sheet replaces the sheet's entry, so back from the
     next screen lands on the camera and not on a second copy of it. */
  if (dropSheetEntry()) history.replaceState({ id, params }, '', `?${next.toString()}`);
  else history.pushState({ id, params }, '', `?${next.toString()}`);
  paint(id, params);
}

/**
 * Moves focus into the screen that was just painted.
 *
 * Preference order is the screen's own `h1`, then #screen itself. Nine screens
 * have an h1 and the camera does not (FLAWS.md item 12 names that separately;
 * it is camera.js's to fix, and this copes either way rather than depending on
 * it). `tabindex="-1"` is set here rather than in each screen's markup so a
 * screen author cannot forget it, and it is programmatic focus only -- the
 * element never enters the tab order.
 *
 * `preventScroll` matters: without it the browser scrolls the newly focused
 * heading into view, which fights the scroll restore three lines later and, on
 * a restored Saved, snaps the list back to the top after putting it right.
 */
function focusScreen() {
  const target = rootEl.querySelector('h1') || rootEl;
  target.setAttribute('tabindex', '-1');
  try {
    target.focus({ preventScroll: true });
  } catch {
    target.focus();
  }
}

/**
 * Announces the arrival through the region in index.html.
 *
 * The region has to live OUTSIDE #screen, because #screen is emptied on every
 * navigation and a live region that is removed and re-inserted in the same tick
 * announces nothing -- the platform has no old value to diff against.
 *
 * The text is cleared and rewritten on a later task for the same reason in
 * miniature: navigating from Saved to Saved writes an identical string, and an
 * identical string is not a change, so it would be silent exactly when the user
 * most needs to hear that something happened.
 *
 * `setTimeout` and not `requestAnimationFrame`, which is what this was first
 * written with. rAF does not run at all while the tab is hidden -- measured, not
 * assumed: a hidden tab here returned "rAF did not fire in 300ms" -- so the
 * region was cleared and then never rewritten, and the announcement for the
 * screen the user is on was permanently empty. A background tab is not a corner
 * case for an app you switch away from to read a receipt.
 */
function announce(title) {
  const region = document.getElementById('route-status');
  if (!region || !title) return;
  region.textContent = '';
  setTimeout(() => { region.textContent = title; }, 50);
}

/**
 * What this screen is called, in the language in force.
 *
 * A screen registers `title` (English, and the identity `test/title.test.mjs`
 * reads off the module) and, when it has one, `titleKey`, which is the
 * ui-strings key for the same name. The tab and the route announcement are
 * both read by a person, so both take the translated one; the registered
 * literal stays put as the screen's own name in the source.
 */
function titleOf(screen) {
  return screen.titleKey ? t(screen.titleKey) : screen.title;
}

/** Replace without adding a history entry. Used when a screen redirects itself. */
export function replace(id, params = {}) {
  if (!screenAllowed(id)) return;
  const next = new URLSearchParams();
  next.set('s', id);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) next.set(k, String(v));
  }
  dropSheetEntry();
  history.replaceState({ id, params }, '', `?${next.toString()}`);
  paint(id, params);
}

/**
 * @param restore  true on a back/forward navigation, where the user expects the
 *                 screen to be where they left it. A forward move to a screen is
 *                 a fresh arrival and starts at the top.
 */
/** Set once by main.js: a screen every route must go to first. Answers its id, or null for none. */
let guard = null;
export function setGuard(fn) {
  guard = fn;
}

function paint(requestedId, params, restore = false) {
  const id = guard?.(requestedId) ?? requestedId;
  const screen = routes.get(id);
  if (!screen) return;
  // Remember where the outgoing screen was, before its DOM is thrown away.
  const leaving = scroller();
  if (leaving && current) scrollTops.set(current, leaving.scrollTop);
  if (typeof cleanup === 'function') {
    try {
      cleanup();
    } catch (err) {
      console.error('cleanup failed for', current, err);
    }
  }
  cleanup = null;
  // The outgoing screen's sheets are gone with its DOM.
  sheetClose = null;
  sheetEntry = false;
  current = id;
  rootEl.innerHTML = '';
  rootEl.dataset.screen = id;
  /*
   * The document's language, restamped on every paint.
   *
   * `lang` is what a screen reader picks a voice from, and it is the one
   * attribute a single-page app has no natural moment to set: there is no
   * second document load after the language picker on the You screen, so
   * without this the whole app would keep announcing French copy in an English
   * voice until a reload. `setLocale` also stamps it the instant the choice is
   * made (lib/locale.js), for the screen the user is standing on; this is the
   * one that catches every screen after it.
   */
  applyLang();
  // Set before render so the animation is already armed when the markup lands;
  // setting it after would restart the animation a frame late and show the
  // pre-animation state for that frame.
  if (seen.has(id)) delete rootEl.dataset.fresh;
  else rootEl.dataset.fresh = '';
  seen.add(id);
  // The rule and the reasoning live on `titleFor` above (FLAWS.md item 12,
  // DEFECTS.md D-016).
  const screenTitle = titleOf(screen);
  document.title = titleFor(screenTitle);
  const gen = ++paintGen;
  try {
    const returned = screen.render(rootEl, { ...ctxBase, go, replace, params, sheet: { open: openSheet, close: closeSheet } }) ?? null;
    if (gen === paintGen) cleanup = returned;
  } catch (err) {
    console.error('render failed for', id, err);
    if (gen !== paintGen) return;
    /*
     * The message stays in the console. It was printed here raw and
     * unescaped: an internal string on the screen of somebody who cannot act
     * on it (D-011), and an injection sink for whatever the error carried.
     * The one thing a person can do from this page is leave it.
     */
    rootEl.innerHTML = `<div class="screen-error">
      <h2>${escapeHtml(t('screen_error_title'))}</h2>
      <p>${escapeHtml(t('screen_error_body'))}</p>
      <button type="button" class="btn" data-act="screen-error-home">${escapeHtml(t('back_to_camera'))}</button>
    </div>`;
    rootEl.querySelector('[data-act="screen-error-home"]')?.addEventListener('click', () => replace('camera'));
  }
  /* A screen that sent itself elsewhere (share with nothing saved) was painted over already: finishing the abandoned one announced
     "Share" to a screen reader on the camera and logged a visit to it (D-333). */
  if (gen !== paintGen) return;
  /*
   * The first paint is a page load, not a navigation. The browser has already
   * put focus at the top of the document and a screen reader has already read
   * the title, so moving focus and announcing here would be a second, wrong
   * arrival -- and stealing focus on load is its own defect. Everything after
   * the first is a real route change.
   */
  if (painted) {
    focusScreen();
    announce(screenTitle);
  }
  painted = true;

  const page = scroller();
  if (page) page.scrollTop = restore ? (scrollTops.get(id) ?? 0) : 0;

  /* The developer screen tag, set here for every screen so no screen has to. Sheets
     and modals that open later are caught by the observer in screen-tag-badge.js. */
  refreshTag();

  window.dispatchEvent(new CustomEvent('shin:navigated', { detail: { id, params } }));
}

export function start(root, base, fallbackId) {
  rootEl = root;
  mountTags(root);
  ctxBase = base;
  /* D28: `?dev=1` is remembered here, before the first navigation rewrites the query. */
  captureDevParam(location.search);
  window.addEventListener('popstate', (event) => {
    // The pop closeSheet asked for: the sheet is already closed and the screen stays.
    if (swallowPop > 0) {
      swallowPop -= 1;
      return;
    }
    // Back with a sheet up: close the sheet, stay on the screen (D-242).
    if (sheetEntry && !event?.state?.sheet) {
      const close = sheetClose;
      sheetClose = null;
      sheetEntry = false;
      if (close) {
        try {
          close();
        } catch (err) {
          console.error('closing the sheet on back failed', err);
        }
        return;
      }
    }
    const q = new URLSearchParams(location.search);
    const id = q.get('s');
    const params = Object.fromEntries([...q.entries()].filter(([k]) => k !== 's'));
    // Back and forward restore the scroll position; every other arrival is a
    // fresh one and starts at the top.
    paint(routes.has(id) && screenAllowed(id) ? id : fallbackId, params, true);
  });
  const q = new URLSearchParams(location.search);
  const id = q.get('s');
  const params = Object.fromEntries([...q.entries()].filter(([k]) => k !== 's'));
  paint(routes.has(id) && screenAllowed(id) ? id : fallbackId, params);
}
