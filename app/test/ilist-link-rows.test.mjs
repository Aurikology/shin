/**
 * A list row that is a link looks like the button rows beside it: no underline.
 *
 * Found 2026-11-30 by the pre-build sweep (a dark-theme screenshot of Settings): "Delete my data",
 * "Help and contact" and their "Email" hints were underlined end to end, while "How Pexi works" and
 * "Report a wrong price" in the same card were not. The rows are `<a class="ilist-row">` (they open
 * mail, or the store's rating page) and `.ilist-row` reset everything a button brings but not the
 * underline a link brings. The chevron already says the row goes somewhere.
 *
 * Read from the shipped CSS and screens, not prose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const pub = fileURLToPath(new URL('../public/', import.meta.url));
const css = readFileSync(join(pub, 'css', 'shell.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');

/** Declarations of every rule whose selector list names a.ilist-row or bare .ilist-row. */
function declsFor() {
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sels = m[1].split(',').map((s) => s.trim());
    if (sels.some((s) => s === 'a.ilist-row' || s === '.ilist-row')) out.push(m[2]);
  }
  return out.join(';');
}

test('Settings has list rows that are links (so the rule below is about something real)', () => {
  const you = readFileSync(join(pub, 'js', 'screens', 'you.js'), 'utf8');
  const links = you.match(/<a class="ilist-row"/g) ?? [];
  assert.ok(links.length >= 2, `expected the mail rows as <a class="ilist-row">, found ${links.length}`);
});

test('a link row carries no underline, like the button rows beside it', () => {
  assert.match(declsFor(), /text-decoration\s*:\s*none/, 'no .ilist-row / a.ilist-row rule sets text-decoration: none');
});

test('every screen that draws a link row loads shell.css (one rule covers them all)', () => {
  const dir = join(pub, 'js', 'screens');
  const users = readdirSync(dir).filter((f) => f.endsWith('.js') && /<a class="ilist-row"/.test(readFileSync(join(dir, f), 'utf8')));
  const index = readFileSync(join(pub, 'index.html'), 'utf8');
  assert.ok(users.length >= 1);
  assert.match(index, /css\/shell\.css/, 'index.html does not load shell.css');
});
