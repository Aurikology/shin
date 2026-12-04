# Review of the distribution research (2026-12-04)

Critical reviewer's file. Read: BRIEF, W1, W2-cases, W2-aso-paid-economics, W2-communities-press-seo-partners, W3, W4, W7.
About 24 web fetches and searches, plus 4 calls to Apple's public App Store search service (itunes.apple.com, country=ca).
Marks: **checked** (I opened the source or the store data myself), **not supported** (source says something else),
**my reading** (judgement, not a source). Everything here is provisional until Jamin has read it.

## 0. Three things that change the plan

1. **The French store listing does not exist yet, and the app tells the store it is English only.** Apple's Canadian store
   data for Pexi (id 6821190920) lists languages `EN` only, and asking for the French (Canada) listing returns the English
   description. The BRIEF and W7 say "English and French"; W2-aso says "I do not know which languages are set". A Quebec
   shopper today sees an English-only page that says "Languages: English". **Checked** (itunes.apple.com lookup, lang=fr_ca,
   2026-12-04). Caveat: the lookup falls back to the default language when no French text exists; I am confident but did
   not open App Store Connect. Fix in 1.0.1: add a French (Canada) listing and declare French in the app build's
   localizations (a web-bundle translation is invisible to the store).
2. **The closest comparable app, Many Penny, is gone.** Same price (CA$3.99 a month), same "independent of the chains"
   pitch, same playbook the files recommend (Reddit data chart, then BlogTO and MobileSyrup coverage, January 2024). Its
   App Store id 6444689768 returns no result in Canada, its store page returns 404, and manypenny.ca returns a server error
   (530). **Checked** 2026-12-04. Cause unknown (could be a founder choice), but W2-cases' "absence of figures is not proof
   of stalling" is now out of date, and the Reddit-plus-press route has a known outcome at Pexi's exact price: the
   coverage happened and the app did not survive two years.
3. **The "data story" avenues assume price data Pexi does not yet have.** W2-cases says "Pexi owns live price ranges, which
   no flyer app can claim"; W2-communities makes a press data story "Do now". W1 found the only post-launch answered scan
   used an AI-estimated range (range_source = claude_typical, pool too wide), and Pexi's own store description says that
   when Pexi has no price of its own it "may show a typical price range that an AI model estimated". A chart of AI
   estimates posted to Reddit or handed to a reporter as Pexi's price data is the trust failure W2-cases warns about with
   Honey. Nobody measured what share of verdicts rest on observed prices. That count gates every data-story avenue.

Also new from the store check: Pexi's primary category is **Shopping** (secondary Utilities). That settles W2-aso open
question 3: the RevenueCat Shopping row (1.3% download-to-paid) applies, and the base case should sit at or below it.

---

## 1. Per file

### W1 (baseline)
Server-side claims cannot be fetched; I checked what I could from outside and the internal arithmetic.
- **Checked:** live in Canada since 2026-12-02, version 1.0, 1 rating (store data matches).
- **Arithmetic does not add up:** "15,000 requests in 53 hours, almost all health checks (17,682 GET and 561 HEAD health
  calls)". The health calls alone are 18,243, more than the stated total. One of the two numbers is wrong.
- Pre-launch scan totals are given three ways: 751 non-demo scans, "124 refused out of 752", and 628 + 124 + 1 = 753.
  Small, but a baseline file should have one number.
- **Verdict holds** (0 strangers observed), and W1 is candid that installs without server contact are invisible. The
  "16% refused" figure is a tester figure on products testers chose; strangers' 2 of 2 post-launch scans refused. W1 says
  this; the other files do not carry it into their gates.
- **Missing and load-bearing:** the split of answered scans by range_source (observed price pool versus AI-typical). W1
  reports 607 with a range source but not the split. That one count decides whether W2-cases Test A and the W2-communities
  press story are honest. Second missing item: App Store Connect (impressions, page views, units) was not read by anyone.

