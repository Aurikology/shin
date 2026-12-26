/**
 * "Terms, Privacy and Data": the first screen of a new install, and the one screen that cannot be skipped.
 *
 * Jamin, 2026-11-25: "Everything that is not part of the functionality of the app will come in one long
 * document at the beginning of the app, only appearing once, where the user clicks accept term and
 * agreements to continue into the app. The user will then not have the option to turn off send data to
 * Claude or other things like that."
 *
 * So this screen shows the whole document (legal/document.js, the same words as the hosted terms and privacy
 * pages) and one button, "Accept and continue". The press is the answer to everything in it: usage
 * recording, product details going to Anthropic's Claude for estimates, photos and rough location (location
 * still only as far as the phone's own OS permission allows). There is no switch for any of them anywhere
 * in the app any more; the "Your data" consent screen and the "Data and licences" screen were folded in.
 *
 * TWO MODES, ONE SCREEN. Until this install has accepted the current version, the router guard (main.js,
 * `needsAgreement`) sends every route here and the page shows the button. After that, Settings opens this
 * same route to read the document again (Apple 5.1.1(i): the privacy policy stays reachable in the app),
 * with a back control and the tab bar instead of the button.
 *
 * THE PHONE CARRIES THE ANSWER. `api.js` sends `x-shin-claude: 1` while `agreement.claude` is true, and the
 * server makes no Claude call without it (server.ts `claudeRangeAsk`), so a phone that never accepted
 * shares nothing. The press also writes the server's consent row as yes (api.postConsent), which is what
 * `keepPhoto` / `keepLocation` read; a device with no row keeps nothing. The record also goes through the
 * events queue as `agreement`, which survives having no signal.
 *
 * VERSION 3 (2026-11-25): every install that accepted version 2 sees the document once more.
 *
 * VERSION 5 (2026-11-26, the owner's ruling after the legal review A G1 to G3; Apple 5.1.1(ii) and 5.1.2(i),
 * Quebec P-39.1 s.14): the one required Accept also covers typed searches going to Anthropic's Claude, said in
 * one plain line right above the button; tapping it stores `aiText` = yes with its time. There is no separate
 * typed-words notice any more. Beside it sits one optional, pre-ticked "Help improve Pexi" switch (usage
 * recording beyond answering and its use to improve Pexi); its value at Accept is stored as `improve` with a
 * time. Settings (you.js) keeps both switches so either can be turned off any time; typed searches off still
 * answers from Pexi's own data. Both are stored on the server with their times (api.postConsent) and the
 * SERVER enforces them: no Claude call with typed words without a stored aiText yes, no usage event kept
 * without a stored improve yes (server.ts, src/consent.ts). A device that accepted before (an older version,
 * or no aiText or improve on file) is shown this screen once more.
 */
import * as store from '../store.js';
import { track } from '../track.js';
import { escapeHtml, on } from '../lib/dom.js';
import { t } from '../ui-strings.js';
import { locale } from '../lib/locale.js';
import { firstScreen } from '../onboarding-flow.js';
import { getDeviceId } from '../device.js';
import { backButton, pageBar, goBack } from '../lib/pagebar.js';
import { legalDocument, legalBodyHtml, LEGAL_EFFECTIVE } from '../legal/document.js';
import { improveOn, aiTextAnswer, setChoice, syncChoices } from '../choices.js';
import { icon } from '../lib/icons.js';

/** The parts the lettered rows jump to, in order: what a shopper most wants to check before agreeing. */
const INDEX_SECTIONS = ['ai', 'records', 'sharing', 'plus'];

/* The choices live in choices.js so Settings can use them without importing this screen. */
export { improveOn, aiTextAnswer, setChoice, syncChoices };

/**
 * Bump when the document changes enough to ask again. 3: one document, no off switches (2026-11-25).
 * 4: the optional "Help improve Pexi" choice and the cross-border and recipient wording (2026-11-26).
 * 5: Accept itself covers typed searches going to Claude, and Help improve Pexi is pre-ticked on this screen
 * (the owner's ruling, 2026-11-26); every install that accepted before sees the screen once more.
 * 6: words scanned off a package or price tag go to Claude too (2026-12-26). A shopper who had switched words to
 * Claude off keeps that answer: accepting again never turns it back on.
 */
