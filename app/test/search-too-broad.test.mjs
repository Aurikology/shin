/**
 * Aurik, 2026-12-03: "If i search up 'water', it just loads forever and returns nothing."
 * The catalogue could not finish "water" in its 5 s and /api/search answered `error` with no rows; the app
 * read that as "no match" and went on to /api/identify, which waited on the same stuck search for up to
 * 45 s and ended on "no connection". The app's half: stop at the search's own error, say the name matches
 * too much, and offer the type-it field again or Try again. The server's half is Jamin's (comms note).
 *
 * runTypedSearch lives in camera.js's render closure, so its wiring is SOURCE-ASSERTED through between(),
 * the convention of barcode-button.test.mjs; the sheet and the words are checked as behaviour.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cameraSource } from './camera-source.mjs';

const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const SCREEN = cameraSource();
const API = read('../public/js/api.js');

function between(text, from, to, what) {
  const a = text.indexOf(from);
  assert.notEqual(a, -1, `${what}: the opening marker ${JSON.stringify(from)} is gone`);
  const b = text.indexOf(to, a + from.length);
  assert.notEqual(b, -1, `${what}: the closing marker ${JSON.stringify(to)} is gone`);
  const slice = text.slice(a, b);
  assert.ok(slice.length < text.length / 2, `${what}: the slice swept past its end`);
  return slice;
}

test('a typed search the catalogue could not finish ends on its own sheet, before identify is called', () => {
  const run = between(SCREEN, 'async function runTypedSearch(', 'await ctx.api.identify({ text', 'runTypedSearch');
  assert.match(run, /found\?\.error/, 'the search error is not read');
  assert.match(run, /searchTooBroadSheet\(\)/, 'the too-broad sheet is not drawn');
  assert.match(run, /lastLookup = \{ typed: true, text, cents, asked, searchAgain: true \}/, 'Try again has nothing to re-run');
});

test('Try again on that sheet searches again; it is not sent on to identify, which would wait on the same stuck search', () => {
  const retry = between(SCREEN, "if (act === 'lookup-retry' && lastLookup) {", 'else void resolveBarcode(', 'lookup-retry');
  assert.match(retry, /skipPicks: !again\.searchAgain/);
});

test('the search is on the quick deadline: the server gives up at 5 s, so the app waits 15, not 45', () => {
  const quick = between(API, 'const QUICK_PATHS = new Set([', ']);', 'QUICK_PATHS');
  assert.match(quick, /'\/api\/search'/);
});

test('the sheet offers the type-it field (price carried) and Try again, in all three voices and both languages', async () => {
  const { searchTooBroadSheet } = await import('../public/js/screens/camera/trouble.js');
  const html = searchTooBroadSheet();
  assert.match(html, /data-act="typeit" data-carry-price/);
  assert.match(html, /data-act="lookup-retry"/);
  assert.match(html, /data-search-too-broad/);
  const en = read('../public/js/voice.js');
  const fr = read('../public/js/voice-fr.js');
  for (const src of [en, fr]) {
    const block = between(src, 'cam_search_too_broad: {', '},', 'cam_search_too_broad');
    for (const p of ['deadpan', 'warm', 'blunt']) assert.match(block, new RegExp(`${p}: \\(\\) =>`), `${p} missing`);
  }
});
