/**
 * All app state in one place, persisted to localStorage.
 *
 * There are no accounts. The floor says so explicitly, and it is the right call:
 * the walkthrough's whole argument is that the first scan has to happen before
 * anything is asked of anyone.
 */

import { STANDARD_PERCENT_CHOICES, rangePatch, unitPatch, migrateLines } from './lib/ranges.js';
import { findCountry, findRegion } from './lib/countries.js';

const KEY = 'shin.v1';

/**
 * How long a removed scan or unwatched item is recoverable (OLMA audit row 75,
 * screen 34). Thirty days, stated on the screen itself, never silent.
 */
const REMOVE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const EMPTY = {
  /** Stage 03: the only setup question that survives, and it is skippable. */
  city: null,
  seenIntro: false,
  /**
   * Which Pexi the user picked. Null means setup has not run, which is the only
   * thing standing between a cold start and the camera. Decision 2026-09-03: the
   * attitude is the user's choice, not ours, and it changes the words around a
   * number without ever changing the number.
   */
  personality: null,
  /**
   * The user's two lines, in percent, asked on the setup screen and changeable
   * on the You page. Added 2026-09-14 on the founder's ask: how far below the
   * middle of what was found is worth it, and how far above is past what they
   * will pay.
   *
   * THEY ARE THE USER'S, NOT PEXI'S, and that distinction is the whole reason
   * they exist as stored settings rather than as constants. The price line's
   * three zones are named after these numbers ("under your line", "in the
   * middle", "over your line"), which is what keeps those words a statement
   * about a boundary the user set instead of a grading of the price. A hard
   * rule 2 problem (Competition Act s.74.01(1)(b)) is solved here, in the data
   * model, rather than in a renderer that has to remember to be careful.
   *
   * UNSET (null) UNTIL THE SHOPPER CHOOSES (D10, 2026-10-06). The defaults are
   * his 2026-09-17 setup numbers, great 30% under, good 20% under, bad 20% over,
   * and they live in ONE place, lib/ranges.js `DEFAULT_PERCENTS`; `rangesOf`
   * reads them when a key here is null, and a request sends nothing for an
   * unset key, so the server applies its own twin of the same three numbers.
   * Storing a copy here is what once made the client read 20/10/10 while the
   * bell drew 30/20/20.
   */
  lineUnderPct: null,
  lineOverPct: null,
  /**
   * The rest of the user's price ranges (2026-09-19, his good, bad and GREAT
   * ranges, "crucial and non negotiable"). `lineUnderPct` above is the GOOD
   * range and `lineOverPct` the BAD one; this is the deeper GREAT one, and the
   * unit they are in. `lineUnit` is his Percentage (%) or Dollar Amount ($)
   * choice; `lineAmounts` holds the dollar numbers apart from the percents, so
   * flipping the unit never overwrites the other set. What each means, the
   * choices and the defaults are in lib/ranges.js. Unmeasured starting points.
   */
  lineGreatPct: null,
  /** True once the shopper has set any percent range themselves (`rangePatch`). The migration reads it. */
  linesSet: false,
  lineUnit: 'percent',
  lineAmounts: {},
  /**
   * How aggressive the user wants deal alerts (his W14: Conservative 30%+,
   * Recommended 20%+, Aggressive 10%+). A stored setting only. There is no alert
   * system yet, so nothing reads it; `alertMinPct` is the number his option names.
   */
  alertStyle: null,
  alertMinPct: null,
  /**
   * The torch setting (item 11, 2026-09-17): 'auto' lights the shelf itself once
   * the frame is darker than `torchThreshold`; 'off' never does and the camera
   * says on screen when it is too dark. The threshold is a mean luminance on a
   * 0 to 255 scale and starts at Pexi's own default (src/eye/torch.ts,
   * DEFAULT_TORCH_THRESHOLD), so a user who never opens the setting gets the
   * behaviour the app already had. Default 'off' since 2026-11-10 (build 6 flashed on a phone): the
   * torch button is the control, and auto is something the shopper turns on in You.
   */
  torchMode: 'off',
  torchThreshold: 52,
  /** Stage 07: save and watch is the primary action, so this is the real state. */
  watchlist: [],
  /** Every verdict ever shown, which is what stage 12 reads back. */
  history: [],
  /**
   * Stage 06b: corrections the user made, and the outbound queue for them.
   *
   * These are no longer collected and dropped. Each entry carries a `clientId`
   * and a `sentAt`, and `pendingCorrections()` is what has not reached the
   * server yet. Once a correction lands there, the spine reads it back as a
   * price point, so the next verdict on the same product is computed with it.
   *
   * The local copy is kept after sending rather than deleted. It is what the
   * app can show the person about their own contributions without a round trip,
   * and it is the only record if the server ever loses one.
   */
  corrections: [],
  /** Stage 11: fake price drops the demo can fire, so the loop can be seen. */
  drops: [],
  scanCount: 0,
  shareCount: 0,
  /**
   * ISO timestamps of the times Pexi has spoken without being asked.
   * AVATAR.md section 3's interruption budget, made real. Pruned to the last
   * day on every read, so this never grows.
   */
  interruptions: [],
  /** Stage 09: the paywall arrives after value, never before. */
  proUntil: null,
  /**
   * OLMA audit rows 9, 10, 78: the market a verdict is judged against. Changes
   * nothing in the engine today (build pass 2026-09-04); it is the basis line
   * every verdict names, so it is stored and read by `market()` for the camera
   * side to pick up later. Empty until the user chooses one: Pexi is global (Jamin,
   * 2026-09-17 walkthrough), so nothing assumes a country. An empty market is sent
   * to Gemini as "unknown" (lib/scan-body.js sends only what the user chose).
   */
  market: { country: '', currency: '', code: '', region: '' },
  /**
   * OLMA audit row 75, screen 34: a deleted scan or an unwatched item, kept
   * thirty days and restorable in one tap. `kind` is `'scan'` (from `history`)
   * or `'watch'` (from `watchlist`), so restore knows which list to put it back
   * in without guessing from shape.
   */
  removed: [],
  /**
   * OLMA audit row 83: buzz-on-verdicts, a You-page toggle. Default on. "On"
   * is anything that is not literally `false`, so the camera loop (which reads
   * this raw, `store.get().buzz !== false`) and an older stored state with no
   * opinion on the field both read as on.
   */
  buzz: true,
  /**
   * Item 6: photos and location, both off until answered.
   *
   * REVERSED 2026-09-28, D-148, ruled the same day. From 2026-09-19 to that
   * ruling photos defaulted ON here (the founder's 2026-09-14 "build
   * everything for collecting EVERYTHING", read for photos only), which was
   * the wrong side of the standing ruling "Location and photo consent default
   * off until answered": it meant a fresh install streamed shelf crops
   * (`camera.js` `startShelf`) before anybody had been asked anything. This
   * is the client's cached copy of `app/src/consent.ts`'s own `DEFAULT_CONSENT`
   * for a device with no row, painted on the consent screen before any
   * network round trip and read by `api.js` between round trips; the
   * server's own default is what actually governs what gets kept, and stays
   * in sync with this one by construction (both changed together, same day,
   * same reason).
   *
   * `updatedAt` is the timestamp item 6c asks for ("store each choice per
   * device with a timestamp"); it is null until the person actually acts on
   * the consent screen, so a screen can tell "never touched, running on the
   * default" from "touched and left this way", which the switches still let
   * anyone turn on.
   */
  consent: { photos: false, location: false, updatedAt: null },
  /**
   * Whether the first-launch consent screen (item 6b) has been shown and
   * acted on. Separate from `seenIntro`: the attitude picker and the consent
   * screen are two different questions, asked once each, and folding them
   * into one flag would mean an app updated mid-flow could not tell which one
   * a half-finished first launch actually reached.
   */
  consentSeen: false,
  /* The first-run answers (screens/agree.js): { at, version, claude }. Null until given. */
  agreement: null,
  /**
   * Whether the camera-and-location permission screen (screens/permissions.js)
   * has been shown and left. Its own flag for the same reason `consentSeen` is
   * not folded into `seenIntro`: it is a third question, asked once, and while
   * the welcome flow is on it is asked inside that flow instead, so an install
   * can genuinely have answered one and not the other.
   */
  permissionsSeen: false,
  /**
   * Item 8: the thumbs ratings this device has actually sent, keyed by scan
   * id so a repeat tap on the same verdict overwrites rather than piling up,
   * and so item 8d's rated-count row has something of its own to count that
   * survives a reload (the on-screen thumb state does not; it is a class on a
   * DOM node that goes away the moment the sheet does).
   */
  ratings: [],
  /**
   * The shops this person has confirmed they were standing in, and which one
   * they confirmed last in each coarse cell. 2026-09-13, asked for in these
   * words: "instead of them having to input the store they're in multiple
   * times... Pexi must be able to identify the pattern of where the user
   * often goes."
   *
   * THIS LIVES HERE AND NOWHERE ELSE, and that is the decision rather than an
   * implementation detail. A record of which shops a named person visits and
   * how often is a record of their week; `app/src/stores.ts` says so in its
   * own header ("a kilometre square plus a repeated visit is a home or a
   * workplace"). So the pattern is learned on the phone, read only by the
   * phone, and there is no server table for it and no field on the wire that
   * carries it. What reaches the server is what already did: the one shop
   * attached to the one price, which the shopper confirmed by tapping it.
   *
   *   known       [{ id, name, hint, count, at }] -- the shops confirmed, and
   *               how often. `count` is the whole of "where they often go".
   *   lastByCell  { [cell]: shopId } -- the shop last confirmed in each cell,
   *               which is what makes the second visit to a shop cost no taps.
   *
   * Both are bounded (see SHOPS_KEPT / CELLS_KEPT), because one entry per cell
   * anybody has ever stood in is a leak with a nice name.
   */
  shops: { known: [], lastByCell: {} },
  /**
   * The names this shopper gave to barcodes the catalogue does not hold (N08),
   * `{ [barcode]: { name, at } }`, so scanning the same code again answers by
   * that name instead of asking for it a second time. Local to the device and
   * bounded (NAMED_KEPT).
   */
  named: {},
};

