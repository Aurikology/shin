/**
 * The review prompt (app/public/js/review-prompt.js): the decision, the timing, the web no-op, the event.
 * The platform's own prompt is the only ask (Apple, Google Play and the Competition Bureau are the named
 * costs of anything more), so the tests also pin that nothing here draws a question or a dialog.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  shouldAskForReview, winOf, emptyState, readState, writeState, reviewBlocked, requestNativeReview,
  createReviewPrompter, platformOf, localDay, REVIEW_KEY, ASK_DELAY_MS, MIN_DAYS_BETWEEN_ASKS,
} from '../public/js/review-prompt.js';
import { GOOD, GREAT, REASONABLE, BAD, NO_PRICE } from './verdict-fixtures.mjs';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 10, 14, 15, 0, 0).getTime();
const WIN = { basis: 'own_prices', zone: 'good' };

/*
 * Gap 103 (Jamin, 2026-12-03, "the app doesn't ask users for a rating"): the live server had 0 review_asked
 * among 12,140 events from 155 phones. The old rule (a third great or good verdict from Pexi's own prices, on two
 * days, never in the first session) asked nobody. Now a "clear answer" is any sheet whose price Pexi is
 * confident in, unless it told the shopper the price is bad; two of them, the last scan not a miss, and the
 * ask comes in the same visit.
 */

/** A record in which every condition holds; each test breaks exactly one. */
function readyState(over = {}) {
  return { ...emptyState(), sessions: 1, wins: 2, winDays: ['2026-11-14'], recent: [false, false], ...over };
}
const facts = (over = {}) => ({ state: readyState(), win: WIN, thumbDown: false, corrected: false, now: NOW, ...over });

test('the decision says yes when every condition holds', () => {
  assert.deepEqual(shouldAskForReview(facts()), { ask: true, blockedBy: null });
  assert.equal(shouldAskForReview(facts({ win: { basis: 'own_prices', zone: 'great' } })).ask, true);
});

test('any source Pexi is confident in counts, not only its own shop prices', () => {
  for (const basis of ['own_prices', 'claude_typical', 'national_average', 'category_prior', 'other_size']) {
    assert.equal(shouldAskForReview(facts({ win: { basis, zone: 'good' } })).ask, true, basis);
  }
  assert.equal(shouldAskForReview(facts({ win: null })).blockedBy, 'no_answer');
});

test('a reasonable price, or an answer with no price to judge, counts; a bad price does not', () => {
  for (const zone of ['great', 'good', 'reasonable', 'none']) {
    assert.equal(shouldAskForReview(facts({ win: { basis: 'own_prices', zone } })).ask, true, zone);
  }
  assert.equal(shouldAskForReview(facts({ win: { basis: 'own_prices', zone: 'bad' } })).blockedBy, 'zone');
});

test('a thumbs-down on that scan stops it', () => {
  assert.equal(shouldAskForReview(facts({ thumbDown: true })).blockedBy, 'thumb_down');
});

test('a correction opened on that scan stops it', () => {
  assert.equal(shouldAskForReview(facts({ corrected: true })).blockedBy, 'corrected');
});

test('it takes a second clear answer, and they may fall on one day in the first visit', () => {
  assert.equal(shouldAskForReview(facts({ state: readyState({ wins: 1 }) })).blockedBy, 'few_wins');
  assert.equal(shouldAskForReview(facts({ state: readyState({ wins: 0 }) })).blockedBy, 'few_wins');
  assert.equal(shouldAskForReview(facts({ state: readyState({ wins: 2, sessions: 1, winDays: ['2026-11-14'] }) })).ask, true);
  assert.equal(shouldAskForReview(facts({ state: readyState({ wins: 5 }) })).ask, true);
});

test('the scan just before must not be a miss', () => {
  for (const recent of [[false, true], [true, true], []]) {
    assert.equal(shouldAskForReview(facts({ state: readyState({ recent }) })).blockedBy, 'recent_miss', JSON.stringify(recent));
  }
  // An older miss does not count against it.
  assert.equal(shouldAskForReview(facts({ state: readyState({ recent: [true, false] }) })).ask, true);
});

