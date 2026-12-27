/** "Read the package" is about the package in hand, not whatever is held up later (D-401, 2026-12-27). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraSource } from './camera-source.mjs';
import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });
const { wordsAbout, WORDS_FOR_MS } = await import('../public/js/words-read.js');

test('the barcode and its typed price are let go after a minute, and when the clock went backwards', () => {
  const about = { code: '0068100084245', cents: 499, at: 1_000_000 };
  assert.equal(wordsAbout(about, 1_000_000), about);
  assert.equal(wordsAbout(about, 1_000_000 + WORDS_FOR_MS), about);
  assert.equal(wordsAbout(about, 1_000_001 + WORDS_FOR_MS), null);
  assert.equal(wordsAbout(about, 999_999), null);
  assert.equal(wordsAbout(null), null);
});

test('the press asks before it reads, and the time is written when the step begins', () => {
  const src = cameraSource();
  const ask = src.indexOf('wordsFor = wordsAbout(wordsFor)');
  assert.ok(ask > 0 && ask < src.indexOf('const askEye = '), 'the press uses the old barcode without asking its age');
  assert.match(src, /const about = \{ code: unknownCode,[^}]*at: Date\.now\(\) \}/);
});