/** How many named barcodes the device remembers. */
const NAMED_KEPT = 100;

/** How many confirmed shops and how many cells the device remembers. */
const SHOPS_KEPT = 60;
const CELLS_KEPT = 60;

/** A stable id, so a history entry can be found again after a re-render. */
function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Brings an older localStorage shape up to the current one without throwing.
 * Every field gets a safe default rather than trusting what was there:
 * `history` entries from before this pass have no `id`, `removed` may not
 * exist at all, and `market` may be missing or malformed.
 */
function migrate(s) {
  /* 2026-11-27: an entry that is not an object carries nothing to show and is dropped here. Kept, a null in
     `removed` threw in purgeExpired and the whole save read as corrupt; a null in `watchlist` threw on Save. */
  const entries = (list) => (Array.isArray(list) ? list.filter((e) => e && typeof e === 'object' && !Array.isArray(e)) : []);
  const history = entries(s.history).map((h) => (typeof h.id === 'string' ? h : { ...h, id: newId() }));
  /* One row per item (2026-12-27): an item removed, saved again and then restored used to be here twice. The first is the newer save. */
  const held = new Set();
  const watchlist = entries(s.watchlist).filter((w) => w.id === undefined || (!held.has(w.id) && held.add(w.id)));
  const removed = entries(s.removed);
  const market = s.market && typeof s.market === 'object'
    && typeof s.market.country === 'string' && typeof s.market.currency === 'string'
    ? s.market
    : { ...EMPTY.market };
  /** A state saved before this pass has no `buzz` at all; that reads as on. */
  const buzz = s.buzz !== false;
  /**
   * A state saved before item 6 has no `consent` at all, or a malformed one;
   * both read as `EMPTY.consent`, the off default (his ruling 2026-09-14), rather than as
   * an explicit off -- a device that never actually recorded a choice runs on
   * the default, same as a device that has never called `/api/consent`. A
   * device that DID record a choice (its `consent` object has a real
   * `updatedAt`) keeps exactly what it recorded, on or off, regardless of
   * where the default sits today.
   */
  /* D-148 (2026-09-28): photos default OFF again (app/src/consent.ts
     DEFAULT_CONSENT), reversing the 2026-09-19 to 2026-09-28 window where this
     read TRUE. A saved object with no `updatedAt` never recorded a choice, so
     it reads as whatever the CURRENT default is, never the stored value taken
     as a decision -- which is exactly why an old on-by-default install now
     reads as off rather than being credited with a yes nobody gave. One with
     a real `updatedAt` keeps exactly what the person recorded, either way. */
  const consent = s.consent && typeof s.consent === 'object'
    ? {
        photos: s.consent.updatedAt ? s.consent.photos === true : EMPTY.consent.photos,
        location: s.consent.location === true,
        updatedAt: s.consent.updatedAt ?? null,
      }
    : { ...EMPTY.consent };
  const consentSeen = s.consentSeen === true;
  const permissionsSeen = s.permissionsSeen === true;
  const ratings = entries(s.ratings);
  const corrections = entries(s.corrections); // one that was not an object threw at every start, so no waiting price was ever sent (D-408)
  /* A state saved before the shop shortlist has no `shops` at all. Both halves
     are rebuilt defensively rather than trusted: this blob is on a device and
     a half-written one must not take the pad down. */
  const shops = {
    known: Array.isArray(s.shops?.known)
      ? s.shops.known
        .filter((k) => k && typeof k.id === 'string' && typeof k.name === 'string')
        .map((k) => ({
          id: k.id,
          name: k.name,
          hint: typeof k.hint === 'string' ? k.hint : '',
          count: Number.isFinite(k.count) && k.count > 0 ? Math.floor(k.count) : 1,
          at: typeof k.at === 'string' ? k.at : null,
        }))
      : [],
    lastByCell: s.shops?.lastByCell && typeof s.shops.lastByCell === 'object' && !Array.isArray(s.shops.lastByCell)
      ? s.shops.lastByCell
      : {},
  };
  return { ...migrateLines(s), history, watchlist, removed, market, buzz, consent, consentSeen, permissionsSeen, ratings, corrections, shops };
}

