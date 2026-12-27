/**
 * Past scans. Every verdict and refusal the user has seen, newest first.
 *
 * OLMA audit rows 69 and 70: a "Collection" screen is a scan history, not a
 * watchlist, and the exact bug that spun row 70 into a rule here is a card
 * showing "Fair Price" while the same scan's own result screen said
 * "Outrageous". The fix is structural, not visual: this screen renders every
 * row straight from the stored verdict or refusal object (`store.js`'s
 * `history`, written once by `recordVerdict` and never recomputed), so there
 * is only ever one verdict per scan to disagree with.
 *
 * Row faces never animate (AVATAR.md section 3, row 47). Tapping a row reopens
 * that verdict read-only: no share, no watch, nothing that acts on a scan that
 * already happened.
 *
 * ESCAPING. This file is where the app's one live self-XSS was: line 101 put
 * `h.query.text` -- the name the user types on the correction screen, or into
 * the camera's text route -- straight into `innerHTML`, so correcting an item
 * to `<img src=x onerror=alert(1)>` and opening this screen ran it. Every
 * interpolation of stored text now goes through `dom.js`'s `html` tag, and
 * `raw()` is used only for markup this file built itself (`faceSvg`,
 * `faceBlock`).
 */

import { faceSvg, faceBlock, headingWithFace, sellerOf, confidenceOf, tierOf, geminiWordFor } from '../shin.js';
import { money } from '../lib/money.js';
import { say, wordFor, refusalLabel } from '../voice.js';
import * as store from '../store.js';
import { escapeHtml, html, raw, ago, dateLabel, on } from '../lib/dom.js';
import { drawable, repainter, syncModal, modalKeys, onBackdrop } from '../lib/listscreen.js';
import { createDoubleTap } from '../lib/double-tap.js';
import { createUndoToast, undoNow, undoToastHtml } from '../lib/undo-toast.js';
import { pageBar, backButton, goBack, removeGlyph, rowChevron } from '../lib/pagebar.js';
import { t } from '../ui-strings.js';
import { cleanName } from '../lib/product-name.js';
import { answerOf, answerLook, answerWord, answerEstimateLabel, answerLine, rangeOf, rangeWord, rangeFigure } from '../lib/history-answer.js';
import { normalize } from '../lib/countries.js';

/*
 * The eight refusal reasons used to be a map here, described in this comment
 * as "plain screen labels, not Pexi speaking". They were duplicated copy:
 * voice.js already owned eight refusal keys covering the same eight reasons in
 * three voices, and this map wrote each of them a ninth time in one. They are
 * `refusal_label_*` in voice.js now and reached through `refusalLabel`, which
 * falls back to the plain word for a reason code that has no key yet.
 *
 * camera.js is the other place a refusal reason reaches a screen and it has
 * not had this treatment. That file belongs to another lane this pass.
 */

/** The name to show for a history entry, verdict or refusal. */
function labelOf(h) {
  return cleanName(rawLabelOf(h));
}
function rawLabelOf(h) {
  const isVerdict = h.result?.kind === 'verdict';
  return isVerdict ? h.result.identity.label : (h.result?.identity?.label || h.result?.label || h.query?.text || t('past_scans_unknown_item'));
}

/**
 * The search field shows from this many rows up. Under it the whole list fits
 * on a phone and a field would be chrome for its own sake.
 */
export const SEARCH_MIN = 8;

/**
 * Whether a history entry matches what was typed in the search field: every
 * word of the query found in the item's name or the shop, ignoring case and
 * accents ("creme" finds "Crème fraîche"). An empty query matches everything.
 */
export function matchesScan(h, query) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const isVerdict = h?.result?.kind === 'verdict';
  const hay = normalize([labelOf(h), isVerdict ? sellerOf(h.result) : null, h?.query?.text].filter(Boolean).join(' '));
  return words.every((w) => hay.includes(w));
}

/**
 * One past-scan row. Exported for `test/escape.test.mjs`: the row builder is
 * the boundary between stored text and `innerHTML`, and it needs no DOM to
 * assert on.
 */
