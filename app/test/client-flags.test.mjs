/**
 * The four MVP switches (2026-09-21, docs/mvp-plan.md "What ships OFF"):
 * onboarding, photoId, languages and market, all off, each kept in the code
 * and reversible by one value in flags.js.
 *
 * Each test here was run once against a deliberately broken client and seen to
 * fail before it was trusted (firstScreen ignoring the flag; applyFlags pinning
 * nothing; the shutter left on the camera; the shoot() guard removed; the
 * You screen still drawing the language and market rows).
 */
import { test } from 'node:test';
import { cameraSource } from './camera-source.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

const storage = makeStorage();
installBrowser({ doc: makeDocument(), storage });

const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const CAMERA = cameraSource();

function between(text, from, to, what) {
  const a = text.indexOf(from);
  assert.notEqual(a, -1, `${what}: the opening marker is gone`);
  const b = text.indexOf(to, a + from.length);
  assert.notEqual(b, -1, `${what}: the closing marker is gone`);
  return text.slice(a, b);
}

const calls = [];
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), init });
  return { ok: true, status: 200, json: async () => ({ product: null }) };
};

const { FLAGS } = await import('../public/js/flags.js');
const { applyFlags } = await import('../public/js/flags-boot.js');
const { firstScreen } = await import('../public/js/onboarding-flow.js');
const locale = await import('../public/js/lib/locale.js');
const store = await import('../public/js/store.js');
const api = await import('../public/js/api.js');
const { t } = await import('../public/js/ui-strings.js');
const youModule = await import('../public/js/screens/you.js');

// Amended 2026-11-22: Aurik switched the welcome flow back on as five screens (onboarding-flow.js FLOW); the other three stay off.
// Amended 2026-11-26 (legal review C, Charter ss.50.2, 52.1, 55): French is ON, so a Quebec phone gets the app and the terms in French.
test('the four MVP switches exist; photo ID and market are off, the welcome and French are on', () => {
  assert.equal(FLAGS.onboarding, true, 'FLAGS.onboarding is not on');
  assert.equal(FLAGS.languages, true, 'FLAGS.languages is not on: a French phone would get English');
  for (const k of ['photoId', 'market']) {
    assert.equal(FLAGS[k], false, `FLAGS.${k} is not off`);
  }
});

test('onboarding off: a fresh install goes Permissions, Camera (Consent only with photos on), and never to setup', () => {
  /* The camera and location ask is NOT dropped with the welcome flow, which
     it was when this switch first shipped. It is step 24 INSIDE that flow, so
     switching the flow off took it off too and a fresh install was never
     asked; screens/permissions.js is that step standing on its own, and
     `permissionsSeen` is what says this device has been asked. */
  // Amended 2026-11-22: Aurik switched the welcome flow back on as five screens (onboarding-flow.js FLOW), so the off order is asked for by name.
  assert.equal(firstScreen({}, { onboarding: false, photoId: false }), 'permissions');
  assert.equal(firstScreen({ permissionsSeen: true }, { onboarding: false, photoId: false }), 'camera', 'photos off: the consent screen has no switch and is skipped (2026-11-21)');
  assert.equal(firstScreen({ permissionsSeen: true, consentSeen: true }, { onboarding: false, photoId: false }), 'camera');
  assert.equal(firstScreen({ permissionsSeen: true }, { onboarding: false, photoId: true }), 'camera', '2026-11-25: no consent screen, photos or not');
  assert.equal(firstScreen({ onboarding: { doneAt: 'x' }, permissionsSeen: true, consentSeen: false }, { onboarding: false, photoId: true }), 'camera');
  assert.equal(firstScreen({}, { onboarding: true }), 'onboarding', 'the flag no longer switches the welcome back on');
});

test('languages on: a French phone gets French, a stored choice wins; off pins English, whatever was stored or the phone asks for', () => {
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'fr-CA', languages: ['fr-CA'] }, writable: true, configurable: true });
  storage.removeItem('shin.locale');
  applyFlags();
  assert.equal(locale.localePinned(), false, 'the shipped build pins the locale');
  assert.equal(locale.locale(), 'fr', 'a French phone does not get French by default');
  assert.notEqual(t('try_again'), 'Try again', 'the chrome is still English on a French phone');
  storage.setItem('shin.locale', 'en');
  assert.equal(locale.locale(), 'en', 'the shopper\'s own pick no longer wins');
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'en-CA', languages: ['en-CA'] }, writable: true, configurable: true });
  storage.removeItem('shin.locale');
  assert.equal(locale.locale(), 'en', 'an English phone does not get English');
  /* The switch still reverses: off pins English over everything. */
  storage.setItem('shin.locale', 'fr');
  applyFlags({ ...FLAGS, languages: false });
  assert.equal(locale.locale(), 'en', 'the locale is not pinned to English');
  assert.equal(locale.localePinned(), true);
  assert.equal(t('try_again'), 'Try again', 'the chrome is not English');
  storage.setItem('shin.locale', 'en');
  applyFlags();
});

