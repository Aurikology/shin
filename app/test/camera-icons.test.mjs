/**
 * 2026-09-19, the owner's words: "the take photo button and the scan barcode
 * button should all be icons and they shouldn't be separate tabs that need to be
 * clicked on. Simply click the scan button to scan barcode and photo button to
 * take photo." A small keyboard icon for the typed-name search was added beside
 * them.
 *
 * So the camera has no scan mode. Three icon buttons are always on it: the
 * barcode button, the shutter (a photo) and the keyboard button. What is pinned
 * here:
 *
 *   1. all three are there, inline SVG, each with an aria-label that exists in
 *      English AND French, and no tab, mode toggle or text button is left;
 *   2. the tap targets are at least 44px, the keyboard one the smallest;
 *   3. pressing each one does the right thing. The click dispatch and the
 *      no-barcode answer live inside camera.js's render closure, which needs a
 *      browser to run, so their source is cut out and RUN here against stubs
 *      rather than only pattern-matched;
 *   4. pressing the barcode button with nothing read answers with a coaching
 *      line, in every attitude and both languages.
 *
 * That the layout looks right on a phone, and that a tap reaches the handler, is
 * NOT verified here: it needs a phone.
 */
import { privateCard } from '../public/js/private-card.js';
import { test } from 'node:test';
import { cameraSource } from './camera-source.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { TABLES } from '../public/js/ui-strings.js';
import { LINES_FR } from '../public/js/voice-fr.js';
import { captureAllowed } from '../public/js/screens/camera.js';
import { printedCode, aimsAtCode, wordsAbout } from '../public/js/words-read.js';
import { storesOwnCode } from '../public/js/lib/gtin.js';

const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const CAMERA = cameraSource();
const CSS = read('../public/css/screens/camera.css');
const TOKENS = read('../public/css/tokens.css');
const VOICE = read('../public/js/voice.js');

/** A slice between two literal markers that FAILS LOUDLY rather than running away. */
function between(text, from, to, what) {
  const a = text.indexOf(from);
  assert.notEqual(a, -1, `${what}: the opening marker ${JSON.stringify(from)} is gone`);
  const b = text.indexOf(to, a + from.length);
  assert.notEqual(b, -1, `${what}: the closing marker ${JSON.stringify(to)} is gone`);
  const slice = text.slice(a, b);
  assert.ok(slice.length < text.length / 2, `${what}: the slice is over half the file, so it swept past its end`);
  return slice;
}

const BAR = between(CAMERA, '<div class="cam-bar">', '</div>\n      </div>', 'the bottom bar');
// Build 7 R-98: the keyboard button moved from the bar to the top band, so the bar keeps three items.
const TOP = between(CAMERA, '<div class="cam-top">', '<div class="reticle"', 'the top band');
const CONTROLS = TOP + BAR;

// The icon-only ones: [class, data-act, the ui-strings key of the aria-label].
const ICONS = [
  // Amended 2026-12-20 (the receipt design): the scan control carries its words, "Check price", so it has its own test below.
  ['shutter', 'shoot', 'cam_shutter'],
  ['cam-round" data-act="progress', 'progress', 'nav_progress'],
  ['cam-round" data-act="manual-search', 'manual-search', 'cam_find'],
];

/** The markup of one button, from its opening tag to its closing one. */
function button(cls) {
  const at = CONTROLS.indexOf(`class="${cls}"`);
  assert.notEqual(at, -1, `the .${cls} button is not on the camera`);
  const open = CONTROLS.lastIndexOf('<button', at);
  return CONTROLS.slice(open, CONTROLS.indexOf('</button>', at) + '</button>'.length);
}

/* ---------------------------------------------- 1. present, labelled, icons */

