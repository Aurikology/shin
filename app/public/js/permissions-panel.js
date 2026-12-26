/**
 * The camera-and-location permission panel: the switches, the phone's own
 * camera prompt, the denied note, and item 19's demo scan.
 *
 * WHY IT IS A MODULE AND NOT A SCREEN. It is drawn in two places now. It is
 * step 24 of the welcome flow (`screens/onboarding.js`), and it is also its
 * own registered screen (`screens/permissions.js`), which is what the MVP
 * plan needs: with the welcome flow switched off, the permission ask is the
 * first thing after install, and until 2026-09-21 it could not be, because it
 * only existed as markup and handlers inside onboarding's render. Switching
 * the flow off took the ask with it. So the panel moved here, where both
 * callers import it, rather than being copied into a second screen where the
 * two would drift.
 *
 * The router's rule is that screens never import one another; this is the
 * shape that keeps it.
 *
 * WHAT STAYS WITH THE CALLER. The chrome around the panel (the welcome flow's
 * progress bar and Skip, or the standalone screen's heading and Continue),
 * where Continue goes, and what is written down when a switch is tapped. The
 * caller passes `record`, so onboarding keeps recording against its own step
 * id and the standalone screen against its own, and neither has to know about
 * the other.
 *
 * ALL TEXT IS `t('onb_perm_...')` and `t('onb_demo_...')`, the keys the
 * welcome flow already carries in both locales. Shared rather than copied
 * under new names for the reason above: two copies of one sentence drift.
 */

import * as store from './store.js';
import { money } from './lib/money.js';
import { escapeHtml } from './lib/dom.js';
import { t } from './ui-strings.js';
import { refreshCell } from './geocell.js';
import { askPosition, canAskPosition } from './lib/position.js';

/**
 * The phone's own camera prompt, asked on the owner's word for screen 24, and
 * the stream stopped the moment it is granted: this asks the question, it does
 * not open a viewfinder. The three values it returns are the ones camera.js
 * and voice.js already classify off `err.name`.
 */
export async function askCamera() {
  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : null;
  if (!md?.getUserMedia) return 'unavailable';
  try {
    const stream = await md.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    for (const tr of stream.getTracks()) tr.stop();
    return 'granted';
  } catch (err) {
    return err && err.name === 'NotAllowedError' ? 'denied' : 'unavailable';
  }
}

/**
 * The phone's own location prompt, asked when the location switch is turned
 * on (D-277). 'denied' only for a real refusal (PERMISSION_DENIED, code 1): a
 * slow or missing fix indoors is not a no, and the switch stays on for it.
 */
export async function askLocation() {
  if (!canAskPosition()) return 'unavailable';
  try {
    await askPosition({ maximumAge: 15 * 60 * 1000, timeout: 8000 });
    return 'granted';
  } catch (err) {
    return err?.code === 1 ? 'denied' : 'unavailable';
  }
}

/**
 * The panel's markup: a heading, the three switches (camera, location, automatic flash), the denied note (hidden
 * until the phone says no) and item 19's demo link with its empty slot.
 *
 * `heading` false leaves the `<h1>` out, for a caller that has already drawn
 * one of its own. The welcome flow draws it here; the standalone screen draws
 * its own page head and asks for no second title.
 */
export function panelHtml({ heading = true } = {}) {
  const row = (k) => `
    <div class="onb-perm" data-perm-row="${k}">
      <span class="onb-opt-text"><b>${escapeHtml(t(`onb_perm_${k}`))}</b><small>${escapeHtml(t(`onb_perm_${k}_sub`))}</small></span>
      <button type="button" class="onb-switch" role="switch" aria-checked="false" data-perm="${k}"
              aria-label="${escapeHtml(t(`onb_perm_${k}`))}"></button>
    </div>`;
  // Item 19: a demo scan, reachable before camera permission is asked for
  // real (docs/scanner-build-order-2026-09-19.md item 19). `data-demo-slot`
  // is empty until tapped; `showDemo` below fills it.
  return `${heading ? `<h1>${escapeHtml(t('onb_perm_title'))}</h1>` : ''}${row('camera')}${row('location')}${row('flash')}
    <p class="fineprint onb-perm-note" role="status" hidden>${escapeHtml(t('onb_perm_camera_denied'))}</p>
    <p class="fineprint onb-perm-note-location" role="status" hidden>${escapeHtml(t('onb_perm_location_denied'))}</p>
    <button type="button" class="onb-demo-link" data-act="see-demo">${escapeHtml(t('onb_see_demo'))}</button>
    <div class="onb-demo-slot" data-demo-slot role="status"></div>`;
}

