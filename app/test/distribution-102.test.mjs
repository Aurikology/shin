/**
 * Version 1.0.2, distribution plan (docs/distribution/APP-SPECS.md S4, S5, and French on the phone):
 *   - "Tell a friend about Pexi" opens the phone's share sheet with one line and the App Store link; with no
 *     share sheet the link is copied and the shopper is told; a failure is said on the page, never swallowed.
 *   - Settings runs in the order Jamin asked for: Plus and your saved items first, rating and "tell a friend"
 *     next, tune-ups last.
 *   - A share is counted as an event with the card's tier, and the card says what Pexi is.
 *   - The iPhone app declares French, so a French phone opens Pexi in French.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });

const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const { shareLink } = await import('../public/js/lib/native-share.js');
const { tellFriend } = await import('../public/js/screens/you.js');
const { fitText } = await import('../public/js/screens/share.js');
const { TELL_FRIEND_URL } = await import('../public/js/plus-config.js');
const { t } = await import('../public/js/ui-strings.js');
const { setLocale } = await import('../public/js/lib/locale.js');

/* A page with only the status line tellFriend writes to. */
function page() {
  const status = { textContent: '', hidden: true };
  return { root: { querySelector: (sel) => (sel === '[data-tell-status]' ? status : null) }, status };
}

test('shareLink: the native share plugin gets the line, the link and a title (native route)', async () => {
  const sent = [];
  const win = { Capacitor: { Plugins: { Share: { share: async (d) => { sent.push(d); } } } } };
  assert.equal(await shareLink({ title: 'T', text: 'hi', url: TELL_FRIEND_URL, win }), 'native');
  assert.deepEqual(sent, [{ title: 'T', text: 'hi', url: TELL_FRIEND_URL, dialogTitle: 'T' }]);
});

test('shareLink: the web share sheet when there is no plugin; "none" with neither; a cancel is a dismissal; other faults throw', async () => {
  const sent = [];
  assert.equal(await shareLink({ title: 'T', text: 'hi', url: 'u', win: { navigator: { share: async (d) => { sent.push(d); } } } }), 'web');
  assert.deepEqual(sent, [{ title: 'T', text: 'hi', url: 'u' }]);
  assert.equal(await shareLink({ title: 'T', text: 'hi', url: 'u', win: { navigator: {} } }), 'none');
  const abort = Object.assign(new Error('Share canceled'), { name: 'AbortError' });
  assert.equal(await shareLink({ text: 'x', url: 'u', win: { navigator: { share: async () => { throw abort; } } } }), 'dismissed');
  await assert.rejects(shareLink({ text: 'x', url: 'u', win: { navigator: { share: async () => { throw new Error('boom'); } } } }), /boom/);
});

test('tell a friend: the share sheet gets the line and the Canadian App Store link, and nothing is shown on the page', async () => {
  const { root, status } = page();
  let got = null;
  const how = await tellFriend(root, null, { share: async (d) => { got = d; return 'native'; } });
  assert.equal(how, 'native');
  assert.equal(got.url, 'https://apps.apple.com/ca/app/id6821190920');
  assert.equal(got.text, t('tell_friend_text'));
  assert.equal(status.hidden, true);
});

test('tell a friend with no share sheet: the line and link are copied and the shopper is told (control: a phone with one copies nothing)', async () => {
  const { root, status } = page();
  const copied = [];
  const clipboard = { writeText: async (s) => { copied.push(s); } };
  assert.equal(await tellFriend(root, null, { share: async () => 'none', clipboard }), 'copied');
  assert.deepEqual(copied, [`${t('tell_friend_text')} ${TELL_FRIEND_URL}`]);
  assert.equal(status.hidden, false);
  assert.equal(status.textContent, t('tell_friend_copied'));
  const c2 = [];
  await tellFriend(page().root, null, { share: async () => 'native', clipboard: { writeText: async (s) => { c2.push(s); } } });
  assert.equal(c2.length, 0, 'control failed: copied although the share sheet opened');
});

test('tell a friend that fails is said on the page, in the shopper\'s language, and logged', async () => {
  const { root, status } = page();
  const errors = [];
  const orig = console.error;
  console.error = (...a) => errors.push(a.join(' '));
  try {
    assert.equal(await tellFriend(root, null, { share: async () => { throw new Error('plugin died'); } }), 'failed');
  } finally { console.error = orig; }
  assert.equal(status.textContent, t('tell_friend_failed'));
  assert.equal(status.hidden, false);
  assert.ok(errors.some((e) => /plugin died/.test(e)), 'the fault was not logged');
});

test('the tell-a-friend line and the new Settings headings exist in English and French, and differ', () => {
  const keys = ['you_scans_h', 'you_share_h', 'you_tell_friend', 'tell_friend_title', 'tell_friend_text', 'tell_friend_copied', 'tell_friend_failed', 'share_card_what', 'share_text_sign'];
  const en = Object.fromEntries(keys.map((k) => [k, t(k)]));
  setLocale('fr');
  try {
    for (const k of keys) {
      assert.ok(t(k) && t(k) !== k, `no French for ${k}`);
      assert.notEqual(t(k), en[k], `French ${k} is the English text`);
    }
    assert.match(t('tell_friend_text'), /App Store :$/, 'the French line ends with a non-breaking space before the colon');
  } finally { setLocale('en'); }
});