test('the barcode, camera and keyboard icon buttons are all on the camera, in that order', () => {
  const order = [...BAR.matchAll(/data-act="([\w-]+)"/g)].map((m) => m[1]);
  /* Build 7 R-98 (the bar keeps three items, as the pages do): the keyboard button moved to the top band,
     beside the torch, so the bar is Saved, the scan control, the shutter (only while the photo flag is on), You. */
  // Amended 2026-12-20 (the receipt design): settings, logo and light on top; Activity, Check price and Find a product below.
  assert.deepEqual(order, ['progress', 'scan-barcode', 'shoot', 'manual-search']);
  // Amended 2026-11-25 (Aurik, build 12: "the settings page button is an x at the top left"): the X is now the Settings gear.
  // Amended 2026-11-25 (Aurik: "users can see how many scans remaining they have"): the scans-left pill sits under the band.
  assert.deepEqual([...TOP.matchAll(/data-act="([\w-]+)"/g)].map((m) => m[1]), ['you', 'torch', 'scan-meter']);
});

test('each is an inline SVG with an aria-label, no text, no image and none hidden', () => {
  for (const [cls, act, key] of ICONS) {
    const html = button(cls);
    assert.ok(html.includes(`data-act="${act}"`), `.${cls} lost its action`);
    assert.ok(html.includes(`aria-label="\${escapeHtml(t('${key}'))}"`), `.${cls} has no aria-label read from ${key}`);
    assert.match(html, /\$\{icon\('[a-z]+', \d+\)\}/, `.${cls} does not draw one of the app's own icons (lib/icons.js: inline, aria-hidden)`);
    assert.ok(!/<img|<use|url\(/.test(html), `.${cls} draws its icon from an image or a sprite instead of inline`);
    assert.ok(!/(^|\s)hidden(\s|>|=)/.test(html.slice(0, html.indexOf('>') + 1)), `.${cls} starts hidden, so there is a step before it can be pressed`);
    const text = html.replace(/\$\{icon\([^)]*\)\}/g, '').replace(/<[^>]+>/g, '').trim();
    assert.equal(text, '', `.${cls} carries visible text: ${JSON.stringify(text)}`);
  }
});

test('the three aria-labels exist in English AND French, are different from each other, and French is not English', () => {
  const seen = { en: new Set(), fr: new Set() };
  for (const [, , key] of ICONS) {
    for (const lang of ['en', 'fr']) {
      const v = TABLES[lang][key];
      assert.equal(typeof v, 'string', `${key} is missing from the ${lang} table`);
      assert.ok(v.trim().length > 2, `${key} is empty in ${lang}`);
      assert.ok(!v.includes('\u2014'), `${key} contains an em dash in ${lang}`);
      seen[lang].add(v);
    }
    assert.notEqual(TABLES.en[key], TABLES.fr[key], `${key} is the English text in the French table`);
  }
  assert.equal(seen.en.size, ICONS.length, 'two of the icon buttons share one English name');
  assert.equal(seen.fr.size, ICONS.length, 'two of the icon buttons share one French name');
});

test('no tab, mode toggle or "Scan barcode" text button is left', () => {
  assert.ok(!CAMERA.includes('cam-mode-btn'), '.cam-mode-btn tabs are back in camera.js');
  assert.ok(!CSS.includes('cam-mode-btn'), '.cam-mode-btn is still styled');
  assert.ok(!/data-act="scan-mode"|data-mode=|class="cam-mode"/.test(CAMERA), 'a mode toggle is back on the camera');
  assert.ok(!/scanMode|setScanMode/.test(CAMERA), 'a scan mode variable is back');
});

test('the scan control shows its words, in both languages, and they are its name', () => {
  const html = button('scan-code-btn');
  assert.ok(html.includes("<span>${escapeHtml(t('cam_scan_barcode'))}</span>"), 'the scan control lost its words');
  assert.ok(!/aria-label/.test(html), 'a second name hides the visible one from a screen reader');
  assert.equal(TABLES.en.cam_scan_barcode, 'Check price');
  assert.equal(TABLES.fr.cam_scan_barcode, 'Vérifier le prix');
});

/* --------------------------------------------------------- 2. tap targets */