### W2-aso-paid-economics
Spot checks (all **checked**):
- RevenueCat State of Subscription Apps 2026: download-to-paid overall 2.0%, freemium 2.1%, hard paywall 10.7%, North
  America 2.8%, Shopping 1.3%, low-priced 1.4%; North America trial start 7.1%, trial-to-paid 34.2%; Utilities trial 6.5%;
  monthly first renewal "median 53-61%"; year-one retention yearly 28%, monthly 8%, weekly 1.2% (the page itself labels the
  cohort inconsistently, as W2-aso says); Shopping month-1 share of annual cancellations "~50%"; low-priced yearly
  retention 36% versus 23% high. All match.
- **Not supported on the main page:** "Shopping is among the hardest categories to break into". The main report text does
  not say it (the fetcher read all of it). It may be on the Shopping sub-page; treat as unverified.
- Adapty Apple Ads 2026, Canada: CPT $0.96, CPA $1.58, conversion 60.54%; "CPA" is cost per download; about 10% of downloads
  never become installs. Matches. Currency is "$" unnamed (W2-aso treats it as US$, reasonable).
- AppTweak, Canada 2025: CPT $1.17, CPI $2.24, CR 56%; US Shopping CPT $0.82, CPI $1.33, CR 58.9%. Matches. AppTweak itself
  warns the Canada and US-category datasets cover different advertisers and should not be compared directly, which is
  exactly what W2-aso's "Canadian shopping CPI is between the two" does. Low impact: the verdict survives any value.

Arithmetic, line by line (my recomputation):
| Line | W2-aso | Recomputed | OK? |
|---|---|---|---|
| Decay factor (0.08/0.57)^(1/10) | 0.8217 | 0.8217 | yes |
| Paid months, 6 and 12 | 3.00, 3.83 | 3.00, 3.83 | yes |
| Monthly 12 m gross, net, contribution | 15.28, 12.46, 10.93 | 15.28, 12.47, 10.94 | yes |
| Annual net, contribution | 24.47, 19.67 | 24.47, 19.67 | yes |
| Monthly 6 m | 8.57 | 8.57 | yes |
| Blends 30/50/65% annual, 12 m | 13.55, 15.30, 16.61 | same | yes |
| Blends, 6 m | 12.62, 15.32, 17.34 | same | yes |
| "24 months about CA$18.5" and "CA$18.5 before serving costs" | both 18.5 | 12 m before serving = 18.47; 24 m after serving = about 18.6 | two different quantities happen to match; the sentence conflates them |
| Value per install base | 0.23, net 0.20 | 0.23, 0.20 | yes |
| Range "CA$0.12 (low)" | 0.12 | 0.12 before serving, 0.09 after; the base subtracts serving, the low end does not | inconsistent |
| Cost per payer table (all cells) | e.g. 122, 206, 345 to 863 | same | yes |
| Needed install-to-paid at CA$1.84 | 12.0% | 12.0% | yes |
| 1,000 organic installs | CA$230, CA$200 | same | yes |
| Creator CA$100 needs 500 installs or 7 payers | | 500, 6.5 | yes |
| Paid test CA$100 at CA$2.40 | 42 installs, 0.6 payers | 41.7, 0.63 | yes |
| PPO sample, 30% to 36% | about 1,000 per arm | 959 per arm (95%, 80% power) | yes |
| **Verdict table row "Apple Ads"** | allowed CPI CA$0.28; cheapest CA$2.2 to 3.1; "8 to 11 times" | body says CA$0.23, CA$1.84 to 3.09, "8 to 13 times" | **the table does not match the body** |
| Small Business Program net | 3.39 vs 2.79 | same | yes |

Other problems:
- **Trial comparison does not follow.** "7.1% x 34.2% = 2.4% versus 2.1% to 2.8% without a trial": 2.8% (North America) is an
  all-apps median that includes trial apps, so it is not a "without trial" figure. The arithmetic is right; the comparison
  shows nothing either way. The verdict (keep no trial) can stand on W4's power argument instead.
- **Base install-to-paid of 1.5% is above the category Pexi is actually in** (Shopping, 1.3% median, a median that includes
  hard-paywall shopping apps). Pexi's paywall is soft: 10 free scans a week may never bind for a shopper who scans a few
  items per trip. My reading: base 1.0%, plausible range 0.3% to 3%.