test('market off: Canada on screen and on the wire, whatever was picked; on again restores the pick', async () => {
  store.setMarket('France', 'EUR');
  applyFlags({ ...FLAGS, languages: true, market: true });
  assert.equal(store.market().country, 'France');
  applyFlags();
  const m = store.market();
  assert.deepEqual({ country: m.country, currency: m.currency, code: m.code }, { country: 'Canada', currency: 'CAD', code: 'CA' });
  calls.length = 0;
  await api.identify({ gtin: '0123456789012' });
  const u = new URL(calls[0].url, 'http://x');
  assert.equal(u.searchParams.get('market'), 'Canada', 'the request still carries the stored market');
  assert.equal(u.searchParams.get('countryCode'), 'CA');
  assert.equal(store.get().market.country, 'France', 'the pin overwrote the stored choice instead of sitting over it');
});

/** Renders You to its markup; the wiring after the paint reaches for a DOM this stub does not have. */
function youMarkup(win) {
  const root = {
    innerHTML: '', dataset: {}, querySelector: () => null, querySelectorAll: () => [],
    addEventListener: () => {}, removeEventListener: () => {}, setAttribute: () => {}, closest: () => null, contains: () => false,
  };
  const prior = globalThis.window;
  if (win) globalThis.window = win;
  try {
    youModule.default.render(root, { api: { quota: () => new Promise(() => {}) }, go() {}, replace() {}, params: {}, build: 'test' });
  } catch { /* wiring, not markup */ }
  globalThis.window = prior;
  return root.innerHTML;
}

// Amended 2026-11-22: Aurik switched the welcome flow back on as five screens (onboarding-flow.js FLOW), so the welcome replay row is drawn again (You, Help).
test('You: no market row while it is off, the language row while French is on; the welcome replay is there; Manage subscription is there', () => {
  applyFlags({ ...FLAGS, languages: false });
  const off = youMarkup();
  assert.ok(!off.includes('data-locale='), 'the language row is drawn with the languages flag off');
  applyFlags();
  const html = youMarkup();
  assert.ok(html.length > 500, 'the You screen did not render');
  assert.ok(html.includes('data-locale="fr"'), 'the language row is missing with French on');
  assert.ok(!html.includes('data-act="market"'), 'the market picker row is still drawn');
  assert.ok(html.includes('data-act="welcome"'), 'the welcome replay row is gone while the welcome is on');
  /* D29: in a plain browser the store page is a dead end, so no Manage row. */
  assert.ok(!html.includes('data-manage-sub'), 'Manage subscription is drawn outside the store builds');
  assert.match(html, /data-quota-row hidden/, 'the quota row must wait for the server');
  const android = youMarkup({ Capacitor: { getPlatform: () => 'android' } });
  assert.match(android, /data-manage-sub/);
  assert.match(android, /Manage or cancel subscription/);

  applyFlags({ ...FLAGS, languages: true, market: true });
  const on = youMarkup();
  assert.ok(on.includes('data-locale="fr"') && on.includes('data-act="market"'), 'switching the flags back on did not bring the rows back');
  applyFlags();
});

