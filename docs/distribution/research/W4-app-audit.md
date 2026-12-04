# W4: the Pexi app today, walked as a new shopper (distribution audit)

Written 2026-12-04 from the code in C:\shin only (no web, no phone run, no sub-agents). Everything below is **read from code
and docs** unless marked otherwise. Nothing here was run on a device, so tap counts and "where someone drops off" are
reading, not measurement. All of it is provisional until Jamin and the reviewer have read it.

Paths are relative to C:\shin\app\public\js unless they start with docs, native or DEFECTS.

## 1. Verdicts first

| Item | Verdict | The one fact that matters |
|---|---|---|
| Rating prompt (the phone's own) | **Exists; wait for the next build to judge it** | The live rule asked 0 of 155 phones (review-prompt.js:22-26). The new rule (second clear answer) was committed 2026-12-03, after launch, so it is almost certainly not in the live 1.0 binary. |
| "Rate Pexi" row in Settings | **Exists, last row of Help** | you.js:479. Buried under 5 sections; opens the App Store write-review page. |
| "How did you hear about us" question | **Built, switched out of the flow: do now (cheapest measurement the app has)** | onboarding-flow.js:111 has the step (8 channels); FLOW at :158 leaves it out, so no shopper has been asked. |
| Referral / invite a friend | **Does not exist. Later** | No code, no Settings row, no share link (grep found none). Needs a landing target first. |
| Deep links / universal links | **Do not exist** | No URL scheme, no associated domains in native/ios Info.plist; the only link out is the App Store address inside the forced-update screen (remote-status.js:36). |
| Attribution (installs by source) | **None in app. Any SDK is blocked by the app's own legal text** | legal/document.js:67 says no advertising or analytics companies and no cross-app tracking. Anything that changes that is a legal and App Privacy change, so a named cost. |
| Share card | **Names Pexi, but small, with no descriptor, no link and no tracking** | Wordmark "pexi." is 42 px on a 1080 px card (share.js:251, 456-461). Share completion is not sent anywhere (see 4.7). |
| Settings screen | **Reorder around what people come to do (see section 5)** | The first things on the page are a price-range row and the torch; Plus, Rate, Help, Delete are below. |
| First run length | **Long before the first verdict: about 19 taps counted from code (section 3)** | One tap is a 4,500-word legal document at the very first screen. |

## 2. What is switched off or never drawn

Feature flags, flags.js:81-89 (values as of today):

- `centsFirstPad: true`, `onboarding: true`, `languages: true` (on).
- `feed: false`: no "I will tell you if it drops". There is no push or local-notification plugin in native/package.json
  or the Podfile, so **nothing in the app can bring a shopper back by itself**. Saved items are a snapshot, not a watch.
- `photoId: false`: no photo shutter (camera.js removes it at runtime, just after the camera template). `market: false`: Canada is pinned, so the
  Market row in Settings and the market screen are never drawn (router.js:181-197, you.js:268).
- `placeholderLabels: false`.

Hidden by developer mode: `devOn()` (dev-mode.js:47-50) returns false in any store build. It hides the Developer section
of Settings (you.js:489), the screen-tag badge, and the camera's text-reading mode (camera.js:7220; D-326 is open and asks
Aurik and Jamin whether to ship text scanning).

Hidden from the server side: `remote-status.js:46-55` can switch off watchlist, savings, pastscans, removed, share,
correct, centsfirstpad and feed without a release, and can force an update (minVersion) that points at the App Store.

Screens that exist and are never drawn (D-329, DEFECTS.md:618, plus what I found):

- `setup` (screens/setup.js, the "Pick your Pexi" attitude screen): registered in main.js:74, but nothing routes to it
  (firstScreen, onboarding-flow.js:231-243, never returns it). Dead.
- `market` (flag off), `savings` (no row anywhere; the handler at you.js:689 has no button), the 26 welcome steps outside
  FLOW (trial, plans, social proof, rating and reviews, "heard", "tried other apps"; onboarding-flow.js:102-146).
- Eight buttons never drawn (D-329): keepit, pad-reopen, watch, outcome ("What did you do?", camera.js:1283 area), notnow,
  market, savings, shoot. The `outcome` row is the one that was meant to be seen.
