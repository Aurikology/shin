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

const css = readFileSync(new URL('../public/css/glass.css', import.meta.url), 'utf8');

test('every --g-bar in glass.css is fully opaque', () => {
  const values = [...css.matchAll(/--g-bar:\s*([^;]+);/g)].map((m) => m[1].trim());
  assert.ok(values.length >= 2, `expected a dark and a light --g-bar, found ${values.length}`);
  const seeThrough = values.filter((v) => {
    const m = /rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)/.exec(v);
    return m ? Number(m[1]) < 1 : false;
  });
  assert.deepEqual(seeThrough, []);
});
