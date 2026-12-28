# Pexi app changes for distribution (phase 5 specs, 2026-12-04)

From the audit of the app as it is (research/W4-app-audit.md, read from code, not run on a phone) and the growth-feature
research (research/W4-growth-features.md). Each spec says what changes, why it raises installs, answered first scans or paying
shoppers, how it is measured, and what it must not break. Nothing here is built yet. Each goes through the exhaustive test and
a release, as every change does. **His call** marks a choice that reverses an earlier ruling or belongs to Aurik.

Order: S1 to S4 ship together as 1.0.2 (January); S5 to S8 after, as the avenues that need them start.

## S0. The store page in French (not an app screen, but first)

The App Store page shows English only; no French (Canada) listing exists in App Store Connect (Mac read-back 12-04), and
Apple's store data lists the app's language as English (REVIEW). Add the fr-CA localization (name "Pexi : Prix d'épicerie",
subtitle, keywords, description, What's New) through the API before 1.0.1 is submitted; the listing does not need a new
build. Separately, the build declares only English (Info.plist has no CFBundleLocalizations and no fr.lproj, checked
12-04), which is why the store says "English" and why the phone's own permission dialogs stay English for a French
shopper. Declaring French needs a new build, so it goes in 1.0.2.

## S1. The first run reaches the camera in about 8 taps, not about 19 (**his call**, and Aurik's on the questions)

**Today:** Agree (a 4,570-word document) then Welcome, Gender, Frequency, Shops, Permissions, How Pexi works, Camera; then a
barcode tap and a price pad before any verdict. About 14 taps before the camera, 19 to the first verdict (audit section 3).
Six of them are three questions that give the shopper nothing back.

**Change:**
- Agree, then Welcome, then Permissions, then the camera. The agreement stays first, with one button (ruling "One agreement
  opens the app"), but shows what the ruling itself describes: the button, the two plain lines (scans recorded, product names
  to Claude) and the full document a tap away, instead of the whole 4,570 words on the screen.
- The questions move to after the first verdict, one per visit, on the camera's idle state: "How did you hear about Pexi?"
  first (S2), then how often they shop. Gender stays only if Aurik still wants it for user data; Shops is dropped or limited to
  groceries, since it invites apparel and electronics, which Pexi knows least about.
- How Pexi works stays one tap away ("?"), not in the path; the camera's coach line already says what to do.

**Why:** every screen before the first answer loses people, and the first answer is the moment a shopper decides Pexi works.
**Measure:** per new device, the share that reaches a first verdict, and the time from first launch to it (events exist:
consent, screen_view, scan). **Must not break:** consent before any data leaves the phone; the permission dialogs naming Pexi.

## S2. "How did you hear about Pexi?" is asked (cheapest attribution the app has)

**Today:** built (onboarding-flow.js:111) and left out of the flow. **Change:** asked once, after the first verdict (S1), or
in the first run in place of Gender if S1 is not approved. Options: App Store search, TikTok, Instagram, YouTube, Reddit,
News, Friend or family, School or campus, In a store, Other. During a creator test, each creator's name is a choice too
(campaign links show nothing under 5 installs). French too. The answer goes to the events queue already wired.
**Measure:** response rate; installs by channel each week (SYSTEMS, the weekly numbers). **Must not break:** five-screen cap.

## S3. The rating prompt asks after a real verdict

**Decided 2026-12-27 (Aurik): not taken.** The second-clear-answer rule stays (docs/decisions.md).

**Today:** the repo's new rule (second clear answer, 2026-12-03) is in build 16, so 1.0.1 carries it. One weak point: a
"win" includes a range with no verdict word (review-prompt.js:97). **Change:** count only answers with a verdict word
(great, good, reasonable) and no thumbs-down, and never in the first visit's first five minutes. Apple's own dialog only; no
"do you like Pexi?" screen (Apple 5.6.1). **Measure:** review_asked per 100 first verdicts; ratings count in App Store Connect.

## S4. Sharing says what Pexi is, and is counted

**Today:** the card's "pexi." wordmark is about 4% of its height, with no descriptor; the text names Pexi but not where to get
it; whether a share completed is never recorded (audit 4.6, 4.7). **Change:**
- Card: a footer line "Pexi · grocery price checker" (French: "Pexi · vérificateur de prix d'épicerie") at readable size.
  Still no link on the image (the ruling stands for the image).
- Event share_done (completed or cancelled) sent with the existing events queue. This comes first: the no-link ruling's own
  reversal line needs a share count before it can be tested.
- Later, once shares are counted: a test arm whose text ends with "Pexi on the App Store" plus the store link (campaign
  token), the other arm unchanged. **His call** to run it.
**Measure:** shares per 100 verdicts; App Store Connect installs from the share campaign link (campaign token in the link).

## S5. Settings ordered around what people come to do

**Today:** tune-ups own the top; Plus is fourth; saved items and past scans are not on the page; "Manage or cancel" shows to
people who never subscribed; Rate is last; an engineer's "Server updated" stamp is the footer (audit section 5).
**Change, top to bottom:**
1. **Pexi Plus**: the scans-left line, then "Get Pexi Plus" or, for subscribers only, "Manage or cancel".
2. **Your scans**: "Saved items" and "Past scans" (same screens Progress opens).
3. **Share and rate**: "Tell a friend about Pexi" (the phone's share sheet with one line and the store link; Pexi never holds
   the friend's number or email, which keeps CASL off it) and "Rate Pexi".
4. **Look and language**: Language, Theme, Haptics.
5. **Help**: How Pexi works, Report a wrong price, Help and contact (rows that open Mail say so).
6. **Privacy and data**: Help improve Pexi, Typed searches to Claude, Terms, Delete my data.
7. **Tune-ups**: Price ranges (renamed in the verdict's own words, "typical price"), Torch.
Footer: the app version only. **Measure:** taps to Saved; Plus opens from Settings. **Must not break:** every row present today.

## S6. Campaign links for every post and creator

No app change: App Store Connect campaign links (provider and campaign tokens) on every outside link, one token per post,
creator or story. Shown in App Store Connect once a campaign has 5 installs. Lives in SYSTEMS (links register).

## S7. Universal links (later, when a creator test or press needs a link that opens a product)

Needs a web address Pexi controls for Apple's association file. The current pages are on github.io, which only works at the
root of a user site. A custom domain costs about CA$15 to CA$25 a year (**his call**, spend). Until then links go to the App
Store listing, which is enough for installs.

## S8. Referral reward (later, at about 2,000 weekly users)

"Give a friend a month of Plus" through Apple offer codes, giver rewarded only when the friend gets a first verdict. Not
before there is a base to refer from (research: referral adds a few percent to an existing base). S5's plain "Tell a friend"
row comes first and costs nothing.

## Not specced, on purpose

- In-app ads: not now (DECISIONS).
- A hard paywall or counting typed searches: the offer questions are in DECISIONS for him.
- App Clip: later (DECISIONS).