- `PUBLISHED_FIGURES = {}` (onboarding-flow.js:66): the social-proof screens (shopper count, rating, reviews) cannot show
  anything until real figures are put there, which is the right default.

## 3. The path, screen by screen

Order of first launch (main.js:136-146; onboarding-flow.js:158, 231-243): **Agree, Welcome, Gender, Frequency, Shops,
Permissions, How Pexi works (4 cards), Camera.**

| # | Screen | What it does now | Words the shopper sees (English) | Where it can lose or confuse someone |
|---|---|---|---|---|
| 1 | Agree (screens/agree.js:139-172) | The router guard (main.js:136) puts this first. Full legal document, one switch, one button. Accepting records consent, sets location and photos consent true, syncs to the server. | Title "Terms, Privacy and Data". Switch "Help improve Pexi" with "Let Pexi learn from how you use the app, such as which screens you open, to make it better. Pexi works the same either way." and "Untick it, or turn it off later in Settings, any time." Line "Typed searches are sent to Anthropic's Claude to estimate prices." Button "Accept and continue." | The first thing a new shopper sees is about 4,570 words (counted from legal/document.js:35-283, English) before the Pexi name or promise. No way forward except Accept. Not measured, but this is where a cold install is most likely to leave. |
| 2 | Welcome (onboarding.js, a1) | Mascot, name, promise, one button, and a Skip. | "PEXI", "Know a good price before you pay." Button "Get started". Link "Skip the rest". | Good. One line, one button. |
| 3 | Gender | Optional question; Continue waits for an answer, "Prefer not to say" counts. | "Choose your gender" / "This helps us understand who shops with Pexi." Female, Male, Other, Prefer not to say. | Two taps that give the shopper nothing. It is Aurik's choice for "user data" (decisions.md, 2026-11-22). Apple 5.1.1 note in onboarding-flow.js:144-146. |
| 4 | Frequency | One choice. | "How often do you go grocery shopping?" Once a week or less / 2 to 3 times a week / 4 or more times a week. | Fine; says "grocery". |
| 5 | Shops | Multi-choice, needs at least one. | "What do you usually shop for?" Groceries & Everyday Essentials, Apparel & Footwear, Electronics, Health, Beauty. Hint "Pick all that apply". | This invites people to pick apparel and electronics, which Pexi knows least about (the camera later says it "works best on packaged groceries", camera.js:3643). It sets a wider promise than the product keeps. |
| 6 | Permissions (permissions-panel.js:77-92; onboarding.js, a24) | Two switches. Each tap triggers the iPhone's own dialog. Camera uses getUserMedia, location a rough fix. Continue is never blocked. A "See a demo scan" link loads a demo result with a DEMO badge. | "Enable camera & location permissions to scan and compare local deals". "Camera access, for scanning". "Location access, for store prices". Denied: "Camera access was not allowed on this device." and "Location access was not allowed on this device. Turn it on in Settings to see store prices near you." iOS text: "Pexi uses the camera to read barcodes and product labels, on your phone, so it can check the price." and "Pexi uses your rough area, only if you allow it, to tell you what an item usually costs near you." (native Info.plist:27-30). | The shopper can skip both and reach a camera with no permission. The camera then draws a fake shelf (a35). "Compare local deals" is a different promise from "is this price good". The demo scan is the only place a shopper sees a verdict before the real thing. |
| 7 | How Pexi works (guide.js:30-35, 86-87) | 4 cards, Skip on every card. | "Scan the barcode: Point the camera at the barcode and press the barcode button. Pexi reads it in a second." / "Add the shelf price: Type the price on the tag. Pexi checks it against what that product usually sells for." / "Get the verdict: Great, good, reasonable or bad, with the going rate beside it. Save the ones you want to keep." / "Barcode won't read? Type the product name instead." Button "Start scanning". | Card 1 says "press the barcode button"; the camera's own coach line says "Point at a barcode, then tap its green box." (voice.js:1323). Two instructions for one act. |
| 8 | Camera (screens/camera.js:2773-2850) | The app. Gear top left (Settings), wordmark, "?" (replays the guide), a scan-count pill, a viewfinder, a Barcode / "Type name" strip, torch, round barcode button. | Pill: "10 of 10 free scans left" (ui-strings.js:164; drawn only when the server sets a limit). Coach: "Point at a barcode, then tap its green box." After 4 s with nothing: "No barcode to scan? Type the product name." One-time 9 s note: "Works best on packaged groceries at Loblaws, No Frills, Metro, Walmart and Save-On-Foods." | The free-scan cap is on the first camera screen, before a single scan. The scan-count pill taps through to Plus (camera.js:5884). |
| 9 | Price pad (camera.js ~4000, a49) | A barcode read does **not** give a verdict yet. It opens a pad first. | "What's the shelf price?" Digits fill from the right ($4.99 is 4 9 9). Skip. If Pexi knows the product but holds no price: "No price here yet: add the shelf price and Pexi will know it next time." | The shopper must read and type the tag price to get the verdict word. Skip gives only a range. First verdict cost is here. |
| 10 | Verdict sheet (distributionSheet, camera.js:1666-1790; a38-a40) | Zone word, tag price, range, an estimate label, a bell chart, Save. | "Great price" / "Good price" / "Reasonable price" / "Bad price" (ui-strings.js:349-352). "Pexi's estimate". "On the tag". "Usually $x to $y". Button "Save it" (becomes "Saved"). Half-open: "Fix Results", "Share". Full: "Was this verdict right?" thumbs, "Done". | The verdict words are Great, Good, **Reasonable**, Bad (the brief says "fair"). Share is in the half-open part of the sheet (a39), not on the first look. |
| 11 | Typed search (camera.js, chip "Type name") | Type a name, pick from up to 3 matches, then the pad, then the verdict. | Chip "Type name". Input "Product name…". "Which one is "x"?" / "None of these". Too broad: "Too many products match that name. Add a brand or a size". | Typed searches are free and uncounted (paywall-strings.js:18). A name with no price falls to Claude (named on the Agree screen). |

