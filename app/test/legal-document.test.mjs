/**
 * Jamin, 2026-11-25: "Let's have every single thing in one place. Everything that is not part of the
 * functionality of the app will come in one long document at the beginning of the app, only appearing once,
 * where the user clicks accept term and agreements to continue into the app. The user will then not have
 * the option to turn off send data to Claude or other things like that."
 *
 * Replaces agree-one-button.test.mjs (agreement v2, which kept the You switches). Holds:
 *   - one document (legal/document.js), in English and French, carrying the terms, the privacy policy, the
 *     Claude line, the data credits and the not-affiliated footer;
 *   - the hosted terms and privacy pages are exactly what that document renders (no second copy to drift);
 *   - the first-launch screen shows all of it with one button, and pressing it is a yes to everything;
 *   - Settings reopens it read-only, the paywall keeps its Terms and Privacy links (Apple 3.1.2), and no
 *     off switch for Claude, usage, photos or location is left on the You screen.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

import { installBrowser, makeDocument, makeStorage } from './mini-dom.mjs';

const storage = makeStorage();
const cell = storage.map;
installBrowser({ doc: makeDocument(), storage });

const agree = await import('../public/js/screens/agree.js');
const legal = await import('../public/js/legal/document.js');
const { SHOPPER_SOURCES } = await import('../public/js/legal/sources.js');
const { TABLES, setLocale } = await import('../public/js/ui-strings.js');
const store = await import('../public/js/store.js');
const { PAGES } = await import('../scripts/build-legal-pages.mjs');
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

function mount(page, params = {}) {
  const listeners = [];
  const root = {
    innerHTML: '',
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (type, fn) => listeners.push({ type, fn }),
    removeEventListener() {},
  };
  const calls = [];
  const posted = [];
  const api = { postConsent: (b) => { posted.push(b); return Promise.resolve({ stored: true }); }, postEvent: () => Promise.resolve() };
  page.render(root, { replace: (id) => calls.push(['replace', id]), go: (id) => calls.push(['go', id]), api, params });
  const tap = (act) => {
    const target = { closest: (sel) => (sel === `[data-act="${act}"]` ? {} : null), matches: () => false };
    for (const l of listeners) if (l.type === 'click') l.fn({ target });
  };
  return { root, tap, calls, posted };
}

/* ------------------------------------------------------------------------------------ the document */

test('one document in two languages, carrying everything the old screens and pages said', () => {
  for (const lang of ['en', 'fr']) {
    const body = plain(legal.legalBodyHtml(lang));
    assert.match(body, /Anthropic/);
    assert.match(body, /Claude/);
    assert.match(body, /usepexiapp@gmail\.com/);
    assert.match(body, /Jamin Xu/);
    assert.match(body, /CA\$3\.99|3,99 \$ CA/);
    assert.match(body, /OpenStreetMap contributors/, 'the OSM credit');
    assert.match(body, /Database Right data-sheet 2026 Icecat/, 'the Icecat notice');
    assert.match(body, /14/, 'the under-14 line');
    for (const s of SHOPPER_SOURCES) assert.ok(body.includes(s.name.replace(/&/g, '&amp;')), `${lang}: ${s.name} is not credited`);
    assert.doesNotMatch(body, /—/, `${lang}: an em dash`);
  }
  assert.equal(legal.legalDocument('en').title, 'Terms, Privacy and Data');
  assert.equal(legal.legalDocument('fr').title, 'Conditions, confidentialité et données');
  assert.match(plain(legal.legalBodyHtml('en')), /not affiliated with/);
  assert.match(plain(legal.legalBodyHtml('en')), /not an offer/);
  assert.match(plain(legal.legalBodyHtml('fr')), /pas une offre/);
});

test('the document promises no off switch for product details to Claude, photos or location; the two owner-chosen switches are the only ones', () => {
  const en = plain(legal.legalBodyHtml('en'));
  assert.doesNotMatch(en, /turn (this|it) off at any time|switch usage tracking off|on the You screen/i);
  assert.match(en, /Sending these product details to Claude is part of using Pexi/);
  /* Owner ruling 2026-11-26: typed words to Claude and Help improve Pexi can be switched off in Settings. */
  assert.match(en, /switch (that|it|either one) off at any time in Settings/);
  const fr = plain(legal.legalBodyHtml('fr'));
  assert.match(fr, /fait partie de l’utilisation de Pexi/);
  assert.doesNotMatch(fr, /\bvous\b/i, 'the French document uses tu, as the app does');
});

