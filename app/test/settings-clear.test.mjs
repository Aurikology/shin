/**
 * Gap 106 (Jamin, 2026-12-03, "the settings screen is unintuitive"), as seen on the page that day:
 *   - both languages carried a tick, so the list did not say which one is on;
 *   - the page opened on 21 percentage chips under three questions, before anything a shopper looks for;
 *   - inside Settings, the ranges' caption said "Changeable any time in Settings";
 *   - "Pexi Plus" was the heading and the only row under it, word for word;
 *   - "No scan limit." sat alone between "Terms, Privacy and Data" and "Delete my data".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const cell = new Map();
globalThis.localStorage = {
  getItem: (k) => (cell.has(k) ? cell.get(k) : null),
  setItem: (k, v) => cell.set(k, String(v)),
  removeItem: (k) => cell.delete(k),
};
globalThis.document = {
  documentElement: { dataset: {}, style: { setProperty() {} } },
  createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, remove() {} }),
  querySelector: () => null,
  querySelectorAll: () => [],
  getElementById: () => null,
  addEventListener: () => {},
  body: { appendChild() {}, removeChild() {} },
};
globalThis.window = globalThis;
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

const you = (await import('../public/js/screens/you.js')).default;
const { t, setLocale } = await import('../public/js/ui-strings.js');

const css = readFileSync(new URL('../public/css/screens/you.css', import.meta.url), 'utf8');

function render() {
  const root = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };
  try {
    you.render(root, { api: { quota: () => new Promise(() => {}) }, go() {}, replace() {}, params: {}, build: 'test' });
  } catch { /* the wiring after the markup needs a real page; the markup is what is read */ }
  return root.innerHTML;
}

test('only the chosen language carries a tick', () => {
  assert.match(css, /\[data-locale\]\s+\.ilist-k\s*\{\s*visibility:\s*hidden;?\s*\}/, 'a language row hides its tick');
  assert.match(css, /\[data-locale\]\.on\s+\.ilist-k\s*\{\s*visibility:\s*visible;?\s*\}/, 'the chosen one shows it');
});

test('the price ranges are one row that opens, closed by default, saying the three current values', () => {
  setLocale('en');
  const html = render();
  const toggle = html.match(/<button[^>]*data-act="ranges-open"[^>]*>[\s\S]*?<\/button>/)?.[0];
  assert.ok(toggle, 'a "Price ranges" row opens the picker');
  assert.match(toggle, /aria-expanded="false"/);
  assert.match(toggle, /aria-controls="you-ranges"/);
  assert.match(toggle, /30%/, 'the great range the store starts with');
  assert.match(toggle, /20%/);
  assert.match(html, /<div[^>]*id="you-ranges"[^>]*hidden/, 'the 21 chips are not on the page until asked for');
  // The chips come after the row in the markup, so the row is the first thing in Prices.
  assert.ok(html.indexOf('data-act="ranges-open"') < html.indexOf('data-range-row'));
});

test('inside Settings the ranges never say "Changeable any time in Settings"', () => {
  for (const loc of ['en', 'fr']) {
    setLocale(loc);
    const html = render();
    assert.doesNotMatch(html, /any time in Settings|n’importe quand dans Réglages/, loc);
  }
  setLocale('en');
});

/* 2026-12-09 Cal AI pass (polish-loop ledger C10) made Plus a dark card. Receipt design 2026-12-20: the kit draws it
   as a row under "Your account", a star, "Pexi Plus" and "View plans". The way to Plus is still one button, data-act="plus". */
test('Pexi Plus is the kit row, a star, its name and "View plans", still one button to the paywall', () => {
  for (const loc of ['en', 'fr']) {
    setLocale(loc);
    const html = render();
    const block = html.match(/<section[^>]*data-plus-block[\s\S]*?<\/section>/)?.[0] ?? '';
    const row = block.match(/<button[^>]*class="ilist-row"[^>]*data-act="plus"[^>]*>[\s\S]*?<\/button>/)?.[0] ?? '';
    assert.ok(row, `${loc}: no Plus row`);
    assert.match(row, /class="ilist-i"/, `${loc}: no leading icon`);
    assert.ok(row.includes(`<span class="ilist-l">${t('paywall_title')}</span>`), `${loc}: the row does not name Pexi Plus`);
    assert.ok(row.includes(`<span class="ilist-v">${t('you_plus_value')}</span>`), `${loc}: no "View plans"`);
    assert.equal((block.match(/data-act="plus"/g) ?? []).length, 1, `${loc}: two ways to the paywall`);
  }
  setLocale('en');
});

test('the Pexi Plus row does not repeat its heading, and the scan allowance sits under it', () => {
  for (const loc of ['en', 'fr']) {
    setLocale(loc);
    const html = render();
    const block = html.match(/<section[^>]*data-plus-block[\s\S]*?<\/section>/)?.[0] ?? '';
    const row = block.match(/<button[^>]*data-act="plus"[^>]*>[\s\S]*?<\/button>/)?.[0] ?? '';
    assert.ok(row, loc);
    const heading = block.match(/<h2 class="sect-h">([^<]*)<\/h2>/)?.[1] ?? '';
    assert.ok(heading, `${loc}: the block has no heading`);
    assert.doesNotMatch(row, new RegExp(`>${heading}<`), `${loc}: the row repeats its heading`);
    assert.match(block, /data-no-meter/, `${loc}: "No scan limit." belongs with Plus`);
  }
  setLocale('en');
});
