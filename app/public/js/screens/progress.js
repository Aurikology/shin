/**
 * Progress: where the shopper sees their record grow. Aurik, 2026-11-22, with Cal AI's Progress tab as
 * the reference: "show the users they are saving more than the average person. documenting every
 * purchase. the plus is where they can click to open their camera again."
 *
 * What is on it, top to bottom (the receipt design's Activity, 2026-12-20):
 *   1. The violet field: 30 days / 6 months / everything, the total under the typical price on the scans
 *      marked Bought, the running receipt, and that total as six barcodes. A tapped barcode shows its own
 *      total and its own purchases.
 *   2. The torn receipt: one sentence against the typical shopper, the recent scans with a Bought switch
 *      each (that is how a purchase is documented), and the ways on: every past scan, the saved items.
 * The dock below holds Progress, the scan button and Settings.
 *
 * The number's rules (honest spread, sure scans only, never the word "saved") are lib/progress.js's.
 * All text is chrome, t('prog_*'), English and French.
 */

import * as store from '../store.js';
import { escapeHtml, on, ago } from '../lib/dom.js';
import { t } from '../ui-strings.js';
import { locale } from '../lib/locale.js';
import { money } from '../lib/money.js';
import { pageBar, rowChevron } from '../lib/pagebar.js';
import { progressStats, countable, RANGES } from '../lib/progress.js';
import { answerOf, answerWord, answerLook } from '../lib/history-answer.js';
import { track } from '../track.js';
import { faceBlock, poseHtml } from '../shin.js';
import { icon } from '../lib/icons.js';
import { countUp } from '../lib/count-up.js';
import { createDoubleTap } from '../lib/double-tap.js';
import { haptic, reportHapticFault } from '../lib/haptics.js';

const RANGE_KEY = 'pexi.progress.range';

function savedRange() {
  try {
    const r = localStorage.getItem(RANGE_KEY);
    return RANGES.includes(r) ? r : '30d';
  } catch { return '30d'; }
}

/** The name a row shows. */
function nameOf(h) {
  const a = answerOf(h);
  return (a?.label || h?.query?.name || h?.query?.text || '').trim() || t('cam_unlabelled_item');
}

/** A bar's date: "Dec 5" on the first bar and whenever the month turns, "10" between; a month is its short name. */
function barDay(at, opts) {
  return new Intl.DateTimeFormat(locale() === 'fr' ? 'fr-CA' : 'en-CA', opts).format(new Date(at));
}
function barLabel(bars, i) {
  const { from, unit } = bars[i];
  if (unit === 'month') return barDay(from, { month: 'short' });
  if (unit === 'months') return barDay(from, { month: 'short', year: '2-digit' });
  const turned = i === 0 || new Date(from).getMonth() !== new Date(bars[i - 1].from).getMonth();
  return barDay(from, turned ? { month: 'short', day: 'numeric' } : { day: 'numeric' });
}
/** The same span in full, for a screen reader: "Dec 5 to Dec 9", "December 2026". */
function barSpan({ from, to, unit }) {
  if (unit === 'month') return barDay(from, { month: 'long', year: 'numeric' });
  const opts = unit === 'day' ? { month: 'short', day: 'numeric' } : { month: 'short', year: 'numeric' };
  return t('prog_bar_span', { from: barDay(from, opts), to: barDay(to - 1, opts) });
}

/**
 * The period's total as six barcodes, each as tall as its share of the tallest. The tallest is black until one is
 * tapped; then that one is. A span with no buy keeps a stub, so the dates have something to stand under.
 */
export function chartHtml(bars, currency, picked = null) {
  const max = Math.max(...bars.map((b) => b.underCents), 1);
  const top = bars.findIndex((b) => b.underCents === max);
  return `<div class="prog-chart" role="group" aria-label="${escapeHtml(t('prog_chart_h'))}">${bars.map((b, i) => `
      <button type="button" class="prog-bar${i === (picked ?? top) ? ' on' : ''}" data-bar="${i}" aria-pressed="${i === picked}"
          aria-label="${escapeHtml(t('prog_bar_label', { span: barSpan(b), amount: money(b.underCents, currency), n: String(b.buys) }))}">
        <span class="prog-code" style="--h:${Math.max(5, Math.round((b.underCents * 100) / max))}%">${'<i></i>'.repeat(6)}</span>
        <span class="prog-bar-l">${escapeHtml(barLabel(bars, i))}</span>
      </button>`).join('')}</div>`;
}

