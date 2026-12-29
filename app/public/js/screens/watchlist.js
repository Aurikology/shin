/**
 * Saved. The only screen in the app that is a list.
 *
 * The shutter travels here at a reduced size, because the primary act is never
 * more than one tap away from anywhere. A list that traps you is how a camera
 * app quietly becomes a database.
 *
 * A drop is always stated against the regular price. Stating it against a capped
 * promotion presents a loss leader as the going rate, which is a bug this project
 * has already had once.
 *
 * The page is called "Saved," not "Watching": there is no re-queryable price
 * source in v1 (FLAGS.feed), so a name that reads as an ongoing promise is a
 * promise the app cannot keep. What is real is what got saved, at what price,
 * from what seller, on what day, and that is what the header and every row say.
 *
 * ESCAPING. Every row on this screen is built with `dom.js`'s `html` tagged
 * template rather than a bare template literal, so `w.label` (which the user
 * types on the correction screen) and `w.askingSeller` (which comes off the
 * engine) cannot become markup. `raw()` is the only way past it and is used
 * only for HTML this file did not get from the store: `faceSvg`, `faceBlock`.
 * The bug this closes was live in `pastscans.js`; the same
 * interpolations were here.
 */

import { faceSvg, faceBlock, headingWithFace, animateFace, confidenceOf, sellerOf, tierOf } from '../shin.js';
import { money } from '../lib/money.js';
import { say, wordFor } from '../voice.js';
import * as store from '../store.js';
import { FLAGS } from '../flags.js';
import { escapeHtml, html, raw, ago, dateLabel, on } from '../lib/dom.js';
import { attachSwipe } from '../lib/swipe.js';
import { createDoubleTap } from '../lib/double-tap.js';
import { createUndoToast, undoNow, undoToastHtml } from '../lib/undo-toast.js';
import { drawable, repainter, syncModal, modalKeys, onBackdrop } from '../lib/listscreen.js';
import { pageBar, rowChevron, removeGlyph } from '../lib/pagebar.js';
import { hasValidCheckDigit } from '../lib/gtin.js';
import { t } from '../ui-strings.js';
import { cleanName } from '../lib/product-name.js';
import { answerOf, isAnswer, answerLook, answerWord, answerEstimateLabel, answerLine, rangeOf, isRangeAnswer, rangeWord, rangeFigure } from '../lib/history-answer.js';

/**
 * The most recent history entry whose answer matches a saved row's id: a
 * verdict row by its identity, or a verdict-bell row by the key it was saved
 * under (D07).
 */
function matchFor(history, id) {
  return history.find((h) => (h.result?.kind === 'verdict' && h.result.identity?.id === id) || answerOf(h)?.id === id || rangeOf(h)?.id === id) ?? null;
}

/**
 * The bell snapshot a saved row opens with: the one the row carries (written
 * at the moment of Save, so it survives the hundred-scan history cap), else the
 * one its scan left in history.
 */
function answerFor(w, match) {
  return (w.answer && isAnswer(w.answer) ? w.answer : null) ?? answerOf(match);
}

/** D-240: the range snapshot a saved range answer carries, else the one its scan left in history. */
function rangeFor(w, match) {
  return (isRangeAnswer(w.answer) ? w.answer : null) ?? rangeOf(match);
}

/**
 * One saved row.
 *
 * Exported for `test/escape.test.mjs`: the row builders are the boundary
 * between stored text and `innerHTML`, so they are the thing worth asserting
 * on, and asserting on them needs no DOM.
 */
