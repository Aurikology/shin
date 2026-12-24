/**
 * How Pexi works goes back with the app's round chevron, polish-loop 2026-12-23 (ledger A5).
 *
 * WHAT THIS HOLDS
 *   A4 (2026-12-19) made every back control in Pexi one glyph, the chevron sub-pages draw (lib/pagebar.js).
 *   The 12-20 receipt pass gave the setup questions a round back, but How Pexi works still wrote the word
 *   "Back" at its top left: the one back control left that looked different. Apple: one system control,
 *   the same everywhere. The word stays as the button's spoken name.
 *
 * Source-level on purpose: the glyph is markup; the look is checked by the phone walk.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/js/screens/guide.js', import.meta.url), 'utf8');

test('the guide back control is the round back chevron, named "Back" for screen readers', () => {
  const line = src.split('\n').find((l) => l.includes('data-act="back"'));
  assert.ok(line, 'guide.js draws a back button');
  assert.match(line, /class="pbk guide-back"/, 'the guide back is not the shared round back (.pbk)');
  assert.match(line, /\$\{backChevron\(\)\}/, 'the guide back does not draw the shared chevron');
  assert.match(line, /aria-label="\$\{escapeHtml\(t\('guide_back'\)\)\}"/, 'the guide back lost its spoken name');
  assert.doesNotMatch(line, />\$\{escapeHtml\(t\('guide_back'\)\)\}</, 'the guide back still writes the word on screen');
});