function vsLine(s) {
  /* 2026-11-25 (Aurik: "how much they have saved compared to the typical shopper"): shown from the
     first visit, so the comparison is there before the first Bought mark says how to fill it. */
  if (!s.buys || s.vsTypicalPct === null) return `<p class="prog-vs prog-vs-none">${escapeHtml(t('prog_vs_none'))}</p>`;
  const pct = Math.abs(s.vsTypicalPct);
  const key = s.vsTypicalPct < 0 ? 'prog_vs_less' : s.vsTypicalPct > 0 ? 'prog_vs_more' : 'prog_vs_even';
  const tier = s.vsTypicalPct < 0 ? 'good' : s.vsTypicalPct > 0 ? 'walk_away' : 'fair';
  const [before, mark, after = ''] = t(key, { pct: String(pct) }).split('|');
  return `<p class="prog-vs" data-tier="${tier}">${escapeHtml(before)}${mark ? `<span class="highlight">${escapeHtml(mark)}</span>` : ''}${escapeHtml(after)}</p>`;
}

function rowHtml(h) {
  const a = countable(h);
  const any = answerOf(h);
  const word = any ? answerWord(any) : '';
  const tier = any ? answerLook(any).tier : 'unknown';
  const line = a
    ? t('prog_row_vs', { paid: money(a.askingCents, a.currency), typical: money(a.centreCents, a.currency) })
    : t('prog_row_noprice');
  const bought = h.bought === true;
  const name = nameOf(h);
  return `<li class="prog-row" data-row="${escapeHtml(h.id)}" data-tier="${escapeHtml(tier)}">
      <span class="thumb" aria-hidden="true">${escapeHtml([...name][0].toUpperCase())}</span>
      <div class="prog-row-t">
        <b>${escapeHtml(name)}</b>
        <span>${escapeHtml(line)}</span>
        <span>${word ? `<em class="prog-tier">${escapeHtml(word)}</em>` : ''}${h.at ? `<time class="prog-time" datetime="${escapeHtml(h.at)}">${escapeHtml(ago(h.at))}</time>` : ''}</span>
      </div>
      ${a ? `<button type="button" class="prog-bought${bought ? ' on' : ''}" data-bought="${escapeHtml(h.id)}" data-haptic="own" role="switch"
          aria-checked="${bought}" aria-label="${escapeHtml(t('prog_mark_bought', { name }))}"><span>${icon(bought ? 'tick' : 'bag', 19)}</span>${escapeHtml(t('prog_bought'))}</button>` : ''}
    </li>`;
}