export function row(w, history) {
  /* D-240: a saved range answer: the name, its label and the range. No usual price, no delta, no verdict face. */
  const range = answerFor(w, matchFor(history, w.id)) ? null : rangeFor(w, matchFor(history, w.id));
  if (range) {
    const savedOnR = dateLabel(w.savedAt);
    return html`
    <div class="wrow-wrap" data-swipe-row>
      <button type="button" class="row wrow" data-open="${w.id}" data-fk="open:${w.id}" data-tier="unknown" data-conf="reading" data-range>
        ${raw(faceSvg('idle', { size: 'face-row' }))}
        <span class="row-n">
          <b class="row-title">${cleanName(w.label || range.label)}</b>
          <span class="row-sub">${rangeWord(range)} · ${t('wl_saved_on', { when: savedOnR })}</span>
        </span>
        <span class="wrow-p">
          ${typeof w.lastCents === 'number' ? money(w.lastCents, range.currency) : ''}
          <em data-range-figure>${rangeFigure(range)}</em>
        </span>
        ${raw(rowChevron())}
      </button>
      <button type="button" class="rowdel wrow-del" data-unwatch="${w.id}" data-fk="del:${w.id}">
        ${raw(removeGlyph())}
        <span class="wrow-del-t">${t('remove')}</span>
        <span class="sr-only">${cleanName(w.label || range.label)} ${t('saved_remove_from')}</span>
      </button>
    </div>`;
  }
  // OLMA row 70: when the saved row still has its original scan in history,
  // the row's face carries the same solid-vs-hollow confidence treatment the
  // verdict sheet gave it, not a second opinion recomputed from nothing.
  const match = matchFor(history, w.id);
  const answer = answerFor(w, match);
  // D20: a row saved with no price of its own falls back on the answer it was
  // saved under, so it never reads "--" and "no usual price" beside a verdict.
  const lastCents = typeof w.lastCents === 'number' ? w.lastCents : typeof answer?.askingCents === 'number' ? answer.askingCents : null;
  const usualCents = typeof w.usualCents === 'number' ? w.usualCents : typeof answer?.centreCents === 'number' ? answer.centreCents : null;
  const moved = lastCents !== null && usualCents !== null ? lastCents - usualCents : null;
  const cheaper = moved !== null && moved < 0;
  const look = answer ? answerLook(answer) : null;
  const conf = look ? { level: look.level } : match ? confidenceOf(match.result) : null;
  const tierId = look ? look.tier : match?.result?.kind === 'verdict' ? match.result.tier : null;

  // Row faces never animate (AVATAR.md section 5). D20: the face is the ZONE
  // WORD the sheet gave (Great, Good, Reasonable, Bad), through the one mapping
  // the sheet itself uses, never the sign of the price delta printed beside
  // the price: a Reasonable answer is the fair face even when the shelf price
  // sits a few cents under the typical one. A row with no answer on file (saved
  // by an older build) has no zone word to wear, so it wears the neutral face
  // rather than a verdict nobody gave.
  const face = look ? look.face : match?.result?.kind === 'verdict' ? tierOf(match.result.tier).face : 'idle';

  /* R-54: the difference is FROZEN. It is worked out from the price and the usual the row was saved
     with, never from a live estimate, and it is printed with the same currency as the price beside it
     and the date it was saved on (the sub line below), so it reads "$0.80 under the usual, saved Sep 9". */
  // D-268 D20: a usual with no shelf price of its own says the usual, not "no usual price".
  const delta = moved === null ? (usualCents !== null ? t('saved_usual_is', { usual: money(usualCents, answer?.currency) }) : t('saved_no_usual'))
    : moved === 0 ? t('saved_at_the_usual')
    : cheaper ? `▼ ${money(Math.abs(moved), answer?.currency)} ${t('saved_under_usual')}`
    : `▲ ${money(moved, answer?.currency)} ${t('saved_over_usual')}`;
  /* R-96: every row carries its date; one without a readable date throws (dateLabel) and the screen's
     guarded paint turns that into its own error state rather than printing "just now". */
  const savedOn = dateLabel(w.savedAt);

  // `data-fk` is the focus key the repainter finds this control by after a
  // full teardown. Built from the row's id, never its index, so it survives
  // another row being deleted above it.
  return html`
    <div class="wrow-wrap" data-swipe-row>
      <button type="button" class="row wrow" data-open="${w.id}" data-fk="open:${w.id}"
              ${raw(tierId ? `data-tier="${escapeHtml(tierId)}"` : '')}
              ${raw(conf ? `data-conf="${escapeHtml(conf.level)}"` : '')}>
        ${raw(faceSvg(face, { size: 'face-row' }))}
        <span class="row-n">
          <b class="row-title">${cleanName(w.label)}</b>
          <span class="row-sub">${w.askingSeller ? `${w.askingSeller} · ` : ''}${t('wl_saved_on', { when: savedOn })}</span>
        </span>
        <span class="wrow-p${cheaper ? ' good' : ''}">
          ${lastCents !== null ? money(lastCents, answer?.currency) : ''}
          <em>${delta}</em>
        </span>
        ${raw(rowChevron())}
      </button>
      <button type="button" class="rowdel wrow-del" data-unwatch="${w.id}" data-fk="del:${w.id}">
        ${raw(removeGlyph())}
        <span class="wrow-del-t">${t('remove')}</span>
        <span class="sr-only">${cleanName(w.label)} ${t('saved_remove_from')}</span>
      </button>
    </div>`;
}

