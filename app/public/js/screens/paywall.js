/**
 * Pexi Plus, the subscription screen (2026-09-21, docs/mvp-plan.md
 * "Subscription").
 *
 * Opened by the camera when `/api/identify` answers 402 `scan_limit` (the
 * scan after the weekly free ones), with `{ limit, used, resetsAt }` as its
 * params. Also reachable as `?s=paywall` for a check by hand. With `plus: true`
 * (a subscriber who has used the Plus week's scans) it draws `plusSpentPage`
 * instead: no plans, no Subscribe, no Restore.
 *
 * WHAT IS ON IT, and why each thing is: the mascot (his call, the mascot stays
 * everywhere); what Plus gives, in one line; the two plans with the store's own
 * price strings; Subscribe; Restore purchases; Terms and Privacy; a close
 * button. Apple rejects a subscription screen without restore and those links.
 *
 * NO PRICE IS WRITTEN HERE. Each plan's price is `priceString` from the
 * RevenueCat offering, read when the screen opens (purchases.js `loadPlans`).
 *
 * HARD RULE 2: no savings claim of any kind. Nothing here says what Plus pays
 * back, what a scan is worth, or how much anybody saves. HARD RULE 3: the
 * limit is stated as a fact about the week; nothing is aimed at the person.
 *
 * IN A PLAIN BROWSER there is nothing to buy with: the screen says "Subscribe
 * in the app" and offers no button that could only fail.
 *
 * NO MOTION. It is not seen every scan, but nothing here needs to move to be
 * understood, so nothing does.
 */

import { escapeHtml, on } from '../lib/dom.js';
import { shinSay, headingWithFace, poseHtml } from '../shin.js';
import { t } from '../ui-strings.js';
import { localeTag, locale } from '../lib/locale.js';
import { goBack } from '../lib/pagebar.js';
import { legalUrl } from '../plus-config.js';
import * as purchases from '../purchases.js';
import { track } from '../track.js';

const svg = (d, w = 18) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TICK_ICON = svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16);
const STEP_ICONS = Object.freeze({
  scan: svg('<path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M8 8v8M12 8v8M16 8v8"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  unlock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>'),
  calendar: svg('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>'),
  card: svg('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>'),
});
const CLOSE_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/** "Monday, September 28", in the language in force, or null for a time nobody can read. */
export function resetDay(iso, tag = localeTag()) {
  if (typeof iso !== 'string') return null;
  const at = new Date(iso);
  if (!Number.isFinite(at.getTime())) return null;
  try {
    return at.toLocaleDateString(tag, { weekday: 'long', month: 'long', day: 'numeric' });
  } catch {
    return null;
  }
}

const numOf = (v) => (v === undefined || v === null || v === '' ? null : Number(v));

/**
 * True only when the numbers the screen was handed say the free allowance is
 * gone (D30). The mascot's bubble and the line under it both read this, so
 * neither can say "used" for a visit where nothing was used.
 */
export function limitSpent(params = {}) {
  const limit = numOf(params.limit);
  const used = numOf(params.used);
  const hasLimit = Number.isInteger(limit) && limit > 0;
  return Number.isInteger(used) && hasLimit
    ? used >= limit
    : used === null && (hasLimit || typeof params.resetsAt === 'string');
}

/** The line under the mascot: how many free scans the week had, and when they come back. */
export function limitLine(params = {}) {
  const num = numOf;
  const limit = num(params.limit);
  const used = num(params.used);
  const hasLimit = Number.isInteger(limit) && limit > 0;
  /*
   * D30 (2026-10-06): the line said "the free scans for this week are used" on
   * every arrival, including `?s=paywall` opened by hand and a visit where none
   * had been used. It now says so only when the server's own numbers say the
   * allowance is gone (used has reached the limit), or when the camera sent the
   * limit and reset without a count, which only a refused scan does. With the
   * count showing scans left it says how many are left; with nothing at all
   * (no limit, no reset time) it says nothing.
   */
  const spent = Number.isInteger(used) && hasLimit
    ? used >= limit
    : used === null && (hasLimit || typeof params.resetsAt === 'string');
  if (!spent) {
    if (hasLimit && Number.isInteger(used) && used >= 0) {
      return t('you_scans_left', { remaining: String(limit - used), limit: String(limit) });
    }
    return '';
  }
  const head = hasLimit ? t('paywall_limit', { limit: String(limit) }) : t('paywall_limit_bare');
  const when = resetDay(params.resetsAt);
  return when ? `${head} ${t('paywall_resets', { when })}` : head;
}