export function row(h) {
  const isVerdict = h.result?.kind === 'verdict';
  /* D-240: a range answer with no verdict: its name, its label ("An estimate") and the range.
     No verdict word, no face that judges, no typical price. */
  const range = rangeOf(h);
  if (range) {
    const label = labelOf(h);
    const sub = [rangeWord(range), dateLabel(h.at)].join(' · ');
    return html`
    <div class="prow-wrap">
      <button type="button" class="row prow" data-open="${h.id}" data-fk="open:${h.id}"
              data-tier="unknown" data-conf="reading" data-range>
        ${raw(faceSvg('idle', { size: 'face-row' }))}
        <span class="row-n">
          <b class="row-title">${label}</b>
          <span class="row-sub">${sub}</span>
        </span>
        <span class="prow-p" data-range-figure>${rangeFigure(range)}</span>
        ${raw(rowChevron())}
      </button>
      <button type="button" class="rowdel prow-del" data-remove="${h.id}" data-fk="del:${h.id}">
        ${raw(removeGlyph())}
        <span class="sr-only">${t('past_scans_remove_of')} ${label}</span>
      </button>
    </div>`;
  }
  /* D07: a verdict-bell answer (catalogue-first, or a Gemini route that ended
     in the bell) wears the face and word the sheet gave it. */
  const answer = answerOf(h);
  const look = answer ? answerLook(answer) : null;
  const face = look ? look.face : isVerdict ? tierOf(h.result.tier).face : 'unknown';
  const label = labelOf(h);
  const askingCents = answer ? (answer.askingCents ?? h.query?.askingCents) : isVerdict ? h.result.askingCents : h.query?.askingCents;
  const seller = isVerdict ? sellerOf(h.result) : null;
  const sub = [seller, dateLabel(h.at)].filter(Boolean).join(' · '); // R-96: throws on a missing date
  // OLMA row 70: the row's face carries the same solid-vs-hollow confidence
  // treatment the verdict sheet gave it. confidenceOf already returns the
  // "refuses" band for a non-verdict result, so this is one call for both
  // shapes of row, never a second opinion recomputed from nothing.
  const conf = look ? { level: look.level } : confidenceOf(h.result);
  const tierId = look ? look.tier : isVerdict ? h.result.tier : 'unknown';

  // `data-fk` is the focus key listscreen.js's repainter restores by, built
  // from the entry's own id so it survives another row being deleted above it.
  return html`
    <div class="prow-wrap">
      <button type="button" class="row prow" data-open="${h.id}" data-fk="open:${h.id}"
              data-tier="${tierId}" data-conf="${conf.level}">
        ${raw(faceSvg(face, { size: 'face-row' }))}
        <span class="row-n">
          <b class="row-title">${label}</b>
          <span class="row-sub">${sub}</span>
        </span>
        <span class="prow-pw">
        ${raw(typeof askingCents === 'number'
          ? html`<span class="prow-p">${money(askingCents)}</span>`
          : html`<span class="prow-p prow-p--none">${t('past_scans_no_price')}</span>`)}
        ${raw(answer?.zone ? html`<span class="prow-w">${answerWord(answer)}</span><span class="prow-est">${answerEstimateLabel(answer)}</span>` : '')}
        </span>
        ${raw(rowChevron())}
      </button>
      <button type="button" class="rowdel prow-del" data-remove="${h.id}" data-fk="del:${h.id}">
        ${raw(removeGlyph())}
        <span class="sr-only">${t('past_scans_remove_of')} ${label}</span>
      </button>
    </div>`;
}

/**
 * The read-only reopened verdict, AVATAR.md's per-scan face and tier, replayed
 * rather than an error.
 *
 * `role="dialog"`, `aria-modal`, the focus trap, Escape and focus return are
 * added after mount by `listscreen.js`'s `syncModal` and `modalKeys`: they were
 * the same five omissions on both of this app's modals, so there is one
 * implementation rather than two.
 */