export const AGREEMENT_VERSION = 6;

/**
 * True until this install has accepted the current version with both answers on file: typed searches to
 * Claude (yes, or no once switched off in Settings) and Help improve Pexi. A device that accepted on an older
 * version, or before those two were stored, is shown the screen once more.
 */
export function needsAgreement(s) {
  const a = s?.agreement;
  return !(a?.at && a.version >= AGREEMENT_VERSION && a.claude === true
    && (a.aiText === 'yes' || a.aiText === 'no') && typeof a.improve === 'boolean');
}

/**
 * The record to store and send. Pure, so a test can hold it. Accepting is a yes to what the service needs:
 * product names and typed searches to Claude for estimates (`aiText` yes, with its time), the photo and rough
 * location the shopper's phone allows. Usage recording beyond that is the separate `improve` choice: ticked on
 * the first screen, so yes unless the shopper unticks it.
 */
export function agreementRecord(now = new Date(), { improve = true, aiText = 'yes' } = {}) {
  const on = improve !== false;
  const at = now.toISOString();
  return {
    at, version: AGREEMENT_VERSION, document: LEGAL_EFFECTIVE,
    claude: true, usage: on, improve: on, aiText: aiText === 'no' ? 'no' : 'yes', photos: true, location: true,
    choicesAt: at, aiTextAt: at, improveAt: at,
  };
}

/**
 * Everything the press does. Local first (the flags every check in the app reads at once), then the
 * server's consent row, then the event. Exported so a test can run it without a DOM.
 */
export function accept(api, now = new Date(), choices = {}) {
  const record = agreementRecord(now, { aiText: aiTextAnswer(), ...choices });
  store.update({ agreement: record });
  store.setConsent({ photos: true, location: true });
  void syncAgreement(api);
  track('agreement', record);
  return record;
}

/**
 * Tells the server this device accepted, so `keepPhoto` / `keepLocation` read yes. Marks the record once the
 * server says it is stored; main.js calls this on every launch until then, so an accept pressed with no
 * signal still reaches the server. Never throws.
 */
export async function syncAgreement(api) {
  try {
    const s = store.get();
    if (needsAgreement(s)) return false;
    if (s.agreement.serverAt) return await syncChoices(api);
    const device = getDeviceId();
    if (!device?.id || !api?.postConsent) return false;
    const a = s.agreement;
    const res = await api.postConsent({
      deviceId: device.id, accepted: true, photos: true, location: true,
      ...(typeof a.improve === 'boolean' ? { improve: a.improve } : {}),
      ...(a.aiText === 'yes' || a.aiText === 'no' ? { aiText: a.aiText === 'yes' } : {}),
    });
    if (res?.stored !== true) return false;
    const after = store.get().agreement;
    store.update({
      agreement: {
        ...after,
        serverAt: new Date().toISOString(),
        ...(after.choicesAt === a.choicesAt ? { choicesServerAt: a.choicesAt } : {}),
      },
    });
    return true;
  } catch {
    return false;
  }
}

