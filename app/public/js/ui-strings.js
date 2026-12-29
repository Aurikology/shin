/**
 * Every user-facing string in this app that is NOT Pexi talking.
 *
 * voice.js opens with the rule that no string Pexi says is written inside a
 * screen. This file is the other half of that sentence, which was never
 * written down because until there was a second language it cost nothing to
 * leave the chrome where it fell: "Undo", "Correct it", "Share", "Going rate",
 * "Saved", "You", the ten screens' headings and every button label were
 * hardcoded across `public/js/screens/*.js` and `lib/pagebar.js`. In one
 * language that is a style question. In two it is the difference between a
 * French interface and an English interface with French speech bubbles in it.
 *
 * WHERE THE LINE IS, unchanged from the one voice.js and
 * test/screens-voice.test.mjs already draw:
 *
 *   In voice.js: anything in the first person, anything that judges, advises,
 *   apologises, or narrates what Pexi is doing. Three personalities each.
 *
 *   Here: structural labels, headings, button text, kickers, accessible names
 *   and factual captions that do not speak as Pexi. NO PERSONALITY VARIANTS,
 *   deliberately. Chrome does not have an attitude. A "Share" button that got
 *   ruder when you picked Blunt would be the picker leaking out of the thing
 *   it controls, and voice.js's own promise is that the attitude changes what
 *   Pexi says, not what the app is.
 *
 * SAME SHAPE AS voice.js OTHERWISE: locale is the outer key, a value is a
 * plain string or a function of already-formatted facts, and a key missing
 * from French falls back to English rather than to an empty label. An empty
 * button is unusable; an English one is merely untranslated, and the test
 * catches it either way.
 *
 * The French here is the same Canadian French voice-fr.js is written in, and
 * it agrees with it on the words that appear in both: "gardé" for a saved
 * price, "étiquette" for the price tag, "magasin" for the shop.
 */

import { locale, DEFAULT_LOCALE } from './lib/locale.js';
import { ONB_EN, ONB_FR } from './onboarding-strings.js';
import { PW_EN, PW_FR } from './paywall-strings.js';

export { locale, setLocale, LOCALES, localeTag, applyLang } from './lib/locale.js';

/** A StatCan reference month ("2026-09") as the shopper reads it: "September 2026", "septembre 2026". */
const statcanMonth = (m, lang) => {
  const [y, mo] = String(m).split('-').map(Number);
  return y && mo >= 1 && mo <= 12 ? new Date(Date.UTC(y, mo - 1, 15)).toLocaleDateString(lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }) : String(m);
};

