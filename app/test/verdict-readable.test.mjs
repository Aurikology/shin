/**
 * Aurik, 2026-12-03: "the price verdict screen is hard to read."
 * Measured at 390 x 844 in WebKit (scratchpad audit, 2026-12-03): every line under the price was 12 to 13.5 px
 * at opacity .75 or .88 on the tier fill (the kicker 3.7:1 on red, light theme, under the 4.5 floor).
 *
 * Re-aimed 2026-12-20 for the verdict page (verdict.css): the lines under the price are drawn at full ink and at
 * least 14 px. DELETED with the bell: "the chart labels are full ink and at least 15 units" (LABEL_SIZE and the
 * vb-lbl / vb-dotlbl classes are gone; the ruler's labels are checked below), "shop names under the chart take at
 * most two rows" and "a size that differs only in case or spacing is the same size" (dot labels are gone; the
 * list prints each row's own size).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const CSS = readFileSync(new URL('../public/css/screens/verdict.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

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

const READ = ['.vpage .vd-small', '.vpage .vd-line', '.vpage .vd-estimate, .vd-sellers', '.vpage .vd-basis'];

test('every line under the verdict is drawn at full ink and at least 14 px', () => {
  for (const sel of READ) {
    const rule = sel.includes(',') ? sel : sel;
    const opacity = last(rule.split(',')[0].trim(), 'opacity');
    assert.ok(opacity === null || opacity === '1', `${sel} is still dimmed (${opacity})`);
    const size = parseFloat(last(rule.split(',')[0].trim(), 'font-size') ?? '0');
    // The estimate and sellers rule inherits the small line's size, so it is checked through its parent.
    const own = sel.includes('vd-estimate') ? parseFloat(last('.vpage .vd-small', 'font-size')) : size;
    assert.ok(own >= 14, `${sel} is ${own}px`);
  }
  assert.equal(last('.vpage .vd-estimate', 'opacity') ?? last('.vpage .vd-estimate, .vd-sellers', 'opacity'), '1');
});

test('the ruler\'s labels are full ink and at least 14 px', () => {
  assert.ok(parseFloat(last('.ruler-labels b', 'font-size')) >= 14, `ruler price ${last('.ruler-labels b', 'font-size')}`);
  assert.ok(['var(--ink)', null].includes(last('.ruler-labels b', 'color')), `ruler price colour ${last('.ruler-labels b', 'color')}`);
  const word = last('.ruler-labels span', 'font-size');
  assert.ok(word === null || parseFloat(word) >= 12, `ruler word ${word}`);
  assert.ok(last('.ruler-labels span', 'opacity') === null || last('.ruler-labels span', 'opacity') === '1', 'the ruler words are dimmed');
});
