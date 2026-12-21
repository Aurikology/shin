/**
 * Gap 104 (Aurik 2026-12-04, "referrals get free scan"): the invite section in Settings. Hidden until
 * the server answers with a code; every refusal the server can give has its own sentence, in both
 * languages; the invite text carries the code and the reward.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });
const you = (await import('../public/js/screens/you.js')).default;
const { t, setLocale } = await import('../public/js/ui-strings.js');
const { shareInvite } = await import('../public/js/lib/native-share.js');

function render() {
  const root = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };
  try {
    you.render(root, { api: { quota: () => new Promise(() => {}), referral: () => new Promise(() => {}) }, go() {}, replace() {}, params: {}, build: 'test' });
  } catch { /* the wiring after the markup needs a real page; the markup is what is read */ }
  return root.innerHTML;
}

test('the invite section is drawn hidden, with the code row, share, and the way to enter a code', () => {
  setLocale('en');
  const html = render();
  const block = html.match(/<section[^>]*data-ref-block[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.match(block, /data-ref-block hidden/, 'shown only once the server gives a code');
  assert.match(block, /Invite friends/);
  assert.match(block, /data-act="ref-share"/);
  assert.match(block, /data-act="ref-enter"[^>]*aria-expanded="false"/);
  assert.match(block, /<form[^>]*data-ref-form[^>]*hidden/);
  // After the Plus block: it is about scans, like the allowance.
  assert.ok(html.indexOf('data-ref-block') > html.indexOf('data-plus-block'));
});

test('every refusal the server gives has a sentence, English and French', () => {
  for (const loc of ['en', 'fr']) {
    setLocale(loc);
    for (const r of ['bad_code', 'unknown_code', 'own_code', 'already_used', 'mutual', 'offline']) {
      const s = t(`ref_${r}`);
      assert.ok(typeof s === 'string' && s.length > 8 && !s.startsWith('ref_'), `${loc} ${r}: ${s}`);
    }
    assert.match(t('ref_share_text', { code: 'ABC234', n: 5 }), /ABC234/);
    assert.match(t('ref_share_text', { code: 'ABC234', n: 5 }), /5/);
  }
  setLocale('en');
});

test('the server reasons and the screen keys match', () => {
  const server = readFileSync(new URL('../src/referral.ts', import.meta.url), 'utf8');
  const reasons = server.match(/export type RedeemRefusal = ([^;]+);/)[1].match(/'([a-z_]+)'/g).map((x) => x.slice(1, -1));
  const screen = readFileSync(new URL('../public/js/screens/you.js', import.meta.url), 'utf8');
  for (const r of reasons.filter((x) => x !== 'unavailable')) assert.match(screen, new RegExp(`'ref_${r}'`), r);
});

test('an invite shares as text with the link, and falls back to the clipboard', async () => {
  const sent = [];
  const web = { navigator: { share: async (d) => sent.push(d) } };
  assert.equal(await shareInvite({ text: 'code ABC234', url: 'https://x', title: 'Invite', win: web }), 'web');
  assert.equal(sent[0].url, 'https://x');
  const copied = [];
  const clip = { navigator: { clipboard: { writeText: async (s) => copied.push(s) } } };
  assert.equal(await shareInvite({ text: 'code ABC234', url: 'https://x', win: clip }), 'copied');
  assert.match(copied[0], /ABC234 https:\/\/x/);
  await assert.rejects(shareInvite({ text: 'a', url: 'b', win: { navigator: {} } }));
});

test('a spent week offers the invite on the paywall, and it leads to the invite section', async () => {
  setLocale('en');
  const pw = await import('../public/js/screens/paywall.js');
  const spent = pw.spentLines({ limit: 10, used: 10, resetsAt: new Date(Date.now() + 86_400_000).toISOString() });
  assert.match(spent, /data-act="invite"/);
  assert.match(spent, /invite a friend/i);
  const src = readFileSync(new URL('../public/js/screens/paywall.js', import.meta.url), 'utf8');
  assert.match(src, /ctx\.go\('you', \{ focus: 'invite' \}\)/);
  setLocale('fr');
  assert.doesNotMatch(t('paywall_invite'), /\bvous\b/);
  setLocale('en');
});

test('pressing Use with no code typed says what a code is and puts the cursor in the box (the full test saw it change nothing)', async () => {
  setLocale('en');
  const els = new Map();
  const stub = (sel) => {
    if (!els.has(sel)) {
      const listeners = {};
      els.set(sel, {
        sel, value: '', textContent: '', hidden: false, disabled: false, dataset: {}, style: {}, focused: 0,
        focus() { this.focused += 1; }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, toggleAttribute() {},
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        querySelector: (s) => stub(`${sel} ${s}`), querySelectorAll: () => [], closest: () => null,
        addEventListener(type, fn) { (listeners[type] ??= []).push(fn); }, removeEventListener() {}, listeners,
      });
    }
    return els.get(sel);
  };
  const root = { innerHTML: '', querySelector: stub, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, contains: () => false };
  const asked = [];
  try {
    you.render(root, { api: { quota: () => new Promise(() => {}), referral: () => new Promise(() => {}), redeemReferral: async (c) => { asked.push(c); return { ok: false, reason: 'unknown_code' }; } }, go() {}, replace() {}, params: {}, build: 'test' });
  } catch { /* wiring past the form may want more of a page */ }
  const submit = stub('[data-ref-form]').listeners.submit?.[0];
  assert.ok(submit, 'the invite form has a submit handler');
  stub('#you-ref-input').value = '   ';
  await submit({ preventDefault() {} });
  assert.equal(asked.length, 0, 'an empty code is never sent');
  assert.equal(stub('[data-ref-status]').textContent, t('ref_bad_code'));
  assert.equal(stub('#you-ref-input').focused, 1, 'the cursor goes to the code box');
});
