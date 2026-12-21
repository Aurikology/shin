/**
 * Onboarding: Jamin's Welcome screen tab, drawn in Pexi's own look.
 *
 * ONE ROUTE, MANY STEPS. The screen id is `onboarding` and the step rides in
 * `?step=`, so the router, the title and the scroll rules treat it as one
 * screen while the order, the visibility rules and the save path live in
 * onboarding-flow.js (no DOM there, so a test can hold them). This file only
 * draws what the flow says and calls what the flow saves.
 *
 * ALL TEXT COMES FROM ui-strings.js (`t('onb_...')`). Every line on these
 * screens is Jamin's own text and none of it is Pexi speaking, so it is chrome:
 * no attitude variants, and test/screens-voice.test.mjs holds this file to that.
 *
 * NOTHING HERE BLOCKS THE APP. Every step is left with Continue whether or not
 * anything was chosen, "Skip the rest" is on every step, and the paywall steps
 * record an interest and move on: nothing here grants Pro, checks Pro or waits
 * on a payment, because there is no billing to wait on.
 *
 * EVERY ANSWER IS SAVED THE MOMENT IT IS GIVEN, through the store and the
 * events queue (onboarding-flow.js recordAnswer), not on Continue, so a person
 * who answers and leaves has still answered.
 */

import { faceSvg, poseHtml } from '../shin.js';
import { wordmarkSvg } from '../lib/brand-art.js';
import { icon } from '../lib/icons.js';
import * as store from '../store.js';
import { track } from '../track.js';
import { escapeHtml, on } from '../lib/dom.js';
import { wireRadioGroup } from '../lib/radiogroup.js';
import { t, hasString, localeTag } from '../ui-strings.js';
import {
  THRESHOLD, MONTHLY, realFigure, stepById, visibleSteps, nextStepId, prevStepId,
  positionOf, recordAnswer, applyThreshold, applyMode, applyAlertStyle, finish, firstScreen, isReplay, endReplay,
} from '../onboarding-flow.js';
import { say } from '../voice.js';
import { panelHtml, paintPanel, tapPermission, fillDemoSlot } from '../permissions-panel.js';
import { FLAGS } from '../flags.js';
import { locale as currentLocale } from '../lib/locale.js';
import { planFacts } from '../plus-config.js';
import { landing } from '../guide-state.js';

const DEPS = { store, track };

/** The tick marks on the checklist steps: drawn, so they are not a font glyph. */
const TICK = '<svg class="onb-tick" viewBox="0 0 20 20" aria-hidden="true" focusable="false">'
  + '<path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.4" '
  + 'stroke-linecap="round" stroke-linejoin="round"/></svg>';

function answersNow() {
  return store.get().onboarding?.answers ?? {};
}

/** One option button. `sub` is the small line under the label, when it has one. */
function optionHtml(step, opt, chosen, facts = {}) {
  const role = step.multi ? 'checkbox' : 'radio';
  /* The small line is optional. `t` throws on a missing key (RULINGS.md
     "Errors never go unnoticed"), so ask first rather than test the result. */
  const subKey = `onb_${step.id}_${opt}_sub`;
  const sub = hasString(subKey) ? t(subKey, facts) : '';
  const hasSub = sub !== '';
  return `
    <button type="button" class="onb-opt${chosen ? ' on' : ''}" role="${role}"
            aria-checked="${chosen}" data-opt="${escapeHtml(opt)}">
      <span class="onb-opt-text">
        <b>${escapeHtml(t(`onb_${step.id}_${opt}`, facts))}</b>
        ${hasSub && sub ? `<small>${escapeHtml(sub)}</small>` : ''}
      </span>
      ${TICK}
    </button>`;
}

/** Every choice step's text keys are named for its id: onb_<id>_q and onb_<id>_<option>. */
function questionKey(step) {
  return `onb_${step.id}_q`;
}

