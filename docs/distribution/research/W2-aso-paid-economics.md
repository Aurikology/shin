# W2: App Store search, ratings, paid acquisition and subscription economics (2026-12-04)

Everything here is provisional until the reviewer and Jamin have read it. Marks: **sourced** (link), **estimate** (whose),
**assumed** (mine). Money is Canadian dollars (CA$) unless it says US$. Assumed exchange rate: US$1 = CA$1.38.
About 40 searches and page fetches were used. No sub-agents.

## The cheap probe, and what it found (the premise mostly holds, with one hole)

RevenueCat's State of Subscription Apps 2026 (115,000+ apps, calendar 2025 data) does split some numbers by category, so the
probe worked. Shopping is its own bucket; Utilities is a bucket of Weather, Reference, Utilities, Finance and Tools. The hole:
**RevenueCat publishes no shopping or utilities number for month-1 retention, month-12 retention or refunds.** Those exist
only overall, by plan length, or in the gated PDF. The closest split I found:
- Shopping download-to-paid at day 35: **1.3% median** (global 2.0%, freemium 2.1%, North America 2.8%, App Store 2.6%,
  Google Play 0.9%). Source: https://www.revenuecat.com/state-of-subscription-apps-2026/ and
  https://revenuecat.com/state-of-subscription-apps-2026-shopping/ (sourced, 2025 data).
- Shopping is "among the hardest categories to break into" and about half of its annual cancellations happen in month 1
  (overall 35%, range 23% to 50%). Same sources (sourced).
- Utilities download-to-trial: 6.5% median at day 30. Same sources (sourced). Utilities download-to-paid: not published.

Which App Store category Pexi sits in (Shopping, Utilities, Lifestyle, Finance) decides which of these rows apply. I did not
check it. See open questions.

---

## 1. Verdicts first

| Item | Verdict | The one number that matters |
|---|---|---|
| App Store search: 1.0.1 rename to "Pexi: Grocery Price Checker" | **Do now** (it is already planned) | Name is the heaviest text field per ASO vendors; 27 of 30 characters used. No sourced uplift number exists for any rename. |
| French (Canada) listing, full: name, subtitle, 100-character keywords, captioned screenshots | **Do now** | Canada indexes a second language set; keywords do not carry across languages, so a missing French set is 100 unused keyword characters (vendor tests). |
| Screenshot captions written as search phrases | **Do now** (free, weak evidence) | One vendor's June 2025 observation, no controlled test. |
| Keyword field tuning, no repeats of name or subtitle words | **Do now** | 100 characters, commas, no spaces (Apple, sourced). |
| Join Apple's Small Business Program (check it is enrolled) | **Do now** | Commission 15% instead of 30%: each CA$3.99 month nets CA$3.39 instead of CA$2.79 (arithmetic below). |
| System rating prompt at a success moment (W4 builds it) | **Do now** | Apple allows 3 prompts per 365 days per app, so none are wasted on day 1. |
| Product Page Optimization tests | **Later** (what must be true: about 1,000 page views per variant) | My arithmetic: about 1,000 views per arm to see a 20% relative lift on a 30% baseline. |
| Custom product pages | **Later**, then a cheap test | Apple lets a CPP take its own search keywords, each keyword combination unique to one page. Worth it only once there are two distinct audiences to message. |
| In-app events | **Later** | Apple: people who have not installed see screenshots, not the event card, so events do little for first install. |
| Apple Ads Basic or Advanced | **Never at CA$3.99 and a freemium design**, unless the numbers below change | Allowed cost per install about CA$0.28; cheapest credible Canadian cost per install about CA$2.2 to CA$3.1. About 8 to 11 times too high. |
| Meta and TikTok app-install ads | **Never at this price**, same reason | No sourced Canada figure; at any plausible cost per install the sum fails the same way. |
| Free trial | **Keep no trial** (RULINGS.md stands) | North America trial path: 7.1% start x 34.2% trial-to-paid = 2.4% install-to-paid, versus 2.1% to 2.8% without a trial. No clear gain. |
| What an install is worth | Planning number | About **CA$0.23 per install** and **CA$15 per paying customer** over 12 months (model below). |

