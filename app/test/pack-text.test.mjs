/**
 * Jamin, 2026-12-25: "when inputting a product that pexi doesn't have, shouldn't the user be able to scan the text
 * on the package in order to input it that way instead of typing." NOT verified here: how well a real phone reads a
 * real package, which only a TestFlight build can show.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraSource } from './camera-source.mjs';
import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });
const { packName, createPackText, packTextReader, READ_MS } = await import('../public/js/pack-name.js');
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
  const scan = createPackText({ reader, setTimer: (fn, ms) => timers.push({ fn, ms }), clearTimer: () => { timers.length = 0; } });
  return { scan, timers, stops: () => stops, see: (r) => push?.([], r) };
}

test('each new name is handed on once, and it stops by itself', () => {
  const r = rig(); const names = []; const ends = [];
  assert.equal(r.scan.start({ onName: (n) => names.push(n), onEnd: (f) => ends.push(f) }), true);
  assert.equal(r.scan.start({ onName() {}, onEnd() {} }), false, 'a second reading started over the first');
  r.see(pack(line('Pocky', 10, 80))); r.see(pack(line('Pocky', 10, 80))); r.see(pack(line('Pocky', 10, 80), line('Chocolate', 100, 60)));
  assert.deepEqual(names, ['Pocky', 'Pocky Chocolate']);
  assert.equal(r.timers[0].ms, READ_MS);
  r.timers[0].fn();
  assert.deepEqual([ends, r.stops(), r.scan.running()], [[true], 1, false]);
});

test('stopping early says nothing and reads no more', () => {
  const r = rig(); const got = [];
  r.scan.start({ onName: (n) => got.push(n), onEnd: () => got.push('end') });
  r.scan.stop(); r.see(pack(line('Pocky', 10, 80)));
  assert.deepEqual(got, []);
  assert.equal(r.stops(), 1);
});

test('the button is there only where the phone can read text, and the server can switch it off', () => {
  assert.equal(packTextReader(), null, 'a browser has no reader');
  assert.doesNotMatch(textRouteSheet(), /pack-text/);
  const html = textRouteSheet('', { packText: true });
  assert.match(html, /<button type="button"[^>]*data-act="pack-text"/);
  assert.ok(html.includes(t('pack_text_scan')));
  assert.match(html, /data-pack-status[^>]*role="status"/);
  assert.deepEqual(FEATURES.packtext, { hide: ['pack-text'] });
});

test('typing, leaving the sheet and leaving the screen all stop it', () => {
  assert.match(CAMERA, /if \(typedName\) \{ stopPackText\(\);/);
  assert.match(CAMERA, /if \(next !== 'texting'\) stopPackText\(\);/);
  assert.match(CAMERA, /stopCamera\(stream\);\s*stopPackText\(\);/);
});
