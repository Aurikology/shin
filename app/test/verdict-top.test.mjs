/**
 * THE TOP OF THE VERDICT IS FOR USEFUL INFORMATION ONLY.
 *
 * RULINGS.md "V1 verdict screen mechanics" (Jamin, 2026-10-10): "The second line
 * on that is a line that says pexi is not sure about this price range. This is
 * the most useless info put at the top of the page", then "go ahead". No "not
 * fully confident" line under the verdict word, at any confidence level. Doubt is
 * drawn (the wider bell, the hollow fill) and spoken once, by the mascot's
 * bubble; the reason in a few words sits in the half detent, beside where the
 * estimate came from.
 *
 * Each assertion below was run against the code as it stood before this change
 * (a "Not fully confident: why" line between the word and the "how far off"
 * line, nothing in the half detent) and failed there.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const cell = new Map();
globalThis.localStorage = {
  getItem: (k) => (cell.has(k) ? cell.get(k) : null),
  setItem: (k, v) => cell.set(k, String(v)),
  removeItem: (k) => cell.delete(k),
};
function inLocale(id, fn) {
  cell.set('shin.locale', id);
  try {
    return fn();
  } finally {
    cell.delete('shin.locale');
  }
}

const F = await import('./verdict-fixtures.mjs');
const { distributionSheet } = await import('../public/js/screens/camera.js');

const unesc = (s) => s?.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const peekOf = (html) => html.slice(html.indexOf('<div class="sheet-peek'), html.indexOf('<div class="sheet-half">'));
const halfOf = (html) => html.slice(html.indexOf('<div class="sheet-half">'), html.indexOf('<div class="sheet-full">'));
/** The text of every <p> under the verdict word in the peek, in order (the mascot's bubble sits above the word). */
const peekLines = (html) => [...peekOf(html).slice(peekOf(html).indexOf('data-dist-headline')).matchAll(/<p class="([^"]*)"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => ({ cls: m[1], text: unesc(m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()) }));
// Build 6 (2026-10-13, docs/design/ux-evidence-2026-10-09.md section 13): under the word come the price on the tag (R-41), then how far off and
// the typical price, rounded, the market named (R-42, R-52): "22% under Typical price in Canada, Pexi's estimate: $6.00".
const USEFUL = /^You pay \$[\d.]+ (less|more) than usual\.$/;
// The market is named once the boot pins it (flags-boot.js); this file never pins one, so the line has none.
// Changed 2026-11-14 (build 7 store walk, section 2): one plain "Usually $a to $b" line replaces the estimate caption.
const TYPICAL = /^Low \$[\d.]+ Typical \$[\d.]+ High \$[\d.]+$/;
// 2026-12-20: the paragraphs under the word are the item name, the money sentence and the small estimate line; the range is the ruler's labels.
const usefulOf = (html) => peekLines(html).find((l) => l.cls === 'vd-line');
const rulerText = (html) => unesc(html.match(/<div class="ruler-labels">([\s\S]*?)<\/div>/)[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
const sheet = (v, opts, locale = 'en') => inLocale(locale, () => distributionSheet(v, opts));

test('the peek of a low-confidence verdict carries no confidence line, in either language', () => {
  for (const locale of ['en', 'fr']) {
    const peek = peekOf(sheet(F.LOW_CONFIDENCE, {}, locale));
    assert.doesNotMatch(peek, /data-dist-conf/, locale);
    assert.doesNotMatch(peek, /not fully confident|pas entièrement sûrs/i, locale);
  }
});

test('the peek of a medium-confidence verdict carries no confidence line either', () => {
  const peek = peekOf(sheet(F.MEDIUM_SALE_BULK));
  assert.doesNotMatch(peek, /data-dist-conf/);
  assert.doesNotMatch(peek, /not fully confident/i);
});

test('under the word the page says how far off in money, then the estimate, then the ruler, at every confidence level', () => {
  for (const [name, v] of [['low', F.LOW_CONFIDENCE], ['medium', F.MEDIUM_SALE_BULK], ['high', F.BAD]]) {
    const html = sheet(v);
    // 2026-12-20: the price is on the receipt under the word; the money sentence is the useful line.
    const first = usefulOf(html);
    assert.ok(first, `${name}: no money sentence`);
    assert.match(first.text, USEFUL, name);
    assert.match(rulerText(html), TYPICAL, name);
    assert.ok(html.indexOf('data-dist-headline') < html.indexOf('data-dist-line'), name);
    assert.ok(html.indexOf('data-dist-line') < html.indexOf('data-vd-estimate'), name);
    assert.ok(html.indexOf('data-vd-estimate') < html.indexOf('class="ruler'), name);
  }
});

/* Changed 2026-10-10 (audit row 3): the wide-spread sentence left the sheet; the bell
   draws the spread. The useful line is still the first under the word, and now no
   hedge line follows it. */
test('a wide spread adds no sentence after the useful line', () => {
  const html = sheet({ ...F.LOW_CONFIDENCE, p10Cents: 300, p90Cents: 3000 });
  const lines = peekLines(html);
  assert.equal(usefulOf(html).cls, 'vd-line');
  assert.ok(!lines.some((l) => /vd-spread|vd-doubt/.test(l.cls) || /vary a lot/.test(l.text)), JSON.stringify(lines));
});

// Build 6 (2026-10-13, docs/design/ux-evidence-2026-10-09.md section 13): the reason sits with the confidence word and its dots (R-45), just
// above where the estimate came from, specific with its count (R-69), and never with a "Not fully confident:" prefix.
test('the half detent carries the reason in plain words, right beside where the estimate came from', () => {
  const half = halfOf(sheet({ ...F.LOW_CONFIDENCE, basis: 'own_prices', n: 1 }));
  assert.match(half, /data-vd-basis/);
  const reason = unesc(half.match(/data-vd-reason>([^<]*)</)?.[1]);
  assert.equal(reason, '1 price found, blended with its category');
  assert.ok(half.indexOf('data-vd-reason') < half.indexOf('data-vd-basis'), 'the reason sits with the confidence word, above the basis line');
  assert.ok(half.indexOf('data-vd-basis') < half.indexOf('data-vd-notes') || !half.includes('data-vd-notes'), 'and both come before the notes');
  assert.doesNotMatch(half, /not fully confident:/i, 'no prefix: plain words');
});

// Build 6 (2026-10-13, docs/design/ux-evidence-2026-10-09.md section 13): for every source but its own prices, a low answer's reason IS the
// provenance line (R-56), said once; a source with no words throws instead of falling back (build 6, fail loudly).
test('every keyed reason reaches the half detent, in both languages', () => {
  const en = (basis) => unesc(halfOf(sheet({ ...F.LOW_CONFIDENCE, basis })).match(/data-vd-reason>([^<]*)</)?.[1]);
  assert.equal(en('claude_typical'), "Pexi's AI estimate for this item"); // 2026-11-21: what Pexi knows first
  assert.equal(en('other_size'), 'Same product, other size, scaled');
  assert.equal(en('category_prior'), 'A rough estimate for its category');
  // Amended 2026-11-11 (D-268 B14): "department" was back-office jargon.
  assert.equal(en('department_prior'), 'A rough estimate from its aisle');
  assert.throws(() => sheet({ ...F.LOW_CONFIDENCE, basis: 'something_unkeyed' }), /basis/);
  const fr = unesc(halfOf(sheet({ ...F.LOW_CONFIDENCE, basis: 'own_prices', n: 2 }, {}, 'fr')).match(/data-vd-reason>([^<]*)</)?.[1]);
  assert.equal(fr, '2 prix trouvés, combinés avec sa catégorie');
});

/* Changed 2026-10-10 (audit row 8): "Fairly sure, not certain" named no reason, so it
   went; the ruling's "reason in a few words" is a low answer's, and a medium answer
   has none to give. Its half detent keeps the one line saying where the estimate came from. */
test('a medium-confidence verdict carries one basis line in the half detent and no hedge sentence', () => {
  const half = halfOf(sheet(F.MEDIUM_SALE_BULK));
  // Build 6 (2026-10-13, docs/design/ux-evidence-2026-10-09.md section 13): the meter's word ("Fairly sure") is the R-45 level; the sentence stays gone.
  assert.doesNotMatch(half, /data-vd-reason|Fairly sure, not certain/);
  assert.equal((half.match(/<p class="vd-basis/g) ?? []).length, 1);
});

test('a confident verdict is unchanged: no reason line anywhere, the same two peek lines', () => {
  const html = sheet(F.GOOD);
  assert.doesNotMatch(html, /data-vd-reason|data-dist-conf/);
  assert.match(usefulOf(html).text, USEFUL);
  assert.deepEqual(peekLines(html).map((l) => l.cls), ['vd-line', 'vd-small']);
});

/* Changed 2026-10-10 (RULINGS.md "V1 verdict screen mechanics", the later call that day):
   the mascot shows its face only on the verdict, so the doubt that stays is drawn (the
   hollow fill, the plain face) and its reason is in the half detent. */
test('the doubt that stays on the sheet: drawn thin, the plain face, the reason in the half detent, and no bubble', () => {
  const html = sheet(F.LOW_CONFIDENCE);
  assert.match(html, /data-conf="thin"/);
  assert.match(html, /data-confidence="low"/);
  assert.doesNotMatch(html, /<p class="bubble-text">/);
  assert.match(peekOf(html), /<div class="shin-say" data-state="\w+"[^>]*data-face-only/);
  assert.match(halfOf(html), /data-vd-reason>/);
});