test('Settings order: Plus, your scans, share and rate, look and language, help, privacy, then the tune-ups last', () => {
  const src = read('../public/js/screens/you.js');
  const at = (s) => { const i = src.indexOf(s); assert.ok(i > 0, `missing ${s}`); return i; };
  const order = [
    "t('paywall_title')", "t('you_scans_h')", "t('you_share_h')", 'you_look_h', "t('you_help_h')", "t('you_data_h')",
    "t('you_prices_h')", "t('you_scanning_h')",
  ];
  // Privacy and Help: the order they render in the template.
  const pos = order.map(at);
  assert.ok(pos[0] < pos[1] && pos[1] < pos[2] && pos[2] < pos[3], 'Plus, scans, share, look are not in that order');
  assert.ok(Math.max(pos[4], pos[5]) < pos[6] && pos[6] < pos[7], 'the tune-ups are not last');
  // Aurik's invite section (gap 104) sits with the sharing rows, before the look and language.
  assert.ok(at("t('ref_heading')") > pos[2] && at("t('ref_heading')") < pos[3], 'Invite friends is not next to Share Pexi');
  assert.ok(at('data-rate-pexi') > pos[2] && at('data-rate-pexi') < pos[3], 'Rate Pexi is not in the share block');
  assert.ok(at('data-act="buzz"') > pos[3] && at('data-act="buzz"') < Math.min(pos[4], pos[5]), 'Haptics is not under Look and language');
  for (const act of ['watchlist', 'pastscans', 'tell-friend']) assert.match(src, new RegExp(`closest\\('\\[data-act="${act}"\\]'\\)`), `no click for ${act}`);
});

test('share: every share is sent as share_done with method, how and the card tier; a dismissal is sent but not counted', () => {
  const src = read('../public/js/screens/share.js');
  assert.match(src, /trackEvent\('share_done', \{ method, how: String\(how \?\? 'unknown'\), tier: card\.tierId \?\? null \}\)/);
  assert.doesNotMatch(src, /card\.tier \?\?/, 'card.tier does not exist on a card; the tier is card.tierId');
  assert.match(src, /if \(how !== 'dismissed'\) ctx\.store\.update/);
  for (const [m, h] of [['copy', 'copied'], ['save', 'saved']]) assert.match(src, new RegExp(`counted\\('${m}', '${h}'\\)`));
  assert.match(src, /counted\('sheet', how\)/);
  assert.match(src, /t\('share_text_sign'\)/);
});

test('fitText: fits as is, is cut with an ellipsis when too wide, and gives nothing with no room', () => {
  const g = { measureText: (s) => ({ width: s.length * 10 }) };
  assert.equal(fitText(g, 'grocery', 100), 'grocery');
  const cut = fitText(g, 'grocery price checker', 100);
  assert.ok(cut.endsWith('…') && g.measureText(cut).width <= 100, cut);
  assert.equal(fitText(g, 'x', 0), '');
  assert.equal(fitText(g, 'x', -5), '');
});

test('the follow-up question also rises after an estimate (a catalogue answer), never after a refusal', () => {
  const src = read('../public/js/screens/camera.js');
  const body = src.slice(src.indexOf('function reviewNoteClose()'), src.indexOf('function scheduleFollowUp('));
  assert.match(body, /\.sheet\.catalogue\[data-outcome="catalogue_hit"\]/, 'an estimate does not count as an answer');
  const selector = body.match(/const answer = slot\.querySelector\('([^']+)'\)/)?.[1] ?? '';
  assert.ok(selector, 'the answer selector is gone');
  assert.doesNotMatch(selector, /refusal|not_in_catalogue/, 'a refusal would count as an answer');
  assert.match(body, /return answer \? \{ verdictClosed: true, reviewAsking: false \} : null;/);
});

test('a Saved row says when it was saved in the shopper\'s language (French read "saved il y a 0 min")', async () => {
  const watchlist = await import('../public/js/screens/watchlist.js');
  const w = { id: 'k', label: 'Beurre', lastCents: 499, usualCents: 600, savedAt: new Date().toISOString() };
  assert.match(watchlist.row(w, []), /saved /);
  setLocale('fr');
  try {
    const fr = watchlist.row(w, []);
    assert.match(fr, /enregistré /);
    assert.doesNotMatch(fr, /\bsaved\b/, 'an English word on a French row');
  } finally { setLocale('en'); }
});

test('the iPhone app declares English and French (a French phone opens Pexi in French)', () => {
  const plist = read('../../native/ios/App/App/Info.plist');
  const m = plist.match(/<key>CFBundleLocalizations<\/key>\s*<array>([\s\S]*?)<\/array>/);
  assert.ok(m, 'no CFBundleLocalizations');
  const langs = [...m[1].matchAll(/<string>([^<]+)<\/string>/g)].map((x) => x[1]);
  assert.deepEqual(langs.sort(), ['en', 'fr']);
});