### Taps from install to first verdict (counted from code, not run)

Agree 1 + Welcome 1 + three questions at 2 each (pick, Continue) 6 + Permissions (2 switches, 2 iPhone dialogs, 1 finish) 5
+ guide Skip 1 = **14 before the camera**. Then barcode button 1 + pad (3 digits, confirm) 4 = **19**. Through all four guide
cards, 22. Add one per extra shop-picker use. decisions.md says "8 taps through Skip (J1)" on 2026-11-22 (decisions.md ~3172),
which was before the one-document Agree screen (2026-11-25) and counted a different path; I could not reproduce 8. Treat 19 as
"about", plus or minus two.

Gap: 6 of the 14 pre-camera taps (the three questions) give the shopper nothing back, and the Agree document is a seventh
thing to read before the camera. Only the permission step is needed for the product to work. How long this takes a real
shopper is unmeasured.

## 4. What distribution needs, and what the app has

### 4.1 Rating prompt (searched: requestReview, review, rating, InAppReview)

- Exists: review-prompt.js, the platform's own prompt through the native plugin `InAppReview` (iOS Podfile:14;
  native/capacitor.config.json). No Pexi-drawn "rate us" dialog and nothing given for rating; the header says why (App Store
  removal, Play policy, Competition Bureau: review-prompt.js:5-12).
- Rule in the repo now (review-prompt.js:14-20, 40-48, 112-122): asks about one second after the shopper **closes** the answer
  sheet, when the camera is idle, if: the answer was a confident non-bad one (great, good, reasonable, or the typical price with
  no shelf price), no thumbs-down or correction on it, **at least the second such answer** (same visit counts), the scan
  before was not a miss, and 120 days since the last ask.
- Called from camera.js:5546 (`answerClosed`) with the session noted at :2947.
- Evidence on the old rule: "0 review_asked among 12,140 events from 155 phones" (review-prompt.js:22-26; sourced to the live
  server by the repo author, I did not re-query it). Commit 902b07a is dated 2026-12-03, after the 2026-12-02 launch. The
  copy of the app inside native/ios is gitignored build output and has no review-prompt.js at all, so I cannot tell from the
  repo which rule is in the binary on the App Store. Treat it as: the live 1.0 asks almost nobody, the next build asks sooner.
