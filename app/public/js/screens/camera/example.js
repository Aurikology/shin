/**
 * "NOTHING HANDY? TRY ONE" (Jamin's idea, Aurik's yes, 2026-12-27; docs/decisions.md). Of four real App Store phones, two
 * got no price on their first visit. Until a phone has had its first real reading, the live camera offers the same sample
 * answer setup shows (permissions-panel.js DEMO). Nothing is sent, no scan is used and nothing is written to Past scans.
 * The DEMO badge rides on the price and on the verdict, and the line under them says it is not a real price.
 */
import { shinFace } from '../../shin.js';
import { escapeHtml } from '../../lib/dom.js';
import { t } from '../../ui-strings.js';
import { demoResultHtml } from '../../permissions-panel.js';
import { backButton } from './chrome.js';

/** The offer, under Pexi's line on the live camera. */
export function tryOneButton() {
  return `<button type="button" class="try-one" data-act="try-one">${escapeHtml(t('try_one'))}</button>`;
}

/** The sample answer, and the way back to a real one. */
export function exampleSheet() {
  return `
    <section class="sheet example" data-tier="good" data-conf="reading" data-detent="peek" aria-live="polite" tabindex="-1" data-example>
      <span class="grabber" aria-hidden="true"></span>
      ${backButton()}
      <div class="sheet-peek">
        <div class="sheet-head">${shinFace('good', { size: 56, tier: 'good' })}</div>
        ${demoResultHtml()}
        <p class="example-note">${escapeHtml(t('try_one_note'))}</p>
        <div class="actions actions-primary">
          <button type="button" class="pill solid wide" data-act="cancel-scan">${escapeHtml(t('try_one_done'))}</button>
        </div>
      </div>
    </section>`;
}