/** Drops anything removed more than thirty days ago. Never throws, never loses anything early. */
function purgeExpired(s) {
  const cutoff = Date.now() - REMOVE_RETENTION_MS;
  const removed = s.removed.filter((r) => {
    const at = Date.parse(r.removedAt);
    return !Number.isFinite(at) || at > cutoff;
  });
  return removed.length === s.removed.length ? s : { ...s, removed };
}

/**
 * Why the last read came back empty, or null if it did not fail.
 *
 * `load()` used to collapse two situations that are not the same thing: a
 * person who has saved nothing yet, and a person whose saved things could not
 * be read. Both produced EMPTY, so every list screen drew its empty state --
 * "Nothing saved yet" over somebody's actual watchlist -- and the error branch
 * those screens grew on 2026-09-06 could never fire, because nothing told them.
 *
 *   'corrupt'  the stored JSON did not parse
 *   'blocked'  localStorage threw on read (private window, site data blocked)
 */
let fault = null;

/** @returns {null | 'corrupt' | 'blocked'} */
export function loadFault() {
  return fault;
}

/**
 * Reads storage again and re-derives the fault, for a "Try again" that means
 * it.
 *
 * `fault` was set once, by the `load()` at import, and never re-evaluated;
 * there was no way to ask storage a second time. The three list screens'
 * retry buttons set their phase to ready and repainted, and `get()` handed
 * back the same EMPTY it had before, so a private window or a corrupt blob
 * went from an honest error state to "Nothing saved yet" over the person's
 * actual data -- the exact outcome the error state exists to prevent. A retry
 * that cannot succeed can only mislead.
 *
 * Returns the fault after the attempt, so a caller can re-seed its phase from
 * the answer rather than from hope.
 */
export function reload() {
  fault = null;
  state = load();
  return fault;
}

function load() {
  let raw;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    fault = 'blocked';
    return { ...EMPTY };
  }
  if (!raw) return { ...EMPTY };
  try {
    return purgeExpired(migrate({ ...EMPTY, ...JSON.parse(raw) }));
  } catch {
    fault = 'corrupt';
    /*
     * Keep the unreadable blob before anything overwrites it. The next
     * `update()` persists this EMPTY state straight over it, so without this
     * line a single bad byte costs a person their whole watchlist and scan
     * history permanently -- and this data has the same property the
     * corrections database does: nothing can rebuild it.
     */
    try { localStorage.setItem(`${KEY}.unreadable`, raw); } catch { /* nothing more to try */ }
    return { ...EMPTY };
  }
}