export default {
  id: 'progress',
  title: 'Progress',
  titleKey: 'prog_title',

  render(root, ctx) {
    const ac = new AbortController();
    const doubleTap = createDoubleTap();
    let range = savedRange();
    /** The barcode tapped, or null for the whole period. */
    let picked = null;

    function paint({ roll = false } = {}) {
      const st = store.get();
      const s = progressStats(st.history, { scanCount: st.scanCount });
      const cur = s.currency ?? (store.market()?.currency || null); // money() prints a bare number with none
      const all = st.history ?? [];
      const period = s.period(range);
      if (picked !== null && !period.bars[picked].buys) picked = null;
      const shown = picked === null ? period : period.bars[picked];
      const rows = picked === null ? all.slice(0, 20) : all.filter((h) => shown.ids.includes(h.id));
      root.innerHTML = `
      <div class="page page-list prog-page">
        <section class="prog-field tone" data-tier="unknown">
          <header class="page-head"><h1>${escapeHtml(t('prog_title'))}</h1>
            <button type="button" class="round page-act" data-act="watchlist" aria-label="${escapeHtml(t('prog_saved_items'))}">${icon('save', 20)}</button>
          </header>
          ${s.buys ? `<div class="chips prog-ranges" role="radiogroup" aria-label="${escapeHtml(t('prog_chart_h'))}">
            ${RANGES.map((r) => `<button type="button" class="chip${r === range ? ' on' : ''}" role="radio"
                aria-checked="${r === range}" data-range="${r}">${escapeHtml(t(`prog_range_${r}`))}</button>`).join('')}
          </div>` : ''}
          <div class="prog-sum${s.buys ? '' : ' prog-none'}">
            <p class="prog-under" data-prog-under>${escapeHtml(money(shown.underCents, cur))}</p>
            ${/* 2026-12-26 (Aurik: "show only $0.00 until the first purchase"): "Less than the typical shopper, on 0 buys" compared
                 nothing. A later period with no buy in it drops the claim too, and says it is on 0 buys. */
              shown.buys ? `<p class="prog-under-h">${escapeHtml(t('prog_under_h'))}</p>` : ''}
            ${s.buys ? `<p class="prog-under-sub">${escapeHtml(picked === null ? t('prog_under_sub', { n: String(shown.buys) }) : `${barSpan(shown)}, ${t('prog_under_sub', { n: String(shown.buys) })}`)}</p>` : ''}
            ${poseHtml('coin', 'prog-who')}
          </div>
          ${s.buys ? chartHtml(period.bars, cur, picked) : '' /* 2026-12-09: before the first buy there is nothing to chart */}
        </section>

        <section class="prog-paper paper tear">
          ${vsLine(shown)}
          <div class="prog-h">
            <h2 class="sect-h">${escapeHtml(t(picked === null ? 'prog_recent_h' : 'prog_bar_h'))}</h2>
            ${picked === null ? '' : `<button type="button" class="linky" data-act="bar-clear">${escapeHtml(t('prog_bar_clear'))}</button>`}
          </div>
          ${picked === null ? `<p class="meta prog-count"><span data-prog-week>${s.scansWeek}</span> ${escapeHtml(t('prog_scans_week'))} · ${escapeHtml(t('prog_scans_total', { n: String(s.scansTotal) }))}</p>` : ''}
          ${rows.length
            ? `<ul class="prog-list">${rows.map(rowHtml).join('')}</ul>`
            : /* Cal AI ledger C6 (2026-12-09): the way on is in it, as Past scans and Saved draw */
              `<div class="empty prog-empty-card">
                ${faceBlock('asleep', { size: 'face-ack' })}
                <p>${escapeHtml(t('prog_empty'))}</p>
                <button type="button" class="btn btn--primary" data-act="camera">${escapeHtml(t('nav_scan'))}</button>
              </div>`}
          <div class="ilist prog-links">
            <button type="button" class="ilist-row" data-act="pastscans"><span class="ilist-l">${escapeHtml(t('prog_all_scans'))}</span>${rowChevron()}</button>
            <button type="button" class="ilist-row" data-act="watchlist"><span class="ilist-l">${escapeHtml(t('prog_saved_items'))}</span>${rowChevron()}</button>
          </div>
          <p class="fineprint">${escapeHtml(t('prog_fine'))}</p>
        </section>

        ${pageBar('progress')}
      </div>`;
      if (roll && root.querySelector) {
        /* Cal AI ledger C8: the scan count rolls up when the screen opens; a Bought tap repaints still.
           Never the dollar total: a price never counts up (DESIGN.md section 6). */
        countUp(root.querySelector('[data-prog-week]'), s.scansWeek, String);
      }
    }

    paint({ roll: true });

    /** Draw again where the shopper is: the page keeps its scroll and the pressed control its focus. */
    function repaint(focus) {
      const keep = root.querySelector('.page')?.scrollTop ?? 0;
      paint();
      const page = root.querySelector('.page');
      if (page) page.scrollTop = keep;
      root.querySelector(focus)?.focus?.({ preventScroll: true });
    }

    on(root, 'click', (e) => {
      const b = e.target.closest('[data-bought]');
      if (b) {
        const id = b.dataset.bought;
        if (doubleTap.again(id)) return;
        const now = b.getAttribute('aria-checked') !== 'true';
        store.setBought(id, now);
        // The same feel as Mark as bought on the answer.
        try { if (now) haptic('saved'); else haptic('press'); } catch (err) { reportHapticFault(err, 'saved'); }
        track('purchase_mark', { on: now });
        repaint(`[data-bought="${CSS.escape(id)}"]`);
        return;
      }
      const r = e.target.closest('[data-range]');
      if (r && root.contains(r)) {
        range = r.dataset.range;
        picked = null;
        try { localStorage.setItem(RANGE_KEY, range); } catch { /* private window */ }
        repaint(`[data-range="${range}"]`);
        return;
      }
      const bar = e.target.closest('[data-bar]');
      if (bar) {
        const i = Number(bar.dataset.bar);
        picked = picked === i ? null : i;
        repaint(`[data-bar="${i}"]`);
        return;
      }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'bar-clear') {
        const was = picked;
        picked = null;
        repaint(`[data-bar="${was}"]`);
      } else if (act === 'camera') ctx.go('camera');
      else if (act === 'you') ctx.go('you');
      else if (act === 'pastscans') ctx.go('pastscans');
      else if (act === 'watchlist') ctx.go('watchlist');
    }, ac.signal);

    return () => ac.abort();
  },
};
