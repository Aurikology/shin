/**
 * The logo is the designer's, and every copy of it is the same one.
 *
 * js/lib/brand-art.js carries Jamin's outlines (docs/design/receipt-redesign/kit/Identity, 2026-12-20) and
 * everything that shows the logo is drawn from it. These tests hold both ends: the outlines still match his
 * files, and the files written from them have not drifted.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  BARS, BRAND_INK, BRAND_LIME, LETTERS, RECEIPT, RECEIPT_CIRCLE, SPARKLES, STAR, drawWordmark, iconSvg, wordmarkSvg, wordmarkWidth,
} from '../public/js/lib/brand-art.js';
import { SVGS } from '../scripts/build-icon.mjs';

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const KIT = '../../docs/design/receipt-redesign/kit/Identity/';
const paths = (svg) => [...svg.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]);

test('the wordmark is the kit\'s wordmark, outline for outline', () => {
  const ours = paths(wordmarkSvg());
  assert.deepEqual(ours, [...LETTERS.map((l) => l.d), STAR]);
  assert.deepEqual(ours, paths(read(`${KIT}Pexi-Ink.svg`)));
  assert.deepEqual(ours, paths(read(`${KIT}Pexi-White.svg`)));
});

test('the icon is the kit\'s icon: same outlines, bars, sparkles and colours', () => {
  const kit = read(`${KIT}Pexi-Icon.svg`);
  assert.deepEqual(paths(iconSvg()), paths(kit));
  const bars = [...kit.matchAll(/<rect x="(\d+)" y="713" width="(\d+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.deepEqual(BARS.map((b) => [...b]), bars);
  const stars = [...kit.matchAll(/<g transform="translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\) rotate\(0\)"><path d="M0-24/g)].map((m) => m.slice(1).map(Number));
  assert.deepEqual(SPARKLES.map((s) => [...s]), stars);
  assert.ok(kit.includes(BRAND_LIME) && kit.includes(BRAND_INK), 'the kit uses other colours');
});

test('the written icon files are what brand-art.js draws', () => {
  for (const [name, svg] of Object.entries(SVGS)) assert.equal(read(`../public/${name}`), svg, `${name}: run npm run icon`);
  assert.equal(read('../../docs/store/icon.svg'), SVGS['icon-small.svg'], 'docs/store/icon.svg: run npm run icon');
});

test('the small icon drops the barcode, which smears under 48 pixels, and keeps the face', () => {
  const small = SVGS['icon-small.svg'];
  assert.equal((small.match(/<rect/g) ?? []).length, 1, 'only the ground is a rect');
  for (const part of ['eye', 'mouth', 'paper', 'curl']) assert.ok(small.includes(RECEIPT[part]), `${part} is gone`);
});

test('a round mask clips only lime: every corner of the receipt is inside the circle the fit is measured from', () => {
  const lean = (-11 * Math.PI) / 180;
  const place = ([x, y]) => {
    const px = x * 0.99609375 + 2 - 512;
    const py = y * 0.99609375 - 512;
    return [512 + px * Math.cos(lean) - py * Math.sin(lean), 512 + px * Math.sin(lean) + py * Math.cos(lean)];
  };
  // Control points bound a curve, so a circle that holds them holds the outline. 18 is half the line's width.
  const points = [RECEIPT.curl, RECEIPT.paper]
    .flatMap((d) => [...d.matchAll(/(\d+) (\d+)/g)].map((m) => place([Number(m[1]), Number(m[2])])));
  assert.ok(points.length > 15, 'the outline was not parsed');
  const far = Math.max(...points.map(([x, y]) => Math.hypot(x - RECEIPT_CIRCLE.x, y - RECEIPT_CIRCLE.y))) + 18;
  assert.ok(far <= RECEIPT_CIRCLE.r, `the receipt reaches ${far.toFixed(0)}, past the ${RECEIPT_CIRCLE.r} the fit assumes`);
});

test('both manifests offer a full icon and a separate maskable one', () => {
  for (const f of ['manifest.webmanifest', 'manifest.fr.webmanifest']) {
    const icons = JSON.parse(read(`../public/${f}`)).icons;
    assert.ok(icons.some((i) => i.purpose === 'maskable' && i.src === '/icon-maskable.svg'), `${f}: no maskable icon`);
    assert.ok(!icons.some((i) => /any/.test(i.purpose) && /maskable/.test(i.purpose)), `${f}: the full icon would be clipped by a round mask`);
  }
});

test('the canvas wordmark draws four letters, the star and the stop, at the size asked for', () => {
  const had = globalThis.Path2D;
  globalThis.Path2D = class { constructor(d) { this.d = d; } };
  try {
    const drawn = [];
    const g = new Proxy({}, {
      get: (_, k) => (k === 'fill' ? (p) => drawn.push(p?.d ?? 'stop') : () => {}),
      set: () => true,
    });
    const width = drawWordmark(g, { x: 0, baseline: 100, height: 92, color: '#000' });
    assert.deepEqual(drawn, [...LETTERS.map((l) => l.d), STAR, 'stop']);
    assert.equal(width, wordmarkWidth(92));
  } finally {
    if (had === undefined) delete globalThis.Path2D; else globalThis.Path2D = had;
  }
});