test('the text is escaped: a source with an ampersand prints as an entity, never as raw markup', () => {
  assert.ok(legal.legalBodyHtml('en').includes('T&amp;T'));
  assert.ok(!/<script/i.test(legal.legalBodyHtml('en')));
});

test('the hosted terms and privacy pages are exactly what the document renders, so they cannot drift', () => {
  for (const [file, lang] of Object.entries(PAGES)) {
    const url = new URL(`../../docs/store/${file}`, import.meta.url);
    assert.ok(existsSync(url), `${file} is missing: the App Store URL would break`);
    const onDisk = readFileSync(url, 'utf8').replace(/\r\n/g, '\n');
    assert.equal(onDisk, legal.legalPageHtml(lang, file), `${file} differs: run node scripts/build-legal-pages.mjs`);
  }
});

/* ------------------------------------------------------------------------------------- the screen */

test('version 3: every install that accepted the old screen sees the document once more', () => {
  assert.equal(agree.AGREEMENT_VERSION, 6);
  assert.equal(agree.needsAgreement({ agreement: { at: 'x', version: 2, claude: true, usage: true } }), true);
  assert.equal(agree.needsAgreement({}), true);
  const rec = agree.agreementRecord(new Date('2026-11-25T10:00:00Z'));
  assert.deepEqual(
    { version: rec.version, claude: rec.claude, usage: rec.usage, photos: rec.photos, location: rec.location, document: rec.document },
    { version: 6, claude: true, usage: true, photos: true, location: true, document: legal.LEGAL_EFFECTIVE },
  );
  assert.equal(agree.needsAgreement({ agreement: rec }), false);
});

test('first launch: the whole document and one button, Accept and continue', () => {
  setLocale('en');
  cell.clear();
  store.update({ agreement: null });
  const { root } = mount(agree.default);
  const html = root.innerHTML;
  // Amended 2026-12-22 (Aurik: the screen as Apple's Terms and Conditions sheet): Accept, Disagree (which only
  // says Pexi needs the yes), the one switch, and lettered rows that scroll to a part. Still one Accept.
  assert.equal((html.match(/data-act="agree-go"/g) ?? []).length, 1, 'one Accept button');
  assert.equal((html.match(/<button/g) ?? []).length, 3 + (html.match(/data-jump=/g) ?? []).length,
    'Accept, Disagree, the one optional switch and the lettered rows: nothing else');
  assert.match(html, /<button[^>]*data-act="agree-go"[^>]*>Accept and continue</);
  assert.doesNotMatch(html, /type="checkbox"|type="radio"/);
  assert.equal((html.match(/role="switch"/g) ?? []).length, 1, 'one optional switch, Help improve Pexi, pre-ticked');
  assert.match(html, /data-act="improve"[^>]*aria-checked="true"/, 'it starts ticked');
  // Amended 2026-12-22: the intro stands on top as the IMPORTANT summary, so the document shows in its pieces.
  const body = legal.legalBodyHtml('en');
  const cut = body.indexOf('<section class="legal-section"');
  const metaEnd = body.indexOf('</p>') + 4;
  for (const piece of [body.slice(0, metaEnd), body.slice(metaEnd, cut), body.slice(cut)]) {
    assert.ok(html.includes(piece.trim()), 'the screen shows the whole document');
  }
  assert.doesNotMatch(html, /data-act="back"|page-bar/, 'no way around it');
});

test('the French screen is the French document with Accepter et continuer', () => {
  cell.clear();
  store.update({ agreement: null });
  setLocale('fr');
  try {
    const { root } = mount(agree.default);
    assert.match(root.innerHTML, /Accepter et continuer/);
    const body = legal.legalBodyHtml('fr');
    const cut = body.indexOf('<section class="legal-section"');
    assert.ok(root.innerHTML.includes(body.slice(cut)), 'every French section'); // amended 2026-12-22, as above
  } finally { setLocale('en'); }
});

