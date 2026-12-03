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

/**
 * The word for a marker, read off the bell as DRAWN: the zone strip of
 * `bellGeometry` that holds the marker's x. Equal to `zoneFor` for every price
 * (test/verdict-agreement.test.mjs walks the whole axis), and it is what the
 * test uses to prove the word and the picture are one thing.
 */
export function zoneAtX(x, geometry) {
  const zs = geometry.zones;
  if (!zs.length) return null;
  // A marker past the end of the strip is pinned to that end (the bell draws it there).
  if (x <= zs[0].x1) return zs[0].zone;
  if (x >= zs[zs.length - 1].x2) return zs[zs.length - 1].zone;
  const hit = zs.find((z) => x >= z.x1 && x <= z.x2);
  return hit ? hit.zone : null;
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

/* ------------------------------------------------------------- geometry */

/** Bell height at `cents`, peak 1: a normal on log price. */
export function bellHeight(cents, mu, sigma) {
  const z = (Math.log(cents) - mu) / sigma;
  return Math.exp(-0.5 * z * z);
}

/**
 * The log-price interval the axis spans: centre -/+ AXIS_SIGMAS sigmas,
 * widened to take p10/p90, every dot and a shopper price that is not `beyond`,
 * but never past AXIS_MAX_SIGMAS. A point outside that is pinned at the edge.
 */
export function logDomain(verdict, extra = []) {
  const mu = Math.log(verdict.centreCents);
  const s = Math.max(verdict.sigmaLog, MIN_DRAW_SIGMA);
  const minL = mu - AXIS_MAX_SIGMAS * s;
  const maxL = mu + AXIS_MAX_SIGMAS * s;
  let lo = Math.min(mu - AXIS_SIGMAS * s, Math.log(verdict.p10Cents));
  let hi = Math.max(mu + AXIS_SIGMAS * s, Math.log(verdict.p90Cents));
  const take = (cents) => {
    const l = Math.log(cents);
    if (l < minL || l > maxL) return;
    lo = Math.min(lo, l);
    hi = Math.max(hi, l);
  };
  for (const d of verdict.dots) take(d.cents);
  for (const c of extra) if (pos(c)) take(c);
  const sh = verdict.shopper;
  if (sh && !sh.beyond) take(sh.cents);
  const air = (hi - lo) * 0.04;
  return { lo: lo - air, hi: hi + air, mu, sigma: s };
}

/**
 * A deliberately generous width for a dot label, in viewBox units at the
 * label's 9.5px size (D39): capitals and wide letters are counted wider than the
 * lower-case average, so a row never packs two labels that would touch once the
 * browser sets them. Over-estimating only costs a label moving down a row.
 */
export function labelWidth(text, size = 9.5) {
  let w = 0;
  for (const ch of String(text)) {
    if (/[A-Z0-9MW@%&]/.test(ch)) w += 7;
    else if (/[ iltfjrI.,'-]/.test(ch)) w += 3.4;
    else w += 5.6;
  }
  return (w * size) / 9.5;
}

/**
 * Greedy label rows: each label goes in the first row where it does not
 * touch the one before it; one that fits in no row is left off the graph (it
 * is still in the list under the chart, and in its dot's <title>).
 */
export function placeLabels(items, { rows = 3, charW = null, gap = 8, width = 340, edge = 4, size = 9.5 } = {}) {
  // 2026-12-03: placed in the order of `rank` (lower first; left to right among equals), so when the rows
  // are full it is the least useful name that is left off, not whichever sits furthest right.
  const taken = Array.from({ length: rows }, () => []);
  const out = [];
  const order = [...items].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0) || a.x - b.x);
  for (const it of order) {
    const w = charW ? it.text.length * charW : labelWidth(it.text, size);
    const x = Math.min(width - edge - w / 2, Math.max(edge + w / 2, it.x));
    const lo = x - w / 2;
    const hi = x + w / 2;
    const row = taken.findIndex((spans) => spans.every(([a, b]) => hi + gap <= a || lo >= b + gap));
    if (row === -1) continue;
    taken[row].push([lo, hi]);
    out.push({ ...it, x: r1(x), row });
  }
  return out.sort((a, b) => a.x - b.x);
}

/**
 * Everything the SVG needs, in viewBox units.
 */
export function bellGeometry(verdict, { width = 340, height = 164, top = 34, baseY = 94, side = 10, samples = 72, report = null } = {}) {
  const d = logDomain(verdict, report && pos(report.cents) ? [report.cents] : []);
  const span = d.hi - d.lo;
  const plotW = width - 2 * side;
  const xl = (l) => r1(side + ((l - d.lo) / span) * plotW);
  const x = (cents) => xl(Math.log(cents));
  const pinned = (cents) => {
    const l = Math.log(cents);
    return l < d.lo ? 'low' : l > d.hi ? 'high' : null;
  };
  const xPin = (cents) => {
    const p = pinned(cents);
    return p === 'low' ? side : p === 'high' ? width - side : x(cents);
  };
  const plotH = baseY - top;
  const y = (cents) => r1(baseY - bellHeight(cents, d.mu, d.sigma) * plotH);

  const pts = [];
  for (let i = 0; i <= samples; i += 1) {
    const l = d.lo + (span * i) / samples;
    const c = Math.exp(l);
    pts.push(`${xl(l)} ${y(c)}`);
  }
  const curve = `M${pts.join('L')}`;
  const area = `${curve}L${xl(d.hi)} ${baseY}L${xl(d.lo)} ${baseY}Z`;
  const bandPts = [];
  const bl = Math.log(verdict.p10Cents);
  const bh = Math.log(verdict.p90Cents);
  for (let i = 0; i <= 24; i += 1) {
    const l = bl + ((bh - bl) * i) / 24;
    bandPts.push(`${xl(l)} ${y(Math.exp(l))}`);
  }
  const band = `M${xl(bl)} ${baseY}L${bandPts.join('L')}L${xl(bh)} ${baseY}Z`;

  // The zone strip under the axis: great | good | reasonable | bad, at the shopper's thresholds.
  const c = verdict.centreCents;
  const zc = zoneCuts(c, verdict.thresholds);
  const cuts = [
    ['great', 0, zc.great],
    ['good', zc.great, zc.good],
    ['reasonable', zc.good, zc.bad],
    ['bad', zc.bad, Infinity],
  ];
  const clampX = (cents) => (cents <= 0 ? side : cents === Infinity ? width - side : Math.min(width - side, Math.max(side, x(cents))));
  const zones = cuts
    .map(([zone, a, b]) => ({ zone, x1: clampX(a), x2: clampX(b) }))
    .filter((z) => z.x2 - z.x1 > 0.05);
  // Where the word changes, ticked on the curve itself, so a marker just past a
  // cut is seen to be past it even when the bell is so wide the cut sits a few
  // pixels from the centre line.
  const cutTicks = [zc.great, zc.good, zc.bad]
    .filter((cents) => cents > 0 && pinned(cents) === null)
    .map((cents) => ({ cents, x: x(cents), y: y(cents) }));

  const saleY = baseY + 19;
  const dots = verdict.dots.map((dot) => ({
    ...dot,
    x: xPin(dot.cents),
    y: dot.kind === 'sale' ? saleY : baseY,
    pinned: pinned(dot.cents),
  }));

  // The shopper's own pending report (it is not in the bell and does not move
  // it): a diamond on its own lane under the axis, below the sale lane when
  // there is one.
  const hasSale = dots.some((dt) => dt.kind === 'sale');
  const reportY = baseY + 19 + (hasSale ? 12 : 0);
  const reportDot = report && pos(report.cents)
    ? { cents: Math.round(report.cents), x: xPin(report.cents), y: reportY, pinned: pinned(report.cents) }
    : null;

  const sh = verdict.shopper;
  const shopper = sh
    ? {
        ...sh,
        x: sh.beyond === 'low' ? side : sh.beyond === 'high' ? width - side : xPin(sh.cents),
        pinned: sh.beyond ?? pinned(sh.cents),
        // R-67: the mark meets the curve; a pinned one meets it at the edge of the axis.
        curveY: sh.beyond === 'low' || pinned(sh.cents) === 'low' ? y(Math.exp(d.lo)) : sh.beyond === 'high' || pinned(sh.cents) === 'high' ? y(Math.exp(d.hi)) : y(sh.cents),
      }
    : null;

  return {
    width,
    height,
    top,
    baseY,
    saleY,
    side,
    domain: d,
    x,
    curve,
    area,
    band,
    zones,
    cutTicks,
    dots,
    shopper,
    report: reportDot,
    centreX: x(c),
    p10X: x(verdict.p10Cents),
    p90X: x(verdict.p90Cents),
    hasSale,
  };
}

/* ------------------------------------------------------------------ markup */

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * THE SIZES ON THE GLASS (R-67, R-68). The bell is a 340-unit viewBox drawn at
 * the sheet's content width, 320 px on a 360 px phone, so one unit is 0.94 px.
 * camera.css sets the type in units sized for that: 13 units is 12.2 px, the
 * smallest any chart label may be; the shopper's price is 17 units, 16 px. The
 * radii below are in the same units.
 */
export const DOT_R = 5.4; //       a store dot, 10.2 px across
export const SALE_R = 6.2; //      a sale diamond, centre to corner, 11.7 px corner to corner
export const YOU_R = 6.4; //       the shopper's dot on the curve, 12 px across
// Amended 2026-12-03 (Aurik, "the price verdict screen is hard to read"): 13 to 15 units, 14.1 px on a 360 px phone.
export const LABEL_SIZE = 15; //   every chart label but the shopper's price
export const YOU_SIZE = 17; //     the shopper's price
/** R-46: at most this many dots carry a label on the bell; the list under it names every one. */
export const MAX_DOT_LABELS = 4;

/**
 * R-46: which dots carry a label on the bell: the one nearest the shopper's
 * price, the lowest, the highest, and one more (the next nearest the typical
 * price), never more than four.
 */
export function labelledDots(dots, { shopperCents = null, centreCents } = {}) {
  if (dots.length <= MAX_DOT_LABELS) return dots.map((_, i) => i);
  const by = (f) => [...dots.keys()].sort((a, b) => f(a) - f(b) || a - b);
  const dist = (target) => (i) => Math.abs(Math.log(dots[i].cents) - Math.log(target));
  const pick = new Set();
  if (pos(shopperCents)) pick.add(by(dist(shopperCents))[0]);
  pick.add(by((i) => dots[i].cents)[0]);
  pick.add(by((i) => -dots[i].cents)[0]);
  for (const i of by(dist(centreCents))) {
    if (pick.size >= MAX_DOT_LABELS) break;
    pick.add(i);
  }
  return [...pick].sort((a, b) => a - b);
}

/** Three axis labels, pushed apart just enough not to overlap and kept inside. */
export function spreadLabels(xs, { minGap = 66, width = 340, edge = 30 } = {}) {
  const out = [...xs];
  for (let pass = 0; pass < 4; pass += 1) {
    for (let i = 1; i < out.length; i += 1) {
      if (out[i] - out[i - 1] < minGap) {
        const push = (minGap - (out[i] - out[i - 1])) / 2;
        out[i - 1] -= push;
        out[i] += push;
      }
    }
    out[0] = Math.max(edge, out[0]);
    for (let i = 1; i < out.length; i += 1) out[i] = Math.max(out[i], out[i - 1] + minGap);
    out[out.length - 1] = Math.min(width - edge, out[out.length - 1]);
    for (let i = out.length - 2; i >= 0; i -= 1) out[i] = Math.min(out[i], out[i + 1] - minGap);
  }
  return out.map(r1);
}

/**
 * The bell as inline SVG in a `<figure>`. Every word arrives localised:
 * `format` turns cents into money in the reader's language, `alt` says in words
 * where the price falls, `band` is the caption, `saleWord` labels the sale
 * lane, `multiple` is the pinned-price sentence ("3x the typical price") or ''.
 *
 * Motion is CSS only (camera.css, `.vbell`): each part's resting style is its
 * FINAL state and the keyframes say only where it starts, so with
 * prefers-reduced-motion the bell is simply drawn still. The shopper's dot
 * drops onto its own place; it never slides along the axis through prices it
 * never had (DESIGN.md section 6).
 */
export function bellSvg(verdict, { format = (c) => String(c), formatEstimate = null, alt = '', band = '', saleWord = 'Sale', multiple = '', dotLabel = (d) => d.quantity ?? d.store ?? '', geometry = {}, labels: labelsFrom = null, report = null, reportWord = 'Your report', reportTitle = '', ends = true, saleLane = true } = {}) {
  // R-42/R-43: the typical price and the band ends are the rounded estimate; the shopper's own price is never rounded (R-41).
  const est = formatEstimate ?? format;
  const g = bellGeometry(verdict, { ...geometry, report });
  // The words under the axis are always a real answer's numbers, never an in-between frame's.
  const L = labelsFrom ?? verdict;
  const W = g.width;
  const p = [];
  p.push(`<rect class="vb-track" x="${g.side - 2}" y="${g.baseY + 2}" width="${W - 2 * g.side + 4}" height="8" rx="4"/>`);
  for (const z of g.zones) p.push(`<rect class="vb-zone vb-zone-${z.zone}" x="${z.x1}" y="${g.baseY + 3.5}" width="${r1(z.x2 - z.x1)}" height="5"/>`);
  p.push(`<path class="vb-area" d="${g.area}"/>`);
  p.push(`<path class="vb-band" d="${g.band}"/>`);
  p.push(`<path class="vb-curve" d="${g.curve}" pathLength="1"/>`);
  p.push(`<line class="vb-axis" x1="${g.side}" y1="${g.baseY}" x2="${W - g.side}" y2="${g.baseY}"/>`);
  for (const k of g.cutTicks) p.push(`<line class="vb-cut" x1="${k.x}" y1="${k.y}" x2="${k.x}" y2="${g.baseY}"/>`);
  p.push(`<line class="vb-centre" x1="${g.centreX}" y1="${g.top - 4}" x2="${g.centreX}" y2="${g.baseY}"/>`);
  if (g.hasSale && saleLane) p.push(`<text class="vb-lane" x="${g.side}" y="${g.saleY + 3.5}" text-anchor="start">${esc(saleWord)}</text>`);
  const lblY = g.baseY + 30 + (g.hasSale ? 14 : 0) + (g.report ? 14 : 0);
  // The shopper's own pending report: a diamond on its own lane, outlined and
  // labelled in words, unlike a store's small solid circle, and drawn outside
  // the bell (it does not move the bell until a second source agrees).
  if (g.report) {
    const r = g.report;
    const left = r.x > W - 100;
    p.push(
      `<g class="vb-report${r.pinned ? ' vb-pinned' : ''}" data-vb-report="${r.cents}">` +
        `<path class="vb-reportdot" d="M${r.x} ${r.y - 5.5}L${r1(r.x + 5.5)} ${r.y}L${r.x} ${r.y + 5.5}L${r1(r.x - 5.5)} ${r.y}Z"><title>${esc(reportTitle || `${reportWord}: ${format(r.cents)}`)}</title></path>` +
        `<text class="vb-reportlbl" x="${r1(left ? r.x - 9 : r.x + 9)}" y="${r.y + 3.4}" text-anchor="${left ? 'end' : 'start'}">${esc(reportWord)}</text>` +
        `</g>`,
    );
  }
  const [lx, cx, hx] = spreadLabels([g.p10X, g.centreX, g.p90X], { width: W });
  if (ends) p.push(`<text class="vb-lbl" x="${lx}"y="${lblY}" text-anchor="middle" data-vb-p10>${esc(est(L.p10Cents))}</text>`);
  p.push(`<text class="vb-lbl vb-lbl-centre" x="${cx}" y="${lblY}" text-anchor="middle" data-vb-centre>${esc(est(L.centreCents))}</text>`);
  if (ends) p.push(`<text class="vb-lbl" x="${hx}"y="${lblY}" text-anchor="middle" data-vb-p90>${esc(est(L.p90Cents))}</text>`);

  // Store dots: a regular price is a circle; a sale price is a diamond on its own lane (R-47), never the same shape.
  g.dots.forEach((d, i) => {
    const title = [d.store, d.city, d.quantity, format(d.cents), d.seenOn, d.kind === 'sale' ? saleWord : null].filter(Boolean).join(', ');
    const cls = `vb-dot vb-dot-${d.kind}${d.pinned ? ' vb-pinned' : ''}`;
    if (d.kind === 'sale') {
      const h = SALE_R;
      p.push(`<path class="${cls}" d="M${d.x} ${r1(d.y - h)}L${r1(d.x + h)} ${d.y}L${d.x} ${r1(d.y + h)}L${r1(d.x - h)} ${d.y}Z" data-vb-dot="${i}" style="--i:${i}"><title>${esc(title)}</title></path>`);
    } else {
      p.push(`<circle class="${cls}" cx="${d.x}" cy="${d.y}" r="${DOT_R}" data-vb-dot="${i}" style="--i:${i}"><title>${esc(title)}</title></circle>`);
    }
  });
  const chosen = new Set(labelledDots(g.dots, { shopperCents: g.shopper?.cents ?? null, centreCents: verdict.centreCents }));
  // D-260 (2026-11-11 walk, "Galleria 303G" twice): one shop's price seen on
  // several days is several dots with the same words; the words go on once.
  const seenText = new Set();
  const labels = placeLabels(
    g.dots
      // A sale shop is named first, then the shops nearest the shopper's own price.
      .map((d, i) => ({ i, x: d.x, text: chosen.has(i) ? dotLabel(d) : '', rank: d.kind === 'sale' ? 0 : 1 + Math.abs(d.x - (g.shopper?.x ?? d.x)) / 1000 }))
      .filter((l) => l.text && !seenText.has(l.text) && seenText.add(l.text)),
    // Amended 2026-12-03 (Aurik, "the price verdict screen is hard to read"): two rows, not three. The third
    // row ran under the first position's pinned Save and was cut in half on a phone; a name that fits in
    // neither row stays in the list under the chart, as before.
    { rows: 2, width: W, size: LABEL_SIZE },
  );
  // D-260: labels need clear space under the $ row, or they touch it; 15-unit type takes 22 and 19.
  const DOT_ROW0 = 22;
  const DOT_ROW_PITCH = 19;
  for (const l of labels) {
    p.push(`<text class="vb-dotlbl" x="${l.x}" y="${lblY + DOT_ROW0 + l.row * DOT_ROW_PITCH}" text-anchor="middle" data-vb-dotlbl="${l.i}">${esc(l.text)}</text>`);
  }

  // R-67: the shopper's price, a solid line from the base up to the curve, a dot where it meets the curve,
  // and the price in bold above it. Pinned past an end, the line ends in an arrow pointing off the chart
  // and the price says how far: "$17.99, 3x the typical price".
  if (g.shopper) {
    const s = g.shopper;
    const anchor = s.pinned === 'high' ? 'end' : s.pinned === 'low' ? 'start' : 'middle';
    // D-270 A8: the multiple reads as measured, so it is said only beside a measured bell (multipleShown).
    const text = [format(s.cents), s.pinned && multipleShown(verdict) ? multiple : ''].filter(Boolean).join(', ');
    const half = labelWidth(text, YOU_SIZE) / 2;
    const labelX = s.pinned === 'high' ? W - 2 : s.pinned === 'low' ? 2 : r1(Math.min(W - 2 - half, Math.max(2 + half, s.x)));
    // D-244: pinned at an end, the label runs inward across the curve, so it sits above the peak instead.
    const labelY = r1(Math.max(YOU_SIZE, s.pinned ? Math.min(s.curveY - YOU_R - 6, g.top - 8) : s.curveY - YOU_R - 6));
    const arrow = s.pinned
      ? (() => {
          const dir = s.pinned === 'high' ? 1 : -1;
          const ay = r1((s.curveY + g.baseY) / 2);
          return `<path class="vb-arrow" d="M${r1(s.x - dir * 7)} ${r1(ay - 6)}L${s.x} ${ay}L${r1(s.x - dir * 7)} ${r1(ay + 6)}"/>`;
        })()
      : '';
    p.push(
      `<g class="vb-you${s.pinned ? ' vb-pinned' : ''}" data-vb-you="${s.cents}"${s.pinned ? ` data-vb-pin="${s.pinned}"` : ''}>` +
        `<line class="vb-guide" x1="${s.x}" y1="${s.curveY}" x2="${s.x}" y2="${g.baseY}"/>` +
        arrow +
        `<circle class="vb-youdot" cx="${s.x}" cy="${s.curveY}" r="${YOU_R}"/>` +
        `<text class="vb-youlbl" x="${labelX}" y="${labelY}" text-anchor="${anchor}">${esc(text)}</text>` +
        `</g>`,
    );
  }
  const lastRow = labels.reduce((m, l) => Math.max(m, l.row), 0);
  const h = lblY + (labels.length ? DOT_ROW0 + 4 + lastRow * DOT_ROW_PITCH : 8);
  return `<figure class="vbell" data-verdict-bell data-mu="${r1(g.domain.mu * 1000) / 1000}" data-sigma="${verdict.sigmaLog}">
    <svg viewBox="0 0 ${W} ${Math.round(h)}" width="100%" role="img" aria-label="${esc(alt)}" focusable="false">${p.join('')}</svg>
    ${band ? `<figcaption class="vb-cap">${esc(band)}</figcaption>` : ''}
  </figure>`;
}

/**
 * One frame between two verdicts, for a better answer arriving later (design
 * case 28, "a better one animates the bell into place"). Centre and spread are
 * eased on log price, the band with them; the dots and the shopper are the new
 * answer's from the first frame, so no price is ever drawn that neither answer
 * holds.
 */
export function tweenVerdict(from, to, k) {
  const e = k <= 0 ? 0 : k >= 1 ? 1 : 1 - (1 - k) ** 3;
  const lerp = (a, b) => a + (b - a) * e;
  const mu = lerp(Math.log(from.centreCents), Math.log(to.centreCents));
  return {
    ...to,
    centreCents: Math.exp(mu),
    sigmaLog: lerp(from.sigmaLog, to.sigmaLog),
    p10Cents: Math.exp(lerp(Math.log(from.p10Cents), Math.log(to.p10Cents))),
    p90Cents: Math.exp(lerp(Math.log(from.p90Cents), Math.log(to.p90Cents))),
  };
}
