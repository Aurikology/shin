/**
 * THE VERDICT BELL: pure math and markup for the price verdict's distribution
 * chart. No DOM, no clock, and one import (the shared default thresholds in
 * ranges.js, which is itself pure), so it runs the same in the phone and
 * under `node --test`.
 *
 * RULINGS.md "V1 verdict screen mechanics" (Jamin, 2026-09-30): "for the price
 * verdict, the app will provide an animated normal distribution chart and where
 * their product price falls on it." Built to docs/verdict-distribution-design-
 * 2026-09-30.md, "The response contract": the server sends a `verdict` object
 * (`kind: 'distribution'`) and this file DRAWS it. It never works out a centre
 * or a spread from anything else; price/src/estimate.ts owns that.
 *
 * THE AXIS IS LOG PRICE, as the design says: the bell is fitted on log price,
 * so on a log axis it is an exact normal curve,
 *
 *     mu = ln(centreCents),   y(x) = exp(-((ln x - mu) / sigmaLog)^2 / 2)
 *
 * and p10 / p90 sit at exp(mu -/+ 1.2816 sigmaLog). The contract carries
 * p10Cents and p90Cents too; they are drawn as sent, and worked out from mu and
 * sigmaLog only when an answer lacks them.
 *
 * THE ZONES are his words (RULINGS.md "The verdict speaks his words against the
 * shopper's own thresholds", 2026-09-30): great, good, reasonable, bad, placed
 * by the percent the shopper's price sits from the centre against
 * `verdict.thresholds` (defaults great 30% under, good 20% under, bad 20%
 * over). The server's `shopper.zone` is shown as sent; `shopperFor` below is
 * only for a price the shopper types AFTER the answer arrived (design case 23,
 * "the dot appears when typed"), and it follows the same rules the design
 * gives the server: `beyond` past p1/p99, `suspect` past 4 sigma when a x100 or
 * /100 reading lands inside p10 to p90.
 */

import { DEFAULT_PERCENTS } from './ranges.js';

/** The standard normal's 90th percentile: p10/p90 sit this many sigmas from the centre. */
export const Z90 = 1.2815515655446004;
/** The 99th: past it, a shopper's price is `beyond` and pinned at the edge. */
export const Z99 = 2.3263478740408408;
/** Past this many sigmas a price is far enough out to ask whether it was misread. */
export const SUSPECT_SIGMAS = 4;
/** His 2026-09-17 setup numbers, the defaults until a shopper sets their own. */
export const DEFAULT_THRESHOLDS = Object.freeze({ greatPct: DEFAULT_PERCENTS.great, goodPct: DEFAULT_PERCENTS.good, badPct: DEFAULT_PERCENTS.bad, fromShopper: false });
export const ZONES = Object.freeze(['great', 'good', 'reasonable', 'bad']);
export const BASES = Object.freeze(['own_prices', 'cross_border', 'other_size', 'leaf_category', 'parent_category', 'brand_markup', 'claude_typical', 'category_prior', 'department_prior', 'national_average', 'global_prior']);
export const NOTES = Object.freeze(['size_assumed', 'other_region', 'old_prices', 'identity_conflict', 'claude_estimate', 'few_prices']);
/** The contract caps dots at 12. */
export const MAX_DOTS = 12;
/** The axis spans centre -/+ this many sigmas before it widens for the evidence. */
export const AXIS_SIGMAS = 3;
/** And never past this many: a dot beyond it is pinned at the edge rather than squashing the bell. */
export const AXIS_MAX_SIGMAS = 4.5;
/** The narrowest a bell is DRAWN (the server's own floor is 0.05, design "Spread"). */
export const MIN_DRAW_SIGMA = 0.05;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const pos = (v) => isNum(v) && v > 0;
const r1 = (v) => Math.round(v * 10) / 10;

/* ------------------------------------------------------------ the contract */