- **Apple Ads benchmarks are from apps with ratings and brand demand.** A one-rating app's tap-to-install will be lower than
  56% to 60%, so its CPI higher. This strengthens "never"; say it.
- **Small Business Program tax detail (search result, not opened):** Apple's help pages say remittances for Canadian sales are
  reduced by GST/HST on Apple's commission where it applies, and Canadian developers are asked for a GST/HST number. If Pexi is
  not registered, the effective commission is closer to 17% than 15% (about CA$3.31 net, not CA$3.39). Small; confirm in
  App Store Connect.
- **The single input that most changes the answer: install-to-paid.** Plausible range 0.3% to 3% (a factor of 10). At base
  payer value CA$15.3 it moves value per install from about CA$0.05 to CA$0.46. Next is the payer's monthly serving cost:
  CA$0.40 assumed; at CA$2 a month (a heavy Plus user on paid AI calls) the 12-month blend falls from CA$15.3 to about
  CA$2.6, so a measured per-scan cost matters almost as much. **Nothing in the plausible range flips the paid-ads verdict**
  (best case CA$0.46 per install against CA$1.84 cheapest CPI); what it changes is how much a free avenue or a creator post is
  worth.

### W2-cases
Spot checks:
- US Chamber Yuka page: "never paid for advertising", "10 to 20 people", 73M users (23M US), 18 employees, US$7M sales,
  profitable five years after launch, US over 31%, US conversion about 10 times Europe, premium about $10 a month. **Checked.**
  But the page is dated **3 December 2025**, and it gives **no year** for the TikTok video. W2-cases labels these "(2022)" and
  "(founder, US Chamber, 2022 to 2023)" and attributes "US TikTok moment 2022" to this page: **not supported** as dated.
- Appfigures GasBuddy: 570K downloads in March 2026, nearly 5 times February's 117K, about 29% from Canada (1 March to 10
  April), cause the Strait of Hormuz oil shock. **Checked.** Note: 31% of those were Google Play; Pexi has no Android app.
- Ibotta S-1: revenue US$320.0M in 2023, 8.2M average redeemers. **Checked** via SEC search result; the $114.8M sales and
  marketing figure was not confirmed by my search (not refuted either).
- Many Penny: see section 0. Delisted. The "closest comparable" conclusion must change from "unknown" to "did not last".
- Gofer.run is described as "March 2026, free, no numbers". The Canadian store shows gofer.run (Shopping) with **231
  ratings**, released November 2025. **Checked.** That is the best-performing small Canadian grocery entrant I found and
  nobody studied it.

Verdicts that do not follow:
- "Free earned media plus a data chart on Reddit: Do now" while W2-communities (same date) found r/PersonalFinanceCanada bans
  self-promotion and RFD bans it outside paid areas, and Test A targets "a Canadian grocery or personal-finance community"
  with a decision date of 2026-12-20, during finals, from data Pexi does not have (section 0, point 3).
- Row 1 "Build for word of mouth (... an in-product invite): Do now" versus row 6 "In-app friend invite: Later". Same file,
  opposite verdicts.
- Lesson 3 cites Many Penny as support for "independence is the product". Many Penny is now evidence that independence plus
  CA$3.99 plus press coverage was not enough.
- GasBuddy transfer: a gas price is one number on a street sign bought weekly by every driver; the surge came from a war oil
  shock. "Be ready for a price-shock surge" is fine as a cheap AI-cap alert, not as a growth expectation.

### W2-communities-press-seo-partners
Spot checks:
- MobileSyrup (Nida Zafar, 12 Jan 2024): iOS and Android app, free tier plus CA$3.99 a month, Reddit chart of 20 GTA items
  linked to r/toronto, "$141 at Loblaws, $110 at Metro, and $119 at Metro", "Via: blogTO", independence quote. **Checked**,
  all match, including the Metro duplication.
- StatCounter Canada November 2026: iOS 64.75%, Android 35.24%. **Checked.**
- Google Play: 12 testers opted in for 14 days, personal accounts created after 13 November 2023; page silent on organisation
  accounts. **Checked.**