let state = load();
const listeners = new Set();

/**
 * The state with less in it, for a phone whose storage is full (2026-12-26): the little photos of old rows go first,
 * then all of them, then the oldest of Recently removed. No scan, saved item, Bought mark or setting is ever dropped.
 */
export function lighter(s, step) {
  const plain = (rows, keep) => (rows ?? []).map((r, i) => (i < keep || !r?.thumb ? r : { ...r, thumb: null }));
  const keep = step === 0 ? 20 : 0;
  return {
    ...s,
    history: plain(s.history, keep),
    watchlist: plain(s.watchlist, step === 0 ? 100 : 0),
    removed: plain(step < 2 ? s.removed : (s.removed ?? []).slice(0, 20), 0),
  };
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return;
  } catch (err) {
    // A private window with storage blocked still has to work. Losing the
    // watchlist is survivable; refusing to run is not.
    if (err?.name !== 'QuotaExceededError') return;
  }
  /* Full: every save after this one was lost at the next launch, with nothing said. Made lighter until it fits. */
  for (let step = 0; step < 3; step += 1) {
    const less = lighter(state, step);
    try {
      localStorage.setItem(KEY, JSON.stringify(less));
      state = less;
      return;
    } catch { /* still too big: the next step takes more away */ }
  }
  console.error('the phone has no room left: this change is kept only until Pexi is closed');
}

/**
 * The percentages offered for `lineUnderPct` and `lineOverPct`.
 *
 * Here rather than on a screen because two screens ask for them (setup asks
 * once, You changes them afterwards) and a second copy of this array is a
 * second copy that goes stale. Four buttons rather than a slider or a number
 * pad: a slider at 390 px is a control nobody lands the value they meant on,
 * and a pad asks a person in an aisle to invent a figure. 10 sits second so
 * the default is not at the end of the row, where it would read as a floor.
 */
export const LINE_CHOICES = [...STANDARD_PERCENT_CHOICES];

/**
 * The torch slider's range and its starting point (item 11). These three are
 * the same numbers as TORCH_THRESHOLD_MIN, TORCH_THRESHOLD_MAX and
 * DEFAULT_TORCH_THRESHOLD in src/eye/torch.ts, which the browser cannot import
 * without loading the whole eye; test/torch-setting.test.mjs pins the two
 * copies equal, so they cannot drift.
 */
export const TORCH_RANGE = { min: 10, max: 120, start: 52 };

export function get() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function update(patch) {
  state = typeof patch === 'function' ? patch(state) : { ...state, ...patch };
  persist();
  for (const fn of listeners) fn(state);
}

/** The user sets one of their three ranges (kind: 'great' | 'good' | 'bad') in the current unit. */
export function setRange(kind, value) {
  update(rangePatch(state, kind, value));
}

/** The Percentage (%) or Dollar Amount ($) toggle. */
export function setRangeUnit(unit) {
  update(unitPatch(unit));
}

export function reset() {
  state = { ...EMPTY };
  // The session half of the interruption budget lives in memory rather than in
  // state, so wiping state would otherwise leave it standing and a reset user
  // would start their next session already out of unprompted lines.
  resetSessionInterruptions();
  persist();
  for (const fn of listeners) fn(state);
}

/**
 * A verdict the user has seen. Kept whole, so nothing has to be recomputed and
 * so a past-scans row can never show a different verdict than the one the
 * sheet gave at the moment it happened (the exact OLMA contradiction in audit
 * row 70). The tier lives inside `result` and travels with it; nothing here
 * re-derives it.
 */
export function recordVerdict(result, query, extra = null) {
  const id = newId();
  update((s) => ({
    ...s,
    scanCount: s.scanCount + 1,
    history: capHistory([{ id, at: new Date().toISOString(), result, query, ...(extra ?? {}) }, ...s.history]),
  }));
  return id;
}

/**
 * Corrects fields on a row already in history, by its id: the shopper typed a
 * price on the sheet after the answer landed, so the row must say what the
 * sheet says now (D07). Shallow-merges `patch` into the row; `result` and
 * `answer` are replaced whole. A row that has gone (removed, or past the
 * hundred cap) is left alone and nothing is written.
 */
/**
 * The newest hundred rows, plus up to 400 older rows the shopper marked Bought (2026-11-22, Progress):
 * a purchase is the shopper's own record of money spent, and dropping it at the hundred cap would
 * make their Progress total shrink for no reason they could see.
 */
export function capHistory(rows) {
  return [...rows.slice(0, 100), ...rows.slice(100).filter((h) => h?.bought === true).slice(0, 400)];
}

/**
 * Progress (2026-11-22): the shopper marks a scan Bought, or unmarks it. Saved on the row, with when,
 * so the chart can place it. A row that has gone is left alone.
 */
export function setBought(id, on) {
  patchHistory(id, on ? { bought: true, boughtAt: new Date().toISOString() } : { bought: false, boughtAt: null });
}

export function patchHistory(id, patch) {
  if (!id || !state.history.some((h) => h.id === id)) return;
  update((s) => ({
    ...s,
    history: s.history.map((h) => (h.id === id ? { ...h, ...patch, query: patch.query ? { ...h.query, ...patch.query } : h.query } : h)),
  }));
}

export function isWatched(id) {
  return state.watchlist.some((w) => w.id === id);
}

