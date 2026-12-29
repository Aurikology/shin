/**
 * The camera. This is the app.
 *
 * It replaces four screens that used to be four pages: scan, identify, verdict
 * and actions. They are one surface now, because the user never leaves the
 * picture they took. The frame freezes where it was shot, the reticle contracts
 * onto what was found, and a sheet rises over it. Going back is a downward drag,
 * and now also a labelled button on every sheet that has no forward-only path.
 *
 * Three things here are rules rather than choices:
 *
 *   The refusal is not an error path. Five of the seven known items refuse, so
 *   refusal is the most common outcome of the primary action and it gets the
 *   same care as the answer: its own face, its own colour, and one thing to do
 *   next. It is grey and never red.
 *
 *   The asking price is never invented. The candidates come from the corpus with
 *   the price the hand pilot actually recorded, and any price that was a stated
 *   stand-in rather than an observed tag is labelled on screen as one.
 *
 *   Every price is priced against its own seller. `askingSeller` travels with
 *   the query, always, so the store being judged is never inside its own
 *   comparison set. That is a build standard earned by the same bug twice.
 */

import { faceBlock, confidenceOf, dotsHtml, tierOf, sellerOf, animateFace, shinSay, shinFace, headingWithFace, updateShinSay } from '../shin.js';
import { say, wordFor, refusalLabel } from '../voice.js';
import * as store from '../store.js';
import { attachEye, startCaptureQueue } from '../eye-attach.js';
import * as cameraSession from '../camera-session.js';
import { startShelfCapture } from '../eye-shelf.js';
import { escapeHtml, ago, priceAge } from '../lib/dom.js';
import { rowCheck } from '../lib/pagebar.js';
import { wireRadioGroup } from '../lib/radiogroup.js';
import { t } from '../ui-strings.js';
import * as shops from '../shops.js';
import { countryLabel, countryIn } from './market.js';
import { locale, localeTag } from '../lib/locale.js';
import { usableRange, placeShelf, shelfCentsOf, provenanceOf, noRangeKey, poolCents } from '../lib/catalogue-range.js';
import { AMOUNT_DEFAULT, AMOUNT_UNITS, cleanAmount, soldByWeight, stepAmount, switchUnit, totalCents } from '../lib/weight-amount.js';
import { usableVerdict, shopperOf, shopperFor, multipleOf, multipleShown, zoneCuts, ZONE_TIER, checkVerdict, asShown, roundEstimateCents } from '../lib/verdict-chart.js';
import { rulerHtml, priceAtStep } from '../lib/price-ruler.js';
import { mountTextMatch } from '../text-match.js';
import { packName, packTextReader } from '../pack-name.js';
import { readWords, printedCode, aimsAtCode, namesSomething, READ_MAX_MS, wordsAbout, mainLines } from '../words-read.js';
import { watchTag, TAG_LOOK_MS } from '../tag-price.js';
import { priorPrices, historyChartHtml } from '../lib/price-history.js';
import { money, currencyMark } from '../lib/money.js';
import { render as renderProse, renderLines } from '../prose.js';
import { submitCorrection } from '../corrections.js';
import { fileReport, retryReport, abandonReport, rememberScan } from '../price-report.js';
import { pt } from '../price-strings.js';
import { identifyOffline } from '../offline-aisle.js';
import { track } from '../track.js';
import { distFace, distWhere, DIST_CONF, answerSnapshot, answerOf, answerWord } from '../lib/history-answer.js';
import { refreshCell } from '../geocell.js';
import { cleanName, nameCarriesSize } from '../lib/product-name.js';
import { mountGrounded } from '../grounded.js';
// The Gemini answer's headline values, lifted out of the wire in grounded.js,
// the only file that reads inside it.
import { geminiReading } from '../grounded.js';
import { geminiWordFor } from '../shin.js';
import { getDeviceId } from '../device.js';
import { FLAGS } from '../flags.js';
import { haptic, verdictHaptic, reportHapticFault, CAPTURE_HOLD_MS } from '../lib/haptics.js';
import { hasValidCheckDigit, storesOwnCode } from '../lib/gtin.js';
import { packReadOn, devOn } from '../dev-mode.js';
import { tagsOn } from '../screen-tag-badge.js';
import { sessionMisses, readPreview, firstRunTipPending, markFirstRunTipSeen } from '../scan-notes.js';
import { earlyAccessPending, dismissEarlyAccess } from '../early-access.js';
import { refreshMeter } from '../scans-left.js';
import { createReviewPrompter, reviewBlocked } from '../review-prompt.js';
import { nextFollowUp, mountFollowUp } from '../follow-up.js';
import { APP_VERSION } from '../version.js';
import { applyCentsKey, centsOfDigits, centsParts } from '../lib/pad-cents.js';
import { pricePadDisplay, centsPadDisplay, padSeparator, padAmountHtml, keypadHtml, padCents, parsePadPrice } from './camera/pad.js';
import { normalizeForCompare, displayName, productLabel, categoryLineOf, candidateRow, answerName, captureNameFrom, humaniseTag } from './camera/names.js';
import { thumbImg, backButton, grabber } from './camera/chrome.js';
import { heldFacts, heldPillHtml, padLiveHtml } from './camera/held.js';
import { icon, doodles, stamp } from '../lib/icons.js';
import { privateCard } from '../private-card.js';
import { createDoubleTap } from '../lib/double-tap.js';
import { frameFault, wordsTooSmall } from '../frame-quality.js';
import { MISS_LINES, MISS_LINE_MS, MISS_HOLD_MS, createMissRun, missExamplesSheet } from './camera/misses.js';
import { tryOneButton, exampleSheet } from './camera/example.js';
import { wordmarkSvg } from '../lib/brand-art.js';
import { fitSheet } from '../lib/sheet-fit.js';
import { dismissSheet } from '../lib/sheet-exit.js';
import { isServerFault, isBusy, BUSY_RETRY_MS, BUSY_RETRIES, busySheet, needsConnectionSheet, serverFaultSheet, searchTooBroadSheet } from './camera/trouble.js';
export { isServerFault, isBusy, BUSY_RETRY_MS, BUSY_RETRIES, busySheet, needsConnectionSheet, serverFaultSheet, searchTooBroadSheet };

/**
 * The camera states in which the docked face is faded out by `camera.css`.
 *
 * This list and the selector list in `camera.css` under "Hidden whenever a
 * sheet has risen" are one fact written twice, and they have to agree: a state
 * in the stylesheet and not here leaves an invisible face animating (D-017), a
 * state here and not in the stylesheet freezes a face the user can see.
 */
const FACE_HIDDEN_IN = new Set(['choosing', 'asking', 'reading', 'texting', 'result']);

/**
 * Item 8's second half. The `cam.dataset.state !== 'idle'` guard already on
 * `shoot()` and the barcode button stops a second request landing WHILE one
 * is in flight; it does nothing once `reset()` has already put the state back
 * to `idle`, and the very next tap was accepted immediately (failure.md
 * D8.1/D8.5). This is the floor under that: no two captures start closer
 * together than this, counted from the moment either one actually started.
 */
export const MIN_CAPTURE_INTERVAL_MS = 1200;

/** How long one press of the barcode button keeps looking for a settled code before it coaches. */
export const BARCODE_LOOK_MS = 2500;
/** With words read and no barcode in sight, a press goes on the words after this long: long enough for a barcode in view to win. */
export const WORDS_AFTER_MS = 1200;
/** Longest the words around a barcode are looked for. */
export const PACK_WORDS_MS = 2000;

/**
 * Pure so the arithmetic is checked without a DOM: `lastCaptureAt` of 0 means
 * nothing has been captured yet this screen, which always allows. `now` and
 * `lastCaptureAt` are both `Date.now()`-shaped epoch milliseconds.
 */
export function captureAllowed(now, lastCaptureAt, minIntervalMs = MIN_CAPTURE_INTERVAL_MS) {
  return lastCaptureAt === 0 || now - lastCaptureAt >= minIntervalMs;
}

/**
 * The four things the viewfinder is ever allowed to say, and the lines they map
 * to.
 *
 * The map is here and not in the eye because the eye measures and this screen
 * speaks. Adding a fifth entry means first finding a measurement that earns it:
 * the eye produces a key only when a number taken off the live frame says that
 * exact thing is wrong right now, which is what keeps this from becoming the
 * five-rule checklist OLMA showed four times before anything had failed.
 */
const COACH_LINES = {
  hold: 'cam_hold_still',
  glare: 'cam_glare',
  closer: 'cam_closer',
  pick: 'cam_pick_one',
  // Items 9 and 11 (2026-09-17): centre the barcode, and too dark to read
  // (only ever produced when the torch setting is off).
  centre_left: 'cam_centre_left',
  centre_right: 'cam_centre_right',
  centre_up: 'cam_centre_up',
  centre_down: 'cam_centre_down',
  dark: 'cam_too_dark',
};

/* ------------------------------------------------------------------ camera */

/**
 * A real camera when the browser will give one, a drawn shelf when it will not.
 *
 * The fallback is not a placeholder for a missing feature. A denied permission,
 * a desktop with no camera and a private window are all normal, and the app has
 * to be the same app in all of them.
 *
 * Item 9: `stream` used to be the whole return value, so a denied permission and
 * a machine with no camera at all were the same falsy value by the time the
 * caller saw it (failure.md D9.1) -- both landed on the drawn shelf with
 * nothing distinguishing them. `reason` names which one happened, the same
 * three values `onboarding.js`'s `askCamera` already classifies
 * (`'granted' | 'denied' | 'unavailable'`), read off `err.name` the same way.
 */
async function startCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) return { stream: false, reason: 'unavailable' };
  try {
    // R-11: the app's one camera session, never a stream of its own.
    const { stream } = await cameraSession.acquire({ nav: navigator });
    video.srcObject = stream;
    await video.play().catch(() => {});
    return { stream, reason: 'granted' };
  } catch (err) {
    return { stream: false, reason: err && err.name === 'NotAllowedError' ? 'denied' : 'unavailable' };
  }
}

/** Leaving the screen suspends the session's stream (R-11): tracks off, kept for the next visit. */
function stopCamera(stream) {
  if (stream && typeof stream.getTracks === 'function') cameraSession.suspend();
}

/**
 * Row 40: the frozen frame at the moment of the shutter press, only when a
 * real camera is behind the feed. The drawn shelf is not a photograph of
 * anything, so it captures nothing rather than pretend a fake frame is real
 * evidence. Kept small on purpose: a 96px square, centre-cropped, as a JPEG
 * data URL that never leaves the phone (nothing in api.js sends it anywhere).
 */
function captureThumb(video, isLive) {
  if (!isLive || !video || !video.videoWidth || !video.videoHeight) return null;
  try {
    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext('2d');
    if (!g) return null;
    const side = Math.min(video.videoWidth, video.videoHeight);
    const sx = (video.videoWidth - side) / 2;
    const sy = (video.videoHeight - side) / 2;
    g.drawImage(video, sx, sy, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.7);
  } catch {
    return null;
  }
}

/**
 * How long a reading whose check digit fails keeps the camera reading before the
 * frame is sent to be read off the pack instead (RULINGS.md "A scan never ends
 * with no result": "the camera keeps scanning for a good reading instead of
 * saying 'not found'"). A good reading inside the window wins. A guess, untested
 * in an aisle: long enough for the eye to settle on the printed digits, short
 * enough that a pack with a damaged code is named before the shopper gives up.
 */
export const MISREAD_FALLBACK_MS = 3000;
/** How long the pad waits for the name preview (about half a second when it answers) before opening without it. */
export const PREVIEW_WAIT_MS = 1500;
/** The answers that are trouble to say at once, never an answer to hold for a price (`resolveBarcode`). */
const HELD_TROUBLE = ['rateLimited', 'modelDown', 'scanLimit', 'busy', 'serverFault', 'needsConnection'];

/** The longest side of a frame sent to be read off the pack: legible print, a small upload. */
const FRAME_MAX_SIDE = 1024;

/**
 * The live camera frame as bare base64 JPEG, downscaled so its longest side is
 * at most FRAME_MAX_SIDE, or null when there is no live frame. Taken at every
 * barcode read and kept on the phone: it leaves only when nothing named the
 * barcode (`identifyPack`), never with the digits.
 */
function captureFrame(video, isLive) {
  if (!isLive || !video || !video.videoWidth || !video.videoHeight) return null;
  try {
    const scale = Math.min(1, FRAME_MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const g = canvas.getContext('2d');
    if (!g) return null;
    g.drawImage(video, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL('image/jpeg', 0.8);
    const comma = typeof url === 'string' ? url.indexOf(',') : -1;
    return comma > 0 && url.length > comma + 1 ? url.slice(comma + 1) : null;
  } catch (err) {
    // Never blocks the scan; said out loud, because a missing frame is the one thing step 2 needs.
    console.error('frame capture failed:', err);
    return null;
  }
}

/**
 * The same 96px thumbnail, made from the eye's crop rather than from a centre
 * square of the live feed. Same size and same shape on screen; what is inside
 * it is the object that was found instead of whatever happened to be in the
 * middle of the frame.
 */
async function thumbFromCrop(crop) {
  try {
    const bitmap = await createImageBitmap(crop.blob);
    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext('2d');
    if (!g) return null;
    const side = Math.min(bitmap.width, bitmap.height);
    g.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.7);
  } catch {
    return null;
  }
}

const PCT_MIN = 1;
const PCT_MAX = 95;
const NFOR_MIN = 2;
const NFOR_MAX = 20;

/** The ui-strings key saying what to type, or null when the modifier is usable. */
function modifierProblem(modifier) {
  if (!modifier) return null;
  if (modifier.kind === 'percent') {
    const p = modifier.pct;
    return Number.isInteger(p) && p >= PCT_MIN && p <= PCT_MAX ? null : 'cam_mod_pct_range';
  }
  if (modifier.kind === 'nfor') {
    const n = modifier.n;
    return Number.isInteger(n) && n >= NFOR_MIN && n <= NFOR_MAX ? null : 'cam_mod_n_range';
  }
  return null;
}

function effectivePriceCents(typedCents, modifier) {
  if (typedCents == null) return null;
  if (!modifier) return typedCents;
  if (modifierProblem(modifier)) return null;
  if (modifier.kind === 'percent') return Math.max(0, Math.round(typedCents * (1 - modifier.pct / 100)));
  if (modifier.kind === 'nfor') return Math.round(typedCents / modifier.n);
  return typedCents;
}

/** The labelled effective price under the pad, e.g. "$5.00 after 20% off". */
function modifierLabel(typedCents, modifier) {
  if (!modifier) return '';
  const problem = modifierProblem(modifier);
  if (problem) return t(problem, { min: modifier.kind === 'percent' ? PCT_MIN : NFOR_MIN, max: modifier.kind === 'percent' ? PCT_MAX : NFOR_MAX });
  if (typedCents == null) return '';
  const eff = effectivePriceCents(typedCents, modifier);
  if (eff === null || eff === typedCents) return '';
  // D-248: in the reader's language, like every other line on the pad.
  if (modifier.kind === 'percent') return t('cam_pad_after_pct', { price: money(eff), pct: String(modifier.pct) });
  return t('cam_pad_each', { price: money(eff) });
}

/**
 * UX build 1 (R-1 to R-4): haptics live in lib/haptics.js, three events only
 * (barcode captured, verdict landed, saved). The old `buzz(ms)` pulses on the
 * pad, the shop pick, the price confirm, refusals and stored observations are
 * gone. A haptic that throws (unknown event, a wrapper with no plugin, a
 * bridge fault) is reported through `reportHapticFault`, never swallowed, and
 * never stops the shopper's answer from landing.
 *
 * `landHaptic` is the verdict landing: `conf` is certain, sure or thin; thin
 * buzzes nothing (R-3).
 */
/** The frame is taken: felt once, whether a barcode or the words on a thing were read (R-4; words since 2026-12-26). */
function captureHaptic() {
  try { haptic('barcode-captured'); } catch (err) { reportHapticFault(err, 'barcode-captured'); }
}

function landHaptic(conf) {
  try { verdictHaptic(conf); } catch (err) { reportHapticFault(err, 'verdict-landed'); }
}

/* ------------------------------------------------------------- sheet parts */

/**
 * The spread, drawn.
 *
 * The scale covers the asking price as well as the comparison range, so a tag
 * priced above everything Pexi found lands visibly outside the band instead of
 * being clamped onto its end. Clamping would hide exactly the case worth seeing,
 * which is the one where the shelf is the outlier.
 *
 * The band is the range of real prices. The marker is where the user is standing.
 *
 * Row 57: the track, the band and the evidence ticks are neutral (`--ink`, the
 * app's own ink token), never the tier hue. The dot (`.rail-you`) is the one
 * mark that carries the verdict colour, because it is the only mark that IS
 * the verdict; everything else on the rail is evidence, and evidence is not
 * for or against anything until the dot lands on it.
 */
function spreadRail(v) {
  const { lowCents, highCents } = v.spread;
  const lo = Math.min(lowCents, v.askingCents);
  const hi = Math.max(highCents, v.askingCents);
  const span = Math.max(1, hi - lo);
  // A little air at both ends so a marker sitting on the extreme is not half
  // outside its own drawing.
  const pct = (c) => 6 + ((c - lo) / span) * 88;
  const at = (c) => `${pct(c)}%`;

  const marks = v.comparisonSet
    .map((p) => `<i class="rail-pt" style="left:${at(p.amountCents)}" title="${escapeHtml(p.seller)}"></i>`)
    .join('');

  const outside = v.askingCents > highCents || v.askingCents < lowCents;

  return `
    <div class="rail" role="img"
         aria-label="${escapeHtml(t('cam_rail_alt', { low: money(lowCents), high: money(highCents), asking: money(v.askingCents) }))}">
      <span class="rail-track"></span>
      <span class="rail-band" style="left:${at(lowCents)};width:${pct(highCents) - pct(lowCents)}%"></span>
      ${marks}
      <i class="rail-you${outside ? ' out' : ''}" style="left:${at(v.askingCents)}"></i>
      <span class="rail-lo" style="left:${at(lowCents)}">${money(lowCents)}</span>
      <span class="rail-hi" style="left:${at(highCents)}">${money(highCents)}</span>
      <span class="rail-me" style="left:${at(v.askingCents)}">${escapeHtml(t('cam_rail_you'))}</span>
    </div>`;
}

/**
 * The verdict's own "usually" line, replaced by the range itself (OLMA audit
 * rows 56, 58): low to high from the comparables that actually set the tier,
 * with the market named so the number has a referent. A single point is never
 * dressed up as a range; it is said as one number and one seller. Never a
 * count-up: this renders once, from numbers the engine already settled.
 */
function goingRateRange(v) {
  const { lowCents, highCents } = v.spread;
  const country = store.market().country;
  const mkt = country ? countryIn(country) : '';
  if (lowCents === highCents || v.pointCount <= 1) {
    return t('cam_rate_single', { price: money(lowCents), market: mkt });
  }
  return t('cam_rate_range', { low: money(lowCents), high: money(highCents), market: mkt });
}

/**
 * AVATAR.md section 2, "The going rate, defined without an average": the
 * median of the comparable set, and with an even count, the lower of the
 * two middle values. This is deliberately not v.spread.medianCents, which
 * rounds an average of the two middle values on an even count; the intense
 * gate below is written against the stricter order-statistic definition the
 * design doc names, computed from v.comparisonSet, the same set that set
 * the tier.
 */
function goingRateOrderStatCents(v) {
  const vals = v.comparisonSet.map((p) => p.amountCents).sort((a, b) => a - b);
  if (!vals.length) return null;
  const mid = vals.length >> 1;
  return vals.length % 2 === 1 ? vals[mid] : vals[mid - 1];
}

/**
 * AVATAR.md section 2, "The intense forms: thresholds and confidence
 * gates" (per-screen table rows 21 and 24). Delighted needs 25% or more
 * under the going rate and at or below the lowest comparable; angry needs
 * 40% or more over and above the highest comparable, plus the seller's name
 * visible on the same screen as the price (hard rule 4: the aggression
 * needs a legible target). Both need Certain or Fairly sure confidence;
 * thin evidence degrades to the plain tier face, never the intense one,
 * which is the whole reason the gate exists (a loud wrong verdict is worse
 * than a quiet one). Never called for the going-rate card: that card has no
 * asking price to be angry or delighted about.
 */
function intenseFaceFor(v, plainFace, conf, source) {
  if (conf.level !== 'certain' && conf.level !== 'sure') return plainFace;
  const rate = goingRateOrderStatCents(v);
  if (rate === null || rate <= 0) return plainFace;
  const { lowCents, highCents } = v.spread;
  if (v.askingCents <= rate * 0.75 && v.askingCents <= lowCents) return 'delighted';
  if (source && v.askingCents >= rate * 1.4 && v.askingCents >= highCents) return 'angry';
  return plainFace;
}

/**
 * Row 35's toast: earns nothing, writes nothing but the local signal.
 * avatar-presence.md's floor: never smaller than 48 where Pexi speaks, and
 * this toast has a bubble line, so it is the shared shinSay component at
 * face-page (48) with pleased-nod, not the bare 28px row face it used to be.
 */
/*
 * D09 (2026-10-06): this toast is painted only AFTER the server answered
 * `stored:true` for the rating, so "Noted" is never said for a thumb nothing
 * kept. After a thumbs-down it carries the optional one-tap reason (RULINGS
 * "Scan-time asks and feedback"); the four-second undo is unchanged.
 */
const RATING_REASON_KEYS = ['wrong_product', 'wrong_price', 'no_price', 'too_slow'];

function feedbackToast({ askReason = false, failed = false } = {}) {
  /* One template for both outcomes: screen-tags.js gives the thumbs toast one
     tag (a41), and a second toast template would be a second surface with no tag. */
  const chips = askReason && !failed
    ? `<div class="thumb-reasons" role="group" aria-label="${escapeHtml(pt('rating_reason_q'))}"
            style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
        ${RATING_REASON_KEYS.map((r) => `<button type="button" class="pill ghost" data-act="thumbs-reason" data-reason="${r}">${escapeHtml(pt(`rating_reason_${r}`))}</button>`).join('')}
      </div>`
    : '';
  return `
    <div class="toast" data-toast${failed ? ' role="status" data-failed="true"' : ''}>
      ${failed
        ? `<span>${escapeHtml(pt('rating_failed'))}</span>`
        : shinSay('pleased', 'feedback_ack', {}, { size: 'face-page', anim: 'pleased-nod' })}
      <button type="button" class="toast-undo" data-act="${failed ? 'thumbs-retry' : 'thumbs-undo'}">${escapeHtml(failed ? pt('report_retry') : t('cam_undo'))}</button>
      ${chips}
    </div>`;
}

/** The thumb the server did not keep: said plainly, with Retry, never "Noted". */
const feedbackFailedToast = () => feedbackToast({ failed: true });

/**
 * Row 62: sorted by price, with the cheapest marked and its delta from the
 * asking price stated ("$0.74 less"), so the seller list doubles as "buy it
 * there instead." Only when `askingCents` is given (the verdict's own list);
 * a refusal's evidence list has no asking price to be cheaper than, so it
 * keeps its original order and no mark, exactly as before.
 */
function provenance(points, askingCents) {
  if (!points.length) return '';
  const withDelta = typeof askingCents === 'number';
  const list = withDelta ? points.slice().sort((a, b) => a.amountCents - b.amountCents) : points;
  const cheapest = withDelta && list.length > 1 ? list[0] : null;
  return `<div class="prov">${list
    .map((p) => {
      const isCheapest = p === cheapest;
      const delta = isCheapest ? askingCents - p.amountCents : null;
      return `<div${isCheapest ? ' class="prov-best"' : ''}>
        <b>${escapeHtml(p.seller)}</b>
        <span>${money(p.amountCents)} &middot; ${p.observedAt.slice(5)} &middot; ${escapeHtml(t('kind_' + p.kind))}${p.limit ? ` (${escapeHtml(p.limit)})` : ''}${
          delta !== null && delta > 0 ? ` &middot; ${escapeHtml(t('cam_less', { amount: money(delta) }))}` : ''
        }</span>
      </div>`;
    })
    .join('')}</div>`;
}

/**
 * WHICH RING A SWAP CAME FROM, and the one rule that matters here.
 *
 * The catalogue looks for a cheaper thing on the leaf category first, and
 * steps ONE level up to the parent when the leaf has nothing. Those two are
 * not the same claim. A leaf swap is a substitute: Gala for Honeycrisp, and
 * "cheaper" means "instead of this". A parent swap is one category wider, and
 * the shopper has to be told, because D-036 is exactly this -- "it is the word
 * `cheaper` doing the lying, since it implies `instead of this`".
 *
 * MISSING IS LEAF, NEVER PARENT. An older catalogue build answers with no
 * `ring` at all, and the two ways to read that absence are not symmetric.
 * Reading it as parent would print "looser" over rows that are not, which
 * makes the qualifier meaningless on the rows that need it. Reading it as leaf
 * leaves those rows saying exactly what they said before this change, which is
 * the state D-036 already describes and does not make worse. Looser is the
 * claim that needs an explicit signal, so only an explicit 'parent' earns it.
 */
function ringOf(a) {
  return a && a.ring === 'parent' ? 'parent' : 'leaf';
}

/**
 * Leaf swaps first, parent swaps after, and within a ring the server's order
 * is kept exactly.
 *
 * Two partitions rather than a comparator: `Array.prototype.sort` is required
 * to be stable now, but a comparator that returns 0 for same-ring pairs states
 * the within-ring order as an incidental property of the sort rather than as
 * the rule. Filtering twice says it outright and cannot be wrong.
 */
function swapsByRing(alternatives) {
  const rows = Array.isArray(alternatives) ? alternatives : [];
  return [
    ...rows.filter((a) => ringOf(a) === 'leaf'),
    ...rows.filter((a) => ringOf(a) === 'parent'),
  ];
}

/**
 * One swap row: the ring it came from, the product, and the server's sentence.
 *
 * The ring label goes FIRST and spans the row, above the name, because its job
 * is to be read before the price is. A qualifier under a number has already
 * lost: the number was believed on the way past it.
 *
 * The tag is printed when the catalogue named one, because "one category up"
 * is a shape and "one category up, in Biscuits" is something a shopper can
 * check, and it goes through `humaniseTag` on the way: what arrives is
 * "en:biscuits". When the field is absent, or humanises to nothing, the
 * untagged label still lands -- the looser claim cannot depend on an optional
 * string, and an empty tag must not leave a dangling colon on the row.
 */
function swapRow(a) {
  const ring = ringOf(a);
  const tag = humaniseTag(a.ringTag);
  const label = ring === 'parent'
    ? (tag ? t('cam_swap_looser_in', { tag }) : t('cam_swap_looser'))
    : (tag ? t('cam_swap_same_in', { tag }) : t('cam_swap_same'));
  // Name and the server's sentence, and nothing else. The sentence
  // already carries the seller, the price, the date it was seen and
  // the allergen caveat; an earlier version of this row appended the
  // allergen note a second time, which read as two different warnings
  // about one fact.
  //
  // THE SENTENCE IS STILL THE CATALOGUE'S, D-097 only changed what it is
  // made of. `a.line` is finished English and was printed verbatim under
  // this French badge; `a.structuredLine` is the same sentence as codes
  // plus raw facts, and `renderProse` writes it in the reader's language
  // or hands back `a.line` unchanged when it cannot. No rule about what
  // counts as cheaper moved into this screen.
  return `<div class="swap swap-${ring}" data-ring="${ring}">
              <span class="swap-ring">${escapeHtml(label)}</span>
              <b>${escapeHtml(displayName(a.product))}</b>
              <span>${escapeHtml(renderProse(a.structuredLine, a.line))}</span>
            </div>`;
}

/**
 * The whole cheaper block as a string, heading included.
 *
 * Pure and exported so `app/test/cheaper-rings.test.mjs` can render it for
 * real, the same trade `price-only.test.mjs` and `shops.test.mjs` already
 * make: the ordering rule and the two labels are the feature, and the only
 * way to hold them is to render and look.
 *
 * The heading is the server's and is escaped here. It was interpolated raw
 * until this change; it is server-written text either way, and a heading that
 * names a category is not a place to keep an exception.
 *
 * WHEN EVERY ROW IS A PARENT SWAP the block says so above the rows as well.
 * The server's heading names the ORIGINAL's own leaf category ("Cheaper
 * tortilla chips"), which is true of the shelf it looked at and false of every
 * row under it once the leaf came back empty. The row badges alone would leave
 * that heading standing unqualified over a list that contradicts it.
 *
 * `opts.allLooserKey` REPLACES THAT LINE ON A SHEET WITH NO COMPARISON ON IT,
 * and the default is the verdict's own wording, byte for byte, so nothing on
 * the verdict path moves. docs/plan-always-a-price.md section 3: "cheaper" is
 * arithmetic against a number the sheet has already judged, and on a refusal
 * there is no such number, so the refusal path passes `cam_swap_all_looser_ref`
 * and a heading of its own. The ROWS are identical on both paths: "Same kind
 * of thing" and "Looser swap" say how wide a claim is, which is true whether
 * or not anything was judged.
 */
function cheaperList(heading, alternatives, opts = {}) {
  const rows = swapsByRing(alternatives);
  const head = `<p class="detail">${escapeHtml(heading)}</p>`;
  // A heading over nothing reads as a list still loading. Seen live 2026-09-14
  // under a refusal: "Similar things that are priced" and then blank. The
  // sentence is Pexi's and it is per path, because the verdict's version may
  // say "cheaper" and the refusal's never can.
  if (rows.length === 0) return `<p class="detail">${escapeHtml(say(opts.emptyKey ?? 'cam_cheaper_none'))}</p>`;
  const allLooser = rows.every((a) => ringOf(a) === 'parent');
  return `
      ${head}
      ${allLooser ? `<p class="detail swap-all-looser">${escapeHtml(t(opts.allLooserKey ?? 'cam_swap_all_looser'))}</p>` : ''}
      <div class="prov">
        ${rows.map(swapRow).join('')}
      </div>`;
}

/**
 * Removes the refusal's "here is something similar" line once the swaps it
 * pointed at turn out not to exist. Rendered on the refusal path only, so on
 * a verdict sheet there is nothing to find and this is a no-op.
 */
function dropSwapPromise(root) {
  for (const el of root.querySelectorAll('[data-swap-promise]')) el.remove();
}

/** Set once when the screen renders, so the two helpers above can reach the API. */
let ctxApi = null;
/** The page load is the session: the first camera screen of it counts one for the review prompt, later mounts do not. */
let reviewSessionNoted = false;

/**
 * The barcode this verdict is about, or null.
 *
 * Three places hold it and none of them holds it always: the judge's own
 * identity when the spine resolved one, the code read off the package on the
 * barcode route, and the catalogue row's code on the typed route. Taking the
 * first that exists is not a fallback chain papering over a bug; those are
 * three genuinely different ways a person can arrive at the same product, and
 * only one of them fires per scan.
 */
/**
 * The empty container the Gemini block is mounted into.
 *
 * It is empty on purpose. Every other block on this sheet is built as an HTML
 * string and assigned with `innerHTML`, and the grounded block is the one
 * thing that cannot be: escaping it would show a reader Google's markup
 * instead of Google's Search Suggestions, and concatenating it unescaped into
 * this template would put remote HTML into the same `innerHTML` as everything
 * else on the sheet. So `grounded.js` builds real nodes, `textContent` for
 * every field and exactly one `innerHTML` for Google's own rendered markup,
 * and this slot is where they go.
 *
 * TWO SECTIONS, NEVER ONE LIST. Pexi's own prices are the `provenance` list
 * above; this sits below it as a separate section with its own heading. A
 * reader has to be able to tell which numbers came from Pexi's sources and
 * which came from a Google search, and a merged list makes that
 * unanswerable. It is also the "will not intersperse" term from the other
 * side: folding our rows into Google's would be exactly that.
 */
function groundedSlot() {
  return '<div data-grounded-slot></div>';
}

/**
 * Mount the grounded block, if the payload carried one.
 *
 * Called right after every `slot.innerHTML = verdictSheet(...)`, because the
 * container only exists once that assignment has happened. Nothing is awaited
 * and nothing is fetched: the block arrived with the verdict, so this is pure
 * rendering and it cannot delay the answer.
 *
 * `shelfLabel` is the scanned item's own quantity and price, formatted by
 * Pexi from Pexi's own data. It is passed IN rather than worked out inside
 * `price-line.js`, and it is the founder's rule applied to the large dot as
 * well as the small ones: "there also needs to be measures in place that
 * label each dot on the graph with its actrual quantity". The quantity comes
 * from the identity label, which is where this app already carries a pack
 * size; when an identity has none, the label is still the item and its price,
 * which is the most this client honestly knows.
 */
function fillGrounded(slot, v) {
  const container = slot.querySelector('[data-grounded-slot]');
  if (!container) return;
  const label = v.identity?.label;
  mountGrounded(container, v.grounded, {
    // A refusal can arrive with no identity and no price; the gauge's own
    // label for the item is used then, rather than ", $NaN".
    shelfLabel: label && Number.isFinite(v.askingCents) ? `${label}, ${money(v.askingCents)}` : null,
  });
}

function verdictSheet(v, scenario, thumb, acked = false) {
  const conf = confidenceOf(v);
  const source = sellerOf(v);
  // Landing and acknowledgement are two different things (founder's walk,
  // this round): whether the item is ALREADY saved decides only what the
  // primary button reads ("Saved" instead of the tier's own word), never
  // the face or the line. The verdict's own face and line -- angry, walk,
  // fair, good, delighted -- land every time, including on an item that
  // was saved on a previous visit, because the emotion IS the verdict. An
  // already-saved item with a rip-off verdict has to look like a rip-off.
  // `acked` is the one exception: it is passed true only by the watch
  // handler below, only in the same tap that just added the save, so the
  // pleased morph and the "Saved. I have the number and the day." line are
  // the acknowledgement of that action, in this session, never the
  // landing state of a sheet that simply opened.
  const alreadySaved = store.isWatched(v.identity.id);
  // The tier already knows which face it wears, unless the intense gate
  // (AVATAR.md section 2) is met: delighted or angry, with the tier's own
  // word and colour unchanged, per the coordinator's Chrome-walk note.
  const face = acked ? 'pleased' : intenseFaceFor(v, tierOf(v.tier).face, conf, source);
  const facts = { asking: money(v.askingCents), usual: money(v.spread.medianCents) };
  const watchFacts = { asking: money(v.askingCents), seller: source, day: 'today' };
  const intenseKey = face === 'delighted' ? 'verdict_steal' : face === 'angry' ? 'verdict_ripoff' : null;
  // avatar-presence.md's opening rule: Pexi is always a face and a speech
  // bubble, one component, never a heading of the screen's own. The tier
  // word stays the sheet's own chrome (below); the spoken line is what goes
  // in shinSay's bubble.
  const spokenKey = acked ? 'watching' : (intenseKey ?? v.tier);
  const spokenFacts = acked ? watchFacts : facts;

  // The stand-in note sits in the peek, not the detail. It qualifies the number
  // the user is reading right now, and a caveat you have to drag a sheet open to
  // find is not a caveat.
  const standIn = scenario && scenario.observed === false
    ? `<p class="standin">${escapeHtml(t('cam_standin_note'))}</p>`
    : '';

  // Row: the half detent used to carry four paragraphs of the engine's own
  // prose in a row (the rail's own caption, the full spread sentence, the
  // confidence sentence, then the seller list) -- more than a shopper in an
  // aisle reads. Kept: the rail itself, the seller list, and one sentence
  // under the rail. `v.disagreement.detail` is true, engine-written text,
  // never rewritten -- only cut at its own first sentence boundary, same
  // technique as the produce refusal's "Why". The remainder, plus the
  // confidence line, fold behind that same disclosure rather than being
  // dropped outright: real evidence, just not owed to every reader.
  // Rendered in the reader's language from the code and facts beside it; the
  // English is the fallback, exactly as the confidence line does.
  const disagreeFull = v.disagreement ? renderProse(v.disagreement.structuredDetail, v.disagreement.detail) : '';
  const disagreeCut = disagreeFull.indexOf('. ');
  const disagreeShort = disagreeCut === -1 ? disagreeFull : disagreeFull.slice(0, disagreeCut + 1);
  const disagreeRest = disagreeCut === -1 ? '' : disagreeFull.slice(disagreeCut + 2);

  // Three detents (USAGE.md section 7 / DESIGN.md section 4, which agree with
  // each other exactly, over this build pass's own looser paraphrase of them):
  // peek carries the one wide primary and nothing else can push it below the
  // fold; half adds the rail, the confidence sentence and the provenance list;
  // full adds what Pexi used in full, the one-tap correctness signal, and (row
  // 68) one obvious Done that closes the whole sheet in a single tap.
  return `
    <section class="sheet verdict" data-tier="${v.tier}" data-conf="${conf.level}" data-detent="peek" aria-live="polite" tabindex="-1">
      ${grabber()}
      ${/* The labelled way back at landing (2026-09-14). Done sits at the full
           detent, which a sheet that opened on its own after a barcode read
           has not reached. */ ''}
      ${backButton()}

      <div class="sheet-peek">
        <div class="sheet-head">
          ${shinSay(face, spokenKey, spokenFacts, { size: 'face-verdict', tier: v.tier })}
          ${thumbImg(thumb)}
        </div>
        <h2 class="vword">${wordFor(v.tier)}</h2>

        <div class="priceline">
          <span class="price">${money(v.askingCents)}</span>
          <span class="sub">${source ? `${escapeHtml(t('cam_at_seller', { seller: source }))}<br>` : ''}${goingRateRange(v)}</span>
        </div>

        <div class="confrow">
          ${dotsHtml(conf.dots)}
          <span class="conf-label">${escapeHtml(conf.label)}</span>
        </div>
        ${standIn}
        <p class="itemname">${escapeHtml(v.identity.label)}</p>

        <div class="actions actions-primary">
          <button type="button" class="pill solid wide" data-act="watch">
            ${alreadySaved ? say('peek_watching') : say(`peek_${v.tier}`)}
          </button>
        </div>
      </div>

      <div class="sheet-half">
        ${spreadRail(v)}
        ${disagreeShort ? `<p class="disagree">${escapeHtml(disagreeShort)}</p>` : ''}
        ${provenance(v.comparisonSet, v.askingCents)}
        ${groundedSlot()}
        ${/* No cheaper-swap slot here (D-121): the server no longer returns swaps. */ ''}
        <details class="why">
          <summary>${escapeHtml(t('cam_why'))}</summary>
          ${disagreeRest ? `<p class="detail">${disagreeRest}</p>` : ''}
          <p class="detail">${escapeHtml(renderProse(v.confidence.structuredBecause, v.confidence.because))}</p>
          ${/* D-013. `evidenceNote` is declared on Refusal and nothing declares
                it on Verdict today, so this branch is dark on every payload the
                engine currently produces. It is here because the field is
                research prose about a doubted identity, and the same doubt can
                survive into an answer: the day a verdict carries one, the
                evidence lands behind the same disclosure the refusal puts it
                behind rather than reaching nobody, which is exactly the state
                D-013 logged. Escaped, and absent when absent. */ ''}
          ${v.evidenceNote
            ? `<p class="detail">${escapeHtml(v.evidenceNote)}</p>`
            : ''}
        </details>
        <div class="actions">
          <button type="button" class="pill ghost" data-act="correct">${escapeHtml(t('cam_correct_it'))}</button>
          <button type="button" class="pill ghost" data-act="share">${escapeHtml(t('cam_share'))}</button>
        </div>
      </div>

      <div class="sheet-full">
        ${/*
             The engine's own lines, in the reader's language where this build
             can manage it. `renderLines` hands back `v.lines` untouched in
             English and for any line whose codes it has not been taught, so
             this is the same markup it has always been and the English bytes
             are the engine's own. prose.js has the rules. */ ''}
        ${renderLines(v.structuredLines, v.lines).map((l) => `<p class="line">${escapeHtml(l)}</p>`).join('')}
        <div class="thumbs" role="group" aria-label="${escapeHtml(t('cam_verdict_right_q'))}">
          <button type="button" class="thumb" data-act="thumbs-up" aria-label="${escapeHtml(t('cam_looks_right'))}">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3zm0 0 4.5-8a2 2 0 0 1 2 2.2L12.5 9H19a2 2 0 0 1 2 2.4l-1.4 7A2 2 0 0 1 17.6 20H9a2 2 0 0 1-2-2v-7z"/></svg>
          </button>
          <button type="button" class="thumb" data-act="thumbs-down" aria-label="${escapeHtml(t('cam_looks_wrong'))}">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 13V4h3a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-3zm0 0-4.5 8a2 2 0 0 1-2-2.2l1-5.8H5a2 2 0 0 1-2-2.4l1.4-7A2 2 0 0 1 6.4 4H15a2 2 0 0 1 2 2v7z"/></svg>
          </button>
        </div>
        <div class="toast-slot" data-toast-slot></div>
        <button type="button" class="pill solid wide done-btn" data-act="cancel-scan">${escapeHtml(t('done'))}</button>
      </div>
    </section>`;
}

/**
 * The refusal, which is a screen and not an error.
 *
 * Every reason gets its own sentence and its own repair, because "could not
 * price this" with no way forward is how a user learns to stop scanning.
 *
 * The category refusal's repair used to navigate to the You page's coverage
 * list, which abandoned the scan and the framed photo behind it. It now stays
 * on this sheet: a short list of what Pexi can price, fetched once when the
 * camera opens and handed in here, never a second endpoint spent per refusal.
 */
/**
 * Every reason that means "prices were found and none of them can settle this",
 * as opposed to "we do not know what this is".
 *
 * One list, because two callers need it and they must never disagree: the sheet
 * picks the refuse_thin title from it, and the scan decides whether Keep it is
 * offered. The list gained three members on 2026-09-07 when the engine stopped
 * answering four different filter conditions with one code (D-012). Missing one
 * here is not cosmetic: an unlisted reason falls through to the refuse_unknown
 * title, so a Tide refusal with thirteen prices behind it would tell the shopper
 * Pexi could not identify the product.
 *
 * The last three stopped being EMITTED on 2026-09-08, when the thin-verdict
 * path started answering those shortfalls instead of refusing on them. They
 * stay listed, and this is the whole of D-011's app half: they are still
 * members of the engine's closed `RefusalReason` union, and a refusal is a
 * stored record as well as a live answer -- a scan taken before that date and
 * reopened from Past scans hands one of these three straight back to this
 * function. Dropping them because nothing produces them today would put the
 * refuse_unknown title, "could not identify it", over thirteen prices the
 * sheet is about to list underneath it.
 */
const THIN_REASONS = new Set([
  'too_few_points',
  'no_source_response',
  'comparison_incoherent',
  'points_future_dated',
  'unusable_price_kinds',
  'points_too_stale',
  'all_points_from_asking_seller',
]);

function isThinReason(reason) {
  return THIN_REASONS.has(reason);
}

/**
 * The four ways the photo model itself never got a real look at the picture,
 * as opposed to looking and failing to read it. docs/the-photo-path.md
 * section 3: `identifyPhoto`'s `failure` field, minus `too_large` and
 * `rate_limited` (the route declining the request, handled before a scan is
 * ever attempted) and `unreadable_photo` (the model did look).
 *
 * Titled apart from `refuse_unknown` in `refusalSheet` below for hard rule 3:
 * an outage is not the shopper's photo being unclear, and saying so would be
 * the aggression landing on the wrong target.
 *
 * `model_client_error` joined this set 2026-09-28, D-150: a server with no
 * usable model key answers every route the same way this set's other four
 * members do (the call never left the building), and until today nothing
 * here checked for it, so it fell through to the honest-miss refusal ("I do
 * not know this one") on a server fault that has nothing to do with whether
 * Pexi has ever heard of the product. `catalogueLookup` (the barcode route)
 * and `runTypedSearch` (the typed route) check this set now too, not only the
 * photo route below, because `identify/src/model.ts`'s failure vocabulary is
 * shared across all three and the same server fault reaches a shopper
 * through any of them.
 */
const MODEL_DOWN_REASONS = new Set([
  'model_timeout',
  'model_outage',
  'model_rate_limited',
  'spend_cap_reached',
  'model_client_error',
]);

/** Each model-down failure's own sentence in voice.js, keyed by the failure code. */
const PHOTO_MODEL_FAILURE_LINES = {
  model_timeout: 'cam_photo_model_timeout',
  model_outage: 'cam_photo_model_outage',
  model_rate_limited: 'cam_photo_model_rate_limited',
  spend_cap_reached: 'cam_photo_spend_cap_reached',
  model_client_error: 'cam_photo_model_client_error',
};

/**
 * Item 9. The two ways the ROUTE declines a request before a model is ever
 * asked, as opposed to `MODEL_DOWN_REASONS` above (the model was asked and did
 * not answer). Both used to fall through to `cam_photo_unreadable` -- an
 * honest-miss line for what is actually a server-side throttle or a payload
 * over the cap (failure.md D9.5) -- which is exactly the class of wrong
 * answer hard rule 3 exists to stop: it reads as the shopper's photo being at
 * fault. Kept apart from `MODEL_DOWN_REASONS` because `refusalSheet` below
 * gives the two families the same treatment (a suppressed "said" line, since
 * the per-class sentence already carries both halves) but a different title.
 */
const THROTTLE_REASONS = new Set(['too_large', 'rate_limited', 'photo_tier_unsafe']);

/**
 * Item 9's countdown sentence, built from the server's own `retryAfterSeconds`
 * (app/server.ts `tooManyCalls`, threaded through by api.js) rather than a
 * guessed number -- the field already existed and nothing displayed it
 * (failure.md D9.1). `seconds` null or non-positive means the header did not
 * carry one; the line still answers (hard rule 1, always an answer), it just
 * has no number to count down. Exported and pure so the sentence itself is
 * checked without a DOM or a running timer; the interval that calls this once
 * a second to paint a live countdown is glue, not logic, and is source-checked
 * the way this file's other timers are.
 */
export function retryCountdownLine(seconds, who) {
  const whole = typeof seconds === 'number' && Number.isFinite(seconds) ? Math.ceil(seconds) : null;
  // No countdown to show: pass no fact at all. say()'s own MISSING_FACT
  // detection then falls back to the localized BARE row for this key,
  // instead of a hardcoded English placeholder living in a screen file.
  const facts = whole && whole > 0 ? { seconds: `${whole}s` } : {};
  return say('cam_scan_rate_limited', facts, who);
}

/**
 * What "Keep it" needs before it can be offered, or null.
 *
 * AVATAR.md section 3 row 39 gives the thin refusal exactly one action and
 * names it Keep it; DESIGN.md section 5 says it "records what the user read,
 * dated and attributed to a named seller". Both halves of that are conditions,
 * not decoration:
 *
 * - **A price the shopper actually gave.** Keep it exists so nobody is asked to
 *   type a number they typed ninety seconds ago. With no asking price there is
 *   nothing to keep, and the honest action is the one that asks for it.
 * - **A named shop.** A correction with no seller cannot be excluded from its
 *   own comparison later, so `store.recordCorrection` refuses to invent one and
 *   the engine uses the literal word "given" when none was named. A price
 *   attributed to nowhere is not evidence, it is a number.
 *
 * Only the thin refusals qualify. The other three are a different problem: no
 * identity and unsure-which-one do not know what the price would be about, and
 * an unsupported category has already said it will not price this at all.
 */
function keepableFrom(r, scenario, askingCents, isThin) {
  if (!isThin) return null;
  if (typeof askingCents !== 'number' || !Number.isFinite(askingCents) || askingCents <= 0) return null;
  const seller = (scenario?.askingSeller ?? '').trim();
  if (seller === '') return null;
  return {
    askingCents,
    seller,
    code: scenario?.scannedGtin ?? null,
    productId: r.identity?.id ?? null,
    label: r.identity?.label ?? scenario?.text ?? null,
    category: scenario?.category ?? null,
  };
}

/*
 * EVERYTHING TEXTUAL IN THIS FILE'S SHEETS IS ESCAPED AT THE SINK, ADDED
 * 2026-09-08.
 *
 * These builders write their result into `innerHTML`, and until today they
 * interpolated product labels, sellers, confidence labels and refusal details
 * raw. One of those carried text the shopper typed: the no-match refusal on the
 * type-it route puts the typed name into `detail`, so typing an `<img
 * src=x onerror=...>` into the name field and submitting it executed. Confirmed
 * against the built markup, not reasoned about.
 *
 * The four list screens were converted to `dom.js`'s escaping tag when that hole
 * was found in `pastscans.js`; this file was not, and it is the one with the
 * whole primary flow in it.
 *
 * ESCAPED AT THE SINK RATHER THAN AT THE SOURCE, on purpose. A sheet builder
 * cannot tell a catalogue name from something a person typed, and the rule "the
 * caller escapes" is one every future caller has to remember. The rule here is
 * that nothing textual reaches `innerHTML` from these functions without going
 * through `escapeHtml`, which is checkable by reading one file.
 */
/*
 * THE PRICE ROUTE OUT OF A REFUSAL, added 2026-09-13.
 *
 * Asked for in those words: "there should be a enter the price based on the
 * photo that the user entered if the barcode is not visible". Before today the
 * no-identity refusal offered "Type what it is" and nothing else, so a shopper
 * holding a tag Pexi could not read had one option, and it was to do Pexi's
 * job by hand. Standing in front of a price with no way to write it down is
 * the moment this app is least useful and most annoying.
 *
 * WHY IT IS NOT A SECOND PILL, and this is a real constraint rather than a
 * style choice. USAGE.md section 4 and section 7 both say a refusal carries
 * ONE action, and test/sheet.test.mjs and test/photo-screen.test.mjs both
 * count `class="pill` and assert exactly one. That rule is right: the second
 * pill on a refusal has historically been "Try again", which the downward drag
 * already does, and two equal-weight buttons on a sheet that has just failed
 * is a shopper being asked to choose between two repairs they did not want.
 *
 * So the repair stays one pill and this is a text button underneath it, which
 * is the same shape `notthis` already uses on the pad: a secondary route,
 * visibly lighter than the action above it, taking nothing away from it. The
 * primary repair can still produce a real verdict; this one never can, and the
 * hierarchy says so before the shopper taps anything.
 */
function priceRouteBtn(on) {
  if (!on) return '';
  return `<button type="button" class="pad-textbtn priceonly" data-act="priceonly">${escapeHtml(t('cam_just_the_price'))}</button>`;
}

function refusalSheet(r, scenario, categoryLabels = [], keepable = null, opts = {}) {
  const category = scenario?.category ?? 'this';
  const isCategory = r.reason === 'category_unsupported';
  const isUnsure = r.reason === 'identity_unsure';
  const isNoIdentity = r.reason === 'no_identity';
  // D-241: a typed name nothing matched. Its words are named and its one action is the barcode.
  const typedText = isNoIdentity && typeof opts.typedText === 'string' && opts.typedText.trim() ? opts.typedText.trim() : null;
  const isThin = isThinReason(r.reason);
  const isModelDown = MODEL_DOWN_REASONS.has(r.reason);
  const isThrottled = THROTTLE_REASONS.has(r.reason);

  const titleKey = isCategory
    ? 'refuse_category'
    : isUnsure
      ? 'refuse_unsure'
      : isModelDown
        ? 'refuse_unavailable'
        : isThrottled
          ? 'refuse_declined'
          : isThin
            ? 'refuse_thin'
            : typedText
              ? 'refuse_typed_none'
              : isNoIdentity
                ? 'refuse_unknown'
                : null;
  /* RULINGS.md "Errors never go unnoticed": a reason this sheet has no wording
     for throws. It used to fall through to the generic title, which said the
     wrong thing under a stored or newly added reason and hid that it had. The
     throw reaches the scan loop's catch (the retryable failure sheet) or the
     page's error handler, which track.js reports. */
  if (titleKey === null) throw new Error(`refusalSheet: no wording for the refusal reason "${r.reason}"`);
  const titleFacts = isCategory ? { category } : typedText ? { text: typedText } : {};

  // Row 8: a category refusal's detail is the engine's own paragraph, true
  // and real, but written for someone auditing the rule, not a shopper mid
  // aisle -- PLU codes, the public price series, underlying inflation. A
  // shopper does not read that, and printing all of it makes the sheet
  // harder to use and uglier, which reference.md names as a defect on its
  // own. Only the first sentence shows inline; the rest is the same words,
  // verbatim, behind a native disclosure, never rewritten or shortened into
  // something the engine did not actually say.
  let categoryShort = '';
  let categoryWhy = '';
  if (isCategory) {
    const cut = r.detail.indexOf('. ');
    categoryShort = cut === -1 ? r.detail : r.detail.slice(0, cut + 1);
    categoryWhy = cut === -1 ? '' : r.detail.slice(cut + 2);
  }

  // The engine writes its own sentence naming the repair. Pexi's voice sits
  // above it; the engine's detail is never paraphrased, because it is the part
  // that says what actually happened.
  //
  // Model-down is not given a `said` line of its own here. It used to render
  // `refuse_unavailable_why` ("This is the reader, not your photo. The
  // barcode and typing it still work.") above `r.detail`'s own per-class line
  // (`cam_photo_model_*`, e.g. "The photo reader took too long to answer this
  // one. The barcode and typing it still work.") -- both stating the same two
  // facts, what happened and what still works, in almost the same words. The
  // per-class line already carries both; this line only repeated them.
  //
  const mine = isCategory || isThin || isModelDown || isThrottled || typedText
      ? ''
      : `<p class="said">${say(isUnsure ? 'refuse_unsure_why' : 'refuse_unknown_why')}</p>`;

  // USAGE.md section 4 ("the single action, by reason") and section 7 ("on a
  // refusal: one action only... there is no share and no watch on a refusal")
  // both forbid a second pill here. `Try again` used to sit beside the repair;
  // it is now the same downward drag that already dismisses the sheet, so it
  // costs no second button.
  // Row 17/88/89, take: the no-identity refusal's one action is a second
  // route, not the dead end it used to be. USAGE.md C2 names it "Type what
  // it is"; every other reason keeps its existing repair.
  const repairBlock = isCategory
    ? `<div class="actions-primary cat-repair">
        <p class="said">${say('refuse_category_repair')}</p>
        ${categoryLabels.length
          ? `<ul class="cat-chips">${categoryLabels.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>`
          : `<p class="detail">${escapeHtml(t('cam_list_failed'))}</p>`}
        ${categoryWhy
          ? `<details class="why"><summary>${escapeHtml(t('cam_why'))}</summary><p class="detail">${escapeHtml(categoryWhy)}</p></details>`
          : ''}
      </div>`
    : `<div class="actions actions-primary">${
        keepable
          /* One action, never two. USAGE.md section 7 and section 4 both forbid
             a second pill on a refusal, and the label is the contract's own
             word. It is chrome rather than a voice key: two words, no sentence,
             and the same button on every attitude. What Pexi SAYS about it is
             keep_it_ack, which has all three. */
          ? `<button type="button" class="pill solid" data-act="keepit">${escapeHtml(t('cam_keep_it'))}</button>`
          : typedText
            ? `<button type="button" class="pill solid" data-act="cancel-scan">${escapeHtml(t(opts.words ? 'cam_scan_the_package' : 'cam_scan_the_barcode'))}</button>`
          : isNoIdentity || isModelDown || isThrottled
            ? `<button type="button" class="pill solid" data-act="typeit">${escapeHtml(t('cam_type_what_it_is'))}</button>`
            : `<button type="button" class="pill solid" data-act="correct">${escapeHtml(t('cam_correct_it'))}</button>`
      }</div>`;

  return `
    <section class="sheet refusal" data-tier="unknown" data-conf="refuses" data-detent="peek" aria-live="polite" tabindex="-1">
      ${grabber()}
      ${/* Every refusal, not only the category one (2026-09-14): a barcode
           read lands here with no shutter press, and a sheet whose only way
           back is an untaught drag traps the shopper away from the camera. */ ''}
      ${backButton()}
      <div class="sheet-peek">
        <div class="sheet-head">
          ${shinSay('unknown', titleKey, titleFacts, { size: 'face-verdict' })}
        </div>
        ${mine}
        ${/* 2026-09-15: an unchecked answer is still the answer, shown first. */ ''}
        ${scenario?.unchecked && scenario?.text
          ? `<p class="said unchecked-answer">${escapeHtml(t('cam_unchecked_answer', { label: scenario.text }))}</p>`
          : ''}
        <p class="detail">${escapeHtml(isCategory ? categoryShort : renderProse(r.structuredDetail, r.detail))}</p>
        ${repairBlock}
        ${priceRouteBtn(opts.priceRoute)}
        ${/* A typed miss has said its words in the title: "Refused." under them only blamed the shopper (2026-12-26). */ typedText ? '' : `<p class="itemname">${escapeHtml(r.identity ? r.identity.label : scenario?.unchecked && scenario?.text ? scenario.text : t('cam_no_confident_match'))} &middot; ${
          /*
           * `refusalLabel` restates the reason as a full sentence, e.g.
           * "Refused. The photo reader took too long." -- exactly the fact
           * `r.detail` above already gave, in fuller words. That is the right
           * call when this footer is the ONLY sentence a reason gets, which
           * is what it is on a reopened refusal in pastscans.js; here it sits
           * under a sentence that already said it. The footer adds a fact
           * (the plain word "Refused") without repeating the one it does not
           * need to say twice.
           */
          isModelDown ? t('cam_refused_sentence') : refusalLabel(r.reason)
        }</p>`}
      </div>
      <div class="sheet-half">
        ${r.evidence.length
          ? `<p class="because">${say('refuse_evidence_some')}</p>${provenance(r.evidence)}`
          : typedText ? '' : `<p class="because">${say('refuse_evidence_none')}</p>`}
        ${r.evidenceNote
          ? `<details class="why"><summary>${escapeHtml(t('cam_why'))}</summary><p class="detail">${escapeHtml(r.evidenceNote)}</p></details>`
          : ''}
        ${/* The search's prices and reviews, on a refusal too (2026-09-15):
             our own engine refusing for want of sellers must not hide what the
             search found. Still its own section, below Pexi's evidence. */ ''}
        ${groundedSlot()}
        ${/* No cheaper-swap slot here (D-121): the server no longer returns swaps. */ ''}
        ${/* (Two empty template lines, kept so answer-snapshot.test.mjs stays byte-identical.) */ ''}
      </div>
    </section>`;
}

/**
 * The whole sheet for a scan with no connection (beta gap item 21): one title,
 * one plain sentence, no product name, no price, no action that could answer
 * from what the phone holds. The back button and the drag down are the way out.
 */
/**
 * THE GEMINI ANSWER (beta gaps item 3, 2026-09-19).
 *
 * `/api/price` now answers a scan with one Gemini answer, `{ kind: 'gemini',
 * ...marks, grounded }`, and never with a `verdict`. Until this sheet existed a
 * good answer fell into the refusal branch and the shopper saw a refusal for
 * it, on the app's main screen.
 *
 * PEXI COMPUTES AND SHOWS NO PRICE MATH HERE (rule 6 of the beta gaps list).
 * The headline word is Gemini's own zone code for the shelf price against the
 * user's lines, put into words by the same three strings the price line uses
 * (`priceline_zone_*`, which say "your line" and never grade the price). The
 * middle price and the shelf label are Gemini's values handed in as text by
 * `geminiReading`; there is no `money()`, no percentage and no comparison in this
 * function. The offers, reviews, alternatives and the price line itself are the
 * grounded block, mounted by `fillGrounded` exactly as the verdict sheet
 * mounts it. The catalogue is not consulted for an answer, so this sheet has
 * no swaps slot and `fillCheaper` never runs on it.
 *
 * NO WATCH AND NO SHARE. Both need an identity id and a usual price in cents,
 * which the verdict carried and this answer does not (and Pexi may not work
 * one out from Gemini's numbers). A sheet that offered them would offer two
 * buttons that could only do nothing.
 */
const GEMINI_ZONE_KEY = {
  under_your_line: 'priceline_zone_under',
  middle: 'priceline_zone_middle',
  over_your_line: 'priceline_zone_over',
};

/*
 * Gemini's zone, in the tier names the colour system already binds.
 *
 * `tokens.css` binds `--tier`, `--tier-bright` and `--tier-on` off
 * `[data-tier]`, and `DESIGN.md` Law 2 is "hue for the judgment, fill for the
 * confidence". This sheet hardcoded `data-tier="unknown"`, so after the Gemini
 * rewrite every answer painted in the unknown grey and a good price, a fair
 * one and a walk away were the same colour on the app's main screen. The zone
 * was on the section the whole time, in `data-zone`, and nothing read it: no
 * CSS rule and no JS anywhere keys on `data-tier` except the token bindings.
 *
 * No zone stays unknown, which is the honest answer: with no shelf price there
 * is no judgment to give a hue to.
 */
const GEMINI_ZONE_TIER = {
  under_your_line: 'good',
  middle: 'fair',
  over_your_line: 'walk_away',
};

/** The thumbs pair for the Gemini answer sheet; the verdict sheet keeps its own copy of the same markup. */
function thumbsBlock() {
  return `<div class="thumbs" role="group" aria-label="${escapeHtml(t('cam_verdict_right_q'))}">
          <button type="button" class="thumb" data-act="thumbs-up" aria-label="${escapeHtml(t('cam_looks_right'))}">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3zm0 0 4.5-8a2 2 0 0 1 2 2.2L12.5 9H19a2 2 0 0 1 2 2.4l-1.4 7A2 2 0 0 1 17.6 20H9a2 2 0 0 1-2-2v-7z"/></svg>
          </button>
          <button type="button" class="thumb" data-act="thumbs-down" aria-label="${escapeHtml(t('cam_looks_wrong'))}">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 13V4h3a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-3zm0 0-4.5 8a2 2 0 0 1-2-2.2l1-5.8H5a2 2 0 0 1-2-2.4l1.4-7A2 2 0 0 1 6.4 4H15a2 2 0 0 1 2 2v7z"/></svg>
          </button>
        </div>`;
}

/**
 * The price-match line (docs/mvp-plan.md, "show this to the cashier"): the
 * server's `priceMatch { store, line, conditions, seller, url }`, produced
 * only when the scan carried both a store name and a shelf price. The line and
 * the conditions are the server's words from app/src/price-match.ts, shown as
 * they arrived; nothing is computed here. No block at all without a line.
 */
export function priceMatchBlock(pm) {
  const text = (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
  const line = text(pm?.line);
  if (!line) return '';
  const conditions = Array.isArray(pm.conditions)
    ? pm.conditions.map(text).filter(Boolean)
    : (text(pm.conditions) ? [text(pm.conditions)] : []);
  const seller = text(pm.seller);
  const url = text(pm.url);
  const link = seller && url && /^https?:\/\//i.test(url)
    ? `<a class="pm-seller" href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(seller)}</a>`
    : (seller ? `<span class="pm-seller">${escapeHtml(seller)}</span>` : '');
  return `<section class="pm" data-price-match aria-label="${escapeHtml(t('pm_heading'))}">
          <h3 class="gem-alts-heading">${escapeHtml(t('pm_heading'))}</h3>
          <p class="pm-line" data-pm-line>${escapeHtml(line)}</p>
          ${link ? `<p class="detail">${link}</p>` : ''}
          ${conditions.length ? `<ul class="pm-conditions">${conditions.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>` : ''}
        </section>`;
}

/**
 * Whether an answer says it is cheaper elsewhere, which is when the one-tap
 * "What did you do?" row shows (docs/mvp-plan.md, "Acts on it"). Two signals,
 * both the server's and neither computed here: Gemini's own zone put the shelf
 * price over the user's line, or the server found a cheaper offer a till here
 * will match.
 */
export function saysCheaperElsewhere(zone, priceMatch) {
  return zone === 'over_your_line' || Boolean(priceMatch && typeof priceMatch.line === 'string' && priceMatch.line.trim());
}

const OUTCOME_KEYS = ['bought_elsewhere', 'price_matched', 'bought_here', 'not_bought'];

/** The one-tap outcome row. Each button posts its outcome once (api.js `postScanOutcome`). */
export function outcomeRow() {
  return `<div class="gem-outcome" role="group" aria-labelledby="gem-outcome-q" data-outcome-row>
          <p class="detail" id="gem-outcome-q">${escapeHtml(t('outcome_q'))}</p>
          <div class="gem-outcome-opts">
            ${OUTCOME_KEYS.map((k) => `<button type="button" class="pill ghost" data-act="outcome" data-outcome="${k}" aria-pressed="false">${escapeHtml(t(`outcome_${k}`))}</button>`).join('')}
          </div>
        </div>`;
}

/**
 * Whether this Gemini reply is a failure to answer rather than an answer.
 * `failure` is the server's own code (a call that did not come back), the
 * `nothing_to_price` reason is a request with nothing to look up, and a block
 * with nothing to show is the same thing to the person holding the phone. An
 * answer marked "not fully confident" is NOT a failure: it still shows.
 */
function geminiFailed(result) {
  if (!result || result.kind !== 'gemini') return false;
  if (result.failure || result.reason === 'nothing_to_price') return true;
  return !geminiReading(result.grounded).hasContent;
}

const GEMINI_ALT_KINDS = ['same_product', 'substitute', 'used_copy', 'newer_model', 'other'];

/**
 * Gemini's alternatives (beta gap item 18), a plain list under the answer: the
 * name, why it is an alternative, and its price as Gemini returned it. Every
 * word and figure is the model's; Pexi adds no price math here, and a row whose
 * reason is missing falls back to a plain sentence for its kind. NO SECTION AT
 * ALL when there are none, not an empty heading.
 */
function alternativesBlock(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return '';
  const items = rows.map((a) => {
    const kind = GEMINI_ALT_KINDS.indexOf(a.kind) === -1 ? 'other' : a.kind;
    const named = a.brand && !a.name.toLowerCase().includes(a.brand.toLowerCase()) ? `${a.brand} ${a.name}` : a.name;
    const why = [a.reason ?? t(`gem_alt_kind_${kind}`), a.store ? t('gem_alt_at', { store: a.store }) : null]
      .filter(Boolean)
      .join(', ');
    /* The store's link beside the price when the row carried one (2026-09-21,
       every price shows its store and its link). The href is the wire's value. */
    const link = a.url
      ? `<a class="gem-alt-link" href="${escapeHtml(a.url)}" target="_blank" rel="noopener">${escapeHtml(a.store ?? t('open'))}</a>`
      : '';
    return `<li class="gem-alt" data-gem-alt><span class="gem-alt-name">${escapeHtml(named)}</span><span class="gem-alt-price">${escapeHtml(a.price)}</span><span class="gem-alt-why">${escapeHtml(why)}</span>${link}</li>`;
  });
  return `<section class="gem-alts" data-gemini-alternatives aria-label="${escapeHtml(t('gem_alt_heading'))}">
          <h3 class="gem-alts-heading">${escapeHtml(t('gem_alt_heading'))}</h3>
          <ul class="gem-alt-list">${items.join('')}</ul>
        </section>`;
}

/**
 * WHEN THE ANSWER WAS CHECKED, as one short sentence, or '' when there is
 * nothing honest to say.
 *
 * Ruling 1 (docs/decisions.md) permits a repeat scan of a known barcode to be
 * answered from a stored answer, and states the condition it is permitted
 * under: the price "is cached for six hours and ALWAYS SHOWN WITH WHEN IT WAS
 * CHECKED". That half was never built, so a shopper could be shown a price up
 * to six hours old as though it had just been looked up. This is that half.
 *
 * It is Pexi's own fact about when Pexi asked, not one of Gemini's bytes, so
 * it is a sentence of ours OUTSIDE the grounded root (grounded.js, term 1) and
 * its words live in ui-strings.js.
 *
 * `ago` is lib/dom.js's, already used by past scans, saved and the watchlist,
 * and it is the file that owns the units and the French word order. A second
 * relative-time function would be a second set of thresholds to keep in step.
 *
 * THE THREE WAYS A CLOCK LIES, all of them answered here rather than in the
 * string table:
 *   - no time on the wire, or one no clock can parse: `geminiReading` already
 *     turned both into null, and null renders nothing at all. Never "checked
 *     unknown", which claims a check happened at an hour nobody knows.
 *   - a time in the future, which a phone whose clock is behind the server's
 *     produces routinely: it takes the bare "just now" sentence. `ago` would
 *     clamp it to "0 min ago", and nothing here can ever print "in 3 hours".
 *   - under a minute old, which is every fresh scan: the same bare sentence,
 *     because "checked 0 min ago" is a worse way to say "just now".
 */
function geminiCheckedLine(fetchedAt) {
  if (fetchedAt === null || fetchedAt === undefined) return '';
  const at = Date.parse(fetchedAt);
  if (!Number.isFinite(at)) return '';
  const elapsed = Date.now() - at;
  if (elapsed < 60000) return t('cam_gem_checked_now');
  return t('cam_gem_checked', { when: ago(fetchedAt) });
}

function geminiSheet(result, item, thumb, earlier = []) {
  const g = geminiReading(result.grounded);
  // The server's price-match line (the camera puts the identify call's one on
  // the result when the price answer carried none).
  const priceMatch = result.priceMatch ?? null;
  const unsure = result.lowConfidence === true || g.lowConfidence;
  const conf = confidenceOf({ ...result, failure: null, reason: undefined, lowConfidence: unsure });
  const zoneKey = g.zone ? GEMINI_ZONE_KEY[g.zone] : null;
  const name = g.name ?? item?.text ?? '';
  // The headline is Gemini's word on the user's scale; with no shelf price to
  // place there is no zone, and the product's name leads instead.
  const headline = zoneKey ? t(zoneKey) : (name || t('cam_gem_answered_word'));
  const medianLine = g.median === null
    ? ''
    : escapeHtml(g.unitLabel === null
      ? t('cam_gem_median_bare', { median: g.median })
      : t('cam_gem_median', { median: g.median, unit: g.unitLabel }));
  const shelfLine = g.shelfLabel === null ? '' : escapeHtml(t('cam_gem_shelf', { label: g.shelfLabel }));
  const lines = [medianLine, shelfLine].filter(Boolean).join('<br>');
  const reasons = Array.isArray(result.confidenceReasons) ? result.confidenceReasons : g.confidenceReasons;
  const checked = geminiCheckedLine(g.fetchedAt);

  return `
    <section class="sheet verdict gemini" data-kind="gemini" data-tier="${GEMINI_ZONE_TIER[g.zone] ?? 'unknown'}" data-zone="${escapeHtml(g.zone ?? '')}" data-conf="${conf.level}" data-conf-reasons="${escapeHtml(reasons.join(' '))}" data-detent="peek" aria-live="polite" tabindex="-1">
      ${grabber()}
      ${backButton()}

      <div class="sheet-peek">
        <div class="sheet-head">
          ${shinSay(unsure ? 'unknown' : 'idle', unsure ? 'gem_unsure' : 'gem_answer', {}, { size: 'face-verdict', tier: 'unknown' })}
          ${thumbImg(thumb)}
        </div>
        <h2 class="vword${zoneKey ? '' : ' small'}" data-gemini-headline>${escapeHtml(headline)}</h2>
        ${zoneKey ? `<div class="vd-estimate" data-vd-estimate>${escapeHtml(t('vd_estimate'))}</div>` : ''}
        ${lines ? `<div class="priceline"><span class="sub" data-gemini-figures>${lines}</span></div>` : ''}
        ${unsure ? `<div class="confrow"><span class="conf-label" data-not-confident>${escapeHtml(conf.label)}</span></div>` : ''}
        ${zoneKey && name ? `<p class="itemname">${escapeHtml(name)}</p>` : ''}
        ${checked ? `<p class="conf-label gem-checked" data-gem-checked>${escapeHtml(checked)}</p>` : ''}
      </div>

      <div class="sheet-half">
        ${groundedSlot()}
        ${priceMatchBlock(priceMatch)}
        ${saysCheaperElsewhere(g.zone, priceMatch) ? outcomeRow() : ''}
        ${alternativesBlock(g.alternatives)}
        ${(() => {
          const chart = historyChartHtml(earlier, { format: (c) => money(c), heading: t('cam_hist_heading'), alt: t('cam_hist_alt', { n: String(Array.isArray(earlier) ? earlier.length : 0) }) });
          return chart ? `<div class="gem-hist" data-gem-history>${chart}</div>` : '';
        })()}
        <div class="actions">
          <button type="button" class="pill ghost" data-act="correct">${escapeHtml(t('cam_correct_it'))}</button>
        </div>
      </div>

      <div class="sheet-full">
        ${thumbsBlock()}
        <div class="toast-slot" data-toast-slot></div>
        <button type="button" class="pill solid wide done-btn" data-act="cancel-scan">${escapeHtml(t('done'))}</button>
      </div>
    </section>`;
}

/**
 * The state for a Gemini reply that did not carry an answer. Plain and kind:
 * one line in the mascot's voice, one way to try again, never the raw code and
 * never the refusal sheet's "could not price this" wording, because nothing was
 * refused. It is the needs-connection sheet's shape (peek only), so it lands
 * on a control the shopper can reach.
 */
function geminiFailureSheet(result, item) {
  const key = result.reason === 'nothing_to_price' ? 'gem_nothing' : 'gem_failed';
  return `
    <section class="sheet refusal gemini-failed" data-kind="gemini" data-tier="unknown" data-conf="refuses" data-detent="peek" aria-live="polite" tabindex="-1" data-gemini-failed>
      <span class="grabber" aria-hidden="true"></span>
      ${backButton()}
      <div class="sheet-peek">
        <div class="sheet-head">
          ${shinSay('unknown', key, {}, { size: 'face-verdict' })}
        </div>
        ${item?.text ? `<p class="itemname">${escapeHtml(item.text)}</p>` : ''}
        <div class="actions actions-primary">
          <button type="button" class="pill solid" data-act="gem-retry">${escapeHtml(t('try_again'))}</button>
        </div>
      </div>
    </section>`;
}

/**
 * Why an answer is not fully confident, in a few plain words, for the half
 * detent where the estimate came from is said (D13; RULINGS.md "V1 verdict screen
 * mechanics", 2026-10-10: the top of the verdict is for useful information only,
 * so this never sits under the verdict word). Low only. Specific, with the count
 * where there is one (R-45, R-69): "1 price found, blended with its category",
 * never the generic "few prices". Empty string for medium and high.
 */
function confidenceReason(v) {
  // Only an answer from its own prices needs a reason of its own; for every other source the
  // provenance line already says why it is thin, and saying it twice is the repeat audit row 8 removed.
  if (v.confidence !== 'low' || v.basis !== 'own_prices') return '';
  return t('vd_why_own_count', { n: v.n || v.dots.length || 1 });
}

/** R-45: the confidence in a word and three dots, lit 3 / 2 / 1. Never a percentage, never colour alone. */
function confidenceRow(v) {
  const lit = { high: 3, medium: 2, low: 1 }[v.confidence];
  // Drawn marks, not text: the word beside them says the same thing to a screen reader.
  const dots = [0, 1, 2].map((i) => `<i class="conf-dot${i < lit ? ' filled' : ''}" aria-hidden="true"></i>`).join('');
  const reason = confidenceReason(v);
  return `<div class="vd-conf" data-vd-conf="${v.confidence}">
          <span class="conf-meter">${dots}</span>
          <span class="vd-conf-word">${escapeHtml(t(`vd_conf_${v.confidence}`))}</span>
          ${reason ? `<span class="vd-reason" data-vd-reason>${escapeHtml(reason)}</span>` : ''}
        </div>`;
}

/** Whole days from an ISO date to today, never below 0. */
function daysSince(iso) {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return null;
  return Math.max(0, Math.floor((Date.now() - then) / 86_400_000));
}

/**
 * R-56: where the estimate came from, in plain words, with the count and the
 * newest date where it has them ("3 prices from 3 shops, newest 3 days ago").
 * Every source the contract names has words; an unknown one never reaches here
 * (checkVerdict throws first).
 */
function provenanceLine(v) {
  if (v.basis === 'national_average') {
    const na = v.nationalAverage;
    if (!na) return t('vd_prov_national_average');
    if (na.sizeAssumed && na.product) return t('cat_basis_statcan_sized', { place: na.place, month: na.month, product: na.product });
    return t('cat_basis_statcan', { place: na.place, month: na.month });
  }
  if (v.basis !== 'own_prices') return t(`vd_prov_${v.basis}`);
  // D-259 (2026-11-11 walk, "7 prices from 7 shops" above a 12-row list): the
  // line describes the "Prices Pexi has seen" list under it, so it counts every
  // row that list shows, sale ones included, and each shop once. The server's
  // `n` (fresh shops keyed seller|place) is only the fallback with no dots.
  const listed = v.dots;
  const prices = listed.length || v.n || 0;
  const shops = listed.length
    ? new Set(listed.map((d) => String(d.store ?? '').trim().toLowerCase())).size
    : (v.n || prices);
  const newest = listed.map((d) => d.seenOn).filter(Boolean).sort().pop();
  const days = newest ? daysSince(newest) : null;
  return t('vd_prov_own_prices', { prices, shops, ago: days === null ? '' : days === 0 ? t('vd_today') : t('vd_days_ago', { n: days }) });
}

/** R-46: a long store name loses its middle, never its ends; the quantity is never cut. */
function middleEllipsis(text, max) {
  if (text.length <= max) return text;
  const keep = max - 1;
  const head = Math.ceil(keep / 2);
  return `${text.slice(0, head).trimEnd()}…${text.slice(text.length - (keep - head)).trimStart()}`;
}

/** A per-unit label off the wire, in the reader's language when this build knows it. */
function unitWords(label) {
  // The wire's own label, as a key: a label this build has no words for is shown as it came.
  const key = `vd_unit_${String(label).toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
  try {
    return t(key);
  } catch {
    return label;
  }
}

/** A short number in the reader's language ("0.3" / "0,3"). */
function localNumber(s) {
  const n = Number(s);
  try {
    return new Intl.NumberFormat(localeTag(), { maximumFractionDigits: 2 }).format(n);
  } catch {
    return s;
  }
}

/** The rounded estimate as money (R-42, R-43): the typical price and both band ends. */
function estimateMoney(cents, currency) {
  return money(roundEstimateCents(cents), currency);
}

/**
 * THE VERDICT (the receipt design, 2026-12-20): a full page that takes the colour of the answer. `distributionSheet`
 * below draws it for a drawable `verdict`.
 *
 * The first screen: the word on its field, the product's photo with the percent stamped on it, then a torn receipt
 * with the name and price, how far from usual in money, the price ruler and the way to the store prices. Under it,
 * by scrolling: correct it, share, how sure Pexi is and why, notes, every price Pexi has seen, and the thumbs. The
 * two buttons stay at the bottom of the screen the whole way down.
 *
 * Doubt is drawn, not said, on the first screen (RULINGS.md "V1 verdict screen mechanics"): at low confidence the
 * field and the bars are hollow and the face is plain. The word for it and the reason are lower down (R-45, R-69).
 *
 * With no price on the tag there is no verdict word: the page names the price to aim for and asks for the one on
 * the shelf (R-70).
 *
 * A price dragged on the ruler (`tryCents`) is a "what if": it redraws the page and is kept and filed nowhere until
 * "Use" is tapped.
 *
 * FAILS LOUDLY: a verdict the page would have to guess about throws, naming the field (`checkVerdict`); so does a
 * typed price that is not a price. The caller reports it and shows the fault sheet.
 *
 * @param {object} raw     the wire's `verdict`
 * @param {object} opts    `name` the product's label, `thumb`, `saved` whether it is already on the watchlist,
 *                         `bought` whether this scan is marked Bought, `typedCents` a price the shopper typed on
 *                         this page or picked from "Did you mean" (newer than the server's `shopper`), `still` to
 *                         draw without the entry motion (a repaint of a page already on screen)
 */
/**
 * The amount a shopper sets on produce sold by weight (2026-11-14): less / more, a lb-kg switch and the total
 * for that amount at the price per pound on the tag. The verdict above it stays per pound.
 */
function amountBlock(perLbCents, amount, currency) {
  const a = cleanAmount(amount);
  const qtyText = `${localNumber(a.qty)} ${t(`vd_unit_${a.unit}`)}`;
  const cents = totalCents(perLbCents, a);
  const unitBtn = (u) => `<button type="button" role="radio" class="vd-amt-u" data-act="amount-unit" data-unit="${u}" aria-checked="${a.unit === u ? 'true' : 'false'}">${escapeHtml(t(`vd_unit_${u}`))}</button>`;
  return `<div class="vd-amount" data-vd-amount>
          <div class="vd-amt-step">
            <button type="button" class="vd-amt-btn" data-act="amount-step" data-dir="-1" aria-label="${escapeHtml(t('vd_amount_less'))}">−</button>
            <span class="vd-amt-qty" data-amount-qty>${escapeHtml(qtyText)}</span>
            <button type="button" class="vd-amt-btn" data-act="amount-step" data-dir="1" aria-label="${escapeHtml(t('vd_amount_more'))}">+</button>
          </div>
          <div class="vd-amt-units" role="radiogroup" aria-label="${escapeHtml(t('vd_amount_group'))}">${AMOUNT_UNITS.map(unitBtn).join('')}</div>
          <b class="vd-amt-total" data-amount-total aria-live="polite" aria-label="${escapeHtml(t('vd_amount_total', { amount: qtyText }))}">${escapeHtml(money(cents ?? 0, currency))}</b>
        </div>`;
}

/** A figure set in the design's marker pen: `line` with the part between its two marks highlighted. */
function penned(key, figure) {
  return escapeHtml(t(key, { amount: '\u0001', end: '\u0002' }))
    .replace(/\u0001([^\u0002]*)\u0002/, (_, rest) => `<span class="highlight">${escapeHtml(figure)}${rest}</span>`);
}

/** The one sentence: how far from usual, in money. Trying a price says "You'd pay". */
function payLine(s, v, { trying = false, perLb = false } = {}) {
  const diff = Math.round(s.cents - v.centreCents);
  // Under one percent is "right at it": a one-cent difference from a rounded estimate means nothing.
  if (Math.abs(diff) * 100 < v.centreCents) return escapeHtml(t('vd_pay_same'));
  const figure = money(Math.abs(diff), v.currency) + (perLb ? t('vd_per_lb_short') : '');
  return penned(diff < 0 ? (trying ? 'vd_try_less' : 'vd_pay_less') : trying ? 'vd_try_more' : 'vd_pay_more', figure);
}

/** The ruler for one verdict, every word localised (lib/price-ruler.js). With no price it marks the one to aim for. */
function distRuler(v, { trying = null, still = false } = {}) {
  const est = (c) => estimateMoney(c, v.currency);
  const s = v.shopper;
  const anchor = s?.cents ?? goalCents(v);
  const cents = trying ?? anchor;
  const at = trying || s ? shopperFor(cents, v) : null;
  const facts = { centre: est(v.centreCents), low: est(v.p10Cents), high: est(v.p90Cents) };
  const alt = at
    ? t('vd_alt_marked', { ...facts, verdict: t(`vd_zone_${at.zone}`), asking: money(cents, v.currency), where: distWhere(at, v) })
    : t('vd_alt_bare', facts);
  return rulerHtml(v, {
    cents,
    anchorCents: anchor,
    still,
    alt: `${alt} ${t('vd_band_alt', facts)}`,
    mark: t(at ? 'vd_you' : 'vd_goal'),
    tryLabel: t('vd_try_price'),
    value: at ? `${money(cents, v.currency)}, ${t(`vd_zone_${at.zone}`)}` : money(cents, v.currency),
    ends: [
      { word: t('vd_low'), price: facts.low },
      { word: t('vd_typical_word'), price: facts.centre },
      { word: t('vd_high'), price: facts.high },
    ],
  });
}

/** The price where the word turns good, rounded down so paying it is always good. The same number the pill and pad say. */
function goalCents(v) {
  return Math.max(1, Math.floor(zoneCuts(v.centreCents, v.thresholds).good));
}

/** The design's 52 px word, smaller for a long one so it stays on one line at any width. */
function wordFit(text) {
  return Math.min(1, Math.round((12 / Math.max(1, text.length)) * 100) / 100);
}

/** Misses in a row, for the whole session: leaving the camera and coming back does not start it again. */
const missRun = createMissRun();

/** An answer priced from the words on the thing says what it is a price for, and lets the name be put right. */
function wordsLine(words, v) {
  const unit = words.per ? t(`words_per_${words.per}`) : v.basis === 'claude_typical' && words.unit ? t('words_price_for', { unit: words.unit }) : '';
  if (words.failed) return `<p class="v-words"><span role="status">${escapeHtml(t('words_fix_failed'))}</span><button type="button" data-act="words-fix">${escapeHtml(t('words_fix'))}</button></p>`;
  return `${words.brandUnknown ? `<p class="v-words-brand">${escapeHtml(t('words_brand_unknown'))}</p>` : ''}<p class="v-words">${unit ? `<span data-words-unit>${escapeHtml(unit)}</span>` : ''}<button type="button" data-act="words-fix">${escapeHtml(t('words_fix'))}</button></p>`;
}

function distributionSheet(raw, { name = '', thumb = null, saved = false, typedCents = null, tryCents = null, still = false, shopperReport = null, sold = null, amount = null, bought = false, words = null } = {}) {
  checkVerdict(raw);
  if (typedCents !== null && typedCents !== undefined && !(typeof typedCents === 'number' && Number.isFinite(typedCents) && typedCents > 0)) {
    throw new Error(`distributionSheet: the typed price (typedCents ${JSON.stringify(typedCents) ?? String(typedCents)}) is not a price`);
  }
  // R-42: everything on the sheet is worked out from the rounded estimate the shopper sees.
  const base = asShown(usableVerdict(raw));
  // A price typed on this sheet (or a "Did you mean" tap) is newer than the server's reading of the tag.
  const v = { ...base, shopper: typedCents ? shopperFor(typedCents, base) : base.shopper ? shopperOf(base) : null };
  const trying = typeof tryCents === 'number' && tryCents > 0 ? tryCents : null;
  // What the page is about: the price being tried while the ruler is dragged, else the shopper's own.
  const s = trying ? shopperFor(trying, v) : v.shopper;
  const zone = s?.zone ?? null;
  const tier = zone ? ZONE_TIER[zone] : 'unknown';
  const fmt = (c) => money(c, v.currency);
  // The face only, its mood following the zone and the confidence gate (distFace).
  // No bubble words on the verdict (RULINGS.md "V1 verdict screen mechanics",
  // 2026-10-10): every line there repeated the verdict word or hedged it.
  const face = distFace(zone, v.confidence);
  const headline = t(zone ? `vd_hero_${zone}` : 'vd_hero_none');
  const sizeWord = t('vd_size_unknown');
  // A note that only repeats a line already on the sheet is dropped; a note that changes the answer stays (audit row 9's rule).
  const repeats = new Set([...(v.basis === 'claude_typical' ? ['claude_estimate'] : []), ...(v.confidence === 'low' ? ['few_prices'] : [])]);
  const notes = v.notes
    .filter((n) => !repeats.has(n))
    .map((n) => `<li class="vd-note" data-vd-note="${n}">${escapeHtml(t(`vd_note_${n}`))}</li>`)
    .join('');
  const bigger = v.biggerPack
    ? `<p class="detail vd-bigger" data-vd-bigger>${escapeHtml(t('vd_bigger_pack', { quantity: v.biggerPack.quantity ?? '', store: v.biggerPack.store ?? '', price: fmt(v.biggerPack.perUnitCents), unit: unitWords(v.perUnit?.label ?? '') }))}</p>`
    : '';
  // R-46: a row per price, 72 px: store and city, then quantity and date, the price on the right, "Sale" as a tag.
  const anySale = v.dots.some((d) => d.kind === 'sale');
  const dots = v.dots.length
    ? `<h3 class="vd-dots-h">${escapeHtml(t('vd_dots_heading'))}</h3><ul class="vd-dots" data-vd-dots>${v.dots
        .map((d) => {
          const seen = priceAge(d.seenOn);
          const old = seen.old;
          const where = [d.store, d.city].filter(Boolean).join(', ');
          // R-55: the date by the one rule every list uses, never a raw ISO day.
          const second = [d.quantity ?? sizeWord, seen.label].join(' · ');
          return `<li class="vd-dotrow${d.kind === 'sale' ? ' sale' : ''}${old ? ' old' : ''}"><div class="vd-dr-l"><b class="vd-dr-store">${escapeHtml(where)}</b><span class="vd-dr-sub">${escapeHtml(second)}</span></div><div class="vd-dr-r"><span class="vd-dr-price">${escapeHtml(fmt(d.cents))}</span>${d.kind === 'sale' ? `<span class="vd-tag">${escapeHtml(t('vd_sale'))}</span>` : ''}${old ? `<span class="vd-tag vd-tag-old">${escapeHtml(t('vd_old'))}</span>` : ''}</div></li>`;
        })
        .join('')}</ul>${anySale ? `<p class="vd-sale-note">${escapeHtml(t('vd_sale_note'))}</p>` : ''}`
    : '';
  const saveLabel = t(saved ? 'vd_saved' : 'vd_save');
  const sellers = v.n ? `<small class="vd-sellers">${escapeHtml(t(v.basis === 'own_prices' ? 'vd_based_on_sellers' : 'vd_based_on_items', { n: v.n }))}</small>` : '';

  const byWeight = Boolean(s) && soldByWeight(sold);
  // The receipt character is this one line; with a photo he says the sentence, with none he is the picture.
  const who = shinFace(face, { size: thumb ? 44 : 'face-verdict', tier });
  const pct = s ? Math.round(s.offByPct) : 0;
  const stores = new Set(v.dots.map((d) => d.store)).size;
  const explain = s ? payLine(s, v, { trying: trying !== null, perLb: byWeight }) : penned('vd_aim', fmt(goalCents(v)));
  const small = [
    s?.beyond && multipleShown(v) ? escapeHtml(t('vd_multiple', { m: localNumber(multipleOf(s.cents, v.centreCents)) })) : '',
    `<span class="vd-estimate" data-vd-estimate>${escapeHtml(t('vd_estimate'))}</span>`,
    s ? '' : sellers,
  ].filter(Boolean).join(' · ');
  const foot = trying
    ? `<button type="button" class="cta" data-act="try-use">${icon('tick', 21)}<span>${escapeHtml(t('vd_use_price', { price: fmt(trying) }))}</span></button>
        <button type="button" class="round big pale" data-act="try-cancel" aria-label="${escapeHtml(t('vd_try_cancel'))}">${icon('close', 24)}</button>`
    : `${s
        ? `<button type="button" class="cta" data-act="dist-bought" data-haptic="own" aria-pressed="${bought ? 'true' : 'false'}">${icon(bought ? 'tick' : 'bag', 21)}<span>${escapeHtml(t(bought ? 'prog_bought' : 'vd_mark_bought'))}</span></button>`
        : `<button type="button" class="cta" data-act="dist-price">${escapeHtml(t('vd_tell_price'))}</button>`}
        <button type="button" class="round big lime" data-act="cancel-scan" aria-label="${escapeHtml(t('vd_scan_next'))}">${icon('scan', 26)}</button>`;

  return `
    <section class="sheet verdict dist vpage" data-kind="distribution" data-tier="${tier}"${zone === 'great' ? ' data-great' : ''} data-zone="${escapeHtml(zone ?? '')}" data-conf="${s ? DIST_CONF[v.confidence] : 'reading'}" data-confidence="${v.confidence}" data-basis="${escapeHtml(v.basis)}"${trying ? ' data-trying' : ''} data-detent="peek" aria-live="polite" tabindex="-1">
      <div class="sheet-peek tone${still ? ' is-still' : ''}">
        <div class="v-hero">
          <div class="v-bar">
            <button type="button" class="round" data-act="cancel-scan" aria-label="${escapeHtml(t('back_to_camera'))}">${icon('close', 22)}</button>
            ${wordmarkSvg({ cls: 'v-logo' })}
            <button type="button" class="round" data-act="dist-save" data-haptic="own" aria-pressed="${saved ? 'true' : 'false'}" aria-label="${escapeHtml(saveLabel)}">${icon('save', 22, { fill: saved })}</button>
          </div>
          <h2 class="vword" data-dist-headline data-live="word" style="--fit:${wordFit(headline)}">${escapeHtml(headline)}</h2>
          <div class="v-pic">
            ${doodles()}
            ${thumb ? `<span class="v-photo">${thumbImg(thumb)}</span>` : who}
            <span data-live="stamp">${s && Math.abs(pct) < 100 ? stamp(`<span data-dist-pct>${pct > 0 ? '+' : pct < 0 ? '\u2212' : ''}${Math.abs(pct)}<em>%</em></span>`) : ''}</span>
          </div>
        </div>
        <div class="v-paper paper tear">
          <div class="v-item">
            ${name ? `<p class="itemname" role="button" tabindex="0" data-act="name-open" aria-expanded="false" data-dist-name>${escapeHtml(name)}</p>` : '<span></span>'}
            <button type="button" class="v-price${s ? '' : ' is-none'}" data-act="dist-price" data-live="price">${s
              ? `<span class="price">${escapeHtml(fmt(s.cents))}</span>${byWeight ? `<span class="vd-ask-cap">${escapeHtml(t('vd_on_tag_per_lb'))}</span>` : ''}${trying ? '' : icon('edit', 16)}<span class="sr-only">${escapeHtml(t('vd_change_price'))}</span>`
              : escapeHtml(t('vd_add_price'))}</button>
          </div>
          ${words ? wordsLine(byWeight ? { ...words, per: null, unit: null } : words, v) : ''}
          ${byWeight ? amountBlock(s.cents, amount, v.currency) : ''}
          <div class="dashed"></div>
          <div class="v-say">${thumb ? who : ''}<div><p class="vd-line" data-dist-line data-live="line">${explain}</p><p class="vd-small" data-live="small">${small}</p></div></div>
          ${v.shopper?.suspect ? `<button type="button" class="pill ghost vd-suspect" data-act="dist-suspect" data-cents="${v.shopper.suspect.suggestCents}">${escapeHtml(t('vd_suspect', { price: fmt(v.shopper.suspect.suggestCents) }))}</button>` : ''}
          <div data-dist-chart>${distRuler(v, { trying, still })}</div>
          ${shopperReportLine(shopperReport, v.currency)}
          <button type="button" class="v-more" data-act="dist-more">${stores > 1 ? icon('shop', 17) : ''}<span>${escapeHtml(stores > 1 ? t('vd_compare_stores', { n: stores }) : t('vd_about_answer'))}</span>${icon('right', 15)}</button>
        </div>
      </div>
      <div class="sheet-half">
        <div class="actions vd-half-actions">
          <button type="button" class="pill ghost" data-act="correct">${escapeHtml(t('cam_correct_it'))}</button>
          <button type="button" class="pill ghost" data-act="share">${escapeHtml(t('cam_share'))}</button>
        </div>
        ${confidenceRow(v)}
        <p class="vd-basis" data-vd-basis${v.confidence === 'low' && v.basis !== 'own_prices' ? ' data-vd-reason' : ''}>${escapeHtml(provenanceLine(v))}</p>
        ${notes ? `<ul class="vd-notes" data-vd-notes>${notes}</ul>` : ''}
        ${/* D-329 (2026-12-04): the one answer that says look elsewhere asks what the shopper did, one tap (the
             plan's "Acts on it"). Not on a Bad Pexi is unsure of: that answer may be the estimate's fault. */ ''}
        ${!trying && zone === 'bad' && v.confidence !== 'low' ? outcomeRow() : ''}
        ${bigger}
        ${dots}
      </div>
      <div class="sheet-full">
        ${thumbsBlock()}
        <div class="toast-slot" data-toast-slot></div>
      </div>
      <div class="v-foot actions-primary" data-live="foot">
        ${foot}
      </div>
    </section>`;
}

/**
 * The correction, as the inside of the verdict sheet's half detent (UX build 5,
 * R-30). It is not a screen: the camera, the frozen frame and the sheet stay where
 * they are, and "Correct it" swaps what the half detent holds.
 *
 * The price is already in `corr.buffer` (what the shopper typed on the pad). The
 * shop is `corr.seller`, prefilled when one is known; when none is, `corr.nearby`
 * holds up to three of the nearest shops as buttons, so a shop is one tap and
 * never a field. The field stays for a shop the buttons do not name. Save is
 * `data-act="correct-save"` and is off, with the reason said, until there is both
 * a price and a shop. Pure: every input is an argument.
 *
 * @param {{buffer:string, seller:string, nearby:object[], onSale:boolean, status:string, failure:object|null}} corr
 * @param {{centsFirst:boolean, gate:string|null}} opts
 */
function correctionHtml(corr, { centsFirst, gate }) {
  const failedLine = corr.status === 'failed'
    ? (corr.failure?.network ? pt('report_failed_offline') : corr.failure?.why ? pt('report_refused', { why: corr.failure.why }) : pt('report_failed'))
    : corr.status === 'sending' ? pt('report_sending') : null;
  const buttons = corr.nearby
    .map((s, i) => `<button type="button" class="pill ghost corr-shop-btn" data-pick-shop="${i}" data-shop-name="${escapeHtml(s.name)}" data-shop-id="${escapeHtml(s.id)}" aria-pressed="${s.name === corr.seller}">${escapeHtml(s.name)}</button>`)
    .join('');
  return `
        <div class="corr" data-corr>
          <p class="corr-ask">${escapeHtml(say('correct_ask'))}</p>
          <div class="amount corr-amount" role="status" aria-label="${escapeHtml(t('correct_price_typed'))}" data-corr-amount>${padAmountHtml(corr.buffer, centsFirst)}</div>
          <label class="seller corr-seller">
            <span>${escapeHtml(t('correct_which_shop'))}</span>
            <input type="text" inputmode="text" autocomplete="off" class="field" placeholder="${escapeHtml(t('correct_shop_placeholder'))}" value="${escapeHtml(corr.seller)}" data-corr-seller>
          </label>
          ${buttons ? `<div class="corr-shops" role="group" aria-label="${escapeHtml(t('correct_which_shop'))}">${buttons}</div>` : ''}
          <button type="button" class="chip${corr.onSale ? ' chip-on' : ''}" data-act="correct-sale" aria-pressed="${corr.onSale ? 'true' : 'false'}">${escapeHtml(t('correct_on_sale'))}</button>
          <div class="pad corr-pad">${keypadHtml({ centsFirst })}</div>
          <p class="fineprint gate" data-corr-gate role="status">${escapeHtml(failedLine ?? gate ?? '')}</p>
          <div class="actions">
            <button type="button" class="pill solid wide" data-act="correct-save"${gate || corr.status === 'sending' ? ' disabled' : ''}>${escapeHtml(corr.status === 'failed' ? pt('report_retry') : t('correct_save_it'))}</button>
            <button type="button" class="pill ghost" data-act="correct-cancel">${escapeHtml(t('correct_not_now'))}</button>
          </div>
        </div>`;
}

function prefersReducedMotion() {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * D-240 (Aurik's call, 2026-11-01): a catalogue answer with a range and no
 * verdict (the broad bell, an AI range, an estimate) is written to history.
 * The row keeps what the sheet showed: the product, the range and where the
 * range came from (`basis`), and the shelf price when one was typed. Never a
 * centre, a median or a zone word: the broad bell's midpoint is not a typical
 * price (D-239), so the snapshot has no field a list could print as one.
 * Null when the range cannot be drawn.
 */
function rangeAnswerSnapshot(rawRange, { key = null, name = '', shelfCents = null, scanId = null, code = null } = {}) {
  const r = usableRange(rawRange);
  if (!r) return null;
  return {
    kind: 'range',
    id: key ?? (name ? `name:${name}` : null),
    label: name,
    identity: { label: name, ...(code ? { gtin: code } : {}) },
    basis: r.basis,
    lowCents: Math.round(r.lowCents),
    highCents: Math.round(r.highCents),
    currency: r.currency ?? null,
    unit: r.unit ?? null,
    askingCents: Number.isInteger(shelfCents) && shelfCents > 0 ? shelfCents : null,
    ...(Number.isInteger(scanId) && scanId > 0 ? { scanId } : {}),
  };
}

function catalogueSheet(answer, { shelfCents = null, thumb = null, state = store.get(), saved = false, typed = null } = {}) {
  const identity = answer?.outcome === 'catalogue_hit' || answer?.outcome === 'named_outside_catalogue' ? answer.identity : null;
  if (!identity) {
    return `
    <section class="sheet catalogue" data-kind="catalogue" data-outcome="not_in_catalogue" data-tier="unknown" data-conf="reading" data-detent="peek" aria-live="polite" tabindex="-1">
      <span class="grabber" aria-hidden="true"></span>
      ${backButton()}
      <div class="sheet-peek">
        <div class="sheet-head">
          ${shinSay('asking', 'text_route_prompt', {}, { size: 64 })}
        </div>
        <h2 class="vword small" data-cat-headline>${escapeHtml(t('cat_not_found'))}</h2>
        ${answer?.barcode ? `<p class="conf-label cat-code">${escapeHtml(answer.barcode)}</p>` : ''}
        ${answer?.offerManualEntry ? `<div class="actions actions-primary">
          <button type="button" class="pill solid wide" data-act="typeit" data-carry-price>${escapeHtml(t('cat_type_name'))}</button>
        </div>` : ''}
      </div>
    </section>`;
  }

  const range = usableRange(answer.range);
  const currency = range?.currency ?? null;
  const shelf = shelfCentsOf(shelfCents, answer.shelfPrice);
  const placed = range && shelf !== null ? placeShelf(shelf, range, state) : null;
  const zone = placed?.zone ?? null;
  const name = candidateRow({ brand: identity.brand, name: identity.name, size: identity.size }).label;
  /* D-241: a typed name nothing matched keeps the shopper's own words in the title, never "type it again". */
  const typedMiss = typeof typed === 'string' && typed.trim() !== '';
  // The bell's own four words (RULINGS.md "The verdict speaks his words against the shopper's own thresholds").
  const headline = zone ? t(`vd_zone_${zone}`) : typedMiss ? say('refuse_typed_none', { text: typed.trim() }) : name;
  const figure = range
    ? t(range.unit ? 'cat_range_unit' : 'cat_range', {
        low: money(range.lowCents, currency),
        high: money(range.highCents, currency),
        unit: range.unit ?? '',
      })
    : '';
  let basis = '';
  if (range) {
    const p = provenanceOf(range, identity);
    // An AI range says so and nothing more: the day it was asked helps no shopper (audit row 12).
    if (p) basis = t(p.key, p.facts);
  }
  const shelfLine = shelf !== null ? t('cam_gem_shelf', { label: money(shelf, currency) }) : '';
  // Who named an item the catalogue lacks (RULINGS.md "A scan never ends with no result"): never shown as Pexi's own.
  const nameSource = answer.identitySource === 'open_food_facts' ? t('cat_named_by_off') : answer.identitySource === 'claude_reading' ? t('cat_named_by_ai') : '';
  // D-233: prices of similar items the server set aside as too wide to price this one. Context only, labelled so.
  // Jamin, 2026-12-25: never under a range, where it was a column of prices with no product, shop or size on them.
  const pool = range ? [] : poolCents(answer);
  const poolList = pool.length
    ? `<h3 class="vd-dots-h" data-cat-pool-h>${escapeHtml(t('vd_dots_heading'))}</h3><p class="detail" data-cat-pool-note>${escapeHtml(t('cat_pool_note'))}</p><ul class="vd-dots" data-cat-pool>${pool
        .map((c) => `<li class="vd-dotrow"><span data-cat-pool-price>${escapeHtml(money(c, currency))}</span></li>`)
        .join('')}</ul>`
    : '';

  /* D-240: a sheet with a range gets the actions every other answer has: Save it, Fix Results,
     Share and the thumbs, on the same three detents as the verdict bell. The typed miss (D-241)
     keeps Scan the barcode as its one action in the peek and moves Save it to the half. */
  const saveLabel = saved ? say('peek_watching') : say('peek_fair');
  const peekAction = !range
    ? `<button type="button" class="pill solid wide" data-act="cancel-scan">${escapeHtml(t('done'))}</button>`
    : typedMiss
      ? `<button type="button" class="pill solid wide" data-act="cancel-scan">${escapeHtml(t('cam_scan_the_barcode'))}</button>`
      : `<button type="button" class="pill solid wide" data-act="range-save">${saveLabel}</button>`;
  const more = range
    ? `<div class="sheet-half">
        <div class="actions vd-half-actions">
          ${typedMiss ? `<button type="button" class="pill ghost" data-act="range-save">${saveLabel}</button>` : ''}
          <button type="button" class="pill ghost" data-act="correct">${escapeHtml(t('cam_correct_it'))}</button>
          <button type="button" class="pill ghost" data-act="share">${escapeHtml(t('cam_share'))}</button>
        </div>
      </div>
      <div class="sheet-full">
        ${thumbsBlock()}
        <div class="toast-slot" data-toast-slot></div>
        <button type="button" class="pill solid wide done-btn" data-act="cancel-scan">${escapeHtml(t('done'))}</button>
      </div>`
    : '';

  return `
    <section class="sheet catalogue" data-kind="catalogue" data-outcome="catalogue_hit" data-basis="${escapeHtml(range?.basis ?? '')}" data-tier="${ZONE_TIER[zone] ?? 'unknown'}" data-zone="${escapeHtml(zone ?? '')}" data-conf="${!range ? 'refuses' : range.basis === 'fixed_prior' ? 'reading' : 'sure'}"${typedMiss ? ' data-typed' : ''} data-detent="peek" aria-live="polite" tabindex="-1">
      ${range ? grabber() : '<span class="grabber" aria-hidden="true"></span>'}
      ${backButton()}
      <div class="sheet-peek">
        ${/* The mascot sits beside the headline with no words (2026-10-10 audit row 10:
             its line was "Here is what I found."), and its mood follows the zone the
             way the bell's does (RULINGS.md "Avatar / mascot and competitor-inspired
             design"). A range carries no confidence, so it takes the bell's medium
             gate: the happy face for great, never the intense one past it. */
          thumb ? `<div class="sheet-head">${thumbImg(thumb)}</div>` : ''}
        ${headingWithFace(zone ? distFace(zone, 'medium') : range ? 'idle' : 'unknown', `<h2 class="vword${zone ? '' : ' small'}" data-cat-headline>${escapeHtml(headline)}</h2>`, { size: zone ? 36 : 'face-row' })}
        ${zone ? `<div class="vd-estimate" data-vd-estimate>${escapeHtml(t('vd_estimate'))}</div>` : ''}
        ${zone ? `<p class="itemname" data-cat-name>${escapeHtml(name)}</p>` : ''}
        ${range
          ? `<div class="priceline cat-range" role="group" aria-label="${escapeHtml(t('cat_range_label'))}"><span class="cat-range-figure" data-cat-range>${escapeHtml(figure)}</span></div>`
          : `<p class="detail" data-cat-no-range>${escapeHtml(t(noRangeKey(answer.noRangeReason)))}</p>`}
        ${shelfLine ? `<p class="sub cat-shelf" data-cat-shelf>${escapeHtml(shelfLine)}</p>` : ''}
        ${basis ? `<p class="conf-label cat-basis" data-cat-basis>${escapeHtml(basis)}</p>` : ''}
        ${nameSource ? `<p class="conf-label cat-source" data-cat-source>${escapeHtml(nameSource)}</p>` : ''}
        ${poolList}
        <div class="actions actions-primary">
          ${peekAction}
        </div>
      </div>
      ${more}
    </section>`;
}


/**
 * AVATAR.md row 36: the refusal's landing is `verdict-land` at 340ms, then
 * `slow-blink`, never the shake/buzz/red a normal miss might otherwise get.
 * Called right after a refusal sheet's markup is mounted, on its own face.
 * No haptic here (R-1, R-3): a refusal is the app's fault or a gap, not a
 * verdict, and the spec buzzes on neither.
 */
function playRefusalLanding(slot) {
  const el = slot.querySelector('.face');
  if (!el) return;
  animateFace(el, 'verdict-land');
  setTimeout(() => animateFace(el, 'slow-blink'), 340);
}

/**
 * What Pexi might be looking at. Real items, real recorded asking prices.
 *
 * Reframed from a refusal (the fixed stand-in list used to borrow the unsure
 * refusal's face and lines) to a plain question: this is not Pexi failing to
 * separate two things he found, it is the one honest thing to ask when there
 * is no vision model yet. `asking`, not `unknown`; "Which one is it?", not
 * "I am not sure which one this is."
 */
function candidateSheet(items) {
  return `
    <section class="sheet candidates" data-tier="unknown" data-conf="reading" tabindex="-1">
      <span class="grabber" aria-hidden="true"></span>
      ${backButton()}
      <div class="sheet-peek">
        <div class="sheet-head compact">
          ${shinSay('asking', 'cam_candidate_prompt', {}, { size: 64 })}
        </div>
        <div class="cands">
          ${items
            .map(
              (i) => `<button type="button" class="cand" data-pick="${i.id}">
                <span class="cand-name">${escapeHtml(i.text)}</span>
                <span class="cand-meta">${money(i.askingCents)}${i.askingSeller ? ` &middot; ${i.askingSeller}` : ''}${
                  i.observed ? '' : ` &middot; ${escapeHtml(t('cam_standin_tag'))}`
                }</span>
              </button>`,
            )
            .join('')}
          <button type="button" class="cand cand-none" data-pick="__none">
            <span class="cand-name">${escapeHtml(t('cam_something_else'))}</span>
            <span class="cand-meta">${say('cam_candidate_none')}</span>
          </button>
        </div>
        <!-- The caption on the stand-in list. Shortened and set in the
             interface face by the elevation pass: it was mono uppercase, which
             this file reserves for a recorded measurement, and a caption in
             caps at the foot of the glass reads as a developer's note. The
             claim is unchanged; only the wording is tighter and the full stop
             is gone, a caption not being a sentence. -->
        <p class="standin-note">${escapeHtml(t('cam_standins_caption'))}</p>
      </div>
    </section>`;
}

/**
 * The ranked list behind a pick, reopened by "not this?".
 *
 * NOT `candidateSheet`, and the difference is the whole reason there are two.
 * That one is the stand-in list the camera shows because there is no vision
 * model yet: seven hand-priced things, offered before Pexi has looked at
 * anything. This one is the rest of what a real search actually found, offered
 * after Pexi has already answered, when the band said the answer was one of
 * several plausible rows rather than the only one.
 *
 * So it carries no asking price and no stand-in note. These rows are catalogue
 * products, not priced shelf entries; a price appears after one is picked, in
 * the pad, the same as the first time round. Putting a number here would be
 * inventing one.
 *
 * The row already on screen is dropped by the caller, not here, so an empty
 * list reaching this function means the search found nothing else and the
 * sentence says exactly that rather than drawing an empty box.
 */
function searchCandidateSheet(items, query) {
  return `
    <section class="sheet candidates" data-tier="unknown" data-conf="reading" tabindex="-1">
      <span class="grabber" aria-hidden="true"></span>
      ${backButton()}
      <div class="sheet-peek">
        <div class="sheet-head compact">
          ${shinSay('asking', items.length ? 'cam_notthis_prompt' : 'cam_notthis_empty', { query }, { size: 64 })}
        </div>
        <div class="cands">
          ${items
            .map(
              (i) => `<button type="button" class="cand" data-pick-code="${escapeHtml(i.code)}">
                <span class="cand-name">${escapeHtml(i.label)}</span>
                ${i.meta ? `<span class="cand-meta">${escapeHtml(i.meta)}</span>` : ''}
              </button>`,
            )
            .join('')}
          <button type="button" class="cand cand-none" data-act="notthis-back">
            <span class="cand-name">${escapeHtml(t('cam_keep_the_first_one'))}</span>
            <span class="cand-meta">${escapeHtml(say('cam_notthis_keep'))}</span>
          </button>
        </div>
      </div>
    </section>`;
}

/**
 * The typed name's top catalogue matches (D04), shown before anything is
 * priced. A pick goes through the barcode route with that product's own code, so
 * the typed path and the scanned path give one answer for one product. The last
 * row keeps the old behaviour for a shopper whose product is not in the three:
 * search anyway with the words as typed.
 */
/** How many matches the typed search asks for, and how many show before "More matches" (RULINGS: the top 3). */
const PICK_FETCH = 12;
const PICK_SHOWN = 3;

/**
 * Catalogue candidates as picker rows. Jamin, 2026-12-25 ("Which one is pocky?"): the line under a name says
 * something new (what kind of product it is) or is not there, never the brand the name already opens with;
 * and two records that read exactly the same are one choice, the first, since nobody could tell them apart.
 */
function typedPickRows(candidates) {
  const seen = new Set();
  const rows = [];
  for (const c of candidates ?? []) {
    const kind = cleanName(categoryLineOf(c));
    const { label } = candidateRow({
      brand: c.brands ? String(c.brands).split(',')[0].trim() : '',
      name: displayName(c),
      size: c.quantity,
    });
    const key = normalizeForCompare(label);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ code: c.code, label, meta: key.includes(normalizeForCompare(kind)) ? '' : kind });
  }
  return rows;
}

function typedPickSheet(items, query) {
  // The heading asks, with the mascot small beside it and no words (2026-10-10 audit row 14: its line was a stale "Name it").
  return `
    <section class="sheet candidates typedpick" data-kind="typed-pick" data-tier="unknown" data-conf="reading" tabindex="-1">
      <span class="grabber" aria-hidden="true"></span>
      ${backButton()}
      <div class="sheet-peek">
        ${headingWithFace('asking', `<h2 class="vword" style="font-size:20px">${escapeHtml(t('cam_typed_pick_which', { query }))}</h2>`)}
        <div class="cands">
          ${items
            .map(
              (i, at) => `<button type="button" class="cand" data-typed-pick="${escapeHtml(i.code)}"${at >= PICK_SHOWN ? ' hidden' : ''}>
                <span class="cand-name">${escapeHtml(i.label)}</span>
                ${i.meta ? `<span class="cand-meta">${escapeHtml(i.meta)}</span>` : ''}
              </button>`,
            )
            .join('')}
          ${items.length > PICK_SHOWN ? `<button type="button" class="cand" data-act="typed-pick-more"><span class="cand-name cand-more">${escapeHtml(t('cam_typed_pick_more'))}</span></button>` : ''}
          <button type="button" class="cand cand-none" data-act="typed-pick-none">
            <span class="cand-name">${escapeHtml(t('cam_typed_pick_none'))}</span>
            <span class="cand-meta">${escapeHtml(t('cam_typed_pick_none_meta'))}</span>
          </button>
        </div>
      </div>
    </section>`;
}

/* The price pad markup and parser live in ./camera/pad.js (moved 2026-11-21). */

/**
 * The asking price pad. OLMA audit rows 38, 40, 41, 42, 44, take: a large
 * keypad with decimal and backspace, a Clear, and a Skip that proceeds with no
 * asking price at all (that is the going-rate card, not a refusal).
 *
 * The identified item's name is the confirmation above the field (row 40, now
 * joined by the frozen-frame thumbnail when one exists).
 *
 * Row 43: an optional "% off" or "N for $" modifier recomputes the effective
 * unit price under the typed number, labelled, and it is that effective price
 * the confirm key actually sends, never the sticker number alone.
 *
 * USAGE.md A1 0:13.4 says "the pad's own key is the continue," built literally
 * here as a confirm key inside the keypad grid rather than a debounce after
 * typing stops: a pause guessing that typing has finished is exactly how
 * someone who types "2", glances back at the tag, then types ".49" gets
 * priced at $2.00, and a confidently wrong verdict is the one mistake that
 * makes someone spend money (RULINGS.md, "Always answer, never refuse for
 * wasting time"; CLAUDE.md priority 1). Nothing submits until the confirm
 * key is pressed, and it is
 * disabled until the effective price parses to more than zero.
 *
 * Clear is gated the same way, on the buffer rather than the price: it was live
 * from the moment the pad opened, with nothing to clear, and a control that
 * does nothing when pressed teaches a person their taps are not being read.
 * Rendered inert here and toggled live by the screen's paintPadEffective, which
 * is where the confirm key's own state already lives.
 *
 * NOTE, and it is a real trap: test/sheet.test.mjs asserts on this function's
 * OUTPUT with `.includes(' disabled')`, so the markup below must not carry the
 * word in an HTML comment. Prose about the attribute belongs here, outside the
 * template literal, not in the string this returns.
 */
/**
 * The shop row that sits on the price pad, or nothing at all.
 *
 * NOTHING AT ALL IS THE DEFAULT AND IT IS NOT A DEGRADED STATE. Location
 * consent is off until somebody turns it on (`consent.js`), and with it off
 * this returns '' -- no row, no shortlist, no question, and the pad is
 * character for character the pad that shipped before this feature. A price
 * with no shop on it is still worth recording, which is the rule the whole
 * correction queue already runs on, so there is nothing here to block or
 * nudge with.
 *
 * WITH CONSENT ON IT IS A STATEMENT, NOT A PROMPT. It says which shop the
 * price is about to be filed at -- already filled in, on every visit after
 * the first, from what this device remembers about this cell -- and tapping
 * it opens the shortlist. That is the shape the brief asks for: the shopper
 * taps once per shop, ever, and reads the row the rest of the time.
 *
 * @param {{name: string}|null} shop  the chosen shop, or null for none chosen
 *   yet. `null` still renders the row (with "Choose"): the row is how the
 *   shortlist is reached, so hiding it when nothing is chosen would hide the
 *   only way to choose.
 * @param {boolean} allowed  whether location consent is on.
 */
function padShopRow(shop, allowed) {
  // D02/D03 (2026-10-06): the row is always there. A price needs a shop, and
  // hiding the only way to name one whenever location was off meant a shopper
  // with location off could never file a price at all. Location only decides
  // whether NEARBY places join the list; it no longer decides whether a list
  // exists. `allowed` is kept in the signature for the callers that pass it.
  void allowed;
  const value = shop?.name ? escapeHtml(shop.name) : escapeHtml(t('cam_shop_choose'));
  // No aria-label (2026-11-26): it replaced the visible text, so VoiceOver read "Shop" and never
  // the shop the price is filed at. The row's own text, "Shop Loblaws", is the name.
  return `
        <button type="button" class="ilist-row pad-shop" data-act="pad-shop">
          ${icon('shop', 16)}
          <span class="${shop?.name ? 'sr-only' : 'ilist-l'}">${escapeHtml(t('cam_shop'))}</span>
          <span class="ilist-v">${value}</span>
          ${icon('down', 15)}
        </button>`;
}

/**
 * The shortlist itself. One tap, and then never again for this shop.
 *
 * THE INSET GROUPED LIST, not a new control: this is the same `.ilist` the
 * market picker and the You screen's attitude picker are built from, with the
 * same `role="radiogroup"` and the same `rowCheck()`, so a shopper who has
 * used either already knows what this is and `lib/radiogroup.js` wires the
 * keyboard for free.
 *
 * ORDER IS `shops.js`'s AND NOT THIS FUNCTION'S. What arrives here is already
 * in the order it goes on screen (the shop last confirmed in this cell, then
 * the ones this device confirms most, then by distance). This renders it.
 *
 * THERE IS NO "NO SHOP" ROW (D02, 2026-10-06). It used to file the price with
 * no shop, and the server refuses such a price, so the card said "Written down"
 * over a refusal. A market stall or an unmapped shop is what the typed name in
 * the search box is for.
 *
 * @param {{id:string,name:string,hint?:string,count?:number}[]} shops
 * @param {string|null} chosenId  which row is checked.
 */
function shopRowsHtml(list, chosenId = null) {
  return list.map((s) => {
    const on = s.id === chosenId;
    return `
          <button type="button" class="ilist-row shop-row${on ? ' on' : ''}"
                  role="radio" aria-checked="${on}" data-shop="${escapeHtml(s.id)}">
            <span class="ilist-l">${escapeHtml(s.name)}${
              (s.count ?? 0) > 0 ? ` <span class="shop-usual">${escapeHtml(t('cam_shop_usual'))}</span>` : ''
            }</span>
            ${s.hint ? `<span class="ilist-v">${escapeHtml(s.hint)}</span>` : ''}
            ${rowCheck()}
          </button>`;
  }).join('');
}

/**
 * The picker, rebuilt for D03 (2026-10-06). The list is handed in already
 * built (`shops.pickerShops`: last-used first, then nearby, then the chains
 * Pexi's own data names), so this sheet never waits on anything. It carries a
 * search box, and there is NO "No shop" row any more: RULINGS "Attribution,
 * provenance and correction data" says a shop name is required, and the
 * server refuses a price without one (D02).
 *
 * @param {object[]} shopList
 * @param {string|null} chosenId
 * @param {{needed?: boolean, query?: string}} [opts]  `needed` says why the
 *   sheet opened: the shopper tried to file a price with no shop chosen.
 */
function storePickerSheet(shopList, chosenId = null, { needed = false, query = '', remembers = true } = {}) {
  return `
    <section class="sheet shopsheet" data-tier="unknown" data-conf="reading" tabindex="-1">
      <span class="grabber" aria-hidden="true"></span>
      ${/* D-152: back to the pad, not out of the scan. This sheet is the only
            one opened from another sheet, and it is the only one whose X must
            not discard what the shopper already typed. */ backButton(t('nav_back'), 'shop-back')}
      <div class="sheet-peek">
        <div class="sheet-head">
          ${/* D-268 E25: "I will remember it" only when it can be kept (a shop is kept per location cell). */ ''}
          ${shinSay('asking', remembers ? 'shop_pick_prompt' : 'shop_pick_prompt_noloc', {}, { size: 64 })}
        </div>
        <h2 class="vword" style="font-size:20px">${escapeHtml(t('correct_which_shop'))}</h2>
        ${needed ? `<p class="fineprint" role="status" data-shop-needed>${escapeHtml(pt('shop_needed'))}</p>` : ''}
        <label class="seller">
          <span>${escapeHtml(pt('shop_search_label'))}</span>
          <input type="text" inputmode="text" autocomplete="off" enterkeyhint="done" class="field"
                 data-shop-search placeholder="${escapeHtml(pt('shop_search_placeholder'))}" value="${escapeHtml(query)}">
        </label>
        <div class="ilist shop-list" role="radiogroup" aria-label="${escapeHtml(t('correct_which_shop'))}"
             style="max-height:calc(var(--app-h, 100dvh) * 0.42);overflow-y:auto" data-shop-list>
          ${shopRowsHtml(shopList, chosenId)}
        </div>
      </div>
    </section>`;
}

/**
 * "What is it?", on the pad that has no identity behind it. 2026-09-14.
 *
 * OPTIONAL, AND THE PRICE NEVER WAITS ON IT. The founder's words are "there
 * should be a feature where the user can manually add the price in and name
 * it", and the order of those two matters: an empty field still files the
 * price, `pad-confirm` is gated on the number alone, and nothing here can
 * block a shopper who is standing in an aisle and only wants the number down.
 *
 * WHY IT IS WORTH A FIELD AT ALL, WHICH IS NOT A UI ARGUMENT. An unidentified
 * observation has NO KEY. It carries no barcode and no product id, so
 * `correctionsFor` can never match it, it can never become a price point, and
 * it can never join the comparison set for the thing it was actually about.
 * It hangs off `scan.typed_price_cents` and stops there. A typed name is the
 * first key that row has ever had: the only handle a later pass has for
 * rejoining "$4.99 at Metro on 14 September" to a product, whether that pass
 * is a person reading Past scans or a matcher run over the corpus.
 * docs/plan-always-a-price.md's rung (a) "only unconfirmed shopper prices" is
 * exactly where a name-plus-price lands once it can be rejoined. Without the
 * name the number is a fact about nothing.
 *
 * A plain text input, not a search. The type-it route already exists for
 * "match me against the corpus" and it produces a verdict; this one is a note
 * on a record, matched by nobody today, and dressing it as a lookup would
 * promise a result it does not return.
 */
function padNameField(on, typedLabel) {
  if (!on) return '';
  return `
        <div class="pad-name">
          <label>${escapeHtml(t('cam_what_is_it'))}
            <input type="text" data-obs-label autocomplete="off" enterkeyhint="done"
                   placeholder="${escapeHtml(t('cam_what_is_it_hint'))}"
                   value="${escapeHtml(typedLabel)}">
          </label>
        </div>`;
}

/** "Find a better buy" (switching) does not answer yet (D-256, asked 2026-11-12): false hides the choice. */
const SWITCHING_ON = false;

/**
 * Row 25: the two-way choice on the price pad, validation or switching, made by
 * the user. `mode` is the one showing as chosen. Only the scan-time pad carries
 * it: a pad opened for anything else has no scan to send the choice with.
 */
function padAltChoice(mode) {
  /* 2026-11-12 (D-256): "Find a better buy" is off until it gives a shopper a result, and one button
     is no choice, so the whole group is not drawn. The pad's mode stays `validation`. */
  if (!SWITCHING_ON) return '';
  if (mode !== 'validation' && mode !== 'switching') return '';
  const btn = (m) => `<button type="button" class="modbtn" data-alt-mode="${m}" aria-pressed="${mode === m}">${escapeHtml(t(`cam_alt_${m}`))}</button>`;
  return `
        <div class="pad-alt" role="group" aria-label="${escapeHtml(t('cam_alt_group'))}" data-pad-alt>
          ${btn('validation')}
          ${btn('switching')}
        </div>`;
}

/**
 * What the pad calls the item (R-36). A scan whose name is known shows the name
 * as a button: tapping it is the one-tap wrong-item repair, before any price is
 * typed. A scan that could not be named shows its caption as plain text (the
 * barcode digits, or the typed words), because there is nothing to search with.
 * Never prints a missing name: an item with no text throws.
 */
function padCaptionHtml(item) {
  if (typeof item?.text !== 'string' || item.text.trim() === '') {
    throw new Error('the price pad was opened for an item with no name or code to show');
  }
  const text = escapeHtml(item.text);
  if (item.pendingScan && item.notThisQuery) {
    return `<button type="button" class="itemname-tap" data-act="notthis" aria-label="${text}. ${escapeHtml(say('cam_notthis_offer'))}">${text}</button>`;
  }
  return text;
}

/**
 * The price pad (the receipt design, 2026-12-20): the product, the shop, the price in big figures, the line that
 * says what a good price is and follows the digits, the deal pills, twelve keys and one lime button.
 * `live` is that line, already built (camera/held.js `padLiveHtml`).
 */
/** The price the phone read off the tag, as one press; while it is still looking, that it is. Nothing is filled in until it is pressed. */
function tagOfferHtml(cents, looking = false, perLb = false) {
  if (cents === null) return looking ? `<span class="pad-tag-look">${escapeHtml(t('pad_tag_look'))}</span>` : '';
  return `<button type="button" class="pad-tag-use" data-act="pad-tag">${escapeHtml(t('pad_tag_use', { price: money(cents) + (perLb ? t('vd_per_lb_short') : '') }))}</button>`;
}

function pricePadSheet(item, typed = '', modifier = null, thumb = null, shop = null, shopAllowed = false, typedLabel = '', altMode = null, centsFirst = false, live = null, tagOffer = '') {
  const typedCents = centsFirst ? centsOfDigits(typed) : parsePadPrice(typed);
  const effCents = effectivePriceCents(typedCents, modifier);
  const canConfirm = (effCents ?? 0) > 0;
  const effLabel = modifierLabel(typedCents, modifier);
  return `
    <section class="sheet padsheet" data-tier="unknown" data-conf="reading" tabindex="-1" aria-label="${escapeHtml(say('price_pad_prompt'))}">
      <span class="grabber" aria-hidden="true"></span>
      ${backButton()}
      <div class="sheet-peek">
        <div class="pad-product">
          ${thumbImg(thumb)}
          <div class="pad-product-words">
            <p class="itemname">${padCaptionHtml(item)}</p>
            ${
              item.notThisQuery && !item.pendingScan
                ? `<button type="button" class="pad-textbtn notthis" data-act="notthis">${escapeHtml(
                    say('cam_notthis_offer'),
                  )}</button>`
                : ''
            }
          </div>
        </div>
        ${padNameField(!!item.observationOnly, typedLabel)}
        ${padShopRow(shop, shopAllowed)}
        ${padAltChoice(altMode)}
        <div class="amount pad-amount${typed ? '' : ' is-empty'}">${padAmountHtml(typed, centsFirst)}</div>
        <p class="pad-live" aria-live="polite" data-pad-effective>${live ?? escapeHtml(effLabel)}</p>
        <div class="pad-tag" data-pad-tag aria-live="polite">${tagOffer}</div>
        <div class="pad-mods" role="group" aria-label="${escapeHtml(t('cam_price_modifiers'))}">
          <button type="button" class="modbtn${modifier?.kind === 'percent' ? ' on' : ''}" data-modtoggle="percent" aria-pressed="${modifier?.kind === 'percent'}">${escapeHtml(t('cam_percent_off_suffix'))}</button>
          ${modifier?.kind === 'percent' ? `<label class="pad-mod-field"><span class="sr-only">${escapeHtml(t('cam_percent_off'))}</span><input type="number" inputmode="numeric" min="1" max="95" data-mod-value value="${modifier.pct ?? ''}" placeholder="20"></label>` : ''}
          <button type="button" class="modbtn${modifier?.kind === 'nfor' ? ' on' : ''}" data-modtoggle="nfor" aria-pressed="${modifier?.kind === 'nfor'}">${escapeHtml(t('cam_n_for'))}</button>
          ${modifier?.kind === 'nfor' ? `<label class="pad-mod-field"><span class="sr-only">${escapeHtml(t('cam_items_in_the_deal'))}</span><input type="number" inputmode="numeric" min="2" max="20" data-mod-value value="${modifier.n ?? ''}" placeholder="3"></label>` : ''}
          ${modifier ? '' : `<button type="button" class="modbtn" data-act="pad-skip">${escapeHtml(t('pad_skip_price'))}</button>`}
        </div>
        ${keypadHtml({ confirm: true, canConfirm, centsFirst, typed: Boolean(typed), confirmLabel: t(item.observationOnly ? 'pad_save_price' : 'cam_price_it') })}
      </div>
    </section>`;
}

/**
 * The going-rate card. USAGE.md section 2, OLMA audit rows 44, 56, 58: no
 * asking price supplied, so this is not a verdict and not the refusal grey.
 * It renders straight from the `no_asking_price` refusal's own `evidence`
 * array, which is the comparables the engine already gathered before it found
 * out there was nothing to judge them against, never a second endpoint and
 * never an invented number.
 */
function goingRateCard(refusal, item) {
  const pts = refusal.evidence;
  const amounts = pts.map((p) => p.amountCents);
  const lo = Math.min(...amounts);
  const hi = Math.max(...amounts);
  // D-081: `sellerId` is identity for counting distinct sellers; `seller` is
  // the display and matching name and is not guaranteed to be a stable key
  // (two spellings of the same store). Falls back to `seller` for a point
  // that predates `sellerId`.
  const sellers = new Set(pts.map((p) => p.sellerId ?? p.seller)).size;
  const country = store.market().country;
  const mkt = country ? countryIn(country) : '';
  const single = pts.length <= 1 || lo === hi;
  const range = single ? money(lo) : t('cam_rate_to', { low: money(lo), high: money(hi) });
  const sellerWord = t('cam_seller_count', { n: String(sellers) });
  const cheapest = pts.slice().sort((a, b) => a.amountCents - b.amountCents)[0];
  const label = refusal.identity ? refusal.identity.label : (item?.text ?? t('cam_this'));

  return `
    <section class="sheet goingrate" data-tier="unknown" data-conf="reading" tabindex="-1">
      <!-- A real grabber, like the verdict and the refusal, because this card
           has a half detent too: the seller list below is the whole evidence
           for the range quoted above it, and it was as unreachable from a
           keyboard as the verdict's own was. Found by app/test/sheet.test.mjs
           asserting the rule rather than the two known cases. -->
      ${grabber()}
      ${backButton()}
      <div class="sheet-peek">
        <div class="sheet-head">
          ${shinSay('asking', 'going_rate', {}, { size: 'face-working' })}
        </div>
        <h2 class="vword" style="font-size:20px">${escapeHtml(t('cam_going_rate'))}</h2>
        <div class="priceline">
          <span class="price sm">${range}</span>
          <span class="sub">${cheapest ? `${escapeHtml(t('cam_at_seller', { seller: cheapest.seller }))}<br>` : ''}${escapeHtml(t('cam_in_market', { market: mkt, sellers: sellerWord }))}</span>
        </div>
        <p class="itemname">${escapeHtml(label)} &middot; ${escapeHtml(t('cam_no_tag_typed'))}</p>
        <div class="actions actions-primary">
          <button type="button" class="pill solid wide" data-act="pad-reopen">${escapeHtml(t('cam_tell_me_the_price'))}</button>
        </div>
      </div>
      <div class="sheet-half">
        ${provenance(pts)}
      </div>
    </section>`;
}

/**
 * The price was written down and Pexi cannot call it. 2026-09-13.
 *
 * NOT A VERDICT, AND NOT A REFUSAL WEARING A NUMBER. Those are the two things
 * this card had to avoid being, and the reason it is its own function rather
 * than a branch inside `verdictSheet` or `refusalSheet`.
 *
 * It is not a verdict because there is nothing to judge against: the photo was
 * never identified, so there is no comparison set, not a thin one. The
 * recorded decision that a low-confidence identity must not produce a verdict
 * is the weaker case; this is the stronger one. Nothing here is near a number,
 * because there is no number to be near. So: `data-tier="unknown"`, no
 * `vword`, no tier colour, and no `share` or `watch` -- there is nothing to
 * share and nothing to follow.
 *
 * It is not a refusal because something useful actually happened. The price is
 * saved, against this scan, beside the photo, and it will still be there when
 * somebody can say what the thing was. `data-conf="reading"` rather than
 * `refuses` is that distinction in the markup: Pexi is not turning the shopper
 * away, Pexi is taking a note.
 *
 * The price is the biggest thing on it, formatted by `money()` like every other
 * price in this app (`4,99 $` in French, and never re-implemented here), and
 * the caption under it says in chrome what the bubble says in Pexi's voice.
 */
/*
 * `name` IS WHAT THE SHOPPER TYPED, AND NOTHING ELSE. It is not a resolved
 * identity and must never read as one: the card still says `data-tier`
 * "unknown", still carries no verdict word, no share and no watch. It only
 * replaces "No name for it", which is the honest caption when nobody said
 * anything and a false one the moment somebody did. Escaped like everything
 * else that reaches `innerHTML` here: this is the one string on the card a
 * person typed, which is the class of input that got a `<img src=x onerror>`
 * onto a refusal sheet on 2026-09-08.
 */
function observationCard(cents, seller, thumb = null, name = null, { state = 'done', why = null, network = false } = {}) {
  const done = state === 'done';
  const failed = state === 'failed';
  const line = done
    ? t('cam_price_written_down')
    : failed
      ? network
        ? pt('report_failed_offline')
        : why
          ? pt('report_refused', { why })
          : pt('report_failed')
      : pt('report_sending');
  return `
    <section class="sheet observed" data-tier="unknown" data-conf="reading" data-state="${state}" aria-live="polite" tabindex="-1">
      <span class="grabber" aria-hidden="true"></span>
      <div class="sheet-peek">
        <div class="sheet-head">
          ${done ? shinSay('pleased', 'price_only_recorded', { price: money(cents), seller: seller || '' }, {
            size: 'face-ack',
            anim: 'pleased-nod',
          }) : ''}
          ${thumbImg(thumb)}
        </div>
        <h2 class="vword" style="font-size:20px">${escapeHtml(line)}</h2>
        <div class="priceline">
          <span class="price sm">${money(cents)}</span>
        </div>
        <p class="itemname">${escapeHtml(
          typeof name === 'string' && name.trim() ? name.trim() : t('cam_no_name_for_it'),
        )}${seller ? ` &middot; ${escapeHtml(seller)}` : ''}</p>
        ${failed ? `<div class="actions actions-primary">
          <button type="button" class="pill solid wide" data-act="obs-retry">${escapeHtml(pt('report_retry'))}</button>
          <button type="button" class="pill ghost wide" data-act="cancel-scan">${escapeHtml(t('done'))}</button>
        </div>` : ''}
      </div>
    </section>`;
}

/**
 * The price-only card BEFORE the server has answered, and when it refused or
 * could not be reached (D02). `observationCard` above says "Written down" and
 * is only ever painted for `stored: true`; this is every other state, and it
 * never says the price was kept unless the line under it says why that is true.
 *
 * @param {'sending'|'failed'} state
 * @param {{why?: string|null, network?: boolean}} [outcome]  what `sendReport` returned.
 */
const observationNotice = (state, cents, seller, thumb = null, name = null, outcome = {}) =>
  observationCard(cents, seller, thumb, name, { ...outcome, state });

/**
 * "Your report: $5.49 at Save-On-Foods, counts once a second source agrees."
 * The one line under the chart that tells a shopper their own price exists
 * (D06: the range correctly does not move for a lone report, so the answer says
 * so instead of staying silent). Empty when the answer carries no report.
 *
 * @param {{cents:number, store:string, status?:string}|null|undefined} report  the answer's `shopperReport`.
 */
function shopperReportLine(report, currency) {
  if (!report || !Number.isFinite(report.cents) || typeof report.store !== 'string' || report.store === '') return '';
  const key = report.status === 'second_source_agrees' ? 'your_report_agreed' : 'your_report_waiting';
  return `<p class="detail vd-yourreport" data-your-report>${escapeHtml(pt(key, { price: money(report.cents, currency), store: report.store }))}</p>`;
}

const WORKING_STEPS = ['working_step1', 'working_step2', 'working_step3'];

/**
 * The wait, named. OLMA audit row 47 (three named states), row 48 (the item
 * echoed as soon as it is known), row 49 (a close that aborts and returns to
 * the live viewfinder). AVATAR.md rows 16 to 19.
 *
 * The three steps advance on real events only (identification chosen, the
 * price request actually sent, its response actually received), which is
 * wired in the screen, not here; this function only ever renders the step it
 * is told. The one timed thing here, `slow`, never invents a finished step,
 * it only changes the current step's own word once the 0.8s budget has
 * passed while still waiting on the same request (row 19).
 */
function workingSheet(itemLabel, step = 0, opts = {}) {
  const slow = !!opts.slow;
  // Deliberately not shinSay here, unlike every other sheet in this file.
  // The working state's face sits beside three lines (row 47, AVATAR.md rows
  // 16-19), not one: shinSay's bubble holds a single say() line, so folding
  // this in would mean either repeating the current step's own text a
  // second time inside the bubble, or dropping the two dimmed steps, and
  // both make the wait harder to read than the plain three-line list. The
  // face still carries the doc's own face-working (76) size.
  return `
    <section class="sheet working" data-tier="unknown" data-conf="reading" tabindex="-1">
      <span class="grabber" aria-hidden="true"></span>
      <button type="button" class="sheet-close" data-act="cancel-scan" aria-label="${escapeHtml(t('cam_cancel_scan'))}">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
      <div class="sheet-peek working-peek">
        ${faceBlock('thinking', { size: 'face-working' })}
        <div class="wsteps">
          ${WORKING_STEPS.map(
            (k, i) => `<div class="wstep${i === step ? ' now' : ''}">${i === step ? say(slow ? 'working_slow' : k) : say(k)}</div>`,
          ).join('')}
        </div>
        <p class="itemname">${escapeHtml(itemLabel)}</p>
      </div>
    </section>`;
}

/** What the camera says it takes: the first line, before the picture is up, says the same as the one after it. */
const aimLine = () => (FLAGS.photoId ? 'cam_aim_hint' : packTextReader() ? 'cam_aim_words' : 'cam_aim_barcode');

/**
 * Type it instead, the text route out of a refusal. AVATAR.md row 41, OLMA
 * audit rows 17, 88, 89, take: the field rises over a still-visible, blurred
 * (never hidden) viewfinder, and the prompt names brand and model because a
 * typed name has to hit the fixed corpus, which is what it is matched
 * against.
 */
function textRouteSheet(value = '', { unknownBarcode = false, notInCatalogue = false, fixing = false, unclear = false, dontKnow = false, packText = packTextReader() !== null } = {}) {
  // The heading asks, with the mascot small beside it and no words (2026-10-10 audit row 13: its line asked the same thing).
  /* 2026-11-14: a barcode the name preview says Pexi does not know says so before any price is asked, and
     the field on this same sheet is the offer to type the name. */
  const headingKey = fixing ? 'words_fix_title' : notInCatalogue ? 'cat_unknown_one' : unknownBarcode ? 'cat_unknown_ask_name' : dontKnow ? 'words_dont_know' : unclear ? 'words_unclear' : 'cam_name_it';
  const placeholderKey = notInCatalogue ? 'cat_type_the_name' : 'cam_brand_model_placeholder';
  return `
    <section class="sheet textroute" data-tier="unknown" data-conf="reading" tabindex="-1"${notInCatalogue ? ' data-not-in-catalogue' : ''}>
      <span class="grabber" aria-hidden="true"></span>
      ${backButton()}
      <div class="sheet-peek">
        ${headingWithFace('asking', `<h2 class="vword" style="font-size:20px">${escapeHtml(t(headingKey))}</h2>`)}
        <form class="textroute-form" data-form="textroute">
          <input type="text" inputmode="text" autocomplete="off" placeholder="${escapeHtml(t(placeholderKey))}"
                 value="${value.replace(/"/g, '&quot;')}" data-textroute-input>
          <button type="submit" class="iconbtn-inline" aria-label="${escapeHtml(t('cam_search'))}">
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 5l7 7-7 7"/></svg>
          </button>
        </form>${packText && !fixing ? `
        <button type="button" class="pill ghost wide pack-text" data-act="pack-text">${icon('scan', 18)}<span>${escapeHtml(t('pack_text_scan'))}</span></button>` : ''}
        <div class="cands textroute-suggestions" data-suggestions aria-live="polite"></div>
      </div>
    </section>`;
}

/**
 * R-28: the rows under the typed name, one tap each. A row is the product's name
 * and size, and carries the barcode that prices it, so a tap submits and picks at
 * once. Pure.
 */
function suggestionRowsHtml(rows) {
  return rows
    .map((i) => `<button type="button" class="cand" data-suggestion="${escapeHtml(i.code)}">
                <span class="cand-name">${escapeHtml(i.label)}</span>
                ${i.meta ? `<span class="cand-meta">${escapeHtml(i.meta)}</span>` : ''}
              </button>`)
    .join('');
}

/** Brand, name and size off a photo-route candidate row (`{ brand, name, size }`), through the same rule `candidateRow` uses everywhere else. */
function photoCandidateLabel(c) {
  return candidateRow({ brand: c?.brand, name: c?.name, size: c?.size }).label;
}

/* Exported for the sheet-layout check, which is `app/test/sheet.test.mjs` as of
   2026-09-06 (this comment named `scripts/check-sheet.mjs` for two commits and
   that file was never written). It renders every sheet outside the browser and
   asserts by string that the peek detent carries a primary action before any
   half-detent markup, that a refusal carries exactly one action and is never
   tier-red, and that nothing focusable is hidden behind `aria-hidden`.
   Exporting these changes nothing about how the screen itself calls them. */
export { verdictSheet, refusalSheet, pricePadSheet, goingRateCard, workingSheet, textRouteSheet, candidateSheet };
// The Gemini answer, its plain failure state, and the one test that tells them apart.
export { geminiSheet, geminiFailureSheet, geminiFailed };
// The catalogue-first answer (SHIN_CATALOGUE_FIRST on), for test/catalogue-answer.test.mjs.
export { catalogueSheet, rangeAnswerSnapshot };
// The verdict bell (RULINGS.md "V1 verdict screen mechanics"), for the tests and the fixture walk.
export { distributionSheet, distFace, answerName };

/* The shop shortlist joins them 2026-09-13, same reason: `padShopRow` and
   `storePickerSheet` are pure string builders, so app/test/shops.test.mjs can
   render them for real in both languages rather than asserting about the
   source that produces them. */
export { padShopRow, storePickerSheet };

/* `observationCard` joins them 2026-09-13. Same reason as the six above, and
   one more that is specific to it: the whole claim of that card is that it
   never renders a verdict, and the only way to hold a never is to render it
   and look. See `app/test/price-only.test.mjs`. */
export { observationCard, observationNotice, shopperReportLine, feedbackToast, feedbackFailedToast };

/* Exported with them 2026-09-08, when "not this?" gave the ranked search its
   first caller. It is in the same check for the same reason: it is a sheet, and
   the one rule it has of its own -- an empty list says so in a sentence rather
   than drawing an empty box -- is only true if something asserts it. */
export { searchCandidateSheet, typedPickSheet, typedPickRows, categoryLineOf };

/* Exported 2026-09-10 for the D-014 label test: `productLabel` decides what a
   catalogue row is called on the verdict and the pad, and `candidateRow`
   decides what a candidate-list row says, in both the photo and typed
   candidate lists. Neither is browser-only; both take plain data and return a
   string, so both are asserted directly rather than by source-scanning. */
export { productLabel, candidateRow };

/* Exported 2026-09-09 for `app/test/refusal-voice.test.mjs`, D-011's app half.
   The list it reads is the seam between this file and the engine's closed
   RefusalReason union, and a seam nothing asserts is how the last three codes
   went missing from it. The check reads the union out of spine's contract, so
   the next code added there fails here rather than shipping as
   "could not identify it" over a screen full of prices. */
export { isThinReason };

/*
 * Exported for the correction screen (correct.js), which had its own copy of
 * both of these. The keypad is one component with two hosts; see keypadHtml's
 * own comment for what the camera's pad keeps for itself and why the bare
 * `.key` class is gone. `parsePadPrice` travels with them because a pad that
 * renders the same digits and reads them back differently is the same
 * duplication one layer down.
 */
export { keypadHtml, pricePadDisplay, parsePadPrice, padAmountHtml, padSeparator };

/*
 * Exported 2026-09-13 with the leaf/parent swap rule. `cheaperList` is a pure
 * string builder over the alternatives the server returned, and the two things
 * it must never get wrong -- a parent swap labelled as a plain substitute, and
 * a swap with NO ring labelled as looser -- are only holdable by rendering
 * them. `ringOf` travels with it because "missing is leaf" is the rule, not an
 * implementation detail of the renderer, and `humaniseTag` because a raw
 * "en:apples" on the glass is D-011's shape. See app/test/cheaper-rings.test.mjs.
 */
export { cheaperList, ringOf, humaniseTag };

/* ------------------------------------------------------------------ screen */

export default {
  id: 'camera',
  title: 'Pexi',

  render(root, ctx) {
    // The two sheet-filling helpers above sit outside this method because the
    // sheet builders do, and they need the same API this render was handed.
    ctxApi = ctx.api;
    /*
     * Item 11a, the other half. `main.js` already warms the cell on app start
     * when location consent carries over from an earlier session; this covers
     * the case that misses, which is most of them -- a fresh install (consent
     * now defaults on, so this is the very first ask) and a session where
     * consent was switched on from the You screen and the camera was already
     * open. The camera screen is also the one place in the app "why is Pexi
     * asking for my location" has an obvious answer on screen, which is the
     * only reason a permission prompt is ever the right moment to fire one.
     * Never awaited: a slow or denied OS prompt must not hold up the
     * viewfinder (same rule main.js states for its own call).
     */
    if (store.consent().location) void refreshCell();
    root.innerHTML = `
      <div class="cam" data-state="idle">
        <!-- FLAWS.md item 12: every other screen has an h1 and this one had no
             heading element at all, so a screen reader's heading list skipped
             the app's main surface entirely and router.js has nothing to move
             focus to after a paint. Visually hidden because the wordmark below
             is already the visible identity and a second one drawn over a live
             feed would be chrome for its own sake. -->
        <h1 class="sr-only" tabindex="-1">${escapeHtml(t('cam_label'))}</h1>
        <div class="feed">
          <video class="feed-video" playsinline muted autoplay disablepictureinpicture></video>
          <div class="feed-fallback" aria-hidden="true">
            <span class="shelf s1"></span><span class="shelf s2"></span><span class="shelf s3"></span>
          </div>
          <span class="feed-vignette" aria-hidden="true"></span>
          <!-- The focus wash: the frame at full brightness, the rest of the
               feed a quarter darker, at idle only. Drawn here rather than on
               the reticle because it belongs to the picture, not to the mark
               over it; camera.css has the shape of it. -->
          <span class="feed-focus" aria-hidden="true"></span>
        </div>

        <!-- The receipt design's scanner (2026-12-20): settings, the logo and the light on top; Activity, the one
             lime "Check price" button and Find a product at the bottom. How Pexi works lives in Settings. -->
        <div class="cam-top">
          <button type="button" class="cam-round" data-act="you" aria-label="${escapeHtml(t('nav_you'))}">${icon('tune')}</button>
          ${wordmarkSvg({ cls: 'wordmark' })}
          <button type="button" class="cam-round torch-btn" data-act="torch" aria-label="${escapeHtml(t('cam_torch'))}" aria-pressed="false">${icon('flash')}</button>
        </div>

        ${/* 2026-11-25 (Aurik): "make sure there is a feature where the users can see how many scans remaining
             they have". Drawn hidden; scans-left.js fills it from /api/quota and shows it only when the server
             sets a limit. Its tap opens the Plus screen. */ ''}
        <button type="button" class="cam-meter" data-scan-meter data-act="scan-meter" aria-label="${escapeHtml(t('meter_label'))}" hidden></button>

        <div class="reticle" aria-hidden="true"><b></b><b></b><b></b><b></b><i class="beam"></i></div>

        <!-- Everything the eye draws over the feed that is not the reticle: the
             other objects it found, as buttons you can tap to scan one of them
             instead, and the mark on a barcode it is part way through reading.
             Both are created and positioned by eye-attach.js and both are empty
             when there is nothing to say, which is most of the time. -->
        <div class="frame-marks" data-slot="marks"></div>

        <!-- Pexi docked under the frame, above the bottom bar: the aim hint, the
             escalated hint, the torch acknowledgement, the second-visit callback
             and the identifying morph all happen in this one component, never a
             second face competing with it. It reads as the caption to the frame
             because that is what it has always been saying. -->
        <div class="cam-shin" data-slot="cam-shin"></div>

        <!-- The answer to the barcode just tapped, over the live camera (camera/held.js). Takes the hint's place. -->
        <div class="cam-held" role="status"></div>

        <div class="sheet-slot"></div>

        <!-- Jamin, 2026-12-28: "I literally don't have the option to choose to scan text". One tap reads the words, whatever
             barcode is in view; not a mode to switch to and back (his 2026-09-19 words). Only on a phone that reads words. -->
        <button type="button" class="scan-text-btn" data-act="scan-text" data-haptic="own" ${packTextReader() ? '' : 'hidden'}>${escapeHtml(t('cam_scan_text'))}</button>

        <div class="cam-bar">
          <button type="button" class="cam-round" data-act="progress" aria-label="${escapeHtml(t('nav_progress'))}">${icon('history', 25)}</button>
          <button type="button" class="scan-code-btn" data-act="scan-barcode" data-haptic="own">${icon('scan', 23)}<span>${escapeHtml(t('cam_scan_barcode'))}</span></button>
          <button type="button" class="shutter" data-act="shoot" aria-label="${escapeHtml(t('cam_shutter'))}">${icon('camera', 28)}</button>
          <button type="button" class="cam-round" data-act="manual-search" aria-label="${escapeHtml(t('cam_find'))}">${icon('search', 25)}</button>
        </div>
      </div>`;

    const cam = root.querySelector('.cam');
    const slot = root.querySelector('.sheet-slot');
    /* FLAGS.photoId off (docs/mvp-plan.md): no photo button. Taken out of the
       live DOM rather than out of the template above, so the markup (and every
       test that pins it) is exactly what switching the flag back on restores. */
    if (!FLAGS.photoId) root.querySelector('.cam-bar .shutter')?.remove();
    const video = root.querySelector('.feed-video');
    const badge = root.querySelector('.nav-badge');
    const camShin = root.querySelector('.cam-shin');
    /* 2026-11-15: the early access banner on a first visit (early-access.js; Aurik's ask). */
    if (earlyAccessPending()) showEarlyAccess();
    /* 2026-11-25: the scans-left pill, from the server's own count (scans-left.js). */
    void refreshMeter({ api: ctx.api, doc: root.ownerDocument ?? globalThis.document });

    let stream = null;
    let eye = null;
    let lastCrop = null;
    let scenarios = [];
    let catalogueItems = [];
    let supportedCategories = [];
    let last = null;      // { result, scenario, thumb }
    /* Pick one of 3, or null when no text reader exists (the usual case). Mounted
       near the end of this function; declared here so setState can reach it. */
    let textMatch = null;
    /*
     * THE SERVER'S OWN ID FOR THE SCAN ON SCREEN, or null. 2026-09-13.
     *
     * `/api/identify` and `/api/identify/photo` both return `scanId`, and the
     * photo route returns it ON ITS FAILURE PATHS TOO, on purpose: a photo
     * that could not be read still wrote a durable row, and that row is the
     * only thing a price with no product can be attached to. Held here so the
     * price route out of a refusal has somewhere to send the number.
     *
     * Cleared by `reset()` with everything else. A scan id belonging to the
     * previous scan is exactly the kind of quietly-wrong attachment this file
     * clears `coachKey` and `scanThumb` to avoid: it would file this aisle's
     * price against the last aisle's photo.
     */
    let lastScanId = null;
    /* The shelf price already filed against `lastScanId` (D05), so a scan that
       reaches two of the places that learn its id files its price once. */
    let shelfFiledFor = null;
    /* Requirement 5.1, "picks": a pick from a list this scan offered is filed
       against `lastScanId`, the scan that offered it, before the picked code
       starts its own scan. Fire-and-forget; a pick that did not land is
       tracked by name, never thrown at the screen. */
    function filePick(code, source) {
      const scanId = lastScanId;
      const deviceId = getDeviceId()?.id;
      if (!Number.isInteger(scanId) || !deviceId || !code) return;
      Promise.resolve(ctx.api.postScanPick?.({ deviceId, scanId, code, source }))
        .then((res) => {
          if (res && res.stored === false) track('scan_pick_not_stored', { source, why: res.why ?? null });
        })
        .catch((err) => track('scan_pick_not_stored', { source, why: String(err?.message ?? err) }));
    }
    /* What the picker is showing: the search text, why it opened, and the
       nearby places that arrived inside the deadline. */
    let shopQuery = '';
    let shopNeeded = false;
    let shopNearby = [];
    /* The price-only entry in flight or failed, so Retry re-sends the same one. */
    let obsPending = null;
    /*
     * THE PRICE QUERY THE SERVER ALREADY STARTED A SEARCH UNDER. 2026-09-15.
     *
     * `/api/identify` and `/api/identify/photo` both begin the price search in
     * the background the moment they name a product, filed under the exact
     * `{ text, gtin }` they echo back here. `/api/price` collects that search
     * by rebuilding the same key, so this object has to travel back untouched.
     *
     * Rebuilding it here instead is what used to happen and it is the defect:
     * `productLabel()` drops the brand when the name already begins with it
     * and appends the pack size, so the two strings differed and every scan
     * paid for a second search that the shopper then waited on.
     *
     * Same lifecycle as `lastScanId`, and cleared by `reset()` with it for the
     * same reason: the previous aisle's query would collect the previous
     * aisle's search.
     */
    let lastPriceQuery = null;
    /* The server's price-match line for this scan, off the identify response
       (2026-09-21). Only there when the request carried a store name and a
       shelf price. Shown on the answer as it arrived; see `priceMatchBlock`. */
    let lastPriceMatch = null;
    let dead = false;
    /* The phone's own review prompt (review-prompt.js). It asks about a second after a good answer's sheet is
       closed, and only if the camera is back at rest: no sheet, no price pad, no keyboard, not backgrounded. */
    const reviewPrompter = createReviewPrompter({
      win: window,
      track,
      version: APP_VERSION,
      // An ask due on this close that did not go out hands the turn to the question card (phone pass 102).
      onNotAsked: () => scheduleFollowUp({ verdictClosed: true, reviewAsking: false }),
      isBlocked: () => reviewBlocked({
        dead,
        hidden: document.hidden === true,
        state: cam.dataset.state || 'idle',
        sheetOpen: slot.querySelector('.sheet') !== null,
        padOpen: slot.querySelector('.padsheet, [data-pad]') !== null,
        typing: /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '') || document.activeElement?.isContentEditable === true,
      }),
    });
    /* The after-answer question card's timer (scheduleFollowUp, by reset). Declared here, before anything can call reset(). */
    const FOLLOW_UP_DELAY_MS = 900;
    let followUpTimer = null;
    if (!reviewSessionNoted) {
      reviewSessionNoted = true;
      reviewPrompter.noteSession();
    }
    // When the eye or the plain camera actually went live, for "ms since
    // camera start" on a barcode read (track.js). Null until one of the two
    // `attachEye(...).then` branches below sets it, and a barcode read before
    // either lands (never observed, kept here rather than assumed away) reads
    // as an honest null instead of a negative number.
    let cameraStartedAt = null;
    // When the type-it route is open with nothing submitted yet, so that
    // leaving it (cancel, Escape, or navigating away entirely) can be told
    // apart from submitting it. Set true by the `typeit` action, set false by
    // either the submit handler or the abandonment check in `reset()` --
    // never both, so a submission is never double-counted as an abandonment.
    let typedSearchPending = false;
    // The moment `cam.dataset.state` last changed, so a scan left mid-way
    // (backgrounded, or the screen torn down by navigation) can report how
    // long the person spent in whatever state they left it in. Set from
    // inside `setState` itself, which is the one place a transition is known.
    let stateEnteredAt = Date.now();
    // Item 10: router.go re-renders into the same rootEl on every
    // navigation, but rootEl itself is never replaced, only its innerHTML.
    // Every one of this render's own root.addEventListener calls below used
    // to stay live forever, uncancelled, so a second visit to the camera
    // stacked a second click/pointerdown/pointerup/input/submit listener on
    // top of the first (still-referencing-detached-nodes) one instead of
    // replacing it. Harmless most of the time, since the stale listener's
    // own `dead` guard (this render's cleanup below sets it) makes its
    // delayed work no-op -- but two listeners racing the same real pointer
    // event on the same live target is exactly the kind of thing that can
    // swallow a tap under the wrong timing, and it is unconditionally wrong
    // regardless. One AbortController per render; its signal goes on every
    // listener this render owns, and the cleanup aborts it, so a screen
    // reached the sixth time behaves identically to the first.
    const listeners = new AbortController();
    /* 2026-12-21, full test: in French on a 375-wide phone the camera-off line ran to three lines, and the
       fixed two-line reserve (--dock-h, camera.css) let the frame's bottom corners sit under it. The reserve
       is now the line's real height whenever that is taller, measured as it changes. */
    if (camShin && typeof ResizeObserver === 'function') {
      const dockFit = new ResizeObserver(() => {
        const h = Math.ceil(camShin.getBoundingClientRect().height);
        if (h > 60) cam.style.setProperty('--dock-h', `${h}px`);
        else cam.style.removeProperty('--dock-h');
      });
      dockFit.observe(camShin);
      listeners.signal.addEventListener('abort', () => dockFit.disconnect());
    }
    let torchOn = false;
    let hintEscalated = false;
    let hintTimer = null;
    let torchAckTimer = null;
    /* D-236: true while a torch acknowledgement owns the dock line. The four-second hint
       escalation that falls due inside it parks itself in pendingEscalation and speaks when the
       acknowledgement ends, so the line the shopper's tap earned holds its full time. */
    let torchAckActive = false;
    let pendingEscalation = null;
    let secondVisitShown = false;
    /** Item 9: set once `startCamera` resolves to a denied permission, read
        and cleared by `showInitialIdleContent`'s first paint so the docked
        face says so exactly once, the same way `secondVisitShown` gates its
        own one-time line. */
    let cameraDenied = false;
    /* What the current refusal would keep, or null. Held here rather than read
       off the DOM because the price and the shop are facts about the scan, not
       about the markup, and a button cannot be trusted to carry money. */
    let lastKeepable = null;
    /* The open correction (R-30), or null; see openCorrection. Declared here because reset() clears it. */
    let corr = null;
    let corrToastTimer = null;
    let scanThumb = null;
    /* The frame of the current barcode scan, bare base64 JPEG, or null (`captureFrame`). Sent only if nothing named the code. */
    let scanFrame = null;
    /* A misread is waiting for a good reading (`onMisread`); when it runs out, the frame is read off the pack. */
    let misreadTimer = null;
    /* A Save that added the item closes the sheet after its "Saved" acknowledgement (closeAfterSave). */
    let saveCloseTimer = null;
    /* The typed name's search, started when the name is submitted so it runs while the price is typed
       (Aurik 2026-11-25: "make it faster when the use inputs the prices"). { text, promise } or null. */
    let typedAhead = null;
    /** The package text reading under way on the name sheet, if any (togglePackText). */
    let wordsRead = null; // the reading under way for this press
    let tagCents = null; // the price the phone read off a tag while the pad is open
    let stopTag = null;
    let packWords = null; // { code, done, stop }: the words around a barcode just read, for when nobody knows it
    let wordsFor = null; // { code, cents, at }: the barcode whose package the next press reads
    let fixing = null; // { scanId, code, cents }: the answer whose name is being put right
    /* The frame a misread falls back to, held from `onMisread` until `catalogueLookup` sends it. */
    let misreadFrame = null;
    let coachKey = null;
    /* The line for a press that got no price, while it is up: `{ from, until }`. */
    let missLine = null;
    let camShinEl = camShin ? camShin.querySelector('.shin-say') : null;
    /* Decision 15: a stable barcode is truth and never competes with a photo
       for the same capture. Set the instant a barcode read begins, so a crop
       that lands in the same narrow window `onCapture` does not start the
       photo route underneath a barcode already being resolved. Cleared by
       `reset()`, which is every path back to idle. */
    let barcodeInFlight = false;
    /** Item 8: epoch ms of the last capture that actually started (shutter or a
        sent barcode read), or 0 before the first one this screen. Read by
        `captureAllowed`. Deliberately NOT cleared by `reset()`: the gap this
        closes is exactly the tap that lands the instant `reset()` puts the
        state back to `idle` (failure.md D8.5), so the interval has to survive
        the reset that would otherwise waive it. */
    let lastCaptureAt = 0;
    /** Item 9: the live countdown repainting a rate-limited refusal's own
        detail line once a second, or null while none is showing. Cleared by
        `reset()` and by this render's own teardown, same as every other timer
        here. */
    let retryCountdownTimer = null;
    /** The line over the feed that goes by itself (`showScanNote`), and whether this visit has shown the first-run tip. */
    let scanNoteTimer = null;
    let firstTipShown = false;
    /** How many barcodes the eye has outlined right now (`onBarcodes`). */
    let codesInView = 0;
    /** The code the current scan came from, when a barcode started it. */
    let scanBarcode = null;
    /** The code the eye's vote has settled on (the button is showing for it), or null. */
    let barcodeReady = null;
    /** The barcode press that is still looking for a settled code (setInterval id), or null. */
    let barcodeLook = null;
    /**
     * THE ANSWER ALREADY IN (the receipt design, 2026-12-20). A tapped barcode is sent at once with no price and its
     * answer waits here for the shelf price: { code, name, thumb, ready, answer, item, facts, rowId, scanId } and, when
     * the price was confirmed before the answer came back, { priced, cents }. Null when nothing is waiting. One at a
     * time: the next barcode replaces it. Every scan that answered is in Past scans whether or not a price followed.
     */
    let held = null;
    /** The scan control was pressed, so the pad opens by itself; a tap on an outline shows the pill instead. */
    let padOnScan = false;
    /** The shelf price typed at scan time, in cents, or null when skipped or not yet asked. Cleared by `reset()`. */
    let scanShelfCents = null;
    /*
     * `leftBarcode` and `REREAD_QUIET_MS` were DELETED here, 2026-09-15.
     *
     * They were a ten-second quiet window on the code the shopper had just
     * backed out of, and they only ever existed because the camera read
     * whatever was in front of it: come back to the viewfinder with the same
     * package still in frame and it re-read it within a few frames and dropped
     * the shopper on the same answer they had just left.
     *
     * Rule 2 removes the cause. A read now happens only when "Scan the
     * barcode" is pressed, so the same code in frame does nothing at all until
     * the shopper asks for it -- and when they do ask for it, having just
     * looked at it, they mean it. A quiet window would now be the app refusing
     * a button press, which is the opposite defect.
     */
    /*
     * There is no scan mode any more (2026-09-19): the barcode button, the
     * shutter and the keyboard button are all always there, and each one is its
     * own scan. Rule 2 is untouched: the eye decodes at idle, but a read only
     * leaves it when the barcode button is pressed. What survives of the old
     * mode is this one flag, set when the keyboard button opens the name field,
     * so the submit knows to ask the shelf price first (W30's Manual Search)
     * where the type-it route out of a refusal identifies first.
     */
    let manualSearch = false;
    /*
     * 2026-11-14, tap to scan (owner's note "screen problems from the store", section A): the scan no
     * longer fires itself (R-25's auto-fire is gone from this screen). Every barcode in view is outlined in
     * green (eye-attach.js `paintCodes`); a detection alone never opens a sheet. Tapping an outline
     * (`onCodeTap` below) or pressing the scan control is the shopper's own act and the only way a code
     * is scanned. Nobody confirmed a read until they tap, so the check digit is still verified in `takeRead`.
     */
    /* The type-it field opened from the catalogue-first "not in the catalogue"
       sheet (`data-carry-price`): the shelf price was already asked on the pad
       for the barcode, so the typed name goes out carrying it, `{ cents }`, and
       the pad is never opened a second time. Null on every other route. */
    let typedAfterPad = null;
    /* The barcode the shopper is being asked to name (N08), or null. */
    let unknownCode = null;
    /** The line that answers a barcode press with nothing read, put back to the aim hint when it runs out; the scan clears it. */
    let scanPressTimer = null;
    /** D-026's caller, started once below. The teardown `startCaptureQueue`
        returns, held so the render's own cleanup can call it. */
    let stopCaptureQueue = () => {};

    /*
     * The eye first, the old plain camera second.
     *
     * The eye is what makes the reticle land on the object rather than sit in
     * the middle of the frame waiting to be lined up with, and it is what reads
     * a barcode without anybody pressing anything. When it cannot start, for a
     * denied permission or a browser that will not run it, the screen falls
     * back to exactly the camera it had before and every control stays where it
     * is. Neither branch is an error path.
     */
    attachEye(video, {
      reticle: root.querySelector('.reticle'),
      marks: root.querySelector('.frame-marks'),
    }, {
      // Item 11: the user's torch setting, read now; changing it on the You
      // screen takes effect the next time this screen mounts.
      torch: { mode: store.get().torchMode, threshold: store.get().torchThreshold },
      barcodeMode: true,
      // Item 7: the vote has a winner (or lost it). Shows the button; sends nothing.
      onBarcodeReady,
      /*
       * A read can only arrive because the shopper pressed "Scan barcode": the
       * eye decodes every frame and votes, and tells the screen when a code has
       * a majority (`onBarcodeReady`, which only shows the button), but it emits
       * `onBarcode` from `scanBarcode()` alone, the button's press. So there is
       * no unsolicited read to filter and results never pop up on their own.
       *
       * The idle gate stays: the ordinary "a sheet is up, this screen is busy"
       * guard every handler in this render has.
       */
      onBarcode: (read) => takeRead(read),
      /* Codes in view, drawn as tappable outlines by the eye. While one is in view "No barcode to scan?" would
         contradict the screen, so that line waits (`armHintEscalation`) and a standing one gives way to the aim hint. */
      onBarcodes: (list) => {
        const had = codesInView > 0;
        codesInView = list.length;
        if (!had && codesInView > 0 && hintEscalated && !dead && cam.dataset.state === 'idle' && !coachKey) {
          hintEscalated = false;
          showAimHint();
        }
      },
      /* Tap to scan: the shopper tapped an outline. The read is that outline's code, taken the way a
         press of the scan control is. A second tap while the first is still opening its sheet is dropped. */
      onCodeTap: (read) => {
        // The code whose answer is already up: the shopper wants to type its price.
        if (!dead && !barcodeInFlight && cam.dataset.state === 'idle' && held && !held.priced && held.code === read.value) { openHeldPad(); return; }
        if (dead || cam.dataset.state !== 'idle' || barcodeInFlight || !captureAllowed(Date.now(), lastCaptureAt)) return;
        // The button's press reads the words on the tag, which is all this number can lead to.
        if (storesOwnCode(read.value)) { barcodeReady = read; root.querySelector('.scan-code-btn')?.click(); return; }
        lastCaptureAt = Date.now();
        track('barcode_tapped', { frames: read.frames ?? 0 });
        padOnScan = false;
        takeRead(read);
      },
      /*
       * D-232: the eye keeps seeing a barcode it cannot decode (zxing reads it
       * but its check digit fails, so no reading ever reaches `onBarcode`). It
       * says so once per run, after a few seconds of it (src/eye/unreadable.ts).
       * On a developer's phone with the switch on that is a misread like any
       * other and the frame goes to Claude after the wait; for everyone else it
       * is said plainly, with typing the name offered.
       */
      onUnreadable: (read) => {
        if (dead || !read || held || cam.dataset.state !== 'idle' || barcodeInFlight) return;
        track('barcode_unreadable', { value: read.value, format: read.format, frames: read.frames ?? 0 });
        if (packReadOn() && read.value) {
          onMisread(read);
          return;
        }
        offerTypingUnreadable(read.value || null, ['unreadable', 'pack_read_developer_only']);
      },
      onTorch: (on) => { if (!dead) setTorch(on); },
      /* The phone took the camera away with this screen open (a call, another app) and will not give it back: say so,
         the same way a camera that never started does. Coming back to the app asks again. */
      onCameraLost: (err) => {
        if (dead) return;
        cam.dataset.camera = 'drawn';
        cameraDenied = err?.name === 'NotAllowedError';
        track(cameraDenied ? 'camera_denied' : 'camera_drawn', { drawn: true, reason: 'taken_away' });
        if (cam.dataset.state === 'idle') showInitialIdleContent();
      },
      onCameraBack: () => {
        if (dead) return;
        cameraDenied = false;
        if (cam.dataset.camera === 'live') return;
        cam.dataset.camera = 'live';
        if (cam.dataset.state === 'idle') showInitialIdleContent();
      },
      /*
       * The measured coaching line, which is the only kind that gets said.
       *
       * It arrives already gated: the eye has held the condition for the best
       * part of a second, has already tried whatever it can do itself about
       * it, and will not send another for at least the length of time this one
       * takes to read. So the screen's whole job is to put it in the mouth of
       * the face that is already docked there, and to put the ordinary aim
       * hint back when it clears. Never a second surface, never a toast, and
       * never a list of rules before anything has gone wrong.
       */
      onCoach: (key) => {
        if (dead || held || cam.dataset.state !== 'idle') return;
        coachKey = key;
        // A press just ended with no price: its line stays, and the frame's own advice waits its turn.
        if (missLine && Date.now() < (key ? missLine.from + MISS_HOLD_MS : missLine.until)) return;
        if (key) {
          // A real problem outranks the four-second nothing-detected nudge,
          // and having something to say means the nudge is not the thing
          // wrong with this frame.
          clearTimeout(hintTimer);
          track('coaching_line_shown', { key });
          dockSay('asking', COACH_LINES[key], {}, 'nudge-arrive');
        } else {
          showAimHint();
          armHintEscalation();
        }
      },
      onCapture: (crop) => {
        if (dead) return;
        // The crop, not a centre square of the whole shelf. This is the frozen
        // frame the verdict later shows, and it is also what would be sent to
        // be read, so the two can never disagree about what was photographed.
        lastCrop = crop;
        thumbFromCrop(crop).then((url) => { if (!dead && url) scanThumb = url; });
        /*
         * ONLY A SHUTTER PRESS MAKES A CROP INTO A PHOTO SCAN, 2026-09-15,
         * reworded 2026-09-19 when the scan modes went. A barcode lives on the
         * BACK of the package, so the frame that reads one is a photograph of
         * the back -- the least identifiable side there is. Sending it to be
         * identified would spend an image call to be told nothing.
         *
         * Nothing routes an unbidden crop here today: `autoCapture` is passed
         * false in eye-attach.js. But `Camera`'s own default is
         * `options.autoCapture ?? TRUE` (app/src/eye/camera.ts), so the only
         * thing standing between the idle camera and a crop of the back of a
         * box is one `?? false` in another file. That is an accident of two
         * unrelated settings, not an invariant, so the invariant is written
         * down here where the crop is consumed: `shoot()` puts the screen in
         * `framing` before it asks the eye for the capture, and a crop that
         * arrives in any other state was not asked for by that press.
         */
        if (cam.dataset.state !== 'framing') return;
        // Decision 15: a stable barcode already answers. The manual shutter
        // will not fire while a barcode is already being handled -- this guard
        // is the belt for the narrow window where both can start within the
        // same tick.
        if (barcodeInFlight) return;
        void handlePhotoCapture(crop);
      },
    }).then((e) => {
      if (dead) { e.stop(); return; }
      eye = e;
      if (e.live) {
        cam.dataset.camera = 'live';
        cameraStartedAt = Date.now();
        track('camera_live', { drawn: false });
        showInitialIdleContent();
        startShelf();
        wantTorchOnStart(() => e.setTorch(true));
        return;
      }
      startCamera(video).then(({ stream: s, reason }) => {
        if (dead) { stopCamera(s); return; }
        stream = s;
        if (s) wantTorchOnStart(() => applyPlainTorch(s.getVideoTracks()[0], true));
        // No camera is not a broken app. The drawn shelf carries the same layout
        // so every control stays exactly where it is.
        cam.dataset.camera = s ? 'live' : 'drawn';
        cameraStartedAt = Date.now();
        // Item 9: a denied permission and no-camera-at-all used to be one
        // `camera_drawn` event; `reason` is now the one that says which.
        track(s ? 'camera_live' : reason === 'denied' ? 'camera_denied' : 'camera_drawn', { drawn: !s, reason });
        cameraDenied = !s && reason === 'denied';
        showInitialIdleContent();
      });
    });

    // D-026: `startCaptureQueue` has been exported and called by nothing. A
    // photo taken with no signal is queued by the eye (decision 13) and has to
    // be drained by somebody once the network comes back; this screen is that
    // somebody, because it is the one place a queued crop can still become a
    // real answer. Started once per mount, torn down with the render's own
    // cleanup below.
    // FLAGS.photoId off: photos queued offline stay on the phone, unsent, until
    // the flag is back on.
    if (FLAGS.photoId) startCaptureQueue(sendQueuedCapture).then((stop) => {
      if (dead) { stop(); return; }
      stopCaptureQueue = stop;
    });

    /*
     * Continuous shelf capture (item 16, 2026-09-17): while the viewfinder is
     * idle and photo consent is on, a cropped picture of what the camera sees
     * is stored on the server every few seconds. Storage only, no model call;
     * throttled and consent-gated in src/eye/shelf.ts, and it stands down the
     * moment a scan, pad or answer is on screen. Started once the eye is
     * live, stopped with the screen.
     */
    let stopShelfCapture = () => {};
    const startShelf = () => {
      /*
       * D-148: the shelf stream used to start regardless of FLAGS.photoId,
       * relying only on `consentOn` below (checked every tick) to stop it
       * from actually sending anything. With photo consent ON by default
       * (app/src/consent.ts) that meant a fresh install with FLAGS.photoId
       * OFF still opened this loop on every camera mount. `startCaptureQueue`
       * just above already gates the same flag the same way; this is the
       * shelf stream's own copy of that gate. Consent itself is left to the
       * per-tick `consentOn` check, not re-tested here, because it can change
       * (the You screen's Photos switch) while this screen stays mounted and
       * the loop already reacts to that on its own.
       */
      if (!FLAGS.photoId || store.consent().photos !== true) return;
      startShelfCapture({
        video,
        isBusy: () => cam.dataset.state !== 'idle',
        consentOn: () => store.consent().photos === true,
      }).then((h) => {
        if (dead) { h.stop(); return; }
        stopShelfCapture = () => h.stop();
      });
    };

    ctx.api.scenarios()
      .then((d) => { scenarios = d.items; })
      .catch(() => { scenarios = []; });

    // Row 88's catalogue match, for the text route out of a refusal. Fetched
    // once, up front, so a typed name resolves without spending a request the
    // way `/api/price` would.
    ctx.api.catalogue()
      .then((d) => { catalogueItems = d.items; })
      .catch(() => { catalogueItems = []; });

    // The category refusal's own repair (row: "the repair stays on the
    // sheet"): fetched once, up front, never re-fetched per refusal.
    ctx.api.categories()
      .then((d) => { supportedCategories = (Array.isArray(d) ? d : []).filter((c) => !c.unsupported).map((c) => c.label); })
      .catch(() => { supportedCategories = []; });

    function paintBadge() {
      if (!badge) return; // 2026-11-22: Saved left the camera bar (it is inside Progress), and its count with it
      const n = store.get().watchlist.length;
      badge.hidden = n === 0;
      badge.textContent = String(n);
    }
    paintBadge();
    const unsub = store.subscribe(paintBadge);

    const camBar = root.querySelector('.cam-bar');

    /**
     * W30's Manual Search: the same name field the type-it route uses, opened by
     * the keyboard button. Submitting it asks the shelf price first (with the
     * validation or switching choice on the pad) and then sends the typed name
     * as ONE Gemini text call, through `runTypedSearch`. Idle only.
     */
    /*
     * R-28: suggestions while the name is typed. After the third letter the same
     * name search the pick sheet uses (`/api/search`) is asked for the top three,
     * 120 ms after the last keystroke; fewer than three letters show and ask
     * nothing. A tap on a row submits and picks in one tap (the `[data-suggestion]`
     * handler below), so the Search tap and the "which one" sheet are not needed.
     * A row with no barcode cannot be priced: it is not offered, and the fault
     * throws where it will be seen. A failed search shows nothing and Search still
     * works, as it always did.
     */
    const SUGGEST_MIN_LETTERS = 3;
    const SUGGEST_DEBOUNCE_MS = 120;
    const doubleTap = createDoubleTap();
    let suggestTimer = null;
    let suggestToken = 0;
    let suggested = [];
    function cancelSuggest() {
      clearTimeout(suggestTimer);
      suggestToken += 1;
      suggested = [];
    }
    function scheduleSuggest(value) {
      cancelSuggest();
      const text = String(value ?? '').trim();
      const host = slot.querySelector('[data-suggestions]');
      if (host) host.innerHTML = '';
      if ([...text].length < SUGGEST_MIN_LETTERS) return;
      const mine = suggestToken;
      suggestTimer = setTimeout(async () => {
        let found;
        try {
          found = await ctx.api.search({ text, limit: 3 });
        } catch (err) {
          console.error('suggestion search failed:', err);
          return;
        }
        if (dead || mine !== suggestToken) return;
        const rows = [];
        let fault = null;
        for (const c of (found?.candidates ?? []).slice(0, 3)) {
          if (typeof c?.code !== 'string' || c.code.trim() === '') {
            fault = new Error('the search answered a row with no barcode, so it was not offered as a suggestion');
            continue;
          }
          rows.push(...typedPickRows([c]));
        }
        suggested = rows;
        const into = slot.querySelector('[data-suggestions]');
        if (into) into.innerHTML = suggestionRowsHtml(rows);
        if (fault) {
          track('suggestion_row_without_code', { text });
          setTimeout(() => { throw fault; }, 0);
        }
      }, SUGGEST_DEBOUNCE_MS);
    }

    /*
     * Words instead of a barcode (Jamin, 2026-12-26: "people will think it can scan everything and then they will
     * scan a bunch of random things and they will get nothing"). The words the phone read go to /api/words and come
     * back as the ordinary answer, one scan. Whatever cannot be priced ends at the name field with what was read
     * already in it, never at a dead end and never at a list of products to choose from.
     */
    function stopWords() {
      const reading = wordsRead;
      wordsRead = null;
      reading?.stop();
    }

    function stopPackWords() {
      const reading = packWords;
      packWords = null;
      reading?.stop();
    }

    /**
     * A barcode nobody knows goes on to the words around it, in the same press (Jamin at Costco, 2026-12-26: a case of
     * sparkling water ended at an empty name field). The name step is only for a package with nothing readable on it.
     */
    async function wordsForUnknown(reading, { cents, code, fresh }) {
      const mine = ++gen;
      setState('reading');
      slot.innerHTML = workingSheet(t('words_reading'), 0);
      mounted();
      const seen = await reading.done;
      if (dead || mine !== gen) return;
      track('unknown_barcode_words', { code, lines: seen?.lines.length ?? 0 });
      if (seen && namesSomething(seen.lines)) { void askWords(seen.lines, { result: seen.result, code, cents }); return; }
      askNameForUnknownBarcode(cents, code, { fresh });
    }

    /** "Read the package" on the name step: back to the live camera, and the next press reads the words for this barcode. */
    function readPackageNext() {
      const about = { code: unknownCode, cents: typedAfterPad?.cents ?? null, at: Date.now() };
      typedSearchPending = false;
      reset();
      wordsFor = about;
      track('pack_text', { code: about.code });
      clearTimeout(hintTimer);
      dockSay('asking', 'cam_point_name', {}, 'nudge-arrive');
    }

    /**
     * The answer's name, opened to be put right. The price goes with it the way it was read: a tag's price, or any
     * price on a by-weight card, as the words of a tag ("$1.58 / lb"), so the new name is priced for that weight too;
     * only a price the shopper typed for the thing itself goes as theirs.
     */
    function fixWords(words) {
      const own = dist.typedCents ?? words.own ?? null;
      const tag = words.per && own ? { cents: own, unit: words.per } : own ? null : words.tag;
      const tagLine = tag ? `$${(tag.cents / 100).toFixed(2)}${tag.unit && tag.unit !== 'each' ? ` / ${tag.unit}` : ''}` : null;
      fixing = { scanId: words.scanId, code: words.code, cents: words.per ? null : own, tagLine, rowId: dist.historyId, card: dist };
      dist = null;
      setState('texting');
      slot.innerHTML = textRouteSheet(words.text, { fixing: true });
      mounted('[data-textroute-input]');
    }

    /**
     * A press that ends with no price and nothing to type (misses.js): back to the live camera with one line, or the
     * three examples on the second in a row. It is kept up long enough to read, whatever the next frame looks like.
     */
    function sayMiss(ending, { readable = packTextReader() !== null } = {}) {
      const { run, examples } = missRun.miss(readable);
      track('miss_shown', { ending, run, examples });
      if (examples) {
        slot.innerHTML = missExamplesSheet(ending);
        playRefusalLanding(slot);
        setState('result');
        mounted('[data-act="cancel-scan"]');
        return;
      }
      if (cam.dataset.state !== 'idle') {
        setState('result'); // answered, so closing it is not an abandoned scan
        reset();
      }
      clearTimeout(hintTimer);
      clearTimeout(scanPressTimer);
      const from = Date.now();
      missLine = { from, until: from + MISS_LINE_MS };
      dockSay('asking', MISS_LINES[ending] ?? MISS_LINES.unreadable, {}, 'nudge-arrive');
      // @budget reactive: it answers the shopper's own press of the scan control, so it is not an interruption.
      scanPressTimer = setTimeout(() => {
        missLine = null;
        if (dead || cam.dataset.state !== 'idle') return;
        if (coachKey) { dockSay('asking', COACH_LINES[coachKey], {}, 'nudge-arrive'); return; }
        showAimHint();
        armHintEscalation();
      }, MISS_LINE_MS);
    }

    async function askWords(lines, { result = null, requestId = ctx.api.newRequestId?.(), code = null, cents = null, fixScanId, rowId = null, card = null, typed = false, fault: seenFault = null }) {
      // A bank card or an ID card goes no further than this phone, and no picture of it is kept.
      if (!typed && privateCard(lines) !== null) { scanThumb = null; sayMiss('private_card'); return; }
      const mine = ++gen;
      const thumb = scanThumb;
      wordsFor = null;
      scanShelfCents = typeof cents === 'number' && cents > 0 ? cents : null;
      const guess = typed ? lines[0] : packName(result);
      setState('reading');
      slot.innerHTML = workingSheet(guess || t('words_reading'), 0);
      mounted();
      let answer = null;
      let fault = null;
      try {
        answer = await ctx.api.words(mainLines(lines, result), { requestId, shelfPriceCents: cents ?? undefined, fixScanId, typed });
      } catch (err) {
        fault = err;
      }
      // The shopper closed the wait: the answer was paid for, so it is kept in Past scans.
      if (dead || mine !== gen) { if (answer?.outcome === 'answered') keepLateWords(answer, { cents, code, rowId, thumb }); return; }
      if (fault) {
        last = null;
        lastLookup = { words: { lines, result, requestId, code, cents, fixScanId, rowId, card, typed, fault: seenFault } };
        slot.innerHTML = isBusy(fault) ? busySheet() : isServerFault(fault) ? serverFaultSheet() : needsConnectionSheet();
        playRefusalLanding(slot);
        setState('result');
        mounted('[data-act="lookup-retry"]');
        return;
      }
      if (answer?.failure === 'scan_limit') { openPaywall(answer); return; }
      // A price per pound is not a price for a pack, and is not filed as one.
      if (answer?.words?.range?.per) scanShelfCents = null;
      if (Number.isInteger(answer?.scanId)) { lastScanId = answer.scanId; fileShelfPrice(answer); }
      track('words_answer', { outcome: answer?.outcome ?? null, reason: answer?.reason ?? null, typed, code, scanId: answer?.scanId ?? null });
      if (answer?.outcome === 'answered') {
        if (code) store.rememberName(code, answer.label);
        showOwnData({ ...answer, wordsCode: code, rowId }, answer.label, cents);
        return;
      }
      // A fix that could not be priced leaves the answer it was made on, and says so.
      if (card) {
        dist = { ...card, words: { ...card.words, failed: true } };
        paintDistribution(false);
        setState('result');
        mounted();
        return;
      }
      // A typed name goes on to the search every typed name had before.
      if (typed) { await runTypedSearch(lines[0], cents, true, { skipPicks: true }); return; }
      const why = answer?.outcome === 'unclear' ? answer.why ?? 'unknown' : null;
      // A barcode nobody knows is still a product, so its next step is always the name.
      if (why && why !== 'unknown' && (!code || why === 'private_card')) {
        if (why === 'private_card') scanThumb = null;
        sayMiss(why === 'unreadable' ? seenFault ?? (wordsTooSmall(result) ? 'far' : 'unreadable') : why);
        return;
      }
      // Pexi's own trouble is said as that, and tried again; it is not the thing's fault.
      if (!why && ['model_error', 'circuit_open', 'invalid_json', 'cap_store_error'].includes(answer?.reason)) {
        track('miss_shown', { ending: 'our_fault', run: 0, examples: false });
        last = null;
        lastLookup = { words: { lines, result, requestId: ctx.api.newRequestId?.(), code, cents, fixScanId, rowId, card, typed, fault: seenFault } };
        slot.innerHTML = serverFaultSheet();
        playRefusalLanding(slot);
        setState('result');
        mounted('[data-act="lookup-retry"]');
        return;
      }
      track('miss_shown', { ending: why ? 'unknown' : 'not_asked', run: missRun.miss(false).run, examples: false });
      unknownCode = code;
      typedAfterPad = { cents };
      manualSearch = false;
      typedSearchPending = true;
      setState('texting');
      slot.innerHTML = textRouteSheet(answer?.prefill || guess, { unknownBarcode: Boolean(code), unclear: true, dontKnow: why === 'unknown' });
      mounted('[data-textroute-input]');
    }

    function keepLateWords(answer, { cents, code, rowId, thumb }) {
      if (code) store.rememberName(code, answer.label);
      if (!usableVerdict(answer.verdict)) return;
      const gtin = answer.identity?.barcode ?? code ?? null;
      const snap = answerSnapshot(answer.verdict, { key: gtin ?? `name:${answer.label}`, name: answer.label, typedCents: null });
      if (!snap) return;
      const askingCents = snap.askingCents ?? cents ?? undefined;
      if (rowId) store.patchHistory(rowId, { result: snap, query: { askingCents, text: answer.label } });
      else store.recordVerdict(snap, { text: answer.label, askingCents, thumb, ...(gtin ? { gtin } : {}), answered: true });
    }

    function openManualSearch() {
      if (cam.dataset.state !== 'idle') return;
      dropHeld();
      setState('texting');
      typedSearchPending = true;
      manualSearch = true;
      slot.innerHTML = textRouteSheet();
      mounted('[data-textroute-input]');
    }

    /**
     * Whether the eye is decoding frames: at idle, always. A sheet, a pad or an
     * answer on screen means nobody is aiming, and the decode is the heaviest
     * thing the loop does, so it stands down while a scan is under way (item
     * 16's "never slowing the scan" holds for this too). The shutter's photo
     * scan is not a decode either, so it stands down for that as well.
     */
    function syncDecoding() {
      const idle = !cam.dataset.state || cam.dataset.state === 'idle';
      eye?.setBarcodeMode?.(idle);
    }

    /** The barcode button is always there; it lights (`is-ready`) exactly when the vote has a winner, at idle. */
    function stopBarcodeLook() {
      clearInterval(barcodeLook);
      barcodeLook = null;
      stopWords();
      for (const btn of [root.querySelector('.scan-code-btn'), root.querySelector('.scan-text-btn')]) {
        btn?.classList.remove('is-looking');
        btn?.removeAttribute('aria-busy');
      }
    }

    function paintBarcodeButton() {
      const btn = root.querySelector('.scan-code-btn');
      if (!btn) return;
      const idle = !cam.dataset.state || cam.dataset.state === 'idle';
      btn.classList.toggle('is-ready', idle && Boolean(barcodeReady || (held && !held.closed)));
    }

    /**
     * The eye's vote settled on a code, or lost it. Never sends anything by
     * itself. `barcode_button_shown` keeps its name because the watcher and the
     * analytics already read it; it now means the button lit up, not appeared.
     */
    function onBarcodeReady(ready) {
      if (dead) return;
      const was = Boolean(barcodeReady);
      barcodeReady = ready;
      paintBarcodeButton();
      if (ready && !was) track('barcode_button_shown', { format: ready.format, frames: ready.frames });
    }

    /**
     * The barcode button pressed with no code settled to send. The old button
     * only appeared once there was one, so this press had no precedent; the
     * honest answer is the coaching line that says what to do, on the docked
     * face where every other measured line already lands, and then the aim hint
     * back. A measured line already on screen ("Barcode. Hold it there.", "Aim a
     * little left") is about this very frame and names a better next step than a
     * general one, so it is said again, visibly, instead of being talked over.
     */
    function sayNoBarcode() {
      if (!FLAGS.photoId && packTextReader()) {
        track('coaching_line_shown', { key: 'no_barcode' });
        sayMiss(frameFault(video) ?? 'nothing_read');
        return;
      }
      clearTimeout(scanPressTimer);
      if (coachKey) {
        dockSay('asking', COACH_LINES[coachKey], {}, 'nudge-arrive');
        return;
      }
      clearTimeout(hintTimer);
      track('coaching_line_shown', { key: 'no_barcode' });
      // With the photo route off there is no other way in, so the line names
      // the one there is (docs/mvp-plan.md: "Point me at the barcode").
      dockSay('asking', FLAGS.photoId ? 'cam_no_barcode' : 'cam_point_barcode', {}, 'nudge-arrive');
      // @budget reactive: it answers the shopper's own press of the scan control, so it is not an interruption.
      scanPressTimer = setTimeout(() => {
        if (dead || cam.dataset.state !== 'idle' || coachKey) return;
        showAimHint();
        armHintEscalation();
      }, 3500);
    }

    /**
     * The state, and with it whether the bottom bar is reachable at all.
     *
     * The bar slides away on `result` and `choosing` and is covered by the
     * sheet on `asking` and `texting`. In all four it was still in the tab
     * order: Tab out of the verdict sheet landed on three invisible buttons
     * (Saved, the shutter, You) with the focus ring drawn where nothing is,
     * and a stray Tab-and-Enter during price entry navigated away to Saved
     * mid-scan. Measured with elementFromPoint on the running app: during
     * `asking` the shutter's own centre returns no element at all, and all
     * three still took `focus()`.
     *
     * `inert` and not `visibility: hidden`, for two reasons. It leaves
     * `visibility` alone, so camera.css's slide-out animates exactly as it did
     * -- hiding it outright would make the bar vanish instead of slide, and
     * delaying the hide to the end of the slide is precisely what does not
     * work: both `visibility 0s linear var(--t-rise)` and
     * `visibility var(--t-rise) linear` were tried on the running app and left
     * the bar computing `visible`, with the shutter still focusable, four
     * seconds after the verdict landed. And `inert` is the primitive that
     * actually says the thing: this subtree is not interactive right now, in
     * the tab order and in the accessibility tree together.
     */
    /*
     * D-242: a sheet up (the search, the pad, a verdict, the candidates) owns one
     * history entry, so the phone's back closes it and stays on the camera. The
     * router pushes one entry for the whole stack and runs `reset` on back; the
     * return to idle pops the entry again, a microtask later so a reset that goes
     * straight on to another sheet (the type-it route off a verdict) keeps it.
     * `ctx.sheet` is absent when a test renders this screen without the router.
     */
    let sheetPopQueued = false;
    function syncSheetHistory(next, sheetUp) {
      if (!ctx.sheet) return;
      if (sheetUp) {
        ctx.sheet.open(() => { if (!dead) reset(); });
        return;
      }
      if (next !== 'idle' || sheetPopQueued) return;
      sheetPopQueued = true;
      queueMicrotask(() => {
        sheetPopQueued = false;
        if (!dead && cam.dataset.state === 'idle') ctx.sheet.close();
      });
    }

    function setState(next) {
      if (cam.dataset.state !== next) stateEnteredAt = Date.now();
      cam.dataset.state = next;
      if (next !== 'asking') stopTagWatch();
      syncBars();
      const sheetUp = next === 'result' || next === 'choosing' || next === 'asking' || next === 'texting';
      if (camBar) camBar.inert = sheetUp;
      syncSheetHistory(next, sheetUp);
      /*
       * The alternate-object buttons the eye draws are hidden by opacity while
       * a sheet is up (camera.css, `.frame-marks`), which hides them from the
       * pointer and not from the keyboard: they stayed real buttons with an
       * accessible name, Tab landed on them, the ring drew over nothing, and
       * pressing one did nothing because the click handler returns early off
       * `idle`. The same defect the cam-bar `inert` line above was written to
       * remove, in the one place it did not reach. `inert` covers both.
       */
      const marks = root.querySelector('.frame-marks');
      if (marks) marks.inert = next !== 'idle';
      paintBarcodeButton();
      syncDecoding();
      parkDockedFace(FACE_HIDDEN_IN.has(next));
      // Pick one of 3 listens only at idle; a sheet up means nobody is aiming.
      textMatch?.setActive(next === 'idle');
    }

    /**
     * A scan started and never finished: task item 4's `scan_abandoned`. Read
     * `cam.dataset.state` rather than keeping a separate flag, because that
     * field is already the one thing every exit path (`reset`, this screen's
     * own teardown, backgrounding) can look at without threading a second
     * piece of state through all of them.
     *
     * `idle` AND `result` ARE BOTH EXCLUDED. `idle` is a finished or
     * never-started scan; `result` is the one non-idle state that already
     * carries an answer -- the identify verdict is on screen -- so closing it
     * (the done button, or `reset`'s other callers) is a finished scan, not
     * an abandoned one. Task item 4 asks for "mid-scan without an
     * answer/action", and by `result` the answer has already arrived.
     * Everything else (`framing`, `reading`, `choosing`, `asking`,
     * `texting`) is a scan with no answer yet -- the `reason` says which door
     * it left through.
     */
    function trackScanAbandonedIfMidScan(reason) {
      const state = cam.dataset.state;
      if (!state || state === 'idle' || state === 'result') return;
      track('scan_abandoned', { state, reason, msElapsed: Date.now() - stateEnteredAt });
    }

    /**
     * D-017. The docked face fades to `opacity: 0` in five of the camera's
     * states but stays mounted, so whatever it was last told to do keeps
     * running. Measured at the price pad: three `think-dots` circles on a
     * 900ms infinite loop, repainting for the whole interaction, none of it
     * visible. A phone held up in an aisle pays for that.
     *
     * Opacity is not a kill switch, so the fix is the one primitive that is:
     * `data-anim="none"`, which `face.css` answers with `animation: none
     * !important` on the face and every group inside it. setTorch already
     * writes exactly this attribute for the same reason (stillness the CSS has
     * to honour), and `animateFace` cannot be used because 'none' is not one of
     * the thirteen names it accepts.
     *
     * Written and cleared here rather than only written, because `dockSay`'s
     * sentinel clear only fires when something speaks. Coming back to the
     * viewfinder from a verdict does not always speak, and a docked face left
     * parked would sit still for the rest of the session.
     */
    function parkDockedFace(park) {
      if (!camShinEl) return;
      const f = camShinEl.querySelector('.face');
      if (!f) return;
      if (park) f.dataset.anim = 'none';
      else if (f.dataset.anim === 'none') f.dataset.anim = '';
    }

    /**
     * Row: second visit, useful and appealing. If the store has a past scan,
     * Pexi's first bubble on this camera is a callback to it, not the aim
     * hint. Facts arrive already formatted; the verdict word reuses `wordFor`
     * so a returning "good"/"about right"/"walk away" reads in the same words
     * the verdict itself used.
     */
    function lastScanFacts() {
      const history = store.get().history;
      if (!history.length) return null;
      const h = history[0];
      const label = h.result?.identity?.label ?? h.query?.text ?? t('cam_that_item');
      const sellerName = h.result ? sellerOf(h.result) : null;
      const centsRaw = h.query?.askingCents ?? (h.result?.kind === 'verdict' ? h.result.askingCents : undefined);
      /* N01: a bell answer is read through the one snapshot reader, so the line
         says the word the sheet said. "Refused" is only for a row that holds
         no answer at all, never for an answered scan. */
      const snap = answerOf(h);
      const word = snap
        ? answerWord(snap)
        : h.result?.kind === 'verdict'
          ? wordFor(h.result.tier)
          : h.result?.kind === 'gemini' ? geminiWordFor(h) : t('cam_refused_word');
      return {
        item: cleanName(snap?.label || label),
        seller: sellerName || '',
        asking: typeof centsRaw === 'number' ? money(centsRaw) : '',
        word,
      };
    }

    /**
     * A saved item to greet a returning shopper with: its name and the usual price it was saved with, a different one each
     * day when there are several. The price is the saved one, never looked up again and never called a drop (RULINGS, "Sharing,
     * notifications and attitude"). Null when nothing saved has a usual price; the last scan is said instead.
     */
    function savedReturnFacts() {
      const priced = store.get().watchlist
        .map((w) => ({ w, usual: typeof w.usualCents === 'number' ? w.usualCents : w.answer?.centreCents }))
        .filter(({ w, usual }) => w.label && typeof usual === 'number' && usual > 0);
      if (!priced.length) return null;
      const now = new Date();
      const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
      const { w, usual } = priced[day % priced.length];
      return { item: cleanName(w.label), usual: money(usual, w.answer?.currency) };
    }

    /** The saved greeting, with one tap to Saved under it; `dockSay` takes the button away with the line. */
    function sayWithSavedButton(saved) {
      dockSay('idle', 'cam_saved_return', saved, 'idle-breath');
      camShin?.insertAdjacentHTML('beforeend', `<button type="button" class="pill solid cam-shin-act" data-act="watchlist" data-saved-return>${escapeHtml(t('saved_return_see'))}</button>`);
    }

    /**
     * Every update to the docked face's bubble goes through this rather than
     * calling updateShinSay directly. setTorch (below) is the one place
     * camera.js deliberately marks the mounted face `data-anim="none"`, for
     * the torch acknowledgement's stillness; morphFace's own rowSized gate
     * reads that same attribute to mean "this is a permanent face-row, never
     * animate again". Anything that moves the docked face on from that line
     * clears the sentinel first, or the docked face would freeze static for
     * the rest of the session.
     */
    function dockSay(state, key, facts, anim) {
      if (!camShinEl) return;
      camShin?.querySelector('[data-saved-return]')?.remove(); // it belongs to the greeting alone
      const f = camShinEl.querySelector('.face');
      if (f && f.dataset.anim === 'none') f.dataset.anim = '';
      updateShinSay(camShinEl, state, key, facts, anim);
    }

    /** Whichever of the two idle lines is current: the plain hint, or the
        one-time escalation past four seconds of nothing detected. */
    function showAimHint(anim) {
      if (!camShinEl) return;
      // A measured line is on screen. It is about this frame, it names a thing
      // to do, and the generic hint would be talking over it.
      if (coachKey) return;
      if (hintEscalated) dockSay('asking', FLAGS.photoId ? 'hint_escalated' : packTextReader() ? 'hint_escalated_words' : 'hint_escalated_barcode', {}, anim ?? 'nudge-arrive');
      else dockSay('idle', aimLine(), {}, anim);
      /* 2026-11-14: until a first barcode has been read on this phone, one line over the feed says where Pexi is strongest. */
      if (!firstTipShown && firstRunTipPending() && !earlyAccessOpen()) {
        firstTipShown = true;
        showScanNote(t(packTextReader() ? 'note_first_tip_words' : 'note_first_tip'), 9000);
      }
    }

    /*
     * Row 9, unprompted, once per camera session: four seconds live with
     * nothing detected escalates the hint's face and line. Cleared the
     * instant a scan starts (that is a detection); never re-armed once it
     * has fired, even across a reset back to idle. Only starts once the
     * plain aim hint is actually showing, i.e. after the second-visit
     * callback (if any) has already had its own six seconds.
     */
    function armHintEscalation() {
      clearTimeout(hintTimer);
      pendingEscalation = null;
      if (hintEscalated) return;
      // @budget counted: unprompted, so the budget is asked first and spent after the line is shown.
      hintTimer = setTimeout(function escalate() {
        if (dead || held || hintEscalated || coachKey || cam.dataset.state !== 'idle') return;
        // A code is in view and outlined: nothing is missing, so the "no barcode" line waits and looks again.
        if (codesInView > 0) {
          hintTimer = setTimeout(escalate, 2000);
          return;
        }
        // D-236: a torch acknowledgement is on screen. It is the answer to the shopper own tap and holds its
        // full time, so this waits behind it and runs again the moment it ends, or is skipped if the camera has moved on.
        if (torchAckActive) {
          pendingEscalation = escalate;
          return;
        }
        /* One of the two unprompted sources AVATAR.md section 3 allows, and
           the budget is asked before it speaks rather than after. If the
           answer is no it is dropped, never queued: the moment an unprompted
           line was for does not come back, and a line that arrives late is a
           worse interruption than the one that was skipped. */
        if (!store.canInterrupt()) return;
        hintEscalated = true;
        showAimHint('nudge-arrive');
        store.recordInterruption();
      }, 4000);
    }

    /** D-236: the torch acknowledgement ran its time. A waiting escalation speaks now; if it declines, the aim hint returns. */
    function endTorchAck() {
      torchAckActive = false;
      const waiting = pendingEscalation;
      pendingEscalation = null;
      if (dead || cam.dataset.state !== 'idle') return;
      if (waiting) waiting();
      if (waiting && hintEscalated) return;
      showAimHint();
    }

    /**
     * What the docked face opens with once the camera has resolved (granted,
     * denied, or drawn): the second-visit callback for one appearance if the
     * store has history, otherwise straight to the aim hint. The callback
     * gives way to the aim hint after six seconds or on the first shutter
     * press, whichever comes first (`shoot()` clears `hintTimer` itself).
     */
    function showInitialIdleContent() {
      if (!camShinEl || dead) return;
      /* Item 9: a denied camera permission gets its own one-time line, ahead
         of the second-visit callback and the aim hint, the same shape both of
         those already use (fire once, then fall to the aim hint after six
         seconds or the first shutter press). */
      if (cameraDenied) {
        cameraDenied = false;
        dockSay('idle', 'cam_camera_denied', {}, 'idle-breath');
        clearTimeout(hintTimer);
        // @budget resting: it falls back to the aim hint, the resting line of a screen the shopper opened.
        hintTimer = setTimeout(() => {
          if (dead || cam.dataset.state !== 'idle') return;
          showAimHint();
          armHintEscalation();
        }, 6000);
        return;
      }
      /* The other unprompted source. Same rule: ask first, and fall through
         to the aim hint (which is not unprompted, it is the resting state of
         a screen the user opened) if the budget is spent. */
      const greet = !secondVisitShown && store.canInterrupt();
      const saved = greet ? savedReturnFacts() : null;
      const facts = saved ?? (greet ? lastScanFacts() : null);
      if (facts) {
        secondVisitShown = true;
        if (saved) sayWithSavedButton(saved);
        else dockSay('idle', 'cam_second_visit', facts, 'idle-breath');
        store.recordInterruption();
        clearTimeout(hintTimer);
        // @budget resting: it falls back to the aim hint, the resting line of a screen the shopper opened.
        hintTimer = setTimeout(() => {
          if (dead || cam.dataset.state !== 'idle') return;
          showAimHint();
          armHintEscalation();
        }, 6000);
      } else {
        showAimHint();
        armHintEscalation();
      }
    }

    // The line shown while camera permission is being asked, swapped out for
    // the real idle content the instant it resolves either way. Until
    // 2026-11-25 this was a privacy line (Row 14, D-265); what is sent now
    // lives only in the Terms, Privacy and Data document (Jamin: one place),
    // so the camera says how to scan instead.
    if (camShin) {
      camShin.innerHTML = shinSay('idle', aimLine(), {}, { size: 64 });
      camShinEl = camShin.querySelector('.shin-say');
      if (firstRunTipPending()) camShin.insertAdjacentHTML('beforeend', tryOneButton());
    }

    /* Chrome, not a face (AVATAR.md row 10): the visibly lit scene is the
       torch's own feedback (OLMA audit row 90), the icon just says which
       state it is in. The docked face gets one short acknowledgement line,
       then returns to whatever hint it was already showing. */
    /*
     * The torch button asks the camera hardware first and reflects what
     * actually happened, rather than lighting the icon and hoping. A phone with
     * no torch is common and is not a failure the user hears about: the icon
     * simply does not latch. When the eye is not running, the old behaviour
     * stands, because the drawn shelf has a torch state too.
     */
    function requestTorch(on) {
      if (eye?.live) {
        eye.setTorch(on).then((worked) => {
          if (dead || worked) return;
          setTorch(false);
          // Said once, plainly: a button that does nothing and says nothing
          // reads as a broken app (Jamin, 2026-10-10, "the flash system is
          // broken"). Only for a tap that turns it ON; a phone that cannot
          // light a torch cannot be asked to put one out either.
          if (on) noTorchLine();
        });
        return;
      }
      // The eye did not start but the plain camera did: its own track carries
      // the torch, so the button reaches the hardware here too.
      const plain = stream?.getVideoTracks?.()[0];
      if (plain) {
        applyPlainTorch(plain, on).then((worked) => {
          if (dead) return;
          setTorch(worked ? on : false);
          if (on && !worked) noTorchLine();
        });
        return;
      }
      // Still starting (no eye and no stream yet) or the drawn shelf. The icon
      // states the wish; `wantTorchOnStart` below carries it to the hardware
      // the moment a real camera exists, so the icon never sits lit over a
      // dark LED.
      setTorch(on);
    }

    /**
     * The plain (no eye) camera's torch. Same rule as the eye's: the track's
     * capabilities say whether there is a torch, because `applyConstraints`
     * resolves on a phone without one and would answer "worked".
     */
    async function applyPlainTorch(track, on) {
      const caps = typeof track.getCapabilities === 'function' ? track.getCapabilities() : null;
      if (on && caps && caps.torch !== true) return false;
      try {
        await track.applyConstraints({ advanced: [{ torch: on }] });
        return true;
      } catch {
        return false;
      }
    }

    /** The shopper tapped the torch and this phone has none the page can reach. */
    function noTorchLine() {
      track('torch_unavailable', {});
      clearTimeout(torchAckTimer);
      torchAckActive = false;
      if (!camShinEl || cam.dataset.state !== 'idle') return;
      dockSay('idle', 'cam_torch_none');
      torchAckActive = true;
      // @budget reactive: it answers the shopper's own tap on the torch.
      torchAckTimer = setTimeout(endTorchAck, 2600);
    }

    /** A tap that landed before the camera existed is applied now that it does. */
    function wantTorchOnStart(applyFn) {
      if (!torchOn) return;
      applyFn().then((worked) => {
        if (dead || worked) return;
        setTorch(false);
        noTorchLine();
      });
    }

    /** A good reading arrived: the misread wait is over and the frame fallback will not fire. */
    function endMisreadWait() {
      clearTimeout(misreadTimer);
      misreadTimer = null;
      hideUnreadableOffer();
    }

    /**
     * D-232: a barcode Pexi keeps seeing and cannot read (a misread that never
     * came good, or the eye's `onUnreadable`), on a phone that does not send
     * frames. Said plainly, with typing the name offered right under it; the
     * camera stays live, so a good reading still goes the ordinary way. Never
     * quiet: the reasons are logged loudly, as every scan that ends on typing is.
     */
    function offerTypingUnreadable(code, reasons) {
      track('scan_no_name', { code, reasons });
      console.error('scan ended with no name:', { code, reasons });
      clearTimeout(hintTimer);
      dockSay('asking', 'cam_unreadable', {}, 'nudge-arrive');
      if (!camShin || camShin.querySelector('[data-act="unreadable-typeit"]')) return;
      camShin.insertAdjacentHTML('beforeend',
        `<button type="button" class="pill solid cam-shin-act" data-act="unreadable-typeit">${escapeHtml(t('cat_type_name'))}</button>`);
    }

    /** A real reading or answer: the first-visit tip, the example and the saved greeting have done their job. */
    function firstReadDone() {
      markFirstRunTipSeen();
      for (const el of camShin?.querySelectorAll('[data-act="try-one"], [data-saved-return]') ?? []) el.remove();
    }

    /** The typing offer goes when a reading arrives or the screen moves on. */
    function hideUnreadableOffer() {
      camShin?.querySelector('[data-act="unreadable-typeit"]')?.remove();
    }

    /**
     * A reading whose check digit failed (RULINGS.md "A scan never ends with no
     * result": "A barcode reading that fails its check digit is a misread, not a
     * missing product: the camera keeps scanning for a good reading instead of
     * saying 'not found'"). Nothing is looked up and no sheet is drawn: the
     * screen stays on the live camera and says it is reading again, and a good
     * reading inside MISREAD_FALLBACK_MS goes the ordinary way (the read handlers
     * end the wait). When none comes, the frame is read off the pack by
     * Claude (`identifyPack` with the misread digits), on a developer's phone
     * only (the Developer switch, 2026-10-10). A shopper, or a developer with no
     * frame to send, is offered typing the name, and that is said loudly.
     */
    function onMisread(read) {
      if (dead || cam.dataset.state !== 'idle' || barcodeInFlight) return;
      dockSay('asking', 'cam_misread_hold', {}, 'nudge-arrive');
      if (misreadTimer) return; // already waiting on this run of misreads
      const misread = read.value;
      // @budget reactive: it answers a reading the shopper pointed the camera at.
      misreadTimer = setTimeout(() => {
        misreadTimer = null;
        if (dead || cam.dataset.state !== 'idle' || barcodeInFlight) return;
        if (!packReadOn()) {
          offerTypingUnreadable(misread, ['misread', 'pack_read_developer_only']);
          return;
        }
        const frame = captureFrame(video, cam.dataset.camera === 'live');
        if (!frame) {
          track('scan_no_name', { code: misread, reasons: ['misread', 'no_frame'] });
          console.error('scan ended with no name:', { code: misread, reasons: ['misread', 'no_frame'] });
          askNameForUnknownBarcode(null, null);
          return;
        }
        track('misread_frame_sent', { code: misread });
        barcodeInFlight = true;
        scanBarcode = misread;
        scanThumb = captureThumb(video, cam.dataset.camera === 'live');
        scanFrame = frame;
        misreadFrame = frame;
        askPriceFirst({ kind: 'pack', code: misread, frame });
      }, MISREAD_FALLBACK_MS);
    }

    /** A read the shopper asked for (the scan control or a tap on an outline): checked, then scanned. */
    function takeRead(read) {
      if (dead || cam.dataset.state !== 'idle') return;
      /* RULINGS.md "A scan never ends with no result": a reading whose check digit
         fails is a misread, never looked up and never "not found". The camera keeps
         reading for a good one (`onMisread`). */
      if (!hasValidCheckDigit(read.value)) {
        track('barcode_bad_check_digit', { value: read.value, format: read.format, frames: read.frames ?? 0 });
        onMisread(read);
        return;
      }
      endMisreadWait();
      onBarcode(read);
    }

    /*
     * A barcode ends the guessing. It arrives without a shutter press, so the
     * screen jumps straight from idle to the working state with an identity
     * already in hand and no candidate list to choose from: there is nothing to
     * choose between when the package told us what it is.
     */
    async function onBarcode(read) {
      // Decision 15, the other half: raised before anything else so a photo
      // capture landing in the same window defers to the code. `reset()`
      // lowers it again on the way back to idle.
      const openNow = padOnScan;
      padOnScan = false;
      wordsFor = null;
      // The same code again, while its answer is held: the shopper wants to type the price.
      if (held && !held.priced && held.code === read.value) { openHeldPad(); return; }
      barcodeInFlight = true;
      scanBarcode = read.value;
      firstReadDone();
      clearTimeout(hintTimer);
      missLine = null;
      clearTimeout(scanPressTimer);
      stopBarcodeLook();
      clearTimeout(torchAckTimer);
      torchAckActive = false;
      pendingEscalation = null;
      coachKey = null;
      scanThumb = captureThumb(video, cam.dataset.camera === 'live');
      // The pack read is developer-only (2026-10-10): with the Developer switch off no frame is even taken.
      scanFrame = packReadOn() ? captureFrame(video, cam.dataset.camera === 'live') : null;
      // R-4: the frame is frozen now, so this is the one moment the capture
      // haptic may fire (never while the viewfinder is still searching).
      captureHaptic();
      /* The scan goes out NOW, with no price (the receipt design, 2026-12-20): the shopper sees what a good price is
         before typing one. The price follows the scan later (`submitHeld`, `fileShelfPrice`). */
      const mine = beginHeld(read.value);
      mine.wantsPad = openNow;
      // Read now, while the package is still in front of the camera; dropped as soon as the barcode is known.
      stopPackWords();
      const around = store.nameOfCode(read.value) ? null : readWords({ codeKnown: true, maxMs: PACK_WORDS_MS });
      packWords = around && { code: read.value, ...around };
      const holdGen = gen;
      // R-36: ask what this barcode is while the capture hold runs.
      nameCapturedCode(read.value);
      // D-147, Jamin's ruling 2026-09-23: "Fix the barcode full photo." This
      // used to call beginShutter unconditionally, the one call on this
      // screen with no FLAGS.photoId guard and no consent read, so a barcode
      // scan uploaded a full frame to /api/shutter/frame even with photo
      // consent OFF -- exactly what flags.js promises never happens with
      // photoId off. Gated the same two ways shoot() and the shelf stream
      // already are: the flag and the shopper's own photo consent both have
      // to be on, not just one of them, so with the MVP flags (photoId off)
      // a barcode read never sends a photo.
      if (FLAGS.photoId && store.consent().photos === true) ctx.api.beginShutter?.(video);
      track('barcode_read', {
        value: read.value,
        format: read.format,
        frames: read.frames,
        msSinceCameraStart: cameraStartedAt === null ? null : Date.now() - cameraStartedAt,
      });
      // R-4: the highlight stays on the code for CAPTURE_HOLD_MS, so the shopper sees what was read.
      await new Promise((resolve) => { setTimeout(resolve, CAPTURE_HOLD_MS); });
      if (dead || holdGen !== gen || held !== mine) return;
      const mineName = captureName?.code === read.value ? captureName : null;
      if (!openNow) {
        // The camera stays live under the pill, so another code can be tapped.
        barcodeInFlight = false;
        void mineName?.done?.then(() => { if (!dead && held === mine) heedPreview(mine, mineName.preview); });
        return;
      }
      /* 2026-11-14 (RULINGS "The shopper learns Pexi does not know a product before typing a price"): the name
         preview, about half a second, says what Pexi knows before the pad opens. Waited for briefly; a slow or
         failed preview leaves the pad as it was (the digits, named in place if the answer arrives). */
      if (mineName?.done) {
        await Promise.race([mineName.done, new Promise((resolve) => { setTimeout(resolve, PREVIEW_WAIT_MS); })]);
        if (dead || holdGen !== gen || held !== mine) return;
      }
      if (mineName && heedPreview(mine, mineName.preview)) return;
      openHeldPad();
      // The preview was slower than the wait: said as soon as it is known, while no price has been typed yet.
      void mineName?.done?.then(() => {
        if (!dead && held === mine && !mine.priced && cam.dataset.state === 'asking') heedPreview(mine, mineName.preview);
      });
    }

    /** What the name preview said. True when it ended the scan: a code Pexi does not know asks its name at once. */
    function heedPreview(mine, preview) {
      const tip = preview.missed === null ? false : sessionMisses.record(preview.missed);
      if (tip) showScanNote(t('note_strongest'));
      /* Not in the catalogue: said now, before any price. A name this shopper already gave the code answers by it
         (askNameForUnknownBarcode), so that is left to the scan's own answer. */
      if (!preview.unknown || mine.answer?.identity || mine.item || padBuffer || scanFrame || store.nameOfCode(mine.code)) return false;
      dropHeld();
      askNameForUnknownBarcode(null, mine.code, { fresh: true });
      return true;
    }

    /** Sends one barcode with no price and holds its answer. */
    function beginHeld(code, name = null) {
      gen += 1; // whatever scan was still out is over
      scanShelfCents = null;
      padBuffer = '';
      shelfFiledFor = null;
      const mine = { code, name, thumb: scanThumb, ready: false, answer: null, item: null, facts: { kind: 'out' }, rowId: null, scanId: null, priced: false, cents: null };
      held = mine;
      ctx.api.setScanIntent?.({ mode: effectiveAlt(null) });
      paintHeld();
      void resolveBarcode(code, null, mine);
      return mine;
    }

    function dropHeld() {
      held = null;
      paintHeld();
    }

    function paintHeld() {
      const el = cam.querySelector('.cam-held');
      const on = held !== null && !held.priced && !held.failed;
      if (on) cam.setAttribute('data-held', held.facts.kind);
      else cam.removeAttribute('data-held');
      if (el) el.innerHTML = on ? heldPillHtml(held) : '';
      paintBarcodeButton();
    }

    /** Closing the pad while its answer is still good goes back to the live camera with the pill up. */
    function closePadOverHeld() {
      if (dead || !held || held.priced || held.failed || cam.dataset.state !== 'asking' || padItem?.pendingScan?.code !== held.code) return false;
      held.closed = true;
      slot.innerHTML = '';
      padItem = null;
      barcodeInFlight = false;
      setState('idle');
      root.querySelector('.scan-code-btn')?.focus({ preventScroll: true });
      return true;
    }

    function openHeldPad() {
      if (!held) return;
      const named = captureName?.code === held.code && captureName.label;
      askPriceFirst({ kind: 'barcode', code: held.code, label: named ? null : held.name });
    }

    /** The answer landed and no price has been confirmed: it is written to Past scans, and the pill or the open pad says it. */
    function landHeld(mine, { answer = null, item = null }) {
      mine.ready = true;
      mine.answer = answer;
      mine.item = item;
      mine.facts = heldFacts(answer);
      mine.scanId = Number.isInteger(answer?.scanId) ? answer.scanId : lastScanId;
      mine.name = catalogueName(answer) || (item?.text ?? '') || mine.name || store.nameOfCode(mine.code) || null;
      if (answer) recordHeld(mine, answer);
      paintHeld();
      if (cam.dataset.state !== 'asking' || padItem?.pendingScan?.code !== mine.code) return;
      const cap = slot.querySelector('.padsheet .itemname');
      if (mine.name && padItem.text === mine.code) {
        padItem.text = mine.name;
        if (cap) cap.innerHTML = padCaptionHtml(padItem);
      }
      paintPadLive();
    }

    /** One row in Past scans per answered scan; a price typed after it changes that row (`rowId`), never adds one. */
    function recordHeld(mine, answer) {
      if (mine.rowId) return;
      const name = catalogueName(answer);
      const code = answer.identity?.barcode ?? answer.barcode ?? mine.code;
      const snap = usableVerdict(answer.verdict)
        ? answerSnapshot(answer.verdict, { key: code, name, typedCents: null })
        : answer.identity && usableRange(answer.range)
          ? rangeAnswerSnapshot(answer.range, { key: code, name, shelfCents: null, scanId: Number.isInteger(answer.scanId) ? answer.scanId : null, code })
          : null;
      if (!snap) return;
      mine.rowId = store.recordVerdict(snap, { text: name, thumb: mine.thumb, gtin: code, answered: true });
    }

    /** The pad was confirmed or skipped for the held scan. */
    function submitHeld(code) {
      const mine = held;
      if (!mine || mine.failed || mine.code !== code) { void resolveBarcode(code, scanShelfCents); return; }
      if (!mine.ready) {
        // Still out: the price waits with it, and `resolveBarcode` draws the verdict when it lands.
        mine.priced = true;
        mine.cents = scanShelfCents;
        paintHeld();
        slot.innerHTML = '';
        dockSay('thinking', FLAGS.photoId ? 'reading' : 'reading_barcode', {}, 'think-dots');
        setState('framing');
        return;
      }
      dropHeld();
      gen += 1;
      lastScanId = mine.scanId;
      scanThumb = mine.thumb;
      if (mine.answer) {
        fileShelfPrice(mine.answer);
        showCatalogue(mine.answer, scanShelfCents, { rowId: mine.rowId });
      } else {
        proceed({ ...mine.item, scannedGtin: mine.code }, scanShelfCents ?? undefined);
      }
    }

    /**
     * The pad, opened at scan time with nothing identified yet. The item on it
     * is only a caption (the digits, or "what you photographed"); the scan
     * request itself waits on the pad so the price can ride in it.
     */
    function askPriceFirst(pending) {
      // A picked or tapped product is sent while the price is typed, so the pad can say what a good price is.
      if (pending.kind !== 'barcode') dropHeld();
      else if (!held || held.priced || held.code !== pending.code) beginHeld(pending.code, pending.label ?? null);
      scanShelfCents = null;
      /* The name is known before the price: ask the catalogue now, so the "which one" list is ready
         when the price is confirmed instead of starting then (~365 ms on the PC, more on a phone). */
      typedAhead = pending.kind === 'text'
        ? { text: pending.text, promise: Promise.resolve().then(() => ctx.api.search({ text: pending.text, limit: PICK_FETCH })).catch(() => null) }
        : null;
      /* R-36: a barcode pad names the item when it can. `pending.label` is a name
         already in hand (a suggestion or a pick); otherwise the lookup started at
         capture (`nameCapturedCode`) may have answered by now. Neither: the digits,
         and the lookup repaints the caption if it answers while the pad is up. */
      const known = pending.kind === 'barcode' && !pending.label && captureName?.code === pending.code && captureName.label ? captureName : null;
      const label = pending.kind === 'barcode' ? (pending.label ?? known?.label ?? null) : null;
      openPad({
        id: null,
        text: pending.kind === 'barcode' ? (label ?? pending.code) : pending.kind === 'text' ? pending.text : t('cam_what_you_photographed'),
        category: null,
        gtin: pending.kind === 'barcode' ? pending.code : null,
        notThisQuery: label ? (pending.query ?? known?.query ?? null) : null,
        pendingScan: pending,
        /* The preview said Pexi knows the product and holds no price for it: the pad says what a price here does. */
      });
    }

    /**
     * R-36: what the barcode being read is called, asked the moment it is read,
     * in step with the capture hold, so the pad rises already saying "Kraft Dinner
     * Original 225 g" instead of 13 digits and a wrong item costs one tap, not a
     * typed price. `preview` asks the server for the name only: no scan row, no
     * free-scan counted, no price range asked of the model (the priced request
     * after the pad is the scan).
     *
     * FAILURE IS LOUD AND NEVER BLOCKS. A lookup that cannot be had (offline, 5xx,
     * the weekly limit) leaves the digits on the pad, records `capture_lookup_failed`
     * and logs it; the pad works as it always did and the real scan after it still
     * answers. An identity that arrives WITHOUT a name is a server fault that would
     * otherwise print digits or "undefined" as the item, so it throws.
     */
    /**
     * A short line over the live feed, under the top band, that goes by itself: the things said around
     * a scan that are not part of its answer (a price saved, where Pexi is strongest). Never a sheet.
     */
    /* 2026-11-15, Aurik: the early access banner, under the top band until Got it (early-access.js).
       The first-run tip waits while it is open, since both sit in the same place. */
    function earlyAccessOpen() { return !!cam.querySelector('.ea-banner'); }
    function showEarlyAccess() {
      if (earlyAccessOpen()) return;
      cam.querySelector('.scan-note')?.remove();
      const el = document.createElement('div');
      el.className = 'ea-banner';
      el.setAttribute('role', 'status');
      el.innerHTML = `<p class="ea-title">${escapeHtml(t('ea_title'))}</p>
        <p class="ea-body">${escapeHtml(t('ea_body'))}</p>
        <button type="button" class="ea-ok" data-act="early-access-ok">${escapeHtml(t('ea_ok'))}</button>`;
      cam.appendChild(el);
    }
    function hideEarlyAccess() { cam.querySelector('.ea-banner')?.remove(); }
    function showScanNote(text, ms = 7000) {
      cam.querySelector('.scan-note')?.remove();
      const el = document.createElement('div');
      el.className = 'scan-note';
      el.setAttribute('role', 'status');
      el.textContent = text;
      cam.appendChild(el);
      /* 2026-12-08: on a short screen (568 tall: a small Android after its two bars) the three-line
         first tip lay across the scan frame's top corners. While a note is up its bottom edge is the
         top of the free space the frame centres in (camera.css --reticle-y); a tall screen is unmoved. */
      cam.style.setProperty('--note-bottom', `${Math.ceil(el.getBoundingClientRect().bottom - cam.getBoundingClientRect().top) + 8}px`);
      clearTimeout(scanNoteTimer);
      scanNoteTimer = setTimeout(() => { el.remove(); cam.style.removeProperty('--note-bottom'); }, ms);
    }
    /* 2026-11-14: a shelf price typed for this scan was saved for the next shopper (`contributed`): said
       over the feed, with this phone's running total (`pricesAdded`) so a scan with no answer still builds. */
    function noteContribution(answer) {
      if (answer?.contributed !== true) return;
      const added = Number.isInteger(answer.pricesAdded) && answer.pricesAdded > 0 ? `\n${t('note_prices_added', { n: String(answer.pricesAdded) })}` : '';
      showScanNote(`${t('note_price_saved')}${added}`);
    }
    let captureName = null;
    function nameCapturedCode(code) {
      const mine = { code, label: null, query: null, preview: { missed: null, unknown: false }, done: null };
      captureName = mine;
      /* `done` settles when the preview has answered or failed, so the pad can wait for it a moment (onBarcode). */
      mine.done = (async () => {
        let id;
        try {
          id = await ctx.api.identify({ gtin: code, preview: true });
        } catch (err) {
          track('capture_lookup_failed', { code, message: String(err?.message ?? err) });
          console.error('capture lookup failed:', err);
          return;
        }
        if (dead || captureName !== mine) return;
        mine.preview = readPreview(id);
        let named;
        try {
          named = captureNameFrom(id, code);
        } catch (err) {
          track('capture_lookup_failed', { code, message: String(err?.message ?? err) });
          setTimeout(() => { throw err; }, 0);
          return;
        }
        if (!named) return;
        if (packWords?.code === code) stopPackWords(); // somebody knows it: nothing to read
        mine.label = named.label;
        mine.query = named.query;
        if (held && held.code === code && !held.name) { held.name = named.label; paintHeld(); }
        // The pad may already be up with the digits: name it in place, and leave the buffer, the focus and the sheet alone.
        if (cam.dataset.state === 'asking' && padItem?.pendingScan?.kind === 'barcode' && padItem.pendingScan.code === code && !padItem.pendingScan.label && padItem.notThisQuery === null) {
          padItem.text = named.label;
          padItem.notThisQuery = named.query;
          const cap = slot.querySelector('.padsheet .itemname');
          if (cap) cap.innerHTML = padCaptionHtml(padItem);
        }
      })();
    }

    /**
     * The pad was confirmed (`cents`) or skipped (`null`) on a pending scan:
     * NOW the scan request goes out, carrying the price when there is one.
     */
    function submitScanPrice(cents) {
      const pending = padItem?.pendingScan;
      if (!pending) return;
      scanShelfCents = typeof cents === 'number' && cents > 0 ? cents : null;
      /*
       * WHAT THIS SCAN IS FOR, sent with every call it makes (api.js
       * `setScanIntent`). `mode` is the user's own pick on the pad (row 25),
       * or validation (2026-11-14), typed price or not.
       * `hint` is W30's Price Tag hint, sent with every shutter photo (the
       * camera button is the only photo route): the picture is a shelf tag, so
       * Gemini reads the tag's name and price. Cleared by `reset()`.
       */
      const altMode = effectiveAlt(scanShelfCents);
      ctx.api.setScanIntent?.({
        mode: altMode,
        ...(pending.kind === 'photo' ? { hint: 'price_tag' } : {}),
      });
      track('scan_price_at_scan', { typed: scanShelfCents !== null, kind: pending.kind, mode: altMode });
      if (pending.kind === 'barcode') submitHeld(pending.code);
      else if (pending.kind === 'pack') void resolveBarcode(pending.code, scanShelfCents);
      else if (pending.kind === 'text') void runTypedSearch(pending.text, scanShelfCents, true);
      else void resolvePhoto(pending.crop, scanShelfCents);
    }

    /** The barcode's identification and answer, once the price question is settled. */
    async function resolveBarcode(code, cents, mine = null) {
      if (!mine) dropHeld();
      const myGen = mine ? gen : ++gen;
      /* A held scan is over when another replaces it, not when some other request starts. */
      const gone = () => dead || (mine ? held !== mine : myGen !== gen);
      if (!mine) {
        slot.innerHTML = '';
        dockSay('thinking', FLAGS.photoId ? 'reading' : 'reading_barcode', {}, 'think-dots');
        setState('framing');
      }

      /*
       * The real catalogue, 5.18 million products, asked directly. This costs
       * about 2 ms and nothing else in the app is allowed to slow it down: it
       * is the unlimited free path, and on a packaged grocery item it settles
       * what the thing is before the shutter is ever pressed.
       */
      let found = null;
      try {
        /*
         * `value`, not `text`. A StableRead is { value, format, box, frames }
         * and has never carried a `text`; that was the name of the raw zxing
         * field, one layer down, before the GTIN was pulled out of it. Reading
         * the wrong one here cost the whole barcode path silently: undefined
         * went to identify, identify with no gtin answers 400, the throw was
         * swallowed by the catch below, and every successful scan landed on
         * "read fine, we have never seen it" while the catalogue sat there
         * holding the product. Nothing threw and nothing logged, which is why
         * it survived the commit that was meant to turn this path on.
         */
        found = await catalogueLookup(code, cents, gone);
      } catch {
        found = null;
      }
      // Cancelled (reset bumps `gen`) while the lookup was out: paint nothing. A scan that answered is still kept.
      if (gone()) {
        if (mine && found?.catalogue) recordHeld(mine, found.catalogue);
        return;
      }
      /* No price confirmed yet: an answer is held for it. Trouble, and a code nothing can name, are said at once. */
      const live = mine !== null && !mine.priced;
      if (mine?.priced) cents = mine.cents;
      if (live && found?.catalogue && !(found.catalogue.outcome === 'not_in_catalogue' && found.catalogue.offerManualEntry && !store.nameOfCode(code))) {
        landHeld(mine, { answer: found.catalogue });
        return;
      }
      if (live && found && !found.catalogue && !HELD_TROUBLE.some((k) => found[k])) {
        landHeld(mine, { item: found });
        return;
      }
      /* The pad is open: trouble never takes it away from somebody typing a price. The scan is sent again with the
         price on confirm, and says its trouble then. A code nothing knows still asks its name before the first digit
         (RULINGS "The shopper learns Pexi does not know a product before typing a price"). */
      const padUp = live && (mine.wantsPad || (cam.dataset.state === 'asking' && padItem?.pendingScan?.code === code));
      if (padUp && (padBuffer || HELD_TROUBLE.some((k) => found?.[k]))) {
        mine.failed = true;
        mine.facts = { kind: 'none' };
        paintHeld();
        paintPadLive();
        return;
      }
      if (mine) { barcodeInFlight = true; dropHeld(); }

      /*
       * Item 9: a real throttle, never shown as the offline sentence below.
       * Checked first because a rate-limited response never carries
       * `needsConnection`, `product` or `unchecked` either. Reuses the same
       * refusal painter the photo route uses for its own rate limit
       * (`showPhotoRefusal`), rather than a second sheet shape: one more
       * `.sheet.refusal` variant is one more screen-tags.js entry to keep in
       * step with docs/screen-tags.md, for a surface that reads identically
       * either way.
       */
      if (found?.rateLimited) {
        showPhotoRefusal('rate_limited', retryCountdownLine(found.retryAfterSeconds));
        startRetryCountdown(found.retryAfterSeconds);
        return;
      }

      /*
       * D-150: a model outage on the server (no usable key, timed out, down,
       * over its rate limit or spend cap) used to fall all the way through to
       * "read fine, we have never seen it" below, which told the shopper the
       * catalogue was empty on a code it may hold. Checked here, before that
       * fallthrough, the same way the photo route's own model-down reasons
       * are checked before its honest-miss line.
       */
      if (found?.modelDown) {
        showPhotoRefusal(found.modelDown, say('cam_reader_model_down'));
        return;
      }

      // The weekly free scans are used (402 scan_limit): the subscription screen.
      if (found?.scanLimit) { openPaywall(found.scanLimit); return; }

      /*
       * No connection (beta gap item 21, his word "the app will not be usable
       * offline"): say so, in one plain sentence, and stop. Nothing is named
       * and nothing is sent on to be priced. `offline-aisle.js` says why.
       */
      /* R17: a web page answered where the server's JSON should have (bot protection, a down page). "Pexi is
         busy, try again", and one retry by itself a few seconds later; a good answer resets the allowance. */
      if (found?.busy) {
        lastLookup = { code, cents, live };
        slot.innerHTML = busySheet();
        playRefusalLanding(slot);
        setState('result');
        mounted('[data-act="lookup-retry"]');
        clearTimeout(busyTimer);
        if (busyRetriesUsed < BUSY_RETRIES) {
          busyRetriesUsed += 1;
          busyTimer = setTimeout(() => {
            if (!dead && slot.querySelector('[data-busy]')) lookAgain({ code, cents, live });
          }, BUSY_RETRY_MS);
        }
        return;
      }
      busyRetriesUsed = 0;
      if (found?.serverFault) {
        lastLookup = { code, cents, live };
        slot.innerHTML = serverFaultSheet();
        playRefusalLanding(slot);
        setState('result');
        mounted('[data-act="lookup-retry"]');
        return;
      }
      if (found?.needsConnection) {
        lastLookup = { code, cents, live };
        slot.innerHTML = needsConnectionSheet();
        playRefusalLanding(slot);
        setState('result');
        mounted();
        return;
      }

      if (found?.catalogue) {
        showCatalogue(found.catalogue, cents, { fresh: live });
        return;
      }

      if (found) {
        /*
         * `scannedGtin` carries the code the package itself published, and only
         * ever from here. The price judge scores a barcode-resolved identity at
         * 0.81 and a name-resolved one at 0.64, and the grocery floor sits
         * between them, so the same product comes back as a verdict when the
         * code travels and as "not sure enough this is the right groceries" when
         * only the words do. Measured on Lay's Classic Potato Chips: with the
         * code, walk_away against $3.47 at Walmart; without it, identity_unsure
         * on the identical row.
         *
         * It is deliberately not `item.gtin`, which the typed route also sets
         * from a catalogue match on words alone. Passing that one would hand the
         * judge barcode-grade certainty for a guess, which is the same error
         * pointing the other way and the worse of the two.
         */
        // The price the shopper typed at scan time, or none (skipped, which
        // still gets the going-rate answer). Never asked a second time.
        proceed({ ...found, scannedGtin: code }, cents ?? undefined);
        return;
      }

      // Read fine, and we do not have it (D11): ask what it is called, then
      // the typed route answers. Never a screen with nowhere to go.
      track('candidates_shown', { source: 'barcode_miss', count: 0 });
      askNameForUnknownBarcode(cents, code, { fresh: live });
    }

    /** Try again after trouble: a scan whose price was never confirmed goes back to the pad, with the answer on its way. */
    function lookAgain({ code, cents, live = false }) {
      if (live) askPriceFirst({ kind: 'barcode', code });
      else void resolveBarcode(code, cents);
    }

    /**
     * An unknown or unreadable barcode (D11, RULINGS "Always answer"): the one
     * thing Pexi needs is the product's name. The shelf price already typed rides
     * on (null when skipped), the name goes through the typed route, and that
     * route ends in the bell. No "not found" screen is drawn.
     */
    function askNameForUnknownBarcode(cents, code = null, { fresh = false } = {}) {
      last = null;
      lastKeepable = null;
      scanShelfCents = typeof cents === 'number' && cents > 0 ? cents : null;
      /* N08: a barcode this shopper has already named answers by that name,
         never asked a second time. */
      const named = code ? store.nameOfCode(code) : null;
      if (named) {
        unknownCode = code;
        typedAfterPad = null;
        manualSearch = false;
        void runTypedSearch(named, scanShelfCents, true, { skipPicks: true });
        return;
      }
      if (code && packWords?.code === code) {
        const reading = packWords;
        packWords = null;
        void wordsForUnknown(reading, { cents: scanShelfCents, code, fresh });
        return;
      }
      unknownCode = code;
      /* `fresh`: asked by the name preview before any price was typed, so the price is asked after the name
         (the typed route identifies first and opens the pad), not carried in. */
      typedAfterPad = fresh ? null : { cents: scanShelfCents };
      manualSearch = false;
      typedSearchPending = true;
      setState('texting');
      slot.innerHTML = textRouteSheet('', { unknownBarcode: true, notInCatalogue: fresh });
      mounted('[data-textroute-input]');
    }

    /**
     * A barcode to something `proceed` can price, or null.
     *
     * Falls back to the hand-priced demo shelf when the catalogue is not
     * attached, so the app still demonstrates itself on a machine that does not
     * have the 3.47 GB file sitting next to it.
     */
    /** The frame of a barcode nothing named, to be read off the pack (`identifyPack`). Same answer shape as identify. */
    async function sendFrame(code, frame, shelfPriceCents) {
      track('frame_sent', { code });
      return ctx.api.identifyPack({ gtin: code, frame, shelfPriceCents });
    }

    async function catalogueLookup(code, shelfPriceCents, gone = () => false) {
      // A misread's frame is used once, by this lookup (`onMisread` set it).
      const misread = misreadFrame;
      misreadFrame = null;
      /*
       * The priced shelf first, for the same reason the typed route asks it
       * first: a product somebody has actually recorded a price for produces a
       * verdict, and a catalogue row nobody has priced produces a refusal.
       * None of the seven carries a barcode today, so this never fires yet, and
       * it is here so that the day one does, the barcode reaches the price
       * rather than walking past it.
       */
      const priced = misread ? null : catalogueItems.find((i) => i.gtin && sameCode(i.gtin, code));
      if (priced) return priced;

      /*
       * The server first, always, because it is the only one of the two that
       * can carry a category and therefore the only one that can lead to a
       * verdict. The pack is the floor under it, not a faster path around it.
       */
      let id = null;
      let serverFault = false;
      let busy = false;
      try {
        /* RULINGS.md "A scan never ends with no result": a misread goes straight to
           the frame; a good code says the frame is in hand, and when the catalogue
           and Open Food Facts both miss the server answers `frame_wanted` and the
           frame goes to be read off the pack (`sendFrame`). */
        id = misread
          ? await sendFrame(code, misread, shelfPriceCents)
          : await ctx.api.identify({ gtin: code, shelfPriceCents, canSendFrame: scanFrame !== null });
        if (id?.kind === 'catalogue' && id.outcome === 'frame_wanted') {
          // Asked only when the scan said it holds a frame; never sent without one (developer-only, 2026-10-10).
          id = scanFrame
            ? await sendFrame(code, scanFrame, shelfPriceCents)
            : { ...id, outcome: 'not_in_catalogue', offerManualEntry: true, noNameReasons: [...(id.noNameReasons ?? []), 'no_frame'] };
        }
        // The row the server just wrote for this scan. Kept whatever the
        // answer was: a refused identification is exactly the case the
        // price route below exists for.
        if (!gone() && Number.isInteger(id?.scanId)) { lastScanId = id.scanId; fileShelfPrice(id); }
        // The query the server already started a price search under. Held
        // exactly as it arrived; see `lastPriceQuery`.
        if (!gone()) { lastPriceQuery = id?.priceQuery ?? null; lastPriceMatch = id?.priceMatch ?? null; }
      } catch (err) {
        id = null;
        /* D17: a response that arrived with a 5xx status is the server's fault,
           and the shopper's network is fine. Only a request that never got a
           response (a TypeError from fetch) is "no signal". */
        serverFault = isServerFault(err);
        busy = isBusy(err);
      }

      /*
       * Item 9: a real server throttle on the barcode route, not a dead
       * connection. Before `identify()` carried its own 429/413 branch this
       * had no failure field at all, so a rate limit here fell through to
       * `id === null` below and was shown as "no connection" (failure.md
       * D9.1/D9.5). Checked before the unchecked/product/offline branches
       * because none of those fields exist on a throttled response.
       */
      if (id?.failure === 'rate_limited') {
        return { rateLimited: true, retryAfterSeconds: id.retryAfterSeconds ?? null };
      }
      /* The weekly limit (2026-09-21): the server said no on purpose, so the
         pack below must not answer instead. */
      if (id?.failure === 'scan_limit') return { scanLimit: id };

      /* The server refused the pack read: this phone's switch is on but the server does not list it as a
         developer's (SHIN_DEVELOPER_DEVICES). Typing the name, and said loudly so the developer sees why. */
      if (id?.failure === 'pack_read_developer_only') {
        track('scan_no_name', { code, reasons: ['pack_read_developer_only', 'server_refused'] });
        console.error('scan ended with no name:', { code, reasons: ['pack_read_developer_only', 'server_refused'] });
        return {
          catalogue: { kind: 'catalogue', outcome: 'not_in_catalogue', offerManualEntry: true, barcode: code, identity: null, verdict: null },
        };
      }

      /*
       * D-150: the same model-down reasons the photo route already names
       * (`MODEL_DOWN_REASONS`), checked here for the same reason rate_limited
       * is checked above it -- none of the unchecked/catalogueUp/product
       * fields below exist on this answer either, and falling through to them
       * is exactly what told a shopper on a keyless server "we have never
       * seen this" for a barcode the catalogue holds.
       */
      if (id?.failure && MODEL_DOWN_REASONS.has(id.failure)) {
        return { modelDown: id.failure };
      }

      /* A reading the server found fails its check digit (an older path into here:
         `onBarcode` now keeps those on the camera). Never "not found": the frame is
         read off the pack when there is one. Typing the name only when there is
         not, and said loudly (RULINGS.md "A scan never ends with no result"). */
      if (id?.failure === 'invalid_barcode') {
        if (scanFrame) {
          try {
            const read = await sendFrame(code, scanFrame, shelfPriceCents);
            if (read?.kind === 'catalogue') return { catalogue: read };
          } catch (err) {
            track('frame_send_failed', { code, message: String(err?.message ?? err) });
            console.error('frame send failed:', err);
          }
        }
        const why = scanFrame ? 'frame_failed' : packReadOn() ? 'no_frame' : 'pack_read_developer_only';
        track('scan_no_name', { code, reasons: ['misread', why] });
        console.error('scan ended with no name:', { code, reasons: ['misread', why] });
        return {
          catalogue: { kind: 'catalogue', outcome: 'not_in_catalogue', offerManualEntry: true, barcode: code, identity: null, verdict: null },
        };
      }

      /* CATALOGUE FIRST (server setting SHIN_CATALOGUE_FIRST on): the server
         named the barcode from Pexi's own catalogue, or said it has never seen
         it, and already worked out the range. Drawn as it came, never sent on
         to /api/price. With the setting off no answer has this kind. */
      if (id?.kind === 'catalogue') return { catalogue: id };

      /*
       * Two ways to end up with nothing from the server, and the pack can help
       * with both: the request never landed, and the catalogue is not attached
       * to the server at all. The third way, `catalogueUp` with no product, is
       * the catalogue saying it has never seen this code -- and the pack is a
       * slice of that same catalogue, so it cannot know better. Asking it there
       * would only spend time to be told the same thing.
       */
      /*
       * 2026-09-15: a code the catalogue does not know, NAMED BY A WEB SEARCH,
       * goes on to be priced as that name, labelled unchecked. Jamin: "Having
       * a response that is not checked is infinitely better than having the
       * user scan something, wait 10 seconds, only to get told the app
       * doesn't know".
       */
      if (id && !id.product && id.unchecked?.label) {
        return {
          id: null,
          text: id.unchecked.label,
          category: id.category ?? null,
          gtin: code,
          unchecked: true,
        };
      }

      if (id && id.catalogueUp && !id.product) return null;

      if (id?.product) {
        return {
          id: id.product.code,
          text: productLabel(id.product),
          category: id.category,
          categoryWhy: id.categoryWhy,
          gtin: id.product.code,
        };
      }

      /*
       * 2026-09-19 (beta gap item 21): no request that reached the server means
       * no answer. `identifyOffline` no longer looks anything up; it returns
       * the "needs a connection" marker, and only when the request itself
       * failed. A server that DID answer without a product is not a missing
       * connection and falls through to the candidate sheet as before.
       */
      if (id === null && busy) return { busy: true };
      if (id === null && serverFault) return { serverFault: true };
      return id === null ? identifyOffline(code) : null;
    }

    function sameCode(a, b) {
      const n = (s) => String(s).replace(/\D/g, '').replace(/^0+/, '');
      return n(a) === n(b);
    }

    function setTorch(on) {
      torchOn = on;
      cam.dataset.torch = on ? 'on' : 'off';
      track('torch', { on });
      root.querySelector('.torch-btn')?.setAttribute('aria-pressed', String(on));
      clearTimeout(torchAckTimer);
      // D-236: the acknowledgement being replaced or cancelled hands its waiting escalation on.
      const waiting = pendingEscalation;
      torchAckActive = false;
      pendingEscalation = null;
      if (!on && waiting) waiting();
      if (on && camShinEl && cam.dataset.state === 'idle') {
        dockSay('idle', 'cam_torch_on');
        torchAckActive = true;
        pendingEscalation = waiting;
        // avatar-presence.md gives "none" for camera, torch on. Passing
        // 'none' as updateShinSay's own opts.anim does not reach this: that
        // sentinel is only honoured by shinSay's initial-mount string (a
        // fresh face-row's data-anim, written once into markup that never
        // animates); morphFace's animateFace call only recognises the
        // thirteen real animation names and would silently ignore 'none',
        // leaving idle-breath (idle's default) running. Written directly on
        // the mounted face instead: face.css's `[data-anim="none"]` rule is
        // `!important` and stops any animation unconditionally, exactly the
        // effect 'none' has everywhere else it is honoured.
        const torchFace = camShinEl.querySelector('.face');
        if (torchFace) torchFace.dataset.anim = 'none';
        // @budget reactive: it follows the shopper's own tap on the torch, so it is not an interruption.
        torchAckTimer = setTimeout(endTorchAck, 2600);
      }
    }

    let gen = 0;
    let padBuffer = '';
    let padItem = null;
    let padModifier = null;
    /* What the shopper typed into "What is it?", held here rather than read off
       the DOM at confirm time. A modifier toggle repaints the whole pad from
       `padHtml`, so a name kept only in the input would vanish the moment
       somebody tapped "% off" -- the same class of bug the shop row's own
       comment describes. Empty string, never null: it is rendered straight
       back into `value`. */
    let padLabel = '';
    /* Row 25: what the user chose on the pad, `validation` or `switching`, or
       null while they have not touched the choice. 2026-11-14 (owner: "the default
       selected should be is this a good price and not find a better buy"): with
       no choice the pad is on validation, typed price or not. */
    let padAlt = null;
    function effectiveAlt(_cents) {
      return padAlt ?? 'validation';
    }
    /* The shortlist as it was last rendered, so a tap on a row resolves to the
       shop object that built it rather than to the row's own text. */
    let shopList = [];

    /*
     * The thing says what it is, the tag says what it costs (docs/decisions.md): while the pad waits for a price and
     * nothing is typed, the phone looks for a price tag and offers what it reads. The first key ends it, so a price
     * is never changed or offered under a shopper who is typing.
     */
    function stopTagWatch() {
      stopTag?.();
      stopTag = null;
      tagCents = null;
      paintTagOffer();
    }
    /** Whether the price this pad asks for is per pound: loose fruit, meat off the counter. */
    const padPerLb = () => soldByWeight(padItem?.distPrice ? dist?.sold : held?.answer?.identity?.unit ?? held?.answer?.unit);
    function paintTagOffer() {
      const el = slot.querySelector('[data-pad-tag]');
      // A tag's "3 for $5" is offered as the price of one, so with a multi-buy on it would be shared out twice.
      const html = padModifier?.kind === 'nfor' ? '' : tagOfferHtml(tagCents, stopTag !== null, padPerLb());
      if (el && el.innerHTML !== html) el.innerHTML = html;
    }
    async function startTagWatch() {
      stopTagWatch();
      const mine = padItem;
      // One picture is read at a time: the words around an unknown barcode finish first.
      await packWords?.done;
      if (dead || padItem !== mine || padBuffer || stopTag || cam.dataset.state !== 'asking' || cam.dataset.camera !== 'live') return;
      stopTag = watchTag({
        reader: packTextReader({ tickMs: TAG_LOOK_MS, firstMs: TAG_LOOK_MS, digits: true }),
        perLb: padPerLb,
        onPrice: (cents) => {
          if (dead || padItem !== mine || padBuffer || cam.dataset.state !== 'asking') return;
          tagCents = cents;
          stopTag = null;
          track('tag_price_offered', { cents, kind: mine?.pendingScan?.kind ?? (mine?.distPrice ? 'answer' : 'other') });
          paintTagOffer();
        },
        onEnd: () => { stopTag = null; paintTagOffer(); },
      });
      paintTagOffer();
    }

    function paintPad() {
      if (padBuffer) stopTagWatch();
      const amountEl = slot.querySelector('.pad-amount');
      if (amountEl) {
        amountEl.innerHTML = padAmountHtml(padBuffer, FLAGS.centsFirstPad);
        amountEl.classList.toggle('is-empty', !padBuffer);
      }
      paintPadEffective();
    }

    /** Repaints only the two disabled states and the effective-price label, so
        typing into the modifier's own number input never loses focus the way a
        full re-render would. */
    function paintPadEffective() {
      const typedCents = padCents(padBuffer);
      const effCents = effectivePriceCents(typedCents, padModifier);
      const confirmBtn = slot.querySelector('.key-confirm');
      if (confirmBtn) confirmBtn.disabled = !((effCents ?? 0) > 0);
      // Clear is gated on the buffer itself, never on the parsed price: "0" and
      // "." are both things a person typed and both things Clear has to be able
      // to take back, and neither of them parses to a price worth confirming.
      const clearBtn = slot.querySelector('[data-act="pad-clear"]');
      if (clearBtn) clearBtn.disabled = !padBuffer;
      // The choice follows the typed price until the user flips it.
      const shownAlt = effectiveAlt(effCents);
      for (const b of slot.querySelectorAll('[data-alt-mode]')) {
        b.setAttribute('aria-pressed', String(b.dataset.altMode === shownAlt));
      }
      paintPadLive();
    }

    /** What the answer in hand says about the price on the pad, or null when nothing has answered. */
    function padFacts() {
      if (padItem?.distPrice && dist) return heldFacts({ verdict: dist.raw });
      if (held && !held.failed && padItem?.pendingScan?.kind === 'barcode' && padItem.pendingScan.code === held.code) return held.facts;
      return null;
    }
    function padLive() {
      const typedCents = padCents(padBuffer);
      return padLiveHtml(padFacts(), effectivePriceCents(typedCents, padModifier), modifierLabel(typedCents, padModifier));
    }
    function paintPadLive() {
      const el = slot.querySelector('[data-pad-effective]');
      if (!el) return;
      const html = padLive();
      if (el.innerHTML !== html) el.innerHTML = html;
    }

    /*
     * Row 41, 42, 44, take: the asking price pad. Its own confirm key is the
     * continue (USAGE.md A1 0:13.4), never a pause after typing stops: a
     * debounce here would price "2", a glance back at the tag, then ".49" as
     * $2.00, and a wrong verdict outranks no verdict (CLAUDE.md priority 1).
     * Clear resets the buffer; Skip proceeds with no asking price at all,
     * which is the going-rate card, not a refusal.
     */
    /**
     * The rows the last "not this?" put on screen, so a tap can be resolved
     * back to a product without the button carrying one in an attribute.
     */
    let notThisResults = [];
    /** What the typed-name picker (D04) was shown for, so a pick or "none of these" can go on. */
    let typedPick = { text: '', cents: null, asked: false };

    /**
     * Ask the same query again and show everything it found.
     *
     * The row already on the pad is dropped from the list. It is the one thing
     * the shopper has just said is wrong, and leaving it in makes the list read
     * as if Pexi did not hear.
     *
     * A search that fails leaves the pad exactly as it was and says so. It is
     * an optional second look at an answer that already exists, so there is
     * nothing here worth losing a half-typed price over: the failure is the
     * one case where the affordance simply does nothing, and it says that out
     * loud rather than emptying the screen.
     */
    async function reopenCandidates() {
      const query = padItem?.notThisQuery;
      if (!query) return;
      track('not_this', { query });
      const from = padItem;
      let found;
      try {
        found = await ctx.api.search({ text: query, limit: 8 });
      } catch (err) {
        console.error('not-this search failed:', err);
        const head = slot.querySelector('.itemname');
        if (head && !dead) {
          head.insertAdjacentHTML(
            'afterend',
            `<p class="detail">${escapeHtml(say('cam_notthis_failed'))}</p>`,
          );
        }
        return;
      }
      if (dead || padItem !== from) return;
      notThisResults = (found.candidates ?? [])
        .filter((c) => !sameCode(c.code, from.gtin ?? from.id ?? ''))
        .map((c) => {
          const category = c.leafCategory ?? from.category;
          const row = candidateRow({
            brand: c.brands ? String(c.brands).split(',')[0].trim() : '',
            /* The catalogue's own French name when there is one and the reader
               is French. `/api/search` spreads the raw candidate rows, so this
               column is already on the wire; displayName has the rule. */
            name: displayName(c),
            size: c.quantity,
            category: categoryLineOf(c),
          });
          return { code: c.code, label: row.label, category, meta: row.meta };
        });
      setState('choosing');
      track('candidates_shown', { source: 'not_this', count: notThisResults.length, query });
      slot.innerHTML = searchCandidateSheet(notThisResults, query);
      mounted();
    }

    /**
     * The pad, rendered. Every repaint of it goes through here.
     *
     * There were three `slot.innerHTML = pricePadSheet(...)` lines before the
     * shop row existed, and a fourth argument that some of them remembered to
     * pass would be exactly the bug this feature cannot afford: a pad that
     * shows the shop when it opens, loses it when a modifier is toggled, and
     * files the price at a shop the shopper can no longer see.
     *
     * `shops.chosenFor()` is the seeding, and it is why a second visit to a
     * cell costs no taps: it reads the device's own record of which shop was
     * confirmed in this cell and returns it, without asking the OS for
     * anything. With consent off it returns null and `padShopRow` renders
     * nothing.
     */
    function padHtml() {
      return pricePadSheet(
        padItem,
        padBuffer,
        padModifier,
        scanThumb,
        shops.chosenFor(),
        shops.locationAllowed(),
        padLabel,
        padItem?.pendingScan ? effectiveAlt(effectivePriceCents(padCents(padBuffer), padModifier)) : null,
        FLAGS.centsFirstPad,
        padLive(),
        padModifier?.kind === 'nfor' ? '' : tagOfferHtml(tagCents, stopTag !== null, padPerLb()),
      );
    }

    function openPad(item, { force = false } = {}) {
      /*
       * The price was already asked at scan time (item 10). An identity that
       * turns up later (a candidate picked, a typed name resolved) is priced
       * with THAT number instead of asking a second time. A skipped price
       * (`null`) opens the pad as it always did, so the going-rate card's
       * "tell me the price" and a typed route still work. `pendingScan` items
       * ARE the scan-time ask, and observation-only ones are their own route.
       */
      if (!force && !item.pendingScan && !item.observationOnly && scanShelfCents !== null) {
        proceed(item, scanShelfCents);
        return;
      }
      stopTagWatch();
      padItem = item;
      padBuffer = '';
      padModifier = null;
      padLabel = '';
      padAlt = null;
      setState('asking');
      slot.innerHTML = padHtml();
      mounted();
      void startTagWatch();
    }

    /**
     * The shortlist, opened because the shopper tapped the shop row.
     *
     * THE OS IS ASKED HERE AND NOWHERE ELSE IN THIS SCREEN. `openShortlist`
     * refreshes the cell only when there is no fresh one and consent is
     * already on, so a location prompt -- if the browser shows one at all --
     * arrives on the tap that means "which shop am I in", which is the one
     * moment it explains itself. Nothing about a scan waits on it.
     *
     * A list that comes back empty still renders, with its own line and the
     * "no shop" row: an empty sheet after a tap reads as broken, and the
     * honest answer ("nobody has mapped the shops here") is one the shopper
     * can act on by typing the price anyway.
     */
    /*
     * D03, 2026-10-06: THE LIST IS ON SCREEN BEFORE ANYTHING IS ASKED OF THE
     * NETWORK. It used to be awaited here, and the first lookup took ten
     * seconds and then showed nothing. Now the rows come from the phone (the
     * shop used last, then the chains Pexi's own data names), the sheet paints
     * in the same tick as the tap, and the nearby places join only if they
     * arrive inside 1.5 s. A lookup slower than that keeps running to fill the
     * cache for next time and the shopper never waited on it.
     */
    function pickerRows() {
      return shops.pickerShops({ query: shopQuery, known: store.knownShops(), nearby: shopNearby });
    }

    /** Only the rows are repainted, never the search box: a repaint there would take the caret. */
    function paintShopRows() {
      const host = slot.querySelector('[data-shop-list]');
      if (!host) return;
      shopList = pickerRows();
      host.innerHTML = shopRowsHtml(shopList, shops.chosenId());
    }

    function openShopPicker({ needed = false } = {}) {
      const myGen = gen;
      setState('asking');
      shopQuery = '';
      shopNeeded = needed;
      shopNearby = shops.nearbyCached();
      shopList = pickerRows();
      slot.innerHTML = storePickerSheet(shopList, shops.chosenId(), { needed, remembers: shops.locationAllowed() });
      // Not focused on the search box: on a phone that raises the keyboard over the list the shopper opened to read.
      mounted();
      // The radio group keyboard `lib/radiogroup.js` exists for, wired on every open.
      wireRadioGroup(slot.querySelector('.shop-list'), { signal: listeners.signal });
      // The server's copy of the chain list and the nearby places, both extras.
      void shops.refreshChains().then(() => {
        if (dead || myGen !== gen || !slot.querySelector('[data-shop-list]')) return;
        paintShopRows();
      });
      void shops.nearbyWithin(1500).then((nearby) => {
        if (dead || myGen !== gen || !slot.querySelector('[data-shop-list]')) return;
        if (!Array.isArray(nearby) || nearby.length === 0) return;
        shopNearby = nearby;
        paintShopRows();
      });
    }

    /**
     * A price with nothing to compare it to, written down anyway. 2026-09-13.
     *
     * WHAT THIS IS AND IS NOT. It is an observation: a number, a photo and a
     * shop, hanging off the scan row the server already wrote. It is not a
     * correction -- `/api/correction` carries it because it is the route that
     * already takes a typed price with a client id, a device and a scan id,
     * and inventing a second endpoint for the same three fields would be worse
     * -- and the server does not file it as one. With no code and no product
     * id it never enters the corrections store, because `correctionsFor`
     * matches on a code or a product id and could never read it back; it goes
     * on `scan.typed_price_cents`, a column that exists for exactly this.
     *
     * LOCAL FIRST, like every other price this app takes. `submitCorrection`
     * writes to the device synchronously and flushes in the background, so the
     * card below is telling the truth about a write that has already happened,
     * and an aisle with no signal keeps the number instead of losing it. That
     * is the same contract `keepit` above runs on, and the same reason neither
     * awaits anything.
     *
     * THE STORE IS ATTACHED IF IT IS KNOWN AND NEVER ASKED FOR. The brief is
     * explicit that this must not add a question to the flow, and an
     * unattributed observation is still worth having. The coarse cell rides
     * along inside `corrections.js` when location consent is on, and the
     * server's `locationFor` drops it again if it is not -- consent is checked
     * on both sides, and neither side trusts the other to have done it.
     *
     * CONSENT GOVERNS THE PHOTO, NOT THE PRICE. Nothing here consults the
     * photo flag: a shopper who declined to have pictures kept still gets
     * their typed price recorded, because the price is a fact they chose to
     * type and the photograph is one they did not choose to keep. The photo
     * half was already decided at capture time, in the server's own
     * `keepPhoto` check, and is none of this function's business.
     *
     * THE TYPED NAME IS THE ONLY KEY THIS ROW WILL EVER HAVE, added
     * 2026-09-14, and that is why the field above it exists -- not because the
     * card looks better with a name on it. An unidentified observation carries
     * no code and no product id, so it can never become a price point and
     * never joins the comparison set for the thing it was about:
     * `correctionsFor` matches on a code or a product id and would never read
     * it back. It lands on `scan.typed_price_cents` and stops. A name typed by
     * the person who was standing in front of it is the first handle anything
     * later has for rejoining that number to a product, and rung (a) of
     * docs/plan-always-a-price.md ("only unconfirmed shopper prices") is
     * exactly where it lands when that rejoin exists.
     *
     * Empty stays null rather than becoming "", because the server reads
     * `str(c.label) ?? scanRow?.resolved_label` and an empty string is a
     * value: it would shadow a label a later pass managed to resolve.
     */
    /*
     * D02 (2026-10-06): "WRITTEN DOWN" IS SAID ONLY AFTER THE SERVER SAYS SO.
     * This used to paint the card the moment the price was queued locally while
     * the server answered `stored:false` (a shop is required), so the shopper
     * was told a price was kept that nothing had kept. Now the sheet reads
     * "Sending", waits for `stored:true`, and only then paints the card. A
     * refusal or a dead connection paints the failure card with Retry, which
     * re-sends the SAME entry (the server is idempotent on its client id).
     *
     * A price needs a shop (RULINGS "Attribution, provenance and correction
     * data"), so with none chosen the confirm key opens the picker instead.
     */
    async function recordObservation(cents) {
      const seller = sellerNow();
      if (!seller) { openShopPicker({ needed: true }); return; }
      const typedName = padLabel.trim();
      const myGen = ++gen;
      track('correction', { code: null, amountCents: cents, seller, scanId: lastScanId, kind: 'observation' });
      slot.innerHTML = observationNotice('sending', cents, seller, scanThumb, typedName || null);
      setState('result');
      mounted();
      if (obsPending) abandonReport(obsPending.entry);
      const res = await fileReport({
        // No code and no product id, said explicitly rather than by omission.
        // This is the whole shape of the thing: a price about a scan, not
        // about a product, because nobody could say what the product was.
        code: null,
        productId: null,
        label: typedName || null,
        category: padItem?.category ?? null,
        amountCents: cents,
        seller,
        storeId: sellerIdNow(),
        kind: 'regular',
        scanId: lastScanId,
      });
      obsPending = { entry: res.entry, cents, seller, typedName };
      showObservationResult(res, myGen);
    }

    function showObservationResult(res, myGen) {
      if (dead || myGen !== gen || !obsPending) return;
      const { cents, seller, typedName } = obsPending;
      if (res.stored) {
        obsPending = null;
        slot.innerHTML = observationCard(cents, seller, scanThumb, typedName || null);
      } else {
        slot.innerHTML = observationNotice('failed', cents, seller, scanThumb, typedName || null, {
          why: res.why,
          network: res.network,
        });
      }
      setState('result');
      mounted();
    }

    async function retryObservation() {
      if (!obsPending) return;
      const myGen = ++gen;
      const { cents, seller, typedName, entry } = obsPending;
      slot.innerHTML = observationNotice('sending', cents, seller, scanThumb, typedName || null);
      mounted();
      showObservationResult(await retryReport(entry), myGen);
    }

    /**
     * The shop, if this device has already named one, and otherwise nothing.
     *
     * Never a prompt and never a guess. `market()` holds a country and a
     * currency, which is a market and not a seller, so it is deliberately not
     * used as one here: filing an observation against "Canada" would put a
     * word in the seller column that no later reader could do anything with,
     * and the engine already treats an invented seller as worse than none.
     */
    function sellerNow() {
      try {
        return shops.chosenName();
      } catch {
        return '';
      }
    }

    /**
     * The same shop, as its identity rather than its name (D-081).
     *
     * `sellerNow()` above is the DISPLAY AND MATCHING name -- what goes on the
     * card and what the spine's own-store filter compares against -- and two
     * spellings of one shop are two sellers to anything counting them.
     * `sellerIdNow()` is OpenStreetMap's `node/1234` for the shop that was
     * tapped, which is one shop in both spellings and two shops across two
     * branches of a chain, and it is what distinct-seller counting keys on.
     *
     * Null whenever no shop was tapped. Never derived from the name.
     */
    function sellerIdNow() {
      try {
        return shops.chosenOsmId();
      } catch {
        return null;
      }
    }

    /* The last thumb sent, so a reason chip or Retry knows what it is about,
       and a token so an answer that arrives after an undo is ignored. */
    let lastThumb = null;
    let thumbToken = 0;

    /**
     * Sends one rating and paints the toast only for what the server said.
     * `reason` rides on a thumbs-down chip tap (the same rating, upserted).
     */
    /* R-94: the four seconds stop while a finger is on the toast and carry on with what was left.
       The first arming is in sendThumb; this holds the clock on pointerdown and re-arms on release. */
    function holdToastOnPress(toastSlot) {
      if (toastSlot._holds) return;
      toastSlot._holds = true;
      toastSlot.addEventListener('pointerdown', () => {
        if (!toastSlot.innerHTML) return;
        clearTimeout(toastSlot._timer);
        toastSlot._left = Math.max(1, toastSlot._until - Date.now());
        toastSlot._held = true;
      });
      const letGo = () => {
        if (!toastSlot._held) return;
        toastSlot._held = false;
        if (!toastSlot.innerHTML) return;
        toastSlot._until = Date.now() + toastSlot._left;
        toastSlot._timer = window.setTimeout(() => { toastSlot.innerHTML = ''; }, toastSlot._left);
      };
      toastSlot.addEventListener('pointerup', letGo);
      toastSlot.addEventListener('pointercancel', letGo);
    }

    async function sendThumb(toastSlot, scanId, rating, reason) {
      const token = ++thumbToken;
      lastThumb = { scanId, rating, reason };
      let res = null;
      if (Number.isInteger(scanId)) {
        try {
          res = await ctx.api.postScanRating?.({ deviceId: getDeviceId()?.id, scanId, rating, reason });
        } catch {
          res = null;
        }
      }
      if (dead || token !== thumbToken || !toastSlot?.isConnected) return;
      clearTimeout(toastSlot._timer);
      // D-268 A3: a rating kept in the outbox (server restarting, no signal) is thanked too; it is sent when the server is back.
      if (res?.stored === true || res?.queued === true) {
        store.recordRating({ scanId, rating });
        toastSlot.innerHTML = feedbackToast({ askReason: rating === 'down' && !reason });
        /* N04: the toast and its reason chips open under the thumbs, which sit at the foot of a scrolling sheet; bring them into view. */
        toastSlot.scrollIntoView?.({ block: 'nearest' });
        // Four seconds of undo; a reason prompt gets the same four seconds. R-94: the clock stops
        // while a finger is on the toast (pointerdown) and carries on with what was left (pointerup).
        toastSlot._until = Date.now() + 4000;
        toastSlot._timer = setTimeout(() => { toastSlot.innerHTML = ''; }, 4000);
        holdToastOnPress(toastSlot);
      } else {
        toastSlot.innerHTML = feedbackFailedToast();
      }
    }

    /*
     * D05 (2026-10-06): THE SHELF PRICE TYPED ON THE PAD GOES TO THE SERVER.
     *
     * It used to ride on the identify request as a number for the verdict and
     * stop there, so `scan.typed_price_cents` stayed NULL and no shopper report
     * was ever made (requirements 5.1 and 5.2). Called from the three places
     * that learn the scan's id, which is after the server has already answered
     * this scan, so the report can never be in its own comparison set. The
     * server writes the number onto the scan row and, with a shop named and a
     * product resolved, an observed price marked as a shopper report.
     *
     * Nothing here is shown as done: the shopper was never told the price was
     * filed by this call, so a failure needs no apology, only one retry. The
     * shop is whatever the pad's shop row holds; with none, the price stays on
     * the scan alone and the server says why in its answer.
     */
    function fileShelfPrice(id) {
      const cents = scanShelfCents;
      const scanId = lastScanId;
      if (!Number.isInteger(scanId) || !(typeof cents === 'number' && cents > 0) || shelfFiledFor === scanId) return;
      shelfFiledFor = scanId;
      const body = {
        deviceId: getDeviceId()?.id,
        scanId,
        priceCents: cents,
        storeName: sellerNow() || undefined,
        code: id?.product?.code ?? id?.barcode ?? scanBarcode ?? undefined,
        seenOn: new Date().toISOString().slice(0, 10),
      };
      const send = () => Promise.resolve(ctx.api.postScanPrice?.(body)).catch(() => null);
      void send().then((res) => {
        if (res?.stored) { if (!dead) noteContribution(res); return; }
        window.setTimeout(() => {
          if (dead) return;
          void send().then((again) => {
            if (!again?.stored && shelfFiledFor === scanId) shelfFiledFor = null;
          });
        }, 3000);
      });
    }

    /* What the shopper last saw an answer for, so a screen reached from
       somewhere else ("Report a wrong price" on You) can file against it. */
    function noteAnswer({ code = null, label = null, category = null } = {}) {
      rememberScan({
        scanId: Number.isInteger(lastScanId) ? lastScanId : null,
        ...(code ? { code } : {}),
        ...(label ? { label } : {}),
        ...(category ? { category } : {}),
      });
    }

    function shoot() {
      if (cam.dataset.state !== 'idle') return;
      // FLAGS.photoId off: no photo is taken or sent, whatever called this.
      if (!FLAGS.photoId) { sayNoBarcode(); return; }
      if (!captureAllowed(Date.now(), lastCaptureAt)) return;
      lastCaptureAt = Date.now();
      clearTimeout(hintTimer);
      clearTimeout(scanPressTimer);
      stopBarcodeLook();
      clearTimeout(torchAckTimer);
      torchAckActive = false;
      pendingEscalation = null;
      coachKey = null;
      setState('framing');
      // Row 40: the frozen frame, captured now, at the moment of the shutter
      // press, so it is the picture the verdict later shows, not a later
      // re-grab of a feed that has already moved on.
      scanThumb = captureThumb(video, cam.dataset.camera === 'live');
      // The shutter log (2026-09-13): the whole frame goes to the server now,
      // and every request this press causes carries its id (api.js beginShutter).
      ctx.api.beginShutter?.(video);
      // With the eye running, the shutter also takes the real capture: a short
      // burst, the sharpest frame of it, cropped to what was found. It replaces
      // the thumbnail above when it lands, which is a frame or two later and
      // always before the sheet it appears on.
      lastCrop = null;
      // The same docked face morphs to thinking, in place, rather than a
      // separate sheet popping up over it for 420ms.
      dockSay('thinking', FLAGS.photoId ? 'reading' : 'reading_barcode', {}, 'think-dots');
      if (eye?.live) {
        // With the eye running, the shutter takes the real capture and the
        // answer paints from handlePhotoCapture, never from a timer. The eye
        // always yields a crop (a centre fallback when nothing was detected) or
        // reports trouble, so nothing here has to stand in for it. Found
        // 2026-09-09 by walking the photo path at 390px: the stand-in timer
        // below used to fire regardless and, on a fast answer, painted the
        // demo list over a real refusal (D-083).
        void eye.capture();
        return;
      }
      // No eye: the frame is already frozen by the state change. This pause is
      // the reticle contracting, not a fake loading bar over an instant answer,
      // and the list it lands on is the hand-priced stand-in because there is
      // no crop to send.
      setTimeout(() => {
        if (dead) return;
        track('candidates_shown', { source: 'shutter_no_eye', count: scenarios.length });
        slot.innerHTML = candidateSheet(scenarios);
        setState('choosing');
        // The bottom bar has just slid away and taken the shutter the user
        // pressed with it. Without this the focus goes with it -- see mounted().
        mounted();
      }, 420);
    }

    /*
     * Row 47, 48, 49, take: the wait, named. Three steps advanced on real
     * events only, never on a timer that pretends: identification chosen is
     * why this function is called at all, the request being sent moves it to
     * step two, and the response actually landing moves it to step three and
     * ends the wait. `gen` voids a cancelled or superseded run so a late
     * response from an abandoned scan can never paint over a live one.
     */
    async function proceed(item, askingCents) {
      const myGen = ++gen;
      let step = 0;
      let slow = false;
      setState('reading');
      slot.innerHTML = workingSheet(item.text, step);
      mounted();

      // Row 19: past the 0.8s budget, the step already showing changes its
      // own word. Never a new step, and it never fires once the answer has
      // already landed.
      // AVATAR.md section 5 row 6: step-swap is a 160ms label crossfade and
      // the face does not move. So the step labels are patched in place and
      // the mounted face (with its think-dots loop) is never replaced;
      // re-rendering the whole sheet here would restart the dots from zero
      // and re-run the sheet's own rise on every step.
      const patchSteps = (nextStep, isSlow) => {
        const steps = slot.querySelectorAll('.wstep');
        if (steps.length !== WORKING_STEPS.length) {
          slot.innerHTML = workingSheet(item.text, nextStep, { slow: isSlow });
          mounted();
          return;
        }
        steps.forEach((elStep, i) => {
          elStep.classList.toggle('now', i === nextStep);
          elStep.textContent = i === nextStep ? say(isSlow ? 'working_slow' : WORKING_STEPS[i]) : say(WORKING_STEPS[i]);
        });
      };

      const slowTimer = setTimeout(() => {
        if (dead || myGen !== gen) return;
        slow = true;
        patchSteps(step, true);
      }, 800);

      try {
        step = 1; // Event: the price request is actually about to be sent.
        if (myGen === gen) {
          patchSteps(step, slow);
          // AVATAR.md row 17/section 5 row 6: the named step changed, once.
          animateFace(slot.querySelector('.face'), 'step-swap');
        }
        const result = await ctx.api.price({
          text: item.text,
          // The single strongest identity signal the app ever holds, and
          // without it the judge re-derives identity from the words and doubts
          // itself on a product it was just handed the code for.
          //
          // BOTH FIELDS, and that is the fix for a defect this line's own
          // comment described while the line caused it. `scannedGtin` is set
          // only by the raw barcode read. The two routes that resolve a code
          // out of the catalogue, a barcode we had to look up and a typed
          // search, both write `gtin` instead, so their code was dropped here
          // and every one of their scans went to the judge as words. Walking
          // the typed route on Lay's Classic, a product with fresh prices under
          // its own barcode, returned "Not sure enough this is the right
          // groceries and household" instead of a verdict.
          gtin: item.scannedGtin ?? item.gtin,
          category: item.category,
          askingCents,
          // Always, when there is a price to attribute. The store being
          // judged must never land inside its own comparison set.
          askingSeller: askingCents !== undefined ? (item.askingSeller ?? undefined) : undefined,
          /*
           * THE SCAN THIS PRICE IS ABOUT. 2026-09-15.
           *
           * Held since the identify call and never sent until now, which is
           * why the verdict as it was shown -- tier, confidence band, distinct
           * sellers -- was never written onto the scan row: the server's write
           * is guarded on this field and the field was never in the body.
           *
           * `undefined` rather than null when there is no scan, because
           * JSON.stringify drops an undefined key entirely and the server's
           * guard is `Number.isInteger`: a null would travel and be refused,
           * an absent key never travels at all. A price asked about something
           * nobody scanned is an ordinary case (the catalogue screen does it).
           */
          scanId: lastScanId ?? undefined,
          /*
           * And the query the server already started a search under, handed
           * back byte-for-byte so `/api/price` collects that search instead of
           * starting a second one. See `lastPriceQuery`.
           */
          priceQuery: lastPriceQuery ?? undefined,
        });
        clearTimeout(slowTimer);
        if (dead || myGen !== gen) return;
        step = 2; // Event: the response has actually arrived.
        last = { result, scenario: item, thumb: scanThumb, askingCents };
        /* W33: this user's own earlier prices for the same item, read BEFORE
           this scan is written into history so it is not counted against itself. */
        const earlier = priorPrices(store.get().history, {
          gtin: item.scannedGtin ?? item.gtin ?? '',
          names: [item.text, geminiReading(result.grounded).name].filter(Boolean),
        });
        /* A Gemini answer is stored with two plain facts on its row, so past
           scans, the weekly line and the good-find state never open the answer
           to learn them: whether it answered, and Gemini's own zone code. */
        const geminiRowId = store.recordVerdict(result, {
          text: item.text,
          askingCents,
          thumb: scanThumb,
          ...((item.scannedGtin ?? item.gtin) ? { gtin: item.scannedGtin ?? item.gtin } : {}),
          ...(result.kind === 'gemini'
            ? { answered: !geminiFailed(result), zone: geminiReading(result.grounded).zone }
            : {}),
        });
        if (usableVerdict(result?.verdict)) {
          /* THE VERDICT BELL (RULINGS.md "V1 verdict screen mechanics"): any
             price answer that carries a drawable verdict ends in the chart,
             never in the refusal or failure sheets below. */
          showDistribution(result.verdict, {
            name: item.text ?? '',
            key: item.scannedGtin ?? item.gtin ?? (item.text ? `name:${item.text}` : null),
            cents: askingCents ?? null,
            scenario: item,
            shopperReport: result.shopperReport ?? null,
            historyId: geminiRowId,
          });
          return;
        } else if (result.ownData && !result.found) {
          /* Free text the server answered from Pexi's own data (2026-09-23)
             and found no item with a price for: the plain sentence, never
             "could not get an answer", and no paid "just the price" route.
             Not a Gemini answer, so it sits ahead of the Gemini branch. */
          lastKeepable = null;
          slot.innerHTML = refusalSheet(
            { kind: 'refusal', reason: 'no_identity', detail: say('cam_text_no_own_price'), identity: null, evidence: [] },
            item,
            supportedCategories,
            null,
            { priceRoute: false },
          );
          playRefusalLanding(slot);
        } else if (result.kind === 'gemini') {
          /* THE ANSWER THIS ROUTE NOW GIVES. Never the refusal sheet, and
             never `fillCheaper`: the catalogue is not consulted for an answer,
             so any alternatives are the ones inside Gemini's own block. */
          lastKeepable = null;
          if (geminiFailed(result)) {
            slot.innerHTML = geminiFailureSheet(result, item);
            playRefusalLanding(slot);
          } else {
            // The price-match line the identify call carried, onto the answer
            // it belongs to, unless the price answer brought its own.
            if (lastPriceMatch && !result.priceMatch) result.priceMatch = lastPriceMatch;
            slot.innerHTML = geminiSheet(result, item, scanThumb, earlier);
            fillGrounded(slot, result);
            landHaptic(confidenceOf(result).level);
          }
        } else if (result.kind === 'verdict') {
          slot.innerHTML = verdictSheet(result, item, scanThumb);
          // The Gemini block, if the payload carried one. Synchronous: it
          // arrived with the verdict, so there is nothing to wait for.
          fillGrounded(slot, result);
          // R-1: the verdict landing, once, right here.
          landHaptic(confidenceOf(result).level);
        } else if (result.reason === 'no_asking_price') {
          // Section 2's couch card, not a refusal: Pexi has the comparison
          // set, only the one number was never supplied.
          slot.innerHTML = goingRateCard(result, item);
        } else {
          lastKeepable = keepableFrom(result, item, askingCents, isThinReason(result.reason));
          slot.innerHTML = refusalSheet(result, item, supportedCategories, lastKeepable, {
            priceRoute: lastScanId !== null,
          });
          // What the web search found, on the refusal too.
          fillGrounded(slot, result);
          playRefusalLanding(slot);
        }
        setState('result');
        mounted();
      } catch (err) {
        clearTimeout(slowTimer);
        if (dead || myGen !== gen) return;
        /* The error text goes to the console and not to the sheet. It used to
           be concatenated onto the end of the shopper's sentence, which put a
           raw JavaScript message on the screen of the one person who cannot
           act on it: the same class of fault as D-011. */
        console.error('scan failed:', err);
        /*
         * A PRICE CALL THAT THROWS IS THE SAME KIND, RETRYABLE STATE the Gemini
         * failure variants use (rule 6, always an answer), never the refusal
         * sheet: nothing was refused, the answer did not come, and the refusal
         * wording ("could not price this") says something untrue. The name
         * survives (`item.text` is what the app knew it was pricing, offline
         * included), and `last` is set to THIS scan so "Try again" repeats it
         * and not whichever scan the shopper made before.
         */
        last = { result: { kind: 'gemini', failure: 'model_outage' }, scenario: item, thumb: scanThumb, askingCents };
        slot.innerHTML = geminiFailureSheet(last.result, item);
        playRefusalLanding(slot);
        setState('result');
        mounted();
      }
    }

    /**
     * The photo route: the crop the eye just captured, sent to be read.
     * Section 3 of docs/the-photo-path.md is the contract; this is the client
     * half of it.
     *
     * Four outcomes, and each one gets its own screen rather than a shared
     * guess:
     *
     *   identity, band not low   `proceed` with the price the shopper gave at
     *                            scan time (item 10, 2026-09-17), or none if
     *                            they skipped it; the pad is no longer asked
     *                            after identification.
     *   candidates                `searchCandidateSheet`, the same picker
     *                            "not this?" already uses, so choosing among
     *                            photo candidates feels like the choice it
     *                            already is elsewhere in this file.
     *   failure                   a refusal, in Pexi's voice and never the raw
     *                            class (hard rule 3, D-011's whole point).
     *   failure: 'offline'        the crop goes into the eye's own queue
     *                            rather than being lost, decision 13.
     *
     * `gen` is the same generation counter `proceed()` guards its own
     * continuation with: `reset()` bumps it on the way back to idle, which is
     * what stops a slow photo answer from painting over a scan the shopper
     * has already left.
     */
    function handlePhotoCapture(crop) {
      if (dead || barcodeInFlight) return;
      // FLAGS.photoId off: a crop is never turned into a photo scan.
      if (!FLAGS.photoId) return;
      // The price is asked first (item 10); the crop waits in the pending scan
      // and is sent, with the price, by `resolvePhoto` once the pad is done.
      askPriceFirst({ kind: 'photo', crop });
    }

    /** The photo's identification and answer, once the price question is settled. */
    async function resolvePhoto(crop, cents) {
      const myGen = ++gen;
      setState('reading');
      slot.innerHTML = workingSheet(t('cam_what_you_photographed'), 0);
      mounted();

      let id;
      try {
        id = await ctx.api.identifyPhoto(crop.blob, { sharpness: crop.sharpness, shelfPriceCents: cents ?? undefined });
        // The row the server just wrote for this scan. Kept whatever the
        // answer was: a refused identification is exactly the case the
        // price route below exists for.
        if (Number.isInteger(id?.scanId)) { lastScanId = id.scanId; fileShelfPrice(id); }
        // The query the server already started a price search under. Held
        // exactly as it arrived; see `lastPriceQuery`.
        lastPriceQuery = id?.priceQuery ?? null; lastPriceMatch = id?.priceMatch ?? null;
      } catch (err) {
        console.error('photo identify failed:', err);
        id = { product: null, failure: 'offline' };
      }
      if (dead || myGen !== gen) return;

      if (id?.failure === 'offline') {
        void enqueuePhotoCapture(crop);
        showPhotoRefusal('no_source_response', say('cam_photo_offline'));
        return;
      }

      /*
       * Item 9. Both used to fall through to the generic `modelLine`/`no_identity`
       * branches below and paint `cam_photo_unreadable` -- an honest miss on
       * the PHOTO for what is actually the route declining the request before
       * a model ever saw it (failure.md D9.5). `too_large` only still reaches
       * here after item 10's own shrink-and-retry has already given up.
       */
      if (id?.failure === 'too_large') {
        showPhotoRefusal('too_large', say('cam_photo_too_large'));
        return;
      }
      if (id?.failure === 'rate_limited') {
        showPhotoRefusal('rate_limited', retryCountdownLine(id.retryAfterSeconds));
        startRetryCountdown(id.retryAfterSeconds);
        return;
      }
      /*
       * The server is on a Gemini key it may not send a photograph to, or on
       * one it was never told the kind of. Its decision, made before the image
       * was read, so it belongs with the two above rather than with the model
       * failures: nothing looked at this photo and nothing is wrong with it.
       * Not queued for a later retry either -- the answer will be the same
       * until someone changes the server's environment.
       */
      if (id?.failure === 'photo_tier_unsafe') {
        showPhotoRefusal('photo_tier_unsafe', say('cam_photo_tier_unsafe'));
        return;
      }

      /*
       * 2026-09-15: whatever the model read is the answer when the catalogue
       * cannot match it, labelled unchecked, and it goes straight on to the
       * price like any other identity. Never "we do not have it" when there is
       * a reading to show.
       */
      if (!id?.product && id?.unchecked?.label) {
        track('unchecked_answer', { source: 'photo' });
        // Straight on to the price with the number asked at scan time; the
        // pad is not shown a second time (item 10).
        proceed({
          id: null,
          text: id.unchecked.label,
          category: id.category ?? null,
          gtin: null,
          unchecked: true,
          notThisQuery: null,
        }, cents ?? undefined);
        return;
      }

      const modelLine = id?.failure ? PHOTO_MODEL_FAILURE_LINES[id.failure] : null;
      if (modelLine) {
        showPhotoRefusal(id.failure, say(modelLine));
        return;
      }

      // `unreadable_photo`, or a failure code this build does not know the
      // name of yet: both are an honest miss on what the photo itself showed,
      // so both read as `no_identity` -- the same reason the typed route's
      // own no-match refusal uses.
      if (id?.failure) {
        showPhotoRefusal('no_identity', say('cam_photo_unreadable'));
        return;
      }

      if (Array.isArray(id?.candidates) && id.candidates.length) {
        const readAs = id.reading || photoCandidateLabel(id.candidates[0]) || t('cam_the_photo');
        const mapped = id.candidates.map((c) => {
          const row = candidateRow({ brand: c.brand, name: c.name, size: c.size });
          return { code: c.code, label: row.label || t('cam_unlabelled_item'), meta: row.meta };
        });
        setState('choosing');
        track('candidates_shown', { source: 'photo', count: mapped.length });
        slot.innerHTML = searchCandidateSheet(mapped, readAs);
        mounted();
        return;
      }

      if (id?.product && id.band !== 'low') {
        // The price was asked at scan time (item 10), so an identity goes
        // straight on to the answer with it instead of to a second pad.
        proceed({
          id: id.product.code,
          text: productLabel(id.product),
          category: id.category,
          gtin: id.product.code,
          notThisQuery: null,
        }, cents ?? undefined);
        return;
      }

      // No product, no candidates, no named failure. Rare, and still an
      // honest miss rather than a silent one.
      showPhotoRefusal('no_identity', say('cam_photo_unreadable'));
    }

    /** Every photo-route refusal's own paint: build the sheet, land it, focus it. */
    function showPhotoRefusal(reason, detail) {
      if (dead) return;
      slot.innerHTML = refusalSheet(
        { kind: 'refusal', reason, detail, identity: null, evidence: [] },
        null,
        supportedCategories,
        null,
        /* The photo route's whole point. `/api/identify/photo` writes a scan row
           and returns its id even when it could not read the picture, so an
           unidentified photo already has somewhere durable for a price to go. */
        { priceRoute: lastScanId !== null },
      );
      playRefusalLanding(slot);
      setState('result');
      mounted();
    }

    /**
     * Item 9: the live half of the rate-limit countdown. `retryCountdownLine`
     * (exported above) is the pure sentence; this is the glue that repaints it
     * once a second against whichever refusal is currently on screen (the
     * photo route's `.detail` paragraph or the barcode route's
     * `[data-rate-limited] .detail`), so the number shown keeps agreeing with
     * the server's own `retryAfterSeconds` rather than freezing at the value
     * it arrived with. Stops itself at zero, and is cleared by `reset()` and
     * by this render's own teardown like every other timer here.
     */
    function startRetryCountdown(seconds) {
      clearInterval(retryCountdownTimer);
      retryCountdownTimer = null;
      const whole = typeof seconds === 'number' && Number.isFinite(seconds) ? Math.ceil(seconds) : 0;
      if (whole <= 0) return;
      let remaining = whole;
      retryCountdownTimer = setInterval(() => {
        remaining -= 1;
        const el = slot.querySelector('.detail');
        if (dead || !el || remaining < 0) {
          clearInterval(retryCountdownTimer);
          retryCountdownTimer = null;
          return;
        }
        el.textContent = retryCountdownLine(remaining);
      }, 1000);
    }

    /**
     * D-026's caller. `startCaptureQueue` hands back a `PendingCapture` (id,
     * blob, gtin, takenAt, note, attempts); `identifyPhoto` only needs the
     * blob, and the queue only needs to know whether to stop asking.
     * `offline` is the one answer that means "still no signal", so it is the
     * one answer that keeps the item queued; every other answer, including a
     * refusal, means the request reached the server and the queue's job here
     * is done.
     */
    function sendQueuedCapture(item) {
      return ctx.api.identifyPhoto(item.blob, {})
        .then((res) => res?.failure !== 'offline')
        .catch(() => false);
    }

    /** Decision 13: the capture goes into durable storage before anything
        else, so a lost network never loses the photo. */
    async function enqueuePhotoCapture(crop) {
      try {
        const mod = await import('/js/eye.js');
        await mod.enqueue({
          blob: crop.blob,
          gtin: null,
          takenAt: Date.now(),
          note: say('cam_photo_offline'),
        });
      } catch (err) {
        console.error('could not queue an offline photo:', err);
      }
    }

    /**
     * The scan after the weekly free ones (402 `scan_limit`, 2026-09-21): the
     * scan is over, and the subscription screen opens with the server's own
     * counts. Nothing was priced, so nothing is recorded as an answer.
     */
    function openPaywall(limit) {
      track('scan_limit_hit', { limit: limit?.limit ?? null, used: limit?.used ?? null, ...(limit?.plus === true ? { plus: true } : {}) });
      reset();
      ctx.go('paywall', { limit: limit?.limit ?? undefined, used: limit?.used ?? undefined, resetsAt: limit?.resetsAt ?? undefined, ...(limit?.plus === true ? { plus: true } : {}) });
    }

    /**
     * The shopper closed an answer sheet (every way back to the viewfinder passes through `reset`). Read BEFORE
     * reset clears the scan: the verdict, the price typed on the sheet, a thumbs-down on this scan and whether
     * the correction was opened. Only a verdict (bell) sheet counts. The prompter decides and, if it says yes,
     * asks the phone about a second later, when the camera is at rest.
     */
    function reviewNoteClose() {
      try {
        if (cam.dataset.state !== 'result') return null;
        if (!dist || !slot.querySelector('.sheet.dist')) {
          /* 2026-12-04 (browser check of 1.0.2): an answer with a price range but no verdict (an estimate, the
             catalogue sheet) also lets the follow-up question rise, or a shopper whose first answers are estimates
             is never asked. It does not feed the review prompt, which is about verdicts. A refusal is neither. */
          const answer = slot.querySelector('.sheet.catalogue[data-outcome="catalogue_hit"], .sheet.verdict');
          return answer ? { verdictClosed: true, reviewAsking: false } : null;
        }
        const scanId = Number.isInteger(last?.result?.scanId) ? last.result.scanId : (Number.isInteger(lastScanId) ? lastScanId : null);
        const decision = reviewPrompter.answerClosed({
          verdict: dist.raw,
          typedCents: dist.typedCents,
          thumbDown: lastThumb?.rating === 'down' && lastThumb.scanId === scanId,
          corrected: corr !== null,
        });
        return { verdictClosed: true, reviewAsking: decision?.ask === true };
      } catch (err) {
        // Never in the way of closing a sheet, never silent (RULINGS.md "Errors never go unnoticed").
        console.error('review prompt fault:', err);
        track('review_fault', { message: String(err instanceof Error ? err.message : err).slice(0, 200) });
        return { verdictClosed: true, reviewAsking: false };
      }
    }

    /*
     * The questions the first run no longer asks (follow-up.js; distribution plan APP-SPECS S1 and S2): after a
     * verdict sheet closes, and only when the phone's review prompt is not asking on the same close, one card
     * rises once the camera is back at rest. It spends the unprompted budget like any line Pexi says on its own
     * (store.canInterrupt), and a new scan clears it with the rest of the slot.
     */
    function scheduleFollowUp(closed) {
      clearTimeout(followUpTimer);
      followUpTimer = null;
      if (!closed?.verdictClosed || closed.reviewAsking) return;
      followUpTimer = setTimeout(() => {
        followUpTimer = null;
        try {
          if (dead || document.hidden === true || cam.dataset.state !== 'idle') return;
          if (slot.querySelector('.sheet, .padsheet, [data-pad], .fu')) return;
          const step = nextFollowUp(store.get(), { verdictClosed: true, reviewAsking: false });
          if (!step || !store.canInterrupt()) return;
          if (mountFollowUp(slot, step, { store, track })) store.recordInterruption();
        } catch (err) {
          console.error('follow-up fault:', err);
          track('follow_up_fault', { message: String(err instanceof Error ? err.message : err).slice(0, 200) });
        }
      }, FOLLOW_UP_DELAY_MS);
    }

    /**
     * Aurik, 2026-11-25, on build 12: "when you press save it, the price verdict screen should auto
     * disappear but it doesn't". A Save that ADDS the item shows its acknowledgement (the pleased face,
     * "Saved", one haptic) for SAVE_ACK_MS, then the sheet runs its normal exit and the camera is live
     * again. An un-save stays put. Stopped by reset() and the teardown like every other timer here.
     */
    const SAVE_ACK_MS = 700;
    function closeAfterSave() {
      clearTimeout(saveCloseTimer);
      saveCloseTimer = setTimeout(() => {
        saveCloseTimer = null;
        const sheet = slot.querySelector('.sheet');
        if (!sheet || sheet.hasAttribute('data-leaving')) { reset(); return; }
        dismissSheet(sheet, reset);
      }, SAVE_ACK_MS);
    }

    function reset() {
      if (closePadOverHeld()) return;
      clearTimeout(saveCloseTimer);
      saveCloseTimer = null;
      typedAhead = null;
      const closedAnswer = reviewNoteClose();
      clearTimeout(followUpTimer);
      followUpTimer = null;
      // Leaving the type-it route with nothing submitted is an abandoned typed
      // search. That it happened is kept; the words are not (Jamin's App Store
      // list, item 7: words a person deleted or never sent need consent).
      if (typedSearchPending) {
        track('typed_search', { abandoned: true });
        typedSearchPending = false;
      }
      trackScanAbandonedIfMidScan('reset');
      clearTimeout(scanPressTimer);
      missLine = null;
      clearTimeout(misreadTimer);
      misreadTimer = null;
      scanFrame = null;
      misreadFrame = null;
      hideUnreadableOffer();
      clearInterval(retryCountdownTimer);
      retryCountdownTimer = null;
      dropHeld();
      padOnScan = false;
      gen++; // Voids any in-flight proceed() continuation, including a photo capture's.
      corr = null;
      clearTimeout(corrToastTimer);
      cancelSuggest();
      slot.innerHTML = '';
      last = null;
      cat = null;
      lastKeepable = null;
      lastScanId = null;
      shelfFiledFor = null;
      obsPending = null;
      lastPriceQuery = null;
      lastPriceMatch = null;
      scanShelfCents = null;
      padAlt = null;
      // The scan is over: its mode and hint do not ride on the next one.
      ctx.api.setScanIntent?.({});
      barcodeReady = null;
      scanThumb = null;
      // A pick belongs to the scan that has just ended. Carrying it into the
      // next one would frame whatever happens to overlap the old rectangle,
      // which is the class of quietly-wrong framing this whole system exists
      // to remove.
      coachKey = null;
      barcodeInFlight = false;
      // Nothing is remembered about the code just left any more: with rule
      // 2's button there is no unsolicited re-read of the code still in frame
      // to suppress. See the note by `manualSearch`.
      scanBarcode = null;
      manualSearch = false;
      typedAfterPad = null;
      wordsFor = null;
      fixing = null;
      stopWords();
      stopPackWords();
      unknownCode = null; // a name typed after a walk-away must not be filed against the old barcode
      // Drops the eye's pick AND any arming the shopper walked away from, so
      // coming back to the viewfinder is never mid-read.
      eye?.clearSelection?.();
      setState('idle');
      showInitialIdleContent();
      scheduleFollowUp(closedAnswer);
      // The sheet that had focus has just been deleted. Back to the shutter,
      // which is where the viewfinder's own attention is and the one control
      // a returning user wants next. Otherwise focus falls to `body` and the
      // next Tab starts again from the top of the document.
      // The barcode button when the shutter is not there (FLAGS.photoId off).
      (root.querySelector('.shutter') ?? root.querySelector('.scan-code-btn'))?.focus({ preventScroll: true });
    }

    root.addEventListener('click', (e) => {
      const pick = e.target.closest('[data-pick]');
      if (pick) {
        const id = pick.dataset.pick;
        if (id === '__none') {
          track('candidate_pick', { id, wrong: true });
          // An honest unknown. The engine is asked a question it cannot answer
          // rather than the app faking the refusal, so the refusal on screen is
          // the engine's own.
          openPad({ text: 'a thing pexi has never seen', category: 'grocery' });
          return;
        }
        track('candidate_pick', { id, wrong: false });
        const item = scenarios.find((s) => s.id === id);
        if (item) openPad(item);
        return;
      }

      /*
       * A row in the shop shortlist, tapped. The one tap this feature costs,
       * and the last one for this shop: `chooseShop` records it against the
       * coarse cell, so the next pad opened in this square comes up with the
       * shop already on it.
       *
       * `__none` is a real answer and not a cancel -- see `storePickerSheet`.
       * Either way the shopper lands back on the pad with the price they had
       * already typed still in the buffer, because `padBuffer` was never
       * touched and the pad is rebuilt from it.
       */
      const shopPick = e.target.closest('[data-shop]');
      if (shopPick) {
        const id = shopPick.dataset.shop;
        /* The shop object comes from the list that was rendered, not from
           reading the row's own text back out of the DOM: the row carries a
           "Usual" badge and an escaped hint beside the name, so scraping it
           would file the price under a name with a badge word glued to it. */
        const picked = shopList.find((s) => s.id === id);
        // No "no shop" answer exists any more (D02). A stale row that matches
        // nothing leaves the picker as it was rather than clearing the shop.
        if (!picked) return;
        shops.chooseShop(picked);
        setState('asking');
        slot.innerHTML = padHtml();
        mounted('[data-act="pad-shop"]');
        return;
      }

      const notThis = e.target.closest('[data-act="notthis"]');
      if (notThis) {
        void reopenCandidates();
        return;
      }

      const back = e.target.closest('[data-act="notthis-back"]');
      if (back) {
        track('not_this_back', {});
        // Straight back to the pad on the item that was already picked. The
        // buffer is deliberately not cleared: a shopper who had typed half a
        // price, looked at the list and decided the first answer was right
        // should not have to type it again.
        setState('asking');
        slot.innerHTML = padHtml();
        mounted();
        return;
      }

      /* D04: a product picked from the typed name's three matches is answered by
         the barcode route, exactly as if its code had been scanned. */
      /* R-28: a suggestion under the typed name submits the name and picks the
         product in one tap, then goes where a Search tap plus a pick would have. */
      const suggestion = e.target.closest('[data-suggestion]');
      if (suggestion) {
        const row = suggested.find((r) => r.code === suggestion.dataset.suggestion);
        const text = (slot.querySelector('[data-textroute-input]')?.value ?? '').trim();
        if (!row) throw new Error(`suggestion: no row for the barcode ${suggestion.dataset.suggestion} was offered`);
        cancelSuggest();
        typedSearchPending = false;
        track('typed_search', { text, abandoned: false });
        track('candidate_pick', { code: row.code, found: true, source: 'suggestion' });
        if (typedAfterPad) {
          const { cents } = typedAfterPad;
          typedAfterPad = null;
          if (unknownCode) { store.rememberName(unknownCode, text); unknownCode = null; }
          scanShelfCents = typeof cents === 'number' && cents > 0 ? cents : null;
          void resolveBarcode(row.code, scanShelfCents);
          return;
        }
        manualSearch = false;
        askPriceFirst({ kind: 'barcode', code: row.code, label: row.label, query: text });
        return;
      }

      const typedPicked = e.target.closest('[data-typed-pick]');
      if (typedPicked) {
        const code = typedPicked.dataset.typedPick;
        track('candidate_pick', { code, found: true, source: 'typed_pick' });
        filePick(code, 'typed_pick');
        if (typedPick.asked) {
          scanShelfCents = typeof typedPick.cents === 'number' && typedPick.cents > 0 ? typedPick.cents : null;
          void resolveBarcode(code, scanShelfCents);
        } else {
          askPriceFirst({ kind: 'barcode', code });
        }
        return;
      }

      const pickCode = e.target.closest('[data-pick-code]');
      if (pickCode) {
        const chosen = notThisResults.find((c) => c.code === pickCode.dataset.pickCode);
        track('candidate_pick', { code: pickCode.dataset.pickCode, found: !!chosen });
        if (chosen) filePick(chosen.code, 'not_this');
        if (chosen) {
          /*
           * A pick from this list is a different product, so it starts a fresh
           * pad rather than editing the old one: the typed buffer belonged to
           * the row that was just rejected, and carrying it over would price a
           * new item at a number somebody entered for a different one.
           *
           * `notThisQuery` is not carried either. The shopper has now seen the
           * whole list and chosen from it, so there is nothing left to reopen.
           *
           * R-36: a pick made over a scanned barcode stays a scan. It is priced
           * by ITS barcode through the same path a scan takes, not by the text
           * route a name-only pick would fall into.
           */
          if (padItem?.pendingScan?.kind === 'barcode') {
            askPriceFirst({ kind: 'barcode', code: chosen.code, label: chosen.label });
            return;
          }
          openPad({
            id: chosen.code,
            text: chosen.label,
            category: chosen.category,
            gtin: chosen.code,
          });
        }
        return;
      }

      const padKey = e.target.closest('[data-pad]');
      if (padKey) {
        const k = padKey.dataset.pad;
        // R-26: cents first. One digit or backspace, or the key throws and the price stays as it was.
        // R-30: with a correction open the keys belong to it, not to the pad that priced the scan.
        if (corr && padKey.closest('[data-corr]')) {
          corr.buffer = nextPadBuffer(corr.buffer, k);
          if (corr.status === 'failed') { corr.status = 'idle'; corr.failure = null; }
          paintCorrectionLive();
          return;
        }
        padBuffer = nextPadBuffer(padBuffer, k);
        paintPad();
        return;
      }

      // R-30: a nearest-shop button in the correction. One tap names the shop.
      const corrShop = e.target.closest('[data-pick-shop]');
      if (corrShop && corr) {
        corr.seller = corrShop.dataset.shopName;
        corr.shopId = corrShop.dataset.shopId;
        if (corr.status === 'failed') { corr.status = 'idle'; corr.failure = null; }
        paintCorrection();
        return;
      }

      // Row 25: the user flips validation and switching on the pad. Only the
      // pressed states change, so a half-typed price and the caret stay put.
      const altBtn = e.target.closest('[data-alt-mode]');
      if (altBtn) {
        padAlt = altBtn.dataset.altMode === 'switching' ? 'switching' : 'validation';
        paintPadEffective();
        return;
      }

      const modToggle = e.target.closest('[data-modtoggle]');
      if (modToggle) {
        const kind = modToggle.dataset.modtoggle;
        padModifier = padModifier && padModifier.kind === kind
          ? null
          : (kind === 'percent' ? { kind: 'percent', pct: 20 } : { kind: 'nfor', n: 3 });
        slot.innerHTML = padHtml();
        // The whole sheet was repainted under the button that was just pressed,
        // so the press has to be given back its own control rather than the
        // sheet: a modifier is toggled on, checked, and toggled off again, and
        // that is three presses of the same key.
        mounted(`[data-modtoggle="${kind}"]`);
        return;
      }

      /*
       * The tap on one of the other objects the camera found.
       *
       * This is the whole of object selection as a control, and it is deliberately
       * not a mode: there is no "choose an object" step to enter or leave, no
       * confirm, and no way to end up with nothing selected. The camera has always
       * already framed its best guess, and tapping a neighbour moves the frame
       * onto that one instead. Getting it wrong costs one more tap.
       */
      const altPick = e.target.closest('.alt-box');
      if (altPick) {
        if (cam.dataset.state !== 'idle') return;
        eye?.select?.(Number(altPick.dataset.alt) || 0);
        return;
      }

      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      let act = btn.dataset.act;

      /*
       * The grabber, pressed. Keyboard only, and the guard is the reason.
       *
       * A pointer tap on the grabber already steps, in the pointerup handler
       * at the bottom of this render, because that handler carries the drag as
       * well and a tap is just a drag of under 40px. The grabber is a real
       * <button> now, so Enter and Space arrive here as a click -- and so does
       * a tap. `detail` is what separates them: a click synthesised from a key
       * press reports 0, a click from a real tap reports 1 or more. Without
       * this the same tap would be counted twice and skip a detent.
       */
      if (act === 'detent-step') {
        if (e.detail !== 0) return;
        const sheet = btn.closest('.sheet');
        if (!sheet) return;
        const at = clampDetent(sheet, sheet.dataset.detent || 'peek');
        setDetent(sheet, at === maxDetent(sheet) ? 'peek' : stepUp(sheet, at));
        return;
      }

      if (act === 'shoot') { shoot(); return; }
      /*
       * The two branches the barcode flow turns on (item 7, 2026-09-17).
       *
       * `scan-barcode` is the barcode button, always there: it asks the eye for
       * the digits of the code the last second or two of frames agreed on, and
       * that is the only way a barcode ever leaves the eye. The eye emits
       * `onBarcode` synchronously from this call, so the scan flow starts below
       * in `onBarcode`. With no settled code (or no eye) it answers with the
       * coaching line instead of doing nothing. `manual-search` is the keyboard
       * button and opens the name field.
       */
      if (act === 'manual-search') { openManualSearch(); return; }
      if (act === 'try-one') {
        if (cam.dataset.state !== 'idle') return;
        clearTimeout(hintTimer);
        clearTimeout(scanPressTimer);
        missLine = null;
        track('example_shown', {});
        slot.innerHTML = exampleSheet();
        setState('result');
        mounted('[data-act="cancel-scan"]');
        return;
      }
      if (act === 'scan-meter') { ctx.go('paywall'); return; }
      if (act === 'early-access') { showEarlyAccess(); return; }
      if (act === 'early-access-ok') { dismissEarlyAccess(); hideEarlyAccess(); return; }
      if (act === 'held-price') { if (cam.dataset.state === 'idle') openHeldPad(); return; }
      if (act === 'scan-barcode' || act === 'scan-text') {
        if (cam.dataset.state !== 'idle') return;
        const textOnly = act === 'scan-text';
        /* An answer is waiting for its price, and no other barcode has settled in front of the camera. Once its pad was closed the
           shopper has moved on: only the same barcode, or the pill, opens it again (a shoe held up next came back as the last product). */
        if (!textOnly && held && (barcodeReady ? barcodeReady.value === held.code : !held.closed)) { openHeldPad(); return; }
        if (!captureAllowed(Date.now(), lastCaptureAt)) return;
        if (barcodeLook) return; // already looking for this press
        track(textOnly ? 'text_scan_pressed' : 'barcode_scan_pressed', {});
        if (textOnly) endMisreadWait();
        padOnScan = true;
        // The barcode whose package is being read is in view more often than not: it is not scanned again.
        wordsFor = wordsAbout(wordsFor);
        // A store's own number names nothing outside that shop: the words on its tag are read instead (kumquats 6044, 2026-12-27).
        const askEye = () => (textOnly || storesOwnCode(barcodeReady?.value) || (wordsFor && barcodeReady?.value === wordsFor.code) ? false : eye?.scanBarcode?.());
        const sent = askEye();
        const reading = sent ? null : readWords({ codeKnown: textOnly });
        if (!sent && (reading || eye?.scanBarcode)) {
          /* Aurik, 2026-11-10, build 6 on a phone: "make the capture button like an actual button
             because if you click it nothing happens". A press before the vote settled used to end
             here with only a dock line. Now the button stays pressed (is-looking) and keeps asking
             for BARCODE_LOOK_MS; the first settled code fires, and only a miss says what to do. */
          const btn = root.querySelector(textOnly ? '.scan-text-btn' : '.scan-code-btn');
          btn?.classList.add('is-looking');
          btn?.setAttribute('aria-busy', 'true');
          /* The same press reads the words (2026-12-26): a barcode wins while it can, and a thing with no barcode is
             priced from what is written on it. */
          let seen;
          wordsRead = reading;
          reading?.done.then((r) => { seen = r; });
          const from = Date.now();
          barcodeLook = setInterval(() => {
            if (dead || cam.dataset.state !== 'idle') { stopBarcodeLook(); return; }
            if (askEye()) { stopBarcodeLook(); lastCaptureAt = Date.now(); return; }
            const gone = Date.now() - from;
            const code = seen && !textOnly ? printedCode(seen.lines) : null;
            if (code && code !== wordsFor?.code) {
              stopBarcodeLook();
              lastCaptureAt = Date.now();
              void onBarcode({ value: code, format: 'text_match', frames: 0 });
              return;
            }
            if (seen && gone >= (textOnly ? 0 : aimsAtCode(seen.lines) && !wordsFor && !storesOwnCode(barcodeReady?.value) ? BARCODE_LOOK_MS : WORDS_AFTER_MS)) {
              const { lines, result } = seen;
              const about = wordsFor;
              stopBarcodeLook();
              lastCaptureAt = Date.now();
              padOnScan = false;
              dropHeld();
              scanThumb = captureThumb(video, cam.dataset.camera === 'live');
              // The button's own press is silent, so a shoe box was read with nothing felt. A bank card is not taken: no tick.
              if (privateCard(lines) === null) captureHaptic();
              void askWords(lines, { result, code: about?.code ?? null, cents: about?.cents ?? null, fault: frameFault(video) });
              return;
            }
            if (gone < (reading && seen === undefined ? READ_MAX_MS + 500 : BARCODE_LOOK_MS)) return;
            stopBarcodeLook();
            barcodeReady = null;
            paintBarcodeButton();
            sayNoBarcode();
          }, 100);
          return;
        }
        if (!sent) {
          // No eye at all: nothing can read a code. Say what to do.
          barcodeReady = null;
          paintBarcodeButton();
          sayNoBarcode();
          return;
        }
        // R-4: no haptic on the press. The viewfinder is still live and
        // searching here; the capture haptic fires in onBarcode, after the
        // frame has frozen.
        lastCaptureAt = Date.now();
        return;
      }
      if (act === 'progress') { ctx.go('progress'); return; } // the X, 2026-11-22
      if (act === 'guide-help') { ctx.go('guide', { replay: 1 }); return; }
      if (act === 'watchlist') { ctx.go('watchlist'); return; }
      if (act === 'you') { ctx.go('you'); return; }
      if (act === 'torch') { requestTorch(!torchOn); return; }

      // The shop row on the pad. The only thing in this screen that can cause
      // a location read, and it does so because the shopper asked which shop
      // they are in.
      if (act === 'pad-shop') { openShopPicker(); return; }
      // The price-only card's Retry (D02): the same queued entry, sent again.
      if (act === 'obs-retry') { void retryObservation(); return; }
      /* D-152. `padHtml()` rebuilds from the live pad state, which this sheet
         never touched, so the typed price, the modifier and the label all come
         back as they were. Already in `asking`, so no state change. */
      if (act === 'shop-back') { slot.innerHTML = padHtml(); mounted(); return; }
      if (act === 'pad-clear') { padBuffer = ''; paintPad(); return; }
      // The pad's own confirm key (USAGE A1 0:13.4): nothing submits until
      // this is pressed. No debounce, no auto-submit on a pause. Row 43:
      // sends the effective price under any active modifier, not the typed
      // sticker number.
      // The tag's price goes in as if it had been typed, and with nothing else to set it is checked at once.
      if (act === 'pad-tag' && tagCents !== null && padModifier?.kind !== 'nfor') {
        track('tag_price_used', { cents: tagCents });
        padBuffer = FLAGS.centsFirstPad ? String(tagCents) : (tagCents / 100).toFixed(2);
        paintPad();
        if (padModifier) return;
        act = 'pad-confirm';
      }
      if (act === 'pad-confirm') {
        const typedCents = padCents(padBuffer);
        const cents = effectivePriceCents(typedCents, padModifier);
        if (cents === null || cents <= 0) return;
        /*
         * THE PRICING ENGINE IS NOT ASKED. 2026-09-13, and it is the point of
         * the whole route rather than an optimisation.
         *
         * `proceed` sends the number to `/api/price`, which answers with a
         * verdict or a refusal. With no identity there is no query to send:
         * the engine would be handed a price and no product, and whatever came
         * back would be an answer to a question nobody asked. A refusal from
         * the engine here would also be a SECOND refusal on top of the one the
         * shopper is already looking at, which reads as the app failing twice
         * at something it never attempted.
         *
         * So this path never calls it. It writes the observation down and says
         * so, which is the honest whole of what happened.
         */
        if (padItem?.observationOnly) { void recordObservation(cents); return; }
        // A price for the verdict already on screen (R-70): no second lookup, the bell takes the mark.
        if (padItem?.distPrice && dist) {
          dist.typedCents = cents;
          if (last) last.askingCents = cents;
          // Typed off the shelf after the answer: it still reaches the server for the next shopper (BRIEF.md).
          scanShelfCents = cents;
          shelfFiledFor = null;
          if (!dist.words?.per) fileShelfPrice(typeof dist.key === 'string' && !dist.key.startsWith('name:') ? { product: { code: dist.key } } : null);
          setState('result');
          paintDistribution(false);
          syncAnswer();
          mounted();
          return;
        }
        // The scan-time ask (item 10): the request goes out now, carrying it.
        if (padItem?.pendingScan) { submitScanPrice(cents); return; }
        proceed(padItem, cents);
        return;
      }
      // Skip proceeds with no asking price at all (row 44): not a refusal,
      // the going-rate card.
      if (act === 'pad-skip') {
        /* Nothing to skip TO on the observation route. The going-rate card is
           built out of the comparison set the engine gathered, and there is no
           comparison set here, so skipping the price leaves literally nothing
           to show -- which is the viewfinder. */
        if (padItem?.observationOnly) { reset(); return; }
        // Back to the going-rate card it came from, unchanged.
        if (padItem?.distPrice && dist) { setState('result'); paintDistribution(false); mounted(); return; }
        // Skipped at scan time: the request still goes out, with no price, and
        // still gets an answer (the going-rate card at worst).
        if (padItem?.pendingScan) { submitScanPrice(null); return; }
        proceed(padItem, undefined);
        return;
      }

      /*
       * The price route out of a refusal. Opens the SAME pad every other price
       * goes through -- the thumb-sized keys, the percent-off and multi-buy
       * modifiers, the confirm key that is the only thing that submits -- with
       * no identity on it. `openPad` already takes a loose `{ text, category }`
       * item (the `__none` pick below does exactly that), so this reuses that
       * shape and adds the one flag that changes what confirm means.
       */
      if (act === 'priceonly') {
        openPad({
          text: t('cam_no_name_for_it'),
          category: null,
          observationOnly: true,
        });
        return;
      }
      if (act === 'pad-reopen' && last?.scenario) { openPad(last.scenario, { force: true }); return; }

      // Jamin, 2026-12-25: the matches after the third, on the same card, with the first of them in focus.
      if (act === 'typed-pick-more') {
        const rest = [...slot.querySelectorAll('[data-typed-pick][hidden]')];
        for (const row of rest) row.hidden = false;
        slot.querySelector('[data-act="typed-pick-more"]')?.remove();
        rest[0]?.focus({ preventScroll: true });
        track('typed_pick_more', { count: rest.length });
        return;
      }

      // D04: none of the matches is the product; search with the words as typed.
      if (act === 'typed-pick-none') {
        void runTypedSearch(typedPick.text, typedPick.cents, typedPick.asked, { skipPicks: true });
        return;
      }

      // D-232: a barcode Pexi cannot read; the name is the one thing it needs.
      if (act === 'unreadable-typeit') {
        track('unreadable_type_name', {});
        endMisreadWait();
        askNameForUnknownBarcode(null, null);
        return;
      }

      // Row 17, 88, 89, take: the second route out of a no-identity refusal.
      if (act === 'pack-text') { readPackageNext(); return; }
      if (act === 'words-fix' && dist?.words) { fixWords(dist.words); return; }

      if (act === 'typeit') {
        typedAfterPad = btn.hasAttribute('data-carry-price') ? { cents: scanShelfCents } : null;
        setState('texting');
        typedSearchPending = true;
        manualSearch = false;
        slot.innerHTML = textRouteSheet();
        // The one sheet where a specific control is the obvious landing: the
        // whole route is "type the name", and the field is the route.
        mounted('[data-textroute-input]');
        return;
      }

      // Row 49/68, take: aborts the scan in progress, or closes a finished
      // one, and returns to the live viewfinder. The downward drag below does
      // the same thing; this is the discoverable control both rows ask for,
      // now shared by the working sheet's close, the verdict's own Done, and
      // the candidate list / price pad / type-it route's new back button.
      if (act === 'cancel-scan') {
        // Closing the fix goes back to the answer it was opened on.
        const back = fixing?.card;
        if (back && cam.dataset.state === 'texting') {
          fixing = null;
          dist = back;
          paintDistribution(false);
          setState('result');
          mounted();
          return;
        }
        reset();
        return;
      }
      /* The verdict bell's own two actions. "Did you mean": the suggested price
         replaces the one read, and the chart stays. Save: the watchlist, keyed
         on the barcode, with Pexi's estimate as the usual price. */
      /* R-48: the name is clamped to two lines; a tap opens the whole of it, and a second tap folds it again. */
      if (act === 'name-open') {
        const open = btn.classList.toggle('is-open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        return;
      }
      // The ruler's two buttons: take the tried price as the shopper's own, or go back to it.
      if ((act === 'try-use' || act === 'try-cancel') && dist) {
        if (act === 'try-use' && dist.tryCents) {
          dist.typedCents = dist.tryCents;
          if (last) last.askingCents = dist.tryCents;
        }
        dist.tryCents = null;
        paintDistribution(true);
        mounted(dist.typedCents || usableVerdict(dist.raw)?.shopper ? '[data-act="dist-bought"]' : '[data-act="dist-price"]');
        return;
      }
      if (act === 'dist-bought' && dist?.historyId) {
        if (doubleTap.again(`bought:${dist.historyId}`)) return;
        const on = !store.get().history.some((h) => h.id === dist.historyId && h.bought === true);
        store.setBought(dist.historyId, on);
        // The button has its own haptic, so taking the mark off is an ordinary press, not silence (Aurik: "add haptics to presses").
        try { if (on) haptic('saved'); else haptic('press'); } catch (err) { reportHapticFault(err, 'saved'); }
        paintDistribution(true);
        mounted('[data-act="dist-bought"]');
        return;
      }
      if (act === 'dist-more') {
        toAnswerDetail();
        return;
      }
      // The price on the page, or the button that asks for one, opens the pad; its confirm comes back here (R-70).
      if (act === 'dist-price' && dist) {
        dist.tryCents = null;
        openPad({ text: dist.name, category: null, distPrice: true }, { force: true });
        return;
      }
      /* Produce sold by weight: less / more, or lb / kg. Only the amount block is redrawn, so the sheet does not
         jump and the tapped control keeps its focus. The price per pound above it is never touched. */
      if ((act === 'amount-step' || act === 'amount-unit') && dist) {
        dist.amount = act === 'amount-step' ? stepAmount(dist.amount, Number(btn.dataset.dir)) : switchUnit(dist.amount, btn.dataset.unit);
        const block = slot.querySelector('[data-vd-amount]');
        const shopper = dist.typedCents ?? usableVerdict(dist.raw)?.shopper?.cents ?? null;
        if (block && shopper) {
          const tpl = document.createElement('template');
          tpl.innerHTML = amountBlock(shopper, dist.amount, usableVerdict(dist.raw).currency).trim();
          block.replaceWith(tpl.content.firstElementChild);
          const again = act === 'amount-step' ? `[data-act="amount-step"][data-dir="${btn.dataset.dir}"]` : `[data-act="amount-unit"][data-unit="${btn.dataset.unit}"]`;
          slot.querySelector(`[data-vd-amount] ${again}`)?.focus();
        }
        return;
      }
      if (act === 'dist-suspect' && dist) {
        const cents = Number(btn.dataset.cents);
        if (Number.isInteger(cents) && cents > 0) {
          dist.typedCents = cents;
          if (last) last.askingCents = cents;
          paintDistribution(true);
        }
        return;
      }
      /* D-240: Save on a range answer goes through the same handler, so one Save haptic fires for
         either. The saved range row carries the range snapshot and no usual price: the range's
         middle is not one (D-239). */
      if ((act === 'dist-save' && dist?.key) || (act === 'range-save' && cat?.snap?.id)) {
        if (doubleTap.again(`save:${act === 'dist-save' ? dist.key : cat.snap.id}`)) return;
        let wasSaved;
        if (act === 'dist-save') {
          const v = usableVerdict(dist.raw);
          const shopper = dist.typedCents ?? v?.shopper?.cents ?? null;
          wasSaved = store.isWatched(dist.key);
          store.toggleWatch({
            id: dist.key,
            label: dist.name,
            category: null,
            lastCents: shopper,
            askingSeller: null,
            // D-268 D20 (2026-11-11 walk): the usual the sheet showed (rounded, R-42), so Saved says
            // the same "$1.29 over" as the sheet, not "$1.31" off the unrounded centre.
            usualCents: v ? roundEstimateCents(v.centreCents) : null,
            thumb: last?.thumb ?? null,
            /* D07, D20: the verdict on file travels with the saved row, so Saved
               opens with it and wears the zone word's face. */
            answer: answerSnapshot(dist.raw, { key: dist.key, name: dist.name, typedCents: dist.typedCents }),
          });
          paintDistribution(true);
        } else {
          // D-240, range-save: the range snapshot, no usual price.
          const snap = cat.snap;
          wasSaved = store.isWatched(snap.id);
          store.toggleWatch({
            id: snap.id,
            label: snap.label,
            category: null,
            lastCents: snap.askingCents,
            askingSeller: null,
            usualCents: null,
            thumb: last?.thumb ?? null,
            answer: snap,
          });
          const detent = slot.querySelector('.sheet.catalogue')?.dataset.detent;
          slot.innerHTML = catalogueSheet(cat.answer, { shelfCents: cat.cents, thumb: scanThumb, typed: cat.typed, saved: !wasSaved });
          const next = slot.querySelector('.sheet');
          if (next && detent) setDetent(next, detent);
        }
        // R-1: one haptic when the answer becomes saved, none when it is un-saved.
        try { if (!wasSaved) haptic('saved'); else haptic('press'); } catch (err) { reportHapticFault(err, 'saved'); }
        mounted(`[data-act="${act}"]`);
        // The verdict's bookmark is a toggle on a page the shopper is still reading; a range sheet's Save ends it.
        if (act === 'range-save' && !wasSaved) closeAfterSave(); else clearTimeout(saveCloseTimer);
        return;
      }

      if (act === 'correct-save') { saveCorrection(); return; }
      if (act === 'correct-sale' && corr) {
        corr.onSale = !corr.onSale;
        btn.classList.toggle('chip-on', corr.onSale);
        btn.setAttribute('aria-pressed', corr.onSale ? 'true' : 'false');
        return;
      }
      if (act === 'correct-cancel' && corr) {
        corr = null;
        paintDistribution(true);
        return;
      }
      /* R-30: on a verdict sheet the correction is a detent of that sheet. The
         route below is for the surfaces that have no verdict sheet to detent. */
      if (act === 'correct' && dist && slot.querySelector('.sheet.dist')) { openCorrection(); return; }
      if (act === 'correct') {
        /*
         * D01 (2026-10-06): the screen used to be handed the item's words and
         * nothing else, so the price it sent carried no barcode and no scan id
         * and the server answered `stored:false` while the screen said
         * "Recorded". Everything the camera knows about what is on screen goes
         * with it now: the barcode, the scan row, and the product's own id.
         */
        const sc = last?.scenario ?? null;
        const distKey = last?.result?.kind === 'distribution' && typeof dist?.key === 'string' && !dist.key.startsWith('name:') ? dist.key : null;
        const code = sc?.scannedGtin ?? sc?.gtin ?? distKey ?? scanBarcode ?? null;
        const productId = last?.result?.kind === 'verdict' ? (last.result.identity?.id ?? null) : null;
        ctx.go('correct', {
          ...(sc ? { text: sc.text || dist?.name || undefined, category: sc.category } : {}),
          ...(code ? { code } : {}),
          ...(productId ? { productId } : {}),
          ...(Number.isInteger(lastScanId) ? { scanId: lastScanId } : {}),
        });
        return;
      }
      /*
       * Keep it. AVATAR.md section 3 rows 39 and 40, and the last unbuilt
       * action on the surface five of seven scans end on.
       *
       * The whole point is that it asks for nothing. The shopper typed the
       * price ninety seconds ago and Pexi could not settle it; making them
       * open a form and type the same number again is the app charging a
       * person for its own gap. The number, the shop and the day are already
       * in hand, so this is one tap.
       *
       * `submitCorrection` writes locally first and flushes in the background,
       * which is the right shape for the aisle: the acknowledgement below is
       * about the local write, which has already happened, and a phone with no
       * signal keeps the price rather than losing it.
       *
       * Reactive and therefore unbudgeted (AVATAR.md's own distinction): this
       * lands inside two seconds of the user's own tap on the same surface, so
       * it does not touch the interruption budget and must not ask it.
       */
      if (act === 'keepit' && lastKeepable) {
        const k = lastKeepable;
        lastKeepable = null; // One tap. A second would be a second witness that does not exist.
        track('correction', { code: k.code, amountCents: k.askingCents, seller: k.seller, kind: 'keepit' });
        submitCorrection({
          code: k.code,
          productId: k.productId,
          label: k.label,
          category: k.category,
          amountCents: k.askingCents,
          seller: k.seller,
          kind: 'regular',
        });
        const head = slot.querySelector('.sheet-head');
        if (head) {
          head.innerHTML = shinSay(
            'pleased',
            'keep_it_ack',
            { asking: money(k.askingCents), seller: k.seller, day: 'today' },
            { size: 'face-ack', anim: 'pleased-nod' },
          );
        }
        /* The action goes with the acknowledgement. It is spent: this sheet
           holds for two seconds and then drops to the viewfinder, and there is
           nothing left to tap. Leaving the button up while the guard above
           makes a second press do nothing is a dead control, which is worse
           than no control, and it invites the double-submit the one-price-per
           -shop-per-day index exists to catch rather than avoiding it here. */
        slot.querySelector('.actions-primary')?.remove();
        // Row 40: it holds, then the sheet drops to a live viewfinder. Held
        // against the generation counter so a scan started during the hold
        // wins rather than being wiped by a timer from the one before it.
        const heldGen = gen;
        window.setTimeout(() => {
          if (dead || heldGen !== gen) return;
          reset();
        }, 2000);
        return;
      }
      /* D08: the bell sheet's Share opens the card for this answer. The answer
         is already in history (showDistribution wrote it), keyed by the same
         id the card looks it up by. */
      if (act === 'share' && dist?.key && last?.result?.kind === 'distribution') {
        syncAnswer();
        ctx.go('share', { id: dist.key });
        return;
      }
      if (act === 'share' && cat?.snap?.id && last?.result?.kind === 'range') {
        ctx.go('share', { id: cat.snap.id });
        return;
      }
      if (act === 'share' && last?.result?.kind === 'verdict') {
        ctx.go('share', { id: last.result.identity.id });
        return;
      }
      if (act === 'watch' && last?.result?.kind === 'verdict') {
        const v = last.result;
        // Only a tap that just ADDED the save gets the acknowledgement.
        // Read the state before toggling: the same "watch" tap unsaves an
        // already-saved item, and an unsave gets no pleased morph, no
        // "Saved" line -- it goes straight back to the tier's own face.
        const wasSaved = store.isWatched(v.identity.id);
        store.toggleWatch({
          id: v.identity.id,
          label: v.identity.label,
          category: v.category,
          lastCents: v.askingCents,
          // The seller travels with the saved record. A watch that forgets where
          // the price was seen re-prices the item against its own shelf later.
          askingSeller: sellerOf(v),
          usualCents: v.spread.medianCents,
          // Row 40: the frozen frame travels with the saved record too, so
          // "which one was that" has an answer later.
          thumb: last.thumb ?? null,
        });
        // Watch acknowledged (row 32) morphs the verdict face in place, so the
        // whole sheet is repainted from the same v/scenario rather than only
        // the button, and the detent the user was reading is carried across
        // the repaint.
        const prevDetent = slot.querySelector('.sheet')?.dataset.detent;
        slot.innerHTML = verdictSheet(v, last.scenario, last.thumb ?? null, !wasSaved);
        // Rebuilt from scratch by the save, so the grounded block has to be
        // mounted again for the same reason the swaps have to be refetched.
        fillGrounded(slot, v);
        const nextSheet = slot.querySelector('.sheet');
        if (nextSheet && prevDetent) setDetent(nextSheet, prevDetent);
        // Same repaint-under-the-press as the modifier toggles: the save button
        // is a toggle, and the second press has to land on the same key.
        mounted('[data-act="watch"]');
        if (!wasSaved) closeAfterSave();
        return;
      }
      /* D09 (2026-10-06): EVERY answer kind has a scan to rate, not only Gemini's.
         The old gate left a thumb on a catalogue answer sending nothing while
         the toast said "Noted". The id the answer carries, else the one the
         scan was opened under. */
      const ratedScan = Number.isInteger(last?.result?.scanId)
        ? last.result.scanId
        : (Number.isInteger(lastScanId) ? lastScanId : null);
      /* D17, D37: Retry on the offline and server-fault sheets sends the same barcode again. */
      if (act === 'lookup-retry' && lastLookup) {
        const again = lastLookup;
        if (again.words) { void askWords(again.words.lines, again.words); return; }
        if (again.typed) {
          setState('reading');
          slot.innerHTML = workingSheet(again.text, 0);
          mounted();
          // A search the catalogue could not finish is asked again as a search (`searchAgain`), never sent on to identify.
          void runTypedSearch(again.text, again.cents, again.asked, { skipPicks: !again.searchAgain });
        }
        else lookAgain(again);
        return;
      }
      if (act === 'gem-retry' && last?.scenario) {
        // The same scan again: `proceed` sends the same scan id, so the server
        // recalls or re-asks under the row that already exists.
        void proceed(last.scenario, last.askingCents);
        return;
      }
      if (act === 'outcome') {
        // "What did you do?" after a cheaper-elsewhere answer: one tap, sent
        // once, marked on the row. Not awaited and never thrown, like a thumb.
        const outcome = btn.dataset.outcome;
        const row = btn.closest('[data-outcome-row]');
        if (row?.dataset.sent === '1') return;
        if (row) row.dataset.sent = '1';
        row?.querySelectorAll('[data-outcome]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        track('scan_outcome', { outcome, scanId: ratedScan });
        if (Number.isInteger(ratedScan)) void ctx.api.postScanOutcome?.({ scanId: ratedScan, outcome });
        const q = row?.querySelector('#gem-outcome-q');
        if (q) q.textContent = t('outcome_noted');
        return;
      }
      if (act === 'thumbs-up' || act === 'thumbs-down') {
        // The one-tap correctness signal (DESIGN.md section 4, full detent).
        // The thumb is kept against its scan id on the server for EVERY answer
        // kind (D09), and "Noted" is painted only once the server says
        // `stored:true`; until then the toast slot stays empty, and a refusal
        // or a dead connection paints the failure toast with Retry. A
        // thumbs-down then offers the optional one-tap reason, and the
        // four-second undo is kept.
        btn.parentElement.querySelectorAll('.thumb').forEach((t) => t.classList.remove('picked'));
        btn.classList.add('picked');
        const toastSlot = btn.closest('.sheet-full')?.querySelector('[data-toast-slot]');
        void sendThumb(toastSlot, ratedScan, act === 'thumbs-up' ? 'up' : 'down', null);
        return;
      }
      if (act === 'thumbs-reason' && lastThumb) {
        void sendThumb(btn.closest('[data-toast-slot]'), lastThumb.scanId, 'down', btn.dataset.reason ?? null);
        return;
      }
      if (act === 'thumbs-retry' && lastThumb) {
        void sendThumb(btn.closest('[data-toast-slot]'), lastThumb.scanId, lastThumb.rating, lastThumb.reason);
        return;
      }
      if (act === 'thumbs-undo') {
        thumbToken += 1; // a answer still in flight must not paint "Noted" over an undo
        lastThumb = null;
        if (Number.isInteger(ratedScan)) {
          store.deleteRating(ratedScan);
          void ctx.api.deleteScanRating?.({ deviceId: getDeviceId()?.id, scanId: ratedScan });
        }
        const toastSlot = btn.closest('[data-toast-slot]');
        btn.closest('.sheet-full')?.querySelectorAll('.thumb').forEach((t) => t.classList.remove('picked'));
        if (toastSlot) { clearTimeout(toastSlot._timer); toastSlot.innerHTML = ''; }
        return;
      }
    }, { signal: listeners.signal });

    root.addEventListener('input', (e) => {
      const ruler = e.target.closest('[data-ruler]');
      if (ruler && dist) { tryPrice(ruler); return; }
      /* "What is it?", kept in the screen's own state as it is typed. Nothing
         is repainted: the field is already showing what was typed, and a
         repaint here would take the caret with it. */
      const nameInput = e.target.closest('[data-obs-label]');
      if (nameInput) { padLabel = nameInput.value; return; }
      /* R-28: the typed name, searched after the third letter. */
      const typedName = e.target.closest('[data-textroute-input]');
      // A barcode Pexi does not have, or a name being put right: the catalogue's own products are the wrong list to offer.
      if (typedName) { if (!unknownCode && !fixing) scheduleSuggest(typedName.value); return; }
      /* R-30: the shop typed into the correction. Only the gate and Save move. */
      const corrSeller = e.target.closest('[data-corr-seller]');
      if (corrSeller && corr) {
        corr.seller = corrSeller.value;
        corr.shopId = null;
        if (corr.status === 'failed') { corr.status = 'idle'; corr.failure = null; }
        paintCorrectionLive();
        return;
      }
      /* The shop search: only the rows repaint, so the caret stays put. */
      const shopSearch = e.target.closest('[data-shop-search]');
      if (shopSearch) { shopQuery = shopSearch.value; paintShopRows(); return; }
      const modInput = e.target.closest('[data-mod-value]');
      if (!modInput || !padModifier) return;
      const n = Number.parseFloat(modInput.value);
      if (padModifier.kind === 'percent') padModifier.pct = Number.isFinite(n) ? n : NaN;
      else if (padModifier.kind === 'nfor') padModifier.n = Number.isFinite(n) ? n : NaN;
      paintPadEffective();
    }, { signal: listeners.signal });

    root.addEventListener('submit', async (e) => {
      const form = e.target.closest('[data-form="textroute"]');
      if (!form) return;
      e.preventDefault();
      const field = form.querySelector('[data-textroute-input]');
      const text = (field?.value ?? '').trim();
      if (!text) { field?.focus(); return; } // the tap took the keyboard away and did nothing else (2026-12-26)
      /* The digits under the bars, typed because the camera would not read them: a barcode, scanned as one, not a name
         to search for (2026-12-26). The one Pexi just said it does not know is still asked its name. */
      const digits = /^[\d\s-]+$/.test(text) ? text.replace(/\D/g, '') : '';
      if (!fixing && [8, 12, 13, 14].includes(digits.length) && hasValidCheckDigit(digits) && !(unknownCode && sameCode(unknownCode, digits))) {
        const after = typedAfterPad;
        typedSearchPending = false;
        cancelSuggest();
        manualSearch = false;
        typedAfterPad = null;
        unknownCode = null;
        track('barcode_typed', { length: digits.length });
        if (after?.cents) { scanShelfCents = after.cents; void resolveBarcode(digits, after.cents); } else askPriceFirst({ kind: 'barcode', code: digits });
        return;
      }
      // Typed search text, submitted. Kept whole: events.ts's own header now
      // allows free text a person typed, on the founder's word that
      // everything collected trains Pexi's models and answers other
      // shoppers, and a typed name is exactly the input that decides whether
      // the catalogue match below was worth building.
      typedSearchPending = false;
      track('typed_search', { text, abandoned: false });
      // Manual Search (W30): the shelf price is asked first, on the pad, and
      // the typed name then goes out as one Gemini text call carrying it.
      if (manualSearch) { manualSearch = false; askPriceFirst({ kind: 'text', text }); return; }
      if (typedAfterPad) {
        const { cents } = typedAfterPad;
        typedAfterPad = null;
        /* N08: the name given to the unknown barcode is kept on this device. */
        if (unknownCode) {
          /* The barcode is known not to be in the catalogue, so the list of catalogue products to pick from is a list
             of other things (Jamin, 2026-12-26: "a multiple choice question with titles of products they probably
             don't understand"). The name goes straight to a price. */
          const code = unknownCode;
          store.rememberName(code, text);
          unknownCode = null;
          await askWords([text], { typed: true, code, cents });
          return;
        }
        await runTypedSearch(text, cents, true);
        return;
      }
      if (fixing) {
        const { scanId, code, cents, tagLine, rowId, card } = fixing;
        fixing = null;
        await askWords(tagLine ? [text, tagLine] : [text], { typed: true, fixScanId: scanId, code, cents, rowId, card });
        return;
      }
      /* N08, and the name preview's offer (nothing typed yet, so the price follows the name): kept on this device. */
      if (unknownCode) {
        const code = unknownCode;
        store.rememberName(code, text);
        unknownCode = null;
        await askWords([text], { typed: true, code });
        return;
      }
      await runTypedSearch(text, null, false);
    }, { signal: listeners.signal });

    /**
     * The typed name's identification, `asked` when the shelf price was already
     * asked on the pad (`cents` is then the price or null for a skipped one, and
     * the pad is not opened a second time). Not asked: the type-it route out of a
     * refusal, which identifies first and opens the pad after, as before.
     */
    async function runTypedSearch(text, cents, asked, { skipPicks = false } = {}) {
      /* 2026-12-26: every search is a wait of its own, on screen and closable, asked or not. Unasked it kept the name
         field up with no sign of work, and closing it did not stop the answer landing over the camera. */
      const myGen = ++gen;
      setState('reading');
      slot.innerHTML = workingSheet(text, 0);
      mounted();

      /*
       * D04: the catalogue's top three matches for the typed words, offered to
       * pick from. A pick is resolved by its barcode (`resolveBarcode`), so the
       * typed name and the scanned code of one product give one answer. No
       * match, or a search that fails, goes on to the identify call below as it
       * always did.
       */
      if (!skipPicks) {
        let found = null;
        const ahead = typedAhead?.text === text ? typedAhead.promise : null;
        typedAhead = null;
        try {
          found = await (ahead ?? ctx.api.search({ text, limit: PICK_FETCH }));
        } catch {
          found = null;
        }
        if (dead || myGen !== gen) return;
        /* Aurik, 2026-12-03: "If i search up water, it just loads forever and returns nothing." The server
           answers `error` when the catalogue could not finish the name in its 5 s (too many matches). The
           identify call below would wait on the same stuck search for up to 45 s and end on "no
           connection"; stop here instead and say the name matches too much. */
        if (found?.error && !(found?.candidates?.length)) {
          last = null;
          lastLookup = { typed: true, text, cents, asked, searchAgain: true };
          track('search_too_broad', { query: text });
          slot.innerHTML = searchTooBroadSheet();
          playRefusalLanding(slot);
          setState('result');
          mounted('[data-act="typeit"]');
          return;
        }
        const rows = typedPickRows(found?.candidates);
        if (rows.length > 0) {
          typedPick = { text, cents, asked };
          setState('choosing');
          track('candidates_shown', { source: 'typed_pick', count: rows.length, query: text });
          slot.innerHTML = typedPickSheet(rows, text);
          mounted();
          return;
        }
      }

      /*
       * NO DEMO-SHELF SHORTCUT ANY MORE (2026-09-23). A typed name used to be
       * matched against the demo shelf first (`matchCatalogue`) and a hit went
       * straight to `openPad` and `proceed`, whose /api/price made a paid
       * Gemini call for a typed name. Jamin, 2026-09-23: "typing a product
       * should only search our catalogue and only return when we have both the
       * item and price." So every typed name goes to /api/identify, which
       * answers from Pexi's own data only.
       */
      let typed = null;

      /* The typed name's answer from Pexi's own data (Jamin, 2026-09-23: "typing
         a product should only search our catalogue and only return when we
         have both the item and price"). Held here and drawn below; never
         handed on to `proceed`, whose /api/price would make the paid call. */
      let own = null;
      // D-150: held past the try block, where `id` itself is not, so the
      // no-match fallthrough below can tell a real server-side model outage
      // apart from an honest catalogue miss.
      let idFailure = null;
      let typedBusy = false;
      let typedFault = false;
      let typedOffline = false;
      if (!typed) {
        try {
          const id = await ctx.api.identify({ text, shelfPriceCents: cents ?? undefined });
          /* Closed, or another scan started: nothing below may run. The price typed for the next item was filed against
             this scan, and the subscription screen opened over the live camera (2026-12-26). */
          if (dead || myGen !== gen) return;
          // The row the server just wrote for this scan. Kept whatever the
          // answer was: a refused identification is exactly the case the
          // price route below exists for.
          if (Number.isInteger(id?.scanId)) { lastScanId = id.scanId; fileShelfPrice(id); }
          // The query the server already started a price search under. Held
          // exactly as it arrived; see `lastPriceQuery`.
          lastPriceQuery = id?.priceQuery ?? null; lastPriceMatch = id?.priceMatch ?? null;
          idFailure = id?.failure ?? null;
          // The weekly free scans are used (402 scan_limit): the subscription screen.
          if (id?.failure === 'scan_limit') { openPaywall(id); return; }
          // Pexi's own data answered (or said it has no price): drawn below, never priced again.
          // Such an answer carries no catalogue product and no unchecked label, so neither branch below fires.
          if (id?.ownData) own = id;
          // A typed answer that carries a verdict is drawn as the bell by showOwnData, whatever else it says.
          if (usableVerdict(id?.verdict)) own = id;
          if (id.catalogueUp && id.product) {
            typed = {
              id: id.product.code,
              text: productLabel(id.product),
              category: id.category,
              gtin: id.product.code,
              /*
               * The query is kept so "not this?" has something to search again
               * with, and it is kept only when BOTH halves are true.
               *
               * The band alone is not enough, and finding that out is what this
               * field cost. A text-only query is `ambiguous` by construction:
               * `#band` in catalogue/src/search.ts scores how much of what the
               * caller PINNED the top row agrees with, a plain text query pins
               * neither brand nor size, so the lead is 0 and the band returns
               * ambiguous before it has looked at a single rival. Gating on it
               * alone puts "not this?" under every typed scan, including the
               * ones where the list opens to say there was nothing else -- the
               * face-saving offer /api/search's own comment warns against.
               *
               * `otherCandidates` is the half that actually counts rivals. Both
               * together mean what the affordance claims: the pick was not
               * pinned down, and there is something else to show.
               */
              notThisQuery:
                id.band === 'ambiguous' && id.otherCandidates > 0 ? text : null,
            };
          } else if (asked && id?.unchecked?.label) {
            // Whatever Gemini read is the answer when the catalogue has no
            // match, labelled unchecked, as the photo and barcode routes do.
            typed = {
              id: null,
              text: id.unchecked.label,
              category: id.category ?? null,
              gtin: null,
              unchecked: true,
              notThisQuery: null,
            };
          }
        } catch (err) {
          typed = null;
          typedBusy = isBusy(err);
          typedFault = isServerFault(err);
          typedOffline = !typedBusy && !typedFault;
        }
      }
      if (dead || myGen !== gen) return;
      if (own) {
        showOwnData(own, text, cents);
        return;
      }
      /*
       * Nothing was looked up, so it is never said as "nothing matches" (R17, R67): a web page answered
       * (busy), the server answered with a fault (its side), or the request never reached it (no
       * connection). Each gets the same sheet the barcode path gives, with Try again re-running the
       * typed search.
       */
      if ((typedBusy || typedFault || typedOffline) && !typed) {
        last = null;
        lastLookup = { typed: true, text, cents, asked };
        slot.innerHTML = typedBusy ? busySheet() : typedFault ? serverFaultSheet() : needsConnectionSheet();
        playRefusalLanding(slot);
        setState('result');
        mounted('[data-act="lookup-retry"]');
        return;
      }
      if (typed) {
        // Asked on the pad already: price it with that number, never ask twice.
        if (asked) proceed(typed, cents ?? undefined);
        else openPad(typed);
        return;
      }
      /*
       * D-150: a model outage on the server used to fall all the way through
       * to the no-match refusal below, which told the shopper "nothing in
       * what Pexi has been taught matches" a query the server never actually
       * checked against anything. Checked before that fallthrough, the same
       * set the photo and barcode routes now check.
       */
      if (idFailure && MODEL_DOWN_REASONS.has(idFailure)) {
        last = null;
        slot.innerHTML = refusalSheet(
          {
            kind: 'refusal',
            reason: idFailure,
            detail: say('cam_reader_model_down'),
            identity: null,
            evidence: [],
          },
          null,
          supportedCategories,
          null,
          { priceRoute: lastScanId !== null },
        );
        playRefusalLanding(slot);
        setState('result');
        mounted();
        return;
      }
      store.forgetName(text);
      // No match: the unsure refusal, the engine's own shape, never a fake
      // "not found" screen. It carries the second route again.
      last = null;
      slot.innerHTML = refusalSheet(
        {
          kind: 'refusal',
          reason: 'no_identity',
          detail: say('cam_text_no_match', { query: text }),
          identity: null,
          evidence: [],
        },
        null,
        supportedCategories,
        null,
        { priceRoute: lastScanId !== null, typedText: text },
      );
      playRefusalLanding(slot);
      setState('result');
      mounted();
    }

    /**
     * A typed search answered from Pexi's own data. With a match, the same
     * answer sheet a Gemini answer uses, fed the server's grounded-shaped block
     * (marked as Pexi's own data, every price with its store, currency and the
     * date it was seen). Without one, the plain sentence that Pexi has no price
     * for it yet and to scan the barcode, with no "just the price" route,
     * because that route is the paid call this ruling removed.
     */
    function showOwnData(id, text, cents) {
      /* The verdict bell when the typed answer carries one, matched or not
         (design case 8: a typed name nothing matches still gets an estimate). */
      if (usableVerdict(id?.verdict)) {
        const m = id.ownMatch;
        showDistribution(id.verdict, {
          name: answerName(id, text),
          key: m?.code ?? id.identity?.barcode ?? (text ? `name:${text}` : null),
          cents,
          shopperReport: id.shopperReport ?? null,
          sold: id.words?.range?.per === 'lb' ? 'lb' : id.identity?.unit ?? null,
          rowId: id.rowId ?? null, // a name put right rewrites the entry it was wrong in
          words: id.words ? { unit: id.words.range?.unit ?? null, per: id.words.range?.per ?? null, tag: id.words.tag ?? null, own: cents ?? null, text: id.label, scanId: id.scanId ?? null, code: id.wordsCode ?? null, brandUnknown: id.words.brandUnknown === true } : null,
        });
        return;
      }
      /* D-241: no bell, but a range (similar items for a typed name, or a
         product with no price yet): the same range sheet a barcode's similar-items range gets, drawn
         `reading`, no haptic, nothing placed against it, and written to history (D-240). */
      if (!(id.found && id.grounded) && usableRange(id?.range)) {
        const m = id.ownMatch ?? null;
        const identity = id.identity ?? (m ? { brand: m.brand, name: m.name, size: m.size, barcode: m.code ?? null } : { name: text });
        showCatalogue({
          outcome: id.identity ? 'catalogue_hit' : 'named_outside_catalogue',
          identity,
          range: id.range,
          ...(Number.isInteger(id.scanId) ? { scanId: id.scanId } : {}),
        }, cents ?? null, { typed: id.identity || m ? null : text });
        return;
      }
      const askingCents = cents ?? undefined;
      if (id.found && id.grounded) {
        const item = { id: null, text: id.ownMatch?.name ?? text, category: null, gtin: null };
        const result = {
          kind: 'gemini',
          ownData: true,
          source: id.source,
          ...(Number.isInteger(id.scanId) ? { scanId: id.scanId } : {}),
          lowConfidence: false,
          confidenceReasons: [],
          grounded: id.grounded,
        };
        const earlier = priorPrices(store.get().history, { gtin: '', names: [item.text] });
        store.recordVerdict(result, { text: item.text, askingCents, thumb: scanThumb, answered: true, zone: null });
        last = { result, scenario: item, thumb: scanThumb, askingCents };
        lastKeepable = null;
        slot.innerHTML = geminiSheet(result, item, scanThumb, earlier);
        fillGrounded(slot, result);
        landHaptic(confidenceOf(result).level);
        reviewPrompter.noteScan(false);
        setState('result');
        mounted();
        return;
      }
      last = null;
      store.forgetName(text);
      reviewPrompter.noteScan(true); // no price of Pexi's own for what was typed: a miss (review-prompt.js)
      slot.innerHTML = refusalSheet(
        {
          kind: 'refusal',
          reason: 'no_identity',
          detail: say(packTextReader() ? 'cam_text_no_price_words' : 'cam_text_no_own_price'),
          identity: null,
          evidence: [],
        },
        null,
        supportedCategories,
        null,
        { priceRoute: false, typedText: text, words: packTextReader() !== null },
      );
      playRefusalLanding(slot);
      setState('result');
      mounted();
    }

    /**
     * The catalogue-first answer (`kind: 'catalogue'`), drawn by
     * `catalogueSheet`. `cents` is the price the shopper typed on the pad at
     * scan time, or null for a skipped one; it is what gets placed against
     * their lines. A range with no verdict is written to history as a
     * `range` snapshot (D-240, `rangeAnswerSnapshot`): the product, the range
     * and its basis, never a typical price or a verdict word. `typed` is the
     * shopper's words when a typed name matched nothing (D-241).
     */
    function showCatalogue(answer, cents, { typed = null, rowId = null, fresh = false } = {}) {
      noteContribution(answer);
      // The verdict bell, when the answer carries one (RULINGS.md "V1 verdict screen mechanics").
      if (usableVerdict(answer?.verdict)) {
        const id = answer.identity;
        showDistribution(answer.verdict, {
          // A barcode the catalogue lacks but a store prices (BC liquor) names the item by the store's own name.
          name: catalogueName(answer),
          rowId,
          key: id?.barcode ?? answer.barcode ?? null,
          cents,
          shopperReport: answer.shopperReport ?? null,
          sold: id?.unit ?? answer.unit ?? null,
        });
        return;
      }
      // D11: a barcode nothing named, after every step was tried, asks the name at once. Never quietly.
      if (answer?.outcome === 'not_in_catalogue' && answer.offerManualEntry) {
        askNameForUnknownBarcode(cents, answer.barcode ?? null, { fresh });
        reviewPrompter.noteScan(true); // not in the catalogue is a miss (review-prompt.js)
        if (Array.isArray(answer.noNameReasons)) {
          track('scan_no_name', { code: answer.barcode ?? null, reasons: answer.noNameReasons });
          console.error('scan ended with no name:', { code: answer.barcode ?? null, reasons: answer.noNameReasons });
        }
        return;
      }
      last = null;
      lastKeepable = null;
      cat = null;
      const id = answer?.identity ?? null;
      const shelf = shelfCentsOf(cents ?? null, answer?.shelfPrice);
      if (id && usableRange(answer.range)) {
        const name = candidateRow({ brand: id.brand, name: id.name, size: id.size }).label;
        const code = id.barcode ?? answer.barcode ?? null;
        const scanId = Number.isInteger(answer.scanId) ? answer.scanId : (Number.isInteger(lastScanId) ? lastScanId : null);
        const snap = rangeAnswerSnapshot(answer.range, { key: code ?? (name ? `name:${name}` : null), name, shelfCents: shelf, scanId, code });
        if (rowId) store.patchHistory(rowId, { result: snap, query: { askingCents: snap.askingCents ?? undefined } });
        const historyId = rowId ?? store.recordVerdict(snap, {
          text: name,
          askingCents: snap.askingCents ?? undefined,
          thumb: scanThumb,
          ...(code ? { gtin: code } : {}),
          answered: true,
        });
        noteAnswer({ code, label: name, category: null });
        cat = { answer, cents: cents ?? null, typed, snap, historyId };
        last = { result: snap, scenario: { text: name, category: null, ...(code ? { gtin: code } : {}) }, thumb: scanThumb, askingCents: snap.askingCents ?? undefined };
      }
      reviewPrompter.noteScan(!cat); // a range on the sheet is an answer; no range is a miss (review-prompt.js)
      slot.innerHTML = catalogueSheet(answer, { shelfCents: cents ?? null, thumb: scanThumb, typed, saved: cat ? store.isWatched(cat.snap.id) : false });
      // The catalogue sheet with a range is drawn at data-conf "sure"; without one it is a refusal band, no haptic.
      if (answer.outcome === 'catalogue_hit' && usableRange(answer.range) && answer.range.basis !== 'fixed_prior') landHaptic('sure');
      else playRefusalLanding(slot);
      setState('result');
      mounted(answer.offerManualEntry ? '[data-act="typeit"]' : undefined);
    }

    /** The product an answer names, or ''. A barcode the catalogue lacks but a store prices (BC liquor) takes the store's own name. */
    function catalogueName(answer) {
      const id = answer?.identity ?? answer?.storeIdentity;
      return id ? candidateRow({ brand: id.brand, name: id.name, size: id.size }).label : '';
    }

    /*
     * THE VERDICT BELL ON SCREEN. `dist` holds what the sheet was drawn from,
     * so a price typed on it, a "Did you mean" tap or a save repaints it in
     * place (`paintDistribution(true)`): the detent containers are swapped
     * and the sheet itself is not re-mounted, so it does not rise again and
     * the bell does not redraw; only the shopper's new dot drops in.
     */
    let dist = null;
    /** The range answer on screen (D-240): what the catalogue sheet was drawn from, so Save repaints it in place. */
    let cat = null;

    /*
     * THE CORRECTION, a detent of the verdict sheet (UX build 5, R-30). `corr` is
     * null until "Correct it" is tapped on a verdict, then holds the price buffer
     * (prefilled from what the shopper typed on the pad), the shop and the state of
     * the send. Save files it and returns to the live viewfinder with a short toast;
     * there is no Done screen. The old correction route is still reached from
     * places that have no verdict sheet (the You screen's "Report a wrong price",
     * a refusal), and nowhere that has one.
     */
    const CORR_TOAST_MS = 2600;

    /** The next pad buffer after one key, in whichever mode the pad is in. */
    function nextPadBuffer(buf, k) {
      if (FLAGS.centsFirstPad) return applyCentsKey(buf, k);
      if (k === '⌫') return buf.slice(0, -1);
      if (k === '.') return buf.includes('.') ? buf : buf + (buf ? '.' : '0.');
      if (buf.includes('.') && buf.split('.')[1].length >= 2) return buf; // two decimals is a price
      return buf + k;
    }
    const bufferOfCents = (cents) => (Number.isInteger(cents) && cents > 0
      ? (FLAGS.centsFirstPad ? String(cents) : (cents / 100).toFixed(2))
      : '');
    const corrCents = () => (FLAGS.centsFirstPad ? centsOfDigits(corr.buffer) : parsePadPrice(corr.buffer));
    function corrGate() {
      const c = corrCents();
      const hasPrice = c !== null && c > 0;
      const hasShop = corr.seller.trim() !== '';
      if (!hasPrice && !hasShop) return say('correct_gate_both');
      if (!hasPrice) return say('correct_gate_price');
      if (!hasShop) return say('correct_gate_seller');
      return null;
    }
    function paintCorrection() {
      const half = slot.querySelector('.sheet.dist .sheet-half');
      if (!corr || !half) return;
      half.innerHTML = correctionHtml(corr, { centsFirst: FLAGS.centsFirstPad, gate: corrGate() });
    }
    /** Only the amount, the gate line and the Save state, so a key press never moves the shop field's caret. */
    function paintCorrectionLive() {
      if (!corr) return;
      const amt = slot.querySelector('[data-corr-amount]');
      if (amt) amt.innerHTML = padAmountHtml(corr.buffer, FLAGS.centsFirstPad);
      const gate = corrGate();
      const save = slot.querySelector('[data-act="correct-save"]');
      if (save) {
        if (gate || corr.status === 'sending') save.setAttribute('disabled', ''); else save.removeAttribute('disabled');
        save.textContent = t('correct_save_it');
      }
      const line = slot.querySelector('[data-corr-gate]');
      if (line) line.textContent = gate ?? '';
    }
    /** From the first screen down to what is under it. */
    function toAnswerDetail() {
      // The page is moved, never its parents: scrollIntoView would also slide the camera out from under it.
      const page = slot.querySelector('.vpage');
      const below = page?.querySelector('.sheet-half');
      if (below) page.scrollTo?.({ top: below.offsetTop, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }
    function openCorrection() {
      const v = usableVerdict(dist.raw);
      const cents = dist.typedCents ?? v?.shopper?.cents ?? last?.askingCents ?? scanShelfCents ?? null;
      const shop = shops.chosenFor();
      const mine = { buffer: bufferOfCents(cents), seller: shop?.name ?? '', shopId: shop?.id ?? null, nearby: [], onSale: false, status: 'idle', failure: null, pending: null, pendingKey: '' };
      corr = mine;
      paintCorrection();
      toAnswerDetail();
      // No shop known: the nearest three, as buttons. Location off asks nothing.
      if (!shop && shops.locationAllowed()) {
        void shops.nearbyWithin(1500).then((list) => {
          if (dead || corr !== mine || mine.seller.trim() !== '') return;
          mine.nearby = list.slice(0, 3);
          paintCorrection();
        });
      }
    }
    function saveCorrection() {
      if (!corr) throw new Error('correction: Save was pressed with no correction open');
      const cents = corrCents();
      if (cents === null || !(cents > 0)) {
        throw new Error('correction: there is no price to save, so nothing was filed. Type the price on the tag first.');
      }
      const seller = corr.seller.trim();
      if (seller === '') throw new Error('correction: there is no shop to file the price under, so nothing was filed.');
      if (corr.status === 'sending') return;
      const mine = corr;
      const sc = last?.scenario ?? null;
      const distKey = last?.result?.kind === 'distribution' && typeof dist?.key === 'string' && !dist.key.startsWith('name:') ? dist.key : null;
      const code = sc?.scannedGtin ?? sc?.gtin ?? distKey ?? scanBarcode ?? null;
      const productId = last?.result?.kind === 'verdict' ? (last.result.identity?.id ?? null) : null;
      const osm = (id) => (typeof id === 'string' && /^(node|way|relation)\//.test(id) ? id : null);
      const fields = {
        code,
        productId,
        label: sc?.text || dist?.name || null,
        category: sc?.category ?? null,
        amountCents: cents,
        seller,
        storeId: osm(mine.shopId),
        kind: mine.onSale ? 'promotional' : 'regular',
        scanId: Number.isInteger(lastScanId) ? lastScanId : null,
      };
      const key = JSON.stringify(fields);
      mine.status = 'sending';
      mine.failure = null;
      paintCorrectionLive();
      void (async () => {
        let res;
        if (mine.pending && key === mine.pendingKey) {
          res = await retryReport(mine.pending);
        } else {
          if (mine.pending) abandonReport(mine.pending);
          res = await fileReport(fields);
        }
        if (dead || corr !== mine) return;
        if (res.stored) {
          // The shop just filed under is the shop used next time.
          const match = shops
            .pickerShops({ query: seller, known: store.knownShops(), nearby: mine.nearby })
            .find((s) => shops.fold(s.name) === shops.fold(seller));
          shops.chooseShop(match ? { id: match.id, name: match.name, hint: match.hint } : { id: shops.textId(seller), name: seller });
          reset();
          showCorrectionToast();
          return;
        }
        mine.pending = res.entry;
        mine.pendingKey = key;
        mine.status = 'failed';
        mine.failure = { network: res.network, why: res.why };
        paintCorrection();
      })();
    }
    /** Back on the live viewfinder: one short toast, then gone. Never a screen. */
    function showCorrectionToast() {
      slot.innerHTML = `<div class="toast" data-corr-toast role="status">${escapeHtml(say('correct_thanks'))}</div>`;
      clearTimeout(corrToastTimer);
      corrToastTimer = setTimeout(() => {
        if (!dead && slot.querySelector('[data-corr-toast]')) slot.innerHTML = '';
      }, CORR_TOAST_MS);
    }

    /* The barcode and shelf price of the last lookup that got no answer, for Retry. */
    let lastLookup = null;
    /* R17: the one automatic retry of a "busy" answer. */
    let busyTimer = null;
    let busyRetriesUsed = 0;
    function showDistribution(raw, { name = '', key = null, cents = null, scenario = null, shopperReport = null, historyId = null, rowId = null, sold = null, words = null } = {}) {
      missRun.priced();
      firstReadDone();
      const v = usableVerdict(raw);
      dist = { raw, name, words, key: key ?? (name ? `name:${name}` : null), typedCents: !v?.shopper && cents ? cents : null, shopperReport, historyId, ownRow: false, sold, amount: { ...AMOUNT_DEFAULT } };
      /* D07: every answer is written to Past scans, the catalogue-first and
         typed-name ones as much as a Gemini one. A Gemini scan already wrote
         its own row (`historyId`), which gets the answer attached instead of
         a second row, so one scan is one entry. */
      const snap = answerSnapshot(raw, { key: dist.key, name, typedCents: dist.typedCents });
      if (snap) {
        if (historyId) {
          store.patchHistory(historyId, { answer: snap });
        } else if (rowId) {
          // The row this scan wrote when its answer landed, before the price (`recordHeld`).
          dist.ownRow = true;
          dist.historyId = rowId;
          store.patchHistory(rowId, { result: snap, query: { askingCents: snap.askingCents ?? cents ?? undefined, ...(words ? { text: name } : {}) } });
        } else {
          dist.ownRow = true;
          const code = typeof dist.key === 'string' && !dist.key.startsWith('name:') ? dist.key : '';
          dist.historyId = store.recordVerdict(snap, {
            text: name,
            askingCents: snap.askingCents ?? cents ?? undefined,
            thumb: scanThumb,
            ...(code ? { gtin: code } : {}),
            answered: true,
          });
        }
      }
      noteAnswer({ code: scenario?.scannedGtin ?? scenario?.gtin ?? (typeof key === 'string' && !key.startsWith('name:') ? key : null), label: name, category: scenario?.category ?? null });
      last = { result: { kind: 'distribution', verdict: raw }, scenario: scenario ?? { text: name, category: null }, thumb: scanThumb, askingCents: cents ?? undefined };
      lastKeepable = null;
      paintDistribution(false);
      // An unusable bell draws no verdict, so nothing landed to buzz for.
      if (v) landHaptic(DIST_CONF[v.confidence]);
      if (v) reviewPrompter.noteScan(false); // an answer with a bell is not a miss (review-prompt.js)
      setState('result');
      mounted();
    }
    /** The stored answer says what the sheet says now: a price typed on it, or the suggested one, changes the zone word. */
    function syncAnswer() {
      if (!dist?.historyId) return;
      const snap = answerSnapshot(dist.raw, { key: dist.key, name: dist.name, typedCents: dist.typedCents });
      if (!snap) return;
      store.patchHistory(dist.historyId, dist.ownRow
        ? { result: snap, query: { askingCents: snap.askingCents ?? undefined } }
        : { answer: snap });
    }
    function paintDistribution(inPlace) {
      if (!dist) return;
      if (inPlace) syncAnswer();
      let html;
      try {
        html = distributionSheet(dist.raw, {
          name: dist.name,
          thumb: scanThumb,
          saved: dist.key ? store.isWatched(dist.key) : false,
          typedCents: dist.typedCents,
          tryCents: dist.tryCents ?? null,
          bought: store.get().history.some((h) => h.id === dist.historyId && h.bought === true),
          still: inPlace,
          shopperReport: dist.shopperReport ?? null,
          sold: dist.sold ?? null,
          amount: dist.amount ?? null,
          words: dist.words ?? null,
        });
      } catch (err) {
        // Fails loudly (RULINGS.md "Errors never go unnoticed"): said on the console, sent with the scan's
        // events where the founders read them, and the shopper sees Pexi's own fault sheet with Try again.
        const why = err instanceof Error ? err.message : String(err);
        console.error(`[verdict-fault] ${why}`);
        track('verdict_fault', { why: why.slice(0, 200) });
        slot.innerHTML = serverFaultSheet();
        mounted();
        return;
      }
      const sheet = slot.querySelector('.sheet.dist');
      if (inPlace && sheet) {
        const tpl = document.createElement('template');
        tpl.innerHTML = html.trim();
        const next = tpl.content.firstElementChild;
        copyAnswerAttrs(next, sheet);
        for (const part of ['.sheet-peek', '.sheet-half', '.sheet-full', '.v-foot']) {
          const to = sheet.querySelector(part);
          const from = next.querySelector(part);
          if (to && from) to.innerHTML = from.innerHTML;
        }
      } else {
        slot.innerHTML = html;
      }
      // A repaint of the sheet must not wipe a correction that is open in its half detent.
      if (corr) paintCorrection();
      syncBars();
    }
    /** What is under the phone's clock: a pastel field, paper (a hollow answer) or the camera (lib/theme.js reads it). */
    function syncBars() {
      const page = cam.dataset.state === 'result' ? slot.querySelector('.vpage') : null;
      const bars = !page ? '' : page.dataset.conf === 'thin' ? 'paper' : 'field';
      if ((root.dataset.bars ?? '') !== bars) root.dataset.bars = bars;
    }
    /** The colour, the word and the confidence a sheet wears, taken from a fresh drawing of it. */
    function copyAnswerAttrs(from, to) {
      for (const a of ['data-tier', 'data-zone', 'data-conf', 'data-confidence']) to.setAttribute(a, from.getAttribute(a) ?? '');
      for (const a of ['data-great', 'data-trying']) {
        if (from.hasAttribute(a)) to.setAttribute(a, ''); else to.removeAttribute(a);
      }
    }
    /**
     * A price tried on the ruler. Only the parts that say the price are swapped, never the slider itself, so the
     * finger keeps its drag. Nothing is stored or sent: "Use" does that.
     */
    function tryPrice(input) {
      const v = asShown(usableVerdict(dist.raw));
      const own = dist.typedCents ?? v.shopper?.cents ?? null;
      dist.tryCents = priceAtStep(v, Number(input.value), own ?? goalCents(v));
      const sheet = input.closest('.vpage');
      const tpl = document.createElement('template');
      tpl.innerHTML = distributionSheet(dist.raw, {
        name: dist.name, thumb: scanThumb, typedCents: dist.typedCents, tryCents: dist.tryCents, still: true, sold: dist.sold ?? null, amount: dist.amount ?? null,
      }).trim();
      const next = tpl.content.firstElementChild;
      copyAnswerAttrs(next, sheet);
      for (const part of next.querySelectorAll('[data-live]')) {
        const to = sheet.querySelector(`[data-live="${part.getAttribute('data-live')}"]`);
        if (!to) continue;
        to.innerHTML = part.innerHTML;
        to.className = part.className;
        if (part.getAttribute('style')) to.setAttribute('style', part.getAttribute('style'));
      }
      const scale = sheet.querySelector('.ruler-scale');
      const fresh = next.querySelector('.ruler-scale');
      scale.setAttribute('style', fresh.getAttribute('style'));
      const mark = scale.querySelector('.ruler-mark');
      const freshMark = fresh.querySelector('.ruler-mark');
      // Sliding into another zone is felt, as a system picker is (Aurik: haptics; "think of what APPLE would do"). Not every step.
      const crossed = mark.getAttribute('data-z') !== freshMark.getAttribute('data-z');
      mark.textContent = freshMark.textContent;
      for (const a of ['data-bar', 'data-z']) mark.setAttribute(a, freshMark.getAttribute(a));
      if (crossed) { try { haptic('press'); } catch (err) { reportHapticFault(err, 'ruler'); } }
      input.setAttribute('aria-valuetext', fresh.querySelector('input').getAttribute('aria-valuetext'));
      scale.parentElement.setAttribute('aria-label', next.querySelector('.ruler').getAttribute('aria-label'));
    }

    /* The sheet moves between three detents: peek, half, full. A drag of more
       than 40px moves one detent in that direction (downward past peek
       dismisses); a tap on the grabber or head steps forward, wrapping from
       the sheet's own top detent back to peek. A sheet with no sheet-half or
       sheet-full content (the candidate sheet) has nowhere to go, so it just
       stays at peek. */
    const ORDER = ['peek', 'half', 'full'];
    function maxDetent(sheet) {
      if (sheet.classList.contains('vpage')) return 'peek'; // a page scrolls; there is nothing to open
      if (sheet.querySelector('.sheet-full')) return 'full';
      if (sheet.querySelector('.sheet-half')) return 'half';
      return 'peek';
    }
    function clampDetent(sheet, d) {
      const max = maxDetent(sheet);
      return ORDER.indexOf(d) > ORDER.indexOf(max) ? max : d;
    }
    function stepUp(sheet, d) {
      const max = maxDetent(sheet);
      return ORDER[Math.min(ORDER.indexOf(d) + 1, ORDER.indexOf(max))];
    }
    function stepDown(d) {
      return ORDER[Math.max(ORDER.indexOf(d) - 1, 0)];
    }

    /**
     * The one place a detent is written. Every path -- drag, tap, arrow key,
     * the watch repaint -- goes through here, so the grabber's own name can
     * never say the opposite of where the sheet actually is.
     */
    function setDetent(sheet, next) {
      const d = clampDetent(sheet, next);
      sheet.dataset.detent = d;
      syncGrabber(sheet);
      return d;
    }

    /**
     * The grabber's accessible name says what pressing it will DO, and that
     * changes with the detent: it steps up until the sheet is at its own top
     * detent and then wraps back to peek. `aria-expanded` was the obvious
     * alternative and it is the wrong shape here -- it has two values and this
     * control has three positions, so at half it would have to claim either
     * "expanded" (there is another detent above) or "collapsed" (the rail and
     * the seller list are already open), and both are false.
     */
    function syncGrabber(sheet) {
      fitSheet(sheet);
      const g = sheet.querySelector('button.grabber');
      if (!g) return;
      const at = clampDetent(sheet, sheet.dataset.detent || 'peek');
      g.setAttribute('aria-label', at === maxDetent(sheet) ? t('cam_back_to_summary') : t('cam_show_more'));
    }

    /**
     * Called after every sheet is written into the slot.
     *
     * Focus is the half of this that matters. The bottom bar slides away on
     * `data-state="result"` and `"choosing"` (which is right -- DESIGN.md wants
     * the brand pink off the verdict surface), so the shutter the user had just
     * pressed is gone from under the focus ring, and before this the focus went
     * with it: back to `body`, one screen away from everything the sheet
     * offers. The sheet itself takes it instead (`tabindex="-1"` on the
     * section, so it is a focus target and not a tab stop), which is the same
     * move a dialog makes and it puts the next Tab on the sheet's own first
     * control. `preferred` overrides that where a specific control is the
     * obvious landing -- the type-it field, or the button that was just
     * repainted underneath the user.
     */
    function mounted(preferred) {
      const sheet = slot.querySelector('.sheet');
      if (!sheet) return;
      syncGrabber(sheet);
      const target = (preferred && slot.querySelector(preferred)) || sheet;
      // preventScroll: `.sheet` is its own scroll container and it has just
      // animated in from translateY(100%). Letting focus scroll it lands the
      // user part way down a peek that is meant to open at its own top.
      target.focus?.({ preventScroll: true });
    }

    let dragFrom = null;
    root.addEventListener('pointerdown', (e) => {
      const sheet = e.target.closest('.sheet');
      if (!sheet || !e.target.closest('.grabber, .sheet-head')) return;
      dragFrom = { y: e.clientY, detent: clampDetent(sheet, sheet.dataset.detent || 'peek'), sheet };
      sheet.setPointerCapture?.(e.pointerId);
    }, { signal: listeners.signal });
    root.addEventListener('pointerup', (e) => {
      if (!dragFrom) return;
      const dy = e.clientY - dragFrom.y;
      const { sheet, detent } = dragFrom;
      dragFrom = null;
      if (dy < -40) setDetent(sheet, stepUp(sheet, detent));
      else if (dy > 40) {
        if (detent === 'peek') { reset(); return; }
        setDetent(sheet, stepDown(detent));
      } else {
        setDetent(sheet, detent === maxDetent(sheet) ? 'peek' : stepUp(sheet, detent));
      }
    }, { signal: listeners.signal });

    /*
     * The same three detents, from the keyboard.
     *
     * `grep -rn "keydown" public/js` returned zero hits repo-wide before this,
     * and the detents were `pointerdown`/`pointerup` only. Everything that
     * lives at half or full -- the price rail, the seller list, Correct it,
     * Share, both thumbs and Done -- was unreachable without a pointer. That is
     * not a rough edge on the feature; it is the feature missing for anyone on
     * a keyboard.
     *
     * Up and Down step one detent, which is the move the drag already makes.
     * Escape is the way out: back to peek from half or full, and out of the
     * sheet entirely from peek, which is exactly what a downward drag past peek
     * does. On a sheet with nowhere to go (the candidate list, the pad, the
     * going-rate card, the working wait, the type-it route) Escape is the only
     * one of the three that does anything, and it cancels the scan -- the same
     * thing their own close button does.
     *
     * Arrow keys inside a field belong to the field: the pad's "% off" and
     * "N for $" spinners step by one on Up and Down, and the type-it input
     * moves its caret. Only Escape is taken there, because a field you cannot
     * back out of without a mouse is the defect one layer down.
     *
     * Scrolling a long detent stays on Tab, PageUp and PageDown -- `.sheet` is
     * the scroll container and is focusable, so those reach it without the
     * arrows having to do two jobs.
     *
     * Nothing here animates, so there is nothing for prefers-reduced-motion to
     * turn off: a stepped detent is the same `data-detent` write the drag
     * makes, and camera.css's own reduced-motion block already drops the
     * transition on `.sheet-half` and `.sheet-full`.
     */
    // R-40/R-48: the item name opens by tap but is not a second button on the verdict's first position;
    // as a role="button" it answers Enter and Space the way a button would.
    root.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const el = e.target instanceof HTMLElement ? e.target.closest('[role="button"][data-act]') : null;
      if (!el || el.tagName === 'BUTTON') return;
      e.preventDefault();
      el.click();
    });
    root.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown' && e.key !== 'Escape') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const sheet = slot.querySelector('.sheet');
      if (!sheet) return;
      const inField = e.target instanceof HTMLElement
        && (e.target.closest('input, textarea, select') !== null || e.target.isContentEditable);
      if (inField && e.key !== 'Escape') return;

      const at = clampDetent(sheet, sheet.dataset.detent || 'peek');
      if (e.key === 'Escape') {
        e.preventDefault();
        if (dist?.tryCents && sheet.classList.contains('vpage')) { dist.tryCents = null; paintDistribution(true); return; }
        if (at === 'peek') { reset(); return; }
        setDetent(sheet, 'peek');
        // Back to peek means back to the top of the peek. A sheet left scrolled
        // where the full detent had it shows the verdict's middle.
        sheet.scrollTop = 0;
        return;
      }
      const next = e.key === 'ArrowUp' ? stepUp(sheet, at) : stepDown(at);
      if (next === at) return; // Already at an end. Let the key do whatever it would.
      e.preventDefault();
      setDetent(sheet, next);
    }, { signal: listeners.signal });

    // Backgrounded mid-scan: the tab was hidden (switched app, locked the
    // phone, answered a call) while a scan was open with no answer yet.
    // `{ signal: listeners.signal }` ties this to the same teardown as every
    // other listener above, so a screen change removes it along with them
    // rather than leaking one listener per camera mount.
    /*
     * The camera was off when this screen opened, the shopper did what the line says (Settings, Camera, on) and came
     * back. Nothing listened, so the drawn shelf stayed until they left the screen. Only while nothing is open: a name
     * being typed or an answer being read is worth more than the picture, and the next return asks again.
     */
    async function cameraAllowedSince() {
      if (dead || !eye || eye.live || cam.dataset.camera !== 'drawn' || cam.dataset.state !== 'idle') return;
      const state = await cameraSession.cameraPermission().catch(() => 'unsupported');
      if (state !== 'granted' || dead || cam.dataset.state !== 'idle' || cam.querySelector('.sheet')) return;
      ctx.replace('camera');
    }
    for (const e of ['playing', 'resize']) video.addEventListener(e, () => cameraSession.relayout(video), { signal: listeners.signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) trackScanAbandonedIfMidScan('backgrounded');
      else cameraSession.relayout(video);
      if (!document.hidden) void cameraAllowedSince();
    }, { signal: listeners.signal });

    /*
     * PICK ONE OF 3 (text-match.js). Mounted only when a text reader exists:
     * the native one (none yet, see `nativeTextReader`) or the development one
     * behind `?textmatch=dev`. With neither, `mountTextMatch` returns null
     * before touching anything and the camera is exactly what it was. A tapped
     * candidate runs the ordinary barcode scan with its barcode, from the
     * shelf-price question on; the route turns itself off on a 404.
     */
    const tmHost = document.createElement('div');
    tmHost.className = 'tm-slot';
    textMatch = mountTextMatch({
      host: tmHost,
      send: async (lines) => (privateCard(lines) !== null ? { kind: 'text_match', candidates: [], shelfPrice: null } : ctx.api.matchText(lines)),
      onPick: (code) => {
        if (dead || cam.dataset.state !== 'idle') return;
        track('text_match_pick', { code });
        void onBarcode({ value: code, format: 'text_match', frames: 0 });
      },
      /* 2026-11-14 (owner: the text scanning feature "still appears and does nothing"): the pick-of-3
         is a developer's tool until it gives a shopper a result. `native: null` means no reader, so
         nothing mounts and nothing is drawn; the Developer switch (or ?dev=1) brings it back. */
      native: devOn({ tagsOn: tagsOn() }) ? undefined : null,
    });
    if (textMatch) {
      cam.insertBefore(tmHost, slot);
      textMatch.setActive(!cam.dataset.state || cam.dataset.state === 'idle');
    }

    /*
     * Opened FOR something: the name field ("Type a name instead" on the subscription screen, which nothing here read until
     * 2026-12-29) or the pad on a saved item. The request leaves the address at once, so back and a reload find a plain
     * camera, and it waits one turn, so the router has put focus on this screen before the sheet takes it.
     */
    const { open: openFor, code: openCode } = ctx.params ?? {};
    if (openFor) {
      history.replaceState({ id: 'camera', params: {} }, '', '?s=camera');
      setTimeout(() => {
        if (dead || cam.dataset.state !== 'idle') return;
        if (openFor === 'type-name') openManualSearch();
        else if (openFor === 'price' && hasValidCheckDigit(openCode)) {
          track('saved_check_again', { code: openCode });
          askPriceFirst({ kind: 'barcode', code: openCode, label: store.get().watchlist.find((w) => w.id === openCode)?.label ?? null });
        }
      }, 0);
    }

    return () => {
      // Leaving the camera screen entirely (navigated elsewhere) while a scan
      // was open with no answer yet. Before `dead = true` and the rest of
      // teardown so `cam.dataset.state` is still whatever it was left in.
      trackScanAbandonedIfMidScan('left_screen');
      clearTimeout(saveCloseTimer);
      dead = true;
      reviewPrompter.cancel();
      clearTimeout(followUpTimer);
      listeners.abort();
      textMatch?.stop();
      unsub();
      stopTagWatch();
      eye?.stop();
      stopCamera(stream);
      stopWords();
      stopPackWords();
      stopCaptureQueue();
      stopShelfCapture();
      clearTimeout(hintTimer);
      clearTimeout(scanPressTimer);
      stopBarcodeLook();
      clearTimeout(torchAckTimer);
      torchAckActive = false;
      pendingEscalation = null;
      clearTimeout(corrToastTimer);
      clearTimeout(suggestTimer);
      clearInterval(retryCountdownTimer);
    };
  },
};