export function detail(h) {
  const isVerdict = h.result?.kind === 'verdict';

  /* D-240: a range answer reopened: its label, the range, the price on the tag if one was typed. Never a verdict. */
  const range = rangeOf(h);
  if (range) {
    return html`
      <div class="pmodal" data-act="modal" data-pmodal="range">
        <div class="pmodal-card" data-tier="unknown" tabindex="-1">
          ${raw(faceBlock('idle', { size: 'face-verdict' }))}
          <h2>${rangeWord(range)}</h2>
          <p class="said">${rangeFigure(range)}</p>
          ${raw(typeof range.askingCents === 'number' ? html`<p class="pmodal-conf">${t('cam_gem_shelf', { label: money(range.askingCents, range.currency) })}</p>` : '')}
          <p class="pmodal-meta">${labelOf(h)} · ${ago(h.at)}</p>
          <button type="button" class="linky" data-act="close-detail">${t('close')}</button>
        </div>
      </div>`;
  }

  /* One template for the two shapes that carry a verdict: the older `verdict`
     result, and a verdict-bell answer (D07), which wears the face and word the
     sheet gave it. */
  const answer = answerOf(h);
  if (isVerdict || answer) {
    let view;
    if (answer) {
      const look = answerLook(answer);
      view = {
        tier: look.tier,
        face: look.face,
        word: answerWord(answer),
        estimate: answerEstimateLabel(answer),
        said: answerLine(answer),
        meta: `${labelOf(h)} · ${ago(h.at)}`,
      };
    } else {
      const v = h.result;
      const source = sellerOf(v);
      view = {
        tier: v.tier,
        face: tierOf(v.tier).face,
        word: wordFor(v.tier),
        said: say(v.tier, { asking: money(v.askingCents), usual: money(v.spread.medianCents) }),
        meta: `${v.identity.label}${source ? ` · ${source}` : ''} · ${ago(h.at)}`,
      };
    }

    // The verdict, its percentage line, the item and the date (2026-10-10 audit
    // row 29): no doubt sentence, no repeated range line and no "nothing here
    // changes" note, which only repeated the hedges the sheet no longer says.
    return html`
      <div class="pmodal" data-act="modal" data-pmodal="verdict">
        <div class="pmodal-card" data-tier="${view.tier}" tabindex="-1">
          ${raw(faceBlock(view.face, { size: 'face-verdict' }))}
          <h2>${view.word}</h2>
          ${view.estimate ? raw(`<p class="vd-estimate" data-vd-estimate>${escapeHtml(view.estimate)}</p>`) : ''}
          <p class="said">${view.said}</p>
          <p class="pmodal-meta">${view.meta}</p>
          <button type="button" class="linky" data-act="close-detail">${t('close')}</button>
        </div>
      </div>`;
  }

  /*
   * A Gemini answer, reopened. The stored row keeps two plain facts beside it
   * (`query.answered`, `query.zone`, written when the answer landed), so the
   * heading is the word the sheet headlined it with and the wire is never
   * opened here. It is not a refusal and must not be headed as one.
   */
  if (h.result?.kind === 'gemini') {
    const conf = confidenceOf(h.result);
    return html`
      <div class="pmodal" data-act="modal" data-pmodal="answer">
        <div class="pmodal-card" data-tier="unknown" tabindex="-1">
          ${raw(faceBlock('unknown', { size: 'face-verdict' }))}
          <h2>${geminiWordFor(h)}</h2>
          <p class="pmodal-meta">${h.query?.text ?? t('past_scans_unknown_item')} · ${ago(h.at)}</p>
          ${raw(conf.label ? html`<p class="pmodal-conf">${conf.label}</p>` : '')}
          <button type="button" class="linky" data-act="close-detail">${t('close')}</button>
        </div>
      </div>`;
  }

  const r = h.result;
  return html`
    <div class="pmodal" data-act="modal" data-pmodal="refusal">
      <div class="pmodal-card" data-tier="unknown" tabindex="-1">
        ${raw(faceBlock('unknown', { size: 'face-verdict' }))}
        <h2>${refusalLabel(r?.reason)}</h2>
        <p class="pmodal-meta">${h.query?.text ?? t('past_scans_unknown_item')} · ${ago(h.at)}</p>
        <p class="said">${r?.detail ?? ''}</p>
        <button type="button" class="linky" data-act="close-detail">${t('close')}</button>
      </div>
    </div>`;
}

