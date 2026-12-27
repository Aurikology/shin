/** The share card with the names and prices shops really have: quotes, no spaces, too long, a range (2026-12-27). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });
const { wrap, fitSize, rangeCard } = await import('../public/js/screens/share.js');
const g = { font: '10px x', measureText: (s) => ({ width: [...s].length * 10 }) };

test('a product name goes into the page as words, never as a tag: it could run code from an open database', () => {
  const src = readFileSync(new URL('../public/js/screens/share.js', import.meta.url), 'utf8');
  assert.match(src, /aria-label="\$\{escapeHtml\(t\('share_card_alt'/);
});

test('a name with no spaces stays on the card, and a cut name says it was cut', () => {
  const one = wrap(g, '超'.repeat(60), 200, 2);
  assert.equal(one.length, 2);
  for (const l of one) assert.ok(g.measureText(l).width <= 200, `"${l}" is wider than the card`);
  assert.match(one[1], /\.\.\.$/);
  const words = wrap(g, 'one two three four five six seven eight nine ten', 200, 2);
  assert.match(words[1], /\.\.\.$/, 'words were dropped with nothing to show it');
  for (const l of words) assert.ok(g.measureText(l).width <= 200);
  assert.deepEqual(wrap(g, 'Kraft Dinner Original', 400, 2), ['Kraft Dinner Original']);
  assert.deepEqual(wrap(g, 'one two three four five', 130, 2), ['one two three', 'four five'], 'a name that fits was cut');
});

test('a figure is drawn as large as its half of the box allows, never under 32 px', () => {
  const at = (size) => size * 10; // ten letters as wide as they are tall
  assert.equal(fitSize(at, 76, 800), 76);
  assert.equal(at(fitSize(at, 76, 440)) <= 440, true);
  assert.equal(fitSize(at, 76, 100), 32);
});

test('a range keeps its figures in the big line and what they are for under it', () => {
  const c = rangeCard({ at: '2026-12-20T12:00:00Z', result: { kind: 'range', id: 'r', label: 'Marinara', lowCents: 599, highCents: 799, currency: 'CAD', basis: 'gemini_typical', unit: 'a jar' } });
  assert.equal(c.elsewhereText, '$5.99 to $7.99');
  assert.equal(c.elsewhereSub, 'a jar');
});
