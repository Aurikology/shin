/**
 * The three things every screen was writing for itself.
 *
 * Added 2026-09-06 as the shared floor under the screens. Deliberately small:
 * five exports and no framework. A screen that needs a sixth thing should say
 * so rather than growing this file, because five modules import it and a file
 * five modules import is a file that has to stay boring.
 *
 * Two of the five now read the locale, because `ago` and `agoDays` produce
 * sentences and not markup. They import lib/locale.js and nothing else, which
 * keeps this file under ui-strings.js rather than beside it: the string tables
 * are screen furniture and may depend on the floor, never the other way round.
 */

import { locale } from './locale.js';

/**
 * Text into HTML, safely.
 *
 * Every screen builds its markup by interpolating into a template literal and
 * assigning `innerHTML`, and before this there was no escape helper anywhere in
 * `public/js` -- zero hits, repo-wide. `pastscans.js` put a user-typed item name
 * straight into a row, so correcting an item to `<img src=x onerror=...>` and
 * opening Past scans ran it. That is self-XSS today, and a real hole the moment
 * any of this is shared between two people.
 *
 * Escapes the five characters that matter in both element and attribute
 * positions, so one function covers `<p>${x}</p>` and `title="${x}"` alike.
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Tagged template that escapes every interpolation.
 *
 *   html`<p>${untrusted}</p>`
 *
 * The opt-out is deliberate and explicit: to embed markup you already built,
 * pass it through `raw()`. A screen that wants unescaped output has to say the
 * word, which is the whole point.
 */
export function html(strings, ...values) {
  return strings.reduce((out, chunk, i) => {
    if (i === 0) return chunk;
    const v = values[i - 1];
    return out + (v instanceof Raw ? v.value : escapeHtml(v)) + chunk;
  }, '');
}

class Raw {
  constructor(value) {
    this.value = value ?? '';
  }
}

/** Mark already-built markup as safe to embed in an `html` template. */
export const raw = (value) => new Raw(value);

/**
 * "12 min ago", "3 h ago", "2 d ago".
 *
 * Was three functions in three screens. `watchlist.js` and `pastscans.js` were
 * near-identical -- this is theirs, keeping pastscans' `Number.isFinite` guard,
 * because watchlist's version returned "NaN min ago" on an unparseable date
 * rather than falling back.
 *
 * `removed.js` is NOT one of the duplicates and did not fold in here: it counts
 * whole days against a 30-day retention window, which is a different question.
 * It is `agoDays` below.
 */
export function ago(iso) {
  const fr = locale() === 'fr';
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return fr ? 'à l’instant' : 'just now';
  return relativeOrAbsolute(at, Date.now(), fr);
}

/** A week is the longest a date stays relative (R-55); after that it is a calendar date. */
const RELATIVE_DAYS = 7;

/**
 * The date on a list row, and it throws when there is none.
 *
 * `ago` answers "just now" for a date it cannot read, which on a Saved row is a
 * lie about when something was saved. Every row carries a date (R-96), so a row
 * without a readable one is a bug in what was stored, and it must be found, not
 * painted over. The row builders call this; the screen's guarded paint turns the
 * throw into the screen's own error state.
 */
export function dateLabel(iso, now = Date.now()) {
  const at = typeof iso === 'string' && iso.trim() !== '' ? Date.parse(iso) : Number.NaN;
  if (!Number.isFinite(at)) throw new Error(`dateLabel: ${JSON.stringify(iso)} is not a date, and a row without a date is not drawn`);
  return relativeOrAbsolute(at, now, locale() === 'fr');
}

/** A price seen longer ago than this is marked old in its row (R-55). */
export const OLD_PRICE_DAYS = 90;

/**
 * A price row's date: the label by the same rule as every dated row, and whether the price is old.
 * A day with no time ("2026-10-07", what the price list carries) counts as noon UTC of that day and
 * is labelled in whole UTC calendar days, so "2 d ago" is 2 whatever the hour it is read. Absent is absent (no label, not old); present and
 * unreadable throws through dateLabel, because a printed date that is wrong is worse than none.
 */
export function priceAge(seenOn, now = Date.now()) {
  if (seenOn === undefined || seenOn === null || seenOn === '') return { label: '', old: false };
  const dayOnly = typeof seenOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(seenOn);
  const iso = dayOnly ? `${seenOn}T12:00:00Z` : seenOn;
  /* A day-only date counts whole UTC calendar days. Hours from noon, rounded, read "3 d ago" for a
     two-day-old price from 23:30Z to midnight. From yesterday on, the label is read at noon of
     today's UTC day; a price from today keeps the real clock. */
  let at = now;
  if (dayOnly) {
    const today = new Date(now);
    const todayNoon = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), 12);
    if (todayNoon - Date.parse(iso) >= 86400000) at = todayNoon;
  }
  const label = dateLabel(iso, at);
  return { label, old: now - Date.parse(iso) > OLD_PRICE_DAYS * 86400000 };
}

/**
 * Relative inside a week, then absolute with a short month and the FULL year
 * ("Oct 3, 2026"): R-55, "don't abbreviate the year". A screenshot of "10 d ago"
 * is wrong a day later; a date is not.
 */
function relativeOrAbsolute(at, now, fr) {
  const mins = Math.max(0, Math.round((now - at) / 60000));
  /* The number is never touched by either branch, only the unit beside it and
     the order the two go in. French puts the preposition in front ("il y a 12
     min") where English puts it behind ("12 min ago"), which is exactly the
     kind of move that breaks a sentence assembled by concatenation elsewhere;
     assembled here, in one function, it cannot. */
  if (mins < 1) return fr ? 'à l’instant' : 'just now'; // a scan just made said "0 min ago" (2026-12-26)
  if (mins < 60) return fr ? `il y a ${mins} min` : `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return fr ? `il y a ${h} h` : `${h} h ago`;
  const d = Math.round(h / 24);
  if (d <= RELATIVE_DAYS) return fr ? `il y a ${d} j` : `${d} d ago`;
  return new Date(at).toLocaleDateString(fr ? 'fr-CA' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

/**
 * "today", "1 day ago", "12 days ago". Whole days only.
 *
 * The recently-removed list is a 30-day window, and an item's age there is the
 * thing that decides whether it still exists. Minutes would be noise.
 */
export function agoDays(iso) {
  const fr = locale() === 'fr';
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return fr ? 'aujourd’hui' : 'today';
  const days = Math.floor((Date.now() - at) / 86400000);
  if (days <= 0) return fr ? 'aujourd’hui' : 'today';
  if (fr) return `il y a ${days} jour${days === 1 ? '' : 's'}`;
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

/**
 * Add a listener that the router can take away again.
 *
 * Every screen attached its handlers to the persistent `#screen` element and
 * none of them removed them, so navigating camera -> you -> camera left two
 * live camera handlers on the same node. `camera.js` fixed this for itself with
 * an `AbortController`; this is that fix, available to the other nine.
 *
 * Pass the signal from a controller the screen aborts in its cleanup:
 *
 *   const ac = new AbortController();
 *   on(root, 'click', handler, ac.signal);
 *   return () => ac.abort();
 */
export function on(el, type, fn, signal, options) {
  el.addEventListener(type, fn, signal ? { ...options, signal } : options);
}