function cleanThresholds(t) {
  const out = { ...DEFAULT_THRESHOLDS };
  if (t && typeof t === 'object') {
    for (const k of ['greatPct', 'goodPct', 'badPct']) if (isNum(t[k]) && t[k] >= 0) out[k] = t[k];
    out.fromShopper = t.fromShopper === true;
  }
  return out;
}

function cleanShopper(s) {
  if (!s || typeof s !== 'object' || !pos(s.cents)) return null;
  const suspect = s.suspect && typeof s.suspect === 'object' && pos(s.suspect.suggestCents) ? { suggestCents: Math.round(s.suspect.suggestCents) } : null;
  return {
    cents: Math.round(s.cents),
    zone: ZONES.includes(s.zone) ? s.zone : null,
    offByPct: isNum(s.offByPct) ? s.offByPct : null,
    beyond: s.beyond === 'low' || s.beyond === 'high' ? s.beyond : null,
    suspect,
  };
}

function cleanDot(d) {
  if (!d || typeof d !== 'object' || !pos(d.cents)) return null;
  const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  return {
    cents: Math.round(d.cents),
    store: str(d.store),
    city: str(d.city),
    seenOn: str(d.seenOn),
    kind: d.kind === 'sale' ? 'sale' : 'regular',
    quantity: str(d.quantity),
  };
}

/**
 * A `verdict` off the wire, cleaned, or null when it cannot be drawn. A verdict
 * with no centre or a negative spread is not drawn at all, never half drawn;
 * everything optional is defaulted (no dots, no shopper, his thresholds).
 */
export function usableVerdict(v) {
  if (!v || typeof v !== 'object' || v.kind !== 'distribution') return null;
  if (!pos(v.centreCents) || !isNum(v.sigmaLog) || v.sigmaLog < 0) return null;
  const mu = Math.log(v.centreCents);
  const p10 = pos(v.p10Cents) ? v.p10Cents : Math.exp(mu - Z90 * v.sigmaLog);
  const p90 = pos(v.p90Cents) ? v.p90Cents : Math.exp(mu + Z90 * v.sigmaLog);
  if (p10 > p90) return null;
  const dots = (Array.isArray(v.dots) ? v.dots : []).map(cleanDot).filter(Boolean).slice(0, MAX_DOTS);
  const bp = v.biggerPack && typeof v.biggerPack === 'object' && pos(v.biggerPack.perUnitCents) ? v.biggerPack : null;
  return {
    kind: 'distribution',
    currency: typeof v.currency === 'string' && v.currency ? v.currency : null,
    centreCents: v.centreCents,
    sigmaLog: v.sigmaLog,
    p10Cents: p10,
    p90Cents: p90,
    basis: BASES.includes(v.basis) ? v.basis : null,
    spreadFrom: typeof v.spreadFrom === 'string' ? v.spreadFrom : null,
    confidence: v.confidence === 'high' || v.confidence === 'medium' ? v.confidence : 'low',
    n: isNum(v.n) && v.n >= 0 ? Math.round(v.n) : null,
    perUnit: v.perUnit && typeof v.perUnit === 'object' && typeof v.perUnit.label === 'string' ? { label: v.perUnit.label, centreCents: pos(v.perUnit.centreCents) ? v.perUnit.centreCents : null } : null,
    scaledTo: typeof v.scaledTo === 'string' && v.scaledTo ? v.scaledTo : null,
    dots,
    biggerPack: bp ? { quantity: typeof bp.quantity === 'string' ? bp.quantity : null, perUnitCents: bp.perUnitCents, store: typeof bp.store === 'string' ? bp.store : null } : null,
    shopper: cleanShopper(v.shopper),
    thresholds: cleanThresholds(v.thresholds),
    notes: (Array.isArray(v.notes) ? v.notes : []).filter((n) => NOTES.includes(n)),
    nationalAverage: cleanNationalAverage(v.nationalAverage),
  };
}

