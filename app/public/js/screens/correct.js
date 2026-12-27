/**
 * Correcting Pexi, which is also how a refusal turns into data.
 *
 * The keypad is the whole screen because typing a price with one hand in an
 * aisle is the entire job. Nothing else competes for the thumb.
 *
 * The seller is recorded with the correction, always. A price with no seller
 * cannot be excluded from its own comparison set later, and the literal string
 * "given" that the engine uses when no store was named is not a seller and must
 * never be stored as one.
 *
 * WHAT THE CORRECTION IS FILED AGAINST. A price with no product is a number
 * nobody can ever look up again, so this screen resolves an identity before it
 * saves anything: the barcode and product key handed in by the camera if there
 * is one, and otherwise the identity from the verdict that was on screen when
 * the person tapped correct, which is the most recent thing in their own
 * history. Only if both are missing does it fall back to the text, which is what
 * happens after a refusal that never resolved anything, and that is still worth
 * keeping.
 *
 * THE ONE EXTRA QUESTION, and why it earns its place on a screen whose whole
 * argument is that nothing competes for the thumb. `spine/src/contract.ts` calls
 * collapsing a sale price into an everyday price "the single most expensive
 * mistake available here"; a shopper reading a promo tag into a field that means
 * regular walks the usual price down for everybody who scans that product next.
 * It is one tap, it defaults to the common case, and it is never required.
 */

import { faceBlock } from '../shin.js';
import { say } from '../voice.js';
import * as store from '../store.js';
import { fileReport, retryReport, abandonReport, recalledScan } from '../price-report.js';
import { pt } from '../price-strings.js';
import * as shops from '../shops.js';
import { escapeHtml, on } from '../lib/dom.js';
import { goBack } from '../lib/pagebar.js';
/*
 * The keypad, from the screen that owns it. This file had its own 3x4 grid
 * and its own `display()`, a verbatim copy of `pricePadDisplay` minus the
 * `whole || '0'` guard -- so typing ".5" here rendered ".50" and on the
 * camera "0.50". One component, two hosts, and the copy was the worse one.
 */
import { keypadHtml, padAmountHtml } from './camera.js';
import { storagePersists } from '../lib/persistence.js';
import { t } from '../ui-strings.js';
import { answerOf } from '../lib/history-answer.js';
import { cleanName } from '../lib/product-name.js';

/**
 * The product this correction is about, best available.
 *
 * The camera's own call to this screen passes text and category only, so the
 * identity is recovered here rather than by changing that call: the verdict is
 * written to history the moment it is produced, before any tap, so the newest
 * entry is the thing the person is looking at. A saved verdict is preferred over
 * a saved refusal because only the first carries an identity worth filing under.
 */
/** How long the camera's last answer stays the thing "Report a wrong price" is about. */
const RECALL_MS = 30 * 60 * 1000;

function subjectOf(params) {
  const scanId = Number.isInteger(params.scanId) && params.scanId > 0 ? params.scanId : null;
  const explicit = {
    code: params.gtin ?? params.code ?? null,
    productId: params.productId ?? null,
    label: params.text ?? null,
    category: params.category ?? null,
    scanId,
  };
  if (explicit.code || explicit.productId || explicit.scanId) return explicit;

  /* D01: reached from somewhere that is not the verdict ("Report a wrong
     price" on the You screen), so nothing was handed in. The camera remembers
     the last answer it showed; inside half an hour that is the item this
     person means, and its barcode and scan id are what make the price
     readable by anything afterwards. */
  const seen = recalledScan();
  if (seen && Date.now() - seen.at < RECALL_MS && (seen.code || seen.scanId)) {
    return {
      code: seen.code ?? null,
      productId: null,
      label: params.text ?? seen.label ?? null,
      category: params.category ?? seen.category ?? null,
      scanId: seen.scanId ?? null,
    };
  }

  /* N05 (2026-10-07): nothing says which item this price is for, and guessing
     the newest scan would file it against something the shopper may not mean.
     The screen asks, from the items they have actually scanned. */
  return null;
}

