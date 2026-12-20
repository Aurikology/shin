/**
 * The logo is the designer's, and every copy of it is the same one.
 *
 * js/lib/brand-art.js carries Jamin's outlines (docs/design/receipt-redesign/kit/Logo, 2026-12-20) and
 * everything that shows the logo is drawn from it. These tests hold both ends: the outlines still match his
 * files, and the files written from them have not drifted. They also hold the correction of the same day: the
 * receipt face was an earlier round, and it is not the logo anywhere.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  BRAND_INK, BRAND_LIME, LETTERS, LOGO_H, LOGO_W, MARK, MARK_BOX, MARK_CIRCLE, drawWordmark, iconSvg, logoSvg, wordmarkSvg, wordmarkWidth,
} from '../public/js/lib/brand-art.js';
import { SVGS } from '../scripts/build-icon.mjs';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const read = (p) => readFileSync(at(p), 'utf8').replace(/\r\n/g, '\n');
const KIT = '../../docs/design/receipt-redesign/kit/Logo/';
const paths = (svg) => [...svg.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]);
const shifts = (svg) => [...svg.matchAll(/<path transform="translate\((\d+) 0\)"/g)].map((m) => Number(m[1]));

test('the word is the kit\'s word, outline for outline and letter for letter in place', () => {
  const ours = wordmarkSvg();
  assert.deepEqual(paths(ours), LETTERS.map((l) => l.d));
  for (const f of ['Pexi-Wordmark.svg', 'Pexi-Wordmark-White.svg']) {
    assert.deepEqual(paths(ours), paths(read(KIT + f)), f);
    assert.deepEqual(shifts(ours), shifts(read(KIT + f)), f);
  }
});

test('the mark is the kit\'s mark, cropped where the kit crops it', () => {
  for (const f of ['Pexi-Mark.svg', 'Pexi-Mark-White.svg']) {
    const kit = read(KIT + f);
    assert.deepEqual(paths(kit), [MARK], f);
    assert.ok(kit.includes(`viewBox="${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.w} ${MARK_BOX.h}"`), `${f}: another crop`);
  }
});

test('the icon is the kit\'s icon: the same square, the same outline, the same two colours', () => {
  const kit = read(`${KIT}Pexi-App-Icon.svg`);
  const ours = iconSvg();
  assert.deepEqual(paths(ours), paths(kit));
  for (const svg of [kit, ours]) {
    assert.ok(svg.includes('viewBox="0 0 560 560"'));
    assert.ok(svg.includes(`fill="${BRAND_LIME}"`) && svg.includes(`<path fill="${BRAND_INK}"`), 'other colours');
  }
});

test('the full logo is the kit\'s, and the word alone follows the surface it sits on', () => {
  const kit = read(`${KIT}Pexi-Logo.svg`);
  const ours = logoSvg();
  assert.deepEqual(paths(ours), paths(kit));
  assert.ok(kit.includes(`viewBox="0 0 ${LOGO_W} ${LOGO_H}"`));
  const tile = '<rect width="560" height="560" rx="134" fill="#DBFF49"/>';
  assert.ok(kit.includes(tile) && ours.includes(tile), 'the tile differs');
  assert.ok(ours.includes('fill="currentColor"'));
});

test('the written icon files are what brand-art.js draws', () => {
  for (const [name, svg] of Object.entries(SVGS)) assert.equal(read(`../public/${name}`), svg, `${name}: run npm run icon`);
  assert.equal(read('../../docs/store/icon.svg'), SVGS['icon.svg'], 'docs/store/icon.svg: run npm run icon');
});

test('all five hosted pages carry the full logo', () => {
  const logo = logoSvg({ cls: 'pexi-logo', label: 'Pexi' });
  for (const f of ['index.html', 'terms.html', 'privacy.html', 'terms-fr.html', 'privacy-fr.html']) {
    assert.ok(read(`../../docs/store/${f}`).includes(logo), `docs/store/${f} shows another logo`);
  }
});

test('the receipt face is not the logo anywhere', () => {
  // The paper's and the old slanted p's first strokes: enough to find either drawing in a file.
  const old = ['M827 151C727 144', 'M355 113L828 151', 'M4 48H38V60'];
  const files = [
    '../public/js/lib/brand-art.js', '../public/icon.svg', '../public/icon-maskable.svg', '../../docs/store/icon.svg',
    ...['index.html', 'terms.html', 'privacy.html', 'terms-fr.html', 'privacy-fr.html'].map((f) => `../../docs/store/${f}`),
  ];
  for (const f of files) for (const d of old) assert.ok(!read(f).includes(d), `${f} still draws the receipt logo`);
  assert.equal(existsSync(at('../public/icon-small.svg')), false, 'the receipt\'s small icon is back');
});

test('a round mask clips only lime: the whole mark is inside the circle the fit is measured from', () => {
  // Control points bound a curve, so a circle that holds them holds the outline. The hole's arc is inside it.
  const outline = MARK.split('Z')[0];
  const numbers = [...outline.matchAll(/([MLHCQ])([^MLHCQ]*)/g)];
  const points = [];
  let y = 0;
  for (const [, cmd, rest] of numbers) {
    const n = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    if (cmd === 'H') { points.push([n[0], y]); continue; }
    for (let i = 0; i < n.length; i += 2) points.push([n[i], n[i + 1]]);
    y = n.at(-1);
  }
  assert.ok(points.length > 30, 'the outline was not parsed');
  const far = Math.max(...points.map(([px, py]) => Math.hypot(px - MARK_CIRCLE.x, py - MARK_CIRCLE.y)));
  assert.ok(far <= MARK_CIRCLE.r + 12, `the mark's control points reach ${far.toFixed(0)}, past the ${MARK_CIRCLE.r} the fit assumes`);
});

test('both manifests offer a full icon and a separate maskable one', () => {
  for (const f of ['manifest.webmanifest', 'manifest.fr.webmanifest']) {
    const icons = JSON.parse(read(`../public/${f}`)).icons;
    assert.ok(icons.some((i) => i.purpose === 'maskable' && i.src === '/icon-maskable.svg'), `${f}: no maskable icon`);
    assert.ok(!icons.some((i) => /any/.test(i.purpose) && /maskable/.test(i.purpose)), `${f}: the full icon would be clipped by a round mask`);
  }
});

test('the canvas word draws its four letters and nothing else, at the size asked for', () => {
  const had = globalThis.Path2D;
  globalThis.Path2D = class { constructor(d) { this.d = d; } };
  try {
    const drawn = [];
    const g = new Proxy({}, {
      get: (_, k) => (k === 'fill' ? (p) => drawn.push(p?.d ?? 'stray') : () => {}),
      set: () => true,
    });
    const width = drawWordmark(g, { x: 0, baseline: 100, height: 88, color: '#000' });
    assert.deepEqual(drawn, LETTERS.map((l) => l.d));
    assert.equal(width, wordmarkWidth(88));
  } finally {
    if (had === undefined) delete globalThis.Path2D; else globalThis.Path2D = had;
  }
});
