/**
 * Every <section> in a screen's markup closes every <div> it opens, and no more.
 *
 * Why (2026-12-07, found by scripts/phone-walk.mjs on four emulated phones): the 12-04 Settings
 * reorder (791c7b3) left the haptics block's closing </div> in the torch section. A stray </div>
 * inside a section closes the page itself in a real browser, so the build line and the tab bar fell
 * out of the scrolling `.page` and the sticky bar was drawn at the TOP of Settings, over the
 * "Settings" and "Pexi Plus" headings, on every phone. Unit tests check strings and never parse,
 * so nothing failed. This counts tags in the source the browser is given, per section.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const DIR = new URL('../public/js/screens/', import.meta.url);

/** Each `<section ...> ... </section>` chunk, with ${...} comments (no markup) removed. */
function sections(src) {
  const out = [];
  const re = /<section\b[\s\S]*?<\/section>/g;
  let m;
  while ((m = re.exec(src))) out.push({ at: src.slice(0, m.index).split('\n').length, body: m[0] });
  return out;
}
const count = (s, r) => (s.match(r) ?? []).length;

test('every section in every screen opens and closes the same number of divs', () => {
  const bad = [];
  for (const f of readdirSync(DIR).filter((n) => n.endsWith('.js'))) {
    const src = readFileSync(new URL(f, DIR), 'utf8');
    for (const { at, body } of sections(src)) {
      // A nested section would be cut short by the lazy match; none of the screens nest them.
      if (count(body, /<section\b/g) > 1) continue;
      const open = count(body, /<div[\s>]/g);
      const close = count(body, /<\/div>/g);
      if (open !== close) bad.push(`${f}:${at} opens ${open} div, closes ${close}`);
    }
  }
  assert.deepEqual(bad, []);
});