/**
 * Adds a watch, or removes one. A removal never just disappears: it moves to
 * `removed` (OLMA audit row 75), because it is exactly the "unwatched item"
 * requirement 2 names, whether the tap came from the verdict sheet or from the
 * watchlist page itself.
 */
export function toggleWatch(entry) {
  update((s) => {
    const existing = s.watchlist.find((w) => w.id === entry.id);
    if (existing) {
      return {
        ...s,
        watchlist: s.watchlist.filter((w) => w.id !== entry.id),
        removed: [
          { ...existing, kind: 'watch', removedAt: new Date().toISOString() },
          ...s.removed,
        ].slice(0, 200),
      };
    }
    return {
      ...s,
      watchlist: [{ ...entry, savedAt: new Date().toISOString() }, ...s.watchlist],
      // Saved again: it is not a removed item any more, and a Restore must not put a second one in Saved.
      removed: s.removed.filter((r) => !(r.kind === 'watch' && r.id === entry.id)),
    };
  });
}

/** Deletes a past scan. Same recovery rule as unwatching: it moves, it does not vanish. */
export function removeScan(id) {
  update((s) => {
    const entry = s.history.find((h) => h.id === id);
    if (!entry) return s;
    return {
      ...s,
      history: s.history.filter((h) => h.id !== id),
      removed: [
        { ...entry, kind: 'scan', removedAt: new Date().toISOString() },
        ...s.removed,
      ].slice(0, 200),
    };
  });
}

/** Puts a removed scan or watch back where it came from, in one tap. */
export function restoreRemoved(kind, id) {
  update((s) => {
    const entry = s.removed.find((r) => r.kind === kind && r.id === id);
    if (!entry) return s;
    const { kind: _kind, removedAt: _removedAt, ...clean } = entry;
    const removed = s.removed.filter((r) => !(r.kind === kind && r.id === id));
    /* Build 7 R-96: the list is newest-SAVED first, so an old item that comes back goes where its own
       date puts it, not on top. A stored item with no readable date throws and names itself: placing it
       by guess would be the silent failure. */
    if (s[kind === 'watch' ? 'watchlist' : 'history'].some((x) => x.id === id)) return { ...s, removed }; // already back: never twice
    if (kind === 'watch') return { ...s, removed, watchlist: insertNewestFirst(s.watchlist, clean, 'savedAt', id) };
    return { ...s, removed, history: insertNewestFirst(s.history, clean, 'at', id) };
  });
}

function insertNewestFirst(list, item, field, id) {
  const when = Date.parse(item[field]);
  if (!Number.isFinite(when)) throw new Error(`store.restoreRemoved: item "${id}" has no readable ${field}, so its place in the list cannot be known`);
  const at = list.findIndex((x) => !(Date.parse(x[field]) > when));
  return at === -1 ? [...list, item] : [...list.slice(0, at), item, ...list.slice(at)];
}

/** The second tap: gone for good. No dialog, this function is the confirmation. */
export function permanentlyRemove(kind, id) {
  update((s) => ({ ...s, removed: s.removed.filter((r) => !(r.kind === kind && r.id === id)) }));
}

/** Called by the recently-removed screen on open, so the thirty-day window is enforced on view, not only on load. */
export function purgeRemoved() {
  update((s) => purgeExpired(s));
}

/** How many days of the thirty-day recovery window are left, floored, never negative. */
export function daysLeft(removedAtIso) {
  const at = Date.parse(removedAtIso);
  if (!Number.isFinite(at)) return 0;
  const left = REMOVE_RETENTION_MS - (Date.now() - at);
  return Math.max(0, Math.ceil(left / (24 * 60 * 60 * 1000)));
}

/**
 * The market a verdict is judged against (OLMA audit rows 9, 10, 78). Read by
 * the You page and, later, by the engine side; changes nothing in the engine
 * today.
 */
export function market() {
  const held = state.market ?? EMPTY.market;
  /* A pinned market wins (FLAGS.market off, docs/mvp-plan.md: Canada, where
     the testers are). A region already picked inside the pinned country is
     kept; any other stored country is left untouched in the store, so
     switching the flag back on restores it. */
  if (marketPin) return { ...marketPin, region: held.code === marketPin.code ? (held.region ?? '') : '' };
  return held;
}

/**
 * The market this build is pinned to, or null for "the person's choice". Set
 * once at boot by flags-boot.js from FLAGS.market; nothing else sets it.
 */
let marketPin = null;

/** Pins the market to one country by ISO code ('CA'), or unpins it with null. */
export function pinMarket(code) {
  const found = code ? findCountry(code) : null;
  marketPin = found ? Object.freeze({ country: found.en, currency: found.currency, code: found.code, region: '' }) : null;
}

/** Whether the market is pinned, which is when the You screen offers no picker row. */
export function marketPinned() {
  return marketPin !== null;
}

/**
 * Picks the country. `country` is the English name from `lib/countries.js` (the
 * stored value is the same string on every phone and in every language),
 * `currency` its ISO 4217 code, `code` its ISO 3166 code, which is looked up
 * when a caller gives only the name. Picking a country clears the region
 * unless it is the same country: a province of Canada is not a region of France.
 */
export function setMarket(country, currency, code = '') {
  const found = findCountry(code) ?? findCountry(country);
  update((s) => {
    const same = (s.market?.country ?? '') === country;
    return {
      ...s,
      market: { country, currency, code: found?.code ?? '', region: same ? (s.market?.region ?? '') : '' },
    };
  });
}

/**
 * The region inside the chosen country (province, state), stored as its English
 * name, or '' for "not chosen". A name the table does not know for this country
 * is refused rather than stored: an unknown region stays unknown.
 */
