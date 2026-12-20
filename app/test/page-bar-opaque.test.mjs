/**
 * The bottom bar on the pages behind the camera is opaque in both themes.
 *
 * 2026-11-26 (screens/depth.css): frosted at 86% and then 94%, a row's text still read through under the
 * tab labels on Settings and Progress, so the bar went opaque. The 12-03 glass pass (0d768ad) set
 * --g-bar to 88% dark / 90% light and the text came back: the 2026-12-07 phone walk shows "Invite
 * friends" and "Recent scans" drawn through the Progress label at 320 px. Any alpha under 1 lets it back.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../public/css/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('the dock is filled with the page ground, and the ground is fully opaque in every theme', () => {
  const bars = [...read('shell.css').matchAll(/(?:^|\n)\.page-bar\s*\{([^}]*)\}/g)].map((m) => m[1]);
  assert.ok(bars.length, 'shell.css has no .page-bar rule');
  assert.match(bars.join(';'), /background:\s*var\(--ground\)/);
  const grounds = [...read('tokens.css').matchAll(/--ground:\s*([^;]+);/g)].map((m) => m[1].trim());
  assert.equal(grounds.length, 3, 'dark, light by the phone, light by choice');
  for (const g of grounds) assert.match(g, /^#[0-9A-F]{6}$/i, `--ground is ${g}: anything but a six-digit hex can be see-through`);
});