/** Statistics Canada's average behind a `national_average` verdict (lifted onto it by api.js), or null. */
function cleanNationalAverage(na) {
  if (!na || typeof na !== 'object') return null;
  const s = (x) => (typeof x === 'string' && x.trim() ? x.trim() : null);
  const place = s(na.place);
  const month = typeof na.month === 'string' && /^\d{4}-\d{2}$/.test(na.month) ? na.month : null;
  if (!place || !month) return null;
  return { product: s(na.product), place, month, averageCents: pos(na.averageCents) ? na.averageCents : null, premium: na.premium === true, sizeAssumed: na.sizeAssumed === true };
}

/* ---------------------------------------------------------- what is shown */

/**
 * R-42: the typical price as the shopper sees it. Nearest 5 cents under $10,
 * nearest 10 cents from $10 to $100, nearest dollar above. An estimate printed
 * to the cent reads as measured; this one is a guess and is shown as one.
 */
export function roundEstimateCents(cents) {
  if (!pos(cents)) throw new Error(`roundEstimateCents: the estimate ${JSON.stringify(cents)} is not a positive amount`);
  if (cents < 1000) return Math.round(cents / 5) * 5;
  if (cents < 10000) return Math.round(cents / 10) * 10;
  return Math.round(cents / 100) * 100;
}

/**
 * R-42: the verdict as drawn: its centre is the rounded typical price, so the
 * word, the percent, the zone strip and every saved copy are worked out from
 * the number on the screen (D12), never from a cent the shopper cannot see.
 */
export function asShown(verdict) {
  return { ...verdict, centreCents: roundEstimateCents(verdict.centreCents) };
}

const CONFIDENCES = ['high', 'medium', 'low'];
const KINDS = ['regular', 'sale'];
const say = (v) => (typeof v === 'string' ? JSON.stringify(v) : typeof v === 'number' ? String(v) : v === undefined ? 'undefined' : JSON.stringify(v) ?? typeof v);

/**
 * THE VERDICT SHEET FAILS LOUDLY (build 6; RULINGS.md "Errors never go
 * unnoticed", 2026-10-08). A verdict the sheet would have to guess about is
 * refused with an Error naming the field, never drawn half right: no unknown
 * confidence read as low, no unknown dot kind read as regular, no source with
 * no words, no band that runs backwards. `usableVerdict` stays the lenient
 * gate that decides whether an answer is a bell at all; this is what the
 * sheet checks before it draws one. The camera catches the throw, reports it
 * and shows the fault sheet (camera.js `paintDistribution`).
 *
 * One field is allowed to be missing on purpose: a dot's `quantity`. Many
 * products carry no size anywhere (6 of the 17 priced items on Aurik's PC,
 * 2026-10-13), so a missing size is data, not a fault; the sheet says "Size
 * not listed" instead of a blank. A quantity of the wrong type still throws.
 */