- Weak points: (a) a "win" includes a range with no shelf price and no verdict word (`zone: 'none'`, review-prompt.js:97), so
  the first two asks can follow a shopper who has not yet seen a verdict word; (b) the platform rations itself (the file says
  three a year) and shows nothing in TestFlight, and the only event recorded is "asked", not "shown" (review-prompt.js:32-34);
  (c) the second answer can land inside the first visit, before the shopper has used the app anywhere but at home.
- "Rate Pexi" row (you.js:479; plus-config.js:107-110): opens `apps.apple.com/app/id6821190920?action=write-review` in a new
  window. I did not verify that id against App Store Connect and did not test how the iPhone wrapper opens a `target=_blank`
  link.

### 4.2 "How did you hear about us"

- Built: step 6 `heard` (onboarding-flow.js:111-112), English "Where did you hear about us?" with the why-line "This helps us
  reach more shoppers like you." Options: App Store, TikTok, Instagram, Google, Friend or family, Facebook, X, TV
  (onboarding-strings.js:72 and the lines after). French exists. Answers write to the device store and to the events queue
  (`recordAnswer`, onboarding-flow.js:251).
- Not asked: FLOW (:158) is `welcome, gender, frequency, shops, permissions`. Aurik's ceiling is five screens (R-77).
- My read (opinion): for a launch with no ad budget and a video test on borrowed audiences, "which channel did this person
  come from" is worth more to the plan than "gender". Swapping one for the other keeps the five-screen cap. That is Aurik's
  and Jamin's call; I have not changed anything. Missing from the option list: Reddit, YouTube, a store flyer or in-store
  sign, a teacher or school group, and "Other". Add before use or the answers will be forced.

### 4.3 Referral or invite

None. No Settings row, no share-a-link, no invite code for shoppers. `app/src/invite.ts` is an API door code for the server
(its header says "a bouncer, not a login"), unrelated to referrals. Nothing in a first-run, a verdict, or a paywall screen asks
the shopper to bring anyone.

### 4.4 Deep links, universal links, URL schemes

None. native/ios/App/App/Info.plist has no CFBundleURLTypes and there is no entitlements file in that folder (listing at the
time of reading); capacitor.config.json has `hostname: localhost` and no associated domains. The router reads `?s=<screen>`
(router.js:441-444) but only inside the app's own webview, so no outside URL can open Pexi or a product. A shared card cannot
open the app. Only outward link in code: `APP_STORE_URL` in remote-status.js:36, shown on a forced update. Store support
and legal pages are on github.io (plus-config.js:48-51; docs/store/listing.md:86).

### 4.5 Attribution (searched: attribution, utm, source, SKAdNetwork, AdServices, appsflyer, branch)

No attribution of installs by source in the app, the native project or the server. `app/src/attribution.ts` is **data
credit** (Open Food Facts and so on), not marketing. grounded.js:37 states "no utm_" on outgoing links, on purpose.
legal/document.js:67 (shown on the Agree screen): "Pexi does not show ads, does not use advertising or analytics companies
(RevenueCat is used only to manage subscriptions), and does not track you across other companies' apps or websites." So
a third-party attribution tool has a named cost (that sentence, the App Privacy answers in docs/store/listing.md ~95-107,
and review risk). I did not check whether App Store Connect's own source numbers (search, browse, web referrer, app referrer)
or campaign-tagged store links would need any change to the app; from general knowledge they need none, but that is
**assumed, not checked here**.
The only built-in source signal is the "heard" question (4.2) and the server's invite name on a device record
(`invite.ts` header), which applies to API doors, not to store installs.

### 4.6 Share card (share.js; a73)

- Reached from the verdict sheet's half-open actions: "Share" (camera.js:795, 1763, 1952; click at :6234-6244). The Share page
  is headed "Post it" (ui-strings.js:741) with buttons "Share", "Save the image", "Copy as text", "Back to camera"
  (share.js:612-618). On iPhone the native share sheet takes the PNG plus text (lib/native-share.js:82-104).