/** The px value a rule gives one property, or a var() it resolves through tokens.css. */
function px(sel, prop) {
  const m = CSS.match(new RegExp(`^${sel.replace('.', '\\.')} \\{([^}]*)\\}`, 'm'));
  assert.ok(m, `${sel} has no rule`);
  const v = m[1].match(new RegExp(`(?:^|[\\s;])${prop}:\\s*([^;]+);`));
  assert.ok(v, `${sel} sets no ${prop}`);
  const raw = v[1].trim();
  const token = raw.match(/^var\((--[\w-]+)\)$/);
  const text = token ? TOKENS.match(new RegExp(`${token[1]}:\\s*([\\d.]+)px`))?.[1] : raw.replace('px', '');
  assert.ok(text && Number.isFinite(Number(text)), `${sel} ${prop} is ${raw}, which is not a plain px size`);
  return Number(text);
}

test('every icon button is at least 44px each way, and the scan control is the widest thing on the bar', () => {
  for (const sel of ['.cam-round', '.shutter']) {
    const w = px(sel, 'width');
    const h = px(sel, 'height');
    assert.ok(w >= 44 && h >= 44, `${sel} is ${w}x${h}, under the 44px tap floor`);
  }
  assert.ok(px('.scan-code-btn', 'height') >= 44, 'the scan control is under the tap floor');
  assert.match(CSS, /^\.scan-code-btn \{[^}]*flex: 1;/m, 'the scan control no longer takes the space the round buttons leave');
});

/* ------------------------------------------------ 3. pressing does the work */

// The click dispatch's own source, run against stubs. `act` is what the tapped
// button's data-act says; everything else is what the closure would have in
// scope. `out` receives the closure's `barcodeReady` afterwards so the "the code
// left the frame" branch can be seen too. Built on first use, so each test that
// needs it fails on its own if the source it cuts from has moved.
const runDispatch = (...args) => new Function(
  'act', 'cam', 'track', 'eye', 'paintBarcodeButton', 'sayNoBarcode', 'buzz', 'openManualSearch', 'shoot', 'btn', 'out',
  'captureAllowed', 'lastCaptureAt', 'root', 'stopBarcodeLook', 'setInterval', 'BARCODE_LOOK_MS', 'words',
  `let barcodeReady = { value: '0123456789012' }; let barcodeLook = null; let held = null, padOnScan = false, wordsFor = words.about, wordsRead = null, scanThumb = null, video = null; const dead = false, WORDS_AFTER_MS = 0, READ_MAX_MS = -500;\nconst { storesOwnCode, frameFault, readWords, printedCode, aimsAtCode, wordsAbout, askWords, onBarcode, privateCard, captureHaptic } = words, dropHeld = () => {}, captureThumb = () => null;\ntry {\n${
    between(CAMERA, "      if (act === 'shoot') { shoot(); return; }", "      if (act === 'watchlist')", 'the click dispatch')
  }\n} finally { Object.defineProperty(out, 'barcodeReady', { get: () => barcodeReady }); }`,
)(...args);