export function checkVerdict(raw) {
  if (!raw || typeof raw !== 'object') throw new Error(`verdict: ${say(raw)} is not a verdict object`);
  if (raw.kind !== 'distribution') throw new Error(`verdict: kind ${say(raw.kind)} is not 'distribution'`);
  if (!pos(raw.centreCents)) throw new Error(`verdict: the typical price (centreCents) ${say(raw.centreCents)} is not a positive number of cents`);
  if (roundEstimateCents(raw.centreCents) <= 0) throw new Error(`verdict: the typical price (centreCents) ${raw.centreCents} rounds to 0`);
  if (!isNum(raw.sigmaLog) || raw.sigmaLog < 0) throw new Error(`verdict: the spread (sigmaLog) ${say(raw.sigmaLog)} cannot be drawn`);
  for (const k of ['p10Cents', 'p90Cents']) {
    if (raw[k] === undefined || raw[k] === null) continue;
    if (!pos(raw[k])) throw new Error(`verdict: the band end ${k} ${say(raw[k])} is not a positive number of cents`);
  }
  const mu = Math.log(raw.centreCents);
  const p10 = raw.p10Cents ?? Math.exp(mu - Z90 * raw.sigmaLog);
  const p90 = raw.p90Cents ?? Math.exp(mu + Z90 * raw.sigmaLog);
  if (p10 > p90) throw new Error(`verdict: the band runs backwards, p10 ${p10} is above p90 ${p90}`);
  // A cent of rounding either side is the server's own rounding of p10/p90, not a broken band.
  if (p10 > raw.centreCents + 1 || raw.centreCents > p90 + 1) throw new Error(`verdict: the typical price ${raw.centreCents} is outside its band, p10 ${p10} to p90 ${p90}`);
  if (!CONFIDENCES.includes(raw.confidence)) throw new Error(`verdict: confidence ${say(raw.confidence)} is not high, medium or low`);
  if (!BASES.includes(raw.basis)) throw new Error(`verdict: the source (basis) ${say(raw.basis)} has no plain words on the provenance row`);
  if (raw.dots !== undefined && !Array.isArray(raw.dots)) throw new Error(`verdict: dots ${say(raw.dots)} is not a list`);
  (raw.dots ?? []).forEach((d, i) => {
    if (!d || typeof d !== 'object') throw new Error(`verdict: store dot ${i} ${say(d)} is not an object`);
    if (!pos(d.cents)) throw new Error(`verdict: store dot ${i} has no price (cents ${say(d.cents)})`);
    if (typeof d.store !== 'string' || !d.store.trim()) throw new Error(`verdict: store dot ${i} has no store (${say(d.store)})`);
    if (typeof d.seenOn !== 'string' || !d.seenOn.trim()) throw new Error(`verdict: store dot ${i} has no date (seenOn ${say(d.seenOn)})`);
    if (!KINDS.includes(d.kind)) throw new Error(`verdict: store dot ${i} kind ${say(d.kind)} is neither regular nor sale`);
    if (d.quantity !== undefined && d.quantity !== null && typeof d.quantity !== 'string') throw new Error(`verdict: store dot ${i} quantity ${say(d.quantity)} is not text`);
  });
  const sh = raw.shopper;
  if (sh !== undefined && sh !== null) {
    if (typeof sh !== 'object') throw new Error(`verdict: the shopper's price block ${say(sh)} is not an object`);
    if (!pos(sh.cents)) throw new Error(`verdict: the shopper's price (cents ${say(sh.cents)}) cannot be marked`);
    if (sh.zone !== undefined && sh.zone !== null && !ZONES.includes(sh.zone)) throw new Error(`verdict: the verdict word (zone) ${say(sh.zone)} is not great, good, reasonable or bad`);
    if (sh.beyond !== undefined && sh.beyond !== null && sh.beyond !== 'low' && sh.beyond !== 'high') throw new Error(`verdict: the shopper's price beyond ${say(sh.beyond)} is neither low, high nor null`);
  }
  return raw;
}

/* ---------------------------------------------------------- the shopper dot */

/** Signed percent from the centre: negative is under. */
export function pctFromCentre(cents, centreCents) {
  return ((cents - centreCents) / centreCents) * 100;
}

/**
 * His four zones against the shopper's thresholds. "Good = 20% or more under
 * the centre, great = 30% or more under, bad = 20% or more over, reasonable
 * between" (design, call 4), so every boundary is inclusive on the named side.
 */
export function zoneFor(cents, centreCents, thresholds = DEFAULT_THRESHOLDS) {
  const cuts = zoneCuts(centreCents, thresholds);
  if (cents <= cuts.great) return 'great';
  if (cents <= cuts.good) return 'good';
  if (cents >= cuts.bad) return 'bad';
  return 'reasonable';
}