const PLAN_IDS = Object.freeze(['monthly', 'yearly']);
const usable = (s) => typeof s === 'string' && s.trim() !== '';

/**
 * Reports a fault the way the rest of the client does (track.js: the event
 * queue the server reads, which `window_error` and `unhandled_rejection`
 * already ride), plus the console. RULINGS.md "Errors never go unnoticed": a
 * paywall that cannot draw a price or restore a purchase says so; it never
 * paints a blank or a quiet fallback.
 */
function reportFault(where, err, detail = {}) {
  console.error(`paywall: ${where}`, err, detail);
  try {
    track('paywall_fault', { where, message: err instanceof Error ? err.message : String(err), ...detail });
  } catch (trackErr) {
    console.error('paywall: the fault could not be queued', trackErr);
  }
}

/**
 * One plan card (2026-11-11, the Cal AI-style layout Aurik asked for: two cards
 * side by side, yearly preselected with a filled tick). The billed price is the
 * largest text in it (R-80, Apple 3.1.2: the amount billed is the most
 * prominent); the per-month figure sits under the yearly one only, smaller,
 * taken from the store (`perMonthString`), and is left out when the store sent
 * none rather than worked out here. A plan with a free trial the store reports
 * for this account wears a "3 days free" tab; no other badge. The one figure
 * that compares is yearlySavingPercent: our own two prices against each other.
 */
function planRow(plan, chosen) {
  if (!PLAN_IDS.includes(plan?.id)) throw new Error(`paywall: plan id "${plan?.id}" is not one of ${PLAN_IDS.join(', ')}`);
  if (!usable(plan.priceString)) throw new Error(`paywall: the ${plan.id} plan has no usable store price string (${JSON.stringify(plan.priceString)})`);
  // 3.1.2: a title, the store's price and the billing period. The title and
  // period are the store's own when it sent them; otherwise the plan id's.
  const label = usable(plan.title) ? plan.title : t(plan.id === 'yearly' ? 'paywall_plan_yearly' : 'paywall_plan_monthly');
  const period = plan.period ?? (plan.id === 'yearly' ? 'year' : 'month');
  const price = t(period === 'year' ? 'paywall_per_year' : 'paywall_per_month', { price: plan.priceString });
  const equiv = plan.id === 'yearly' && usable(plan.perMonthString)
    ? `<span class="pw-equiv" data-pw-equiv>${escapeHtml(t('paywall_equiv', { price: plan.perMonthString }))}</span>`
    : '';
  const tab = plan.trialDays > 0 ? `<span class="pw-tab" data-pw-tab>${escapeHtml(t('paywall_trial_tab', { days: String(plan.trialDays) }))}</span>` : '';
  const on = plan.id === chosen;
  return `<button type="button" class="ilist-row pw-plan${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-plan="${escapeHtml(plan.id)}">
            ${tab}
            <span class="ilist-l">${escapeHtml(label)}</span>
            <span class="ilist-v pw-price" data-pw-price>${escapeHtml(price)}</span>
            ${equiv}
            <span class="pw-tick" aria-hidden="true">${TICK_ICON}</span>
          </button>`;
}

/**
 * How much yearly costs less than twelve monthly payments, as a whole percent rounded down, or null when it cannot be
 * said truly: either store price missing or not a positive number, the two in different (or unnamed) currencies, or no
 * saving at all. PC ruling 2026-12-21: the no-savings rule is about groceries; this compares our own plan's two store
 * prices, so the kit's line comes back, worked out on the phone from the store's figures, never from typed numbers.
 */
