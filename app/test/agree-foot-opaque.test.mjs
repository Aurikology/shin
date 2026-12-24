/**
 * The terms screen's floating footer is solid behind its own text; the fade sits above it.
 *
 * 2026-12-23 phone walk (D-348): the 12-22 Apple-sheet layout gave `.agree-foot` a gradient from transparent
 * to the grey ground at 18px. The footer's first line, "Typed searches are sent to Anthropic's Claude",
 * starts at 14px, inside the fade, so the "Help improve Pexi" row scrolled under it read through the
 * caption on every phone in both themes. Text over text. The footer's own box must be opaque; any fade
 * lives outside it, above its top edge.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/css/screens/legal.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel) => [...css.matchAll(new RegExp(`(?:^|\\n)${sel.replace(/[.:]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'g'))].map((m) => m[1]).join(';');

test('the terms footer is filled with the solid grey ground, no see-through gradient behind its text', () => {
  const foot = rule('.agree-foot');
  assert.ok(foot, 'legal.css has no .agree-foot rule');
  assert.match(foot, /background:\s*var\(--agree-ground\)\s*;?/);
  assert.doesNotMatch(foot, /transparent/, 'a transparent stop inside the footer lets the page read through its caption');
});

test('the fade into the footer is drawn above the footer, not under its text', () => {
  const fade = rule('.agree-foot::before');
  assert.ok(fade, 'legal.css has no .agree-foot::before fade');
  assert.match(fade, /bottom:\s*100%/);
  assert.match(fade, /pointer-events:\s*none/);
});