// `lastCaptureAt` defaults to 0, which `captureAllowed` (item 8, the real
// export, not a stub) treats as "nothing captured yet" and always allows;
// these tests are about the barcode/eye wiring, not the throttle, so they
// run as if the last capture was long enough ago.
function press(act, { state = 'idle', sent = true, noEye = false, lastCaptureAt = 0, later = [], read = null, about = null } = {}) {
  const log = [];
  // `sent` answers the press; `later` answers each tick of the look that follows a miss.
  const answers = [sent, ...later];
  const eye = noEye ? undefined : { scanBarcode: () => { log.push('eye.scanBarcode'); return answers.length > 1 ? answers.shift() : answers[0]; } };
  const out = {};
  const ticks = [];
  const btnEl = { classList: { add: (c) => log.push(`add:${c}`) }, setAttribute: () => {} };
  runDispatch(
    act,
    { dataset: { state } },
    (name) => log.push(`track:${name}`),
    eye,
    () => log.push('paint'),
    () => log.push('sayNoBarcode'),
    () => log.push('buzz'),
    () => log.push('openManualSearch'),
    () => log.push('shoot'),
    { dataset: { act } },
    out,
    captureAllowed,
    lastCaptureAt,
    { querySelector: () => btnEl },
    () => log.push('stopLook'),
    (fn) => { ticks.push(fn); return 1; },
    0, // the look runs out on its first tick, so a test steps it by hand
    {
      // `read`: the words the phone hands back, already read; null is a phone with no reader.
      readWords: () => (read ? { done: { then: (fn) => fn({ lines: read }) }, stop: () => {} } : null),
      storesOwnCode, printedCode, aimsAtCode, wordsAbout, frameFault: () => null,
      about,
      askWords: (lines, o) => log.push(`askWords:${lines.join('/')}${about ? `:${o.code}:${o.cents}` : ''}`),
      privateCard,
      captureHaptic: () => log.push('tick'),
      onBarcode: ({ value }) => log.push(`onBarcode:${value}`),
    },
  );
  for (let i = 0; i < ticks.length; i += 1) ticks[i]();
  return { log, ready: out.barcodeReady };
}

test('pressing the camera icon takes the photo, and nothing else', () => {
  assert.deepEqual(press('shoot').log, ['shoot']);
});

test('pressing the keyboard icon opens the typed-name search, and nothing else', () => {
  assert.deepEqual(press('manual-search').log, ['openManualSearch']);
});

test('pressing the barcode icon takes the code the eye has read', () => {
  const { log, ready } = press('scan-barcode', { sent: true });
  // UX build 1 (R-4): no buzz on the press; the capture haptic fires in onBarcode after the frame freezes.
  assert.deepEqual(log, ['track:barcode_scan_pressed', 'eye.scanBarcode'], 'the press did not go to the eye, or answered as if nothing was read');
  assert.notEqual(ready, null, 'a successful read dropped the ready code before the read landed');
});

test('pressing the barcode icon with nothing read answers with the coaching line instead of doing nothing', () => {
  // Amended 2026-11-10 (build 6, "if you click it nothing happens"): the press shows it is looking,
  // asks again for BARCODE_LOOK_MS, and coaches only once the look runs out.
  const { log, ready } = press('scan-barcode', { sent: false });
  assert.deepEqual(log, ['track:barcode_scan_pressed', 'eye.scanBarcode', 'add:is-looking', 'eye.scanBarcode', 'stopLook', 'paint', 'sayNoBarcode']);
  assert.equal(ready, null, 'the button still thinks a code is ready after the eye said there is none');
  assert.deepEqual(press('scan-barcode', { noEye: true }).log, ['track:barcode_scan_pressed', 'paint', 'sayNoBarcode'],
    'a camera with no eye leaves the press unanswered');
});

test('a code that settles while the press is looking fires, with no coaching line', () => {
  const { log } = press('scan-barcode', { sent: false, later: [true] });
  assert.deepEqual(log, ['track:barcode_scan_pressed', 'eye.scanBarcode', 'add:is-looking', 'eye.scanBarcode', 'stopLook']);
});

test('one press, no barcode, words in view: the words are priced (Jamin, 2026-12-26: "people will think it can scan everything")', () => {
  assert.deepEqual(press('scan-barcode', { sent: false, read: ['NIKE', 'AIR MAX 90'] }).log.slice(-3), ['stopLook', 'tick', 'askWords:NIKE/AIR MAX 90']);
});

test('"Read the package" prices the words for its barcode, and lets it go once the shopper has walked on (D-403)', () => {
  const at = (ago) => press('scan-barcode', { sent: false, read: ['NIKE', 'AIR MAX 90'], about: { code: '0068100084245', cents: 499, at: Date.now() - ago } }).log.at(-1);
  assert.equal(at(5_000), 'askWords:NIKE/AIR MAX 90:0068100084245:499');
  assert.equal(at(600_000), 'askWords:NIKE/AIR MAX 90:null:null', 'a shoe box took the last package\'s barcode and price');
});