export function setRegion(region) {
  update((s) => {
    const m = s.market ?? EMPTY.market;
    const found = m.code || m.country ? findRegion(findCountry(m.code || m.country)?.code, region) : null;
    return { ...s, market: { ...m, region: found ? found.en : '' } };
  });
}

/**
 * The weekly line (GAMIFICATION.md mechanic M16): what the person's own record
 * says, nothing projected, nothing ranked, no dollar figure. "Callable" means
 * the scan produced a verdict rather than a refusal; that is the only sense in
 * which Pexi "could call" a price.
 */
export function weeklyStats() {
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recent = state.history.filter((h) => {
    const at = Date.parse(h.at);
    return Number.isFinite(at) && at >= cutoff;
  });
  // A Gemini answer counts when it had something to show: `answered` was
  // written onto the row's query when the answer landed, so this never opens
  // the answer itself.
  const callable = recent.filter((h) => h.result?.kind === 'verdict' || (h.result?.kind === 'gemini' && h.query?.answered === true)).length;
  return { scanned: recent.length, callable };
}

export function isPro() {
  return state.proUntil !== null && Date.parse(state.proUntil) > Date.now();
}

/**
 * Whether the user's own record has a good-tier verdict in the last seven
 * days (You page header, proud state). Read from `history` alone, the same
 * seven-day window `weeklyStats` uses: never a projected or invented figure.
 */
export function goodFindThisWeek() {
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  return state.history.some((h) => {
    const at = Date.parse(h.at);
    // A Gemini answer whose shelf price landed under the user's own line is a
    // good find too; `zone` is Gemini's code, copied onto the row, never made here.
    return Number.isFinite(at) && at >= cutoff && (h.result?.tier === 'good' || h.query?.zone === 'under_your_line');
  });
}

/* ------------------------------------------------ the shops on this phone --- */

/**
 * Every shop this device has confirmed, most-confirmed first.
 *
 * Read by `shops.js` to order the shortlist and by nothing else. Never sent
 * anywhere: see the `shops` field's own note above for why that is a decision
 * and not an omission.
 */
export function knownShops() {
  return (state.shops?.known ?? []).slice().sort((a, b) => b.count - a.count);
}

/** A barcode in the one shape names are keyed by: digits only, leading zeros dropped. */
const codeKey = (code) => String(code ?? '').replace(/\D/g, '').replace(/^0+/, '');

/** The shopper named an unknown barcode; remember it (N08). */
export function rememberName(code, name) {
  const key = codeKey(code);
  const text = typeof name === 'string' ? name.trim().slice(0, 120) : '';
  if (key === '' || text === '') return;
  update((s) => {
    const pairs = Object.entries(s.named ?? {}).filter(([k]) => k !== key);
    pairs.push([key, { name: text, at: new Date().toISOString() }]);
    return { ...s, named: Object.fromEntries(pairs.slice(-NAMED_KEPT)) };
  });
}

/**
 * A name that found no price is not kept for any barcode (2026-12-26): a slip like "asdf" used to answer for that
 * barcode on every later scan, with no way to be asked again.
 */
export function forgetName(name) {
  const text = typeof name === 'string' ? name.trim().slice(0, 120) : '';
  const pairs = Object.entries(state.named ?? {});
  const kept = pairs.filter(([, v]) => v?.name !== text);
  if (kept.length !== pairs.length) update((s) => ({ ...s, named: Object.fromEntries(kept) }));
}

/** The name this shopper gave a barcode, or null. */
export function nameOfCode(code) {
  const key = codeKey(code);
  return key === '' ? null : (state.named?.[key]?.name ?? null);
}

/** The id of the shop last confirmed in this cell, or null. */
export function lastShopIn(cell) {
  if (typeof cell !== 'string' || cell === '') return null;
  return state.shops?.lastByCell?.[cell] ?? null;
}

/**
 * The shopper tapped a shop and said they are in it.
 *
 * Two writes, and they answer the two halves of the ask separately: the count
 * goes up (which shops they often go to, everywhere) and the cell's last shop
 * is set (which shop is right HERE, so the next visit costs no taps).
 *
 * `cell` may be null -- a shop can be confirmed with location off if it ever
 * got onto the screen some other way -- and then only the count moves. A null
 * key in `lastByCell` would be a bucket every cell-less confirmation shared,
 * which is worse than not recording it.
 */
export function confirmShop(cell, shop) {
  if (!shop || typeof shop.id !== 'string' || shop.id === '') return null;
  const entry = {
    id: shop.id,
    name: typeof shop.name === 'string' ? shop.name.trim() : '',
    hint: typeof shop.hint === 'string' ? shop.hint : '',
  };
  if (entry.name === '') return null;
  update((s) => {
    const before = s.shops?.known ?? [];
    const seen = before.find((k) => k.id === entry.id);
    const known = [
      { ...entry, count: (seen?.count ?? 0) + 1, at: new Date().toISOString() },
      ...before.filter((k) => k.id !== entry.id),
    ].slice(0, SHOPS_KEPT);

    let lastByCell = s.shops?.lastByCell ?? {};
    if (typeof cell === 'string' && cell !== '') {
      // Newest key last-written wins and the oldest is dropped first; object
      // key order is insertion order, so re-inserting is how a cell stays fresh.
      const pairs = Object.entries(lastByCell).filter(([c]) => c !== cell);
      pairs.push([cell, entry.id]);
      lastByCell = Object.fromEntries(pairs.slice(-CELLS_KEPT));
    }
    return { ...s, shops: { known, lastByCell } };
  });
  return entry;
}

