/**
 * THE PRICE RULER (the receipt design, 2026-12-20): 55 bars from cheap to dear with a marker where the shopper's
 * price falls. It took the place of the bell chart; the numbers behind it are the same (verdict-chart.js).
 *
 * The axis is log price with the typical price in the middle. It always reaches past the great and pricey cuts, so
 * every word the app can say has bars of its own, and the bar under the marker always has the colour of the word
 * (D12; price-ruler.test.mjs walks every price). Pure: no DOM, no clock.
 */
import { roundEstimateCents, zoneCuts, zoneFor } from './verdict-chart.js';

export const BARS = 55;
/** The slider moves in half bars. */
export const STEPS = (BARS - 1) * 2;

const pos = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

/**
 * @param {object} verdict  drawn through `asShown`, so the centre is the rounded one on the screen
 * @param {number|null} cents  the price to mark; null marks nothing
 */
export function rulerGeometry(verdict, cents = null) {
  const c = verdict.centreCents;
  const cuts = zoneCuts(c, verdict.thresholds);
  const away = (x) => (pos(x) ? Math.abs(Math.log(x / c)) : 0);
  // Air past each cut, so "great" and "pricey" are bands and not a sliver at the edge.
  const base = Math.max(away(cuts.great) * 1.35, away(cuts.bad) * 1.6, away(verdict.p10Cents) * 1.12, away(verdict.p90Cents) * 1.12, 0.05);
  // A far price widens the axis a little and is then held at the edge, where the colour is still its own.
  const half = Math.min(base * 1.4, Math.max(base, away(cents) * 1.04));
  const at = (x) => (Math.log(x / c) / half + 1) / 2;
  const priceAt = (f) => c * Math.exp((f * 2 - 1) * half);
  const dear = (at(cuts.bad) + 1) / 2;

  const bars = Array.from({ length: BARS }, (_, i) => {
    const f = i / (BARS - 1);
    const zone = zoneFor(priceAt(f), c, verdict.thresholds);
    return { zone, tick: zone === 'great' ? 1 : zone === 'good' ? 2 : zone === 'reasonable' ? 3 : f < dear ? 4 : 5 };
  });

  const g = { bars, at, priceAt, half };
  return { ...g, mark: placeOn(g, verdict, cents) };
}

/** The price a slider position stands for, rounded the way an estimate is: a tried price is a round one. */
export function priceAtStep(verdict, step, cents = null) {
  const g = rulerGeometry(verdict, cents);
  return roundEstimateCents(Math.max(1, g.priceAt(Math.min(1, Math.max(0, step / STEPS)))));
}

/** Label centres as percents, pushed apart just enough not to overlap and kept inside. */
export function spreadPercents(xs, { minGap = 31, edge = 13 } = {}) {
  const [a, b, c] = xs.map((x) => x * 100);
  const mid = Math.min(100 - edge - minGap, Math.max(edge + minGap, b));
  return [Math.max(edge, Math.min(a, mid - minGap)), mid, Math.min(100 - edge, Math.max(c, mid + minGap))].map((x) => Math.round(x * 10) / 10);
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The markup. Every word arrives localised: `alt` says in words where the price falls, `mark` is the marker's word
 * ("You", "Goal"), `ends` are the three labels `{word, price}`, `tryLabel` names the slider and `value` is what a
 * screen reader hears for its position. `anchorCents` fixes the axis while a price is being tried, so the bars do
 * not move under the finger.
 */
export function rulerHtml(verdict, { cents = null, anchorCents = cents, mark = '', ends = [], alt = '', tryLabel = '', value = '', still = false } = {}) {
  const g = rulerGeometry(verdict, anchorCents);
  const m = placeOn(g, verdict, cents);
  const xs = spreadPercents([g.at(verdict.p10Cents), 0.5, g.at(verdict.p90Cents)]);
  return `<div class="ruler${still ? ' is-still' : ''}" role="group" aria-label="${esc(alt)}">
    <div class="ruler-scale"${m ? ` style="--at:${(m.bar / (BARS - 1)).toFixed(4)}"` : ''}>
      ${g.bars.map((b) => `<i data-tick="${b.tick}" data-z="${b.zone}"></i>`).join('')}
      ${m ? `<span class="ruler-mark" data-ruler-mark data-bar="${m.bar}" data-z="${m.zone}"${m.pinned ? ` data-pinned="${m.pinned}"` : ''} aria-hidden="true">${esc(mark)}</span>` : ''}
      <input type="range" class="ruler-try" data-ruler min="0" max="${STEPS}" step="1" value="${m ? m.bar * 2 : BARS - 1}" aria-label="${esc(tryLabel)}" aria-valuetext="${esc(value)}">
    </div>
    <div class="ruler-labels">${ends.map((e, i) => `<span style="left:${xs[i]}%">${esc(e.word)}<b>${esc(e.price)}</b></span>`).join('')}</div>
  </div>`;
}

/** The bar a price stands on: the nearest one of its own word, never more than one bar from where it falls. */
export function placeOn(g, verdict, cents) {
  if (!pos(cents)) return null;
  const zone = zoneFor(cents, verdict.centreCents, verdict.thresholds);
  const want = Math.min(1, Math.max(0, g.at(cents))) * (BARS - 1);
  let bar = -1;
  g.bars.forEach((b, i) => {
    if (b.zone === zone && (bar < 0 || Math.abs(i - want) < Math.abs(bar - want))) bar = i;
  });
  return { bar: bar < 0 ? Math.round(want) : bar, zone, pinned: g.at(cents) < 0 ? 'low' : g.at(cents) > 1 ? 'high' : null };
}
