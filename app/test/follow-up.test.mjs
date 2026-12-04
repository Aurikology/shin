/**
 * The questions after the first answers (follow-up.js; distribution plan APP-SPECS S1 and S2, Jamin 2026-12-04).
 *
 * WHAT THIS HOLDS (the numbered rules in follow-up.js's header)
 *   1. Only after a verdict sheet closes.
 *   2. One card a launch.
 *   3. Never on the same close as the phone's review prompt.
 *   4. Answered questions are never asked again; "Not now" declines one for good; the order is heard first.
 *   5. The camera asks only at rest, spending the unprompted budget (held on the camera's source).
 *   6. The answer is saved the way the welcome flow saves it, marked `where: after_answer`.
 * Plus: the card's text exists in English and French, and the new "how did you hear" channels are all worded.
 *
 * The card's clicks in a real DOM are driven by scripts/system-test/follow-up-browser.mjs (Playwright).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });

const fu = await import('../public/js/follow-up.js');
const flow = await import('../public/js/onboarding-flow.js');
const { TABLES } = await import('../public/js/ui-strings.js');
const { setLocale } = await import('../public/js/lib/locale.js');

const closed = { verdictClosed: true, reviewAsking: false, asked: false };
const withAnswers = (answers = {}, declined) => ({ onboarding: { answers, ...(declined ? { declined } : {}) } });

test('1. nothing is asked unless a verdict sheet was just closed', () => {
  assert.equal(fu.nextFollowUp(withAnswers(), { ...closed, verdictClosed: false }), null);
  assert.equal(fu.nextFollowUp(withAnswers(), closed)?.id, 'heard');
});

test('2. one card a launch', () => {
  assert.equal(fu.nextFollowUp(withAnswers(), { ...closed, asked: true }), null);
});

test('3. never on the same close as the review prompt', () => {
  assert.equal(fu.nextFollowUp(withAnswers(), { ...closed, reviewAsking: true }), null);
});

test('4. heard first; answered and declined questions are skipped; all done means nothing', () => {
  assert.equal(fu.nextFollowUp(withAnswers(), closed).id, 'heard');
  assert.equal(fu.nextFollowUp(withAnswers({ heardFrom: 'reddit' }), closed).id, 'frequency');
  assert.equal(fu.nextFollowUp(withAnswers({}, ['heard']), closed).id, 'frequency', 'Not now on heard was asked again');
  // An older build's first run answered three of them: only heard is left.
  assert.equal(fu.nextFollowUp(withAnswers({ gender: 'male', shopsPerWeek: 'regular', shopTypes: ['groceries'] }), closed).id, 'heard');
  // A multi choice with nothing picked is not answered.
  assert.equal(fu.nextFollowUp(withAnswers({ heardFrom: 'x', shopsPerWeek: 'regular', shopTypes: [] }), closed).id, 'shops');
  assert.equal(fu.nextFollowUp(withAnswers({ heardFrom: 'x', shopsPerWeek: 'r', shopTypes: ['groceries'], gender: 'prefer_not' }), closed), null);
  assert.equal(fu.nextFollowUp(withAnswers({}, ['heard', 'frequency', 'shops', 'gender']), closed), null);
});

test('5. the camera asks only at rest, spends the unprompted budget, and a new scan clears the card', () => {
  const cam = readFileSync(new URL('../public/js/screens/camera.js', import.meta.url), 'utf8');
  const body = cam.slice(cam.indexOf('function scheduleFollowUp'), cam.indexOf('function scheduleFollowUp') + 1600);
  assert.match(body, /if \(!closed\?\.verdictClosed \|\| closed\.reviewAsking\) return;/);
  assert.match(body, /cam\.dataset\.state !== 'idle'/);
  assert.match(body, /slot\.querySelector\('\.sheet, \.padsheet, \[data-pad\], \.fu'\)/);
  assert.match(body, /!store\.canInterrupt\(\)/);
  assert.match(body, /if \(mountFollowUp\(slot, step, \{ store, track \}\)\) store\.recordInterruption\(\);/);
  // reset() reads the close before it clears the slot, and schedules after the camera is idle again.
  const reset = cam.slice(cam.indexOf('    function reset() {'), cam.indexOf('    function reset() {') + 4000);
  assert.ok(reset.indexOf('const closedAnswer = reviewNoteClose();') < reset.indexOf("slot.innerHTML = '';"));
  assert.ok(reset.indexOf("setState('idle');") < reset.indexOf('scheduleFollowUp(closedAnswer);'));
  // The timer is declared before anything can call reset (no temporal dead zone at first render).
  assert.ok(cam.indexOf('let followUpTimer = null;') < cam.indexOf('    function reset() {'));
  assert.ok(cam.indexOf('let followUpTimer = null;') < cam.indexOf('reviewPrompter.noteSession();'));
});

test('6. Not now declines for good and is on record', () => {
  let state = withAnswers();
  const events = [];
  const store = { update: (fn) => { state = typeof fn === 'function' ? fn(state) : { ...state, ...fn }; } };
  fu.decline({ store, track: (type, p) => events.push([type, p]) }, 'heard');
  fu.decline({ store, track: () => {} }, 'heard');
  assert.deepEqual(state.onboarding.declined, ['heard']);
  assert.deepEqual(events, [['follow_up_declined', { step: 'heard' }]]);
  assert.equal(fu.nextFollowUp(state, closed).id, 'frequency');
});

test('7. an answer is saved as the welcome flow saves it, marked after_answer', () => {
  let state = withAnswers();
  const events = [];
  const store = { update: (fn) => { state = fn(state); } };
  flow.recordAnswer({ store, track: (type, p) => events.push([type, p]) }, 'heard', 'heardFrom', 'reddit', { where: 'after_answer' });
  assert.equal(state.onboarding.answers.heardFrom, 'reddit');
  assert.deepEqual(events.at(-1), ['onboarding_answer', { step: 'heard', key: 'heardFrom', value: 'reddit', where: 'after_answer' }]);
  // mountFollowUp saves through exactly this call.
  const src = readFileSync(new URL('../public/js/follow-up.js', import.meta.url), 'utf8');
  assert.match(src, /recordAnswer\(\{ store, track \}, step\.id, step\.key, value, \{ where: 'after_answer' \}\)/);
});

test('8. every word on the card exists in English and French, with every heard channel', () => {
  const heard = flow.stepById('heard');
  assert.deepEqual(heard.options, ['appstore', 'friend', 'tiktok', 'instagram', 'youtube', 'reddit', 'google', 'facebook', 'news', 'school', 'store', 'other']);
  for (const lang of ['en', 'fr']) {
    for (const k of ['fu_kicker', 'fu_not_now', 'fu_done']) assert.ok(TABLES[lang][k], `${lang}: ${k}`);
    for (const id of flow.FOLLOW_UPS) {
      const step = flow.stepById(id);
      assert.ok(TABLES[lang][`onb_${id}_q`], `${lang}: onb_${id}_q`);
      for (const o of step.options) assert.ok(TABLES[lang][`onb_${id}_${o}`], `${lang}: onb_${id}_${o}`);
    }
  }
  assert.equal(TABLES.en.onb_heard_q, 'How did you hear about Pexi?');
});

test('9. the card: question, every option, Not now; Done only for a multi choice; long lists in two columns', () => {
  setLocale('en');
  const heard = fu.followUpHtml(flow.stepById('heard'));
  assert.match(heard, /How did you hear about Pexi\?/);
  assert.match(heard, /One quick question/);
  assert.equal((heard.match(/class="fu-opt"/g) || []).length, 12);
  assert.match(heard, /fu-opts fu-opts-two/);
  assert.match(heard, /data-fu-act="later">Not now</);
  assert.doesNotMatch(heard, /data-fu-act="done"/);
  assert.match(heard, /role="radiogroup"/);
  const shops = fu.followUpHtml(flow.stepById('shops'));
  assert.match(shops, /data-fu-act="done" disabled>Done</);
  assert.match(shops, /role="group"/);
  assert.match(shops, /role="checkbox"/);
  const freq = fu.followUpHtml(flow.stepById('frequency'));
  assert.match(freq, /<small>Occasional shopper<\/small>/);
  setLocale('fr');
  assert.match(fu.followUpHtml(flow.stepById('heard')), /Comment as-tu entendu parler de Pexi/);
  setLocale('en');
});