/**
 * THE THREE PRICES WHERE THE WORD CHANGES, in cents, for this bell: at or under
 * `great`, at or under `good`, at or over `bad`. The one place they are worked
 * out (D12): the word (`zoneFor`), the zone strip under the axis and the cut
 * ticks on the curve (`bellGeometry`) all read these three numbers from the
 * bell's own centre and the bell's own thresholds, so the picture cannot say one
 * thing while the word says another. Same arithmetic as the server's `zoneOf`
 * (price/src/estimate.ts).
 */
export function zoneCuts(centreCents, thresholds = DEFAULT_THRESHOLDS) {
  const t = cleanThresholds(thresholds);
  return {
    great: centreCents * (1 - t.greatPct / 100),
    good: centreCents * (1 - t.goodPct / 100),
    bad: centreCents * (1 + t.badPct / 100),
  };
}

/** Standard scores on log price. */
export function zOf(cents, verdict) {
  const s = verdict.sigmaLog > 0 ? verdict.sigmaLog : MIN_DRAW_SIGMA;
  return (Math.log(cents) - Math.log(verdict.centreCents)) / s;
}

/**
 * The `shopper` block for a price typed after the answer arrived, by the rules
 * the design gives the server. A `shopper` the server sent is always preferred
 * (`shopperOf`), because that is the one the scan row recorded.
 */
export function shopperFor(cents, verdict) {
  if (!pos(cents)) return null;
  const c = Math.round(cents);
  const z = zOf(c, verdict);
  let suspect = null;
  if (Math.abs(z) > SUSPECT_SIGMAS) {
    for (const guess of [Math.round(c / 100), c * 100]) {
      if (guess > 0 && guess >= verdict.p10Cents && guess <= verdict.p90Cents) {
        suspect = { suggestCents: guess };
        break;
      }
    }
  }
  return {
    cents: c,
    zone: zoneFor(c, verdict.centreCents, verdict.thresholds),
    offByPct: Math.round(pctFromCentre(c, verdict.centreCents) * 10) / 10,
    beyond: z > Z99 ? 'high' : z < -Z99 ? 'low' : null,
    suspect,
  };
}

/** The shopper block to draw: the server's, with a zone filled in if it sent none. */
export function shopperOf(verdict) {
  const s = verdict.shopper;
  if (!s) return null;
  // The word is ALWAYS worked out from the bell that is drawn (D12): a zone the
  // server sent is kept only when it agrees, and is replaced when it does not,
  // so a stale or differently-centred server zone can never contradict the
  // marker's place on the picture.
  // The percent likewise (R-42): from the centre drawn, so "20% under" never sits beside a word the exact centre gave.
  return {
    ...s,
    zone: zoneFor(s.cents, verdict.centreCents, verdict.thresholds),
    offByPct: Math.round(pctFromCentre(s.cents, verdict.centreCents) * 10) / 10,
  };
}

/**
 * The multiple a pinned price is of the typical price, as a short number:
 * "3", "12", "0.3". One decimal under 10, whole above.
 */
export function multipleOf(cents, centreCents) {
  const m = cents / centreCents;
  if (m >= 10) return String(Math.round(m));
  if (m >= 0.1) return String(Math.round(m * 10) / 10);
  return String(Math.round(m * 100) / 100);
}

/**
 * D-270 A8 (bug sweep 2026-11-11): whether "3x the typical price" may be said beside a pinned price. Only
 * beside a measured bell: not Claude's range, not an answer Pexi is not sure of (a prior, an assumed size,
 * few prices), and not a shaded band wider than 2.25x (the width the confidence calls "Not fully confident").
 * The price itself is always drawn.
 */
export function multipleShown(verdict) {
  if (!verdict || verdict.basis === 'claude_typical' || verdict.confidence === 'low') return false;
  return !(verdict.p10Cents > 0 && verdict.p90Cents / verdict.p10Cents > 2.25);
}

/** The zone's tier in the colour system (tokens.css binds `data-tier`). */
export const ZONE_TIER = Object.freeze({ great: 'good', good: 'good', reasonable: 'fair', bad: 'walk_away' });