test('a bank card held up is not taken, so nothing is felt (2026-12-26)', () => {
  const { log } = press('scan-barcode', { sent: false, read: ['VISA', '4111 1111 1111 1111', 'VALID THRU 09/28'] });
  assert.ok(log.some((l) => l.startsWith('askWords')), 'setup: the words never arrived');
  assert.equal(log.includes('tick'), false);
});

test('a barcode that settles while the words are being read still wins', () => {
  const { log } = press('scan-barcode', { sent: false, later: [true], read: ['CAMPBELL'] });
  assert.equal(log.some((l) => l.startsWith('askWords')), false);
});

test('the digits printed under the bars are the barcode, not words to price', () => {
  const { log } = press('scan-barcode', { sent: false, read: ['Soup', '4 006381 333931'] });
  assert.deepEqual(log.slice(-2), ['stopLook', 'onBarcode:4006381333931']);
});

test('neither scan button fires under a sheet that is already up', () => {
  for (const state of ['framing', 'reading', 'asking', 'texting', 'result', 'choosing']) {
    assert.deepEqual(press('scan-barcode', { state }).log, [], `the barcode button fired in ${state}`);
  }
  assert.ok(between(CAMERA, '    function openManualSearch() {', '    /**\n     * Whether the eye is decoding', 'openManualSearch')
    .includes("if (cam.dataset.state !== 'idle') return;"), 'the keyboard button opens over a sheet that is up');
  assert.ok(between(CAMERA, '    function shoot() {', '      clearTimeout(hintTimer);', 'shoot')
    .includes("if (cam.dataset.state !== 'idle') return;"), 'the shutter fires over a sheet that is up');
});

/*
 * Item 8 (scanner-build-order-2026-09-19.md): a second scan request cannot
 * fire while one is in flight, and there is a minimum interval between
 * captures. The in-flight half is `cam.dataset.state !== 'idle'`, pinned
 * above. This is the min-interval half, using the real exported
 * `captureAllowed` (failure.md D8) rather than a stub, so a change to its
 * arithmetic that breaks the guard breaks this test too.
 */
test('the barcode button is throttled by the same minimum interval as the shutter', () => {
  const now = Date.now();
  assert.deepEqual(press('scan-barcode', { lastCaptureAt: now }).log, [],
    'a barcode press right after the last capture was not throttled');
  assert.deepEqual(press('scan-barcode', { lastCaptureAt: 0 }).log,
    ['track:barcode_scan_pressed', 'eye.scanBarcode'],
    'lastCaptureAt of 0 (nothing captured yet) must still be allowed');
});

/* ------------------------------------------ 4. the answer to an empty press */

const makeSay = (ctx) => new Function(
  'ctx',
  `const { dockSay, track, COACH_LINES, showAimHint, armHintEscalation, cam, setTimeout, clearTimeout, FLAGS, packTextReader, frameFault, sayMiss } = ctx;
   const video = null;
   let scanPressTimer = null; let hintTimer = null; let dead = false; let coachKey = ctx.coachKey;
   ${between(CAMERA, '    function sayNoBarcode() {', '    /**\n     * The state, and with it', 'sayNoBarcode')}
   return sayNoBarcode;`,
)(ctx);

function harness({ coachKey = null, state = 'idle', photoId = false, reader = null, fault = null } = {}) {
  const log = [];
  const timers = [];
  const ctx = {
    coachKey,
    // FLAGS.photoId (2026-09-21): off in the MVP, where the line names the
    // barcode as the only way in; on, it is the older "no barcode read yet".
    FLAGS: { photoId },
    cam: { dataset: { state } },
    COACH_LINES: { hold: 'cam_hold_still' },
    packTextReader: () => reader,
    frameFault: () => fault,
    sayMiss: (ending) => log.push(['sayMiss', ending]),
    dockSay: (...a) => log.push(['dockSay', a[0], a[1], a[3]]),
    track: (name, props) => log.push(['track', name, props?.key]),
    showAimHint: () => log.push(['showAimHint']),
    armHintEscalation: () => log.push(['armHintEscalation']),
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
  };
  return { say: makeSay(ctx), log, timers, ctx };
}