export function yearlySavingPercent(plans) {
  const of = (id) => (Array.isArray(plans) ? plans.find((p) => p?.id === id) : null);
  const m = of('monthly');
  const y = of('yearly');
  const ok = (p) => p && Number.isFinite(p.priceAmount) && p.priceAmount > 0 && typeof p.currency === 'string' && p.currency !== '';
  if (!ok(m) || !ok(y) || m.currency !== y.currency) return null;
  // In cents, so float error never rounds an exact whole percent down by one.
  const twelve = Math.round(m.priceAmount * 100) * 12;
  const year = Math.round(y.priceAmount * 100);
  const pct = Math.floor(((twelve - year) * 100) / twelve);
  return pct >= 1 ? pct : null;
}

/** The kit's centred line under the plans, or nothing when yearlySavingPercent cannot say it. */
function yearSaveLine(plans) {
  const pct = yearlySavingPercent(plans);
  return pct === null ? '' : `<p class="pw-yearsave" data-pw-yearsave>${escapeHtml(t('paywall_yearly_save', { pct: String(pct) }))}</p>`;
}

/** The day a trial of `days` started now is charged, in the reader's language. */
export function chargeDay(days, now = new Date(), tag = localeTag()) {
  const at = new Date(now.getTime() + days * 86400000);
  return at.toLocaleDateString(tag, { month: 'long', day: 'numeric' });
}

/**
 * The steps down the left (the Cal AI timeline). With a free trial on the
 * chosen plan: today Plus starts, until the charge day nothing is charged and it
 * can be cancelled, then the charge day with the store's own price. Without
 * one, the same column says what each tier gives and how to cancel. Every
 * number is the store's or the ruling's (10 free, 100 with Plus); nothing here
 * promises a reminder, because Pexi sends none.
 */
export function stepsHtml(plan, { platform = 'ios', now = new Date() } = {}) {
  const where = t(platform === 'android' ? 'paywall_where_android' : 'paywall_where_ios');
  const days = plan?.trialDays > 0 ? plan.trialDays : 0;
  const yearly = (plan?.period ?? (plan?.id === 'yearly' ? 'year' : 'month')) === 'year';
  const steps = days
    ? [
      ['unlock', t('paywall_step_today'), t('paywall_step_today_trial')],
      ['calendar', t('paywall_step_before', { date: chargeDay(days, now) }), t('paywall_step_before_d', { where })],
      ['card', t('paywall_step_charge', { date: chargeDay(days, now) }), t('paywall_step_charge_d', { price: t(yearly ? 'paywall_per_year' : 'paywall_per_month', { price: plan.priceString }) })],
    ]
    : [
      ['scan', t('paywall_step_free'), t('paywall_step_free_d')],
      ['plus', t('paywall_step_plus'), t('paywall_step_plus_d')],
      ['calendar', t('paywall_step_cancel'), t('paywall_step_cancel_d', { where })],
    ];
  return `<ol class="pw-steps" data-pw-steps${days ? ' data-pw-trial' : ''}>
          ${steps.map(([icon, head, sub], i) => `<li class="pw-step${i === steps.length - 1 ? ' last' : ''}">
            <span class="pw-step-ic" aria-hidden="true">${STEP_ICONS[icon]}</span>
            <span class="pw-step-t"><b>${escapeHtml(head)}</b><span>${escapeHtml(sub)}</span></span>
          </li>`).join('')}
        </ol>`;
}

/** The plan that starts selected: yearly when it is on sale (R-81), else the first. */
export function defaultPlan(plans) {
  return (plans.find((p) => p?.id === 'yearly') ?? plans[0])?.id ?? null;
}

/**
 * The body of the screen for one state. Pure, so a test can render each one.
 *
 *   loading | web | failed | none | plans | working | paid | done
 *
 * `restore` is offered wherever a store exists, including when the plans did
 * not load: somebody who already paid must never be stuck behind a list that
 * failed to arrive.
 */