function choiceBody(step, answers) {
  const value = answers[step.key];
  const chosen = (opt) => (step.multi ? Array.isArray(value) && value.includes(opt) : value === opt);
  const heading = `<h1 id="onb-q">${escapeHtml(t(questionKey(step)))}</h1>`
    /* 2026-11-22 (Aurik's Cal AI references): one plain line under each question saying why it is asked. */
    + (hasString(`onb_${step.id}_why`) ? `<p class="onb-why">${escapeHtml(t(`onb_${step.id}_why`))}</p>` : '');
  const hint = step.multi ? `<p class="onb-hint">${escapeHtml(t('onb_multi_hint'))}</p>` : '';
  const optsHtml = step.options.map((o) => optionHtml(step, o, chosen(o))).join('');
  const group = step.multi
    ? `<div class="onb-opts" role="group" aria-labelledby="onb-q">${optsHtml}</div>`
    : `<div class="onb-opts" role="radiogroup" aria-labelledby="onb-q">${optsHtml}</div>`;
  return `${heading}${hint}${group}`;
}

function face(state, size) {
  return `<div class="onb-face" aria-hidden="true">${faceSvg(state, { size })}</div>`;
}

function listBody(step) {
  const items = [];
  for (let i = 1; i <= step.items; i += 1) {
    /* D33: with photo identification off there is no photo of a price tag to take, so
       the accuracy tip names typing the price instead. */
    const key = step.id === 'tip_accuracy' && i === 2 && !FLAGS.photoId ? `onb_${step.id}_${i}_nophoto` : `onb_${step.id}_${i}`;
    items.push(`<li>${TICK}<span>${escapeHtml(t(key))}</span></li>`);
  }
  return `<h1>${escapeHtml(t(`onb_${step.id}_title`))}</h1><ul class="onb-list">${items.join('')}</ul>`;
}

