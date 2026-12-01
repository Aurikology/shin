/**
 * D-294 (2026-11-30, the Play screenshot run at 360 x 720, the most common Android width): on Saved, a
 * row with a price under the usual printed its name as "Lacta / ntia..." and its date as "saved ...".
 * Cause: the price column (`.wrow-p`) was `flex: 0 0 auto`, so "▼ $3.01 under the usual" held one line
 * about 170 px wide and the name got what was left; `overflow-wrap: anywhere` then split a word that
 * did not fit. The price column may now shrink, its note wraps under the price, and a name breaks
 * only between words (a single word longer than the whole column may still break).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/css/screens/watchlist.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of every rule whose selector list is exactly `selector`, later ones winning. */
function decls(selector) {
  const out = new Map();
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].trim() !== selector) continue;
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':');
      if (i > 0) out.set(d.slice(0, i).trim(), d.slice(i + 1).trim());
    }
  }
  return out;
}

test('D-294 control: the reader finds known Saved declarations', () => {
  assert.equal(decls('.wrow-p').get('font-size'), '19px');
  assert.equal(decls('.wrow .row-title').get('-webkit-line-clamp'), '2');
});

test('D-294: the price column on a Saved row can shrink, so the name keeps its room', () => {
  const flex = decls('.wrow-p').get('flex') ?? '';
  assert.doesNotMatch(flex, /^0 0 /, `.wrow-p is "flex: ${flex}": it never shrinks`);
  assert.ok(decls('.wrow-p').get('max-width'), '.wrow-p has no max-width: its one-line note sets the width');
});

test('D-294: the note under the price wraps right-aligned instead of holding one line', () => {
  const em = decls('.wrow-p em');
  assert.notEqual(em.get('white-space'), 'nowrap');
  assert.equal(em.get('text-align'), 'right');
});

test('D-294: a saved name breaks between words, never inside one that fits', () => {
  assert.notEqual(decls('.wrow .row-title').get('overflow-wrap'), 'anywhere');
});