/**
 * "Check a new price": the pad on this item, with no package in hand. The saved price stays as it was saved. Only for an item
 * saved by its barcode; one saved by name has nothing exact to ask about.
 */
const checkAgain = (w) => (hasValidCheckDigit(w.id)
  ? html`<button type="button" class="btn btn--primary" data-act="check-again" data-code="${w.id}">${t('saved_check_again')}</button>`
  : '');

/**
 * The read-only reopened item, mirroring pastscans.js's `detail(h)`: when
 * the row's own scan is still in history, this is the verdict it produced.
 * When it is not (the watch entry itself never carries the verdict, only
 * `{id, label, category, lastCents, askingSeller, usualCents, savedAt}`),
 * this shows the row's own saved fields and says plainly that is all there is.
 *
 * `role="dialog"`, `aria-modal` and the focus trap are added after mount by
 * `listscreen.js`'s `syncModal`, because they are the same five omissions on
 * both of this app's two modals and one implementation is enough.
 */
export function detailModal(w, match) {
  /* D07: a bell answer is on file with the row, so Saved opens with the verdict
     it was saved under, in the words and face the sheet used. One template with
     the older verdict result below. */
  const answer = answerFor(w, match);
  /* D-240: a saved range answer opens with its label and the range, never a verdict word or a typical price. */
  const range = answer ? null : rangeFor(w, match);
  if (range) {
    return html`
      <div class="pmodal" data-act="modal" data-pmodal="range">
        <div class="pmodal-card" data-tier="unknown" tabindex="-1">
          ${raw(faceBlock('idle', { size: 'face-verdict' }))}
          <h2>${rangeWord(range)}</h2>
          <p class="said">${rangeFigure(range)}</p>
          <p class="pmodal-meta">${cleanName(w.label || range.label)} · ${ago(match?.at ?? w.savedAt)}</p>
          ${raw(checkAgain(w))}
          <button type="button" class="btn btn--ghost" data-unwatch="${w.id}" data-fk="del-detail:${w.id}">${t('remove')}</button>
          <button type="button" class="linky" data-act="close-detail">${t('close')}</button>
        </div>
      </div>`;
  }
  if (answer || (match && match.result?.kind === 'verdict')) {
    let view;
    if (answer) {
      const look = answerLook(answer);
      view = {
        tier: look.tier,
        face: look.face,
        word: answerWord(answer),
        estimate: answerEstimateLabel(answer),
        said: answerLine(answer),
        meta: `${cleanName(w.label || answer.label)}${w.askingSeller ? ` · ${w.askingSeller}` : ''} · ${ago(match?.at ?? w.savedAt)}`,
      };
    } else {
      const v = match.result;
      const source = sellerOf(v);
      view = {
        tier: v.tier,
        face: tierOf(v.tier).face,
        word: wordFor(v.tier),
        said: say(v.tier, { asking: money(v.askingCents), usual: money(v.spread.medianCents) }),
        meta: `${v.identity.label}${source ? ` · ${source}` : ''} · ${ago(match.at)}`,
      };
    }
    // The verdict, its percentage line, the item and the date (2026-10-10 audit
    // row 29): no doubt sentence, no repeated range line, no "nothing here changes" note.
    return html`
      <div class="pmodal" data-act="modal" data-pmodal="scan">
        <div class="pmodal-card" data-tier="${view.tier}" tabindex="-1">
          ${raw(faceBlock(view.face, { size: 'face-verdict' }))}
          <h2>${view.word}</h2>
          ${view.estimate ? raw(`<p class="vd-estimate" data-vd-estimate>${escapeHtml(view.estimate)}</p>`) : ''}
          <p class="said">${view.said}</p>
          <p class="pmodal-meta">${view.meta}</p>
          ${raw(checkAgain(w))}
          <button type="button" class="btn btn--ghost" data-unwatch="${w.id}" data-fk="del-detail:${w.id}">${t('remove')}</button>
          <button type="button" class="linky" data-act="close-detail">${t('close')}</button>
        </div>
      </div>`;
  }

  // Raw facts, not escaped: this line goes through the `html` tag below, which
  // escapes every interpolation exactly once. The header bubble in `paint`
  // does the opposite and for the opposite reason -- see the comment there.
  const facts = {
    item: cleanName(w.label),
    seller: w.askingSeller ?? '',
    price: typeof w.lastCents === 'number' ? money(w.lastCents) : '--',
    day: ago(w.savedAt),
  };
  return html`
    <div class="pmodal" data-act="modal" data-pmodal="record">
      <div class="pmodal-card" data-tier="fair" tabindex="-1">
        ${raw(faceBlock('idle', { size: 'face-verdict' }))}
        <h2>${cleanName(w.label)}</h2>
        <p class="said">${say('watchlist_saved_only', facts)}</p>
        <p class="pmodal-meta">${facts.seller ? `${facts.seller} · ` : ''}${facts.day}</p>
        <p class="pmodal-note">${say('watchlist_no_history_note')}</p>
        ${raw(checkAgain(w))}
        <button type="button" class="btn btn--ghost" data-unwatch="${w.id}" data-fk="del-detail:${w.id}">${t('remove')}</button>
        <button type="button" class="linky" data-act="close-detail">${t('close')}</button>
      </div>
    </div>`;
}

