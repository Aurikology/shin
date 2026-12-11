/**
 * The Apple pass (polish-loop section 4b; Aurik, 2026-12-10: "think of what APPLE would do"): the small things a
 * phone walk showed and no test held. Each was red on the code before it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const rule = (css, sel) => {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].split(',').some((s) => s.trim() === sel)).map((m) => m[2]).join(';');
};

test('a page with a sticky footer draws nothing under it: the footer reaches the bottom and both edges', () => {
  const shell = read('css/shell.css');
  assert.match(rule(shell, '.page:has(> .page-foot)'), /padding-bottom:\s*0/, 'text scrolls through the 18 px under the button');
  assert.match(rule(shell, '.page-foot'), /margin-left:\s*calc\(var\(--pad\) \* -1\)/, 'the footer stops short of the edges, a box on the page');
});

test('the footer is the colour of the page behind it in both themes, not a box on it', () => {
  const glass = read('css/glass.css');
  assert.match(rule(glass, '.page-foot'), /var\(--g-foot\)/);
  assert.ok((glass.match(/--g-foot:/g) ?? []).length >= 3, 'dark, light by the phone, light by choice');
});

test('How Pexi works: the dots for the other steps can be seen', () => {
  assert.doesNotMatch(rule(read('css/screens/guide.css'), '.guide-dots i'), /var\(--raised\)/, 'the dots are drawn in the page colour');
});

test('Progress: a row that goes somewhere carries the chevron every other such row does', () => {
  const src = read('js/screens/progress.js');
  const links = src.slice(src.indexOf('prog-links'), src.indexOf('prog_fine'));
  assert.equal((links.match(/rowChevron\(\)/g) ?? []).length, 2);
});

test('Past scans and Recently removed say their title once', () => {
  for (const f of ['pastscans', 'removed']) assert.doesNotMatch(read(`js/screens/${f}.js`), /class="kicker">\$\{t\('(past_scans|removed_title)'\)/, f);
});
