# W4: growth features inside the app (research, 2026-12-04)

Everything here is provisional until the reviewer and Jamin have read it. Marks: **sourced** (link), **estimate** (whose),
**assumed** (mine). About 37 searches and fetches were used. Apple's own documentation pages (Human Interface Guidelines,
StoreKit, App Store Connect help) came back empty when fetched directly, so every claim about them rests on the search
engine's quotation of the Apple page, and is marked "via search". Verify those against Apple before building.

## 1. Verdicts first

| Item | Verdict | The one number that matters |
|---|---|---|
| Rating prompt (system dialog, at a success moment) | **Do now** (in 1.0.1 or 1.0.2) | Apple shows it at most 3 times per 365 days per user; no sourced effect size exists, so measure ratings per 100 first verdicts |
| Pre-prompt ("are you enjoying Pexi?") that decides who gets the Apple dialog | **Never** | Apple 5.6.1 bans custom review prompts; RevenueCat calls sentiment screening review gating |
| Anything given in exchange for a rating or review | **Never** | Apple can expel a developer for "incentivized" feedback (quoted below) |
| Referral program (give a friend something) | **Later**: when about 2,000 people use Pexi in a week and the first-verdict success rate is known | Duolingo's own referral program added about 3 percent new users (secondary source, below) |
| Plain native share sheet with no server-sent message | **Do now** (it is also the CASL-safe design) | Zero cost; Pexi never holds a friend's phone number or email |
| Pexi sending a message to a friend's number or email itself | **Never** | CASL liability sits with the sender and with whoever "causes or permits" it |
| Share card without a link (existing ruling) | **Test with a cap**: add a link in the share text, not on the image | No controlled evidence either way; App Store Connect shows a campaign only after 5 attributed units |
| Campaign links per creator or post (App Store Connect) | **Do now** | Free; shows installs per campaign |
| Hard paywall | **Never** for Pexi today | Median download-to-paid: hard paywall 10.7 percent, freemium 2.1 percent, Shopping category 1.3 percent (RevenueCat 2026) |
| Free trial | **Later** (needs about 14,000 paywall views per arm to detect a lift) | Trials lift LTV and retention in Utilities (Adapty 2026, vendor) |
| Weekly plan | **Never** (brand: Pexi is the one on the shopper's side) | Shopping apps are 59 to 66 percent annual (RevenueCat 2026) |
| Ads to free users | **Never** for now | No controlled study exists; Apple 2.5.18 adds required ad controls; trust is the product |
| "How did you hear about Pexi" question | **Do now** | One question; vendor response rates 50 to 95 percent, method unknown |
| SKAdNetwork / AdAttributionKit | **Later** (only when a paid ad network runs) | Not needed for organic or creator traffic |
| Apple Ads attribution (AdServices) | **Later** (only if Apple Ads is bought) | Works without ATT consent, covers Apple Ads only |

## 2. Evidence

### 2.1 Apple's text on incentives, reviews and ads (the cheapest probe, done first)
Quoted from https://developer.apple.com/app-store/review/guidelines/ on 2026-12-04 (**sourced**; the page was read to 100,000
of 114,387 characters, so sections after 5.2.5 were not read except 5.6 and 5.6.1, which came from the second part):

- Intro to Section 3: "If we find that you have attempted to manipulate reviews, inflate your chart rankings with paid,
  incentivized, filtered, or fake feedback, or engage with third-party services to do so on your behalf, we will take steps to
  preserve the integrity of the App Store, which may include expelling you from the Apple Developer Program."
- 5.6.1: "Use the provided API to prompt users to review your app; this functionality allows customers to provide an App Store
  rating and review without the inconvenience of leaving your app, and we will disallow custom review prompts."
- 3.2.2(x): "Apps must not force users to rate the app, review the app, download other apps, or other store-related actions in order
  to access functionality, content, or use of the app. Apps may otherwise incentivize users to take specific actions within
  apps (such as by completing a level or watching an ad)."
- 3.1.1: "Apps may not use their own mechanisms to unlock content or functionality, such as license keys, augmented reality
  markers, QR codes, cryptocurrencies and cryptocurrency wallets, etc."
- 2.5.18 (ads): interstitials "must clearly indicate that they are an ad ... and must provide easily accessible and visible
  close/skip buttons"; apps with ads "must also include the ability for users to report any inappropriate or age-inappropriate
  ads." 3.2.2(iii) bars "apps that are designed predominantly for the display of ads."
