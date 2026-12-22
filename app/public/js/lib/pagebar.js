/**
 * The dock on the pages behind the camera, and the small glyphs their rows and headings share.
 *
 * Activity, the lime scan pill, Settings (the receipt design, 2026-12-20). It is drawn here and not in eight
 * screens, because eight copies of a navigation bar is eight places for the active state to be wrong. Each screen
 * calls `pageBar(activeId)` and wires the `data-act` values it does not already handle. The camera draws its own
 * controls over the live picture.
 */
import { t } from '../ui-strings.js';
import { icon } from './icons.js';

/** Settings, for a heading that wants it beside its title. */
export const SETTINGS_ICON = icon('tune');
const CHEVRON_LEFT = icon('left');
const CHEVRON_RIGHT = icon('right', 16);
const CHECK = icon('tick', 20, { weight: 2.4 });

/* A row's two controls. Both are hidden from a reader: the button's name is the `.sr-only` span beside the glyph,
   which names the item it acts on. */
const REMOVE_GLYPH = icon('trash', 18);
const RESTORE_GLYPH = icon('reset', 18);

/** The remove control's glyph, on a saved row and a past-scan row. */
export const removeGlyph = () => REMOVE_GLYPH;

/** The restore control's glyph, on a recently-removed row. */
export const restoreGlyph = () => RESTORE_GLYPH;

/** The back chevron alone, for a back control outside the page head (the welcome's, ledger A4). */
export const backChevron = () => CHEVRON_LEFT;

/** The chevron a navigating row carries on its right. */
export const rowChevron = () => `<span class="ilist-c">${CHEVRON_RIGHT}</span>`;

/** The tick that marks the chosen option in a grouped card. */
export const rowCheck = () => `<span class="ilist-k">${CHECK}</span>`;

/**
 * One navigation item. The active one is marked twice on purpose: `aria-current`
 * for the reader, `.on` for the pill behind its icon. It is still a button, so
 * the tab order does not change between pages; the screen it is already on
 * simply has no handler for its own id, so pressing it does nothing rather than
 * pushing a second history entry for the page you are standing on.
 */
function item(act, label, icon, active) {
  return `<button type="button" class="pbar-i${active ? ' on' : ''}" data-act="${act}"
            aria-label="${label}"${active ? ' aria-current="page"' : ''}>
      <span class="pbar-ic">${icon}</span>
      <span class="pbar-l">${label}</span>
    </button>`;
}

/**
 * The bar, as the last child of `.page`.
 *
 * @param activeId  'watchlist' or 'you'. A sub-page passes the parent it sits
 *                  under (past scans and recently removed are Saved; the market
 *                  picker and the licences screen are You), because that is what
 *                  the user navigated through to get here.
 */
export function pageBar(activeId) {
  /* Saved and Past scans sit inside Activity, so they mark it. */
  const active = activeId === 'watchlist' ? 'progress' : activeId;
  return `<nav class="page-bar" aria-label="Pexi">
      ${item('progress', t('nav_progress'), icon('chart'), active === 'progress')}
      <button type="button" class="mini-shutter" data-act="camera" aria-label="${t('nav_scan_word')}" data-fk="nav:camera">${icon('scan', 26)}</button>
      ${item('you', t('nav_you'), SETTINGS_ICON, active === 'you')}
    </nav>`;
}

/**
 * The back control, top left of `.page-head` on a sub-page.
 *
 * Sub-pages only. Saved and You are the two things the bar itself reaches, so a
 * back control on either of them would point at whatever the user happened to
 * be looking at before, which is not a parent.
 */
export function backButton() {
  return `<button type="button" class="pbk" data-act="back" aria-label="${t('nav_back')}" data-fk="nav:back">${CHEVRON_LEFT}</button>`;
}

/**
 * What the back control does.
 *
 * `history.back()` rather than `ctx.go(parent)`, because router.js pushes a
 * history entry on every `go` and the browser's own back button already lands
 * on the parent. A second, forward navigation dressed up as a back one leaves a
 * trail where pressing the system back button walks you through the same two
 * screens repeatedly.
 *
 * The fallback is for the deep link: opening `?s=licences` cold gives a history
 * of one, and `history.back()` there leaves the app entirely.
 */
export function goBack(ctx, fallbackId) {
  if (window.history.length > 1) {
    window.history.back();
    return;
  }
  ctx.go(fallbackId);
}