The finding that matters most: **at CA$3.99 a month, paid install ads cannot pay back. Every free avenue is worth more than
its dollar cost looks, and each paid install must cost under about 25 cents to break even.**

---

## 2. Evidence

### 2a. App Store search

**How much of installs come from search.**
- Sensor Tower, May 2017 to April 2018: search drove 65% of App Store downloads; non-game apps 69%, games 56%; browse was 9% of
  non-game downloads. https://sensortower.com/blog/app-store-download-sources (sourced, 2018).
- Sensor Tower 2021 report: non-game search share 70% in 2020, up from 63% in 2019. https://sensortower.com/blog/app-store-download-sources-report-2021 (sourced, 2020).
- I found **no 2024 to 2026 figure, no Canada figure, no shopping or utility split.** Sites quoting "65 to 70%" for 2026 are
  secondary and unverified. The 2018 browse share is also from before iOS 26 and before search ads took more space.
- Important limit: that share is of installs for apps people can already find. For a new app whose name nobody searches, the
  share of its own installs from search can be near zero until it ranks for descriptive words. Pexi's own number is in App
  Store Connect (filter by source type; Apple confirms this is possible, https://developer.apple.com/app-store/search/).
  It was not read for this file.

**What moves rank.** Apple's own words (https://developer.apple.com/app-store/search/, sourced):
- Text relevance: app name, subtitle, keyword field, primary and secondary category.
- User behaviour: downloads, ratings and reviews "and more". Apple publishes no weights.
- Promotional text does not affect search. In-app events appear in search results on iOS, but Apple does not say they affect
  ranking. Custom product pages can be given their own keywords.
- Third-party ASO vendors (SplitMetrics Sept 2025, AppTweak 2025) put name first and subtitle second in weight (estimate, not
  Apple). Download velocity, retention and engagement are widely claimed as signals; I found no rigorous study with a method
  (a 2014 Sensor Tower and a Neil Patel summary are the main ones, both old or thin). Treat as folklore with a plausible
  mechanism.
- Appfigures (June 2025): Apple appears to read screenshot caption text as keywords. Author's own words: no controlled test,
  placement advice is speculation. https://appfigures.com/resources/guides/app-store-algorithm-update-2025/amp (weak estimate).

**The rename to "Pexi: Grocery Price Checker" (1.0.1).**
- Length: Pexi: (5) + space + Grocery (7) + space + Price (5) + space + Checker (7) = 27 characters. Apple's limit is 30
  (guideline 2.3.7, https://developer.apple.com/app-store/review/guidelines/, sourced).
- Today the name "Pexi" is a brand word nobody has typed. The store can only match "Pexi" searches. After the rename the app
  becomes eligible for "grocery", "price" and "checker" queries, in the highest-weight field. Eligible is not ranked: with one
  rating and almost no downloads it will sit low for contested phrases. The realistic gain is long-tail phrases and a clearer
  page: a stranger now sees what it does in the name. **No source gives a number for what a rename does.** I would not promise
  Jamin one. Measure it: App Store Connect search impressions and downloads for the 4 weeks before and after release.
- Subtitle and keyword field must not repeat "grocery", "price" or "checker" (Apple says do not repeat words from name,
  subtitle or category). Put different words there ("barcode", "scan", "deals", "compare", "shelf", "cheaper", "unit price").
  Do not put competing app names or trademarks in (rejection risk, guideline 2.3.7).
- Ratings carry over a rename. In 1.0.1 **do not tick "reset summary rating"**. Apple says the reset cannot be undone and the
  page then shows "recently reset" until enough new ratings arrive (https://developer.apple.com/help/app-store-connect/monitor-ratings-and-reviews/reset-an-app-summary-rating,
  sourced).
- Risk: guideline 2.3.7 forbids unverifiable claims in subtitles. "Cheaper groceries" in the subtitle could be called one;
  "Scan a barcode, see if the price is good" is a description.

**French Canadian listing.**
- Vendors (Mobile Action table; AppTweak and Phiture used fake-keyword tests): Canada indexes English (Canada) as primary and
  French (Canada) as secondary; if French (Canada) is not enabled but French (France) is, the France set can index in Canada.
  Keywords do not combine across locales. Sources: https://www.mobileaction.co/blog/app-store-cross-localization/,
  https://www.apptweak.com/en/aso-blog/how-to-benefit-from-cross-localization-on-the-app-store, https://appfigures.com/resources/guides/extend-keyword-list (estimate, vendors, undated).
- Apple's own page says to localize product pages for more downloads but does not mention Canadian French.
- For Pexi: each language set carries its own 30-character name, subtitle, 100-character keywords and screenshots. A real
  French (Canada) set doubles the indexed keyword space in Canada. French words people use for the job are different words,
  not translations: "prix", "épicerie", "comparer", "rabais". Needs a French speaker's review (Quebec rules are another
  helper's scope). I do not know which languages are set today.
- I did not find any case with numbers of a Canadian app's French listing lifting installs.

**Failure case and transfer test.** I did not find a documented rename or French-listing case with numbers, so there is no
success to compare against. The nearest failure is rejection for keyword stuffing under 2.3.7 (Apple's text). Transfer test:
the vendors' tests are mostly US and global, for apps with real download flow; Pexi's flow is tiny, so ranking effects will be
slower and smaller than vendor blogs imply. Same moment of need (aisle) means people search while shopping or just before:
short phrases and French equivalents matter more than long descriptions.

### 2b. Ratings

- Apple (https://developer.apple.com/app-store/ratings-and-reviews/, sourced): prompt up to **3 times per 365 days**; call it
  after success, never interrupt; summary rating shows on the product page and in search results and "can influence how your
  app ranks"; the summary is specific to each territory (the reset help page says reset is global).
- Guideline 5.6.1 (sourced): use Apple's API to prompt; **custom review prompts are disallowed.** Guideline 3.2.2 text as
  fetched: apps must not force a rating to unlock features. Apple's guidelines say manipulating reviews, including paid or
  incentivised ones, can end in removal from the developer program (sourced). So no "rate us for 5 extra scans". The system
  may also not show the prompt even when asked, so the app cannot depend on it.
- **How many ratings before rank and conversion improve: I found no credible figure.** Sensor Tower 2014 said about 350 for
  top-ranking apps (dated, 12 years old). Others publish tiers with no data. Star effects, all vendor estimates, directional:
  Apptentive via Alchemer: 3 to 4 stars lifts conversion about 89%; NP Digital summary: 4 stars about 0.83 of the 5-star rate,
  3 stars about 0.57; MWM: 4.0 versus 4.5 about a 20% to 30% gap in browse-to-install. https://www.alchemer.com/resources/blog/mobile-ratings-good-bad-ugly/ ,
  https://mwm.ai/glossary/star-rating (estimates). My conclusion: the average matters more than the count for conversion; the
  count matters because 1 rating is one stranger's mood. From memory, and **unverified**, the product page shows no average
  until a handful of ratings exist.
- For Pexi: the rule that matters is the moment. Prompt right after a verdict the shopper liked (great or good price) on their
  third or later successful scan, not after "no result". Every "no result" that reaches a one-star review costs more than the
  prompt gains (the readiness gate in PLAN section 3). Keep one of the three yearly prompts unspent for a later version.
- Test to settle the count question with Pexi's own data: log prompt shown, ratings gained, and day-7 store conversion.

### 2c. Paid acquisition

**Apple Ads, Canada.** (all US$, all vendor benchmarks, 2025 to mid-2026)
| Source | Canada CPT | Canada CPI or CPA | Tap-to-install |
|---|---|---|---|
| AppTweak Campaign Manager, 2025 | $1.17 | CPI $2.24 | 56% |
| Adapty Apple Ads benchmarks 2026 (1M+ ad groups, 90 countries, "CPA" means download) | $0.96 | CPA $1.58 (CPI about 10% higher, so about $1.74) | 60.5% |
| MobileAction 2026, CPT by category, global | Shopping $0.84 (2025) | n/a | n/a |
| AppTweak, US only, 2025, about 2,800 advertisers | Shopping CPT $0.82, CPI $1.33, CR 58.9%; Utilities CPT $1.23, CPI $2.25 | | |
Links: https://www.apptweak.com/en/aso-blog/apple-ads-benchmarks , https://adapty.io/blog/apple-ads-benchmarks-2026/ ,
https://www.mobileaction.co/report/apple-ads-2026-benchmark-report/cpt-search-results-ads/ . SplitMetrics quotes a different,
higher Canada CPT ($2.90) that looks like a top-15 average mislabelled; I discarded it. No source splits Canada by category,
so the Canadian shopping CPI is **assumed** between the US shopping figure ($1.33) and the Canada all-category figure ($2.24).
My planning range: **US$1.33 to US$2.24, i.e. CA$1.84 to CA$3.09 per install.**

**Basic versus Advanced** (https://ads.apple.com/app-store/help/apple-ads-basic/0001-compare-apple-ads-solutions, sourced):
- Basic: you pay per install, at a max cost per install Apple suggests (you may change it), search results only, Apple builds the
  ad, no keyword or audience control, up to US$10,000 a month per app. No minimum is stated.
- Advanced: you pay per tap, keyword and custom-page control, Today tab, Search tab, search results and other apps' pages, no
  budget cap. No minimum is stated.
- Neither version reports what people do after install (Adapty); the paying part needs RevenueCat on the app.
- Canada: Canada has had Advanced since 2017 and Basic since a 2018 expansion (Search Engine Land / 9to5mac, old). Apple's
  current pages did not list countries in what I could read. **Basic in Canada is likely but unconfirmed**; the Basic setup
  page has a country picker that settles it in a minute.
- Neither a minimum budget nor a rule against low-rated or brand-new apps was found. Apple gates placements on relevance.

**Meta and TikTok.** I found **no credible Canada cost per install or cost per trial for either, for subscription apps.**
- Superads' Meta Canada page says an average of CA$19.08 per app install with monthly values from CA$0.68 to CA$55.95
  (https://www.superads.ai/facebook-ads-costs/cost-per-app-install/canada). That swing means the data is too thin; I discard it.
- A vendor line in a search summary: typical iOS cost per install US$2 to US$5 or more, no source. Liftoff 2025: US$1.41 average
  iOS cost per install for casual games (sourced, but a game, not a subscription utility). Singular Q2 2025: US$1.80 blended
  across verticals (sourced).
- TikTok's own Canada page claims lower costs than other platforms and gives percentages with no dollars (self-reported).
- My assumption for planning: **US$2 to US$5 per iOS install** (CA$2.76 to CA$6.90). It is wide on purpose; the verdict does
  not change anywhere inside it.
- Failure and transfer: AppsFlyer notes iOS spend concentrates where subscription lifetime value justifies the higher cost per
  install. Pexi's lifetime value is far below the sample medians (below), so the same cost per install means a much worse deal.

**When should a tiny app start paying?** Rule from the arithmetic, not a source: pay only when (value of a paying customer x
install-to-paid rate) is at least the cost per install. Pexi: CA$15 x 1.5% = CA$0.23 against CA$1.84 to CA$3.09. Short by 8 to
13 times. It becomes true only if value per payer rises about 5 times or install-to-paid rises to a level no freemium app
reaches (see table).

### 2d. Subscription economics: what the benchmarks say

RevenueCat State of Subscription Apps 2026 (https://www.revenuecat.com/state-of-subscription-apps-2026/, sourced, 2025 data
unless noted; the page has internal inconsistencies, which I flag):
- Install to paid by day 35: global 2.0%; freemium 2.1% (top quarter above 4.5%); **hard paywall 10.7%** (top quarter above
  20%); low-priced apps 1.4%; North America 2.8% (the funnel chapter says 2.56%); Shopping 1.3%.
- Install to trial (day 30): North America 7.1%; Utilities 6.5%; low-priced 4.4%. Trial to paid: North America 34.2%;
  Health and Fitness 37.7%; Shopping and Utilities not published.
- Plan mix: shopping apps are 79.6% subscription-only; annual plans are 59% to 66% of subscriptions in Education, Travel and
  Shopping; 66% of shopping revenue comes from annual plans. Adapty (global, 2025, 16,000 apps): revenue mix annual 22.5%,
  monthly 11.7%, weekly 55.5%. https://adapty.io/state-of-in-app-subscriptions/ (sourced). Weekly dominates revenue in
  Utilities (73.6% per Adapty); Pexi offers no weekly plan, so Utilities-style revenue patterns do not transfer.
- Twelve-month retention (2024 cohort, 2023 in brackets): monthly plan 8% (10%), top quarter 11% to 25%; yearly plan 28% (31%);
  weekly 1.2% (1.7%). Monthly first-renewal range quoted as 53% to 61% (read from the page by a summariser; moderate
  confidence). Annual: month 1 is 35% of all annual cancellations, about 50% in Shopping. Annual reactivation after cancel about
  5% (search summary of the same report).
- Refunds: most categories 3% to 4% median; Productivity highest at 4.7%; Travel lowest at 2.5%; AI apps 4.2% against 3.5%
  non-AI. **Shopping and Utilities: not reported.** Hard paywall 5.8% versus freemium 3.4% is from RevenueCat's 2025 edition via a
  third-party summary (Airbridge), not read in the original.
- Price context: yearly median plan US$34.80 (CA$48), monthly median US$8 (CA$11). Pexi's CA$3.99 a month (about US$2.89) and
  CA$29.99 a year (about US$21.70) sit under the medians. RevenueCat's "low-priced" apps keep 36% of annual users after a year
  against 23% for high-priced, which suggests cheap helps retention, and also that revenue per payer is small.
- Trial or no trial: Adapty (2026 report, 12-month lifetime value): Utilities, Health and Fitness and Education do better with a
  trial; Lifestyle (+21%) and Productivity (+16%) do better with direct purchase; Shopping not published.
  https://adapty.io/blog/free-trial-vs-direct-purchase-subscription-apps/ (sourced). One RevenueCat case: an app that removed its
  trial doubled revenue per payer (single case). Arithmetic above says the trial path's install-to-paid is about equal.
- Apple's 15%: the Small Business Program charges 15% instead of 30% on proceeds up to US$1 million a year (Apple newsroom, 2020,
  sourced). **Assumed:** it needs enrolment on the developer account; Jamin or Aurik should confirm it shows as enrolled.
  **Assumed:** Canadian prices are before tax and Apple remits the tax; confirm in App Store Connect pricing that CA$3.99 is
  the base for proceeds.

Failure case for "subscriptions pay for themselves": RevenueCat 2026 says supply growth is raising acquisition costs and churn,
and shopping is among the categories hardest to break into; time to US$10,000 a month for top categories is over 100 days.

Transfer test: the benchmarks are mostly US, English, with prices 2 to 3 times Pexi's and with weekly plans and hard paywalls
that Pexi does not use. Same moment of need? Most paywalled apps are used at home; Pexi is used in an aisle, so the free scan
count (10 a week) decides conversion more than a paywall's design. I could not find a benchmark for a store-aisle utility.

---

## 3. For Pexi

### 3a. First model of what a paying customer is worth

Inputs (those marked assumed are mine):
- Prices: CA$3.99 monthly, CA$29.99 annual. Apple takes 15%. Refund rate **assumed 4%** (3% to 4% is the category norm).
- Monthly retention curve **assumed**: 100% in month 1, 57% in month 2 (middle of RevenueCat's 53% to 61%), 8% in month 12
  (RevenueCat 2024 cohort). Constant decay in between: factor (0.08 / 0.57)^(1/10) = 0.8217 a month.
- Paid months for a monthly subscriber: first 6 months 1 + 0.57 + 0.468 + 0.385 + 0.316 + 0.260 = **3.00**; first 12 months
  **3.83** (sum of the curve).
- Annual subscriber pays CA$29.99 up front. Renewal at month 12 about 28% (RevenueCat yearly 12-month retention, 2024 cohort).
- Cost of serving a payer **assumed CA$0.40 a month** (scan AI calls and server share). I have no measured per-scan cost; the
  current price per scan is not in a file I could use. This is the weakest input.
- Cost of serving a free install **assumed CA$0.03** (10 scans a week for a few weeks). Each CA$0.01 more per free install
  adds CA$0.67 per payer at 1.5% conversion.

Per paying customer, CA$:
| | Monthly plan | Annual plan |
|---|---|---|
| Paid, first 12 months, gross | 3.83 x 3.99 = 15.28 | 29.99 |
| After Apple 15%, after 4% refunds | 15.28 x 0.85 x 0.96 = **12.46** | 29.99 x 0.85 x 0.96 = **24.47** |
| Minus serving (CA$0.40 x months of use) | 12.46 - 1.53 = **10.93** | 24.47 - 4.80 = **19.67** |
| First 6 months, after fee and refunds | 3.00 x 3.99 x 0.85 x 0.96 = 9.77, minus 1.20 = **8.57** | 24.47 - 2.40 = **22.07** (cash is up front) |

Blends (share of buyers who pick annual): contribution per payer, 12 months:
- 30% annual: 13.55 (6 months: 12.62)
- **50% annual (base): 15.30 (6 months: 15.32)**
- 65% annual (RevenueCat shopping volume level): 16.61 (6 months: 17.34)
The two horizons come out almost equal because annual cash arrives on day 1. 24 months at the base blend: about CA$18.5
(adds the 28% annual renewal and the monthly tail). So **a paying customer is worth about CA$15 over 12 months (range CA$12.6
to CA$17.3), CA$18.5 before serving costs.**

Install-to-paid, my three cases: low 0.8% (below shopping median 1.3%), **base 1.5%** (between shopping 1.3% and freemium 2.1%,
below North America 2.8%), high 3.0% (about North America median, top-quarter freemium is 4.5%).
Value of one install: 15.30 x 1.5% = CA$0.23, minus 0.03 serving = **CA$0.20**. Range: CA$0.12 (low, value 15) to CA$0.45
(high, value 15) to CA$0.75 (high conversion and value CA$25).

### 3b. Allowed cost per paying customer to pay back, per avenue

Allowed cost per paying customer: **CA$15.3 for 6 months or 12 months** at the base blend (CA$12.6 to CA$17.3 across mixes).
Compare each avenue's real cost, which is cost per install divided by install-to-paid rate:

| Avenue | Cost per install | At 0.8% | At 1.5% | At 3.0% | Pays back in 6 or 12 months? |
|---|---|---|---|---|---|
| Apple Ads, cheap end (US$1.33, CA$1.84) | CA$1.84 | 229 | 122 | 61 | No at any rate |
| Apple Ads, Canada Adapty (US$1.74, CA$2.40) | CA$2.40 | 300 | 160 | 80 | No |
| Apple Ads, Canada AppTweak (US$2.24, CA$3.09) | CA$3.09 | 386 | 206 | 103 | No |
| Meta or TikTok, assumed US$2 to US$5 (CA$2.76 to CA$6.90) | CA$2.76 to 6.90 | 345 to 863 | 184 to 460 | 92 to 230 | No |
| Break-even cost per install, base value CA$15.3 | | CA$0.12 | **CA$0.23** | CA$0.46 | |
| Needed install-to-paid at the cheapest cost per install (CA$1.84) | | | 12% | | Only hard paywalls (median 10.7%) get near; Pexi gives 10 free scans a week |

Arithmetic examples: 1.84 / 0.015 = 122.4. 3.09 / 0.015 = 206. Needed rate: 1.84 / 15.3 = 12.0%; 3.09 / 15.3 = 20.2%.
Free avenues, by comparison: 1,000 organic installs at 1.5% = 15 payers = about CA$230 of 12-month contribution (about CA$200
after serving the free installs). That is what a founder hour spent on ASO, a Reddit post or a video has to beat.

Creator or video avenues are W3's scope; the same break-even applies: a creator paid CA$100 must bring at least 500 installs
(100 / 0.20) or about 7 paying customers (100 / 15.3) to pay back in 12 months.

### 3c. Cost, time, scale, risks

- **ASO (rename, French set, keywords, captions):** CA$0. About 3 to 5 founder hours (name and subtitle, French copy with a
  fluent reviewer, keywords, 5 screenshots with caption text). First signal: App Store Connect impressions and search-source
  downloads, a few days after the release is live (indexing speed is a vendor claim, assumed). Scale: limited by how many people
  type those words in Canada; I have no volume figure and cannot get one without a keyword tool. Risks: 2.3.7 rejection (claims,
  trademarks), losing the "Pexi" brand word if the name becomes generic.
- **Rating prompt:** CA$0 plus build time (W4). Risk: prompting after a bad result; being wrongly judged to be custom (guideline
  5.6.1) if built as a pre-question; using the 3 yearly prompts too early.
- **Small Business Program:** CA$0, a form. Worth about CA$0.60 more net on every CA$3.99 month.
- **Paid test, if Jamin wants one anyway** (my view: not worth doing, since the result is already computable): a test could
  not measure paying conversion at any affordable size. CA$100 at CA$2.40 a install buys about 42 installs and an expected
  0.6 payers at 1.5%. It would only measure tap-to-install and cost per install on the real page. If Jamin wants that: Apple Ads
  Advanced, exact-match on "pexi" and 3 to 5 phrases from the new name, CA$5 a day, 14 days, cap CA$70, stop line "cost per
  install above CA$3.50 or under 10 taps by day 7", end date 14 days after start. I recommend against spending it before the
  rename ships (the ad would show the old name).
- **Server and AI load:** paid or any growth avenue brings free scans too; each CA$0.01 of per-install serving cost adds CA$0.67
  to cost per payer at 1.5%. Measure real per-scan cost first.
- **Law and platform rules:** review incentives (expulsion risk, Apple), custom prompts (rejection, 5.6.1), ads naming a
  competitor (2.3.7). Quebec French rules for French copy are outside this file.

---

## 4. Open questions

1. **Real Pexi numbers.** Install-to-paid, share of installs from search, tap-to-install on the page, rating prompt response.
   Settle by reading App Store Connect and RevenueCat for strangers since 2026-12-02. Until then the 1.5% is a guess between
   two benchmarks.
2. **Cost to serve a free install and a payer.** The two assumed figures (CA$0.03, CA$0.40 a month) decide whether the value of
   a payer is CA$15 or CA$12. Settle by dividing last month's measured model spend and server share by active users.
3. **Which category Pexi is in** (Shopping, Utilities, Lifestyle or Finance). It decides which benchmark rows apply (shopping
   download-to-paid 1.3%; utilities trial advantage) and category is itself an indexed field. Settle by looking at the current listing.
4. **Is Small Business Program enrolled, and are Canadian prices tax-exclusive?** Settle in App Store Connect agreements and pricing.
5. **Is Apple Ads Basic available in Canada, and what max cost per install does Apple suggest?** Settle in the Basic setup flow;
   the suggested figure is a free data point.
6. **Languages set today and primary language** (English U.S. or Canada). Settle in App Store Connect; verify indexing with a
   fake-keyword test as the vendors did.
7. **Rating count that changes rank or conversion:** no usable evidence. Could be settled only by Pexi's own before and after.
8. **Canada cost per install for Meta and TikTok on subscription apps:** none found. Would need Liftoff, AppsFlyer or Adjust's
   regional reports or a CA$50 learning spend, which the arithmetic says is not worth it.
9. **Weak spots in this file:** the shopping retention and refund rows do not exist in RevenueCat's public data (I used all-category
   figures); the monthly month-2 retention figure came through a summariser; the 2025-edition hard-paywall and refund figures
   came from a third-party summary; search-share data is from 2018 to 2020; I found no case study with numbers for rename, French
   listing, or small-app Apple Ads in Canada.