- No text on referral programs appears in the guidelines I could read. Offer codes and promotional offers are not described
  there; they are in Apple's StoreKit and App Store Connect documentation (see 2.3).
- RevenueCat says Apple has begun rejecting apps that ask for ratings in onboarding and cites "5.6.3"
  (https://www.revenuecat.com/blog/engineering/dont-prompt-ratings-during-onboarding). I could not read 5.6.3 myself, so this
  is **unverified** beyond RevenueCat's word.

Meaning for Pexi (**assumed**, my reading, not legal advice): a referral reward made of extra scans or of an Apple-run offer
is an in-app action Apple tolerates under 3.2.2(x); the risk Apple has shown is a custom code that swaps in a different paid
product (3.1.1, see 2.3). A reward for rating or reviewing is outside any reading.

### 2.2 Rating prompts
- **Limit**: the system shows the dialog at most 3 times in 365 days, and may not show it at all; do not call it from a button
  tap. Via search from Apple's StoreKit docs: https://developer.apple.com/documentation/storekit/requesting-app-store-reviews
  and a forum thread quoting them: https://developer.apple.com/forums/thread/684074. Developers report the cap sometimes
  seeming exceeded in production (https://developer.apple.com/forums/thread/838811, no Apple reply seen). Apple does not tell
  the app whether the dialog was shown, so "ratings per prompt" can only be estimated from App Store Connect counts.
- **Timing**: Apple's Human Interface Guidelines say "natural and happy moments" (via RevenueCat and search; the Apple page
  would not load). RevenueCat: ask "after a meaningful completed task, when the customer has had time to use the app", and "do
  not ask a satisfaction question to decide who gets a store review prompt"
  (https://www.revenuecat.com/blog/engineering/how-to-hack-your-app-store-ratings). Sentiment screening is the line; deciding
  from behaviour (for example, three delivered verdicts) is the common pattern. That distinction is my reading, **assumed**.
- **Pre-prompts**: widely sold by survey vendors (Alchemer, Braze) with one unmethodical claim of 3.0 to 4.5 stars after
  adoption (vendor, no method). Pairing it with a feedback path for unhappy users is the commonly "safer" version, but it is
  the version most likely to conflict with 5.6.1. Independent data on its lift: none found.
- **Effect size**: none sourced for requestReview itself. The only quantified link between rating and installs is NP Digital's
  index (49 companies, undated): conversion 0.96 at 4.5 stars, 0.83 at 4.0, against 1.00 at 5.0, about 16 percent relative
  (https://neilpatel.com/marketing-stats/app-downloads-vs-ratings/). Estimate, vendor, weak.
- **Failure case**: RevenueCat reports apps that collected thousands of five-star ratings in onboarding and now get rejected.
  Early-prompt ratings did not buy a durable advantage, and the enforcement risk fell on those apps.
- **Transfer test**: same product moment is unusual. Pexi's success moment (a verdict) happens standing in an aisle, often on a
  weak signal; the dialog must not cover the camera or the verdict. A "no result" or bad outcome must never trigger it.

### 2.3 Referral programs on iOS
- **Apple's tools** (via search of Apple's pages): subscription offer codes, iOS 14.2 and later; up to 1,000,000 redemptions
  per app per quarter, up to 10 active offers, one-time-use codes expire after 6 months, custom (multi-use) codes can be named,
  a customer can redeem one code per offer, redemption by URL or in-app
  (https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-up-subscription-offer-codes). RevenueCat's 2022
  post still says 150,000 codes a year, 10 active offers; the 1,000,000 figure is newer, so treat 150,000 as outdated.
- **Promotional offers** are only for current or former subscribers, need server-side signing, and RevenueCat calls them "not a
  good MVP"; the subscription extension API allows two uses a year of up to 90 days each
  (https://www.revenuecat.com/blog/how-to-build-a-referral-program-for-mobile-apps, 2022, David Barnard).
- **How RevenueCat says to do it** (same post): referee reward by separate SKU, offer code, or RevenueCat promotional
  entitlement; referrer reward by extension API, promotional offer, or promotional entitlement. Pick a reward event far enough
  down the funnel that repeating it is painful (the first purchase); claim rewards manually; keep rewards inside your own app;
  call it "not a silver bullet"; the program must be worth more than the cost of acquiring a customer.
- **App Review risk**: a RevenueCat staff answer (2026-05-21,
  https://community.revenuecat.com/tips-discussion-56/is-a-referral-system-that-unlocks-discounted-iap-offerings-not-direct-premium-access-allowed-under-app-store-guidelines-7680)
  says Apple-run offer codes are the safest, that a custom referral code showing a discounted product "might draw scrutiny",
  rejections would most likely cite 3.1.1 or 3.1.3, and some developers have passed. Their advice: generate a pool of one-time
  codes and assign one per invited person.
- **Dropbox** (the success): permanent 60 percent signup lift attributed to referrals by Drew Houston's slides; reward was the
  product itself (extra storage); the invite step was inside onboarding; about one-third of users came from referral at the
  peak (https://www.slideshare.net/slideshow/dropbox-startup-lessons-learned-3836587/3836587; the 35 percent is in the
  RevenueCat post above). Transfer to Pexi is weak: Dropbox is used daily at home with network effects (shared folders), the
  reward costs pennies, and a friend gets real value at once. Pexi is solo, in a store, and a bonus scan costs server time and
  sometimes a paid AI call.
- **Duolingo** (the stall): a LinkedIn account says a free month of Super for referrals raised new users about 3 percent and was
  "not the game-changer" (https://www.growsurf.com/examples/language-learning-referral-programs/ was the lead; the figure is a
  secondary, unverified post). Its own blog credits friends with retention (users who add friends are 5.6 times more likely to
  finish a course, https://blog.duolingo.com/friends-social-features/), which is a retention effect, not an acquisition one.
- **Fetch**: no sourced results found; I do not claim any.
- **Benchmarks** (all vendor, no stated method): Branch 12 to 20 percent share-to-install and K-factor 0.3 to 0.7; GrowSurf 8 to 20
  percent of active users share; Rivo dual-sided rewards raise participation 29 percent (retail context). Sources:
  https://growsurf.com/statistics/mobile-app-referral-statistics/ and https://rivo.io/blog/referral-program-statistics.
  Indie accounts of failure name the same causes: nobody saw the feature, reward too small, a tiny network
  (https://www.indiehackers.com/post/we-launched-a-referral-program-that-doesn-t-suck-here-s-what-we-learned-ac83577014).
- **Fraud limits**: self-referral and fake accounts appear whenever the reward is real; faking a phone number is cheap, so tie
  the reward to an Apple-validated purchase or to an Apple one-time code (a code can redeem once, per RevenueCat staff).
- **Arithmetic for Pexi** (**assumed**, using the vendor ranges above): 1,000 weekly users, 10 percent share, 3 friends each,
  15 percent install = about 45 installs. That does not pay for a build of 20 or more founder hours.
- **CASL** (**sourced**: Electronic Commerce Protection Regulations SOR/2013-221,
  https://laws-lois.justice.gc.ca/eng/regulations/SOR-2013-221/page-1.html): s.2 defines a personal relationship as individuals
  who "have had direct, voluntary, two-way communications" and where it would be reasonable to conclude they have one; s.4(1)
  excuses the first message sent after a referral by someone with a relationship to both sides if it "discloses the full name
  of the individual or individuals who made the referral and states that the message is sent as a result of the referral."
  CRTC Bulletin 2018-415 says section 9 can catch whoever provides "enabling services, technical or otherwise"
  (https://crtc.gc.ca/eng/archive/2018/2018-415.htm, via search). My reading (**assumed**, not legal advice): if the user taps
  Share and sends from their own Messages or WhatsApp, the message is the user's, not Pexi's. If Pexi's server sends the text
  or email, Pexi is the sender, and CASL consent, identification and unsubscribe rules apply. So: never upload a friend's
  number, never send on a user's behalf. I could not open the CRTC FAQ (blocked), so the commercial-message threshold (does
  the message encourage commercial activity) is not checked.

### 2.4 Share mechanics
- **Wordle**: the emoji grid arrived in December 2021 after a New Zealand player typed her result by hand; Wardle built it in
  (https://www.buzzfeednews.com/article/stefficao/how-wordle-went-viral-strategy). Growth from about 300,000 players in early
  January 2022 to over 2 million by month's end is from a secondary essay
  (https://pressbooks.cuny.edu/inspire/part/the-wordle-effect-how-five-letters-changed-the-internet/); the New York Times later
  said it brought "tens of millions" of users (https://www.aol.com/news/wordle-brought-tens-millions-users-150000203.html).
  Wardle says most players did not post. Why no link worked: the name is in the shared text itself ("Wordle 210 3/6"), one
  short word searched on Google, and it was one daily puzzle everyone shared at once. The grid was text, not an image.
  Failure case: I found none sourced; clone games show that the mechanic alone does not carry. Pexi's share card has the mascot
  and name but nothing to type, and "Pexi" is a coined word, so it depends on the App Store search working (1.0.1 rename helps).
- **Spotify Wrapped**: downloads rose about 90 percent day over day in 2022 and 60 percent in 2023; DAU about 14 and 13 percent
  (Sensor Tower, https://sensortower.com/blog/spotify-wrapped-is-on-a-roll); 200 million engaged users in about 62 hours in 2024
  (https://www.musicbusinessworldwide.com/spotify-wrapped-campaign-hit-200m-engaged-users-in-24-hours-a-19-yoy-increase).
  Transfer is poor: a yearly personal identity artifact for a base of hundreds of millions, with the link and campaign behind it.
- **Yuka**: the company says growth is word of mouth, no advertising, and it takes no brand money; a 2022 US TikTok video was a
  turning point; 20,000 to 25,000 new US users a day were quoted by the press; revenue "$7 million in sales and profitable five
  years after launch" is from the US Chamber (https://www.uschamber.com/co/good-company/the-leap/yuka-app-organic-growth) and
  foodnavigator (https://www.foodnavigator.com/Article/2022/08/10/Five-years-of-Yuka-Co-founder-talks-strategy-impact-and-evolution-of-food-scanning-app).
  What carried it was the claim (a product is bad for your health) and press, not a share card. Failure case: not found.
- **Link versus no link**: no controlled test found. Vendors (AppsFlyer, Branch) argue deep links turn shares into measurable
  growth; one frequently quoted "148 percent ARPU lift" is unsourced industry hearsay. Dark social (private messages, copied
  text) shows up as direct traffic, so without a link Pexi cannot see shares at all
  (https://sproutsocial.com/glossary/dark-social/). Deferred deep linking depends partly on the pasteboard after iOS 15
  (Branch docs, vendor).
- **Universal links**: needed for creator links, referral links and web pages. A plain App Store campaign link
  (https://developer.apple.com/help/app-store-connect-analytics/acquisition/campaign-links/) gives per-campaign counts without
  any SDK or tracking, but a campaign shows only more than a day after launch and with at least 5 attributed units (via search).
  Codes, gift cards and MDM installs show as "Unavailable".

### 2.5 Onboarding and paywall
- **Median download-to-paid** (RevenueCat State of Subscription Apps 2026, data mainly 2025,
  https://www.revenuecat.com/state-of-subscription-apps/): hard paywall 10.7 percent (top quarter above 20), freemium 2.1 percent
  (top quarter above 4.5), Shopping category 1.3 percent. Download-to-trial for Utilities 6.5 percent. Hard paywall apps
  suit "an acute problem" and capital-constrained teams; one-year retention of subscribers is close (28 versus 27 percent),
  refunds higher for hard paywalls (5.8 versus 3.4 percent, secondary).
  Case: a freemium switch halved subscriber conversion and was reverted; an established app's multistep paywall with a 7-day
  trial lifted LTV 75 percent together with other pricing changes (RevenueCat hard-paywall-vs-freemium post, 2026, anecdotes,
  confounded).
- **Why not a hard paywall for Pexi** (**assumed**): the shopper needs one real verdict to believe the app; the free 10 scans are
  the demo. A hard paywall also cuts the scans that feed shares and reviews. The 10.7 versus 2.1 gap mixes different app types
  and traffic; it is not a controlled comparison.
- **Onboarding**: Utilities has the highest median onboarding completion (89.8 percent, Adapty State of Onboarding 2026,
  https://adapty.io/state-of-onboarding/report/). Everlove test on 24,000 users: cutting 28 steps to 19 lifted completion from
  78.1 to 86.7 percent but trial starts per paywall viewer fell 18 percent, conversion unchanged
  (https://www.revenuecat.com/blog/growth/everlove-onboarding-experiment). Lesson: completion is not the goal; the first verdict
  is. Pexi has no account, so its drop-off sits between install, camera permission and first verdict, which only Pexi's own
  data (W1) can show.
- **Trial vs no trial**: Adapty (16,000 apps, 2026, vendor) finds trials lift LTV and retention in Utilities, Health and
  Education, while direct buyers are worth 16 percent more in Productivity
  (https://adapty.io/blog/free-trial-vs-direct-purchase-subscription-apps/). RevenueCat: apps with no trial rose from 28 percent
  in 2024 to 32 percent in 2026; trials of 17 to 32 days convert at 42.5 percent against 25.5 percent for 4 days or fewer. One
  app that dropped its trial roughly doubled LTV per payer, with pricing changes mixed in
  (https://www.revenuecat.com/blog/growth/should-your-app-stop-offering-free-trials). Nothing here reverses "no trial at
  launch", because Pexi's free tier already is the trial; none of it is a clean controlled test either.
- **Weekly vs monthly**: Adapty says weekly plans give 56 percent of app subscription revenue; RevenueCat: Gaming 82 percent
  weekly, Productivity 77 percent monthly, Shopping 59 to 66 percent annual (66 percent of Shopping revenue is annual), median
  monthly price US$8 and yearly US$34.80. Pexi's CA$3.99 and CA$29.99 sit well under the medians (**assumed** comparison; I did not
  convert currency). No controlled weekly-versus-monthly test found; Memrise (2016, Google blog) saw annual-only cut conversions
  20 percent but raise revenue 32 percent, a dated single case.
- **Test power** (**assumed**, simple arithmetic): to see a 2.0 to 2.5 percent conversion lift needs roughly 14,000 paywall views
  per arm. Pexi cannot run that A/B for months; use before-and-after reads and the order of the paywall, not trial tests.

### 2.6 Ads to free users in a subscription app
- No large controlled study of ads lowering subscription conversion exists in what I found. Adapty (vendor) says ad quality
  matters more than volume and that one bad ad can cause 6 to 7 percent churn; it recommends ads only for non-subscribers
  (https://adapty.io/blog/hybrid-monetization-for-subscription-apps/). RevenueCat says only about 10 percent of apps run true hybrid
  models and recommends tracking blended ARPU. Unity says careful ads need not cannibalize
  (https://unity.com/en/blog/implementing-ads-guide-format), and it sells ads.
- Flipp (the Canadian flyer app) is ad funded, but its ads are retailer promotions that are the content, sold to retailers
  (https://corp.flipp.com/); a third-party estimate puts all in-app revenue as ads (AppGoblin, estimate). It is a shopping-
  discovery product, not a price verdict.
- Yuka's moat is the opposite: no ads, no brand money, in its own words, and its premium subscription is the revenue.
- For Pexi (**assumed**): a verdict has to be independent of who is paying, or "great price" is worth nothing; an ad next to a
  "bad price" verdict from a competing retailer would break that. An ad SDK also adds tracking to disclose in Apple's privacy
  label and under Canadian privacy law, and Apple 2.5.18 adds required close buttons and an ad-report control. Ad income per
  free user is unsourced here; ask an ad network for a quote before any later test. Failure case for ads in a trust-based
  shopping app: none found, so this verdict leans on principle, not on evidence.

### 2.7 "How did you hear about us"
- RevenueCat (2025-12-16, https://www.revenuecat.com/blog/growth/how-did-you-hear-about-us-surveys): the usual options are a few
  social platforms, Friend, Other; compare weekly answers with network and MMP data to spot under-attribution; an example gap
  of 95 Meta installs a day was missed by the MMP; it warns of recall bias, that it works best with one or two social channels
  and concentrated spend, and that it is not a causal measure. No response rate is given.
- SegmentStream says 85 to 95 percent answer at sign-up against 50 to 60 percent after purchase (vendor, method unstated:
  https://segmentstream.com/measurement-engine/self-reported-reattribution). Recast claims a 90 percent gap between software
  attribution and self-reported data (vendor, not verifiable).
- Fit: Pexi has no sign-up, so ask once after the first delivered verdict, one screen, skippable (**assumed**). Options
  matched to Pexi: TikTok, Instagram, YouTube, Reddit, a friend, searched the App Store, an article or the news, saw it in a
  store, other. At small volume read it as a rough distribution, not a measurement.

### 2.8 Attribution without tracking
- Organic and creator traffic: App Store Connect sources are App Store Browse, App Store Search, App Referrer, Web Referrer and
  App Clips (https://developer.apple.com/app-store/measuring-app-performance, via search); campaign links with a campaign token
  give per-campaign counts (see 2.4). Whether these count only users who opted into sharing analytics is **unverified**; I could
  not load Apple's page.
- SKAdNetwork and AdAttributionKit exist for paid ad networks. AdAttributionKit works with the App Store and alternative
  marketplaces, SKAN with the App Store only, and both can run together; AAK is where Apple's updates are expected
  (https://developer.apple.com/documentation/adattributionkit/adattributionkit-skadnetwork-interoperability.md, via search).
  Pexi runs no ad network, so neither is needed now.
- Apple Ads (formerly Search Ads): the AdServices token needs no tracking consent, returns attribution for Apple Ads only, with a
  30 day click or 24 hour view window (via search of Apple's AdServices docs); a developer forum reports "true" returned for
  reinstalls without an ad interaction (https://developer.apple.com/forums/thread/822640). Use it only if Apple Ads is bought.

## 3. For Pexi

| Item | Cost (dollars, founder hours) | Time to first signal | Scale | Risks |
|---|---|---|---|---|
| Rating prompt | $0, 3 to 4 hours (call after 3rd delivered verdict, on the screen the shopper leaves, never on a button, never after "no result" or when a verdict failed, then at most once more after 30 days) | Ratings count in App Store Connect within a week of enough users | A few percent of users rate; 3 shows a year per user | Rejection if the prompt is custom or sits in onboarding; dialog may not show |
| HDYHAU question | $0, 3 hours | After about 100 answers | Informs every other avenue | Recall bias; tiny samples; ask only once |
| Campaign links | $0, 1 hour per creator batch | Next day, but only after 5 attributed units | Unlimited | Small sample hides itself; codes show as Unavailable |
| Share link test | $0, 4 hours | Weeks; unknown share volume today | Capped by share volume | Link on the image breaks the existing ruling; put the link in the text only |
| Referral | Build about 20 to 30 hours (assumed), plus bonus-scan cost | Months | Meaningful only with a base of thousands | App Review on codes, CASL if Pexi sends, abuse, AI-call cost |
| Ads | SDK 8 to 12 hours (assumed), no revenue figure | Weeks | Unknown | Trust, Apple 2.5.18, privacy label |

**Tests, each with a cap**
1. Rating prompt: ship in the next release. Success line: more than 5 new ratings per 100 first-verdict users in the first 30
   days and an average at or above 4.3. End date 2027-01-31, then decide on a second prompt. (Both numbers are my picks,
   **assumed**.) If the average falls under 4.0, stop prompting and read the reviews first; a prompt multiplies whatever the
   product is.
2. Share link: arm A today (no link); arm B adds a campaign link in the text next to the image for every second share (split by
   install id). Cap: 2 weeks or 200 shares each. Success line: arm B produces at least 5 attributed installs in App Store
   Connect, or the extra link demonstrably does not drop share rate by more than 20 percent. If installs cannot be seen at
   that volume, the test says nothing, which is itself the result: leave the ruling as it is.
3. Referral: not now. Start condition: about 2,000 weekly users, a measured share rate on the existing card above 5 percent,
   and a first-verdict success rate Jamin is content with. Then the simple version: native share sheet only, a one-time Apple
   offer code for the friend, extra scans for the giver after the friend's first verdict.

## 4. Open questions
- Does Apple count a bonus-scan reward or an offer code as fine? Settle by building a tiny flow and putting a line in the
  review notes; or ask Apple through App Review before building.
- The 3.2.2(x) line allows incentives for in-app actions, while 5.6.3 (as RevenueCat cites it) bans manipulating referrals;
  I could not read 5.6.3. Settle by reading the last 14,387 characters of Apple's guidelines page.
- CASL: whether a user-sent message with an app link counts as a commercial message at all (the CRTC FAQ was blocked). A
  Canadian lawyer or the CRTC's published FAQ settles it. Not needed if Pexi never sends.
- Apple's "3 per 365 days" is per what (Apple ID or device)? Apple forum, no answer found.
- Does the App Store analytics source report only count users who agreed to share? Settle by reading Apple's help page or
  checking Pexi's own units against a RevenueCat install count.
- What a free-user ad would earn per month; settle by one ad-network quote.
- Failure cases are thin: no sourced failures for share cards, Yuka-style growth, or ads in a shopping app. The verdicts on
  those lean on transfer reasoning, not on evidence.
