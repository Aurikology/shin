/**
 * The welcome's back control is the app's back chevron, polish-loop 2026-12-19 (ledger A4).
 *
 * WHAT THIS HOLDS
 *   Every back control in Pexi is one glyph: the chevron that sub-pages draw (lib/pagebar.js). The welcome
 *   questions drew a long arrow (&larr;) instead, the one back control that looked different. Apple: one
 *   system control, the same everywhere.
 *
 * Source-level on purpose: the glyph is markup; the look is checked by the phone walk.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/js/screens/onboarding.js', import.meta.url), 'utf8');
const pagebar = readFileSync(new URL('../public/js/lib/pagebar.js', import.meta.url), 'utf8');

test('the welcome back control draws the shared back chevron, not an arrow', () => {
  const line = src.split('\n').find((l) => l.includes('class="onb-back"'));
  assert.ok(line, 'onboarding.js draws an .onb-back button');
  assert.doesNotMatch(line, /&larr;|←/, 'no long arrow on the welcome back control');
  // The receipt redesign draws it a size up inside its round button: the same left chevron pagebar draws.
  assert.match(line, /\$\{(backChevron\(\)|icon\('left'(, \d+)?\))\}/, 'the welcome back control is the shared left chevron');
});

test('backChevron() is the same glyph the sub-page back button draws', () => {
  assert.match(pagebar, /export const backChevron = \(\) => CHEVRON_LEFT;/);
  assert.match(pagebar, /class="pbk"[^`]*\$\{CHEVRON_LEFT\}/);
});
