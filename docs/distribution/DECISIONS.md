# Pexi distribution: what to do, in what order (phase 3, 2026-12-04)

Built from the research in docs/distribution/research/ (one file per workstream) and its critical review (research/REVIEW.md,
an independent reviewer who checked the sources and found what was wrong). Every line marked **his call** waits for Jamin;
everything else is a recommendation that can start without money.

## The derivation

Pexi needs paying shoppers who stay. A paying shopper is worth about **CA$15 over a year** (CA$3.99 a month, less Apple's 15%,
about four months kept on average; research/W2-aso-paid-economics). Pexi sits in the Shopping category, where the median app
turns **1.3%** of downloads into payers within 35 days (RevenueCat 2026); with a soft limit of 10 free scans a week, the
reviewer's planning figure is **about 1%** (range 0.3% to 3%). So **an install is worth about 10 to 30 cents today**.
Four things follow:

1. **Paid installs cannot pay back now.** Canadian Apple Ads installs cost about CA$2 to CA$3; creator views at market rates
   cost several times what their installs are worth (research/W3). Spending now buys installs that lose money.
2. **The lever is what each install is worth, not reach.** Two things set it: whether the first scans answer with real
   prices, and whether the free allowance leaves a reason to pay. Doubling either doubles every avenue at once.
3. **Free avenues that scale are search, earned attention and word of mouth**, and the cheapest strangers are the ones the
   founders meet in person.
4. **Nothing that sends a crowd runs before the product is ready for one.** Apple's guideline 5.6.4 lets Apple act on an app
   with a pattern of bad reviews and complaints; a creator's audience meeting "not found" is how that pattern starts.

**The starting line** (research/W1, live server, read only): **zero strangers in the 53 hours since launch.** The two scans
on a newly installed copy both ended "not in the catalogue"; the one answer since launch used an AI-estimated range, not
observed prices. Tester answer rates (83%) were on products testers chose.

**The field** (REVIEW section 4, checked in the Canadian store today): at least eight Canadian grocery price apps launched in
2025 to 2026 (gofer.run 231 ratings; PriceGoose 37; SAVR, Vynn, Tally, GroceryChop, Prix Futé, Price Cruncher under 11 each),
and Flipp owns "grocery price compare" with 868,573 ratings. **Many Penny, the closest comparable (CA$3.99, independent,
Reddit chart then press in January 2024), is gone from the App Store and its site is down.** The playbook of a viral chart and
press coverage did not keep it alive. Two readings: this product category in Canada tends to stay tiny, and the weak field
means the long-tail search words in the 1.0.1 rename can be won fast.

## The gate in front of every push