function trendBody(fig) {
  // Two lines over the same months, drawn from the measured points and nothing else.
  const pts = fig.points;
  const max = Math.max(...pts.flatMap((p) => [p.without, p.with]), 1);
  const x = (i) => 10 + (i * 280) / Math.max(pts.length - 1, 1);
  const y = (v) => 110 - (v / max) * 100;
  const line = (k) => pts.map((p, i) => `${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(' ');
  return `
    <h1>${escapeHtml(t('onb_trend_title'))}</h1>
    <svg class="onb-chart" viewBox="0 0 300 120" role="img" aria-label="${escapeHtml(t('onb_trend_months'))}">
      <polyline class="onb-line-without" points="${line('without')}" fill="none" stroke-width="3"/>
      <polyline class="onb-line-with" points="${line('with')}" fill="none" stroke-width="3"/>
    </svg>
    <p class="onb-key"><span class="onb-dot onb-dot-without"></span>${escapeHtml(t('onb_trend_without'))}</p>
    <p class="onb-key"><span class="onb-dot onb-dot-with"></span>${escapeHtml(t('onb_trend_with'))}</p>
    <p class="fineprint">${escapeHtml(t('onb_trend_months'))}</p>`;
}

function potentialBody(fig) {
  const rows = fig.points.map((p) => `
    <li><b>${escapeHtml(t('onb_potential_days', { n: String(p.days) }))}</b>
        <span>${escapeHtml(t('onb_potential_saved', { n: String(p.saved) }))}</span></li>`).join('');
  return `<h1>${escapeHtml(t('onb_potential_title'))}</h1><ul class="onb-rows">${rows}</ul>`;
}

/** Each line is its own slot: the count, the rating and the reviews show separately. */
function socialBody() {
  const shoppers = realFigure('shoppers');
  const rating = realFigure('rating');
  const reviews = realFigure('reviews');
  const n = shoppers.value.toLocaleString(localeTag());
  const ratingHtml = rating
    ? `<p class="onb-rating">${escapeHtml(t('onb_social_rating', { v: String(rating.value) }))}</p>` : '';
  const reviewsHtml = reviews
    ? `<ul class="onb-reviews">${reviews.items.map((r) => `<li><q>${escapeHtml(r.text)}</q></li>`).join('')}</ul>` : '';
  return `<h1>${escapeHtml(t('onb_social_title', { n }))}</h1>${ratingHtml}${reviewsHtml}`;
}

function progressBody(fig, answers) {
  const target = Number(answers.monthlyGoal) || MONTHLY.start;
  const pct = Math.max(0, Math.min(100, Math.round((fig.saved / target) * 100)));
  return `
    <h1>${escapeHtml(t('onb_progress_title', { n: String(target) }))}</h1>
    <div class="onb-bar onb-bar-wide" role="progressbar" aria-valuemin="0" aria-valuemax="100"
         aria-valuenow="${pct}"><i style="transform:scaleX(${pct / 100})"></i></div>
    <p class="fineprint">${escapeHtml(t('onb_progress_saved', { n: String(fig.saved) }))}</p>`;
}

function figureBody(step, answers) {
  const need = step.needs[0];
  const fig = realFigure(need);
  if (!fig) return '';
  if (need === 'savings_trend') return trendBody(fig);
  if (need === 'savings_timeline') return potentialBody(fig);
  if (need === 'shoppers') return socialBody();
  if (need === 'goal_progress') return progressBody(fig, answers);
  return '';
}

function thresholdBody(answers, replay) {
  const mode = answers.dealThresholdMode === 'amount' ? 'amount' : 'percent';
  const cfg = THRESHOLD[mode];
  // On a replay the slider starts where the person's own line already is (the
  // live setting the price line reads), so walking through changes nothing.
  const line = mode === 'percent' ? store.get().lineUnderPct : store.get().lineAmounts?.good;
  const saved = replay && Number.isFinite(line)
    ? Number(line) : Number(answers.dealThreshold);
  const start = Number.isFinite(saved) && saved >= cfg.min && saved <= cfg.max
    ? saved : (mode === 'percent' ? cfg.recommended : cfg.start);
  return `
    <h1 id="onb-q">${escapeHtml(t('onb_threshold_q'))}</h1>
    <p class="onb-big" data-out="threshold" aria-live="polite">${thresholdLabel(mode, start)}</p>
    <input class="onb-range" type="range" data-range="threshold" min="${cfg.min}" max="${cfg.max}"
           step="${cfg.step}" value="${start}" aria-label="${escapeHtml(t('onb_threshold_label'))}">`;
}

function thresholdLabel(mode, value) {
  const base = escapeHtml(t(mode === 'percent' ? 'onb_threshold_pct' : 'onb_threshold_amt', { n: String(value) }));
  const rec = mode === 'percent' && value === THRESHOLD.percent.recommended
    ? ` <small>${escapeHtml(t('onb_recommended'))}</small>` : '';
  return base + rec;
}

function monthlyBody(answers) {
  const saved = Number(answers.monthlyGoal);
  const value = Number.isFinite(saved) && saved >= MONTHLY.min ? saved : MONTHLY.start;
  const realistic = realFigure('goal_realistic')
    ? `<p class="onb-status">${escapeHtml(t('onb_monthly_realistic'))}</p>` : '';
  return `
    <h1>${escapeHtml(t('onb_monthly_q'))}</h1>
    <div class="onb-stepper">
      <button type="button" class="onb-round" data-step-by="-1" aria-label="${escapeHtml(t('onb_monthly_less'))}">&minus;</button>
      <p class="onb-big" data-out="monthly" data-value="${value}" aria-live="polite">${escapeHtml(t('onb_monthly_amt', { n: String(value) }))}</p>
      <button type="button" class="onb-round" data-step-by="1" aria-label="${escapeHtml(t('onb_monthly_more'))}">+</button>
    </div>
    ${realistic}`;
}

function compareBody() {
  return `
    <h1>${escapeHtml(t('onb_compare_title'))}</h1>
    <div class="onb-compare">
      <div class="onb-card"><b>${escapeHtml(t('onb_compare_without'))}</b><span>${escapeHtml(t('onb_compare_without_sub'))}</span></div>
      <div class="onb-card onb-card-with"><b>${escapeHtml(t('onb_compare_with'))}</b><span>${escapeHtml(t('onb_compare_with_sub'))}</span></div>
    </div>`;
}

/**
 * His screen 31, "Evaluating Deal...": a progress bar and "Comparing prices across
 * local retailers...". It is a demo of the scan wait and states nothing about the
 * product: the bar fills over the wait's own three stage lines (voice.js
 * `working_step1` to `working_step3`, in the neutral voice because the person has
 * not picked an attitude yet), and the only figure on it is the bar's own
 * progress. No price, no saving, no percent saved.
 */
const EVAL_STAGES = ['working_step1', 'working_step2', 'working_step3'];

function evaluatingBody() {
  const rows = EVAL_STAGES.map((k) => `<li data-eval-stage>${TICK}<span>${escapeHtml(say(k, {}, 'deadpan'))}</span></li>`);
  return `
    <h1>${escapeHtml(t('onb_eval_title'))}</h1>
    <div class="onb-bar onb-bar-wide" role="progressbar" aria-valuemin="0" aria-valuemax="100"
         aria-valuenow="0" data-eval-bar aria-label="${escapeHtml(t('onb_eval_title'))}"><i style="transform:scaleX(0)"></i></div>
    <p class="onb-big" data-eval-pct aria-hidden="true">0%</p>
    <p class="onb-status" role="status">${escapeHtml(t('onb_eval_status'))}</p>
    <ul class="onb-list onb-prep">${rows.join('')}</ul>`;
}

const PREPARING = ['discount', 'stores', 'radius', 'history', 'tracker'];

function preparingBody() {
  const items = PREPARING.map((k) => `<li data-prep="${k}">${TICK}<span>${escapeHtml(t(`onb_preparing_${k}`))}</span></li>`);
  return `<h1>${escapeHtml(t('onb_preparing_title'))}</h1><ul class="onb-list onb-prep">${items.join('')}</ul>`;
}

function signinBody() {
  // Reached only when CAPABILITIES.accounts is true. Whoever flips that flag
  // wires these three to a real sign-in; until then this step is skipped.
  const btn = (k) => `<button type="button" class="onb-opt" data-signin="${k}"><span class="onb-opt-text"><b>${escapeHtml(t(`onb_signin_${k}`))}</b></span></button>`;
  return `<h1>${escapeHtml(t('onb_signin_title'))}</h1><div class="onb-opts">${btn('apple')}${btn('google')}${btn('email')}</div>`;
}

/**
 * Item 19's demo card, re-exported so the name this file has always published
 * keeps working. It lives in permissions-panel.js now, with the rest of step
 * 24, because the standalone permission screen draws the same card.
 */
export { demoResultHtml } from '../permissions-panel.js';

function trialBody() {
  return `${face('delighted', 120)}<h1>${escapeHtml(t('onb_trial_title'))}</h1>
    <p class="onb-note">${escapeHtml(t('onb_trial_note', planFacts(currentLocale())))}</p>`;
}

function bodyFor(step, answers, replay) {
  switch (step.kind) {
    case 'welcome':
      // Receipt design 2026-12-20: the kit's welcome, the wordmark and Pexi waving on lime, the question on the paper below
      // its torn edge. The wordmark carries the name for a screen reader; the pose is decoration.
      return `<div class="onb-hero">${wordmarkSvg({ cls: 'onb-word', label: t('onb_welcome_name') })}${poseHtml('warm', 'onb-pose')}</div>
        <div class="onb-paper paper tear"><h1 class="onb-q">${escapeHtml(t('onb_welcome_title'))}</h1>
        <p class="onb-sub onb-welcome-line">${escapeHtml(t('onb_welcome_line'))}</p></div>`;
    case 'info':
      return step.id === 'thanks'
        ? `${face('proud', 120)}<h1>${escapeHtml(t('onb_thanks_title'))}</h1><p class="onb-sub">${escapeHtml(t('onb_thanks_sub'))}</p>`
        : `${face('idle', 120)}<h1>${escapeHtml(t('onb_promise'))}</h1>`;
    case 'choice': return choiceBody(step, answers);
    case 'threshold': return thresholdBody(answers, replay);
    case 'monthly': return monthlyBody(answers);
    case 'compare': return compareBody();
    case 'figure': return figureBody(step, answers);
    case 'preparing': return preparingBody();
    case 'evaluating': return evaluatingBody();
    case 'signin': return signinBody();
    case 'trial': return trialBody();
    case 'permissions': return panelHtml();
    case 'plans': return `<h1 id="onb-q">${escapeHtml(t('onb_plans_title'))}</h1>${planOptions(answers)}`;
    case 'list': return listBody(step);
    default: return '';
  }
}

function planOptions(answers) {
  const step = stepById('plans');
  return `<div class="onb-opts" role="radiogroup" aria-labelledby="onb-q">${
    step.options.map((o) => optionHtml(step, o, answers[step.key] === o, planFacts(currentLocale()))).join('')}</div>
    <p class="fineprint"><span class="onb-demo-badge">${escapeHtml(t('onb_plans_badge'))}</span> ${
      escapeHtml(t('onb_plans_stub'))}</p>`;
}


export default {
  id: 'onboarding',
  title: 'Welcome',
  titleKey: 'onb_title',

  render(root, ctx) {
    const ac = new AbortController();
    const timers = [];
    const list = visibleSteps();
    const replay = isReplay(ctx.params, store.get());
    // A first run resumes where it stopped; a replay always starts at the first
    // screen and leaves the saved resume point alone.
    const asked = replay ? ctx.params?.step : (ctx.params?.step ?? store.get().onboarding?.step);
    const step = list.find((s) => s.id === asked) ?? list[0];
    const { index, total } = positionOf(step.id);
    const answers = answersNow();
    const last = nextStepId(step.id) === null;

    if (!replay && store.get().onboarding?.step !== step.id) {
      store.update((s) => ({ ...s, onboarding: { ...(s.onboarding ?? {}), step: step.id } }));
    }
    if (replay && step.id === list[0].id && !ctx.params?.step) track('onboarding_replay_start', {});
    track('onboarding_step', replay ? { step: step.id, n: step.n, replay: true } : { step: step.id, n: step.n });

    const pct = Math.round(((index + 1) / total) * 100);
    const ctaLabel = step.kind === 'trial' ? t('onb_trial_try')
      : step.kind === 'welcome' ? t('onb_get_started') : t(last ? 'onb_finish' : 'onb_continue');
    /* 2026-11-22: a question's Continue waits for an answer (Cal AI's grey button); "Skip the rest" never does,
       so nothing here blocks the app. A replay never waits. */
    const answered = (v) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== '');
    const waits = step.kind === 'choice' && !replay && !answered(answers[step.key]);
    const welcome = step.kind === 'welcome';
    const showNotNow = step.kind === 'plans';

    root.innerHTML = `
      <div class="page onb onb-${escapeHtml(step.kind)}" data-step="${escapeHtml(step.id)}">
        ${welcome ? '' : `<div class="onb-top">
          ${index > 0
            ? `<button type="button" class="onb-back" data-act="back" aria-label="${escapeHtml(t('nav_back'))}">${icon('left', 22)}</button>`
            : '<span class="onb-back-gap"></span>'}
          <div class="onb-bar" role="progressbar" aria-valuemin="1" aria-valuemax="${total}"
               aria-valuenow="${index + 1}" aria-label="${escapeHtml(t('onb_progress', { n: String(index + 1), total: String(total) }))}"><i style="transform:scaleX(${pct / 100})"></i></div>
          <button type="button" class="linky onb-skip" data-act="skip">${escapeHtml(t('onb_skip_all'))}</button>
        </div>`}
        <div class="onb-body">${bodyFor(step, answers, replay)}</div>
        <div class="page-foot">
          <button type="button" class="cta" data-act="next"${waits ? ' disabled' : ''}>${escapeHtml(ctaLabel)}</button>
          ${showNotNow ? `<button type="button" class="linky onb-notnow" data-act="notnow">${escapeHtml(t('onb_not_now'))}</button>` : ''}
          ${/* R-77: Skip on the first screen too, where Cal AI puts its sign-in line. */ welcome ? `<button type="button" class="linky onb-notnow" data-act="skip">${escapeHtml(t('onb_skip_all'))}</button>` : ''}
        </div>
      </div>`;

    for (const g of root.querySelectorAll('[role="radiogroup"]')) wireRadioGroup(g, { signal: ac.signal });

    /* ---- per-kind state and behaviour ------------------------------------ */
    let touched = false;
    let monthly = Number(root.querySelector('[data-out="monthly"]')?.dataset.value) || MONTHLY.start;

    function leave(nextId) {
      if (nextId) ctx.replace('onboarding', replay ? { step: nextId, replay: 1 } : { step: nextId });
      // The end lands where a normal launch would: the camera for someone who
      // has finished everything, and never a flag flipped back.
      else ctx.replace(landing(firstScreen(store.get()), globalThis.localStorage, store.get())); // then the walkthrough (guide.js)
    }

    /**
     * What must be on record before this step is left, whatever was tapped.
     * On a replay a step that was only walked through is recorded as an event
     * and writes nothing saved (`eventOnly`); a step the person moved is saved.
     */
    function commit() {
      const eventOnly = replay && !touched;
      if (step.kind === 'threshold') {
        const input = root.querySelector('[data-range="threshold"]');
        const mode = answersNow().dealThresholdMode === 'amount' ? 'amount' : 'percent';
        const value = Number(input.value);
        recordAnswer(DEPS, step.id, 'dealThreshold', value, { mode, touched }, { eventOnly });
        applyThreshold(DEPS, mode, value, touched);
      } else if (step.kind === 'monthly') {
        recordAnswer(DEPS, step.id, 'monthlyGoal', monthly, { touched }, { eventOnly });
      } else if (step.kind === 'trial') {
        recordAnswer(DEPS, step.id, 'trialTapped', true, {}, { eventOnly: replay });
      } else if (step.kind === 'permissions') {
        /* The ask has now happened, inside the flow. `permissionsSeen` is what
           stops screens/permissions.js asking a second time for the same
           install, so walking step 24 has to set it: the flag means "this
           device has been asked", not "that particular screen was shown".
           Never on a replay, which flips nothing one-time by contract (see
           REPLAY in onboarding-flow.js); a replay only happens after a first
           run that already set it. */
        if (!replay) store.setPermissionsSeen();
      }
    }

    if (step.kind === 'preparing') {
      const rows = [...root.querySelectorAll('[data-prep]')];
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      rows.forEach((r, i) => {
        if (reduced) r.classList.add('done');
        else timers.push(setTimeout(() => r.classList.add('done'), 500 + i * 550));
      });
    }

    if (step.kind === 'evaluating') {
      const rows = [...root.querySelectorAll('[data-eval-stage]')];
      const bar = root.querySelector('[data-eval-bar]');
      const out = root.querySelector('[data-eval-pct]');
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      /* D35 (2026-10-06): the figure is computed from the clock and the real stage
         count, never typed in. Each stage has a due time; the bar is the share of
         stages whose time has passed, read from Date.now() on every tick, so a
         throttled or late timer jumps to the right figure instead of freezing on
         the last one it managed to paint (a screenshot caught it stuck at 33). */
      const paint = (done) => {
        const pct = Math.round((done / rows.length) * 100);
        bar.setAttribute('aria-valuenow', String(pct));
        bar.querySelector('i').style.transform = `scaleX(${pct / 100})`;
        out.textContent = `${pct}%`;
      };
      const due = (i) => 700 + i * 800;
      const startedAt = Date.now();
      const settle = () => {
        const elapsed = reduced ? Infinity : Date.now() - startedAt;
        const done = rows.filter((_, i) => elapsed >= due(i)).length;
        rows.forEach((r, i) => r.classList.toggle('done', i < done));
        paint(done);
        return done === rows.length;
      };
      if (rows.length && bar && out && !settle()) {
        const tick = setInterval(() => { if (settle()) clearInterval(tick); }, 100);
        timers.push(tick);
      }
    }

    /* Step 24's switches, its camera prompt and its demo card all live in
       permissions-panel.js, which screens/permissions.js draws too. */
    if (step.kind === 'permissions') paintPanel(root);

    on(root, 'input', (e) => {
      const range = e.target.closest('[data-range="threshold"]');
      if (!range) return;
      touched = true;
      const mode = answersNow().dealThresholdMode === 'amount' ? 'amount' : 'percent';
      root.querySelector('[data-out="threshold"]').innerHTML = thresholdLabel(mode, Number(range.value));
    }, ac.signal);

    on(root, 'click', async (e) => {
      const opt = e.target.closest('[data-opt]');
      if (opt && step.options) {
        const id = opt.dataset.opt;
        const group = opt.parentElement;
        if (step.multi) {
          const now = new Set(Array.isArray(answersNow()[step.key]) ? answersNow()[step.key] : []);
          if (now.has(id)) now.delete(id); else now.add(id);
          const next = step.options.filter((o) => now.has(o));
          recordAnswer(DEPS, step.id, step.key, next);
          for (const el of group.querySelectorAll('[data-opt]')) {
            const chosen = next.includes(el.dataset.opt);
            el.classList.toggle('on', chosen);
            el.setAttribute('aria-checked', String(chosen));
          }
        } else {
          recordAnswer(DEPS, step.id, step.key, id);
          /* The Percentage / Dollar toggle and the alert style are settings too
             (lib/ranges.js, store.js `alertStyle`): saved where the app reads them. */
          if (step.key === 'dealThresholdMode') applyMode(DEPS, id);
          if (step.key === 'alertStyle') applyAlertStyle(DEPS, id);
          for (const el of group.querySelectorAll('[data-opt]')) {
            const chosen = el === opt;
            el.classList.toggle('on', chosen);
            el.setAttribute('aria-checked', String(chosen));
          }
        }
        const cta = root.querySelector('[data-act="next"]');
        if (cta) cta.disabled = !answered(answersNow()[step.key]);
        return;
      }

      const by = e.target.closest('[data-step-by]');
      if (by) {
        touched = true;
        monthly = Math.max(MONTHLY.min, Math.min(MONTHLY.max, monthly + Number(by.dataset.stepBy) * MONTHLY.step));
        root.querySelector('[data-out="monthly"]').textContent = t('onb_monthly_amt', { n: String(monthly) });
        return;
      }

      const signin = e.target.closest('[data-signin]');
      if (signin) {
        recordAnswer(DEPS, step.id, 'signinChoice', signin.dataset.signin);
        return;
      }

      /* D23: the whole row is the target, not only the small switch inside it. */
      const perm = e.target.closest('[data-perm-row]');
      if (perm) {
        await tapPermission(root, ctx, perm.dataset.permRow, (key, value) => {
          /* The camera prompt is awaited, so the screen can be gone by the
             time the phone answers. Unchanged from before the extraction:
             a step that was left records nothing. */
          if (!ac.signal.aborted) recordAnswer(DEPS, step.id, key, value);
        });
        if (ac.signal.aborted) return;
        paintPanel(root);
        return;
      }

      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'next') {
        commit();
        if (nextStepId(step.id) === null) (replay ? endReplay : finish)(DEPS);
        leave(nextStepId(step.id));
      } else if (act === 'back') {
        leave(prevStepId(step.id));
      } else if (act === 'skip') {
        (replay ? endReplay : finish)(DEPS, { skippedAt: step.id });
        leave(null);
      } else if (act === 'notnow') {
        recordAnswer(DEPS, step.id, 'planInterest', 'none', {}, { eventOnly: replay });
        (replay ? endReplay : finish)(DEPS);
        leave(null);
      } else if (act === 'see-demo') {
        await fillDemoSlot(root, ctx, { signal: ac.signal, track });
      }
    }, ac.signal);

    return () => {
      ac.abort();
      for (const id of timers) clearTimeout(id);
    };
  },
};