test('with nothing read, the docked face says to point at a barcode, then the aim hint comes back', () => {
  const h = harness();
  h.say();
  assert.deepEqual(h.log, [['track', 'coaching_line_shown', 'no_barcode'], ['dockSay', 'asking', 'cam_point_barcode', 'nudge-arrive']]);
  // A phone that reads words says what was wrong with the picture, or that it saw no words (2026-12-26).
  for (const [fault, ending] of [[null, 'nothing_read'], ['dark', 'dark'], ['blurry', 'blurry']]) {
    const reads = harness({ reader: {}, fault });
    reads.say();
    assert.deepEqual(reads.log[1], ['sayMiss', ending]);
  }
  const on = harness({ photoId: true });
  on.say();
  assert.deepEqual(on.log[1], ['dockSay', 'asking', 'cam_no_barcode', 'nudge-arrive'], 'with the photo route on, the older line is gone');
  assert.equal(h.timers.length, 1, 'the line never gives way to the aim hint');
  h.timers[0].fn();
  assert.deepEqual(h.log.slice(2), [['showAimHint'], ['armHintEscalation']]);
  // A scan that started in the meantime is not talked over.
  const busy = harness({ state: 'framing' });
  busy.say();
  busy.timers[0].fn();
  assert.deepEqual(busy.log.slice(2), [], 'the aim hint came back on top of a scan');
});

test('a measured coaching line already on screen is said again rather than talked over', () => {
  const h = harness({ coachKey: 'hold' });
  h.say();
  assert.deepEqual(h.log, [['dockSay', 'asking', 'cam_hold_still', 'nudge-arrive']]);
  assert.equal(h.timers.length, 0);
});

test('the no-barcode line exists in all three attitudes, in English and French, with no em dash and no blame', () => {
  const at = VOICE.indexOf('  cam_no_barcode: {');
  assert.notEqual(at, -1, 'voice.js has no cam_no_barcode');
  const en = VOICE.slice(at, VOICE.indexOf('\n  },', at));
  for (const attitude of ['deadpan', 'warm', 'blunt']) {
    assert.match(en, new RegExp(`${attitude}: \\(\\) =>`), `cam_no_barcode has no ${attitude} in English`);
    assert.equal(typeof LINES_FR.cam_no_barcode?.[attitude], 'function', `cam_no_barcode has no ${attitude} in French`);
    const fr = LINES_FR.cam_no_barcode[attitude]();
    assert.ok(fr.length > 10 && !fr.includes('\u2014'), `the French ${attitude} line is empty or has an em dash`);
    assert.doesNotMatch(fr, /Point at|Hold\b/, `the French ${attitude} line is the English one`);
  }
  assert.ok(!en.includes('\u2014'), 'cam_no_barcode contains an em dash');
  assert.doesNotMatch(en, /\byou\b|\byour\b|\bwrong\b|\bfault\b/i, 'cam_no_barcode talks about the person');
});

/* ------------------------------------ 5. what the bar now has to fit into */

test('the price tag hint still rides on the photo scan, and the barcode button still reaches the same eye', () => {
  const fn = between(CAMERA, '    function submitScanPrice(cents) {', '    /** The barcode\'s identification', 'submitScanPrice');
  assert.ok(fn.includes("...(pending.kind === 'photo' ? { hint: 'price_tag' } : {}),"), 'the camera button no longer sends the price tag hint');
  assert.ok(CAMERA.includes("askPriceFirst({ kind: 'photo', crop });"), 'a shutter photo no longer asks the shelf price first');
  assert.ok(between(CAMERA, '    async function onBarcode(read) {', '    /** What the name preview said', 'onBarcode').includes('openHeldPad();'), 'a pressed barcode no longer opens the price pad');
});