/**
 * Forgets every shop and every cell. The withdrawal half: turning location
 * consent off must not leave a map of somebody's week behind on the device,
 * and `reset()` is not the only way a person says stop.
 */
export function forgetShops() {
  update((s) => ({ ...s, shops: { known: [], lastByCell: {} } }));
}

/* --------------------------------------------- the interruption budget ---- */

/**
 * AVATAR.md section 3 caps what Pexi may say when the user did not act:
 * **two per session, four per day, and zero notifications in v1.** The file is
 * explicit that "no third source may be added without a row in this table".
 *
 * Until now that cap was not enforced anywhere. It was satisfied by accident:
 * the two unprompted sources that exist, the aim-hint escalation and the
 * second-visit callback, each carried a one-shot boolean in the camera screen,
 * so a session could not exceed two because there were only two flags. Nothing
 * counted a day at all, and nothing would have stopped a third source being
 * added and quietly breaking a contract nobody could see.
 *
 * The distinction the budget rests on is AVATAR.md's own: an appearance is
 * **reactive** if it lands within two seconds of the user's own act on the same
 * surface, and reactive appearances are unbudgeted, because capping the answer
 * to a question the user just asked would make the product worse at the only
 * thing it does. Only unprompted appearances come through here.
 */
const UNPROMPTED_PER_SESSION = 2;
const UNPROMPTED_PER_DAY = 4;

/* Session, not day: a reload is a new session by design. The day count is
   persisted; this one deliberately is not. */
let interruptionsThisSession = 0;

function interruptionsToday() {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return (state.interruptions ?? []).filter((iso) => {
    const at = Date.parse(iso);
    return Number.isFinite(at) && at >= cutoff;
  });
}

/**
 * Whether Pexi may speak unprompted right now. A screen asks before it speaks,
 * and stays silent if the answer is no. It never queues the line for later:
 * the moment an unprompted line was for does not come back.
 */
export function canInterrupt() {
  return interruptionsThisSession < UNPROMPTED_PER_SESSION
    && interruptionsToday().length < UNPROMPTED_PER_DAY;
}

/**
 * Record that Pexi spoke unprompted. Called only after the line actually went
 * on screen, never at the point it was considered, or a line that was decided
 * against would still spend the budget.
 */
export function recordInterruption() {
  /* R-74, loud: past the cap a caller skipped canInterrupt(), and counting on would let the budget
     go negative while the line it paid for had already spoken. */
  if (!canInterrupt()) {
    throw new Error('recordInterruption: the unprompted-line budget is already spent; ask canInterrupt() before Pexi speaks');
  }
  interruptionsThisSession += 1;
  update((s) => ({ ...s, interruptions: [...interruptionsToday(), new Date().toISOString()] }));
}

/**
 * Clears the session half only. `reset()` calls it, because a user wiping
 * their data should not carry a spent session budget into the next one.
 */
export function resetSessionInterruptions() {
  interruptionsThisSession = 0;
}

/** For the record and for tests: what is left of each cap. */
export function interruptionBudget() {
  return {
    session: UNPROMPTED_PER_SESSION - interruptionsThisSession,
    day: UNPROMPTED_PER_DAY - interruptionsToday().length,
  };
}

/**
 * OLMA audit row 83: buzz-on-verdicts, a You-page toggle. `buzzOn()` and
 * `setBuzz()` are the accessor pair for a screen that wants the on/off state
 * without reaching into `get().buzz` directly; the camera loop reads the raw
 * field itself (`store.get().buzz !== false`), which stays equivalent to
 * `buzzOn()` by construction.
 */
export function buzzOn() {
  return state.buzz !== false;
}

export function setBuzz(on) {
  update({ buzz: !!on });
}

/* --------------------------------------------------------------- consent --- */

/** The current consent flags. Never mutated in place; every reader gets the object `update()` last persisted. */
export function consent() {
  return state.consent ?? EMPTY.consent;
}

/**
 * Writes one or both flags, always with a fresh timestamp (item 6c: "store
 * each choice per device with a timestamp"). `patch` is `{ photos? }`,
 * `{ location? }`, or both; a field left out keeps its current value, so the
 * consent screen's two independent toggles and the You screen's withdrawal
 * toggles can both call this with only the one flag they changed.
 */
export function setConsent(patch) {
  update((s) => ({
    ...s,
    consent: {
      photos: patch.photos !== undefined ? !!patch.photos : (s.consent?.photos ?? false),
      location: patch.location !== undefined ? !!patch.location : (s.consent?.location ?? true),
      updatedAt: new Date().toISOString(),
    },
  }));
  return state.consent;
}

export function consentSeen() {
  return state.consentSeen === true;
}

export function setConsentSeen() {
  update({ consentSeen: true });
}

export function permissionsSeen() {
  return state.permissionsSeen === true;
}

export function setPermissionsSeen() {
  update({ permissionsSeen: true });
}

/* --------------------------------------------------------------- ratings --- */

/**
 * Item 8: records (or overwrites) this device's rating for one scan. Keyed by
 * `scanId`, so a changed mind before the four-second undo window closes, or a
 * second look at the same past scan, replaces the earlier entry rather than
 * counting the same scan twice in `ratedCounts()`.
 */
export function recordRating({ scanId, rating, reason }) {
  if (scanId === null || scanId === undefined) return null;
  const entry = { scanId, rating, reason: reason ?? null, at: new Date().toISOString() };
  update((s) => ({
    ...s,
    ratings: [entry, ...s.ratings.filter((r) => r.scanId !== scanId)],
  }));
  return entry;
}