- Image: 1080 x 1350 PNG (share.js:41-42). Contents: the mascot face, the verdict word ("Great price" and so on), "Pexi's
  estimate" with a figure, Pexi's one-line sentence, the product name, two boxes "ON THE TAG" and "ELSEWHERE" with prices,
  a confidence label, the small wordmark "pexi." bottom left (`'pexi'` plus a pink full stop, share.js:456-461), and the date
  bottom right. The code comment says "No link, on purpose."
- Text sent with the image (share.js:474-483): "Pexi says: Great price (estimate)." / product name / "On the tag: $x" /
  "Elsewhere: $y" / Pexi's line. It names Pexi twice, but gives no store link, no site, no "price checker".
- Does it name Pexi clearly? Yes in the sense that the word is present; **no** in the sense that a stranger scrolling past
  would know what Pexi is or where to get it. The wordmark is about 4 percent of the card's height; there is no descriptor line.
  The share-with-no-link ruling (decisions.md:58-63, Wordle reasoning) is a decision, not a defect. Its own "Reverses if" line
  is "measured shares are high and installs from them are near zero", and **neither number exists** (4.7).
- Fixed on 12-03/12-04 but not yet in a phone build: D-334 (label touching headline), D-333 (share visit recorded when it was
  not drawn). The line under the label still repeats the estimate (D-334, wording).

### 4.7 Measurement of sharing

`shareCount` is a counter in the phone's own store (share.js:709; store.js:107). It is not sent as an event. No other file
reads it. The router's `screen_view` event (track.js:189-205) records that the Share page opened, not that anything was
shared. The ruling's own test cannot be run today.

### 4.8 Other growth surfaces found

- The paywall (section 6) is the only place a shopper is asked for money. No "tell a friend" anywhere.
- Store listing text is in docs/store/listing.md (name today "Pexi", renamed in 1.0.1 to "Pexi: Grocery Price Checker").
- Progress (progress.js:119-154) shows scans this week, "Less than the typical shopper" and a chart; nothing in it is
  shareable.

## 5. Settings (the You screen), in order, with what each does

Screen id `you`, title "Settings" (ui-strings.js:783; tab bar label `nav_you`). Reached by the gear at the camera's top left
(camera.js:2773) or the page bar. Code: screens/you.js. Order on the page:

| Order | Section heading | Item (label as shown) | What it does |
|---|---|---|---|
| 1 | Prices | "Price ranges" (value: "Great 20% · Good 10% · Bad 20%" style) | Opens, in place, three questions: unit "Percentage (%)" or "Dollar Amount ($)", then "How far below the middle is a great price for you?", "...a good price for you?", "How far above the middle is a bad price for you?" Chips. Sets where the verdict words cut. (you.js:258-266; ui-strings.js:717-731) |
| 1 | (hidden) | "Market" | Country picker. Not drawn: `market` flag off (you.js:268). |
| 2 | Scanning | "Torch": Auto / Off | Segmented control. (you.js ~296) |
| 2 | Scanning | "Switch on below this brightness" | Slider, only when Auto. Hint "A lower setting waits until it is darker. It starts at the level Pexi uses." Off hint: "The torch stays off, and the camera says when it is too dark to read." |
| 2 | Scanning | "Haptics" switch | "A light tap when you press something, and a short buzz when an answer lands. On by default." (you.js:309-321) |
| 3 | Look and language | "Theme": System / Light / Dark | Segmented control. |
| 3 | Look and language | "Language": English / Francais (each in its own language) | Switches the whole app; caption "The interface and everything Pexi says. Prices and product names come from the catalogue and are shown as it holds them." (you.js:349-363) |
| 4 | Pexi Plus | "See Pexi Plus" | Opens the paywall screen. |
| 4 | Pexi Plus | "N of 10 free scans left this week" (or "Pexi Plus: 100 barcode scans a week") | Information row, appears after the server answers. |
| 4 | Pexi Plus | "Manage or cancel subscription" | Opens Apple's subscriptions page (plus-config.js:92). Shown to every iPhone user, subscribed or not. |
| 4 | Pexi Plus | "No scan limit." | Only if the server sets no limit. |
| 5 | Privacy and data | "Help improve Pexi" switch | Same switch as the Agree screen. |
| 5 | Privacy and data | "Typed searches to Claude" switch | "When Pexi has no price for words you typed, they can go to Anthropic's Claude AI for an estimate. Off, Pexi answers from its own prices." |
| 5 | Privacy and data | "Terms, Privacy and Data" | Opens the 4,570-word document with a Back (agree.js read-only mode). |
| 5 | Privacy and data | "Delete my data" (value "Email") | Opens an email to usepexiapp@gmail.com with the device id filled in. |
| 6 | Help | "How Pexi works" | Replays the 4 cards. |
| 6 | Help | "Watch the welcome again" | Replays the onboarding flow. |
| 6 | Help | "Help and contact" (value "Email") | Opens an email, with the app version in the body. |
| 6 | Help | "Report a wrong price" (value "Fastest fix") | Opens the in-app correction form (a71). |
| 6 | Help | "Rate Pexi" | Opens the App Store write-review page. |
| 7 | Developer | "Show screen tags", "Send picture to Claude" | Developer mode only; never drawn in a store build. |
| 8 | (footer) | "Server updated 2026-12-03 14:12" | The server's start time, shown to everyone (you.js:84-93, 505). |
| bottom | Page bar | Progress / Scan (+) / Settings | Progress holds "All past scans" and "Saved items" (progress.js:153-154), not Settings. |