export function paywallBody(state, { plans = [], chosen = null, message = '', platform = 'ios', now = new Date() } = {}) {
  const restore = `<button type="button" class="pw-restore" data-act="restore">${escapeHtml(t('paywall_restore'))}</button>`;
  const note = message ? `<p class="fineprint pw-msg" role="status" data-pw-msg>${escapeHtml(message)}</p>` : '';
  switch (state) {
    case 'loading':
      return `<p class="fineprint" role="status" aria-busy="true" data-pw-state="loading">${escapeHtml(t('paywall_loading'))}</p>`;
    case 'web':
      // The one instruction, once (audit row 38).
      return `<div data-pw-state="web">
          <p class="pw-inapp">${escapeHtml(t('paywall_in_app'))}</p>
        </div>`;
    case 'failed':
    case 'none':
      return `<div data-pw-state="${state}">
          <p class="fineprint" role="status">${escapeHtml(t(state === 'failed' ? 'paywall_failed' : 'paywall_none'))}</p>
          <button type="button" class="cta" data-act="retry">${escapeHtml(t('try_again'))}</button>
          ${restore}
          ${note}
        </div>`;
    case 'working':
      return `<p class="fineprint" role="status" aria-busy="true" data-pw-state="working">${escapeHtml(t('paywall_working'))}</p>`;
    case 'paid': // the store has the money: only Restore and Close, never a second Subscribe
      return `<div data-pw-state="paid">
          <p class="pw-inapp" role="status">${escapeHtml(message || t('paywall_paid_waiting'))}</p>
          ${restore}
          <button type="button" class="cta" data-act="close">${escapeHtml(t('paywall_close'))}</button>
        </div>`;
    case 'done':
      return `<div data-pw-state="done">
          <p class="pw-inapp" role="status">${escapeHtml(t('paywall_done'))}</p>
          <button type="button" class="cta" data-act="close">${escapeHtml(t('paywall_close'))}</button>
        </div>`;
    default: {
      const pick = chosen ?? defaultPlan(plans);
      if (!plans.some((p) => p?.id === pick)) throw new Error(`paywall: the chosen plan ${JSON.stringify(pick)} is not on the screen`);
      if (new Set(plans.map((p) => p.id)).size !== plans.length) throw new Error('paywall: the same plan is listed twice');
      // Receipt design 2026-12-20: yearly (preselected) on top, monthly under it, as the kit's Plus screen.
      const shown = [...plans].sort((a, b) => (b?.id === 'yearly') - (a?.id === 'yearly'));
      const chosenPlan = plans.find((p) => p.id === pick);
      const trial = chosenPlan.trialDays > 0 ? chosenPlan.trialDays : 0;
      return `<div data-pw-state="plans">
          ${/* Receipt design 2026-12-20: the kit says what Plus is in one centred line. A trial keeps its timeline,
               which is the trial's own disclosure (when it starts, when it is charged). */
            trial ? stepsHtml(chosenPlan, { platform, now }) : `<p class="pw-sub" data-pw-sub>${escapeHtml(t('paywall_sub'))}</p>`}
          <h2 class="sr-only" id="pw-plans-l">${escapeHtml(t('paywall_plans'))}</h2>
          <div class="pw-plans" role="radiogroup" aria-labelledby="pw-plans-l">
            ${shown.map((p) => planRow(p, pick)).join('')}
          </div>
          ${yearSaveLine(plans)}
          <p class="fineprint pw-renews">${escapeHtml(t(platform === 'android' ? 'paywall_renews_android' : 'paywall_renews'))}</p>
          ${/* Legal review 2026-11-17, question 13: Pexi is the merchant, so the seller, a contact and who refunds. */ ''}<p class="fineprint pw-seller" data-pw-seller>${escapeHtml(t(platform === 'android' ? 'paywall_seller_android' : platform === 'web' ? 'paywall_seller_web' : 'paywall_seller'))}</p>
          ${trial ? `<p class="pw-nopay" data-pw-nopay>${TICK_ICON}<span>${escapeHtml(t('paywall_no_payment_now'))}</span></p>` : ''}
          <button type="button" class="cta pw-cta" data-act="subscribe">${escapeHtml(trial ? t('paywall_start_trial', { days: String(trial) }) : t('paywall_subscribe'))}</button>
          ${restore}
          ${note}
        </div>`;
    }
  }
}