test('Manage subscription opens the store the phone uses, and the quota line shows only a real limit', () => {
  const { manageSubscriptionUrl, quotaText } = youModule;
  assert.equal(manageSubscriptionUrl({ Capacitor: { getPlatform: () => 'ios' } }), 'https://apps.apple.com/account/subscriptions', 'the iPhone app ships (2026-11-17, legal review q14)');
  assert.equal(manageSubscriptionUrl({ Capacitor: { getPlatform: () => 'android' } }), 'https://play.google.com/store/account/subscriptions');
  assert.equal(manageSubscriptionUrl({ navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14)' } }), '', 'a browser tab on an Android phone is still not the store build');
  assert.equal(manageSubscriptionUrl({ navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)' } }), '');
  assert.equal(quotaText({ limit: 10, used: 3, remaining: 7, resetsAt: 'x', plus: false }), '7 of 10 free scans left this week');
  assert.equal(quotaText({ limit: null, used: 3, remaining: null, plus: false }), '', 'no limit set must show nothing');
  assert.equal(quotaText({ limit: null, remaining: null, plus: true }), 'Pexi Plus: 100 scans a week');
  assert.equal(quotaText({ limit: 100, used: 40, remaining: 60, plus: true }), '60 of 100 Pexi Plus scans left this week');
  assert.equal(quotaText({ limit: 100, used: 100, remaining: 0, plus: true }), '0 of 100 Pexi Plus scans left this week');
  assert.equal(quotaText(null), '');
});

test('photoId off: the camera takes the shutter off the bar and never takes or sends a photo', () => {
  assert.ok(CAMERA.includes("if (!FLAGS.photoId) root.querySelector('.cam-bar .shutter')?.remove();"), 'the shutter is left on the camera');

  // shoot(), run with the flag off: the coaching line, and no capture.
  const shoot = between(CAMERA, '    function shoot() {', '    /*\n     * Row 47, 48, 49, take', 'shoot');
  const log = [];
  const run = new Function('deps', `const { cam, FLAGS, sayNoBarcode, eye, setState, captureAllowed } = deps; let lastCaptureAt = 0; ${shoot}; return shoot;`)({
    cam: { dataset: { state: 'idle' } },
    FLAGS: { photoId: false },
    sayNoBarcode: () => log.push('sayNoBarcode'),
    eye: { live: true, capture: () => log.push('eye.capture') },
    setState: (s) => log.push(`setState:${s}`),
    captureAllowed: () => true,
  });
  run();
  assert.deepEqual(log, ['sayNoBarcode'], 'a shutter press with the photo route off took a picture');

  // A crop that arrives anyway is never turned into a photo scan.
  const capture = between(CAMERA, '    function handlePhotoCapture(crop) {', '    /** The photo', 'handlePhotoCapture');
  const asked = [];
  new Function('deps', `const { FLAGS, askPriceFirst } = deps; let dead = false; let barcodeInFlight = false; ${capture}; return handlePhotoCapture;`)({
    FLAGS: { photoId: false }, askPriceFirst: (p) => asked.push(p),
  })({ blob: 'x' });
  assert.deepEqual(asked, [], 'a crop was sent on to be priced as a photo');

  // Queued offline photos stay on the phone.
  assert.ok(CAMERA.includes('if (FLAGS.photoId) startCaptureQueue(sendQueuedCapture)'), 'queued photos are still sent');
});

/*
 * D-147, Jamin's ruling 2026-09-23: "Fix the barcode full photo." This test
 * used to pin the defect itself -- `!onBarcode.includes('FLAGS')` -- because
 * before the ruling a barcode read called `ctx.api.beginShutter?.(video)`
 * with no guard at all, the one call on this screen that ignored the flag.
 * It ran, was seen to pass against that unguarded code (the fail-before
 * evidence for the fix below), and is replaced here with the real question:
 * does a barcode read still look up its digits and open the price pad,
 * and does it now send a photo only when both `FLAGS.photoId` and the
 * shopper's own photo consent are on.
 *
 * `onBarcode` is run for real, the same way `shoot()` and
 * `handlePhotoCapture` are above: extracted and rebuilt with `new Function`
 * so the actual logic executes against mocked deps, not a string search.
 */
function runOnBarcode(flags, consentPhotos) {
  const src = between(CAMERA, '    async function onBarcode(read) {', '    /** What the name preview said', 'onBarcode');
  const calls = { beginShutter: [], track: [] };
  const deps = {
    cam: { dataset: { camera: 'live' } },
    video: { tag: 'the-video-element' },
    FLAGS: flags,
    store: { consent: () => ({ photos: consentPhotos }) },
    ctx: { api: { beginShutter: (v) => calls.beginShutter.push(v) } },
    track: (...a) => calls.track.push(a),
    captureThumb: () => 'thumb',
    // RULINGS.md "A scan never ends with no result": the frame is taken at the read and kept on the phone.
    captureFrame: () => 'frame',
    // The pack read is developer-only (2026-10-10): off, as for every shopper.
    packReadOn: () => false,
    openHeldPad: () => calls.opened.push(true),
    // 2026-12-20: the read sends the scan at once and holds its answer; the pad opens over it.
    beginHeld: (code) => { calls.sent.push(code); return {}; },
    cameraStartedAt: null,
    // UX build 1: the capture haptic and the 150 ms hold (the hold is 0 here so the test does not wait).
    haptic: (name) => calls.haptic.push(name),
    reportHapticFault: (err) => { throw err; },
    CAPTURE_HOLD_MS: 0,
    // UX build 5 (R-36): the name lookup at capture is its own function and its own tests.
    nameCapturedCode: () => {},
    // 2026-11-14: the first-run tip is marked seen at the first read; no preview answer is waiting here.
    markFirstRunTipSeen: () => {},
  };
  calls.haptic = []; calls.sent = []; calls.opened = [];
  const build = new Function('deps', `
    const { cam, video, FLAGS, store, ctx, track, captureThumb, captureFrame, packReadOn, openHeldPad, beginHeld: begin, cameraStartedAt, haptic, reportHapticFault, CAPTURE_HOLD_MS, nameCapturedCode, markFirstRunTipSeen } = deps;
    let captureName = null, held = null, padOnScan = true;
    const beginHeld = (code) => { held = begin(code); return held; }, heedPreview = () => false;
    const PREVIEW_WAIT_MS = 0, sessionMisses = { record: () => false };
    let dead = false, gen = 0;
    const stopBarcodeLook = () => {}; // 2026-11-10: a read ends any press still looking
    let packWords = null; const stopPackWords = () => {}, readWords = () => null, PACK_WORDS_MS = 0; // 2026-12-26: the words around the barcode
    store.nameOfCode = () => null;
    let barcodeInFlight = false, scanBarcode = null, hintTimer = null, scanPressTimer = null, torchAckTimer = null, torchAckActive = false, pendingEscalation = null, coachKey = null, scanThumb = null, scanFrame = null;
    ${src}
    return onBarcode;
  `);
  return { fn: build(deps), calls };
}

test('photoId off: a barcode read never calls beginShutter, whatever photo consent says', async () => {
  for (const consentPhotos of [false, true]) {
    const { fn, calls } = runOnBarcode({ photoId: false }, consentPhotos);
    await fn({ value: '012345678905', format: 'ean13', frames: 3 });
    assert.deepEqual(calls.beginShutter, [], `photoId off, consent photos=${consentPhotos}: a barcode read sent a frame (D-147)`);
    assert.deepEqual(calls.sent, ['012345678905'], 'the barcode digits are still what is looked up');
    assert.deepEqual(calls.opened, [true], 'a pressed scan still opens the price pad');
    assert.deepEqual(calls.haptic, ['barcode-captured'], 'a barcode read fires exactly the capture haptic');
  }
});

test('photoId on and photo consent on: a barcode read still sends the shutter frame', async () => {
  const { fn, calls } = runOnBarcode({ photoId: true }, true);
  await fn({ value: '012345678905', format: 'ean13', frames: 3 });
  assert.deepEqual(calls.beginShutter, [{ tag: 'the-video-element' }], 'the gate is not just a deletion: turning both switches on must still send the frame');
});

test('photoId on but photo consent off: a barcode read still never calls beginShutter', async () => {
  const { fn, calls } = runOnBarcode({ photoId: true }, false);
  await fn({ value: '012345678905', format: 'ean13', frames: 3 });
  assert.deepEqual(calls.beginShutter, [], 'the flag alone let a frame through with no consent');
});

test('the stale "collecting everything" comment defending the unconditional upload is gone', () => {
  const onBarcode = between(CAMERA, '    async function onBarcode(read) {', '    /**\n     * The pad, opened at scan time', 'onBarcode');
  assert.ok(
    !/Collecting everything\s*\n\s*\* means a barcode read is no longer the one path that leaves nothing/.test(onBarcode),
    'the comment defending the old unconditional upload is still here',
  );
  assert.match(onBarcode, /D-147/, 'the replacement comment does not name the defect it fixes');
  assert.match(onBarcode, /2026-09-23/, 'the replacement comment does not cite the ruling that changed this');
});

test('photoId off: submitScanPrice still resolves a barcode the same way', () => {
  const submit = between(CAMERA, '    function submitScanPrice(cents) {', '    async function resolveBarcode(', 'submitScanPrice');
  assert.ok(submit.includes("if (pending.kind === 'barcode') submitHeld(pending.code);"));
  assert.ok(!submit.includes('FLAGS'));
});