### What a person comes to Settings to do, against what it offers

My list of reasons, inferred (no user testing): subscribe or stop paying; change language or dark mode; turn off the buzz;
find the saved items or old scans; get help or tell Pexi a price is wrong; delete data; leave a rating; learn how it works.

Where the page serves them:

- **Subscribe or cancel**: fourth section, but the cancel row shows to non-subscribers and the count row only appears after a
  network answer.
- **Saved items and old scans**: **not on this page.** They are two rows inside Progress. A shopper who looks for their saved
  list in Settings will not find it (decisions.md ~3211 counts Saved as 3 taps from the camera).
- **Language, dark mode, haptics**: spread over three sections (Scanning, Look and language). Haptics sits in Scanning.
- **Help vs feedback**: three overlapping rows (Help and contact by email, Report a wrong price in-app, and "Fix Results" on
  each verdict sheet), plus two tutorial rows (How Pexi works, Watch the welcome again).
- **Rate**: the last row of the second-to-last section.
- **Tune-ups** (price ranges, torch level) own the top of the page. "Price ranges" asks about "the middle" while the verdict
  sheet says "typical price" and "Usually $x to $y", so the same idea has two names. Last changed on 2026-12-03
  (decisions.md ~3265, gap 106) by folding the 21 chips into one row; that cured length but not order or the two names.
- **Row types are mixed** with no visual rule: segmented controls, a slider, three switches, in-place accordion, rows that
  open a screen, rows that open Mail (marked only by the word "Email"), rows that open the App Store or Safari (not marked).
- **Nothing in Settings invites a share or a rating before the bottom**, and no "What's new" or "About Pexi" exists.
- The "Server updated" footer is an engineer's stamp (D-268 F31 already shortened it); a shopper cannot act on it.

Not changed: this audit only reads. If Jamin wants the page re-done, the reasons above give the order: Plus and your saved
things first, language and look, help and rate, privacy, then the tune-ups. That ordering is my opinion, not tested.

## 6. Paywall and Plus (paywall.js)

- Entry points: the scan-count pill on the camera (camera.js:5884); an "N free scans left · Get Pexi Plus" line on the verdict
  sheet when 3 or fewer free scans remain (scans-left.js:20, 98-117); the limit-spent screen when the server refuses a scan
  (camera.js:5525-5535, event `scan_limit_hit`); Settings, "See Pexi Plus".
