/**
 * A PRESS WITH NO PRICE (Jamin 2026-12-26, RULINGS "What people expect of Pexi matches what it does, and a press with
 * no answer is planned for"). Each way it can end has one short line and one next step, uses no scan, and never blames
 * the shopper. The camera stays live and Pexi says the line there, so the fix is to point and press again. The second
 * one in a row shows three things that work. Something for sale that nobody can name goes to the name field instead
 * (`textRouteSheet`), since there the next step is typing.
 */
import { shinSay } from '../../shin.js';
import { escapeHtml } from '../../lib/dom.js';
import { t } from '../../ui-strings.js';
import { icon } from '../../lib/icons.js';
import { backButton } from './chrome.js';

/** The line for each ending. `nothing_read` is a press that saw no words and no barcode. */
export const MISS_LINES = {
  not_for_sale: 'miss_not_for_sale',
  several: 'miss_several',
  private_card: 'miss_private_card',
  dark: 'cam_too_dark',
  blurry: 'miss_blurry',
  far: 'miss_far',
  unreadable: 'miss_unreadable',
  nothing_read: 'cam_point_words',
};
/** Long enough to read twice; the aim line comes back after. */
export const MISS_LINE_MS = 7000;
/** The camera's own advice about the frame may not talk over the line before this. */
export const MISS_HOLD_MS = 3500;

/** Two in a row ask for the examples, once, until something is priced. */
export function createMissRun() {
  let run = 0;
  let shown = false;
  return {
    /** Counts one. `sheet`: this ending can show the examples. */
    miss(sheet = true) {
      run += 1;
      const examples = sheet && run >= 2 && !shown;
      if (examples) shown = true;
      return { run, examples };
    },
    priced() { run = 0; shown = false; },
  };
}

/** The second miss in a row: the same true line, and three things that work. The face is small so the button stays on a
    320 px phone in French. */
export function missExamplesSheet(ending) {
  const rows = [['scan', 'miss_try_barcode'], ['tag', 'miss_try_tag'], ['box', 'miss_try_package']];
  return `
    <section class="sheet refusal miss" data-tier="unknown" data-conf="refuses" data-detent="peek" aria-live="polite" tabindex="-1" data-miss="${escapeHtml(ending)}">
      <span class="grabber" aria-hidden="true"></span>
      ${backButton()}
      <div class="sheet-peek">
        <div class="sheet-head">
          ${shinSay('unknown', MISS_LINES[ending] ?? MISS_LINES.unreadable, {}, { size: 56 })}
        </div>
        <h2 class="miss-title">${escapeHtml(t('miss_try_title'))}</h2>
        <ul class="miss-tries">
          ${rows.map(([i, k]) => `<li>${icon(i, 22)}<span>${escapeHtml(t(k))}</span></li>`).join('')}
        </ul>
        <div class="actions actions-primary">
          <button type="button" class="pill solid wide" data-act="cancel-scan">${escapeHtml(t('try_again'))}</button>
        </div>
      </div>
    </section>`;
}
