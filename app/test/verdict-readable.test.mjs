/**
 * Aurik, 2026-12-03: "the price verdict screen is hard to read."
 * Measured at 390 x 844 in WebKit (scratchpad audit, 2026-12-03): every line under the price was 12 to 13.5 px
 * at opacity .75 or .88 on the tier fill (the kicker 3.7:1 on red, light theme, under the 4.5 floor); three rows
 * of 13-unit shop names under the chart, the third under the pinned Save; and "Galleria 454G" beside
 * "No Frills 454g" kept the size on every label because "G" and "g" counted as two sizes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { distributionSheet, verdictWith, dot } from './ux/ux-b6-support.mjs';
import { LABEL_SIZE } from '../public/js/lib/verdict-chart.js';

const CSS = readFileSync(new URL('../public/css/screens/camera.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The last value a property gets from rules whose selector list names exactly `sel` (source order wins). */
function last(sel, prop) {
  let out = null;
  for (const m of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sels = m[1].split(',').map((s) => s.trim().replace(/\s+/g, ' '));
    if (!sels.includes(sel)) continue;
    for (const decl of m[2].split(';')) {
      const [k, ...v] = decl.split(':');
      const key = k?.trim();
      const val = v.join(':').trim();
      if (!key) continue;
      if (prop === 'font-size') {
        if (key === 'font-size') out = val;
        else if (key === 'font') { const px = val.match(/(\d+(?:\.\d+)?)px/); if (px) out = `${px[1]}px`; }
      } else if (key === prop) out = val;
    }
  }
  return out;
}

const READ = ['.sheet.dist .vd-estimate', '.sheet.dist .itemname', '.sheet.dist .vd-lines p', '.sheet.dist .vd-ask-cap'];

test('every line under the verdict is drawn at full ink and at least 14 px', () => {
  for (const sel of READ) {
    assert.equal(last(sel, 'opacity'), '1', `${sel} is still dimmed`);
    const size = parseFloat(last(sel, 'font-size') ?? '0');
    assert.ok(size >= 14, `${sel} is ${size}px`);
  }
});

test('the chart labels are full ink and at least 15 units', () => {
  assert.ok(LABEL_SIZE >= 15, `LABEL_SIZE ${LABEL_SIZE}`);
  for (const sel of ['.vb-lbl', '.vb-dotlbl']) {
    assert.equal(last(sel, 'opacity'), '1', `${sel} is still dimmed`);
    assert.ok(parseFloat(last(sel, 'font-size')) >= 15, `${sel} ${last(sel, 'font-size')}`);
  }
});

const texts = (html, cls) => [...html.matchAll(/<text class="([^"]*)"[^>]*y="([\d.]+)"[^>]*>([^<]*)<\/text>/g)]
  .filter((m) => m[1].split(' ').includes(cls)).map((m) => ({ y: +m[2], text: m[3] }));

test('shop names under the chart take at most two rows, so the pinned Save never covers one', () => {
  const v = verdictWith({
    centreCents: 650, sigmaLog: 0.2, p10Cents: 560, p90Cents: 760, n: 4, shopperCents: 499,
    dots: [dot(499, 'Loblaws', '454 g', '2026-11-30', 'sale'), dot(585, 'Galleria', '454 g'), dot(600, 'No Frills', '454 g'), dot(620, 'Metro', '454 g')],
  });
  const rows = new Set(texts(distributionSheet(v, { name: 'Lactantia Butter 454 g' }), 'vb-dotlbl').map((t) => t.y));
  assert.ok(rows.size <= 2, `${rows.size} rows of shop names`);
});

test('a size that differs only in case or spacing is the same size, and is not repeated under every shop', () => {
  const v = verdictWith({
    centreCents: 650, sigmaLog: 0.2, n: 3, shopperCents: 499,
    dots: [dot(560, 'Loblaws', '454g'), dot(640, 'Galleria', '454G'), dot(760, 'No Frills', '454 g')],
  });
  for (const l of texts(distributionSheet(v, { name: 'Lactantia Butter 454 g' }), 'vb-dotlbl')) {
    assert.doesNotMatch(l.text, /454/, `"${l.text}" repeats the size`);
  }
});
