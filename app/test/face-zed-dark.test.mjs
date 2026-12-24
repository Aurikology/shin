/**
 * The sleeping Pexi's "zZ" reads in the dark theme.
 *
 * 2026-12-23 phone walk (D-349): every empty list (Progress, Past scans, Saved items, Recently removed) shows
 * the asleep face. Its zZ is drawn beside the receipt, off the white paper, in the face ink, which is black in
 * both themes so Pexi reads on his own paper. On the dark page ground the zZ vanished: black on #111210.
 * The zZ alone takes the page's text colour (--ink: black in light, off-white in dark); the rest of Pexi stays
 * on the face ink.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { faceInner, FACE_SETS } from '../public/js/face-art.js';

test('the asleep face draws its zZ in its own group, in every face set', () => {
  for (const set of Object.keys(FACE_SETS)) {
    const svg = faceInner(set, 'asleep');
    assert.match(svg, /<g class="face-zed">\s*<path d="M4\.8 17\.6/, `${set}: the zZ is not in a .face-zed group`);
  }
});

test('the zZ takes the page text colour, so it shows on the dark ground', () => {
  const css = readFileSync(new URL('../public/css/face.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /\.face-zed\s*\{[^}]*color:\s*var\(--ink\)/);
});