/**
 * What the screen says when the week's free scans are spent (R-84): the count
 * in the mono face, what still works, when scans come back. A reset time that
 * is present but unreadable THROWS, because the sentence would otherwise be
 * missing with nobody told; an absent one simply leaves that sentence out.
 */
export function spentLines(params = {}) {
  const limit = numOf(params.limit);
  const used = numOf(params.used);
  const present = params.resetsAt !== undefined && params.resetsAt !== null && params.resetsAt !== '';
  const when = present ? resetDay(params.resetsAt) : null;
  if (present && when === null) throw new Error(`paywall: resetsAt ${JSON.stringify(params.resetsAt)} is not a readable time`);
  const counted = Number.isInteger(limit) && limit > 0 && Number.isInteger(used) && used >= 0;
  const count = counted ? `<p class="pw-count" data-pw-count>${escapeHtml(t('paywall_count', { used: String(Math.min(used, limit)), limit: String(limit) }))}</p>` : '';
  const way = [t('paywall_still_works'), when ? t('paywall_more_scans', { when }) : ''].filter(Boolean).join(' ');
  return `${count}
        <p class="pw-way" data-pw-way>${escapeHtml(way)}</p>
        <p class="pw-buys" data-pw-buys>${escapeHtml(t('paywall_buys'))}</p>
        ${/* Gap 104 (2026-12-04): the week is spent, which is when an invite is worth the most. One quiet way
             out to Settings' invite section; the subscribe button stays the screen's one primary action. */ ''}
        <button type="button" class="pw-invite" data-act="invite">${escapeHtml(t('paywall_invite'))}</button>`;
}

/**
 * A Plus subscriber who has used the week's Plus scans (`plus: true` in the
 * 402). They already subscribe, so this is NOT the subscribe screen: no plans,
 * no Subscribe, no Restore. It says the week's scans are used and when they
 * start coming back. An unreadable reset time THROWS, like `spentLines`.
 */
export function plusSpentPage(params = {}, tag = localeTag()) {
  const limit = numOf(params.limit);
  const present = params.resetsAt !== undefined && params.resetsAt !== null && params.resetsAt !== '';
  const when = present ? resetDay(params.resetsAt, tag) : null;
  if (present && when === null) throw new Error(`paywall: resetsAt ${JSON.stringify(params.resetsAt)} is not a readable time`);
  const heading = Number.isInteger(limit) && limit > 0 ? t('plus_spent_heading', { limit: String(limit) }) : t('plus_spent_heading_bare');
  const resets = when ? t('plus_spent_resets', { when }) : t('plus_spent_resets_bare');
  return `<div class="page paywall-page" data-paywall data-paywall-plus>
        <header class="page-head">
          <button type="button" class="pbk pw-close" data-act="close" aria-label="${escapeHtml(t('paywall_close'))}">${CLOSE_ICON}</button>
          ${headingWithFace('idle', `<h1 data-pw-plus-heading>${escapeHtml(heading)}</h1>`)}
        </header>
        <p class="pw-way" data-pw-plus-resets>${escapeHtml(resets)}</p>
        <p class="pw-way" data-pw-way>${escapeHtml(t('paywall_still_works'))}</p>
        <p class="pw-out"><button type="button" class="pw-link" data-act="type-name">${escapeHtml(t('paywall_type_name'))}</button></p>
        <p class="pw-legal">
          <a href="${escapeHtml(legalUrl('terms', locale()))}" target="_blank" rel="noopener noreferrer" data-pw-terms>${escapeHtml(t('paywall_terms'))}</a>
          <a href="${escapeHtml(legalUrl('privacy', locale()))}" target="_blank" rel="noopener noreferrer" data-pw-privacy>${escapeHtml(t('paywall_privacy'))}</a>
        </p>
      </div>`;
}