/**
 * The items this shopper has scanned that a price can be filed against: each
 * one has a barcode, newest first, one entry per barcode, at most five.
 */
function recentItems() {
  const seen = new Set();
  const out = [];
  for (const h of store.get().history) {
    const a = answerOf(h);
    const code = h.query?.gtin ?? h.result?.identity?.gtin
      ?? (typeof a?.id === 'string' && !a.id.startsWith('name:') ? a.id : null);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    out.push({
      code,
      productId: h.result?.identity?.id ?? null,
      label: cleanName(a?.label || h.result?.identity?.label || h.query?.text || '') || null,
      category: h.result?.identity?.category ?? null,
      scanId: Number.isInteger(h.result?.scanId) && h.result.scanId > 0 ? h.result.scanId : null,
    });
    if (out.length >= 5) break;
  }
  return out;
}

/**
 * The pad. `⌫` is the only key whose glyph is not its own name, so it is the
 * only one carrying a label -- the camera's identical key already had one and
 * this one did not, which is the same control announcing itself two different
 * ways depending on which screen you reached it from.
 */
/**
 * Why the save button is off, in the order a person fills the screen in.
 *
 * The gate itself is not new -- a price with no seller is unusable as a
 * comparison point later, which is this file's own opening argument. What is
 * new is saying so. A disabled control that will not explain itself is a
 * control a person reads as broken, and at .34 opacity (components.css) it is
 * not even legible enough to guess from. Returns null when the button works,
 * which is also the signal to print nothing.
 */
/** The typed price after one key. Two decimals and $99,999.99 at most, as on the camera's pad; a zero in front changes nothing. */
export function nextTyped(typed, k) {
  if (k === '⌫') return typed.slice(0, -1);
  if (k === '.') return typed.includes('.') || !typed ? typed : `${typed}.`;
  const [whole, cents] = typed.split('.');
  if (cents !== undefined) return cents.length >= 2 ? typed : typed + k;
  if (whole === '0') return k;
  return whole.length >= 5 ? typed : typed + k;
}

export function gateReason(typed, seller) {
  const price = Number.parseFloat(typed) >= 0.01; // $0 is no price: the server refuses it
  if (!price && !seller.trim()) return say('correct_gate_both');
  if (!price) return say('correct_gate_price');
  if (!seller.trim()) return say('correct_gate_seller');
  return null;
}