test('the app version plays no part: only the 120-day gap spaces the asks', () => {
  // The version constant can sit unchanged for months, so it must never block a later ask.
  assert.equal(shouldAskForReview(facts({ state: readyState({ lastAskedAt: NOW - 200 * DAY }) })).ask, true);
  assert.equal(shouldAskForReview(facts({ state: readyState({ lastAskedAt: NOW - 200 * DAY }), version: '2026-09-19.1' })).ask, true);
  const src = readFileSync(new URL('../public/js/review-prompt.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /askedVersions|asked_this_version/, 'no per-version record is kept or read');
});

test('at least 120 days between asks', () => {
  assert.equal(shouldAskForReview(facts({ state: readyState({ lastAskedAt: NOW - (MIN_DAYS_BETWEEN_ASKS - 1) * DAY }) })).blockedBy, 'too_soon');
  assert.equal(shouldAskForReview(facts({ state: readyState({ lastAskedAt: NOW - MIN_DAYS_BETWEEN_ASKS * DAY }) })).ask, true);
});

test('winOf reads the verdict the way the sheet draws it', () => {
  assert.deepEqual(winOf(GOOD), { basis: 'own_prices', zone: 'good' });
  assert.deepEqual(winOf(GREAT), { basis: 'own_prices', zone: 'great' });
  assert.deepEqual(winOf(REASONABLE), { basis: 'own_prices', zone: 'reasonable' });
  assert.equal(winOf(BAD), null, 'a bad price is not the moment to ask');
  assert.deepEqual(winOf(NO_PRICE), { basis: 'own_prices', zone: 'none' }, 'the typical price with nothing to judge is still an answer');
  assert.deepEqual(winOf({ ...GOOD, basis: 'claude_typical' }), { basis: 'claude_typical', zone: 'good' });
  assert.equal(winOf({ ...GOOD, confidence: 'low' }), null, 'an answer Pexi is not sure of is not one to ask on');
  assert.equal(winOf(null), null);
  // A price typed on the sheet decides the zone, as on the sheet.
  assert.deepEqual(winOf(NO_PRICE, 399), { basis: 'own_prices', zone: 'great' });
  assert.equal(winOf(NO_PRICE, 749), null);
});

/* ------------------------------------------------------------------ timing */

function nativeWin(platform = 'ios') {
  const calls = [];
  return {
    calls,
    Capacitor: {
      getPlatform: () => platform,
      isPluginAvailable: (n) => n === 'InAppReview',
      Plugins: { InAppReview: { requestReview: () => { calls.push('requestReview'); return Promise.resolve(); } } },
    },
  };
}

function rig({ win = nativeWin(), blocked = () => false, state = readyState() } = {}) {
  const store = new Map([[REVIEW_KEY, JSON.stringify(state)]]);
  const timers = [];
  const events = [];
  const notAsked = [];
  const prompter = createReviewPrompter({
    onNotAsked: (why) => notAsked.push(why),
    win,
    now: () => NOW,
    track: (type, payload) => events.push({ type, payload }),
    version: '2026-11-14.1',
    isBlocked: () => blocked(),
    read: (k, f) => (store.has(k) ? store.get(k) : f),
    write: (k, v) => { store.set(k, v); return true; },
    setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimer: () => {},
  });
  const saved = () => readState((k, f) => (store.has(k) ? store.get(k) : f));
  return { prompter, timers, events, win, saved, notAsked };
}

// The record before this answer is counted: one clear answer, so the one being closed is the second.
const closing = { verdict: GOOD, typedCents: null, thumbDown: false, corrected: false };
const oneWin = readyState({ wins: 1 });

test('the ask goes out one second after the sheet closes, not before', () => {
  const r = rig({ state: oneWin });
  const decision = r.prompter.answerClosed(closing);
  assert.equal(decision.ask, true);
  assert.equal(r.timers.length, 1);
  assert.equal(r.timers[0].ms, ASK_DELAY_MS);
  assert.equal(ASK_DELAY_MS, 1000);
  assert.deepEqual(r.win.calls, [], 'nothing is asked while the second runs');
  r.timers[0].fn();
  assert.deepEqual(r.win.calls, ['requestReview']);
});

test('the closing answer is counted as the second', () => {
  const r = rig({ state: oneWin });
  r.prompter.answerClosed(closing);
  assert.equal(r.saved().wins, 2);
});

for (const [name, blocked] of [
  ['a sheet is open', { sheetOpen: true }],
  ['the price pad is open', { padOpen: true }],
  ['a field has the keyboard', { typing: true }],
  ['the camera is mid-scan', { state: 'reading' }],
  ['the pad state is up', { state: 'asking' }],
  ['the app is in the background', { hidden: true }],
  ['the screen is gone', { dead: true }],
]) {
  test(`when the second is up and ${name}, it does not ask and does not use up the ask`, () => {
    assert.equal(reviewBlocked(blocked), true);
    const r = rig({ state: oneWin, blocked: () => reviewBlocked(blocked) });
    r.prompter.answerClosed(closing);
    r.timers[0].fn();
    assert.deepEqual(r.win.calls, []);
    assert.deepEqual(r.events, []);
    assert.equal(r.saved().lastAskedAt, null);
  });
}

test('a camera at rest is not blocked', () => {
  assert.equal(reviewBlocked({}), false);
  assert.equal(reviewBlocked({ state: 'idle' }), false);
});

test('asking records the day, and logs one review_asked with no personal data', () => {
  const r = rig({ state: oneWin });
  r.prompter.answerClosed(closing);
  r.timers[0].fn();
  assert.deepEqual(r.events, [{ type: 'review_asked', payload: { platform: 'ios', appVersion: '2026-11-14.1' } }]);
  assert.equal(r.saved().lastAskedAt, NOW);
  // The next win asks for nothing until the gap has passed.
  const again = r.prompter.answerClosed(closing);
  assert.equal(again.blockedBy, 'too_soon');
});

test('Android asks through the same plugin and says so in the event', () => {
  const r = rig({ win: nativeWin('android'), state: oneWin });
  r.prompter.answerClosed(closing);
  r.timers[0].fn();
  assert.deepEqual(r.win.calls, ['requestReview']);
  assert.equal(r.events[0].payload.platform, 'android');
});

test('a thumbs-down or a correction on the scan is not counted and not asked', () => {
  for (const over of [{ thumbDown: true }, { corrected: true }]) {
    const r = rig({ state: oneWin });
    const decision = r.prompter.answerClosed({ ...closing, ...over });
    assert.equal(decision.ask, false);
    assert.equal(r.timers.length, 0);
    assert.equal(r.saved().wins, 1);
  }
});

test('an answer that is not a win asks for nothing and counts nothing', () => {
  const r = rig({ state: oneWin });
  const decision = r.prompter.answerClosed({ ...closing, verdict: BAD });
  assert.equal(decision.ask, false);
  assert.equal(r.saved().wins, 1);
});

test('the record counts sessions once per page load and keeps the last two scan outcomes', () => {
  const r = rig({ state: emptyState() });
  r.prompter.noteSession();
  r.prompter.noteSession();
  assert.equal(r.saved().sessions, 1);
  r.prompter.noteScan(true);
  r.prompter.noteScan(false);
  r.prompter.noteScan(false);
  assert.deepEqual(r.saved().recent, [false, false]);
  r.prompter.noteScan(true);
  assert.deepEqual(r.saved().recent, [false, true]);
});

test('a bridge that rejects is reported loudly and does not crash', async () => {
  const win = nativeWin();
  win.Capacitor.Plugins.InAppReview.requestReview = () => Promise.reject(new Error('no activity'));
  const r = rig({ win, state: oneWin });
  const realError = console.error;
  const said = [];
  console.error = (...args) => said.push(args);
  try {
    r.prompter.answerClosed(closing);
    r.timers[0].fn();
    await new Promise((resolve) => { setTimeout(resolve, 0); });
  } finally {
    console.error = realError;
  }
  assert.equal(said.length, 1, 'the fault is said on the console');
  assert.deepEqual(r.events.map((e) => e.type), ['review_asked', 'review_fault']);
});

/* ------------------------------------------------------------------ the web */

test('in a browser the call is a no-op: nothing asked, nothing recorded, nothing logged', () => {
  assert.equal(platformOf({}), 'web');
  assert.equal(platformOf({ Capacitor: { getPlatform: () => 'web' } }), 'web');
  assert.equal(requestNativeReview({}), 'web');
  assert.equal(requestNativeReview({ Capacitor: { getPlatform: () => 'web' } }), 'web');
  const web = { Capacitor: { getPlatform: () => 'web' } };
  const r = rig({ win: web, state: oneWin });
  const decision = r.prompter.answerClosed(closing);
  assert.deepEqual(decision, { ask: false, blockedBy: 'web' });
  assert.equal(r.timers.length, 0);
  assert.deepEqual(r.events, []);
  assert.equal(r.saved().wins, 1);
});

test('a wrapper built without the plugin asks for nothing and does not use up the ask', () => {
  const win = { Capacitor: { getPlatform: () => 'ios', isPluginAvailable: () => false } };
  assert.equal(requestNativeReview(win), 'unavailable');
  const r = rig({ win, state: oneWin });
  r.prompter.answerClosed(closing);
  r.timers[0].fn();
  assert.deepEqual(r.events, []);
  assert.equal(r.saved().lastAskedAt, null);
});

/*
 * Phone pass 102 (Mac, 180a50b, 2026-12-04): the after-answer question card never rose in 9 tries. The camera holds
 * the card back while the review prompt is asking on the same close, but "asking" was only the decision: when the
 * ask then did not go out (the camera was busy at the second, or the wrapper has no plugin) nothing was recorded,
 * so every later close decided "ask" again and the card was held back for good. The prompter now says so when an
 * ask it promised does not go out, and the camera gives the card that turn.
 */
test('an ask that does not go out says so, once, with the reason; one that goes out says nothing', () => {
  const blocked = rig({ state: oneWin, blocked: () => true });
  blocked.prompter.answerClosed(closing);
  blocked.timers[0].fn();
  assert.deepEqual(blocked.notAsked, ['blocked']);

  const bare = rig({ win: { Capacitor: { getPlatform: () => 'ios', isPluginAvailable: () => false } }, state: oneWin });
  bare.prompter.answerClosed(closing);
  bare.timers[0].fn();
  assert.deepEqual(bare.notAsked, ['unavailable']);

  const asked = rig({ state: oneWin });
  asked.prompter.answerClosed(closing);
  asked.timers[0].fn();
  assert.deepEqual(asked.notAsked, []);
});

test('the camera gives the question card its turn when the review ask does not go out', () => {
  const cam = readFileSync(new URL('../public/js/screens/camera.js', import.meta.url), 'utf8');
  const at = cam.indexOf('createReviewPrompter({');
  assert.ok(at > 0);
  const args = cam.slice(at, cam.indexOf('});', at));
  assert.match(args, /onNotAsked: \(\) => scheduleFollowUp\(\{ verdictClosed: true, reviewAsking: false \}\)/);
});

/* -------------------------------------------------- the platform's prompt only */

const src = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('nothing draws a Pexi question or dialog about rating', () => {
  // Code only: the header comment names the forbidden things in order to forbid them.
  const mod = src('../public/js/review-prompt.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(mod, /innerHTML|createElement|confirm\(|alert\(|\.showModal/, 'the review module draws nothing');
  assert.doesNotMatch(mod, /do you like|enjoying pexi|rate us/i);
});

/* --------------------------------------------------------- the camera wiring */

test('the camera hands every closed answer sheet to the prompter, and only counts final outcomes', () => {
  const cam = src('../public/js/screens/camera.js');
  assert.match(cam, /import \{[^}]*createReviewPrompter[^}]*reviewBlocked[^}]*\} from '\.\.\/review-prompt\.js'/);
  assert.match(cam, /reviewPrompter\.noteSession\(\)/);
  // The close is read at the top of reset(), before the answer's own state is cleared.
  const reset = cam.slice(cam.indexOf('    function reset() {'));
  assert.ok(reset.indexOf('reviewNoteClose()') > -1 && reset.indexOf('reviewNoteClose()') < reset.indexOf('lastScanId = null'), 'reset() reads the closed sheet before clearing it');
  assert.match(cam, /reviewPrompter\.answerClosed\(\{[^}]*thumbDown[^}]*corrected/s);
  assert.match(cam, /reviewPrompter\.noteScan\(false\)/);
  assert.match(cam, /reviewPrompter\.noteScan\(true\)/);
  assert.match(cam, /reviewPrompter\.cancel\(\)/, 'a pending ask is dropped when the screen goes');
  assert.match(cam, /isBlocked: \(\) => reviewBlocked\(/);
});