const EN = {
  /* The onboarding flow's text, in its own file (onboarding-strings.js). */
  ...ONB_EN,
  ...PW_EN,
  /* ---------------------------------------------------------- shell and nav */
  app_name: 'Pexi',
  /* lib/connection-notice.js, Aurik 2026-12-03: said the moment the connection is lost, not at the next scan. */
  offline_notice: 'No connection. Pexi needs one to check a price.',
  nav_saved: 'Saved',
  nav_you: 'Settings',
  /* Progress (screens/progress.js, Aurik 2026-11-22). Never the word "saved" for money (RULINGS, Competition Act). */
  nav_progress: 'Progress',
  prog_title: 'Progress',
  prog_scans_week: 'this week',
  prog_scans_total: (f) => `${f.n} all time`,
  prog_under_h: 'Less than the typical shopper', // 2026-11-25 (Aurik): the card leads with the typical shopper; never "saved" (RULINGS)
  prog_under_sub: (f) => (f.n === '1' ? 'on 1 buy' : `on ${f.n} buys`),
  prog_chart_h: 'Under the typical price, over time',
  prog_bar_label: (f) => `${f.span}: ${f.amount} less than the typical shopper, ${f.n === '1' ? '1 buy' : `${f.n} buys`}`,
  prog_bar_span: (f) => `${f.from} to ${f.to}`,
  prog_bar_h: 'Purchases',
  prog_bar_clear: 'Show all',
  prog_range_30d: '30 days',
  prog_range_6m: '6 months',
  prog_range_all: 'All',
  prog_vs_less: (f) => `You paid |${f.pct}% less| than the typical shopper.`,
  prog_vs_more: (f) => `You paid |${f.pct}% more| than the typical shopper. Scan before you buy to close the gap.`,
  prog_vs_even: () => 'You paid |about the same| as the typical shopper.',
  prog_vs_none: 'Mark a scan as Bought to see how you compare with the typical shopper.',
  prog_recent_h: 'Recent scans',
  prog_bought: 'Bought',
  prog_mark_bought: (f) => `Bought ${f.name}`,
  prog_row_vs: (f) => `You: ${f.paid} · typical ${f.typical}`,
  prog_row_noprice: 'No shelf price given',
  prog_empty: 'No scans yet. Your first scan shows up here.',
  prog_all_scans: 'All past scans',
  prog_saved_items: 'Saved items',
  prog_fine: 'The typical price is Pexi’s estimate of what most shoppers pay. Counted only on scans Pexi was sure about, for items you marked Bought.',
  nav_scan: 'Scan something',
  nav_scan_word: 'Scan',
  nav_back: 'Back',
  nav_more: 'More',
  back_to_camera: 'Back to camera',
  close: 'Close',
  try_again: 'Try again',
  open: 'Open',

  /* Pexi Plus, 2026-09-21 (screens/paywall.js, docs/mvp-plan.md). No price is
     written here: every price is the store's own string, passed in as `price`.
     No savings claim (hard rule 2) and nothing aimed at the person (rule 3). */
  paywall_title: 'Pexi Plus',
  /* 2026-11-21 readiness review (business rank 5): the heading sells the result; the 100 a week is the Plus step below. */
  paywall_heading: 'Check every price in your cart',
  paywall_sub: 'Get 100 scans every week. The free plan includes 10.',
  /* Under the count on the limit-spent screen: the result, then what Plus is. */
  paywall_buys: 'Check every price in your cart with Pexi Plus: 100 scans a week.',
  paywall_limit: (f) => `The ${f.limit} free scans for this week are used.`,
  paywall_limit_bare: 'The free scans for this week are used.',
  paywall_resets: (f) => `They come back ${f.when}.`,
  paywall_plans: 'Plans',
  paywall_monthly: 'Monthly',
  paywall_yearly: 'Yearly',
  paywall_per_month: (f) => `${f.price} a month`,
  paywall_per_year: (f) => `${f.price} a year`,
  paywall_yearly_save: (f) => `Save ${f.pct}% with yearly vs. 12 monthly payments.`,
  paywall_subscribe: 'Subscribe',
  paywall_restore: 'Restore purchases',
  paywall_plan_monthly: 'Pexi Plus Monthly',
  paywall_plan_yearly: 'Pexi Plus Yearly',
  paywall_renews: 'Payment is charged to your Apple ID at confirmation. The subscription renews automatically unless you cancel at least 24 hours before the end of the current period. Manage or cancel it in your Apple ID settings.',
  paywall_renews_android: 'Payment is charged to your Google Play account at confirmation. The subscription renews automatically unless you cancel at least 24 hours before the end of the current period. Manage or cancel it in your Google Play subscriptions.',
  paywall_seller: 'Sold by Jamin Xu (Pexi). Contact: usepexiapp@gmail.com. Refunds are handled by Apple.',
  /* Android and the web: the refunder is the store the shopper bought from (paywall.js picks by platform). */
  paywall_seller_android: 'Sold by Jamin Xu (Pexi). Contact: usepexiapp@gmail.com. Refunds are handled by Google Play.',
  paywall_seller_web: 'Sold by Jamin Xu (Pexi). Contact: usepexiapp@gmail.com. Refunds are handled by the store you bought from.',
  paywall_terms: 'Terms of use',
  paywall_privacy: 'Privacy policy',
  paywall_close: 'Close',
  paywall_loading: 'Loading plans',
  paywall_failed: 'Plans are unavailable right now. Check your connection and try again.',
  paywall_none: 'Plans are unavailable right now. Try again in a moment.',
  paywall_in_app: 'Subscribe in the app',
  paywall_working: 'Waiting for the store',
  paywall_done: 'Pexi Plus is on. You get 100 scans a week.',
  paywall_restore_none: 'No Pexi Plus subscription was found for this store account.',
  paywall_buy_failed: 'The purchase did not go through.',
  paywall_paid_waiting: 'Your purchase went through. Pexi Plus is still turning on. If it is not on in a few minutes, tap Restore purchases.',
  paywall_pending: 'Your purchase is waiting for approval. Pexi Plus turns on once it is approved.',
  // 2026-11-11, the Cal AI-style paywall: the steps, the trial (only one the store reports), the tab.
  paywall_step_free: 'Free',
  /* Typed searches stay free and uncounted (RULINGS, Plus pricing and free scans); the limit-spent
     screen still offers "Type a name instead". The plans screen does not advertise it (business rank 4). */
  paywall_step_free_d: '10 scans every week.',
  paywall_step_plus: 'Pexi Plus',
  paywall_step_plus_d: '100 scans every week, enough to check your whole cart.',
  paywall_step_cancel: 'Cancel anytime',
  paywall_step_cancel_d: (f) => `In your ${f.where}, at least 24 hours before it renews.`,
  paywall_where_ios: 'Apple ID settings',
  paywall_where_android: 'Google Play subscriptions',
  paywall_step_today: 'Today',
  paywall_step_today_trial: 'Pexi Plus starts: 100 scans every week.',
  paywall_step_before: (f) => `Until ${f.date}`,
  paywall_step_before_d: (f) => `Cancel in your ${f.where} and you pay nothing.`,
  paywall_step_charge: (f) => `${f.date}: billing starts`,
  paywall_step_charge_d: (f) => `You are charged ${f.price} unless you cancel at least 24 hours before.`,
  paywall_trial_heading: (f) => `Start your ${f.days}‑day free trial`,
  paywall_trial_tab: (f) => `${f.days} days free`,
  paywall_no_payment_now: 'No payment due now',
  paywall_start_trial: (f) => `Start my ${f.days}‑day free trial`,
  you_manage_sub: 'Manage or cancel subscription',
  you_scans_left: (f) => `${f.remaining} of ${f.limit} free scans left this week`,
  you_plus_on: 'Pexi Plus: 100 scans a week',
  you_plus_scans_left: (f) => `${f.remaining} of ${f.limit} Pexi Plus scans left this week`,
  /* 2026-11-21 (business rank 7): the answer sheet says the free scans left from 3, so the limit is never a surprise (scans-left.js). */
  scans_left_some: (f) => `${f.n} free scan${f.n === '1' ? '' : 's'} left this week`,
  scans_left_none: 'No free scans left this week',
  scans_left_get_plus: 'Get Pexi Plus',
  /* 2026-11-25 (Aurik): the camera pill always says the scans left this week (scans-left.js meterText). */
  meter_free_left: (f) => `${f.n} of ${f.limit} free scans left`,
  meter_none_left: 'No free scans left this week',
  meter_plus_left: (f) => `${f.n} of ${f.limit} Plus scans left`,
  meter_label: 'Scans left this week. Opens Pexi Plus',

  /* The answer sheet, 2026-09-21: the price-match line and the one-tap
     "What did you do?" after an answer that found it cheaper elsewhere. */
  pm_heading: 'Price match',
  outcome_q: 'What did you do?',
  outcome_bought_elsewhere: 'Bought it elsewhere',
  outcome_price_matched: 'Got a price match',
  outcome_bought_here: 'Bought it here',
  outcome_not_bought: 'Did not buy it',
  outcome_noted: 'Noted',
  remove: 'Remove',
  restore: 'Restore',
  delete: 'Delete',
  clear: 'Clear',
  skip: 'Skip',
  done: 'Done',
  on: 'On',
  off: 'Off',
  unknown: 'unknown',
  not_yet: 'not yet',
  of: 'of',

  /* ------------------------------------------------------------- the router */
  screen_error_title: 'That screen did not open.',
  screen_error_body: 'Something on it broke before it could draw. Going back to the camera will clear it.',

  /* ------------------------------------------------------------ the camera */
  cam_label: 'Pexi camera',
  cam_undo: 'Undo',
  cam_why: 'Why',
  cam_correct_it: 'Fix Results',
  cam_share: 'Share',
  cam_keep_it: 'Keep it',
  cam_type_what_it_is: 'Type what it is',
  cam_tell_me_the_price: 'Tell me the price',
  /* The price route out of a refusal, added 2026-09-13. Chrome, not voice:
     four words on a button, no first person, and the same label whatever
     attitude is picked. What PEXI says about it is price_only_recorded. */
  cam_just_the_price: 'Just write the price down',
  cam_price_written_down: 'Price written down',
  cam_no_name_for_it: 'No name for it',
  /* The shop shortlist. Chrome, not Pexi: a row label, a heading, and the
     two rows that are not a shop. The one sentence that speaks as Pexi
     (`shop_pick_prompt`) is in voice.js, with all three attitudes. */
  cam_shop: 'Shop',
  cam_shop_choose: 'Choose',
  cam_shop_none: 'No shop',
  cam_shop_usual: 'Usual',
  cam_shop_looking: 'Finding shops',
  cam_name_it: 'Name it',
  pack_text_scan: 'Read it off the package',
  words_reading: 'Reading the words…',
  words_price_for: (f) => `Price for ${f.unit}`,
  words_per_lb: 'Price per lb',
  words_per_kg: 'Price per kg',
  words_per_100g: 'Price per 100 g',
  words_unclear: 'What is it exactly?',
  words_dont_know: 'I don’t know this one yet. What is it called?',
  words_brand_unknown: 'I don’t know this brand. This is what similar ones usually cost.',
  saved_return_see: 'See saved',
  try_one: 'Nothing handy? Try one',
  try_one_note: 'This is an example, not a real price. It used no scan.',
  try_one_done: 'Scan something real',
  miss_try_title: 'Try one of these',
  miss_try_barcode: 'The barcode on a carton of milk',
  miss_try_tag: 'A price tag on the shelf',
  miss_try_package: 'The name on the front of a box',
  words_fix: 'Not it? Fix the name',
  words_fix_title: 'Fix the name or size',
  words_fix_failed: 'I couldn’t check that name. This is the last answer.',
  cam_price_it: 'Check price',
  cam_no_confident_match: 'No confident match',
  cam_something_else: 'Something else',
  cam_keep_the_first_one: 'Keep the first one',
  cam_going_rate: 'Going rate',
  cam_percent_off: 'Percent off',
  cam_percent_off_suffix: '% off',
  cam_n_for: 'Multi-buy',
  cam_items_in_the_deal: 'Items in the deal',
  cam_pad_after_pct: (f) => `${f.price} after ${f.pct}% off`,
  cam_pad_each: (f) => `${f.price} each`,
  // D-268 E23: a lit modifier outside its range prices nothing and says what to type.
  cam_mod_pct_range: (f) => `Type a discount from ${f.min} to ${f.max}%`,
  cam_mod_n_range: (f) => `Type how many, from ${f.min} to ${f.max}`,
  cam_one_seller: '1 seller',
  cam_comma_one_seller: ', one seller',
  cam_that_item: 'that item',
  cam_the_photo: 'the photo',
  cam_what_you_photographed: 'What you photographed',
  cam_unlabelled_item: 'Unlabelled item',
  cam_back_to_summary: 'Back to the summary',
  cam_show_more: 'Show more',
  cam_refused_word: 'Refused',
  cam_refused_sentence: 'Refused.',
  /* The Gemini answer sheet. The middle price and the shelf label are the
     model's own values handed in as text; nothing here works out a price. */
  cam_gem_not_confident: 'Not fully confident',
  cam_gem_median: (f) => `Middle price: ${f.median} per ${f.unit}`,
  cam_gem_median_bare: (f) => `Middle price: ${f.median}`,
  cam_gem_shelf: (f) => `Shelf price: ${f.label}`,
  cam_gem_answered_word: 'Answered',
  // D-268 C19: the headline of an answer with no shelf price to judge (was "Answered").
  answer_word_typical: 'Typical price',
  cam_gem_failed_word: 'No answer',
  /* WHEN THE ANSWER WAS CHECKED (ruling 1, docs/decisions.md: a cached answer
     may be served "for six hours and ALWAYS SHOWN WITH WHEN IT WAS CHECKED").
     Pexi's own fact about when Pexi asked, never Gemini's bytes, so it is
     chrome and lives here. `when` arrives already built by `ago()` in
     lib/dom.js, which is where the units and the French word order are
     decided; this key only carries the verb in front of it. Under a minute,
     and a clock that says the answer is from the future, both take the bare
     sentence rather than a number. */
  cam_gem_checked: (f) => `Checked ${f.when}`,
  cam_gem_checked_now: 'Checked just now',
  /* The alternatives list under the Gemini answer. Each row's name, reason and
     price are the model's own words, shown as returned; these are only the
     heading and the fallback reason for a row the model gave none for. */
  gem_alt_heading: 'Other options',
  gem_alt_at: (f) => `at ${f.store}`,
  gem_alt_kind_same_product: 'The same product, sold elsewhere',
  gem_alt_kind_substitute: 'A similar product',
  gem_alt_kind_used_copy: 'A used copy',
  gem_alt_kind_newer_model: 'A newer model',
  gem_alt_kind_other: 'Another option',
  cam_standin_note: 'This asking price is a stated stand-in, not a tag anyone read.',

  /* CATALOGUE FIRST (RULINGS.md, 2026-09-27; app/src/catalogue-first.ts). The
     answer sheet for a barcode Pexi's own catalogue named, and the pick-one-of-3
     list for text read off a pack. The range figures arrive already formatted
     by lib/money.js; the provenance line says where the range came from and
     never what the price is. No grading word anywhere: a shelf price is placed
     with the price line's own zone words (`priceline_zone_*`). */
  cat_range: (f) => `${f.low} to ${f.high}`,
  cat_range_unit: (f) => `${f.low} to ${f.high}, for ${f.unit}`,
  cat_range_label: 'Price range',
  cat_basis_shin: (f) => `From Pexi's own prices at ${f.n} stores`,
  cat_basis_shin_one: "From Pexi's own prices at 1 store",
  cat_basis_shin_bare: "From Pexi's own prices",
  cat_basis_category: (f) => `From similar products in ${f.category}`,
  /* Statistics Canada's monthly average priced a staple (RULINGS "Statistics Canada averages price a staple before Claude is asked"). */
  cat_basis_statcan: (f) => `Based on Statistics Canada's average for ${f.place}, ${statcanMonth(f.month, 'en-CA')}, adjusted to regular shelf prices`,
  cat_basis_statcan_sized: (f) => `Based on Statistics Canada's average for ${f.place}, ${statcanMonth(f.month, 'en-CA')}, for ${f.product}, adjusted to regular shelf prices`,
  cat_basis_statcan_bare: "Based on Statistics Canada's average, adjusted to regular shelf prices",
  cat_basis_category_bare: 'From similar products',
  cat_basis_cross_border: "From this item's prices across the border",
  cat_basis_ai: 'Estimated by AI',
  cat_basis_broad: 'From prices of similar items', // 2026-12-26: a range is about the item or it is not shown (RULINGS)
  /* D-240: the short label a saved or past range answer wears instead of a verdict word. Never a typical price. */
  range_word_broad: 'An estimate',
  range_word_ai: 'Estimated by AI',
  range_word_estimate: 'An estimate',
  range_word_own: "From Pexi's own prices",
  cat_no_range: 'Pexi has no price range for this yet.',
  cat_no_range_later: 'Pexi has no price range for this yet. Scan it again later.',
  cat_too_thin: "Pexi's estimate for this is too thin to judge the price.",
  cat_pool_note: 'Prices of similar items. They are too far apart to price this one.',
  cat_not_found: "This barcode is not in Pexi's catalogue yet.",
  cat_named_by_off: 'Named by Open Food Facts',
  cat_named_by_ai: 'Name read off the pack by AI',
  cat_type_name: 'Type the product name',
  cat_unknown_ask_name: "Pexi doesn't know this barcode yet. What is the product called?",
  /* 2026-11-14: said by the name preview, before any price is asked (RULINGS "The shopper learns Pexi does not
     know a product before typing a price"). The field is on the same sheet; its placeholder is the offer. */
  cat_unknown_one: "Pexi doesn't know this one yet",
  cat_type_the_name: 'Type the name',
  pad_skip_price: 'Skip price',
  pad_tag_use: (f) => `Use ${f.price} from the tag`,
  pad_tag_look: 'Or point at the price tag',
  pad_save_price: 'Save price',
  held_checking: 'Checking the usual price',
  held_good_at: (f) => `Good at ${f.price} or less`,
  held_good_rough: (f) => `Rough guess: good at ${f.price} or less`,
  held_usual_range: (f) => `Usually ${f.low} to ${f.high}`,
  held_usual: (f) => `Usually ${f.price}`,
  held_none: 'No usual price yet. Add the one you see',
  pad_no_price_yet: 'No price here yet: add the shelf price and Pexi will know it next time',
  note_price_saved: 'Price saved for the next shopper',
  note_prices_added: (f) => `You've added ${f.n} price${f.n === '1' ? '' : 's'}`,
  note_strongest: "Pexi's strongest on packaged groceries. Try a box or can.",
  /* First-run tip, over the feed until a first barcode has been read on this phone (where Pexi is strong, measured 2026-11-15). */
  note_first_tip_words: 'Point at a barcode, a price tag or a package. Strongest on packaged groceries.',
  note_first_tip: 'Works best on packaged groceries at Loblaws, No Frills, Metro, Walmart and Save-On-Foods',
  /* 2026-11-15, Aurik: the banner says Pexi knows everyday groceries best (early-access.js). 2026-11-21: without the
     words "early access" or a badge (Apple 2.2: betas belong on TestFlight).
     "Every week" is the weekly price refresh (mac/hammer-refresh.sh); more products is the stated plan. */
  ea_title: 'Made for your everyday groceries',
  ea_body: 'Pexi knows everyday groceries best, with new prices every week and more products on the way.',
  ea_ok: 'Got it',
  cam_standin_tag: 'stand-in',
  update_title: 'Please update Pexi',
  update_body: 'This version is out of date and can no longer check prices. Update Pexi in the App Store, then open it again.',
  update_link: 'Update Pexi',
  cam_typed_pick_which: (f) => `Which one is "${f.query}"?`,
  cam_typed_pick_more: 'More matches',
  cam_typed_pick_none: 'None of these',
  cam_typed_pick_none_meta: 'Search with the words as typed',
  tm_heading: 'Is it one of these?',
  tm_label: 'Products that match the text on the pack',
  tm_none: "Nothing in Pexi's catalogue matches this text yet.",
  tm_dev_label: 'Text read off the pack (development)',

  /* THE PRICE VERDICT BELL (RULINGS.md "V1 verdict screen mechanics" and "The
     verdict speaks his words against the shopper's own thresholds",
     2026-09-30; docs/verdict-distribution-design-2026-09-30.md). The four zone
     words are his. The typical price is always labelled as Pexi's estimate.
     Never "saved" and no savings tally (hard rule 2). Amounts arrive already
     formatted by lib/money.js. */
  vd_estimate: 'Pexi’s estimate',
  /* 2026-11-25 (Jamin): one document, one button; the words are in js/legal/document.js. */
  agree_button: 'Accept and continue',
  legal_title: 'Terms, Privacy and Data',
  /* 2026-11-26 (owner's ruling): the line above Accept covers typed searches going to Claude; Help improve Pexi
     is pre-ticked; both are in Settings. The separate typed-words notice is gone. */
  agree_ai_line: 'Words you type or scan are sent to Anthropic’s Claude to estimate prices. Pictures never are.',
  /* 2026-12-22 (Aurik): the screen laid out as Apple's Terms and Conditions sheet. */
  agree_important: 'Important',
  agree_index_label: 'Parts of this document',
  agree_full_document: 'The full document',
  agree_disagree: 'Disagree',
  agree_disagree_note: 'Pexi can only be used once you accept. Read any part above first, then decide.',
  improve_title: 'Help improve Pexi',
  improve_body: 'Let Pexi learn from how you use the app, such as which screens you open, to make it better. Pexi works the same either way.',
  improve_change: 'Untick it, or turn it off later in Settings, any time.',
  you_ai_text_title: 'Words to Claude',
  you_ai_text_caption: 'Words you type, or scan off a package or price tag, go to Anthropic’s Claude AI to name the product and estimate its price. Pictures never do. Off, Pexi answers barcodes and typed names from its own prices.',
  vd_zone_great: 'Great price',
  vd_zone_good: 'Good price',
  vd_zone_reasonable: 'Fair price', // the design's words, 2026-12-20; were "Reasonable price" and "Bad price"
  vd_zone_bad: 'Pricey',
  /* The same four words as the verdict's own headline, and what stands there with no price yet. */
  vd_hero_great: 'Great price!',
  vd_hero_good: 'Good price!',
  vd_hero_reasonable: 'Fair price',
  vd_hero_bad: 'Pricey!',
  vd_hero_none: 'Target price',
  /* How far from usual, in money. Never "you save" (Competition Act). `amount` to `end` is the highlighted part. */
  vd_pay_less: (f) => `You pay ${f.amount} less${f.end} than usual.`,
  vd_pay_more: (f) => `You pay ${f.amount} more${f.end} than usual.`,
  vd_try_less: (f) => `You’d pay ${f.amount} less${f.end} than usual.`,
  vd_try_more: (f) => `You’d pay ${f.amount} more${f.end} than usual.`,
  vd_pay_same: 'Right at the typical price.',
  vd_aim: (f) => `Aim for ${f.amount}${f.end} or less.`,
  vd_per_lb_short: ' per lb',
  vd_you: 'You',
  vd_goal: 'Goal',
  vd_low: 'Low',
  vd_typical_word: 'Typical',
  vd_high: 'High',
  vd_try_price: 'Try another price',
  vd_use_price: (f) => `Use ${f.price}`,
  vd_try_cancel: 'Back to your price',
  vd_mark_bought: 'Mark as bought',
  vd_scan_next: 'Scan next',
  vd_add_price: 'Add price',
  vd_change_price: 'Change the price',
  vd_compare_stores: (f) => `Compare ${f.n} stores`,
  vd_about_answer: 'About this answer',
  vd_save: 'Save it',
  vd_saved: 'Saved',
  vd_where_under: (f) => `${f.pct}% under the typical price`,
  vd_where_over: (f) => `${f.pct}% over the typical price`,
  // D-268 B11: the same line in Dollar mode.
  vd_where_under_amt: (f) => `${f.amount} under the typical price`,
  vd_where_over_amt: (f) => `${f.amount} over the typical price`,
  vd_where_about: 'about the typical price',
  vd_off: (f) => `${f.where}, Pexi's estimate ${f.centre}`,
  // Under the "Pexi's estimate" label (share card, Saved, Past scans): the typical price once, the label not again.
  vd_off_labelled: (f) => `${f.where} (${f.centre})`,
  vd_typical: (f) => `Typical price, Pexi's estimate: ${f.centre}`,
  /* Build 6 (docs/design/ux-evidence-2026-10-09.md section 13). R-52: the market is named; `where` is "in Canada". */
  vd_typical_in: (f) => `Typical price ${f.where}, Pexi's estimate: ${f.centre}`,
  /* R-41: the caption under the price the shopper read off the tag. */
  vd_on_tag: 'On the tag',
  /* Produce sold by weight (2026-11-14): the verdict stays per pound; the shopper sets an amount and reads the total. */
  vd_on_tag_per_lb: 'On the tag, per lb',
  vd_amount_group: 'Unit',
  vd_amount_less: 'Less',
  vd_amount_more: 'More',
  vd_amount_total: (f) => `Total for ${f.amount}`,
  vd_unit_lb: 'lb',
  vd_unit_kg: 'kg',
  /* R-43: the chart's description carries the band's own sentence. */
  vd_band_alt: (f) => `Pexi's estimate of 8 in 10 prices, ${f.low} to ${f.high}.`,
  /* R-45: the confidence in a word, beside three dots, in the half position (RULINGS 2026-10-10). */
  vd_conf_high: 'Very sure',
  vd_conf_medium: 'Fairly sure',
  vd_conf_low: 'Not fully confident',
  vd_why_own_count: (f) => `${f.n} ${Number(f.n) === 1 ? 'price' : 'prices'} found, blended with its category`,
  /* R-56: where the estimate came from, in plain words. */
  vd_prov_own_prices: (f) => `${f.prices} ${Number(f.prices) === 1 ? 'price' : 'prices'} from ${f.shops} ${Number(f.shops) === 1 ? 'shop' : 'shops'}${f.ago ? `, newest ${f.ago}` : ''}`,
  vd_prov_cross_border: "This item's prices across the border, converted",
  vd_prov_other_size: 'Same product, other size, scaled',
  vd_prov_leaf_category: 'Typical for its category',
  vd_prov_parent_category: 'Typical for its wider category',
  vd_prov_brand_markup: "The brand's usual markup on its category",
  /* The spec's wording was "Pexi's own estimate"; a Claude answer is said to be AI's (RULINGS "Reviews": the shopper can always tell where the info comes from). */
  vd_prov_claude_typical: "Pexi's AI estimate for this item", // 2026-11-21 (business rank 10): what Pexi knows first
  vd_prov_category_prior: 'A rough estimate for its category',
  vd_prov_department_prior: 'A rough estimate from its aisle', // D-268 B14: "department" was back-office jargon; French already says "rayon"
  vd_prov_national_average: "Statistics Canada's average, adjusted to regular shelf prices",
  vd_prov_global_prior: 'A rough estimate from every price Pexi holds',
  vd_today: 'today',
  vd_days_ago: (f) => `${f.n} ${Number(f.n) === 1 ? 'day' : 'days'} ago`,
  /* R-46: a price whose size no source listed. Said, never left blank. */
  vd_size_unknown: 'Size not listed',
  /* R-47: under the list when it holds a sale price. */
  vd_sale_note: 'Sale prices are not in the estimate.',
  /* R-70: the going-rate card. */
  vd_range: (f) => `${f.low} to ${f.high}`,
  // D-268 B14 (2026-11-11 walk): "23216 similar items" had no separator.
  vd_based_on_sellers: (f) => `Based on ${Number(f.n).toLocaleString('en-CA')} ${Number(f.n) === 1 ? 'seller' : 'sellers'}`,
  vd_based_on_items: (f) => `Based on ${Number(f.n).toLocaleString('en-CA')} similar ${Number(f.n) === 1 ? 'item' : 'items'}`,
  vd_tell_price: 'Enter shelf price',
  /* D13: a low-confidence answer still answers, and says in a few words why it is thin, as its half detent's one basis line (RULINGS.md "Always answer"; "V1 verdict screen mechanics"). */
  vd_why_own_prices: 'few prices for this item',
  vd_why_cross_border: "based on this item's prices across the border",
  vd_why_other_size: 'worked out from another size of this item',
  vd_why_leaf_category: 'based on similar items, not this one',
  vd_why_parent_category: 'based on a wide group of items',
  vd_why_brand_markup: "based on the brand's usual markup",
  vd_why_claude_typical: 'an AI estimate for this item',
  vd_why_category_prior: 'a rough estimate for its category',
  vd_why_department_prior: 'a rough estimate from its aisle',
  vd_why_national_average: "Statistics Canada's average, not this item's prices",
  // Kept for scans saved before 2026-10-13, when the last rung still pooled every price (requirement 3.3 retired it).
  vd_why_global_prior: 'a rough estimate with little to go on',
  vd_why_default: 'few prices for this item',
  // The half detent's evidence line for a medium answer (the top of the verdict carries no doubt line, 2026-10-10).
  /* The shopper's own report, drawn on the chart as its own dot (not part of the bell). */
  vd_report_word: 'Your report',
  vd_suspect: (f) => `Did you mean ${f.price}?`,
  vd_multiple: (f) => `${f.m}x the typical price`,
  vd_band: (f) => `Usually ${f.low} to ${f.high}`, // 2026-11-14: the one plain line under the verdict; was the report-like "Shaded: Pexi's estimate of 8 in 10 prices" caption under the chart
  vd_alt_marked: (f) => `${f.verdict}. Your price, ${f.asking}, is ${f.where}. Pexi estimates the typical price at ${f.centre}, with 8 in 10 prices between ${f.low} and ${f.high}.`,
  vd_alt_bare: (f) => `Pexi estimates the typical price at ${f.centre}, with 8 in 10 prices between ${f.low} and ${f.high}.`,
  vd_sale: 'Sale',
  vd_old: 'Old',
  vd_price_label: 'Shelf price',
  vd_place: 'Place it',
  vd_dots_heading: 'Prices Pexi has seen',
  vd_basis: (f) => `Pexi's estimate, from ${f.from}${f.n ? ` (${f.n} price${f.n === '1' ? '' : 's'})` : ''}`,
  /* The centre is this item's prices blended with its category (docs/verdict-distribution-design-2026-09-30.md, k = 1), counted in shops (N10, D12). */
  vd_basis_blend: (f) => `Pexi's estimate blends this item's prices${f.n ? ` at ${f.n} shop${f.n === '1' ? '' : 's'}` : ''} with its category.`,
  /* Said in plain words when the 10-to-90 range is wider than about five times (D13). */
  vd_basis_own_prices: "this item's own prices",
  vd_basis_cross_border: "this item's prices across the border",
  vd_basis_other_size: 'the same product in another size',
  vd_basis_leaf_category: 'similar products',
  vd_basis_parent_category: 'products in a wider category',
  vd_basis_brand_markup: "the brand's usual markup",
  vd_basis_claude_typical: 'an AI estimate',
  vd_basis_ai_line: 'Estimated by AI',
  vd_basis_category_prior: 'its category',
  vd_basis_department_prior: 'items in the same department',
  vd_basis_national_average: "Statistics Canada's average",
  vd_basis_global_prior: 'every price Pexi holds',
  vd_bigger_pack: (f) => `A bigger pack${f.quantity ? `, ${f.quantity}` : ''}${f.store ? ` at ${f.store}` : ''}, works out to ${f.price} ${f.unit}.`,
  vd_unit_per_100_g: 'per 100 g',
  vd_unit_per_100_ml: 'per 100 ml',
  vd_unit_each: 'each',
  vd_unit_per_kg: 'per kg',
  vd_note_size_assumed: 'Size assumed',
  vd_note_other_region: 'Prices from another region',
  vd_note_old_prices: 'Some prices are old',
  vd_note_identity_conflict: 'Store and catalogue disagree on this item',
  vd_note_claude_estimate: 'Estimated by AI',
  vd_note_few_prices: 'Few prices behind this',

  /* ------------------------------------------------- the cheaper-swap rings
   *
   * D-036, in its own words: "it is the word 'cheaper' doing the lying, since
   * it implies 'instead of this'." These five keys are what makes it stop
   * lying. The catalogue looks on the leaf category first and steps ONE level
   * up to the parent when the leaf is empty; a leaf swap really is "instead of
   * this", and a parent swap is a wider shelf and has to say so on the row.
   *
   * CHROME AND NOT VOICE, deliberately, and it is a close call. These read as
   * Pexi qualifying his own answer, which is the voice.js side of the line.
   * But the qualifier is the row's label -- the thing that decides whether a
   * price means "instead of this" -- and a label that got shorter when you
   * picked Blunt would be the personality picker editing how honest the app
   * is. The bubble above the sheet has an attitude; the badge on the row that
   * says how wide the claim is does not get one. */
  cam_swap_same: 'Same kind of thing',
  cam_swap_same_in: (f) => `Same kind of thing: ${f.tag}`,
  /* "Looser" first and the reason second, because a row is skimmed left to
     right and the qualifier has to survive being read alone. */
  cam_swap_looser: 'Looser swap: one category up',
  cam_swap_looser_in: (f) => `Looser swap: one category up, in ${f.tag}`,
  /* Printed above the rows when every row is a parent swap, because the
     server's heading still names the original's own shelf. */
  cam_swap_all_looser: 'Nothing cheaper on this exact shelf. These are one category up, so they are not quite the same kind of thing.',
  /*
   * THE SAME TWO LINES AGAIN, FOR A SHEET WITH NO COMPARISON ON IT.
   *
   * docs/plan-always-a-price.md section 3: only a real verdict may use the
   * words good, fair, high, walk away, deal or cheaper. Everything else is a
   * reference, and a reference states what it rests on without grading it.
   * The two keys above are arithmetic under a verdict -- "cheaper" there means
   * cheaper than the number the sheet just judged -- and there is no such
   * number on a refusal. The server's own heading ("Cheaper tortilla chips")
   * is skipped for the same reason and replaced by the first of these.
   *
   * Chrome, not voice: a heading and a caption, no first person, and the same
   * words whichever attitude is picked.
   */
  cam_similar_priced: 'Similar things that are priced',
  cam_swap_all_looser_ref: 'Nothing on this exact shelf. These are one category up, so they are not quite the same kind of thing.',
  cam_what_is_it: 'What is it? (optional)',
  cam_what_is_it_hint: 'Kraft Dinner, 225 g',
  cam_standins_caption: 'Stand-ins until the camera can read the item',
  cam_list_failed: 'Could not load the list just now.',
  cam_verdict_right_q: 'Was this verdict right?',
  cam_looks_right: 'This looks right',
  cam_looks_wrong: 'This looks wrong',
  conf_no_price: 'No price to compare',
  conf_sellers: (f) => `${f.n} seller${f.n === '1' ? '' : 's'}`,
  conf_certain: (f) => `Very sure · ${f.sellers}`,
  conf_sure: (f) => `Fairly sure · ${f.sellers}`,
  conf_thin: (f) => `Thin · ${f.sellers}`,
  cam_rate_single: (f) => `${f.price}${f.market ? ` ${f.market}` : ''}, one seller`,
  cam_rate_range: (f) => `${f.low} to ${f.high}${f.market ? ` ${f.market}` : ''}`,
  cam_rate_to: (f) => `${f.low} to ${f.high}`,
  cam_seller_count: (f) => `${f.n} seller${f.n === '1' ? '' : 's'}`,
  cam_rail_alt: (f) => `Prices found run ${f.low} to ${f.high}. You are looking at ${f.asking}.`,
  cam_delete_last_digit: 'Delete last digit',
  cam_decimal_point: 'Decimal point',
  cam_price_modifiers: 'Price modifiers',
  cam_cancel_scan: 'Cancel and go back to the viewfinder',
  cam_brand_model_placeholder: 'Product name…', // D-268 B17: was "Brand and model…" on a grocery scanner
  cam_search: 'Search',
  cam_torch: 'Flash',
  cam_close: 'Close the camera',
  cam_find: 'Find a product',
  cam_this: 'this',
  /* 2026-09-19: the camera screen has no mode tabs. These three are the
     accessible names of its three icon buttons: the shutter (a photo, sent as a
     shelf tag, W30's Price Tag hint), the barcode button below, and the
     keyboard button (W30's Manual Search, a typed name). `cam_mode_manual`
     keeps its name because tests and history know it by it. */
  cam_shutter: 'Take a photo',
  cam_mode_manual: 'Manual Search',
  /* Row 25: validation or switching, chosen by the user on the price pad. */
  cam_alt_group: 'What do you want from this scan?',
  cam_alt_validation: 'Is this a good price?',
  cam_alt_switching: 'Find a better buy',
  /* W33: the user's own earlier prices for the same item. */
  cam_hist_heading: 'Your earlier prices',
  cam_hist_alt: (f) => `Your last ${f.n} prices for this item, oldest first.`,
  cam_scan_barcode: 'Check price',
  cam_scan_text: 'Scan text',
  cam_scan_the_barcode: 'Scan the barcode',
  cam_scan_the_package: 'Point at the package',
  // The torch setting on the You screen (item 11).
  you_torch_group: 'Flash',
  you_torch_auto: 'Auto',
  you_torch_off: 'Off',
  you_torch_level: 'Switch on below this brightness',
  you_torch_hint: 'A lower setting waits until it is darker. It starts at the level Pexi uses.',
  you_torch_off_hint: 'The flash stays off, and the camera says when it is too dark to read.',


  /* --------------------------------------------------------- the permissions */
  /* The screen's own chrome. Everything else on it is the welcome flow's own
     `onb_perm_*` and `onb_demo_*` keys, shared rather than copied, so the
     wording cannot differ between the two places the panel is drawn. */
  perm_title: 'Permissions',
  perm_kicker: 'Before your first scan',

  /* ---------------------------------------------------------- the correction */
  correct_kicker: 'Teach Pexi',
  correct_title: 'Report a wrong price', // D-268 H35: the You row that opens it says this
  correct_which_shop: 'Which shop?',
  correct_on_sale: 'On sale',
  correct_save_it: 'Send it', // D-268 A1 2026-11-11: was "Save it", the same words as the sheet's Save (to Saved); this sends a correction
  correct_not_now: 'Not now',
  /* N05: a price needs an item. With none handed in, the screen asks which of the shopper's scanned items it is for. */
  correct_pick_h: 'Which item is the price for?',
  correct_pick_or_scan: 'Not one of these? Scan its barcode instead.',
  correct_pick_none: 'A price needs an item to go with. Scan the item first, then tap Fix Results on its answer.',
  correct_pick_camera: 'Scan an item',
  correct_price_typed: 'Price typed so far',
  correct_shop_placeholder: 'Metro, No Frills, a listing…',


  /* -------------------------------------------------------------- the market */
  market_title: 'Where do you shop?',
  market_kicker: 'Where prices are compared',
  market_caption: 'Sent with every scan, so prices are compared in the right place. Nothing is converted between currencies.',
  market_search: 'Search countries',
  market_none: 'No country matches that.',
  market_region_kicker: 'Region, if it matters',
  market_region_none: 'Not chosen',
  market_region_caption: 'Optional. Prices can differ between provinces and states. Left unchosen, the region stays unknown.',
  country_ca: 'Canada',
  country_us: 'United States',
  country_gb: 'United Kingdom',
  country_ca_in: 'in Canada',
  country_us_in: 'in the United States',
  country_gb_in: 'in the United Kingdom',

  /* ----------------------------------------------------------- the past scans */
  past_scans: 'Past scans',
  past_scans_unknown_item: 'Unknown item',
  past_scans_no_price: 'no price given',
  past_scans_remove_of: 'Remove the scan of',
  past_scans_that_one: 'that one',
  past_scans_search: 'Search past scans',
  past_scans_no_match: 'No past scan matches that.',

  /* ------------------------------------------------------------- the removed */
  removed_title: 'Recently removed',
  removed_toast: 'Removed',
  removed_unknown_item: 'Unknown item',
  removed_label: 'Removed',
  removed_from_list: 'from recently removed',
  removed_tap_again: 'Tap again, gone for good',
  removed_press_again: 'Press again to delete',
  removed_for_good: 'for good',
  removed_days_left: (f) => `${f.n} day${f.n === '1' ? '' : 's'} left`,

  /* ------------------------------------------ the Gemini grounded section
   * EVERY STRING HERE IS RENDERED OUTSIDE THE GROUNDED BLOCK, never inside
   * it. The Gemini API terms (eff. 2026-03-23) say we will not "intersperse
   * any other content with" a Grounded Result, and `grounded.js` answers that
   * as DOM structure: these are siblings of `[data-grounded]`, never its
   * children. A test asserts no string from this file appears as text inside
   * that root, so moving one of these in fails loudly.
   *
   * The block's own words are NOT translated. The server asks Gemini for the
   * reader's language, so a French reader's block arrives in French from
   * Google; translating it once it is back here would be "modify". The
   * exception is written down in grounded.js's header too, because a silent
   * absence is what the coverage test cannot see. */
  grounded_heading: 'Found by Google',
  /* The founder, 2026-09-14: "we will accept all answers gemini gives, just
     give a heads up that something doesn't have a link". The row still
     shows, in its own position, with its price intact; this is the heads-up,
     and it names which row so it is a heads-up and not a puzzle. */
  grounded_no_link: (f) => `No link for this one: ${f.name}`,
  /* 2026-09-15, Jamin: "Having a response that is not checked is infinitely
     better than... told the app doesn't know". The label, not a refusal. */
  grounded_unchecked: 'From a web search. Not checked by Pexi.',
  /* A typed search answered from Pexi's own data (Jamin, 2026-09-23): not
     Google's, so it never wears Google's heading. Each row carries its date. */
  grounded_heading_own: 'From Pexi’s own prices',
  grounded_own_note: 'Prices Pexi has recorded, each with the day it was seen. Not checked.',
  grounded_size_assumed: 'Size not known, so this compares at the size most stores listed.',
  /* Why there is no price line. Each one states what the evidence was, never
   * that Pexi does not know: the offers, the reviews and the description are
   * all still on screen above these sentences. D-113. (The single-price one
   * went on 2026-09-19: one price now draws a line, and says so below.) */
  grounded_no_line_none: 'No price that could be compared came back for this one.',
  grounded_no_line_size: 'No size given for this one, so the prices cannot be lined up.',
  grounded_line_one: 'Only one price found, so the middle is that price.',
  grounded_line_thin: (f) => `From ${f.n} prices, so the middle is rough.`,
  grounded_line_held: 'One price was too far from the others to place.',
  /* The two marks an offer can carry and still count in the middle (owner,
   * 2026-09-19: "it should just be marked as members only"). Both say a fact
   * about the offer, never a reading of its price. */
  grounded_mark_members: (f) => `Members only: ${f.name}`,
  grounded_mark_marketplace: (f) => `Marketplace seller: ${f.name}`,
  /* One store from two sources: Pexi's own recorded price for a store the web
   * search also quoted (server's `sameStoreAsGemini`). Both rows stay; this
   * says which one is Pexi's own and when it was seen, never which is right. */
  grounded_same_store_own: (f) => (f.date
    ? `${f.name}: Pexi’s own record for this store, seen ${f.date}. Not checked.`
    : `${f.name}: Pexi’s own record for this store. Not checked.`),
  cam_unchecked_answer: (f) => `Best match, not checked: ${f.label}`,

  /* ------------------------------------------------------- the price line
   * The zone words name the range the USER set. They are never Pexi's
   * reading of the price: "good", "fair", "high", "a deal", "over the usual"
   * and "under the usual" are all banned outside a real verdict. */
  priceline_label: 'Price line',
  priceline_zone_under: 'under your line',
  priceline_zone_middle: 'in the middle',
  priceline_zone_over: 'over your line',
  priceline_tick_middle: 'middle',
  priceline_caption: (f) => `Per ${f.unit}, ${f.n} prices found`,
  priceline_you_under: (f) => `your price, ${f.pct}% under the middle of ${f.n} prices`,
  priceline_you_middle: (f) => `your price, in the middle of ${f.n} prices`,
  priceline_you_over: (f) => `your price, ${f.pct}% over the middle of ${f.n} prices`,
  /* One price is a line too (2026-09-19), so these read "the one price found"
     where the plural forms above would say "1 prices". */
  priceline_caption_one: (f) => `Per ${f.unit}, one price found`,
  priceline_you_under_one: (f) => `your price, ${f.pct}% under the one price found`,
  priceline_you_middle_one: 'your price, in the middle of the one price found',
  priceline_you_over_one: (f) => `your price, ${f.pct}% over the one price found`,
  priceline_mark_members: 'members only',
  priceline_mark_marketplace: 'marketplace seller',
  priceline_merged: (f) => `${f.n} prices`,
  priceline_excluded: (f) => `${f.n} left out`,

  /* --------------------------------------------------------------- the setup */
  setup_title: 'Pick your Pexi',
  /* Was "One question, then the camera" until the two lines below were added
     on 2026-09-14. A kicker that promises one question over three is a small
     lie the user catches within four seconds of reading it. */
  setup_kicker: 'Two quick things, then the camera',
  setup_heading: 'Which Pexi do you want?',
  setup_promise: 'Changeable any time. The attitude changes the words and never the number.',
  setup_start: 'Start scanning',

  /* ------------------------------------------------- the user's two lines
   * The founder's ask, 2026-09-14: how far under is worth it, and how far
   * over is too much. Those are his words for the INTENT and they are not
   * the words on the screen, because "under the usual" and "over the usual"
   * are both on the grading-word ban list that test/refusal-swaps.test.mjs
   * keeps (hard rule 2, Competition Act s.74.01(1)(b)). So the question is
   * asked about the middle of what was found and about the user's own line,
   * which is what it actually is: a boundary the user sets, not Pexi's
   * reading of a price. Same reason the French says "sous le milieu" and
   * "au-dessus du milieu" rather than anything with "prix" next to it:
   * "au-dessus du prix" is on the list and "au-dessus" alone is not. */
  setup_lines_heading: 'Where are your two lines?',
  setup_lines_under_q: 'How far below the middle counts as under your line?',
  setup_lines_over_q: 'How far above the middle counts as over your line?',
  setup_lines_under_group: 'Your line below the middle',
  setup_lines_over_group: 'Your line above the middle',
  setup_lines_note: 'Ten and ten to start. Both changeable any time in Settings.',
  setup_lines_percent: (f) => `${f.n}%`,

  /* The three ranges (2026-09-19). His words for the ranges are good, bad and
     great, and they name boundaries the USER sets, so they are the user's own
     labels, not Pexi grading a price. Pexi's own answer words are unchanged. */
  ranges_heading: 'Set your price ranges',
  ranges_unit_q: 'Measure them in',
  ranges_unit_percent: 'Percentage (%)',
  ranges_unit_amount: 'Dollar Amount ($)',
  ranges_great_q: 'How far below the middle is a great price for you?',
  ranges_good_q: 'How far below the middle is a good price for you?',
  ranges_bad_q: 'How far above the middle is a bad price for you?',
  ranges_pct: (f) => `${f.n}%`,
  ranges_amt: (f) => `$${f.n}`,
  ranges_note: 'A starting range, until you change it. Changeable any time in Settings.',
  ranges_note_amount: 'Each amount is per item, against the middle price for the same size. Changeable any time in Settings.',
  ranges_note_amount_you: 'Each amount is per item, against the middle price for the same size.',
  ranges_row: 'Price ranges',
  ranges_summary: (f) => `Great ${f.great} · Good ${f.good} · Bad ${f.bad}`,
  you_plus_row: 'See Pexi Plus',
  you_plus_value: 'View plans',
  you_rules_h: 'Your deal rules',
  you_account_h: 'Your account',
  ref_heading: 'Invite friends',
  paywall_invite: 'Or invite a friend, and you both get free scans',
  ref_lead: (f) => `When a friend enters your code, you each get ${f.n} free scans.`,
  ref_code_row: 'Your code',
  ref_share_row: 'Share your code',
  ref_enter_row: 'Enter a friend’s code',
  ref_input_label: 'Friend’s code',
  ref_use: 'Use code',
  ref_credits: (f) => `Free scans from invites: ${f.n}`,
  ref_invited: (f) => (f.n === 1 ? '1 friend joined with your code' : `${f.n} friends joined with your code`),
  ref_share_text: (f) => `I check prices with Pexi. Enter my code ${f.code} in Settings and we both get ${f.n} free scans.`,
  ref_copied: 'Invite copied',
  ref_share_failed: 'Could not open sharing on this phone. Your code is above.',
  ref_ok: (f) => `Done. ${f.n} free scans added.`,
  ref_bad_code: 'A code is 6 letters and numbers.',
  ref_unknown_code: 'No code like that. Check it with your friend.',
  ref_own_code: 'That is your own code. Send it to a friend instead.',
  ref_already_used: 'This phone has already used a code.',
  ref_mutual: 'Your friend already used your code, so you cannot use theirs.',
  ref_offline: 'Could not reach Pexi. Try again when you are online.',

  /* --------------------------------------------------------------- the share */
  share_on_the_tag_caps: 'ON THE TAG',
  share_elsewhere_caps: 'ELSEWHERE',
  share_shin_says: 'Pexi says:',
  /* 2026-12-04, distribution plan APP-SPECS S4: the card and its text say what Pexi is, in the App Store's own name,
     so a stranger who sees a share can find it. Still no link (decisions.md "Share exports carry no download link"). */
  share_card_what: 'grocery price checker',
  share_text_sign: 'Checked with Pexi: Grocery Price Checker',
  share_on_the_tag: 'On the tag:',
  share_elsewhere: 'Elsewhere:',
  share_title: 'Share',
  share_one_price_one_seller: 'one price, one seller',
  share_post_it: 'Post it',
  share_save_image: 'Save the image',
  share_copy_text: 'Copy as text',
  share_card_failed: 'The card did not draw:',
  share_copied: 'Copied as text.',
  share_clipboard_blocked: 'The clipboard is blocked here, so the text is above.',
  share_rendering: 'Rendering…',
  share_saved_to_downloads: 'Saved to your downloads.',
  share_export_failed_text: 'The image would not export, and the text version is above:',
  share_export_failed: 'The image would not export here. The text version is above.',
  share_at_seller: (f) => `at ${f.seller}`,
  // The verdict sheet's own small words. Seen in English on a French sheet
  // 2026-09-14: "at Metro", "you" on the rail, "promotional", "$4.44 less".
  cam_at_seller: (f) => `at ${f.seller}`,
  cam_rail_you: 'you',
  cam_in_market: (f) => `${f.market}, ${f.sellers}`,
  cam_no_tag_typed: 'no tag typed',
  cam_less: (f) => `${f.amount} less`,
  kind_regular: 'regular',
  kind_promotional: 'promotional',
  kind_asking: 'asking',
  kind_sold: 'sold',
  kind_list: 'list price',
  share_range: (f) => `${f.low} to ${f.high}`,
  share_no_price_caps: 'No price',
  share_conf_high: 'Confident',
  share_card_alt: (f) => `Pexi card. ${f.word}. ${f.label}. On the tag ${f.asking}. Elsewhere ${f.elsewhere}.`,

  /* ----------------------------------------------------------- the watchlist */
  saved_title: 'Saved',
  saved_check_again: 'Check a new price',
  saved_no_usual: 'no usual price',
  saved_usual_is: (f) => `usually ${f.usual}`, // D-268 D20
  saved_at_the_usual: 'at the usual',
  saved_under_usual: 'under the usual',
  saved_over_usual: 'over the usual',
  saved_under_the_usual: 'under the usual',
  saved_comma_under_the_usual: ', under the usual',
  saved_remove_from: 'from saved',
  saved_the_seller: 'the seller you saved it at',
  saved_kicker_things: (f) => `${f.n} thing${f.n === '1' ? '' : 's'}`,

  /* ----------------------------------------------------------------- the you */
  you_title: 'Settings',
  /* The new-user walkthrough, screens/guide.js (Aurik, 2026-11-22). Four cards, once before the first camera, and
     again from You. The fourth carries what the early access banner said, so a new shopper is not told twice. */
  guide_title: 'How Pexi works',
  guide_skip: 'Skip',
  guide_next: 'Next',
  guide_back: 'Back',
  guide_start: 'Start scanning',
  guide_done: 'Done',
  guide_step: (f) => `Step ${f.n} of ${f.total}`,
  guide_1_title: 'Scan the barcode',
  guide_1_body: 'Point the camera at the barcode and press the barcode button. Pexi reads it in a second.',
  guide_2_title: 'Add the shelf price',
  guide_2_body: 'Type the price on the tag. Pexi checks it against what that product usually sells for.',
  guide_3_title: 'Get the verdict',
  guide_3_body: 'Great, good, reasonable or bad, with the going rate beside it. Save the ones you want to keep.',
  guide_words_1_title: 'Point and press',
  guide_words_1_body: 'Point at a barcode, a price tag or a package, then press Check price.',
  guide_words_4_title: 'Not what you meant?',
  guide_words_4_body: 'Fix the name on the answer and Pexi prices it again. No words to read? Type the name.',
  guide_4_title: 'Barcode won’t read?',
  guide_4_body: 'Type the product name instead. Pexi knows everyday groceries best, and more products arrive every week.',
  you_guide_row: 'How Pexi works',
  you_kicker: 'Settings and honesty',
  you_your_shin: 'Your Pexi',
  you_attitude_group: 'Pexi’s attitude',
  you_can_answer_h: 'What Pexi can actually answer',
  you_has_answered_h: 'What Pexi has actually answered',
  you_reading_scan_log: 'Reading the scan log…',
  you_settings: 'Settings',
  you_theme: 'Theme',
  you_theme_system: 'System',
  you_theme_light: 'Light',
  you_theme_dark: 'Dark',
  you_language: 'Language',
  you_language_caption: 'The interface and everything Pexi says. Prices and product names come from the catalogue and are shown as it holds them.',
  you_buzz: 'Haptics',
  you_buzz_caption: 'A light tap when you press something, and a short buzz when an answer lands. On by default.',
  /* The You screen's groups (2026-11-22). */
  you_prices_h: 'Prices',
  you_scanning_h: 'Scanning',
  you_look_h: 'Look and language',
  you_look_only_h: 'Look',
  you_activity_h: 'Your activity',
  you_help_h: 'Help',
  you_market: 'Market',
  you_market_unset: 'Not set',
  you_market_caption: 'Price verdicts are judged against typical prices in this market.',
  you_savings: 'Savings overview',
  /* The Savings Overview screen (his welcome screen 32). Total Saved and Monthly
     Goal Progress draw only from a measured figure; until one exists they are not
     drawn and nothing explains their absence (2026-10-10 audit row 32). */
  savings_title: 'Savings overview', // D-268 F30: as its You row says it
  savings_total: 'Total Saved',
  savings_goal: 'Monthly Goal Progress',
  savings_recent: 'Recently scanned',
  savings_amt: (f) => `$${f.n}`,
  savings_goal_of: (f) => `$${f.saved} of $${f.target}`,
  savings_recent_empty: 'Nothing scanned yet.',
  savings_unreadable: 'I could not read your scans.',
  you_ratings: 'Your ratings',
  you_ratings_rated: 'Verdicts you rated',
  you_ratings_none: 'None yet',
  you_thumbs_up: 'thumbs up',
  you_thumbs_down: 'thumbs down',
  // D-268 F31: the ratings row in plain words (was "0 thumbs up · 1 thumbs down").
  you_rated_right: (f) => `${f.n} looked right`,
  you_rated_wrong: (f) => `${f.n} looked wrong`,
  you_data_h: 'Privacy and data',
  you_no_meter: 'No scan limit.',
  /* 2026-11-21 (ops 7): a way to write to us from inside the app. */
  you_contact: 'Help and contact',
  you_contact_subject: 'Pexi help',
  you_contact_body_build: 'App version',
  you_delete_my_data: 'Delete my data',
  you_email: 'Email',
  you_delete_subject: 'Delete my Pexi data',
  you_delete_body_head: 'Delete everything Pexi has for this device',
  you_delete_body_device: 'Device id',
  you_report: 'Report a wrong price',
  you_report_fastest: 'Fastest fix',
  /* Two rows the shopper starts (review-prompt.js's header says why they are separate from the phone's prompt). */
  you_rate: 'Rate Pexi',
  /* 2026-12-04, distribution plan APP-SPECS S5: two new Settings sections, and the line a shopper sends a friend. The
     line is the shopper's own words to a friend, so it is in their voice, and says only what is true for everyone:
     Pexi checks a grocery price, and it is free to download. */
  you_scans_h: 'Your scans',
  /* A Saved row's date (watchlist.js). Was the English word written into the screen, so French read "saved il y a 0 min" (found 2026-12-04 by the French store screenshots). */
  wl_saved_on: (f) => `saved ${f.when}`,
  you_share_h: 'Share Pexi',
  you_tell_friend: 'Tell a friend about Pexi',
  tell_friend_title: 'Pexi: Grocery Price Checker',
  tell_friend_text: 'I use Pexi to check if a grocery price is actually good before I buy. It’s free on the App Store:',
  tell_friend_copied: 'Link copied. Paste it in a message to a friend.',
  tell_friend_failed: 'Sharing did not work on this phone. Search Pexi in the App Store.',
  /* The Developer row at the bottom of You: the switch for the screen tag badge
     (js/screen-tag-badge.js). Chrome for the owner, so no attitude variants. */
  dev_heading: 'Developer',
  dev_tags: 'Show screen tags',
  dev_tags_caption: 'A small tag such as a12 in the top corner of every screen, so a screen can be named in a message. Off for everyone else.',
  /* The pack read (2026-10-10, developer-only): the camera picture sent to Claude
     when no lookup knows a barcode. Costs money per picture, so off by default. */
  dev_pack_read: 'Send picture to Claude',
  dev_pack_read_caption: 'When no lookup knows a barcode, the camera picture goes to Claude to read the pack. Each picture costs money, so it is off for everyone else, and the server must also list this phone.',
  you_build: 'Server updated', // D-268 F31: the date is the server's start, not an app build
  you_build_note: '(when this server last started)',
  you_can_price: 'Products Pexi can price',
  you_row_can_answer: 'can answer',
  you_row_refuses: 'refuses',
  you_scans_named_row: 'Scans Pexi could name',
  you_kind_barcode: 'Barcode',
  you_kind_typed: 'Typed',
  you_kind_photo: 'Photo',
  you_corrections_row: 'Corrections per hundred named',
  you_week_two_row: 'Back in week two',
  you_week_two_none: 'nobody is two weeks old',
  you_yours_this_week: 'Yours this week',
  you_some_not_written: ', and some could not be written down',
  you_log_not_written: 'the log could not be written to on this phone',
  /** "12 scans" / "1 scan", already pluralised before it reaches voice.js. */
  you_scan_count: (f) => `${f.n} scan${f.n === '1' ? '' : 's'}`,
  you_named_suffix: (f) => `${f.n} named`,

  /* ----------------------------------------- Pexi's face, for a screen reader
   * The thirteen face states are drawn, so a sighted reader gets them for free
   * and a screen reader gets only this label. They live here rather than in
   * voice.js because a state name is a LABEL and not Pexi speaking: it does not
   * change with the attitude, and it must not, or a blind user would hear a
   * different product than a sighted one sees. Keys match `FACE_STATES` in
   * face-art.js exactly; `app/test/locale.test.mjs` asserts all thirteen are
   * present in both languages, so a fourteenth state fails a test here rather
   * than reaching a screen reader as a raw English id. */
  face_label: (f) => `Pexi: ${f.state}`,
  face_state_idle: 'waiting',
  face_state_thinking: 'thinking',
  face_state_asking: 'asking',
  face_state_good: 'good price',
  face_state_delighted: 'delighted',
  face_state_fair: 'fair price',
  face_state_walk: 'walk away',
  face_state_angry: 'angry',
  face_state_unknown: 'unsure',
  face_state_pleased: 'pleased',
  face_state_nudging: 'nudging',
  face_state_asleep: 'asleep',
  face_state_proud: 'proud',
};