export default {
  id: 'correct',
  title: 'Report a wrong price',
  titleKey: 'correct_title',

  render(root, ctx) {
    let typed = '';
    /**
     * The shop, pre-filled from the one the shopper already confirmed.
     *
     * THE WHOLE OF "instead of them having to input the store they're in
     * multiple times", on the screen that was doing the asking. This field
     * was a blank text box and the gate below refuses to save without it, so
     * every correction cost the shop's name typed out again, every time.
     *
     * It is a PRE-FILL AND NOT A LOCK. The box stays editable, the gate is
     * unchanged, and typing over it is how somebody corrects a price they saw
     * at a different shop from the one they are standing in -- which is a
     * normal thing to do from the past-scans list, where this screen is
     * usually reached from.
     *
     * `shopId` rides beside it as the identity (D-081), and is dropped the
     * moment the text stops matching the shop it came from: an id that no
     * longer names what the box says would count a hand-typed shop as the
     * tapped one, which is the collapse D-081 exists to prevent.
     */
    let seller = shops.chosenName();
    const shopId = shops.chosenOsmId();
    let saved = false;
    let onSale = false;
    /*
     * D01 (2026-10-06): WHAT THE SERVER SAID. `saved` is set only when it
     * answered `stored:true`. `status` is 'sending' while the request is out
     * and 'failed' after a refusal or a dead connection, with `failure`
     * holding which, and `pending` the queued entry a network failure leaves
     * behind so Retry re-sends the same one.
     */
    let status = 'idle';
    let failure = null;
    let pending = null;
    let pendingKey = '';
    const ac = new AbortController();

    /* N05: null until the shopper says which item, when the screen was opened with none. */
    let subject = subjectOf(ctx.params);
    const items = subject ? [] : recentItems();
    /* N07: the shop the shopper tapped from the list, so its id travels with the name. */
    let pickedShop = null;
    let suggestOpen = false;
    const labelNow = () => subject?.label ?? t('cam_this');

    /** The shops that fit what is typed, the same list the camera's picker opens with, or '' when the field is settled. */
    function suggestHtml() {
      const q = seller.trim();
      const all = shops.pickerShops({ known: store.knownShops(), nearby: shops.nearbyCached() });
      const settled = q !== '' && all.some((s) => shops.fold(s.name) === shops.fold(q));
      if (!suggestOpen && (q === '' || settled)) return '';
      const list = shops.pickerShops({ query: q, known: store.knownShops(), nearby: shops.nearbyCached() }).slice(0, 5);
      return list
        .map((s, i) => `<button type="button" class="shop-suggest-row" data-pick-shop="${i}" data-shop-name="${escapeHtml(s.name)}" data-shop-id="${escapeHtml(s.id)}">
            <span>${escapeHtml(s.name)}</span>${s.hint ? `<em>${escapeHtml(s.hint)}</em>` : ''}
          </button>`)
        .join('');
    }
    const paintSuggest = () => {
      const box = root.querySelector('[data-suggest]');
      if (box) box.innerHTML = suggestHtml();
    };

    /** The line under the form for the two states that are not "type a price", or null. */
    function statusLine() {
      if (status === 'sending') return pt('report_sending');
      if (status === 'failed') {
        if (failure?.network) return pt('report_failed_offline');
        return failure?.why ? pt('report_refused', { why: failure.why }) : pt('report_failed');
      }
      return null;
    }

    function paintPick() {
      root.innerHTML = `
        <div class="page page-correct page-correct-pick">
          <header class="page-head">
            <p class="kicker">${escapeHtml(t('correct_kicker'))}</p>
            <h1>${escapeHtml(t('correct_pick_h'))}</h1>
          </header>
          ${items.length
            ? `<div class="ilist correct-items" role="list">${items
                .map((it, i) => `<button type="button" class="ilist-row correct-item" role="listitem" data-pick-item="${i}">
                    <span class="ilist-l">${escapeHtml(it.label ?? it.code)}</span>
                  </button>`)
                .join('')}</div>
               <p class="fineprint">${escapeHtml(t('correct_pick_or_scan'))}</p>`
            : `<p class="fineprint" role="status" data-pick-none>${escapeHtml(t('correct_pick_none'))}</p>`}
          <div class="page-foot">
            <button type="button" class="cta" data-act="open-camera">${escapeHtml(t('correct_pick_camera'))}</button>
            <button type="button" class="linky" data-act="back">${escapeHtml(t('correct_not_now'))}</button>
          </div>
        </div>`;
    }

    function paint() {
      if (!subject) { paintPick(); return; }
      root.innerHTML = `
        <div class="page page-correct">
          <header class="page-head${saved ? '' : ' ph-with-face'}">
            <p class="kicker">${escapeHtml(t('correct_kicker'))}</p>
            ${saved ? '' : faceBlock('asking', { size: 64 })}
            <h1>${say('correct_ask')}</h1>
          </header>

          ${
            saved
              ? `<div class="saved-note">
                   ${faceBlock('fair', { size: 64 })}
                   <p>${say('correct_thanks')}</p>
                   <div class="page-foot">
                     <button type="button" class="cta" data-act="back">${escapeHtml(t('done'))}</button>
                   </div>
                 </div>`
              : `
          <div class="amount" role="status" aria-label="${escapeHtml(t('correct_price_typed'))}">
            ${padAmountHtml(typed)}
          </div>

          <label class="seller">
            <span>${escapeHtml(t('correct_which_shop'))}</span>
            <input type="text" inputmode="text" autocomplete="off" placeholder="${escapeHtml(t('correct_shop_placeholder'))}"
                   class="field" value="${escapeHtml(seller)}" data-seller>
          </label>
          ${/* N07: a visible list of the shops Pexi knows (the same list the camera's picker opens with, at once, no network), so a shop is picked and a misspelt one is not silently invented. */ ''}
          <div class="shop-suggest" data-suggest role="listbox" aria-label="${escapeHtml(t('correct_which_shop'))}">${suggestHtml()}</div>

          <button type="button" class="chip${onSale ? ' chip-on' : ''}" data-act="sale"
                  aria-pressed="${onSale ? 'true' : 'false'}">${escapeHtml(t('correct_on_sale'))}</button>

          <div class="pad">${keypadHtml()}</div>

          <!-- The label and the seller are both text a person typed. say()
               interpolates them into its sentence and the sentence goes to
               innerHTML, so this is a live injection path, not a theoretical
               one: correcting an item to an img tag with an onerror attribute
               and opening this screen ran it. Escaped at the boundary. -->
          ${status === 'failed' ? '' : `<p class="fineprint">${escapeHtml(say('correct_fineprint', { label: labelNow(), seller }))}</p>`}
          ${
            /*
             * The error state, and the only one this screen can honestly have.
             * `corrections.js` states in its own header that the send is
             * deliberately not awaited and "NOTHING HERE THROWS AT A CALLER",
             * because a correction typed in a supermarket with no signal is
             * already saved locally and goes out later -- so a network error
             * banner here would contradict a recorded decision and turn a
             * working feature into a broken-looking one.
             *
             * What is not covered by that argument is a device that cannot
             * hold the local write either. Then the queue has nowhere to wait
             * and the promise the thank-you screen makes is not true. That is
             * worth saying before the price is typed, not after. See
             * lib/persistence.js.
             */
            storagePersists()
              ? ''
              : `<p class="fineprint" role="status">${escapeHtml(say('storage_not_kept'))}</p>`
          }

          <div class="page-foot">
            <p class="fineprint gate" data-gate role="status">${escapeHtml(statusLine() ?? gateReason(typed, seller) ?? '')}</p>
            <button type="button" class="cta" data-act="save" ${
              gateReason(typed, seller) || status === 'sending' ? 'disabled' : ''
            }>${escapeHtml(status === 'failed' ? pt('report_retry') : t('correct_save_it'))}</button>
            <button type="button" class="linky" data-act="back">${escapeHtml(t('correct_not_now'))}</button>
          </div>`
          }
        </div>`;
    }

    paint();

    /** The save gate and the sentence explaining it are one thing, so they move together. */
    function paintGate() {
      // Editing the form after a failure is a new attempt, not the failed one.
      if (status === 'failed') { status = 'idle'; failure = null; }
      const why = gateReason(typed, seller);
      const cta = root.querySelector('[data-act="save"]');
      if (cta) {
        cta.disabled = Boolean(why) || status === 'sending';
        cta.textContent = t('correct_save_it');
      }
      const gate = root.querySelector('[data-gate]');
      if (gate) gate.textContent = statusLine() ?? why ?? '';
    }

    on(root, 'input', (e) => {
      if (e.target.matches('[data-seller]')) {
        seller = e.target.value;
        suggestOpen = true;
        if (pickedShop && pickedShop.name !== seller.trim()) pickedShop = null;
        paintGate();
        paintSuggest();
      }
    }, ac.signal);

    on(root, 'focusin', (e) => {
      if (e.target.matches('[data-seller]')) { suggestOpen = true; paintSuggest(); }
    }, ac.signal);

    on(root, 'click', (e) => {
      const item = e.target.closest('[data-pick-item]');
      if (item) {
        subject = items[Number(item.dataset.pickItem)] ?? null;
        if (subject) paint();
        return;
      }
      if (e.target.closest('[data-act="open-camera"]')) { ctx.go('camera'); return; }

      const shopBtn = e.target.closest('[data-pick-shop]');
      if (shopBtn) {
        seller = shopBtn.dataset.shopName;
        pickedShop = { id: shopBtn.dataset.shopId, name: seller };
        suggestOpen = false;
        const input = root.querySelector('[data-seller]');
        if (input) input.value = seller;
        paintGate();
        paintSuggest();
        return;
      }

      const key = e.target.closest('[data-pad]');
      if (key) {
        const k = key.dataset.pad;
        typed = nextTyped(typed, k);
        const amt = root.querySelector('.amount');
        if (amt) amt.innerHTML = padAmountHtml(typed);
        paintGate();
        return;
      }

      if (e.target.closest('[data-act="sale"]')) {
        onSale = !onSale;
        const chip = root.querySelector('[data-act="sale"]');
        if (chip) {
          chip.classList.toggle('chip-on', onSale);
          chip.setAttribute('aria-pressed', onSale ? 'true' : 'false');
        }
        return;
      }

      if (e.target.closest('[data-act="save"]')) {
        const cents = Math.round(Number.parseFloat(typed) * 100);
        if (!Number.isFinite(cents)) return;
        if (status === 'sending' || gateReason(typed, seller)) return;
        /*
         * D01 (2026-10-06): THE THANK-YOU IS ABOUT THE SERVER'S ANSWER. The
         * price is still written to the device first (a refused or unreachable
         * send leaves a local row), but "Recorded" appears only on
         * `stored:true`. A refusal or a dead connection says the price did not
         * go through and offers Retry. The barcode and the scan id go with the
         * price, which is what the server needs to file it at all.
         */
        const fields = {
          code: subject.code,
          productId: subject.productId,
          label: subject.label,
          category: subject.category,
          amountCents: cents,
          seller: seller.trim(),
          storeId: seller.trim() === shops.chosenName() ? shopId : (pickedShop && pickedShop.name === seller.trim() && !String(pickedShop.id).startsWith('text:') ? pickedShop.id : null),
          kind: onSale ? 'promotional' : 'regular',
          scanId: subject.scanId,
        };
        const key = JSON.stringify(fields);
        status = 'sending';
        failure = null;
        paintGate();
        void (async () => {
          let res;
          if (pending && key === pendingKey) {
            res = await retryReport(pending);
          } else {
            if (pending) abandonReport(pending);
            res = await fileReport(fields);
          }
          if (ac.signal.aborted) return;
          if (res.stored) {
            // The shop just filed under is the shop used last, for the picker.
            const match = shops
              .pickerShops({ query: fields.seller, known: store.knownShops(), nearby: shops.nearbyCached() })
              .find((s) => shops.fold(s.name) === shops.fold(fields.seller));
            shops.chooseShop(match ? { id: match.id, name: match.name, hint: match.hint } : { id: shops.textId(fields.seller), name: fields.seller });
            pending = null;
            status = 'idle';
            saved = true;
          } else {
            pending = res.entry;
            pendingKey = key;
            status = 'failed';
            failure = { network: res.network, why: res.why };
          }
          paint();
        })();
        return;
      }

      // Back, not a fixed destination: this screen is reached from the camera
      // and from a list, and `ctx.go('camera')` dropped a person correcting a
      // saved item somewhere they had not come from. The thank-you state waits
      // for this tap rather than leaving on a timer.
      if (e.target.closest('[data-act="back"]')) goBack(ctx, 'camera');
    }, ac.signal);

    return () => ac.abort();
  },
};