export default {
  id: 'paywall',
  title: 'Pexi Plus',
  titleKey: 'paywall_title',

  render(root, ctx) {
    const ac = new AbortController();
    const gone = () => ac.signal.aborted;
    const win = ctx.win ?? globalThis.window;
    const params = ctx.params ?? {};

    // A Plus subscriber at the Plus cap sees the used-this-week page, never the subscribe paywall.
    if (params.plus === true) {
      root.innerHTML = plusSpentPage(params);
      on(root, 'click', (e) => {
        if (e.target.closest('[data-act="close"]')) { goBack(ctx, 'camera'); return; }
        if (e.target.closest('[data-act="type-name"]')) ctx.go('camera', { open: 'type-name' });
      }, ac.signal);
      return () => ac.abort();
    }
    let plans = [];
    let chosen = null;
    /** The store took the money and Plus has not come on: the plans are not offered again on this visit. */
    let paidWaiting = false;

    // Built before anything is painted, so an unreadable reset time throws out of render().
    const spent = limitSpent(params);
    const middle = spent
      ? spentLines(params)
      : (() => { const line = limitLine(params); return line ? `<p class="fineprint pw-limit" data-pw-limit>${escapeHtml(line)}</p>` : ''; })();

    root.innerHTML = `
      <div class="page paywall-page${spent ? '' : ' pw-has-hero'}" data-paywall>
        ${/* Receipt design 2026-12-20: opened with scans left, the kit's Plus screen, a lavender band with Pexi pushing a
             cart, the close on it, and the offer on the paper below its torn edge. Spent keeps the speaking face. */ ''}
        <header class="page-head${spent ? '' : ' pw-head'}">
          ${spent ? '' : '<div class="pw-hero">'}
          <button type="button" class="pbk pw-close" data-act="close" aria-label="${escapeHtml(t('paywall_close'))}">${CLOSE_ICON}</button>
          ${/* Spent, the heading sits under the close and Pexi speaks below it. Opened with scans left, Pexi pushes a
               cart in the band and says nothing (audit row 38: the heading is the whole offer). */
            spent
              ? `<h1>${escapeHtml(t('paywall_spent_heading'))}</h1>`
              : `${poseHtml('cart', 'pw-cart')}</div><div class="pw-paper paper tear"><h1>${escapeHtml(t('paywall_heading'))}</h1></div>`}
        </header>
        ${/* Opened with scans left, the heading is the whole offer: the kicker and the
             bubble both said it again (2026-10-10 audit row 38), so neither is drawn;
             the face sits beside the heading instead. Spent, the bubble says when
             the scans come back, which nothing else on the screen says. */
          spent
            ? shinSay('idle', 'paywall_say_spent', { when: params.resetsAt ? resetDay(params.resetsAt) : '' }, { size: 'face-page' })
            : ''}
        ${middle}
        <div class="pw-body" data-pw-body aria-live="polite"></div>
        ${spent ? `<p class="pw-out"><button type="button" class="pw-link" data-act="type-name">${escapeHtml(t('paywall_type_name'))}</button></p>` : ''}
        <p class="pw-legal">
          <a href="${escapeHtml(legalUrl('terms', locale()))}" target="_blank" rel="noopener noreferrer" data-pw-terms>${escapeHtml(t('paywall_terms'))}</a>
          <a href="${escapeHtml(legalUrl('privacy', locale()))}" target="_blank" rel="noopener noreferrer" data-pw-privacy>${escapeHtml(t('paywall_privacy'))}</a>
        </p>
      </div>`;

    const body = root.querySelector('[data-pw-body]');
    const paint = (state, extra = {}) => {
      if (gone()) return;
      try {
        body.innerHTML = paywallBody(state, { plans, chosen, platform: purchases.platformOf(win), ...extra });
        // With a free trial the store reports on the chosen plan, the heading says so (the Cal AI
        // headline) and what Plus gives moves into the first step. Spent keeps its own heading (R-84).
        const h1 = root.querySelector('[data-paywall] .head-row h1'); // only the not-spent heading sits beside the face
        const days = state === 'plans' ? plans.find((p) => p.id === chosen)?.trialDays ?? 0 : 0;
        if (h1) h1.textContent = days > 0 ? t('paywall_trial_heading', { days: String(days) }) : t('paywall_heading');
      } catch (err) {
        // A state that cannot be drawn truthfully (bad price, bad plan id) is
        // reported and replaced by the failed state, never left blank.
        reportFault('paint', err, { state });
        body.innerHTML = paywallBody('failed', { message: t('paywall_failed') });
      }
    };

    async function load() {
      if (!purchases.purchasesPlugin(win)) { paint('web'); return; }
      paint('loading');
      try {
        const out = await purchases.loadPlans(win);
        if (gone()) return;
        if (!out.store) { paint('web'); return; }
        plans = out.plans;
        chosen = defaultPlan(plans);
        for (const s of out.skipped ?? []) reportFault('plan_skipped', new Error(`the ${s.id} plan was left off the screen: ${s.reason}`), { plan: s.id });
        paint(plans.length ? 'plans' : 'none');
      } catch (err) {
        reportFault('load_plans', err);
        paint('failed');
      }
    }

    /*
     * The Buy tap and its outcome, tracked so a two-week readout can count
     * "would pay": a tap that never resolves into a subscription is still a
     * fact about intent, not nothing. `plan` is the plan id chosen at the
     * moment of the tap, so a plan switched after a failed attempt does not
     * get credited with the earlier tap.
     */
    async function buy() {
      const plan = plans.find((p) => p.id === chosen);
      if (!plan) {
        reportFault('subscribe', new Error(`Subscribe was tapped with no plan selected (chosen ${JSON.stringify(chosen)})`));
        paint('plans', { message: t('paywall_buy_failed') });
        return;
      }
      track('paywall_buy', { plan: plan.id, outcome: 'tapped' });
      paint('working');
      try {
        const out = await purchases.subscribe(plan.pkg, win);
        if (gone()) return;
        if (out.plus) { track('paywall_buy', { plan: plan.id, outcome: 'done' }); paint('done'); return; }
        if (out.paid) {
          paidWaiting = true;
          reportFault('subscribe', new Error('paid-without-plus'), { plan: plan.id });
          track('paywall_buy', { plan: plan.id, outcome: 'paid_waiting' });
          paint('paid');
          return;
        }
        track('paywall_buy', { plan: plan.id, outcome: out.cancelled ? 'cancelled' : out.pending ? 'pending' : 'failed' });
        paint('plans', { message: out.cancelled ? '' : t(out.pending ? 'paywall_pending' : 'paywall_buy_failed') });
      } catch (err) {
        reportFault('subscribe', err, { plan: plan.id });
        track('paywall_buy', { plan: plan.id, outcome: 'failed' });
        paint('plans', { message: t('paywall_buy_failed') });
      }
    }

    async function restore() {
      const back = paidWaiting ? 'paid' : plans.length ? 'plans' : 'none';
      track('paywall_restore', { outcome: 'tapped' });
      paint('working');
      try {
        const out = await purchases.restore(win);
        if (gone()) return;
        if (out.plus) { track('paywall_restore', { outcome: 'done' }); paint('done'); return; }
        track('paywall_restore', { outcome: 'failed' });
        paint(back, { message: paidWaiting ? t('paywall_paid_waiting') : t('paywall_restore_none') });
      } catch (err) {
        reportFault('restore', err);
        track('paywall_restore', { outcome: 'failed' });
        paint(back, { message: t('paywall_restore_failed') });
      }
    }

    on(root, 'click', (e) => {
      if (e.target.closest('[data-act="close"]')) { goBack(ctx, 'camera'); return; }
      const plan = e.target.closest('[data-plan]');
      if (plan) {
        const id = plan.dataset.plan;
        if (!plans.some((p) => p.id === id)) {
          reportFault('select_plan', new Error(`a tap named plan ${JSON.stringify(id)}, which is not on the screen`));
          return;
        }
        chosen = id;
        paint('plans');
        return;
      }
      if (e.target.closest('[data-act="type-name"]')) { ctx.go('camera', { open: 'type-name' }); return; }
      if (e.target.closest('[data-act="invite"]')) { ctx.go('you', { focus: 'invite' }); return; }
      if (e.target.closest('[data-act="subscribe"]')) { void buy(); return; }
      if (e.target.closest('[data-act="restore"]')) { void restore(); return; }
      if (e.target.closest('[data-act="retry"]')) void load();
    }, ac.signal);

    void load();
    return () => ac.abort();
  },
};