const FR = {
  /* Le texte de l'accueil, dans son propre fichier (onboarding-strings.js). */
  ...ONB_FR,
  ...PW_FR,
  /* ------------------------------------------------------- coquille et menu */
  app_name: 'Pexi',
  offline_notice: 'Pas de connexion. Pexi en a besoin pour vérifier un prix.',
  nav_saved: 'Gardés',
  nav_you: 'Réglages',
  nav_progress: 'Progrès',
  prog_title: 'Progrès',
  prog_scans_week: 'cette semaine',
  prog_scans_total: (f) => `${f.n} au total`,
  prog_under_h: 'De moins que l’acheteur typique',
  prog_under_sub: (f) => (f.n === '1' ? 'sur 1 achat' : `sur ${f.n} achats`),
  prog_chart_h: 'Sous le prix typique, au fil du temps',
  prog_bar_label: (f) => `${f.span} : ${f.amount} de moins que l’acheteur typique, ${f.n === '1' ? '1 achat' : `${f.n} achats`}`,
  prog_bar_span: (f) => `${f.from} au ${f.to}`,
  prog_bar_h: 'Achats',
  prog_bar_clear: 'Tout voir',
  prog_range_30d: '30 jours',
  prog_range_6m: '6 mois',
  prog_range_all: 'Tout',
  prog_vs_less: (f) => `Tu as payé |${f.pct} % de moins| que l’acheteur typique.`,
  prog_vs_more: (f) => `Tu as payé |${f.pct} % de plus| que l’acheteur typique. Scanne avant d’acheter pour réduire l’écart.`,
  prog_vs_even: () => 'Tu as payé |à peu près pareil| que l’acheteur typique.',
  prog_vs_none: 'Marque un scan comme Acheté pour te comparer à l’acheteur typique.',
  prog_recent_h: 'Scans récents',
  prog_bought: 'Acheté',
  prog_mark_bought: (f) => `Acheté : ${f.name}`,
  prog_row_vs: (f) => `Toi : ${f.paid} · typique ${f.typical}`,
  prog_row_noprice: 'Aucun prix en tablette donné',
  prog_empty: 'Aucun scan encore. Ton premier scan s’affichera ici.',
  prog_all_scans: 'Tous les scans',
  prog_saved_items: 'Articles gardés',
  prog_fine: 'Le prix typique est l’estimation de Pexi de ce que paient la plupart des gens. Compté seulement sur les scans dont Pexi était sûr, pour les articles marqués Acheté.',
  nav_scan: 'Scanner quelque chose',
  nav_scan_word: 'Scanner',
  nav_back: 'Retour',
  nav_more: 'Plus',
  back_to_camera: 'Retour à la caméra',
  close: 'Fermer',
  try_again: 'Réessayer',
  open: 'Ouvrir',

  paywall_title: 'Pexi Plus',
  paywall_heading: 'Vérifie chaque prix de ton panier',
  paywall_sub: 'Obtiens 100 scans par semaine. Le forfait gratuit en compte 10.',
  paywall_buys: 'Vérifie chaque prix de ton panier avec Pexi Plus : 100 scans par semaine.',
  paywall_limit: (f) => `Les ${f.limit} scans gratuits de cette semaine sont utilisés.`,
  paywall_limit_bare: 'Les scans gratuits de cette semaine sont utilisés.',
  paywall_resets: (f) => `Ils reviennent ${f.when}.`,
  paywall_plans: 'Forfaits',
  paywall_monthly: 'Mensuel',
  paywall_yearly: 'Annuel',
  paywall_per_month: (f) => `${f.price} par mois`,
  paywall_per_year: (f) => `${f.price} par année`,
  paywall_yearly_save: (f) => `Économisez ${f.pct} % avec l’annuel plutôt que 12 paiements mensuels.`,
  paywall_subscribe: 'S’abonner',
  paywall_restore: 'Restaurer les achats',
  paywall_plan_monthly: 'Pexi Plus mensuel',
  paywall_plan_yearly: 'Pexi Plus annuel',
  paywall_renews: 'Le paiement est débité de ton identifiant Apple à la confirmation. L’abonnement se renouvelle automatiquement, sauf si tu l’annules au moins 24 heures avant la fin de la période en cours. Gère-le ou annule-le dans les réglages de ton identifiant Apple.',
  paywall_renews_android: 'Le paiement est débité de ton compte Google Play à la confirmation. L’abonnement se renouvelle automatiquement, sauf si tu l’annules au moins 24 heures avant la fin de la période en cours. Gère-le ou annule-le dans tes abonnements Google Play.',
  paywall_seller: 'Vendu par Jamin Xu (Pexi). Contact : usepexiapp@gmail.com. Les remboursements sont traités par Apple.',
  paywall_seller_android: 'Vendu par Jamin Xu (Pexi). Contact : usepexiapp@gmail.com. Les remboursements sont traités par Google Play.',
  paywall_seller_web: 'Vendu par Jamin Xu (Pexi). Contact : usepexiapp@gmail.com. Les remboursements sont traités par la boutique où tu as acheté.',
  paywall_terms: 'Conditions d’utilisation',
  paywall_privacy: 'Politique de confidentialité',
  paywall_close: 'Fermer',
  paywall_loading: 'Chargement des forfaits',
  paywall_failed: 'Les forfaits sont indisponibles pour le moment. Vérifie ta connexion et réessaie.',
  paywall_none: 'Les forfaits sont indisponibles pour le moment. Réessaie dans un instant.',
  paywall_in_app: 'Abonne-toi dans l’application',
  paywall_working: 'En attente de la boutique',
  paywall_done: 'Pexi Plus est actif. Tu as 100 scans par semaine.',
  paywall_restore_none: 'Aucun abonnement Pexi Plus trouvé pour ce compte de boutique.',
  paywall_buy_failed: 'L’achat n’a pas abouti.',
  paywall_paid_waiting: 'Ton achat est passé. Pexi Plus est en cours d’activation. S’il n’est pas actif dans quelques minutes, touche Restaurer les achats.',
  paywall_pending: 'Ton achat est en attente d’approbation. Pexi Plus s’activera dès qu’il sera approuvé.',
  paywall_step_free: 'Gratuit',
  paywall_step_free_d: '10 scans chaque semaine.',
  paywall_step_plus: 'Pexi Plus',
  paywall_step_plus_d: '100 scans chaque semaine, assez pour vérifier tout ton panier.',
  paywall_step_cancel: 'Annule quand tu veux',
  paywall_step_cancel_d: (f) => `Dans tes ${f.where}, au moins 24 heures avant le renouvellement.`,
  paywall_where_ios: 'réglages de l’identifiant Apple',
  paywall_where_android: 'abonnements Google Play',
  paywall_step_today: 'Aujourd’hui',
  paywall_step_today_trial: 'Pexi Plus commence : 100 scans chaque semaine.',
  paywall_step_before: (f) => `Jusqu’au ${f.date}`,
  paywall_step_before_d: (f) => `Annule dans tes ${f.where} et tu ne paies rien.`,
  paywall_step_charge: (f) => `${f.date} : début de la facturation`,
  paywall_step_charge_d: (f) => `Tu paies ${f.price}, sauf si tu annules au moins 24 heures avant.`,
  paywall_trial_heading: (f) => `Commence ton essai gratuit de ${f.days} jours`,
  paywall_trial_tab: (f) => `${f.days} jours gratuits`,
  paywall_no_payment_now: 'Aucun paiement maintenant',
  paywall_start_trial: (f) => `Commencer mon essai gratuit de ${f.days} jours`,
  you_manage_sub: 'Gérer ou annuler l’abonnement',
  you_scans_left: (f) => (Number(f.remaining) < 2 ? `${f.remaining} scan gratuit sur ${f.limit} restant cette semaine` : `${f.remaining} scans gratuits sur ${f.limit} restants cette semaine`),
  you_plus_on: 'Pexi Plus : 100 scans par semaine',
  you_plus_scans_left: (f) => (Number(f.remaining) < 2 ? `${f.remaining} scan Pexi Plus sur ${f.limit} restant cette semaine` : `${f.remaining} scans Pexi Plus sur ${f.limit} restants cette semaine`),
  scans_left_some: (f) => `${f.n} scan${f.n === '1' ? '' : 's'} gratuit${f.n === '1' ? '' : 's'} restant${f.n === '1' ? '' : 's'} cette semaine`,
  scans_left_none: 'Plus aucun scan gratuit cette semaine',
  scans_left_get_plus: 'Passer à Pexi Plus',
  meter_free_left: (f) => (Number(f.n) < 2 ? `${f.n} scan gratuit sur ${f.limit} restant` : `${f.n} scans gratuits sur ${f.limit} restants`),
  meter_none_left: 'Plus aucun scan gratuit cette semaine',
  meter_plus_left: (f) => `${f.n} scans Plus sur ${f.limit} restants`,
  meter_label: 'Scans restants cette semaine. Ouvre Pexi Plus',

  pm_heading: 'Correspondance de prix',
  outcome_q: 'Qu’as-tu fait ?',
  outcome_bought_elsewhere: 'Acheté ailleurs',
  outcome_price_matched: 'Obtenu une correspondance de prix',
  outcome_bought_here: 'Acheté ici',
  outcome_not_bought: 'Pas acheté',
  outcome_noted: 'Noté',
  remove: 'Retirer',
  restore: 'Restaurer',
  delete: 'Supprimer',
  clear: 'Effacer',
  skip: 'Passer',
  done: 'Terminé',
  on: 'Activé',
  off: 'Désactivé',
  unknown: 'inconnu',
  not_yet: 'pas encore',
  of: 'sur',

  /* ----------------------------------------------------------- le routeur */
  screen_error_title: 'Cet écran ne s’est pas ouvert.',
  screen_error_body: 'Une erreur l’a empêché de s’afficher. Reviens à la caméra pour repartir à zéro.',

  /* ----------------------------------------------------------- la caméra */
  cam_label: 'Caméra Pexi',
  cam_undo: 'Annuler',
  cam_why: 'Pourquoi',
  cam_correct_it: 'Corriger les résultats',
  cam_share: 'Partager',
  cam_keep_it: 'Garde le prix',
  cam_type_what_it_is: 'Écris ce que c’est',
  cam_tell_me_the_price: 'Donne-moi le prix',
  cam_just_the_price: 'Note juste le prix',
  cam_price_written_down: 'Prix noté',
  cam_no_name_for_it: 'Aucun nom pour ça',
  cam_shop: 'Magasin',
  cam_shop_choose: 'Choisir',
  cam_shop_none: 'Aucun magasin',
  cam_shop_usual: 'Habituel',
  cam_shop_looking: 'Recherche des magasins',
  cam_name_it: 'Nomme-le',
  pack_text_scan: 'Le lire sur l’emballage',
  words_reading: 'Lecture du texte…',
  words_price_for: (f) => `Prix pour ${f.unit}`,
  words_per_lb: 'Prix par livre',
  words_per_kg: 'Prix par kilo',
  words_per_100g: 'Prix pour 100 g',
  words_unclear: 'C’est quoi, au juste ?',
  words_dont_know: 'Je ne connais pas encore celui-là. Comment s’appelle-t-il ?',
  words_brand_unknown: 'Je ne connais pas cette marque. Voici ce que coûtent d’habitude les produits semblables.',
  saved_return_see: 'Voir mes articles gardés',
  try_one: 'Rien sous la main ? Vois un exemple',
  try_one_note: 'C’est un exemple, pas un vrai prix. Aucun scan utilisé.',
  try_one_done: 'Scanner pour vrai',
  miss_try_title: 'Essaie plutôt ça',
  miss_try_barcode: 'Le code-barres d’un carton de lait',
  miss_try_tag: 'Une étiquette de prix sur la tablette',
  miss_try_package: 'Le nom sur le devant d’une boîte',
  words_fix: 'Ce n’est pas ça ? Corrige le nom',
  words_fix_title: 'Corrige le nom ou le format',
  words_fix_failed: 'Je n’ai pas pu vérifier ce nom. Voici la dernière réponse.',
  cam_price_it: 'Vérifier le prix',
  cam_no_confident_match: 'Aucune correspondance sûre',
  cam_something_else: 'Autre chose',
  cam_keep_the_first_one: 'Garder la première',
  cam_going_rate: 'Prix courant',
  cam_percent_off: 'Pourcentage de rabais',
  cam_percent_off_suffix: '% rabais',
  cam_n_for: 'Multi-achat',
  cam_items_in_the_deal: 'Articles dans le rabais',
  cam_pad_after_pct: (f) => `${f.price} après ${f.pct} % de rabais`,
  cam_pad_each: (f) => `${f.price} chacun`,
  cam_mod_pct_range: (f) => `Entre un rabais de ${f.min} à ${f.max} %`,
  cam_mod_n_range: (f) => `Entre combien, de ${f.min} à ${f.max}`,
  cam_one_seller: '1 marchand',
  cam_comma_one_seller: ', un marchand',
  cam_that_item: 'cet article',
  cam_the_photo: 'la photo',
  cam_what_you_photographed: 'Ce que tu as photographié',
  cam_unlabelled_item: 'Article sans nom',
  cam_back_to_summary: 'Retour au sommaire',
  cam_show_more: 'Voir plus',
  cam_refused_word: 'Refusé',
  cam_refused_sentence: 'Refusé.',
  cam_gem_not_confident: 'Pas tout à fait sûr',
  cam_gem_median: (f) => `Prix médian : ${f.median} par ${f.unit}`,
  cam_gem_median_bare: (f) => `Prix médian : ${f.median}`,
  cam_gem_shelf: (f) => `Prix en tablette : ${f.label}`,
  cam_gem_answered_word: 'Répondu',
  answer_word_typical: 'Prix habituel',
  cam_gem_failed_word: 'Pas de réponse',
  /* `when` arrive deja construit par `ago()` ("il y a 3 h"), qui met la
     preposition devant la ou l'anglais la met derriere. La phrase ci-dessous
     n'ajoute que le verbe. */
  cam_gem_checked: (f) => `Vérifié ${f.when}`,
  cam_gem_checked_now: 'Vérifié à l’instant',
  gem_alt_heading: 'Autres choix',
  gem_alt_at: (f) => `chez ${f.store}`,
  gem_alt_kind_same_product: 'Le même produit, vendu ailleurs',
  gem_alt_kind_substitute: 'Un produit semblable',
  gem_alt_kind_used_copy: 'Un exemplaire d’occasion',
  gem_alt_kind_newer_model: 'Un modèle plus récent',
  gem_alt_kind_other: 'Une autre option',
  cam_standin_note: 'Ce prix demandé est un substitut déclaré, pas une étiquette que quelqu’un a lue.',

  /* LE CATALOGUE D'ABORD. Les montants arrivent deja formates (4,99 $) par
     lib/money.js. La ligne de provenance dit d'ou vient la fourchette, jamais
     ce que vaut le prix. */
  cat_range: (f) => `${f.low} à ${f.high}`,
  cat_range_unit: (f) => `${f.low} à ${f.high}, pour ${f.unit}`,
  cat_range_label: 'Fourchette de prix',
  cat_basis_shin: (f) => `D’après les prix de Pexi dans ${f.n} magasins`,
  cat_basis_shin_one: 'D’après les prix de Pexi dans 1 magasin',
  cat_basis_shin_bare: 'D’après les prix de Pexi',
  cat_basis_category: (f) => `D’après des produits semblables de la catégorie ${f.category}`,
  cat_basis_statcan: (f) => `D’après la moyenne de Statistique Canada pour ${f.place}, ${statcanMonth(f.month, 'fr-CA')}, ajustée aux prix courants en magasin`,
  cat_basis_statcan_sized: (f) => `D’après la moyenne de Statistique Canada pour ${f.place}, ${statcanMonth(f.month, 'fr-CA')}, pour ${f.product}, ajustée aux prix courants en magasin`,
  cat_basis_statcan_bare: 'D’après la moyenne de Statistique Canada, ajustée aux prix courants en magasin',
  cat_basis_category_bare: 'D’après des produits semblables',
  cat_basis_cross_border: 'D’après les prix de cet article de l’autre côté de la frontière',
  cat_basis_ai: 'Estimé par l’IA',
  cat_basis_broad: 'D’après les prix d’articles semblables',
  range_word_broad: 'Une estimation',
  range_word_ai: 'Estimé par l’IA',
  range_word_estimate: 'Une estimation',
  range_word_own: 'D’après les prix de Pexi',
  cat_no_range: 'Pexi n’a pas encore de fourchette de prix pour ce produit.',
  cat_no_range_later: 'Pexi n’a pas encore de fourchette de prix pour ce produit. Scanne-le de nouveau plus tard.',
  cat_too_thin: 'L’estimation de Pexi est trop mince pour juger ce prix.',
  cat_pool_note: 'Prix de produits semblables. Ils sont trop éloignés les uns des autres pour estimer celui-ci.',
  cat_not_found: 'Ce code-barres n’est pas encore dans le catalogue de Pexi.',
  cat_named_by_off: 'Nommé par Open Food Facts',
  cat_named_by_ai: 'Nom lu sur l’emballage par l’IA',
  cat_type_name: 'Tape le nom du produit',
  cat_unknown_ask_name: 'Pexi ne connaît pas encore ce code-barres. Comment s’appelle le produit ?',
  cat_unknown_one: 'Pexi ne connaît pas encore celui-là',
  cat_type_the_name: 'Tape le nom',
  pad_skip_price: 'Sans prix',
  pad_tag_use: (f) => `Prendre ${f.price} de l’étiquette`,
  pad_tag_look: 'Ou vise l’étiquette de prix',
  pad_save_price: 'Enregistrer le prix',
  held_checking: 'On vérifie le prix habituel',
  held_good_at: (f) => `Bon à ${f.price} ou moins`,
  held_good_rough: (f) => `Estimation : bon à ${f.price} ou moins`,
  held_usual_range: (f) => `D’habitude de ${f.low} à ${f.high}`,
  held_usual: (f) => `D’habitude ${f.price}`,
  held_none: 'Pas encore de prix habituel. Ajoute celui que tu vois',
  pad_no_price_yet: 'Pas encore de prix ici : ajoute le prix affiché et Pexi le saura la prochaine fois',
  note_price_saved: 'Prix gardé pour le prochain acheteur',
  note_prices_added: (f) => `Tu as ajouté ${f.n} prix`,
  note_strongest: 'Pexi excelle avec les produits emballés. Essaie une boîte ou une conserve.',
  note_first_tip_words: 'Vise un code-barres, une étiquette de prix ou un emballage. Pexi excelle avec les produits emballés.',
  note_first_tip: 'Fonctionne mieux sur les produits emballés chez Loblaws, No Frills, Metro, Walmart et Save-On-Foods',
  ea_title: 'Fait pour ton épicerie de tous les jours',
  ea_body: 'Pexi connaît surtout l’épicerie de tous les jours, avec de nouveaux prix chaque semaine et d’autres produits qui s’en viennent.',
  ea_ok: 'Compris',
  cam_standin_tag: 'substitut',
  update_title: 'Mets Pexi à jour',
  update_body: 'Cette version est trop ancienne et ne peut plus vérifier les prix. Mets Pexi à jour dans l’App Store, puis rouvre-le.',
  update_link: 'Mettre Pexi à jour',
  cam_typed_pick_which: (f) => `Lequel est « ${f.query} » ?`,
  cam_typed_pick_more: 'Voir plus de résultats',
  cam_typed_pick_none: 'Aucun de ceux-ci',
  cam_typed_pick_none_meta: 'Chercher avec les mots tapés',
  tm_heading: 'Est-ce l’un de ceux-ci ?',
  tm_label: 'Produits qui correspondent au texte de l’emballage',
  tm_none: 'Rien dans le catalogue de Pexi ne correspond encore à ce texte.',
  tm_dev_label: 'Texte lu sur l’emballage (développement)',

  /* LA COURBE DU VERDICT. Les quatre mots de zone sont les siens. Le prix
     habituel est toujours dit estimation de Pexi. Jamais « économisé ». */
  vd_estimate: 'Estimation de Pexi',
  agree_button: 'Accepter et continuer',
  legal_title: 'Conditions, confidentialité et données',
  /* 2026-11-26 : la ligne au-dessus d’Accepter couvre les recherches écrites vers Claude; Aider à améliorer Pexi est coché d’avance; les deux sont dans les réglages. */
  agree_ai_line: 'Les mots que tu écris ou scannes sont envoyés à Claude, d’Anthropic, pour estimer les prix. Les images, jamais.',
  /* 2026-12-22 : l’écran suit la feuille Conditions générales d’Apple. */
  agree_important: 'Important',
  agree_index_label: 'Parties de ce document',
  agree_full_document: 'Le document complet',
  agree_disagree: 'Refuser',
  agree_disagree_note: 'Tu peux utiliser Pexi seulement après avoir accepté. Lis d’abord la partie que tu veux, puis décide.',
  improve_title: 'Aider à améliorer Pexi',
  improve_body: 'Laisse Pexi apprendre de la façon dont tu utilises l’app, par exemple les écrans que tu ouvres, pour l’améliorer. Pexi fonctionne de la même façon dans les deux cas.',
  improve_change: 'Décoche-le, ou désactive-le plus tard dans les réglages, en tout temps.',
  you_ai_text_title: 'Mots vers Claude',
  you_ai_text_caption: 'Les mots que tu écris, ou scannes sur un emballage ou une étiquette, vont à l’IA Claude d’Anthropic pour nommer le produit et estimer son prix. Les images, jamais. Désactivé, Pexi répond aux codes-barres et aux noms écrits avec ses propres prix.',
  vd_zone_great: 'Excellent prix',
  vd_zone_good: 'Bon prix',
  vd_zone_reasonable: 'Prix correct',
  vd_zone_bad: 'Trop cher',
  vd_hero_great: 'Excellent prix\u00a0!',
  vd_hero_good: 'Bon prix\u00a0!',
  vd_hero_reasonable: 'Prix correct',
  vd_hero_bad: 'Trop cher\u00a0!',
  vd_hero_none: 'Prix à viser',
  vd_pay_less: (f) => `Tu paies ${f.amount} de moins${f.end} que d’habitude.`,
  vd_pay_more: (f) => `Tu paies ${f.amount} de plus${f.end} que d’habitude.`,
  vd_try_less: (f) => `Tu paierais ${f.amount} de moins${f.end} que d’habitude.`,
  vd_try_more: (f) => `Tu paierais ${f.amount} de plus${f.end} que d’habitude.`,
  vd_pay_same: 'Pile au prix habituel.',
  vd_aim: (f) => `Vise ${f.amount}${f.end} ou moins.`,
  vd_per_lb_short: ' la livre',
  vd_you: 'Toi',
  vd_goal: 'Cible',
  vd_low: 'Bas',
  vd_typical_word: 'Habituel',
  vd_high: 'Haut',
  vd_try_price: 'Essayer un autre prix',
  vd_use_price: (f) => `Prendre ${f.price}`,
  vd_try_cancel: 'Revenir à ton prix',
  vd_mark_bought: 'Marquer acheté',
  vd_scan_next: 'Scanner le suivant',
  vd_add_price: 'Ajouter le prix',
  vd_change_price: 'Changer le prix',
  vd_compare_stores: (f) => `Comparer ${f.n} magasins`,
  vd_about_answer: 'D’où vient ce prix',
  vd_save: 'Garder',
  vd_saved: 'Gardé',
  vd_where_under: (f) => `${f.pct} % sous le prix habituel`,
  vd_where_over: (f) => `${f.pct} % au-dessus du prix habituel`,
  vd_where_under_amt: (f) => `${f.amount} sous le prix habituel`,
  vd_where_over_amt: (f) => `${f.amount} au-dessus du prix habituel`,
  vd_where_about: 'à peu près le prix habituel',
  vd_off: (f) => `${f.where}, estimation de Pexi ${f.centre}`,
  vd_off_labelled: (f) => `${f.where} (${f.centre})`,
  vd_typical: (f) => `Prix habituel, estimation de Pexi : ${f.centre}`,
  vd_typical_in: (f) => `Prix habituel ${f.where}, estimation de Pexi : ${f.centre}`,
  vd_on_tag: 'Sur l’étiquette',
  vd_on_tag_per_lb: 'Sur l’étiquette, la livre',
  vd_amount_group: 'Unité',
  vd_amount_less: 'Moins',
  vd_amount_more: 'Plus',
  vd_amount_total: (f) => `Total pour ${f.amount}`,
  vd_unit_lb: 'lb',
  vd_unit_kg: 'kg',
  vd_band_alt: (f) => `L’estimation de Pexi pour 8 prix sur 10, de ${f.low} à ${f.high}.`,
  vd_conf_high: 'Très sûr',
  vd_conf_medium: 'Assez sûr',
  vd_conf_low: 'Pas tout à fait sûr',
  vd_why_own_count: (f) => (Number(f.n) === 1 ? '1 prix trouvé, combiné avec sa catégorie' : `${f.n} prix trouvés, combinés avec sa catégorie`),
  vd_prov_own_prices: (f) => `${f.prices} prix de ${f.shops} ${Number(f.shops) === 1 ? 'magasin' : 'magasins'}${f.ago ? `, le plus récent ${f.ago}` : ''}`,
  vd_prov_cross_border: 'Les prix de cet article de l’autre côté de la frontière, convertis',
  vd_prov_other_size: 'Même produit, autre format, mis à l’échelle',
  vd_prov_leaf_category: 'Habituel pour sa catégorie',
  vd_prov_parent_category: 'Habituel pour sa catégorie plus large',
  vd_prov_brand_markup: 'La marge habituelle de la marque sur sa catégorie',
  vd_prov_claude_typical: 'L’estimation de Pexi par l’IA pour ce produit',
  vd_prov_category_prior: 'Une estimation approximative pour sa catégorie',
  vd_prov_department_prior: 'Une estimation approximative selon son rayon',
  vd_prov_national_average: 'La moyenne de Statistique Canada, ajustée aux prix courants en magasin',
  vd_prov_global_prior: 'Une estimation approximative selon tous les prix de Pexi',
  vd_today: 'aujourd’hui',
  vd_days_ago: (f) => `il y a ${f.n} ${Number(f.n) === 1 ? 'jour' : 'jours'}`,
  vd_size_unknown: 'Format non indiqué',
  vd_sale_note: 'Les prix en solde ne sont pas dans l’estimation.',
  vd_range: (f) => `${f.low} à ${f.high}`,
  vd_based_on_sellers: (f) => `Selon ${Number(f.n).toLocaleString('fr-CA')} ${Number(f.n) === 1 ? 'marchand' : 'marchands'}`,
  vd_based_on_items: (f) => `Selon ${Number(f.n).toLocaleString('fr-CA')} ${Number(f.n) === 1 ? 'produit semblable' : 'produits semblables'}`,
  vd_tell_price: 'Entrer le prix affiché',
  vd_why_own_prices: 'peu de prix pour ce produit',
  vd_why_cross_border: 'd’après les prix de cet article de l’autre côté de la frontière',
  vd_why_other_size: 'calculé d’après un autre format de ce produit',
  vd_why_leaf_category: 'd’après des produits semblables, pas celui-ci',
  vd_why_parent_category: 'd’après un large groupe de produits',
  vd_why_brand_markup: 'd’après la marge habituelle de la marque',
  vd_why_claude_typical: 'une estimation par l’IA pour ce produit',
  vd_why_category_prior: 'une estimation approximative pour sa catégorie',
  vd_why_department_prior: 'une estimation approximative selon son rayon',
  vd_why_national_average: 'la moyenne de Statistique Canada, pas les prix de ce produit',
  vd_why_global_prior: 'une estimation approximative, peu de données',
  vd_why_default: 'peu de prix pour ce produit',
  vd_report_word: 'Ton signalement',
  vd_suspect: (f) => `Voulais-tu dire ${f.price} ?`,
  vd_multiple: (f) => `${f.m} fois le prix habituel`,
  vd_band: (f) => `En général de ${f.low} à ${f.high}`,
  vd_alt_marked: (f) => `${f.verdict}. Ton prix, ${f.asking}, est ${f.where}. Pexi estime le prix habituel à ${f.centre}, avec 8 prix sur 10 entre ${f.low} et ${f.high}.`,
  vd_alt_bare: (f) => `Pexi estime le prix habituel à ${f.centre}, avec 8 prix sur 10 entre ${f.low} et ${f.high}.`,
  vd_sale: 'Solde',
  vd_old: 'Ancien',
  vd_price_label: 'Prix sur l’étiquette',
  vd_place: 'Placer',
  vd_dots_heading: 'Prix vus par Pexi',
  vd_basis: (f) => `Estimation de Pexi, d’après ${f.from}${f.n ? ` (${f.n} prix)` : ''}`,
  vd_basis_blend: (f) => `L’estimation de Pexi combine les prix de ce produit${f.n ? ` dans ${f.n} magasin${f.n === '1' ? '' : 's'}` : ''} avec sa catégorie.`,
  vd_basis_own_prices: 'les prix de ce produit',
  vd_basis_cross_border: 'les prix de cet article de l’autre côté de la frontière',
  vd_basis_other_size: 'le même produit dans un autre format',
  vd_basis_leaf_category: 'des produits semblables',
  vd_basis_parent_category: 'des produits d’une catégorie plus large',
  vd_basis_brand_markup: 'la marge habituelle de la marque',
  vd_basis_claude_typical: 'une estimation par l’IA',
  vd_basis_ai_line: 'Estimé par l’IA',
  vd_basis_category_prior: 'sa catégorie',
  vd_basis_department_prior: 'les produits du même rayon',
  vd_basis_national_average: 'la moyenne de Statistique Canada',
  vd_basis_global_prior: 'tous les prix de Pexi',
  vd_bigger_pack: (f) => `Un plus grand format${f.quantity ? `, ${f.quantity}` : ''}${f.store ? ` chez ${f.store}` : ''}, revient à ${f.price} ${f.unit}.`,
  vd_unit_per_100_g: 'les 100 g',
  vd_unit_per_100_ml: 'les 100 ml',
  vd_unit_each: 'l’unité',
  vd_unit_per_kg: 'le kg',
  vd_note_size_assumed: 'Format supposé',
  vd_note_other_region: 'Prix d’une autre région',
  vd_note_old_prices: 'Certains prix sont anciens',
  vd_note_identity_conflict: 'Le magasin et le catalogue ne s’entendent pas sur ce produit',
  vd_note_claude_estimate: 'Estimé par l’IA',
  vd_note_few_prices: 'Peu de prix derrière ce résultat',

  /* --------------------------------------------- les anneaux de substitution
   *
   * Meme partage qu'en anglais: une substitution de la meme sorte, et une
   * substitution d'une categorie au-dessus, qui doit se declarer comme plus
   * large. L'espace insecable avant le deux-points suit face_label. */
  cam_swap_same: 'Même sorte de chose',
  cam_swap_same_in: (f) => `Même sorte de chose : ${f.tag}`,
  cam_swap_looser: 'Substitution plus large : une catégorie au-dessus',
  cam_swap_looser_in: (f) => `Substitution plus large : une catégorie au-dessus, dans ${f.tag}`,
  cam_swap_all_looser: 'Rien de moins cher sur cette tablette-là. Ceux-ci viennent d’une catégorie au-dessus, donc ce n’est pas tout à fait la même sorte de chose.',
  /* Les deux mêmes lignes, pour une feuille sans comparaison dessus. Voir la
     version anglaise: une référence dit sur quoi elle s’appuie sans donner de
     note. */
  cam_similar_priced: 'Des choses semblables qui ont un prix',
  cam_swap_all_looser_ref: 'Rien sur cette tablette-là. Ceux-ci viennent d’une catégorie au-dessus, donc ce n’est pas tout à fait la même sorte de chose.',
  cam_what_is_it: 'C’est quoi ? (facultatif)',
  cam_what_is_it_hint: 'Kraft Dinner, 225 g',
  cam_standins_caption: 'Des substituts, le temps que la caméra puisse lire l’article',
  cam_list_failed: 'La liste n’a pas pu être chargée pour l’instant.',
  cam_verdict_right_q: 'Ce verdict était-il juste ?',
  cam_looks_right: 'Ça a l’air juste',
  cam_looks_wrong: 'Ça a l’air faux',
  conf_no_price: 'Aucun prix à comparer',
  conf_sellers: (f) => `${f.n} marchand${f.n === '1' ? '' : 's'}`,
  conf_certain: (f) => `Très sûr · ${f.sellers}`,
  conf_sure: (f) => `Assez sûr · ${f.sellers}`,
  conf_thin: (f) => `Peu de données · ${f.sellers}`,
  cam_rate_single: (f) => `${f.price}${f.market ? ` ${f.market}` : ''}, un marchand`,
  cam_rate_range: (f) => `${f.low} à ${f.high}${f.market ? ` ${f.market}` : ''}`,
  cam_rate_to: (f) => `${f.low} à ${f.high}`,
  cam_seller_count: (f) => `${f.n} marchand${f.n === '1' ? '' : 's'}`,
  cam_rail_alt: (f) => `Les prix trouvés vont de ${f.low} à ${f.high}. Devant toi, c'est ${f.asking}.`,
  cam_delete_last_digit: 'Effacer le dernier chiffre',
  cam_decimal_point: 'Virgule',
  cam_price_modifiers: 'Modificateurs de prix',
  cam_cancel_scan: 'Annuler et revenir au viseur',
  cam_brand_model_placeholder: 'Nom du produit…',
  cam_search: 'Chercher',
  cam_torch: 'Flash',
  cam_this: 'ça',
  cam_shutter: 'Prendre une photo',
  cam_close: 'Fermer la caméra',
  cam_find: 'Trouver un produit',
  cam_mode_manual: 'Recherche manuelle',
  cam_alt_group: 'Que veux-tu de ce scan ?',
  cam_alt_validation: 'Est-ce un bon prix ?',
  cam_alt_switching: 'Trouve-moi mieux',
  cam_hist_heading: 'Tes prix précédents',
  cam_hist_alt: (f) => `Tes ${f.n} derniers prix pour cet article, du plus ancien au plus récent.`,
  cam_scan_barcode: 'Vérifier le prix',
  cam_scan_text: 'Lire le texte',
  cam_scan_the_barcode: 'Scanner le code-barres',
  cam_scan_the_package: 'Viser l’emballage',
  you_torch_group: 'Flash',
  you_torch_auto: 'Auto',
  you_torch_off: 'Éteint',
  you_torch_level: 'Allumer sous cette luminosité',
  you_torch_hint: "Un réglage plus bas attend qu'il fasse plus sombre. Il part du niveau que Pexi utilise.",
  you_torch_off_hint: "Le flash reste éteint, et la caméra dit quand il fait trop sombre pour lire.",


  /* ---------------------------------------------------------- les permissions */
  perm_title: 'Autorisations',
  perm_kicker: 'Avant ton premier scan',

  /* ----------------------------------------------------------- la correction */
  correct_kicker: 'Apprends à Pexi',
  correct_title: 'Signaler un prix erroné',
  correct_which_shop: 'Quel magasin ?',
  correct_on_sale: 'En solde',
  correct_save_it: 'Envoyer',
  correct_not_now: 'Pas maintenant',
  correct_pick_h: 'Pour quel produit est ce prix ?',
  correct_pick_or_scan: 'Ce n’est aucun de ceux-là ? Scanne plutôt son code-barres.',
  correct_pick_none: 'Un prix a besoin d’un produit. Scanne d’abord le produit, puis touche Corriger les résultats sur sa réponse.',
  correct_pick_camera: 'Scanner un produit',
  correct_price_typed: 'Prix tapé jusqu’ici',
  correct_shop_placeholder: 'Metro, Maxi, une annonce…',


  /* ----------------------------------------------------------- le marché */
  market_title: 'Où magasines-tu ?',
  market_kicker: 'Là où les prix sont comparés',
  market_caption: 'Envoyé avec chaque scan, pour comparer les prix au bon endroit. Rien n’est converti d’une devise à l’autre.',
  market_search: 'Chercher un pays',
  market_none: 'Aucun pays ne correspond.',
  market_region_kicker: 'Région, si ça compte',
  market_region_none: 'Non choisie',
  market_region_caption: 'Facultatif. Les prix peuvent différer entre provinces et États. Sans choix, la région reste inconnue.',
  country_ca: 'Canada',
  country_us: 'États-Unis',
  country_gb: 'Royaume-Uni',
  country_ca_in: 'au Canada',
  country_us_in: 'aux États-Unis',
  country_gb_in: 'au Royaume-Uni',

  /* ----------------------------------------------------------- les scans passés */
  past_scans: 'Scans passés',
  past_scans_unknown_item: 'Article inconnu',
  past_scans_no_price: 'aucun prix donné',
  past_scans_remove_of: 'Retirer le scan de',
  past_scans_that_one: 'celui-là',
  past_scans_search: 'Chercher dans les scans passés',
  past_scans_no_match: 'Aucun scan passé ne correspond.',

  /* ----------------------------------------------------------- les retirés */
  removed_title: 'Retirés récemment',
  removed_toast: 'Retiré',
  removed_unknown_item: 'Article inconnu',
  removed_label: 'Retiré',
  removed_from_list: 'des retirés récemment',
  removed_tap_again: 'Touche encore, parti pour de bon',
  removed_press_again: 'Appuie encore pour supprimer',
  removed_for_good: 'pour de bon',
  removed_days_left: (f) => `${f.n} jour${f.n === '1' ? '' : 's'} restant${f.n === '1' ? '' : 's'}`,

  /* --------------------------------------- la section trouvée par Google
   * Tout ce qui suit s'affiche A COTE du bloc de Google, jamais dedans. Voir
   * l'en-tete de grounded.js: les conditions de l'API Gemini interdisent
   * d'intercaler notre contenu dans un resultat ancre, et la structure du DOM
   * est la reponse a cette phrase.
   *
   * Le bloc lui-meme n'est PAS traduit ici: le serveur demande a Gemini la
   * langue du lecteur, donc il arrive deja en francais. Le retraduire apres
   * coup serait le "modifier". */
  grounded_heading: 'Trouvé par Google',
  grounded_no_link: (f) => `Pas de lien pour celui-ci : ${f.name}`,
  grounded_unchecked: 'Trouvé par une recherche web. Pas vérifié par Pexi.',
  grounded_heading_own: 'Selon les prix de Pexi',
  grounded_own_note: 'Prix que Pexi a notés, chacun avec le jour où il a été vu. Pas vérifiés.',
  grounded_size_assumed: 'Format inconnu, donc la comparaison se fait au format que la plupart des magasins affichent.',
  grounded_no_line_none: 'Aucun prix comparable trouvé pour celui-ci.',
  grounded_no_line_size: 'Aucun format donné pour celui-ci, donc les prix ne peuvent pas être alignés.',
  grounded_line_one: 'Un seul prix trouvé, donc le milieu est ce prix.',
  grounded_line_thin: (f) => `À partir de ${f.n} prix, donc le milieu est approximatif.`,
  grounded_line_held: 'Un prix était trop éloigné des autres pour être placé.',
  grounded_mark_members: (f) => `Réservé aux membres : ${f.name}`,
  grounded_mark_marketplace: (f) => `Vendeur de la place de marché : ${f.name}`,
  grounded_same_store_own: (f) => (f.date
    ? `${f.name} : relevé de Pexi pour ce magasin, vu le ${f.date}. Pas vérifié.`
    : `${f.name} : relevé de Pexi pour ce magasin. Pas vérifié.`),
  cam_unchecked_answer: (f) => `Meilleure correspondance, pas vérifiée : ${f.label}`,

  /* ------------------------------------------------------- la ligne des prix
   * Les mots des zones nomment la limite que l'UTILISATEUR a fixee. Jamais
   * l'avis de Pexi sur le prix: "cher", "bon prix", "aubaine", "rabais",
   * "salé", "élevé", "vol", "au-dessus du prix" et "en dessous du prix" sont
   * tous interdits hors d'un vrai verdict. D'ou "sous le milieu" et
   * "au-dessus du milieu": "au-dessus" seul n'est pas sur la liste, c'est
   * "au-dessus du prix" qui l'est. */
  priceline_label: 'Ligne des prix',
  priceline_zone_under: 'sous ta limite',
  priceline_zone_middle: 'au milieu',
  priceline_zone_over: 'au-dessus de ta limite',
  priceline_tick_middle: 'milieu',
  priceline_caption: (f) => `Par ${f.unit}, ${f.n} prix trouvés`,
  priceline_you_under: (f) => `ton prix, ${f.pct} % sous le milieu de ${f.n} prix`,
  priceline_you_middle: (f) => `ton prix, au milieu de ${f.n} prix`,
  priceline_you_over: (f) => `ton prix, ${f.pct} % au-dessus du milieu de ${f.n} prix`,
  priceline_caption_one: (f) => `Par ${f.unit}, un seul prix trouvé`,
  priceline_you_under_one: (f) => `ton prix, ${f.pct} % de moins que le seul prix trouvé`,
  priceline_you_middle_one: 'ton prix, au milieu du seul prix trouvé',
  priceline_you_over_one: (f) => `ton prix, ${f.pct} % de plus que le seul prix trouvé`,
  priceline_mark_members: 'réservé aux membres',
  priceline_mark_marketplace: 'vendeur de la place de marché',
  priceline_merged: (f) => `${f.n} prix`,
  priceline_excluded: (f) => `${f.n} écartés`,

  /* ----------------------------------------------------------- la mise en route */
  setup_title: 'Choisis ton Pexi',
  setup_kicker: 'Deux petites choses, puis la caméra',
  setup_heading: 'Quel Pexi veux-tu ?',
  setup_promise: 'Modifiable n’importe quand. L’attitude change les mots et jamais le chiffre.',
  setup_start: 'Commencer à scanner',

  /* ------------------------------------------------- les deux limites de l'utilisateur */
  setup_lines_heading: 'Où sont tes deux limites ?',
  setup_lines_under_q: 'Combien sous le milieu compte comme sous ta limite ?',
  setup_lines_over_q: 'Combien au-dessus du milieu compte comme au-dessus de ta limite ?',
  setup_lines_under_group: 'Ta limite sous le milieu',
  setup_lines_over_group: 'Ta limite au-dessus du milieu',
  setup_lines_note: 'Dix et dix pour commencer. Les deux se changent n’importe quand dans Réglages.',
  ranges_heading: 'Fixe tes fourchettes de prix',
  ranges_unit_q: 'Les mesurer en',
  ranges_unit_percent: 'Pourcentage (%)',
  ranges_unit_amount: 'Montant en dollars ($)',
  ranges_great_q: 'Combien sous le milieu est un excellent prix pour toi ?',
  ranges_good_q: 'Combien sous le milieu est un prix intéressant pour toi ?',
  ranges_bad_q: 'Combien au-dessus du milieu est un mauvais prix pour toi ?',
  ranges_pct: (f) => `${f.n} %`,
  ranges_amt: (f) => `${f.n} $`,
  ranges_note: 'Une fourchette de départ, jusqu’à ce que tu la changes. Modifiable n’importe quand dans Réglages.',
  ranges_note_amount: 'Chaque montant est par article, comparé au prix du milieu pour le même format. Modifiable n’importe quand dans Réglages.',
  ranges_note_amount_you: 'Chaque montant est par article, comparé au prix du milieu pour le même format.',
  ranges_row: 'Fourchettes de prix',
  ranges_summary: (f) => `Excellent ${f.great} · Intéressant ${f.good} · Mauvais ${f.bad}`,
  you_plus_row: 'Voir Pexi Plus',
  you_plus_value: 'Voir les forfaits',
  you_rules_h: 'Tes règles de prix',
  you_account_h: 'Ton compte',
  ref_heading: 'Inviter des amis',
  paywall_invite: 'Ou invite un ami : chacun reçoit des scans gratuits',
  ref_lead: (f) => `Quand un ami entre ton code, on reçoit chacun ${f.n} scans gratuits.`,
  ref_code_row: 'Ton code',
  ref_share_row: 'Partager ton code',
  ref_enter_row: 'Entrer le code d’un ami',
  ref_input_label: 'Code de l’ami',
  ref_use: 'Utiliser le code',
  ref_credits: (f) => `Scans gratuits grâce aux invitations : ${f.n}`,
  ref_invited: (f) => (f.n === 1 ? '1 ami a rejoint avec ton code' : `${f.n} amis ont rejoint avec ton code`),
  ref_share_text: (f) => `Je vérifie les prix avec Pexi. Entre mon code ${f.code} dans Réglages et on reçoit chacun ${f.n} scans gratuits.`,
  ref_copied: 'Invitation copiée',
  ref_share_failed: 'Impossible d’ouvrir le partage sur ce téléphone. Ton code est ci-dessus.',
  ref_ok: (f) => `C’est fait. ${f.n} scans gratuits ajoutés.`,
  ref_bad_code: 'Un code a 6 lettres et chiffres.',
  ref_unknown_code: 'Aucun code de ce genre. Vérifie-le avec ton ami.',
  ref_own_code: 'C’est ton propre code. Envoie-le plutôt à un ami.',
  ref_already_used: 'Ce téléphone a déjà utilisé un code.',
  ref_mutual: 'Ton ami a déjà utilisé ton code, tu ne peux donc pas utiliser le sien.',
  ref_offline: 'Impossible de joindre Pexi. Réessaie une fois en ligne.',
  setup_lines_percent: (f) => `${f.n} %`,

  /* ----------------------------------------------------------- le partage */
  share_on_the_tag_caps: 'SUR L’ÉTIQUETTE',
  share_elsewhere_caps: 'AILLEURS',
  share_shin_says: 'Pexi dit :',
  share_card_what: 'prix d’épicerie vérifiés',
  share_text_sign: 'Vérifié avec Pexi : Prix d’épicerie',
  share_on_the_tag: 'Sur l’étiquette :',
  share_elsewhere: 'Ailleurs :',
  share_title: 'Partager',
  share_one_price_one_seller: 'un prix, un marchand',
  share_post_it: 'Publie-le',
  share_save_image: 'Enregistrer l’image',
  share_copy_text: 'Copier en texte',
  share_card_failed: 'La carte ne s’est pas dessinée :',
  share_copied: 'Copié en texte.',
  share_clipboard_blocked: 'Le presse-papiers est bloqué ici, alors le texte est au-dessus.',
  share_rendering: 'Dessin en cours…',
  share_saved_to_downloads: 'Enregistré dans tes téléchargements.',
  share_export_failed_text: 'L’image n’a pas pu être exportée, et la version texte est au-dessus :',
  share_export_failed: 'L’image n’a pas pu être exportée ici. La version texte est au-dessus.',
  share_at_seller: (f) => `chez ${f.seller}`,
  cam_at_seller: (f) => `chez ${f.seller}`,
  cam_rail_you: 'toi',
  cam_in_market: (f) => `${f.market}, ${f.sellers}`,
  // "Aucun prix entré" et non "aucune étiquette écrite": personne n'écrit une
  // étiquette, elle est déjà sur la tablette. Ce qui manque, c'est le prix que
  // la personne n'a pas entré. L'anglais dit "no tag typed" et parle du même
  // geste, mais le raccourci ne passe pas en français.
  cam_no_tag_typed: 'aucun prix entré',
  cam_less: (f) => `${f.amount} de moins`,
  kind_regular: 'régulier',
  kind_promotional: 'en promotion',
  kind_asking: 'demandé',
  kind_sold: 'vendu',
  kind_list: 'prix catalogue',
  share_range: (f) => `${f.low} à ${f.high}`,
  share_no_price_caps: 'Aucun prix',
  share_conf_high: 'Très sûr',
  share_card_alt: (f) => `Carte Pexi. ${f.word}. ${f.label}. Sur l’étiquette ${f.asking}. Ailleurs ${f.elsewhere}.`,

  /* ----------------------------------------------------------- les gardés */
  saved_title: 'Gardés',
  saved_check_again: 'Vérifier un nouveau prix',
  saved_no_usual: 'aucun prix habituel',
  saved_usual_is: (f) => `habituellement ${f.usual}`,
  saved_at_the_usual: 'au prix habituel',
  saved_under_usual: 'sous l’habituel',
  saved_over_usual: 'au-dessus de l’habituel',
  saved_under_the_usual: 'sous le prix habituel',
  saved_comma_under_the_usual: ', sous le prix habituel',
  saved_remove_from: 'des gardés',
  saved_the_seller: 'le marchand chez qui tu l’as gardé',
  saved_kicker_things: (f) => `${f.n} article${f.n === '1' ? '' : 's'}`,

  /* ----------------------------------------------------------- toi */
  you_title: 'Réglages',
  guide_title: 'Comment marche Pexi',
  guide_skip: 'Passer',
  guide_next: 'Suivant',
  guide_back: 'Retour',
  guide_start: 'Commencer à scanner',
  guide_done: 'Terminé',
  guide_step: (f) => `Étape ${f.n} sur ${f.total}`,
  guide_1_title: 'Scanne le code-barres',
  guide_1_body: 'Pointe la caméra vers le code-barres et appuie sur le bouton code-barres. Pexi le lit en une seconde.',
  guide_2_title: 'Ajoute le prix en tablette',
  guide_2_body: 'Tape le prix de l’étiquette. Pexi le compare à ce que ce produit coûte d’habitude.',
  guide_3_title: 'Reçois le verdict',
  guide_3_body: 'Excellent, bon, raisonnable ou mauvais, avec le prix courant à côté. Enregistre ceux que tu veux garder.',
  guide_words_1_title: 'Vise et touche',
  guide_words_1_body: 'Vise un code-barres, une étiquette de prix ou un emballage, puis touche Vérifier le prix.',
  guide_words_4_title: 'Ce n’est pas ça ?',
  guide_words_4_body: 'Corrige le nom sur la réponse et Pexi refait le prix. Aucun texte à lire ? Tape le nom.',
  guide_4_title: 'Le code-barres ne passe pas ?',
  guide_4_body: 'Tape plutôt le nom du produit. Pexi connaît surtout l’épicerie de tous les jours, et d’autres produits s’ajoutent chaque semaine.',
  you_guide_row: 'Comment marche Pexi',
  you_kicker: 'Réglages et honnêteté',
  you_your_shin: 'Ton Pexi',
  you_attitude_group: 'L’attitude de Pexi',
  you_can_answer_h: 'Ce à quoi Pexi peut vraiment répondre',
  you_has_answered_h: 'Ce à quoi Pexi a vraiment répondu',
  you_reading_scan_log: 'Lecture du journal de scans…',
  you_settings: 'Réglages',
  you_theme: 'Thème',
  you_theme_system: 'Système',
  you_theme_light: 'Clair',
  you_theme_dark: 'Sombre',
  you_language: 'Langue',
  you_language_caption: 'L’interface et tout ce que Pexi dit. Les prix et les noms de produits viennent du catalogue et sont affichés tels qu’il les garde.',
  you_buzz: 'Vibrations',
  you_buzz_caption: 'Une légère vibration quand tu appuies sur quelque chose, et une courte vibration quand une réponse arrive. Activées par défaut.',
  you_prices_h: 'Prix',
  you_scanning_h: 'Scanner',
  you_look_h: 'Apparence et langue',
  you_look_only_h: 'Apparence',
  you_activity_h: 'Ton activité',
  you_help_h: 'Aide',
  you_market: 'Marché',
  you_market_unset: 'Non défini',
  you_market_caption: 'Les verdicts de prix sont jugés par rapport aux prix typiques de ce marché.',
  you_savings: 'Aperçu des économies',
  savings_title: 'Aperçu des économies',
  savings_total: 'Total économisé',
  savings_goal: 'Progression de l’objectif mensuel',
  savings_recent: 'Scannés récemment',
  savings_amt: (f) => `${f.n} $`,
  savings_goal_of: (f) => `${f.saved} $ sur ${f.target} $`,
  savings_recent_empty: 'Rien de scanné pour l’instant.',
  savings_unreadable: 'Tes scans n’ont pas pu être lus.',
  you_ratings: 'Tes évaluations',
  you_ratings_rated: 'Verdicts que tu as évalués',
  you_ratings_none: 'Aucune pour l’instant',
  you_thumbs_up: 'pouces levés',
  you_thumbs_down: 'pouces baissés',
  you_rated_right: (f) => `${f.n} ${Number(f.n) > 1 ? 'semblaient justes' : 'semblait juste'}`,
  you_rated_wrong: (f) => `${f.n} ${Number(f.n) > 1 ? 'semblaient fausses' : 'semblait fausse'}`,
  you_data_h: 'Confidentialité et données',
  you_no_meter: 'Aucune limite de scans.',
  you_contact: 'Aide et contact',
  you_contact_subject: 'Aide Pexi',
  you_contact_body_build: 'Version de l’appli',
  you_delete_my_data: 'Supprimer mes données',
  you_email: 'Courriel',
  you_delete_subject: 'Supprimer mes données Pexi',
  you_delete_body_head: 'Supprimer tout ce que Pexi a pour cet appareil',
  you_delete_body_device: 'Identifiant de l’appareil',
  you_report: 'Signaler un prix erroné',
  you_report_fastest: 'La correction la plus rapide',
  you_rate: 'Évaluer Pexi',
  you_scans_h: 'Tes scans',
  wl_saved_on: (f) => `enregistré ${f.when}`,
  you_share_h: 'Partager Pexi',
  you_tell_friend: 'Parler de Pexi à un ami',
  tell_friend_title: 'Pexi : Prix d’épicerie',
  tell_friend_text: 'J’utilise Pexi pour savoir si un prix d’épicerie est vraiment bon avant d’acheter. C’est gratuit dans l’App Store :',
  tell_friend_copied: 'Lien copié. Colle-le dans un message à un ami.',
  tell_friend_failed: 'Le partage n’a pas marché sur ce téléphone. Cherche Pexi dans l’App Store.',
  dev_heading: 'Développeur',
  dev_tags: 'Afficher les étiquettes d’écran',
  dev_tags_caption: 'Une petite étiquette comme a12 dans le coin de chaque écran, pour pouvoir nommer un écran dans un message. Désactivé pour tout le monde.',
  dev_pack_read: 'Envoyer la photo à Claude',
  dev_pack_read_caption: 'Quand aucune recherche ne connaît un code-barres, la photo de la caméra part chez Claude pour lire l’emballage. Chaque photo coûte de l’argent : désactivé pour tout le monde, et le serveur doit aussi connaître ce téléphone.',
  you_build: 'Serveur mis à jour',
  you_build_note: '(dernier démarrage de ce serveur)',
  you_can_price: 'Produits auxquels Pexi peut donner un prix',
  you_row_can_answer: 'peut répondre',
  you_row_refuses: 'refuse',
  you_scans_named_row: 'Scans que Pexi a pu nommer',
  you_kind_barcode: 'Code-barres',
  you_kind_typed: 'Saisi',
  you_kind_photo: 'Photo',
  you_corrections_row: 'Corrections pour 100 produits nommés',
  you_week_two_row: 'De retour en semaine deux',
  you_week_two_none: 'personne n’est là depuis deux semaines',
  you_yours_this_week: 'Les tiens cette semaine',
  you_some_not_written: ', et certains n’ont pas pu être écrits',
  you_log_not_written: 'le journal n’a pas pu être écrit sur ce téléphone',
  /* "scan" ne prend pas de forme irreguliere au pluriel en francais, mais le
     compte passe quand meme par cette fonction pour que les deux langues aient
     un seul chemin: le jour ou un mot irregulier arrive, il n'y a qu'un endroit
     a changer. */
  you_scan_count: (f) => `${f.n} scan${f.n === '1' ? '' : 's'}`,
  you_named_suffix: (f) => `${f.n} nommés`,

  /* ------------------------------------- le visage de Pexi, pour un lecteur
   * d'ecran. Le francais met une espace insecable AVANT le deux-points, ce que
   * l'anglais ne fait pas: "Pexi : content" et non "Pexi: content". C'est la
   * meme raison que 4,99 $ dans shin.js -- la ponctuation est ce qui trahit une
   * traduction faite a la machine. */
  face_label: (f) => `Pexi\u00A0: ${f.state}`,
  face_state_idle: 'en attente',
  face_state_thinking: 'réfléchit',
  face_state_asking: 'pose une question',
  face_state_good: 'bon prix',
  face_state_delighted: 'ravi',
  face_state_fair: 'prix correct',
  face_state_walk: 'passe ton tour',
  face_state_angry: 'fâché',
  face_state_unknown: 'incertain',
  face_state_pleased: 'content',
  face_state_nudging: 'te fait signe',
  face_state_asleep: 'endormi',
  face_state_proud: 'fier',
};