Before creators, Reddit, press, Android or any spend: **on a random sample of Canadian grocery products (and then on the first
strangers' real scans), at least about 70% answered, and a known share of those answered from observed prices rather than an
AI estimate.** SYSTEMS R3 measures it; the misses go to the catalogue work. Until the gate passes, distribution work is the
free groundwork below.

## Verdicts by avenue

| Avenue | Verdict | Why, in one line |
|---|---|---|
| **French (Canada) App Store listing** (none exists; the store page says English only) | **Do now, first** | Quebec shoppers see an English page; a second 100-character keyword set is unused; build also declares French |
| App Store search: rename in 1.0.1, keywords, screenshot captions | **Do now** | Free; the field for "grocery price checker" is weak apps; search is most of every app's installs |
| What Pexi does that the eight others do not, in one line | **Do now** | The store page and every brief need it; nobody has written it |
| Apple's featuring nomination for new apps and updates (App Store Connect) | **Do now** (free; confirm the form exists in this account) | The cheapest free reach on iOS; no one had looked |
| Measurement: App Store analytics (requested 12-04), campaign links, "how did you hear", sales reports | **Do now** | No avenue can be judged without it; sales reports need the vendor number (**his call**: App Store Connect, Payments and Financial Reports) |
| Rating prompt (Apple's own, after a real verdict) | **Do now** (the new rule ships in 1.0.1) | Free; Apple allows 3 a year |
| **Founders in a store or residence, first 30 to 100 strangers** | **Do now, the first avenue after finals** | No money; the first stranger data; finds the scan failures before an audience does |
| Weekly scan count of the first 100 strangers | **Do now** (from R1) | Tells whether anyone ever reaches the free limit, the paywall's only trigger |
| Press data stories | **Later**: when Pexi holds enough observed prices for one true, dated claim | Free, but Many Penny's coverage did not save it, and the claim must rest on real prices |
| Reddit and community data posts (a finding, never an ad) | **Later**: same gate, after finals, rules read and mods asked | Self-promotion is banned in r/PersonalFinanceCanada and RedFlagDeals |
| Share card names Pexi clearly; share completion counted | **Do now** (product work) | Free; nothing is measured today |
| Share link in the share text | **Later**: once shares are counted | The ruling's own reversal test needs the count first |
| Flat-fee Canadian micro creators | **A learning spend, at most CA$300, only if he wants the numbers; after the gate**, **his call** | Teaches cost per install and which hook works; scale only if measured cost per payer is under about CA$15 |
| Ambassadors paid in Plus time (offer codes), disclosed | **Test, small, after the gate** | Costs AI calls, not money; no cash per friend (cash referrals are a never) |
| In-app invite or referral reward | **Later**: at about 2,000 weekly users | Referral adds a few percent to a base; zero base, zero referrals |
| Paid per-view creator networks | **Later**: when install-to-paid passes about 5% | Break-even about US$0.40 per 1,000 views against US$1 to 2 |
| Creator affiliates (share of subscriptions) | **Later** | A referred payer is worth about CA$3.50 to the creator at 25% |
| Apple Ads, Meta, TikTok install ads | **Later**: when an install is worth more than about CA$2 | 10 to 20 times too expensive today |
| Paid newsletters and finance creators | **Later** | About CA$1,000 an issue; no install data anywhere |
| Web pages built from price data | **Later**: only for products with enough observed prices | Google's 2024 scaled-content rule |
| Android on Google Play | **Later**: after iOS converts; **his call** (US$25 once) | About 35% of Canadian mobile traffic; 12 testers for 14 days for a new personal account |
| App Clip | **Later** | 15 MB from a QR code; no conversion data |
| Student unions, food banks, budgeting apps | **Later** | No comparable partnership to learn from |
| Store posters and QR codes | **Not now** | Chains bar third-party flyers |
| Retailers distributing Pexi | **Not now**; revisit for discount chains | A chain that charges more will not carry Pexi; one that wins on price might |
| In-app ads to free users | **Later**, if ever | Cents per user; the privacy text promises no ad companies |
| Weekly plan | **Not now** | Shopping apps sell 59 to 66% annual plans |
| Disguised creator-style accounts run by Pexi | **Never** | Competition Act deceptive marketing (up to C$10M) and platform bans |
| Anything given for a rating, or a "do you like Pexi" screen | **Never** | Apple 5.6.1; developer account removal |
| Cash rewards for referrals | **Never** | No brand pays for it, unlike Ibotta and Fetch |

## The offer: decisions only Jamin can make

1. **Free allowance** (RULINGS, "Shin Plus pricing and free scans": 10 barcode scans a week free; typed searches free and
   uncounted). If few shoppers ever reach 10 in a week, almost no one meets the paywall, and typing is an unlimited free way
   round it. RevenueCat 2026: hard paywalls 10.7% of downloads to paid, freemium 2.1%, Shopping 1.3%. **Recommendation:**
   keep it until the first 100 strangers' weekly scan counts are in (R1), then decide with numbers; cutting it before
   shoppers trust the answers costs reviews.
2. **Free trial:** keep none (the research supports the ruling).
3. **Seller name:** the store shows his personal name because the account is an individual one. An organisation account
   needs a legal entity, which is incorporation (pre-revenue spending he has ruled out). Noted, no change.

## Order

**Now to the end of finals (founder time near zero; Claude does the work):**
1. Real-phone pass of build 16, then submit 1.0.1 (his or Aurik's 15 minutes).
2. French listing, set through the API by the Mac; screenshot captions; the one-line difference from the other eight apps.
3. Vendor number (his, 2 minutes), so the weekly numbers include downloads; featuring nomination submitted (his yes).
4. R3 first run: random-product answer rate and observed-price share; misses to the catalogue.
5. 1.0.2 specs (APP-SPECS S1 to S5) built and taken through the exhaustive test, ready for January.

**January (the budget-resolution window):**
1. Founders' in-person sessions: 30 to 100 strangers scanning once, failures written down (R0).
2. 1.0.2 released (shorter first run, the "how did you hear" question, share counting, Settings).
3. If the gate passes: first data story and Reddit post (his yes on each), ambassadors, and the creator learning spend if he
   approves it.

**February onwards:** keep what the weekly numbers show converting; decide the free allowance from real counts; Android if
iOS converts; referral at about 2,000 weekly users; paid channels only when an install is worth more than they cost.

## What would change these verdicts

- Install-to-paid measured above 5%: per-view creators and Apple Ads become worth testing.
- Answer rate below about 70%, or most answers AI-estimated: every push waits; catalogue work comes first.
- One story or post bringing more than about 200 installs: that becomes the main routine.
- Almost no stranger reaching 10 scans a week: the free allowance becomes the first decision, ahead of any avenue.
