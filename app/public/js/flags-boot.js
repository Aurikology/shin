/**
 * Turns the MVP switches in flags.js into the app's state, once, at boot
 * (main.js calls this before the router starts).
 *
 * `languages` off pins the locale to English (lib/locale.js `pinLocale`), and
 * `market` off pins the market to the country of the phone's App Store account when that is one Pexi has prices for
 * (Canada or the United States), and to Canada otherwise (store.js `pinMarket`). Pins, rather
 * than a flag read inside `locale()` and `market()`, so both modules still work
 * alone and the French tables and the market picker keep their own tests with
 * the pin off. The You screen hides the language row and the market row
 * whenever the matching pin is set.
 *
 * `onboarding` and `photoId` need nothing here: `firstScreen()` and camera.js
 * read them where they decide.
 */

import { FLAGS } from './flags.js';
import { pinLocale, DEFAULT_LOCALE } from './lib/locale.js';
import { pinMarket } from './store.js';
import { readSetting, writeSetting } from './lib/persistence.js';
import { ensureConfigured } from './purchases.js';

/** The country the market is pinned to while FLAGS.market is off and the store account names no country Pexi serves. */
export const PINNED_COUNTRY = 'CA';

const STORE_COUNTRY_KEY = 'shin.storeCountry';
/** Two letters or three: Apple's own code is three ("USA"), Google's is two. */
const SERVED = Object.freeze({ CA: 'CA', CAN: 'CA', US: 'US', USA: 'US' });

/** The served country a store's code names, or null. */
export function servedCountry(code) {
  return typeof code === 'string' && Object.hasOwn(SERVED, code.trim().toUpperCase()) ? SERVED[code.trim().toUpperCase()] : null;
}

/** The country to pin: what the store said last time, else Canada. */
export function pinnedCountry() {
  return servedCountry(readSetting(STORE_COUNTRY_KEY, '')) ?? PINNED_COUNTRY;
}

/**
 * Asks the store which country the account is in and pins that (D-299: every phone, American ones included, was given
 * Canadian prices). Not the phone's language: en-US is a common setting in Canada. Never throws; no store (a browser), no
 * answer or a country Pexi does not serve leaves the pin as it was. The answer is kept for the next launch's first paint.
 */
export async function followStoreCountry(win = globalThis.window, flags = FLAGS) {
  if (flags.market) return null;
  try {
    const plugin = await ensureConfigured(win);
    if (typeof plugin?.getStorefront !== 'function') return null;
    const found = servedCountry((await plugin.getStorefront())?.countryCode);
    if (!found) return null;
    writeSetting(STORE_COUNTRY_KEY, found);
    pinMarket(found);
    return found;
  } catch {
    return null;
  }
}

export function applyFlags(flags = FLAGS) {
  pinLocale(flags.languages ? null : DEFAULT_LOCALE);
  pinMarket(flags.market ? null : pinnedCountry());
}