- Dalhousie Food Price Report: W2-communities says "check whether the 2027 edition lands this week". **It landed on 3
  December 2026** (forecast: food prices up 1.5% to 3.5% in 2027, family of four up to CA$17,826.50). **Checked.** The hook
  is a day old, Pexi has no data story ready, and the headline is easing inflation, a weaker villain than 2023 to 2024.

Verdicts that do not follow:
- **"Press: a Pexi data story: Do now"** contradicts the file's own warning ("a story with thin data is the worst outcome, and
  the 1-rating app has only days of data") and W1. Should be Later, gated on a count of products with enough observed (not
  AI-estimated) prices.
- The Many Penny precedent is the only evidence for the Reddit route, and its outcome is now known (section 0).
- Android verdict uses web-traffic share as reach; fine as marked. Worth adding: the Pexi developer account is personal
  (store seller name shows the founder's own name), so the 12-tester rule applies; an organisation account might not need
  it (unknown) but needs a D-U-N-S number.

### W3 (UGC and creators)
Spot checks:
- Latka, Cal AI (15 May 2025): "paying 250 influencers", fixed monthly fees, "mid 6 figures" a month, largest "tens of
  thousands per month" for four posts, 20 to 25% to paid **or trial** in first session, 20,000 to 30,000 downloads a day.
  **Checked.** The app price ("29 per year") is the interviewer's, not the founder's.
- Content Rewards (30 Nov 2026): 650 campaigns, median $1.45 CPM, 1 in 3 at $2+, median cap $175; Apps 8 to 10 campaigns at
  $1.00 to $1.13; UGC $2.00 versus clipping $1.00; minimum $1,000; fee 10% (8% verified). **Checked.**
- Competition Act s. 74.1 penalties: the "3 times the benefit, or 3% of worldwide gross revenue" alternative is in the current
  text (from the 2022 amendments), per Justice Laws and Bureau search results. W3's "not confirmed" can be closed.

Problems:
- **Unit slip:** Locked is described as "about 0.18 downloads per 1,000 views". 1,800 downloads from 1M views is **1.8 per
  1,000** (0.18%). The later arithmetic uses 1.8, so the result is right, but the sentence is wrong by 10 times.
- **Verdict table says break-even CPM "about CA$0.40"; the body says CA$0.55 (about US$0.40).** Currency mix-up.
- **Cal AI's 20 to 25% is paid-or-trial in the first session**, compared against a 2.1% download-to-paid median. Not like for
  like; the gap is real but smaller than shown.
- **The flat-fee creator test's pass line passes a money-losing channel.** "Pass if cost per install is under CA$1.50" is
  5 to 7 times W3's own break-even (CA$0.30) and W2-aso's (CA$0.20 to 0.23), and a pass leads to "30 creators". W2-aso calls
  CA$1.84 per install "never". By W3's own Locked rate (1.8 installs per 1,000 views), 10 videos at about 3,000 views each
  give about 54 installs, a CPI near CA$5.50: the expected result is a fail, so the test is a learning spend, and should be
  sold to Jamin as that.
- **Attribution hole:** App Store Connect shows a campaign only once it has first-time downloads from **at least 5 users**, and
  credits a download only **within 24 hours** of the link tap (**checked**, Apple campaign links page). Ten small creators
  could each bring 1 to 4 installs and all show zero; the "under 10 total installs" fail line can be triggered by the
  threshold, not the creators. Needs a second channel (the "how did you hear" answer with the creator's name, or one
  offer code per creator).
- **Ambassador cash (CA$5 per friend's first verdict)** is a cash referral bonus, which W2-cases rules "Never", and is about 25
  times the value of an install. Pexi has no account and no referral attribution, so "verified first verdict" per friend
  cannot be checked today (W1).
- Yuka "85 million users ... by July 2026 (press kit)" conflicts with W2-cases (63M end 2024, primary) and US Chamber (73M,
  Dec 2025). Possible but unopened; flag as unverified.
- W3 open question 4 is mostly settled: Apple's page allows up to 10 active offers per subscription and 1 million code
  redemptions per app per quarter (**checked**), so free Plus for ambassadors via offer codes is mechanically possible.

### W4 (growth features)
Spot checks:
- Guideline 5.6.3 (Discovery Fraud), which W4 could not read: "Manipulating any element of the App Store customer experience
  such as charts, search, reviews, or referrals to your app erodes customer trust and is not permitted." **Checked** on
  Apple's guidelines page. RevenueCat's citation is accurate.
- W4 missed **5.6.4 (App Quality)**: "excessive customer reports ... such as negative customer reviews, and excessive refund
  requests" can count against the developer. That is a named cost for pushing installs before strangers' scans succeed,
  and a reason the rating prompt must never follow a failed scan.
- Offer codes: 1 million redemptions per app per quarter, 10 active offers per subscription SKU, one-time codes valid up to 6
  months. **Checked**, matches.
- Duolingo "5.6x more likely to finish their course" (blog, 6 June 2023). **Checked.** It is a correlation (people who add
  friends are more committed to begin with), not a retention effect.
- Campaign links: 5-user threshold and 24-hour window **checked**, as above.

Problems:
- **Share-link test cannot run.** It needs 200 shares per arm; W1 found zero strangers and no share event exists in the app's
  logging. Verdict should be Later: add the share event first, then test once shares exist.
- Rating test success line ("5 ratings per 100 first-verdict users") uses the wrong denominator: the prompt fires only on the
  third verdict, so count per 100 users who reached the trigger.
- "Weekly plan: Never (brand)" leans on principle. There is evidence that fits better: Pexi is in Shopping, where 59% to 66%
  of subscriptions are annual (RevenueCat). Use that.
- Wordle growth numbers differ from W3 (W3: 90 players to 2M by mid-January; W4: 300,000 early January to 2M by month end).
  Both are secondary; immaterial to any verdict.

### W7 (Quebec French)
Spot checks:
- CFIB: the translation obligation "applies to businesses with an establishment in Quebec that are targeting the Quebec
  market"; without one, "the OQLF opts for an incentive-based approach". **Checked**, W7 accurate.
- DLA Piper (June 2025): commercial advertising generally in French; other languages allowed if French is "markedly
  predominant"; the twice-the-space rule is stated for public signs and posters. On trademarks the bulletin says the
  earlier rule allowed recognized marks "registered or not" and the new rule requires registration for this use.
  **Checked**, consistent with W7.

Problems:
- "The app and the store listing are already English and French" is **contradicted by the store data** (section 0, point 1).
- "Pexi is a made-up word, not English; assumed fine" rests on nothing. Whatever the brand word, "Grocery Price Checker" in
  the 1.0.1 name is English descriptive text, so any Quebec-aimed ad shows a French name ("Pexi : ..."), which needs the
  French listing first.
- Influencer posts are an open question here and in W3; W3's creator test is Canada-wide, so either restrict it to English
  Canada or brief Quebec creators in French.

---

## 2. Contradictions between files

| Topic | File A | File B | Which to use |
|---|---|---|---|
| Value of a paying customer | W2-aso: CA$15.3 over 12 months, modelled | W3: CA$15, "assumed 4 months blended" (4 x 3.39 = 13.6), then US$11 | W2-aso's model; W3 should cite it |
| Base install-to-paid | W2-aso 1.5% | W3 2%; W4 quotes 2.1% freemium | Shopping is confirmed: about 1.0%, range 0.3% to 3% |
| Break-even cost per install | W2-aso CA$0.20 to 0.23 (table says 0.28) | W3 CA$0.30 | One number, from W2-aso's body |
| Exchange rate | W2-aso 1.38 | W3 1.4 | Either; pick one |
| What a creator must deliver | W2-aso: CA$100 must bring 500 installs | W3: pass at CA$1.50 per install (CA$300 for 200 installs) | W2-aso; W3's line is a learning line, not a pass |
| Cash rewards for referrals | W2-cases: Never | W3: CA$5 cash per friend's first verdict | Never cash; Plus time via offer code if anything |
| In-app invite / referral timing | W2-cases row 1: Do now; row 6: Later | W4: Later, at about 2,000 weekly users | Later |
| Reddit data chart | W2-cases: Do now, decide by 2026-12-20 | W2-communities: Test with cap, after reading rules and asking mods | Later, gated on observed data, after finals |
| Press data story | W2-communities: Do now | W2-communities' own text and W1: data is thin | Later, gated |
| Rating prompt trigger | W2-aso: after a great or good verdict, 3rd+ scan | W4: after any 3rd delivered verdict, never after no result | W4's (behaviour, not outcome valence; lower 5.6.3 risk) |
| Rating limit wording | W2-aso: 3 per 365 days "per app" | W4: per user | Not checked in this review; W4's open question (per device or per Apple ID) stands |
| Free trial | W2-aso: keep no trial | W4: Later; trials lift value in Utilities | Both keep no trial now; fine |
| Share link | W4: test a link in the share text | W2-cases, W3: ruling not undercut | No real conflict; W4's test is not runnable yet |
| Yuka users | W2-cases: 63M end 2024 (primary) | W3: 85M July 2026; US Chamber: 73M Dec 2025 | 73M (Dec 2025) is the latest I checked |
| Yuka price | W2-cases: EUR 9.99 to 19.99 a year | W3 and US Chamber: about $10 a month | US Chamber (Dec 2025) |
| Yuka US TikTok year | W2-cases: 2022, "US Chamber" | US Chamber gives no year; W3 says January 2022 (search summary) | Unsourced year |
| Price data Pexi holds | W2-cases: "live price ranges no flyer app can claim" | W1 and the store description: AI-estimated ranges when no price exists | Measure the split first |
| French | BRIEF, W7: English and French | Store data: English only | Store data |

## 3. Verdicts I would change

1. **French (Canada) listing** (W2-aso): stays Do now, raised to first item of 1.0.1, because it is confirmed missing; also
   declare French in the build so the store page stops saying "English".
2. **Press data story** (W2-communities): Do now -> **Later**, when the server shows enough products with observed (not
   AI-estimated) prices to make one true, dated claim. The Food Price Report hook already passed (3 Dec).
3. **Reddit data chart** (W2-cases): Do now -> **Later**, same gate, after finals, rules read and mods asked. Expect less
   than Many Penny got, since Many Penny's coverage did not keep it alive.
4. **Flat-fee creator test** (W3): keep only as a **learning spend** of at most CA$300 if Jamin wants the numbers; remove the
   CA$1.50 "pass" and the scale-to-30 step; scale only if measured cost per payer is under about CA$15. Fix attribution
   (creator name in the "how did you hear" options, or one offer code per creator).
5. **Ambassador cash per friend** (W3): drop the CA$5; Plus time through Apple offer codes only, disclosed.
6. **In-product invite** (W2-cases row 1): Do now -> **Later**, matching W4.
7. **Share-link test** (W4): Test -> **Later**; first add a share event to the app's logging.
8. **Base install-to-paid** (W2-aso): 1.5% -> **about 1.0%** (category confirmed Shopping, soft limit), range 0.3% to 3%.
   Value per install about CA$0.12; paid-ads verdict unchanged.
9. **Rating prompt** (W2-aso and W4): one rule, W4's version; add 5.6.4 as the named cost of prompting or pushing installs
   while strangers' scans fail.
10. **Weekly plan Never** (W4): keep, but on the Shopping annual-plan evidence, not on brand alone.

## 4. What the whole set misses

1. **A competitor scan of the Canadian store.** In five store searches today I found at least eight grocery price apps
   launched in 2025 to 2026 aimed at Canadians: gofer.run (Shopping, 231 ratings, Nov 2025), PriceGoose (37 ratings, Aug
   2026), SAVR (10, Aug 2026), Vynn: Grocery Price Compare (3, released 30 Nov 2026), Tally (0, Oct 2026), GroceryChop (0),
   Prix Futé : Épicerie Québec (2, Aug 2026), Price Cruncher (2). Flipp (868,573 ratings) owns "grocery price compare". Two
   readings: the base rate for this exact product in Canada is "stays tiny", and the long-tail keywords in the rename are
   contested only by weak apps, so ASO may work faster than W2-aso assumes. Nobody asked what Pexi does that these do not,
   which is what a store page and a creator brief must say. **Checked** (itunes.apple.com search, country=ca).
2. **The free limit as the conversion lever.** No file asks how many shoppers ever reach 10 scans in a week. If almost none
   do, install-to-paid sits well under 1% whatever the channel, and the paywall trigger (limit, or which feature is Plus) is
   worth more than any avenue here. Measure the weekly scan distribution of the first 100 strangers.
3. **Scan success for strangers as the gate for everything.** W1 found 2 of 2 stranger-like scans refused, and the one answer
   used an AI range. Every avenue that sends people (creators, Reddit, press, Android) multiplies that rate, and 5.6.4 puts
   a platform cost on bad reviews. One gate, stated once in the plan: a measured answer rate and observed-price share on
   strangers' scans before any push.
4. **Apple's own free channels.** App Store Connect has a featuring nomination form for new apps and updates (my memory,
   **not checked** in this review); no file mentions editorial featuring or the "Apps We Love" route, the cheapest free
   reach on iOS. Also unread by everyone: App Store Connect's impressions and page views since launch.
5. **Founder-led first 100 users.** Every avenue is remote. None proposes the founders standing in a McMaster-area grocery
   store, or a student residence, getting 30 people to scan once and watching where it fails. It costs no money, gives the
   first stranger data W1 lacks, and finds the scan-failure cases before a creator's audience does.
6. **Developer identity on the store.** The seller name shows the founder's personal name (individual account). That
   affects trust, privacy, and the Android 12-tester rule; an organisation account changes all three. Not costed anywhere.
7. **Timing.** Finals now; the January budget-resolution window is the natural first push, and the Food Price Report hook has
   passed. No file lays the avenues on a calendar against finals and the AMD internship.

## 5. Sources opened for this review
- https://www.revenuecat.com/state-of-subscription-apps-2026/ (two reads, both halves)
- https://adapty.io/blog/apple-ads-benchmarks-2026/
- https://www.apptweak.com/en/aso-blog/apple-ads-benchmarks
- https://www.uschamber.com/co/good-company/the-leap/yuka-app-organic-growth
- https://appfigures.com/resources/insights/gasbuddy-just-had-its-biggest-month-since-hurricane-milton
- https://www.sec.gov/Archives/edgar/data/1538379/000162828024012708/ibottas-1.htm (via search result)
- https://mobilesyrup.com/2024/01/12/many-peny-helps-users-find-cheapest-groceries-neighbourhood-stores/
- https://apps.apple.com/ca/app/many-penny-smart-savings/id6444689768 (404) and https://manypenny.ca (530)
- https://gs.statcounter.com/os-market-share/mobile/canada
- https://support.google.com/googleplay/android-developer/answer/14151465
- https://www.dal.ca/sites/agri-food/research/canada-s-food-price-report-2027.html
- https://getlatka.com/interviews/cal-ai-zach-yadegari-2025
- https://contentrewards.com/articles/how-to-promote-an-app-with-creators
- https://laws-lois.justice.gc.ca/eng/acts/C-34/section-74.1.html (via search result)
- https://www.revenuecat.com/blog/engineering/dont-prompt-ratings-during-onboarding
- https://developer.apple.com/app-store/review/guidelines/ (section 5.6, second half of the page)
- https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-up-subscription-offer-codes
- https://blog.duolingo.com/friends-social-features/
- https://developer.apple.com/help/app-store-connect-analytics/acquisition/campaign-links/
- https://www.dlapiper.com/en-ca/insights/publications/2025/06/quebecs-language-laws-changed-this-week
- https://cfib-fcei.ca/en/site/qc-law-14-bill-96
- Apple search service: https://itunes.apple.com/search and /lookup, country=ca (Pexi id 6821190920, Many Penny, competitors)