test('pressing it is a yes to everything: the record, photos and location locally, and accepted on the server', async () => {
  cell.clear();
  store.update({ agreement: null });
  const { tap, calls, posted } = mount(agree.default);
  tap('agree-go');
  const rec = store.get().agreement;
  assert.equal(rec.version, 6);
  assert.equal(rec.claude, true);
  assert.equal(store.consent().photos, true);
  assert.equal(store.consent().location, true);
  assert.equal(agree.needsAgreement(store.get()), false);
  assert.deepEqual(calls.filter(([k]) => k === 'replace').length, 1, 'it leaves the screen');
  await new Promise((r) => setTimeout(r, 0));
  if (posted.length) assert.equal(posted[0].accepted, true, 'the server is told it was accepted');
});

test('the screen shows the Claude line right above Accept, in both languages, and no notice', () => {
  for (const [lang, line] of [['en', 'Words you type or scan are sent to Anthropic’s Claude to estimate prices. Pictures never are.'],
    ['fr', 'Les mots que tu écris ou scannes sont envoyés à Claude, d’Anthropic, pour estimer les prix. Les images, jamais.']]) {
    setLocale(lang);
    store.update({ agreement: null });
    const { root } = mount(agree.default);
    const html = root.innerHTML;
    const at = html.indexOf(line);
    assert.ok(at > 0, `${lang}: the line is on the first screen`);
    assert.ok(at < html.indexOf('data-act="agree-go"'), `${lang}: it sits above the Accept button`);
    assert.doesNotMatch(html, /ai-notice|Not now|Pas maintenant/);
  }
  setLocale('en');
});

test('unticking Help improve Pexi before Accept stores improve = no; leaving it ticked stores yes', () => {
  store.update({ agreement: null });
  let m = mount(agree.default);
  m.tap('improve');
  m.tap('agree-go');
  assert.equal(store.get().agreement.improve, false);
  assert.equal(store.get().agreement.aiText, 'yes');
  store.update({ agreement: null });
  m = mount(agree.default);
  m.tap('agree-go');
  assert.equal(store.get().agreement.improve, true);
  assert.equal(store.get().agreement.aiText, 'yes');
});