const UI = { en: EN, fr: FR };

/**
 * Whether a key has a string, for the one caller whose subline is optional
 * (the onboarding option's small line). Everything else calls `t`, which
 * throws on a missing key.
 */
export function hasString(key) {
  const table = UI[locale()] ?? UI[DEFAULT_LOCALE];
  return (table[key] ?? UI[DEFAULT_LOCALE][key]) !== undefined;
}

/**
 * One chrome string, in the language in force.
 *
 * @param {string} key  a key in the tables above
 * @param {object} [facts]  already-formatted values, for the handful of keys
 *   that take one. Same rule as voice.js: a fact arrives formatted and is only
 *   interpolated, never built here.
 *
 * An unknown key throws. It used to return the key itself, so a missing label
 * drew its own identifier on a button. RULINGS.md "Errors never go
 * unnoticed" (2026-10-08): a missing string never renders as the key name or
 * as nothing; the throw reaches the page's error handler, which track.js
 * queues as window_error, and the missing key is in the message.
 */
export function t(key, facts = {}) {
  const table = UI[locale()] ?? UI[DEFAULT_LOCALE];
  const value = table[key] ?? UI[DEFAULT_LOCALE][key];
  if (value === undefined) throw new Error(`ui-strings: no string for the key "${key}"`);
  return typeof value === 'function' ? value(facts ?? {}) : value;
}

/** The key sets, for test/ui-strings.test.mjs. Not for a screen to read. */
export const TABLES = UI;