- Words, plans screen: heading "Check every price in your cart". Steps "Free: 10 barcode scans every week." / "Pexi Plus: 100
  barcode scans every week, enough to check your whole cart." / "Cancel anytime: In your Apple ID settings, at least 24 hours
  before it renews." Rows "Pexi Plus Monthly, CA$3.99 a month" and "Pexi Plus Yearly, CA$29.99 a year, about CA$2.50 a month,
  billed once a year" (yearly preselected, paywall.js:196-198). Button "Subscribe". "Restore purchases". Fine print: auto
  renewal text, "Sold by Jamin Xu (Pexi). Contact: usepexiapp@gmail.com. Refunds are handled by Apple.", Terms and Privacy links.
  Prices come from the store's strings (plus-config.js:70 holds the display fallback CA$3.99 and CA$29.99).
- Limit-spent: "That is all of this week's scans.", "10 of 10 used", "Typing a name still works and everything you saved is still
  here. More scans on <day>.", "Check every price in your cart with Pexi Plus: 100 barcode scans a week.", a "Type a name
  instead" link; Pexi's line "I am out of free scans until <day>."
- Plus-spent (100 used): "You have used this week's 100 Pexi Plus scans." plus the type-a-name way out.
- No trial: a trial tab and "Start my N-day free trial" only draw if the store reports a trial on the plan
  (`trialDays`, paywall.js:147, 340ish); at launch there is none.
- In a browser: "Subscribe in the app".
- Drop-off notes: the shopper first meets the cap as a pill on the first camera screen and sees the Plus offer by name only
  once at 3 left or at 0; a user who hits 0 on a weekend in a shop lands on a full screen with a close button. Typed searches
  stay free, which is the main thing keeping the cap from stalling a shopper. All of this is from code.

## 7. Saved, watch, past scans, progress (retention surfaces)

- Save: the "Save it" button on the first look of a verdict (camera.js:1741; label "Save it" becomes "Saved"). Keyed on the
  barcode, with Pexi's estimate stored as the usual price. List: screens/watchlist.js ("Saved", per-item "usually $x", "under
  the usual", "over the usual", swipe to remove, "Recently removed" holds removed items for a limited number of days, ui-strings.js:610).
- Because `feed` is false and no notification plugin exists, a saved item never tells the shopper anything. There is no reason
  to reopen the app except the next shop.
- Progress (progress.js; Progress tab): "Scans this week", "Less than the typical shopper", a chart, "Recent scans", "All past
  scans", "Saved items". Empty: "No scans yet. Tap + to scan your first item." The chart needs the shopper to mark a scan
  "Bought", a second act that the verdict screens do not point at (the `outcome` row is one of the never-drawn buttons, D-329).
- Streaks, badges and leaderboards: none, matching the ruling (decisions.md).

## 8. Reasons the audit may be wrong or thin

- No phone run. Tap counts and "first sight" claims are from reading the render code and strings.
- I did not open the two big files end to end (camera.js is 7,253 lines). The sheet contents come from the template and string
  functions I read; there may be states (refusal, low-confidence, errors) with different words.
- The "0 of 155 phones" figure comes from a comment in review-prompt.js, not from a query I ran.
- The App Store product page id, and how the iPhone wrapper opens external links, were not verified.
- I did not check Android or Google Play; the brief says it is not known to be live there.

## 9. Open questions

1. Is the rating-prompt rule in the build on the App Store today? Settled by: the 1.0 binary's bundled files (look for
   `review-prompt.js` in the IPA) or a count of `review_asked` events after 12-03 from the server.
2. How many installs get past the Agree screen, past each question, and through the permission step? Settled by: the events
   `onboarding_step`, `agreement`, `guide_done` per device already queued by the app (onboarding.js, guide.js, agree.js:97);
   a funnel query on the server, not a code change.
3. Should the "heard" question replace gender in the five? Settled by: Aurik and Jamin; it costs one edit to FLOW
   (onboarding-flow.js:158) and a longer option list.
4. Does the share card carry enough to recruit, with no link? Settled by: first adding a `share_done` event (the
   `shareCard` result at share.js:706-709 already returns native, web or dismissed) and counting it.
5. Do campaign-tagged App Store links need any app or legal change? Settled by: App Store Connect documentation, outside this
   audit's scope.
