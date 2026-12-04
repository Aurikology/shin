/**
 * THE QUESTIONS AFTER THE FIRST ANSWERS (distribution plan, APP-SPECS S1 and S2; Jamin 2026-12-04, "build these").
 *
 * The first run used to ask three questions before the camera (gender, how often, what for). They now wait until
 * the shopper has had an answer from Pexi, and are asked one a launch, on a small card that rises over the camera
 * after a verdict sheet is closed. How the shopper heard of Pexi comes first: with no ad budget it is the only way
 * the app can tell which avenue (search, a friend, a video, Reddit, a store) brings people, and the weekly numbers
 * read it from the `onboarding_answer` event the welcome flow already sends.
 *
 * THE RULES, each held by test/follow-up.test.mjs:
 *   1. Only after a verdict (a bell) sheet is closed, never after a refusal: a shopper Pexi just failed is not asked
 *      for anything.
 *   2. At most one card a launch (`askedThisLaunch`). A launch is a page load: the phone's app keeps its page across
 *      backgrounding, so one card per opening of the app, not per return from another app.
 *   3. Never on the same close as the phone's review prompt (the camera passes `reviewAsking`).
 *   4. A question already answered (in the first run of an older build, or here) is never asked again. "Not now"
 *      declines that question for good; a card pushed away by a new scan was not answered, so it may come back on a
 *      later launch.
 *   5. Never over anything: the camera checks it is at rest when the card would rise.
 *   6. The answer is saved exactly as the welcome flow saves it (`recordAnswer`: the phone's store and the events
 *      queue), with `where: 'after_answer'` beside it, so the server tells the two places apart.
 *
 * Text is chrome (onboarding-strings.js): the welcome flow's own question and option strings, plus fu_*.
 */
import { stepById, recordAnswer, FOLLOW_UPS } from './onboarding-flow.js';
import { escapeHtml } from './lib/dom.js';
import { t, hasString } from './ui-strings.js';

let askedThisLaunch = false;

/** Test hook: a fresh launch. */
export function resetLaunch() { askedThisLaunch = false; }

/** Whether a stored answer counts as answered (a multi choice needs at least one pick). */
export function isAnswered(v) {
  return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== '';
}

/**
 * The next question due, as a step from onboarding-flow.js STEPS, or null. Pure apart from the launch flag, which is
 * passed in so a test can hold every case.
 *
 * @param state  the store's state (reads onboarding.answers and onboarding.declined)
 * @param opts   { verdictClosed, reviewAsking, askedThisLaunch }
 */
export function nextFollowUp(state, { verdictClosed = false, reviewAsking = false, asked = askedThisLaunch } = {}) {
  if (!verdictClosed || reviewAsking || asked) return null;
  const answers = state?.onboarding?.answers ?? {};
  const declined = Array.isArray(state?.onboarding?.declined) ? state.onboarding.declined : [];
  for (const id of FOLLOW_UPS) {
    const step = stepById(id);
    if (!step || step.kind !== 'choice') continue;
    if (isAnswered(answers[step.key]) || declined.includes(id)) continue;
    return step;
  }
  return null;
}

/** The card's markup. One question, its options as large buttons, and Not now (and Done for a multi choice). */
export function followUpHtml(step) {
  const multi = step.multi === true;
  const opts = step.options.map((o) => {
    const subKey = `onb_${step.id}_${o}_sub`;
    const sub = hasString(subKey) ? t(subKey) : '';
    return `<button type="button" class="fu-opt" role="${multi ? 'checkbox' : 'radio'}" aria-checked="false" data-opt="${escapeHtml(o)}">`
      + `<span>${escapeHtml(t(`onb_${step.id}_${o}`))}</span>${sub ? `<small>${escapeHtml(sub)}</small>` : ''}</button>`;
  }).join('');
  const many = step.options.length > 6 ? ' fu-opts-two' : '';
  return `
    <section class="fu" data-fu="${escapeHtml(step.id)}" aria-labelledby="fu-q" aria-live="polite">
      <p class="fu-kicker">${escapeHtml(t('fu_kicker'))}</p>
      <h2 id="fu-q" class="fu-q">${escapeHtml(t(`onb_${step.id}_q`))}</h2>
      ${hasString(`onb_${step.id}_why`) ? `<p class="fu-why">${escapeHtml(t(`onb_${step.id}_why`))}</p>` : ''}
      ${multi ? `<p class="fu-hint">${escapeHtml(t('onb_multi_hint'))}</p>` : ''}
      <div class="fu-opts${many}" role="${multi ? 'group' : 'radiogroup'}" aria-labelledby="fu-q">${opts}</div>
      <div class="fu-foot">
        <button type="button" class="linky fu-later" data-fu-act="later">${escapeHtml(t('fu_not_now'))}</button>
        ${multi ? `<button type="button" class="cta fu-done" data-fu-act="done" disabled>${escapeHtml(t('fu_done'))}</button>` : ''}
      </div>
    </section>`;
}

/** "Not now": this question is not asked again. */
export function decline({ store, track }, stepId) {
  store.update((s) => {
    const prev = Array.isArray(s.onboarding?.declined) ? s.onboarding.declined : [];
    return { ...s, onboarding: { ...(s.onboarding ?? {}), declined: prev.includes(stepId) ? prev : [...prev, stepId] } };
  });
  track('follow_up_declined', { step: stepId });
}

/**
 * Puts the card into `host` (the camera's sheet slot) and wires it. Calls `onClose` once, however it ends: an
 * answer, Not now, or `remove()` (a new scan clearing the slot). Returns { el, remove } or null when the step is
 * not a choice.
 */
export function mountFollowUp(host, step, { store, track, onClose = () => {} } = {}) {
  if (!host || !step || step.kind !== 'choice') return null;
  askedThisLaunch = true;
  const wrap = host.ownerDocument.createElement('div');
  wrap.innerHTML = followUpHtml(step).trim();
  const el = wrap.firstElementChild;
  host.appendChild(el);
  track('follow_up_shown', { step: step.id });

  const picked = new Set();
  let closed = false;
  const close = (how) => {
    if (closed) return;
    closed = true;
    el.removeEventListener('click', onClick);
    if (el.parentNode) {
      el.classList.add('fu-leaving');
      setTimeout(() => el.remove(), 180);
    }
    onClose(how);
  };
  const save = (value) => recordAnswer({ store, track }, step.id, step.key, value, { where: 'after_answer' });

  function onClick(e) {
    const opt = e.target.closest('[data-opt]');
    if (opt && el.contains(opt)) {
      const v = opt.getAttribute('data-opt');
      if (step.multi) {
        if (picked.has(v)) picked.delete(v); else picked.add(v);
        opt.setAttribute('aria-checked', String(picked.has(v)));
        opt.classList.toggle('on', picked.has(v));
        el.querySelector('[data-fu-act="done"]')?.toggleAttribute('disabled', picked.size === 0);
        return;
      }
      opt.setAttribute('aria-checked', 'true');
      opt.classList.add('on');
      save(v);
      close('answered');
      return;
    }
    const act = e.target.closest('[data-fu-act]')?.getAttribute('data-fu-act');
    if (act === 'done' && picked.size > 0) {
      save(step.options.filter((o) => picked.has(o)));
      close('answered');
    } else if (act === 'later') {
      decline({ store, track }, step.id);
      close('declined');
    }
  }
  el.addEventListener('click', onClick);
  return { el, remove: () => close('removed') };
}