/** The undo toast drawn above the page bar after a removal. Sticky, so it stays in view above the bar. */
export default {
  id: 'watchlist',
  title: 'Saved',
  titleKey: 'saved_title',

  render(root, ctx) {
    // AVATAR.md section 5 row 11's `wake` (list going from empty to one row)
    // played on the header face. That face left with its line (2026-10-10 audit
    // row 25): a face saying nothing between the heading and the rows read as
    // broken, and the rows wear their own faces. The empty state keeps its
    // asleep face and its own wake.
    let openId = null;
    /** The focus key of the row that opened the dialog, so closing it puts the
     *  user back on that row rather than at the top of the document. */
    let returnKey = null;
    /** The open undo toast after a removal (R-94), or null. Four seconds, paused while a finger is on it. */
    let undo = null;
    let mounted = true;
    /*
     * The three states this screen can be in.
     *
     * `error` is real and reachable: a `watchlist` or `history` entry stored by
     * an older build can be any shape, and one that throws while its row is
     * being built used to take the whole screen down to router.js's exception
     * page (FLAWS item 5, "shows the exception and offers no way out"). Now the
     * list says so in the same voice you.js uses when the engine does not
     * answer, and offers the retry that page does not.
     *
     * `loading` is written and NOT reached in this build, and that is stated
     * here rather than left to be discovered: `store.get()` is synchronous
     * localStorage, so there is no gap between asking and having. It exists
     * because the same three screens are where a re-queryable source lands
     * (FLAGS.feed), and because the copy for it should be decided once, beside
     * the error copy, not improvised on the day the read becomes a fetch.
     */
    /*
     * An unreadable store is an error, not an empty list. store.loadFault()
     * says whether the last read failed to parse or was blocked outright; if
     * it did, this screen opens in its error state rather than drawing "you
     * have saved nothing" over somebody's actual data.
     */
    let phase = store.loadFault() ? 'error' : 'ready';

    function paint() {
      const s = store.get();
      const list = phase === 'ready' ? drawable(s.watchlist, (w) => row(w, s.history), 'Saved') : s.watchlist;
      const dropped = list.filter(
        (w) => typeof w.lastCents === 'number' && typeof w.usualCents === 'number' && w.lastCents < w.usualCents,
      );
      const openEntry = openId ? list.find((w) => w.id === openId) : null;
      const openMatch = openEntry ? matchFor(s.history, openEntry.id) : null;

      /*
       * The heading's face (2026-10-10 audit row 25, then RULINGS.md "Avatar /
       * mascot and competitor-inspired design"): the bubble above the rows read
       * the newest row back word for word, so its words went; the mascot stays,
       * small and inline beside "Saved", wearing the newest row's face. Only with
       * rows: the empty state has its own asleep face, and two would be one too many.
       *
       * Worked out inside the ready branch, so a stored entry that throws here
       * lands in the error state rather than router.js's exception page.
       */
      function headFace() {
        const first = list[0];
        const moved = typeof first.lastCents === 'number' && typeof first.usualCents === 'number' ? first.lastCents - first.usualCents : null;
        const firstAnswer = answerFor(first, matchFor(s.history, first.id));
        return firstAnswer ? answerLook(firstAnswer).face : moved === null || moved === 0 ? 'fair' : moved < 0 ? 'good' : 'walk';
      }
      const heading = `<h1>${escapeHtml(t('saved_title'))}</h1>`;
      // Receipt design 2026-12-20: the kit's centred title, with no face beside it.
      const title = heading;
      let body;
      if (phase === 'loading') {
        body = html`<div class="list-state"><p class="fineprint">${say('watchlist_loading')}</p></div>`;
      } else if (phase === 'error') {
        // Receipt design 2026-12-21: the empty state's shape (Pexi, the line, the black pill), Pexi unsure, not asleep.
        body = html`
          <div class="list-state empty">
            ${raw(faceBlock('unknown', { size: 'face-verdict' }))}
            <p>${say('watchlist_failed')}</p>
            <button type="button" class="btn btn--primary linky-retry" data-act="retry" data-fk="retry:watchlist">${t('try_again')}</button>
          </div>`;
      } else if (list.length) {
        body = html`
          <div class="wlist">${raw(list.map((w) => row(w, s.history)).join(''))}</div>`;
      } else {
        // FLAWS item 13: this screen used to state the same fact three times --
        // the kicker "NOTHING SAVED YET", the heading "Saved", and the line
        // "Nothing here yet." The kicker is dropped while the list is empty
        // (see the header below), so what is left is the heading, one line in
        // Pexi's voice, and the shutter in the footer as the way out.
        body = html`
          <div class="empty" data-act="wake-empty">
            ${raw(faceBlock('asleep', { size: 'face-verdict' }))}
            <p>${say('watchlist_empty')}</p>
            <button type="button" class="btn btn--primary" data-act="camera">${t('nav_scan')}</button>
          </div>`;
      }

      root.innerHTML = html`
        <div class="page page-list">
          <header class="page-head">
            ${raw(list.length && phase === 'ready'
              ? html`<p class="kicker">${t('saved_kicker_things', { n: String(list.length) })} · ${dropped.length} ${t('saved_under_the_usual')}</p>`
              : '')}
            ${raw(title)}
          </header>

          ${raw(
            // Row 45 is dark, not v1: without a re-queryable source, "under
            // the usual" is a snapshot taken at save time, not a movement
            // Pexi watched happen, and a nudging face would claim the
            // latter. FLAGS.feed is the same switch row 33's promise waits
            // on, for the same reason (USAGE.md C4).
            FLAGS.feed && dropped.length
              ? html`<div class="drop-card" data-tier="good">
                   ${raw(faceBlock('nudging', { size: 'face-page' }))}
                   <div>
                     <b>${say('dropped', {
                       asking: money(dropped[0].lastCents),
                       seller: dropped[0].askingSeller ?? t('saved_the_seller'),
                       usual: money(dropped[0].usualCents),
                     })}</b>
                     <span>${dropped[0].label}${t('saved_comma_under_the_usual')} ${money(dropped[0].usualCents)}.</span>
                   </div>
                 </div>`
              : '',
          )}

          ${raw(body)}

          <h2 class="sect-h">${t('nav_more')}</h2>
          <div class="wmore ilist">
            <button type="button" class="ilist-row" data-act="pastscans" data-fk="nav:pastscans">
              <span class="ilist-l">${t('past_scans')}</span>
              <span class="ilist-v">${phase === 'ready' ? s.history.length : '?'}</span>
              ${raw(rowChevron())}
            </button>
            <button type="button" class="ilist-row" data-act="removed" data-fk="nav:removed">
              <span class="ilist-l">${t('removed_title')}</span>
              <span class="ilist-v">${phase === 'ready' ? s.removed.length : '?'}</span>
              ${raw(rowChevron())}
            </button>
          </div>

          ${raw(undo?.isOpen ? undoToastHtml(undo.label) : '')}

          ${raw(pageBar('watchlist'))}
        </div>
        ${raw(phase === 'ready' && openEntry ? detailModal(openEntry, openMatch) : '')}`;
    }

    /**
     * The guarded paint. A row built from a malformed stored entry throws
     * here, not into router.js's exception screen; the screen re-paints once
     * into its own error state and stays usable.
     */
    function safePaint() {
      if (phase === 'error') { paint(); return; }
      try {
        paint();
      } catch (err) {
        // The exception goes to the console, never to the screen: FLAWS item 5
        // is that showing a user the raw message is not telling them anything.
        console.error('Saved failed to render', err);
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

    // Item: every listener here used to attach to the persistent `#screen` and
    // was never removed, so a second visit to Saved ran two click handlers on
    // the same node -- two `store.toggleWatch` calls for one tap on a delete.
    // One controller per render, aborted in the cleanup below, the same shape
    // camera.js has used since its own fix.
    const listeners = new AbortController();
    /* One guard for every row on this screen: after a tap the list moves, or a window opens, under the finger, so the
       second tap of a double tap lands on something else (lib/double-tap.js). */
    const doubleTap = createDoubleTap();

    on(root, 'click', (e) => {
      if (e.target.closest('[data-act="camera"]')) { ctx.go('camera'); return; }
      // No branch for data-act="watchlist": the bar draws it as the page you
      // are already on, so pressing it must not push a second entry for it.
      if (e.target.closest('[data-act="progress"]')) { ctx.go('progress'); return; } // the bar, 2026-11-22
      if (e.target.closest('[data-act="you"]')) { ctx.go('you'); return; }
      if (e.target.closest('[data-act="pastscans"]')) { ctx.go('pastscans'); return; }
      if (e.target.closest('[data-act="removed"]')) { ctx.go('removed'); return; }

      if (e.target.closest('[data-act="retry"]')) {
        // Ask storage again; seed the phase from what it says, not from hope.
        phase = store.reload() ? 'error' : 'ready';
        repaint();
        return;
      }

      if (e.target.closest('[data-act="wake-empty"]')) {
        animateFace(root.querySelector('.empty .face'), 'wake');
        return;
      }

      const again = e.target.closest('[data-act="check-again"]');
      if (again) { ctx.go('camera', { open: 'price', code: again.dataset.code }); return; }

      const backdrop = onBackdrop(e);
      if ((backdrop || e.target.closest('[data-unwatch], [data-open]')) && doubleTap.again('row')) return;
      if (e.target.closest('[data-act="close-detail"]') || backdrop) {
        closeModal();
        return;
      }

      if (e.target.closest('[data-act="undo-remove"]')) {
        // The toast closes first and then restores; a toast that has already run out throws, loudly,
        // rather than quietly doing nothing under a finger that thought it was undoing.
        undoNow(undo, 'saved');
        undo = null;
        repaint();
        return;
      }

      /* Remove, from the swiped row or from the detail view: no confirmation, because it can be undone
         (R-93, R-94). The item goes to Removed (kept 30 days) and the toast offers the way back. */
      const unwatch = e.target.closest('[data-unwatch]');
      if (unwatch) {
        const id = unwatch.dataset.unwatch;
        store.toggleWatch({ id });
        openId = null;
        undo?.close();
        undo = createUndoToast({
          label: t('removed_toast'),
          restore: () => store.restoreRemoved('watch', id),
          onClose: () => { if (mounted) repaint(); },
        });
        repaint();
        return;
      }

      const open = e.target.closest('[data-open]');
      if (open) { openId = open.dataset.open; returnKey = open.dataset.fk ?? null; repaint(); }
    }, listeners.signal);

    on(document, 'keydown', modalKeys(root, () => openId !== null, closeModal), listeners.signal);

    // R-93: swipe left on a row reveals its Remove (the labelled button already drawn behind it).
    attachSwipe(root, { rowSelector: '.wrow-wrap', signal: listeners.signal });

    // R-94: the four seconds stop while a finger is on the toast and carry on with what was left.
    const overToast = (e) => e.target?.closest?.('[data-list-toast]');
    root.addEventListener('pointerdown', (e) => { if (overToast(e)) undo?.press(); }, { signal: listeners.signal });
    for (const type of ['pointerup', 'pointercancel']) {
      root.addEventListener(type, () => undo?.release(), { signal: listeners.signal });
    }

    // Wrapped, not passed: subscribers are called with the new state, and
    // `repaint`'s first argument is a focus key to prefer.
    const unsub = store.subscribe(() => repaint());
    return () => {
      mounted = false;
      undo?.close();
      unsub();
      listeners.abort();
    };
  },
};
