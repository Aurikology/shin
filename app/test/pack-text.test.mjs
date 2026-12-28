/**
 * Jamin, 2026-12-25: "when inputting a product that pexi doesn't have, shouldn't the user be able to scan the text
 * on the package in order to input it that way instead of typing." And 2026-12-26: "when scanning, the text constantly
 * gets inputted into the input field which makes it unusable", so one press now reads once (words-read.js), and the
 * route is walked in a browser by scripts/words-walk.mjs. NOT verified here: how well a real phone reads a real
 * package, which only a TestFlight build can show.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraSource } from './camera-source.mjs';
import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });
const { packName, packTextReader } = await import('../public/js/pack-name.js');
const { readWords, printedCode, aimsAtCode, mainLines, READ_MAX_MS } = await import('../public/js/words-read.js');
const { textRouteSheet } = await import('../public/js/screens/camera.js');
const { FEATURES } = await import('../public/js/remote-status.js');
const { t } = await import('../public/js/ui-strings.js');
const CAMERA = cameraSource();

const line = (text, top, height) => ({ text, boundingBox: { left: 10, right: 400, top, bottom: top + height } });
const pack = (...lines) => ({ text: '', blocks: lines.map((l) => ({ lines: [l], boundingBox: l.boundingBox })) });

test('the name is the biggest words on the package, top to bottom, without the small print', () => {
  const r = pack(line('INGREDIENTS: WATER, COCONUT MILK, SUGAR', 700, 14), line('Coconut Palm', 100, 90), line('Coconut Drink', 220, 60), line('1.25 L', 320, 70), line('Best before 2027 01', 800, 16));
  assert.equal(packName(r), 'Coconut Palm Coconut Drink');
});

test('digits alone, a price or an empty frame is no name, and a long one stays inside a search', () => {
  assert.equal(packName(pack(line('6901347897432', 10, 90), line('$4.00', 200, 90))), '');
  assert.equal(packName({ blocks: [] }), '');
  assert.ok(packName(pack(line('word '.repeat(60), 10, 50))).length <= 80);
});

function rig() {
  let push = null; const timers = []; let stops = 0;
  const reader = { start: (fn) => { push = fn; }, stop: () => { stops += 1; push = null; } };
  const read = readWords({ reader, setTimer: (fn, ms) => timers.push({ fn, ms }), clearTimer: () => {} });
  return { ...read, timers, stops: () => stops, see: (...lines) => push?.(lines, { lines }) };
}

test('it hands back the best frame once the words stop getting better', async () => {
  const r = rig();
  r.see('PO'); r.see('POCKY', 'CHOCOLATE'); r.see('POCKY', 'CHOC');
  assert.deepEqual((await r.done).lines, ['POCKY', 'CHOCOLATE']);
  assert.equal(r.stops(), 1);
});

test('a frame with no letters is no reading, and the time limit ends it with what there is', async () => {
  const none = rig(); none.see('12', '%'); none.timers[0].fn();
  assert.equal(none.timers[0].ms, READ_MAX_MS);
  assert.equal(await none.done, null);
  const one = rig(); one.see('MILK'); one.timers[0].fn();
  assert.deepEqual((await one.done).lines, ['MILK']);
});

test('digits printed under the bars end it at once, and are the barcode', async () => {
  const r = rig(); r.see('Campbell', '0 63211 01243 9', 'SOUP');
  assert.equal(printedCode((await r.done).lines), printedCode(['063211012439']));
});

test('only a number whose check digit holds is a barcode', () => {
  assert.equal(printedCode(['4 006381 333931']), '4006381333931');
  assert.equal(printedCode(['4006381333932']), null);
  assert.equal(printedCode(['4500 1234 5678 9010']), null, 'a card number is not a barcode');
  assert.equal(aimsAtCode(['006381']), true);
  assert.equal(aimsAtCode(['500 ml']), false);
});

test('stopping early hands back nothing and reads no more', async () => {
  const r = rig(); r.see('POCKY'); r.stop(); r.see('POCKY');
  assert.equal(await r.done, null);
  assert.equal(r.stops(), 1);
});

test('the button is there only where the phone can read text, and the server can switch it off', () => {
  assert.equal(packTextReader(), null, 'a browser has no reader');
  assert.equal(readWords({ reader: null }), null);
  assert.doesNotMatch(textRouteSheet(), /pack-text/);
  const html = textRouteSheet('', { packText: true });
  assert.match(html, /<button type="button"[^>]*data-act="pack-text"/);
  assert.ok(html.includes(t('pack_text_scan')));
  assert.deepEqual(FEATURES.packtext, { hide: ['pack-text'] });
});

test('nothing read by the camera is ever written over what the shopper typed', () => {
  assert.doesNotMatch(CAMERA, /createPackText|paintPackText/);
  assert.match(CAMERA, /stopCamera\(stream\);\s*stopWords\(\);/);
});

test('a pack covered in small print is asked about by its biggest lines, in reading order', () => {
  const box = (text, h, i) => ({ text, boundingBox: { left: 0, top: i * 50, right: 100, bottom: i * 50 + h } });
  const small = Array.from({ length: 50 }, (_, i) => `small print ${i}`);
  const pack = [...small.slice(0, 40), 'THAI HOM MALI  RICE', ...small.slice(40), '7.0 kg'];
  const result = { blocks: [{ lines: pack.map((t, i) => box(t, t.startsWith('small') ? 9 : 60, i)) }] };
  const lines = pack.map((t) => t.replace(/\s+/g, ' '));
  const sent = mainLines(lines, result);
  assert.equal(sent.length, 24);
  assert.deepEqual(sent.slice(-2), ['THAI HOM MALI RICE', '7.0 kg']);
  assert.deepEqual(mainLines(['Kumquat', '$3.98'], result), ['Kumquat', '$3.98'], 'a tag is sent whole');
  assert.deepEqual(mainLines(lines, null), lines, 'with no sizes to go by, everything is sent');
});
