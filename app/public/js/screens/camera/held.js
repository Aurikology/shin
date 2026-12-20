/**
 * THE ANSWER THAT IS ALREADY IN, before the shelf price is typed (the receipt design, 2026-12-20).
 *
 * A tap on a barcode sends the scan at once, with no price. Its answer is held here: the pill on the live camera
 * says "Good at $1.20 or less", the price pad says the same and follows the digits, and the verdict is drawn when
 * the price is confirmed or skipped. Pure string builders; the state lives in screens/camera.js (`held`).
 */
import { t } from '../../ui-strings.js';
import { escapeHtml } from '../../lib/dom.js';
import { money } from '../../lib/money.js';
import { icon } from '../../lib/icons.js';
import { usableRange } from '../../lib/catalogue-range.js';
import { asShown, roundEstimateCents, usableVerdict, zoneCuts, zoneFor } from '../../lib/verdict-chart.js';

/**
 * What an answer says about a price nobody has typed yet.
 *   out      the answer is not back
 *   verdict  the price where the word turns good, and the usual price
 *   range    a usual range that gives no verdict: no crossing point, so no word
 *   none     the product is known and no price is
 */
export function heldFacts(answer) {
  const v = usableVerdict(answer?.verdict);
  if (v) {
    // The same rounded centre the verdict draws from (R-42), so this line and the verdict cannot disagree.
    const base = asShown(v);
    return {
      kind: 'verdict',
      goodCents: Math.floor(zoneCuts(base.centreCents, base.thresholds).good),
      centreCents: base.centreCents,
      thresholds: base.thresholds,
      rough: base.confidence === 'low',
      currency: base.currency,
    };
  }
  const r = usableRange(answer?.range);
  if (r) return { kind: 'range', lowCents: r.lowCents, highCents: r.highCents, currency: r.currency ?? null };
  return { kind: 'none' };
}

/** A line with its figures in bold. The words are escaped; the figures are put in after. */
function withFigures(key, figures) {
  const marks = {};
  Object.keys(figures).forEach((k, i) => { marks[k] = `\u0001${i}\u0001`; });
  let html = escapeHtml(t(key, marks));
  Object.values(figures).forEach((f, i) => { html = html.replace(`\u0001${i}\u0001`, `<b>${escapeHtml(f)}</b>`); });
  return html;
}

const estimate = (cents, currency) => money(roundEstimateCents(cents), currency);

/** The line before a price is typed. */
function restLine(facts) {
  if (facts.kind === 'out') return `<span class="held-wait">${escapeHtml(t('held_checking'))}</span>`;
  if (facts.kind === 'verdict') {
    return withFigures(facts.rough ? 'held_good_rough' : 'held_good_at', { price: money(facts.goodCents, facts.currency) });
  }
  if (facts.kind === 'range') {
    return withFigures('held_usual_range', { low: estimate(facts.lowCents, facts.currency), high: estimate(facts.highCents, facts.currency) });
  }
  return escapeHtml(t('held_none'));
}

/**
 * The line under the price on the pad. `each` is the price each when a discount or a multi-buy is on.
 * With no facts (a pad opened for something nothing has answered yet) it says only the price each.
 */
export function padLiveHtml(facts, cents, each = '') {
  if (!facts) return escapeHtml(each);
  const rest = facts.kind === 'none' ? `<span data-pad-no-price>${escapeHtml(t('pad_no_price_yet'))}</span>` : restLine(facts);
  if (!(cents > 0)) return rest;
  if (facts.kind !== 'verdict') return each ? escapeHtml(each) : rest;
  const lead = each ? escapeHtml(each) : escapeHtml(t('held_usual', { price: estimate(facts.centreCents, facts.currency) }));
  return `${lead} · <b>${escapeHtml(t(`vd_zone_${zoneFor(cents, facts.centreCents, facts.thresholds)}`))}</b>`;
}

/** The pill over the live camera: the product, then what a good price is. One button, and it opens the pad. */
export function heldPillHtml({ name, facts }) {
  return `<button type="button" class="held-pill" data-act="held-price" data-held-kind="${facts.kind}">
      ${facts.kind === 'verdict' && !facts.rough ? icon('tick', 18) : ''}
      <span class="held-words">${name ? `<span class="held-name">${escapeHtml(name)}</span>` : ''}<span class="held-line">${restLine(facts)}</span></span>
    </button>`;
}