/** What is on record for each switch. One reader, so the two callers agree. */
export function panelStates() {
  return {
    location: store.get().onboarding?.answers?.locationAllowed === true,
    camera: store.get().onboarding?.answers?.cameraPermission === 'granted',
    /* Jamin, 2026-12-25: "when setting up, somethings should be asked before we enter the app, for example, if
       the flash turns on automatically". The same setting as Settings, Flash: one value, two places to change it. */
    flash: store.get().torchMode !== 'off',
  };
}

/** Every switch shows what is actually on record, never what was last tapped. */
export function paintPanel(root) {
  for (const [key, isOn] of Object.entries(panelStates())) {
    const el = root.querySelector(`[data-perm="${key}"]`);
    if (!el) continue;
    el.setAttribute('aria-checked', String(isOn));
    el.classList.toggle('on', isOn);
  }
}

/**
 * One tap on one switch, and the record of it.
 *
 * `record(key, value)` is the caller's own write path: the welcome flow's
 * `recordAnswer` against step 24, the standalone screen's against itself.
 * Both land in the same place (`onboarding.answers`), which is what
 * `panelStates` reads, so the camera switch shows the same thing whichever
 * screen asked the question.
 *
 * Returns the camera result when the camera switch was the one tapped, so a
 * caller can act on a refusal; null for the other two.
 */
export async function tapPermission(root, ctx, key, record) {
  if (key === 'flash') {
    // A Pexi setting, not a phone permission: nothing to ask the phone, so it simply turns over.
    const auto = store.get().torchMode === 'off';
    store.update({ torchMode: auto ? 'auto' : 'off' });
    record('autoFlash', auto);
    return null;
  }
  if (key === 'location') {
    // The phone's own prompt is the whole question (2026-11-25: the Terms, Privacy and Data document
    // covers Pexi's side, with no switch of its own). A refusal leaves the switch off, so it never
    // shows ON over a phone that said no (D-277); a slow fix indoors is not a no.
    const answer = await askLocation();
    const locNote = root.querySelector('.onb-perm-note-location');
    if (locNote) locNote.hidden = answer !== 'denied';
    const allowed = answer !== 'denied';
    record('locationAllowed', allowed);
    if (allowed) void refreshCell();
    return null;
  }
  const result = await askCamera();
  record('cameraPermission', result);
  const note = root.querySelector('.onb-perm-note');
  if (note) note.hidden = result === 'granted';
  return result;
}

/**
 * Item 19's own card: a sample answer, so someone can see what a scan gives
 * before the camera is allowed. It is the same for everyone, so it lives here
 * and needs no server. It used to be fetched, and every phone was refused and
 * told the demo was not there (Jamin, 2026-12-26: "why would
 * you offer a demo when it's no available"). The server route stays for builds
 * up to 19, with the same sample (server.ts DEMO_SAMPLE).
 *
 * The badge rides on the price and on the verdict, so neither can be read, or
 * screenshotted, as a real answer.
 */
const DEMO = { label: 'Kraft Dinner Original, 225 g', askingCents: 149 };

export function demoResultHtml() {
  const badge = `<span class="onb-demo-badge">${escapeHtml(t('onb_demo_badge'))}</span>`;
  return `<div class="onb-demo-card" data-demo-result>
    <p class="onb-demo-item">${escapeHtml(DEMO.label)}</p>
    <p class="onb-demo-price">${badge} ${escapeHtml(money(DEMO.askingCents))}</p>
    <p class="onb-demo-verdict">${badge} ${escapeHtml(t('vd_zone_good'))}</p>
  </div>`;
}

/**
 * Paints the demo into the panel's own slot and brings it into view, so a card
 * below the fold never looks like nothing happened (D22). `track` is passed in
 * so the caller keeps firing its own events from its own screen.
 */
export function showDemo(root, { track } = {}) {
  const demoSlot = root.querySelector('[data-demo-slot]');
  if (!demoSlot) return;
  demoSlot.innerHTML = demoResultHtml();
  demoSlot.scrollIntoView?.({ block: 'nearest' });
  track?.('demo_scan_shown', { shown: true });
}