export default {
  id: 'pastscans',
  title: 'Past scans',
  titleKey: 'past_scans',

  render(root, ctx) {
    let openId = null;
    /* D-268 D21: the open undo bar after a removal, or null. Up here with the other state so a repaint never reads it before it exists. */
    let undo = null;
    /** The focus key of the row that opened the dialog, so closing it puts the
     *  user back on that row rather than at the top of the document. */
    let returnKey = null;
    /*
     * `error` is real and reachable: a `history` entry stored by an older build
     * can be any shape, and one that throws while its row is built used to take
     * the whole screen down to router.js's exception page. `loading` is written
     * and NOT reached in this build -- `store.get()` is synchronous
     * localStorage -- and is stated as such rather than left to be found. See
     * the longer note in watchlist.js.
     */
    /*
     * An unreadable store is an error, not an empty list. store.loadFault()
     * says whether the last read failed to parse or was blocked outright; if
     * it did, this screen opens in its error state rather than drawing "you
     * have saved nothing" over somebody's actual data.
     */
    let phase = store.loadFault() ? 'error' : 'ready';
    /** What is typed in the search field; kept across repaints, never stored. */
    let query = '';

    /** The rows that match the search, or the one line that says none do. */
    function listBody(list) {
      const shown = list.filter((h) => matchesScan(h, query));
      return shown.length
        ? shown.map(row).join('')
        : html`<p class="fineprint plist-none" role="status">${t('past_scans_no_match')}</p>`;
    }

    function paint() {
      const list = phase === 'ready' ? drawable(store.get().history, row, 'Past scans') : store.get().history;
      const open = openId ? list.find((h) => h.id === openId) : null;

      /*
       * The heading's face (2026-10-10 audit row 27, then RULINGS.md "Avatar /
       * mascot and competitor-inspired design"): the bubble above the rows read
       * the newest row back, so its words went; the mascot stays, small and inline
       * beside the heading, wearing the newest scan's own face. Only with rows: the
       * empty state has its own asleep face. Worked out inside the ready branch, so
       * a stored entry that throws lands in the error state.
       */
      function headFace() {
        const last = list[0];
        const lastAnswer = answerOf(last);
        return lastAnswer ? answerLook(lastAnswer).face : last?.result?.kind === 'verdict' ? tierOf(last.result.tier).face : 'unknown';
      }
      const heading = `<h1>${escapeHtml(t('past_scans'))}</h1>`;
      // Receipt design 2026-12-20: the kit's centred title, with no face beside it (headFace stays for the empty state's mood).
      const title = heading;
      let body;
      if (phase === 'loading') {
        body = html`<div class="list-state"><p class="fineprint">${say('pastscans_loading')}</p></div>`;
      } else if (phase === 'error') {
        // Receipt design 2026-12-21: the empty state's shape (Pexi, the line, the black pill), Pexi unsure, not asleep.
        body = html`
          <div class="list-state empty">
            ${raw(faceBlock('unknown', { size: 'face-verdict' }))}
            <p>${say('pastscans_failed')}</p>
            <button type="button" class="btn btn--primary linky-retry" data-act="retry" data-fk="retry:pastscans">${t('try_again')}</button>
          </div>`;
      } else if (list.length) {
        const search = list.length >= SEARCH_MIN
          ? html`
            <label class="plist-search">
              <span class="sr-only">${t('past_scans_search')}</span>
              <input type="search" class="field plist-q" data-q data-fk="search:pastscans" autocomplete="off"
                     autocapitalize="off" spellcheck="false" enterkeyhint="search"
                     placeholder="${t('past_scans_search')}" value="${query}">
            </label>`
          : '';
        body = html`
          ${raw(search)}
          <div class="plist" data-plist>${raw(listBody(list))}</div>`;
      } else {
        body = html`
          <div class="empty">
            ${raw(faceBlock('asleep', { size: 'face-verdict' }))}
            <p>${say('pastscans_empty')}</p>
            <button type="button" class="btn btn--primary" data-act="camera">${t('nav_scan')}</button>
          </div>`;
      }

      root.innerHTML = html`
        <div class="page page-list">
          <header class="page-head">
            ${raw(backButton())}
            ${raw(title)}
          </header>

          ${raw(body)}

          ${raw(undo?.isOpen ? undoToastHtml(undo.label) : '')}

          ${raw(pageBar('watchlist'))}
        </div>
        ${raw(phase === 'ready' && open ? detail(open) : '')}`;
    }

    /** A row built from a malformed stored entry lands in this screen's own
     *  error state, not in router.js's exception page. */
    function safePaint() {
      if (phase === 'error') { paint(); return; }
      try {
        paint();
      } catch (err) {
        console.error('Past scans failed to render', err);
        phase = 'error';
        paint();
      }
    }

    const repaint = repainter(root, safePaint, syncModal);

    function closeModal() {
      openId = null;
      const back = returnKey;
      returnKey = null;
      repaint(back);
    }

    safePaint();
    syncModal(root);

    // One AbortController per render. This handler used to attach to the
    // persistent `#screen` and was never removed, so a second visit ran two
    // copies of it: two `store.removeScan` calls for one tap on a delete.
    const listeners = new AbortController();
    /* One guard for every row on this screen: after a tap the list moves, or a window opens, under the finger, so the
       second tap of a double tap lands on something else (lib/double-tap.js). */
    const doubleTap = createDoubleTap();

    on(root, 'click', (e) => {
      // Back is the browser's back, not a forward move dressed as one: router.js
      // pushes an entry on every `go`, so Saved is already the previous entry.
      if (e.target.closest('[data-act="back"]')) { goBack(ctx, 'watchlist'); return; }
      if (e.target.closest('[data-act="camera"]')) { ctx.go('camera'); return; }
      if (e.target.closest('[data-act="progress"]')) { ctx.go('progress'); return; } // the bar, 2026-11-22
      if (e.target.closest('[data-act="watchlist"]')) { ctx.go('watchlist'); return; }
      if (e.target.closest('[data-act="you"]')) { ctx.go('you'); return; }
      if (e.target.closest('[data-act="retry"]')) { phase = store.reload() ? 'error' : 'ready'; repaint(); return; }

      // Clicking the modal's own backdrop closes it; clicking the card must
      // not. This used to be `e.target.dataset.act === 'modal'`, true only when
      // the pointer was over the overlay element and nothing else.
      const backdrop = onBackdrop(e);
      if ((backdrop || e.target.closest('[data-remove], [data-open]')) && doubleTap.again('row')) return;
      if (e.target.closest('[data-act="close-detail"]') || backdrop) { closeModal(); return; }

      if (e.target.closest('[data-act="undo-remove"]')) {
        undoNow(undo, 'pastscans');
        undo = null;
        repaint();
        return;
      }

      /* D-268 D21 (2026-11-11 walk): a past scan went with no confirmation and no undo. Same as
         Saved (R-93, R-94): no confirmation, because it can be undone for four seconds. */
      const del = e.target.closest('[data-remove]');
      if (del) {
        const id = del.dataset.remove;
        store.removeScan(id);
        undo?.close();
        undo = createUndoToast({
          label: t('removed_toast'),
          restore: () => store.restoreRemoved('scan', id),
          onClose: () => { if (!listeners.signal.aborted) repaint(); },
        });
        repaint();
        return;
      }

      const open = e.target.closest('[data-open]');
      if (open) { openId = open.dataset.open; returnKey = open.dataset.fk ?? null; repaint(); }
    }, listeners.signal);

    // Typing filters the rows in place, so the field keeps its focus and caret.
    on(root, 'input', (e) => {
      if (!e.target.matches('[data-q]')) return;
      query = e.target.value;
      const box = root.querySelector('[data-plist]');
      if (box) box.innerHTML = listBody(store.get().history);
    }, listeners.signal);

    on(document, 'keydown', modalKeys(root, () => openId !== null, closeModal), listeners.signal);

    // R-94: the four seconds stop while a finger is on the bar and carry on with what was left.
    const overToast = (e) => e.target?.closest?.('[data-list-toast]');
    root.addEventListener('pointerdown', (e) => { if (overToast(e)) undo?.press(); }, { signal: listeners.signal });
    for (const type of ['pointerup', 'pointercancel']) {
      root.addEventListener(type, () => undo?.release(), { signal: listeners.signal });
    }

    // Wrapped, not passed: subscribers are called with the new state, and
    // `repaint`'s first argument is a focus key to prefer.
    const unsub = store.subscribe(() => repaint());
    return () => {
      unsub();
      listeners.abort();
      undo?.close(); // its timers stop with the screen
    };
  },
};