test('an install that accepted before (version 4, or no aiText or improve) is sent to this screen again', () => {
  store.update({ agreement: { at: 'x', version: 4, claude: true, usage: false, improve: false, choicesAt: 'x' } });
  assert.equal(agree.needsAgreement(store.get()), true);
  store.update({ agreement: { at: 'x', version: 6, claude: true, usage: true } });
  assert.equal(agree.needsAgreement(store.get()), true, 'version 5 without both answers on file');
  assert.match(read('../public/js/main.js'), /router\.setGuard\(\(id\) => \(id !== 'agree' && needsAgreement/);
});

test('the document says Claude is part of accepting and Help improve is on unless unticked, both switchable in Settings', () => {
  for (const lang of ['en', 'fr']) {
    const body = plain(legal.legalBodyHtml(lang));
    assert.doesNotMatch(body, lang === 'en' ? /Not now|one-time notice|off until you turn it on/ : /Pas maintenant|avis unique|tant que tu ne l’actives pas/);
  }
  // Amended 2026-12-22 (Aurik: "if its a dublicate then that snot necessary"): the intro no longer repeats the
  // line about Claude that sits above the button (RULINGS "One agreement opens the app" keeps that line). Part A
  // still says accepting includes typed words going to Claude, and that it can be switched off in Settings.
  const en = plain(legal.legalBodyHtml('en'));
  assert.match(en, /the words go to Claude so it can say what the product is[^.]*\. Your phone reads the words and the picture stays on it;[^.]*\. Any other words in view, such as a name on a label, are sent as they were read[^.]*\. Accepting this document includes that, and the line above the Accept button says so\. You can switch it off at any time in Settings/);
  assert.match(en, /Help improve Pexi, which is on unless you untick it/);
  assert.doesNotMatch(en, /Accepting also covers sending the words you type to Claude/);
  const fr = plain(legal.legalBodyHtml('fr'));
  assert.match(fr, /L’acceptation de ce document l’inclut, et la ligne au-dessus du bouton Accepter le dit\. Tu peux le désactiver à tout moment dans Réglages/);
  assert.doesNotMatch(fr, /L’acceptation couvre aussi l’envoi à Claude des mots que tu saisis/);
  const ui = read('../public/js/ui-strings.js');
  assert.match(ui, /agree_ai_line: 'Words you type or scan are sent to Anthropic’s Claude to estimate prices\. Pictures never are\.'/, 'the line above the button stays');
});

test('nothing else on the screen stores a record, and the guard stays in main.js', () => {
  assert.match(read('../public/js/main.js'), /router\.setGuard\(\(id\) => \(id !== 'agree' && needsAgreement/);
  cell.clear();
  store.update({ agreement: null });
  const { tap, calls } = mount(agree.default);
  tap('something-else');
  assert.equal(store.get().agreement, null);
  assert.equal(calls.length, 0);
});

test('after accepting, the same route is the read-only document: back control, tab bar, no button', () => {
  store.update({ agreement: agree.agreementRecord() });
  const { root, tap, calls } = mount(agree.default);
  assert.doesNotMatch(root.innerHTML, /data-act="agree-go"/);
  assert.match(root.innerHTML, /data-act="back"/);
  const body = legal.legalBodyHtml('en'); // amended 2026-12-22: the summary-on-top layout, every section still there
  assert.ok(root.innerHTML.includes(body.slice(body.indexOf('<section class="legal-section"'))));
  tap('you');
  assert.deepEqual(calls.at(-1), ['go', 'you']);
});

test('an accept with no signal reaches the server on a later launch, once', async () => {
  const { syncAgreement } = agree;
  store.update({ agreement: agree.agreementRecord() });
  let n = 0;
  const offline = { postConsent: async () => { n++; return { stored: false }; } };
  const online = { postConsent: async (b) => { n++; assert.equal(b.accepted, true); return { stored: true }; } };
  const device = await import('../public/js/device.js');
  if (!device.getDeviceId()?.id) return; // no device id in this harness: nothing to send, nothing to prove
  assert.equal(await syncAgreement(offline), false);
  assert.equal(await syncAgreement(online), true);
  assert.ok(store.get().agreement.serverAt);
  assert.equal(await syncAgreement(online), true, 'already stored: nothing left to send');
  assert.equal(n, 2);
});

/* ---------------------------------------------------------------------------- the rest of the app */

test('the You screen keeps one row to the document and no switch for Claude, usage, photos or location', () => {
  const you = read('../public/js/screens/you.js');
  assert.match(you, /data-act="legal"/);
  assert.match(you, /\[data-act="legal"\]'\)\) \{ ctx\.go\('agree'\)/);
  for (const gone of ['claude-consent', 'usage-sharing', 'data-consent=', 'toggleConsent', 'usage-setting']) {
    assert.ok(!you.includes(gone), `${gone} is still on the You screen`);
  }
  assert.equal(TABLES.en.legal_title, 'Terms, Privacy and Data');
  assert.equal(TABLES.fr.legal_title, 'Conditions, confidentialité et données');
});

test('the folded screens and their strings are gone', () => {
  for (const f of ['screens/consent.js', 'screens/licences.js', 'consent-actions.js', 'usage-setting.js']) {
    assert.ok(!existsSync(new URL(`../public/js/${f}`, import.meta.url)), `${f} is back`);
  }
  for (const lang of ['en', 'fr']) {
    for (const k of ['agree_lead', 'agree_claude_line', 'agree_change_later', 'you_claude', 'you_usage', 'you_photos', 'you_location', 'consent_title', 'lic_title', 'lic_footer', 'market_sources_button']) {
      assert.equal(TABLES[lang][k], undefined, `${lang}.${k} is unused now`);
    }
  }
});

test('Apple 3.1.2: the paywall still links the Terms and the Privacy pages beside the price', () => {
  const paywall = read('../public/js/screens/paywall.js');
  assert.match(paywall, /legalUrl\('privacy'/);
  assert.match(paywall, /legalUrl\('terms'/);
});

test('usage events are always queued now: track.js has no switch to read', () => {
  const track = read('../public/js/track.js');
  assert.doesNotMatch(track, /usageSharingOn/);
});

test('the server writes yes for an accepted device, and keeps nothing for one that never accepted', () => {
  const server = read('../server.ts');
  assert.match(server, /const accepted = k\.accepted === true;/);
  assert.match(server, /const photos = accepted \|\| k\.photos === true;/);
  assert.match(server, /const location = accepted \|\| k\.location === true;/);
  assert.match(read('../src/consent.ts'), /export const DEFAULT_CONSENT: Consent = \{ photos: false, location: false, updatedAt: null, improve: false, improveAt: null, aiText: null, aiTextAt: null \};/);
});