export default {
  id: 'agree',
  title: 'Terms, Privacy and Data',
  titleKey: 'legal_title',

  render(root, ctx) {
    const lang = locale();
    const doc = legalDocument(lang);
    const asking = needsAgreement(store.get());
    let improve = true; // "Help improve Pexi" starts ticked; the shopper can untick it before Accept

    /* Aurik, 2026-12-22: laid out as Apple's own Terms and Conditions sheet. A small centred title, one card
       holding an IMPORTANT summary (the document's own intro), lettered rows that jump to the parts a shopper
       most wants, then the whole document; Agree and Disagree float over it. The words are unchanged. */
    const index = INDEX_SECTIONS
      .map((id) => doc.sections.find((s) => s.id === id))
      .filter(Boolean)
      .map((s, i) => `<button type="button" class="agree-row" data-jump="${escapeHtml(s.id)}">
            <span>${String.fromCharCode(65 + i)}. ${escapeHtml(s.h)}</span>${icon('right', 18)}</button>`)
      .join('');

    /* The document cut at its seams (legalBodyHtml: the meta line, the intro paragraphs, then the sections), so
       the intro can stand as the IMPORTANT summary and the date can open the full text. Every word still shows. */
    const body = legalBodyHtml(lang);
    const metaEnd = body.startsWith('<p class="legal-meta">') ? body.indexOf('</p>') + 4 : 0;
    const firstSection = body.indexOf('<section class="legal-section"');
    const cut = metaEnd > 0 && firstSection > metaEnd;
    const meta = cut ? body.slice(0, metaEnd) : '';
    const intro = cut ? body.slice(metaEnd, firstSection) : '';
    const rest = cut ? body.slice(firstSection) : body;
    const choice = asking ? `<div class="ilist consent-list agree-choice">
            <div class="ilist-row consent-row">
              <div class="consent-text">
                <span class="ilist-l" id="agree-improve-l">${escapeHtml(t('improve_title'))}</span>
                <p class="fineprint">${escapeHtml(t('improve_body'))} ${escapeHtml(t('improve_change'))}</p>
              </div>
              <button type="button" class="switch on" data-act="improve" role="switch"
                      aria-checked="true" aria-labelledby="agree-improve-l"></button>
            </div>
          </div>` : '';

    root.innerHTML = `
      <div class="page legal-page agree-grouped${asking ? ' agree-page' : ''}">
        <header class="page-head agree-head">
          ${asking ? '' : backButton()}
          <h1>${escapeHtml(doc.title)}</h1>
        </header>

        <article class="legal-doc agree-card" lang="${lang === 'fr' ? 'fr' : 'en'}">
          <p class="agree-kicker">${escapeHtml(t('agree_important'))}</p>
          ${intro}
          <nav class="agree-index" aria-label="${escapeHtml(t('agree_index_label'))}">${index}</nav>
          ${choice}
          <p class="agree-kicker agree-full">${escapeHtml(t('agree_full_document'))}</p>
          ${meta}
          ${rest}
        </article>

        ${asking
          ? `<div class="page-foot agree-foot">
          <p class="fineprint agree-ai-line" data-agree="ai-line">${escapeHtml(t('agree_ai_line'))}</p>
          <button type="button" class="cta" data-act="agree-go">${escapeHtml(t('agree_button'))}</button>
          <button type="button" class="cta agree-no" data-act="disagree">${escapeHtml(t('agree_disagree'))}</button>
          <p class="fineprint agree-no-note" data-agree="no-note" role="status" aria-live="polite" hidden>${escapeHtml(t('agree_disagree_note'))}</p>
        </div>`
          : pageBar('you')}
      </div>`;

    /* The listener sits on #screen, which the router keeps; aborted on leave so repeat visits add none. */
    const ac = new AbortController();
    on(root, 'click', (e) => {
      if (e.target.closest('[data-act="improve"]')) {
        improve = !improve;
        const sw = root.querySelector('[data-act="improve"]');
        sw?.setAttribute('aria-checked', String(improve));
        sw?.classList.toggle('on', improve);
        return;
      }
      const jump = e.target.closest('[data-jump]');
      if (jump) {
        root.querySelector(`#${jump.dataset.jump}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      if (e.target.closest('[data-act="disagree"]')) {
        /* Pexi cannot answer anything without the agreement, so Disagree keeps the shopper here and says so. */
        const note = root.querySelector('[data-agree="no-note"]');
        if (note) note.hidden = false; // nothing is recorded: no answer has been given yet
        return;
      }
      if (e.target.closest('[data-act="agree-go"]')) {
        accept(ctx.api, new Date(), { improve });
        ctx.replace(firstScreen(store.get()));
        return;
      }
      if (e.target.closest('[data-act="back"]')) { goBack(ctx, 'you'); return; }
      if (e.target.closest('[data-act="camera"]')) { ctx.go('camera'); return; }
      if (e.target.closest('[data-act="progress"]')) { ctx.go('progress'); return; }
      if (e.target.closest('[data-act="you"]')) ctx.go('you');
    }, ac.signal);
    return () => ac.abort();
  },
};