/** The undo: removes this device's rating for a scan entirely, local half of item 8's undo. */
export function deleteRating(scanId) {
  update((s) => ({ ...s, ratings: s.ratings.filter((r) => r.scanId !== scanId) }));
}

export function ratingFor(scanId) {
  return state.ratings.find((r) => r.scanId === scanId) ?? null;
}

/** Item 8d: the You screen's rated counts, this device's own record, nothing projected. */
export function ratedCounts() {
  const up = state.ratings.filter((r) => r.rating === 'up').length;
  const down = state.ratings.filter((r) => r.rating === 'down').length;
  return { up, down, total: up + down };
}

/* ---------------------------------------------------------------------------
 * Corrections, and the queue that gets them to the server.
 *
 * WHY THERE IS A QUEUE AT ALL. The place a correction is typed is the place the
 * signal is worst: a supermarket aisle, often a basement one. A correction that
 * only exists if the POST happens to succeed is a correction lost exactly when
 * the person went to the trouble of typing it. So the write is local and
 * immediate, the send is a separate thing that can fail and be retried, and the
 * screen never waits on the network to say thank you.
 *
 * THIS SHAPE IS THE ONE A PHONE APP RE-IMPLEMENTS. When this becomes an iOS and
 * Android app, `localStorage` is replaced by whatever that platform stores with,
 * and nothing else here changes: the same fields, the same client-generated id,
 * the same three outcomes in `api.js`'s `sendCorrection`. The server has no idea
 * which kind of client is talking to it and must never be given one.
 * ------------------------------------------------------------------------- */

/**
 * Files one correction locally and returns it, ready to send.
 *
 * `clientId` is generated here rather than by the server so that a retry after a
 * timeout is provably the same correction and not a second witness to the same
 * tag. That is the whole reason the id exists.
 *
 * `seenOn` is the day the tag was read, taken now, and it travels with the
 * correction even if it is not sent for days. The number is evidence about that
 * day, and stamping it on arrival would silently refresh a stale price every
 * time a phone came back online.
 */
export function recordCorrection({ code, productId, label, category, amountCents, seller, storeId, kind, scanId, cell = null }) {
  const entry = {
    clientId: newId(),
    at: new Date().toISOString(),
    seenOn: new Date().toISOString().slice(0, 10),
    /*
     * The scan this price is about, when the caller knows it. Plan item 7c's
     * client half: the server prefers a sent id over its own "the last scan
     * this device made of this product" guess, and that guess is the one that
     * is silently wrong when somebody scans the same thing twice.
     *
     * It is also the ONLY thing that makes a price-only observation possible
     * (2026-09-13, the photo whose barcode was not visible). With no code and
     * no product id, the scan row is the only place the number can hang, so a
     * missing id there is the difference between a recorded price and a
     * refused one.
     */
    scanId: Number.isInteger(scanId) && scanId > 0 ? scanId : null,
    code: code ?? null,
    productId: productId ?? null,
    label: label ?? null,
    category: category ?? null,
    amountCents,
    /* The coarse square it was typed in (null with location off). Kept, because it can be sent hours later from somewhere else. */
    cell: typeof cell === 'string' && cell !== '' ? cell : null,
    // Never the string "given". A correction with no real seller is not usable
    // as a comparison point later, and the engine uses that literal word when
    // no store was named.
    seller: (seller ?? '').trim(),
    /*
     * D-081, the client half. `seller` above is the DISPLAY AND MATCHING name
     * -- what the shopper reads on the card, and what the spine's own-store
     * filter matches on -- and it is not a stable key, because two spellings
     * of one shop are two sellers to anything counting them. `storeId` is the
     * identity: OpenStreetMap's own `node/1234` for the shop that was tapped,
     * which is the same shop in both spellings and in both branches of a
     * chain. The server takes both (`locationFor` reads `storeId` and
     * `storeName`) and the spine counts distinct sellers on the identity.
     *
     * Null whenever the name was typed rather than tapped: a hand-typed shop
     * has no identity, and inventing one from the string would be the exact
     * collapse D-081 was opened about.
     */
    storeId: typeof storeId === 'string' && storeId.trim() !== '' ? storeId.trim() : null,
    kind: kind === 'promotional' ? 'promotional' : 'regular',
    sentAt: null,
  };
  update((s) => ({ ...s, corrections: [entry, ...s.corrections] }));
  return entry;
}

/** Everything typed here that the server has not acknowledged, oldest first so the queue drains in order. */
export function pendingCorrections() {
  return state.corrections.filter((c) => !c.sentAt).slice().reverse();
}

/** The server took it. */
export function markCorrectionSent(clientId) {
  update((s) => ({
    ...s,
    corrections: s.corrections.map((c) =>
      c.clientId === clientId ? { ...c, sentAt: new Date().toISOString(), refusedWhy: null } : c,
    ),
  }));
}

/**
 * The server looked at it and will never take it.
 *
 * Marked sent, not deleted, and the reason is kept. A queue that retries
 * something the server has already judged is a queue that never empties, and
 * throwing the row away would lose the one record that the person did type
 * something. Nothing shows `refusedWhy` yet; it is stored so that the day
 * somebody asks why a correction did nothing, the answer is on the device.
 */
export function markCorrectionRefused(clientId, why) {
  update((s) => ({
    ...s,
    corrections: s.corrections.map((c) =>
      c.clientId === clientId ? { ...c, sentAt: new Date().toISOString(), refusedWhy: why ?? 'refused' } : c,
    ),
  }));
}
