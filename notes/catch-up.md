# Catch-up: what changed, and what each person has to do

Read at session start by any Claude session on Shin, so its human hears what changed while they
were away and what they have to set up. Newest day first. Each day has **To do** (named person,
steps that need a human) and **What changed** (for the session to explain in plain words).
Never put a secret here: links with codes and tokens travel privately between Jamin and Aurik.

A session that has told its human everything under a day adds a line to that day's **Read by**.

**Not current.** This is a dated log; each entry records what was true on that day, not today.
RULINGS.md holds current rulings and NOW.md holds current state; where an older entry below states
something as if it still holds (a call count, a model tier, a free-scan number), it is history, not
state, and RULINGS.md/NOW.md win on any disagreement.

---

## 2026-12-29 (Aurik's PC): a saved item can be checked again, and a dead end on the subscription screen

### To do
- **Whoever has the iPhone, on the next build:** (1) open a saved item and tap "Check a new price": the price pad opens on it. (2) With the free scans used
  up, tap "Type a name instead" on the subscription screen: the name field opens.
- **Aurik, read this French** (drafted by Claude): *"Vérifier un nouveau prix"*.
- **Jamin:** three short questions in `comms/messages/2026-12-29-aurik-to-jamin-us-store-and-next-build.md`.

### What changed
- "Type a name instead" went to a plain camera, for everybody who ran out of scans. It opens the name field now.
- A saved item can be checked at a new price without the package. It uses one scan, and what was saved does not change.

### Read by
- Aurik (in the session that wrote it)

## 2026-12-27 late (Aurik's PC): an example for a first visit with nothing to scan

### To do
- **Whoever has the iPhone, build 23, if it is built from this commit or later:** on a fresh install, before scanning anything, tap "Nothing handy? Try one" under
  the hint. It shows a Kraft Dinner example marked DEMO; "Scan something real" goes back. After one real scan the offer is gone.
- **The same phone, second thing to check:** save an item, close Pexi and open it again. It should say the item and its usual price, with "See saved" under it.
- **Aurik, read this French** (drafted by Claude): *"Rien sous la main ? Vois un exemple"*, *"C’est un exemple, pas un vrai prix. Aucun scan utilisé."*,
  *"Scanner pour vrai"*, *"Gardé : Kraft Dinner. D'habitude environ 1,49 $."*, *"Voir mes articles gardés"*.
- **Jamin, on the server, first thing:** Aurik's pushes since 12-27 22:17 are not live. The server may still be watching your GitHub:
  `comms/messages/2026-12-28-aurik-to-jamin-server-may-still-watch-github.md`.
- **Everyone, before a push:** `node scripts/server-gate.mjs` runs the same checks as the server, plus the screen tests.

### What changed
- A first visit with nothing to scan can see an example answer. It uses no scan and is not kept in Past scans.
- Opening Pexi again with something saved greets you with it and its usual price. The price is the saved one, not a new lookup.
- The rating prompt stays as it is: after the second clear answer, first visit included.
- The price pad's French said "visez"; it says "vise" like the rest.

### Read by
- Aurik (in the session that wrote it)

## 2026-12-27 night (Jamin's PC): what Pexi gets wrong, looked at as a whole

### To do
- **Whoever has the iPhone, build 23** (asked of the Mac): (1) press Check price with a paper price tag in view: the pad offers "Use $4.99 from the tag".
  (2) A tag with a member or card price: no offer, you type. (3) Close a price pad with the X, hold up something without a barcode, press Check price: it looks at the
  new thing. (4) At a Btrust, or any shop that prints its own tags: scan the bars on a packaged item's tag, it should name the product; then a loose fruit's tag, it should
  name the fruit and offer the price per lb. Shoppers still have the first store version, so the App Store comes after this run.
- **Aurik, two screen ideas:** the example for a first visit is built (entry above). The saved item that comes back with its price is built too (12-28).
  Of 4 real App Store phones, 2 got a price on the first visit and none has come back since Dec 14.

### What changed
- Two weekly price loads had been failing. Fixed and rerun: Canadian store prices now run to 26 December, reported ones to 24 December.
- Packs were priced twice over (Coca-Cola 12 x 355 mL showed $141.99). Fixed.
- A package Pexi already has shop prices for is priced by those, not by Claude's guess, which runs about 15% low.
- Beauty, pet and household barcodes are looked up too, and 3.9 million product names (was under 1 million) are on our own server.
- The price pad offers the price it can see on the tag, and a texture is no longer called a barcode.
- Aurik's pushes go live on their own now: the server reads GitLab, with a key that can only read.
- Kroger's prices stay (Jamin, 12-27: "do not swithc off kroger"), with the risk in their terms written down.
- A price typed by one shopper still waits for three phones: 18 typed prices so far, from 3 phones, nearly all tests.

- Jamin sent 25 photos of shop tags. Pexi turned away the bars on nearly all of them, because that shop leaves off the last digit; it now works the digit out.
  Loose produce is named from the words, its price per lb is offered, and a pack covered in small print keeps its name and size.

### Read by
- Jamin (in the session that wrote it)
- Aurik (2026-12-27 late)

## 2026-12-27 (Aurik's PC): more edge cases, and why the server is behind

### To do
- **Aurik, on the iPhone:** the nine steps under 2026-12-26, then two new ones on the first build after 22: (1) scan a barcode, close the
  price pad with the X, hold up something with no barcode and press Check price: it must look at the new thing. (2) In Removed, restore
  something you saved by typing its name.
- **Done 2026-12-27, Aurik approved it.** This French (drafted by Claude, in the app after the next build): *"Ton achat est passé. Pexi Plus est en cours d’activation.
  S’il n’est pas actif dans quelques minutes, touche Restaurer les achats."* and *"Ton achat est en attente d’approbation. Pexi Plus s’activera
  dès qu’il sera approuvé."* The French terms were checked line by line against the English: every clause and number is there.
- **Aurik, by 2027-01-12:** the age-rating form in App Store Connect. The answers are the second table under "Age rating questionnaire" in
  `docs/store/listing.md`.
- **Jamin, on the server:** `comms/messages/2026-12-27-aurik-to-jamin-server-behind-main.md`.

### What changed
- After you closed a price pad, the scan button kept bringing that product back. It now looks at what is in front of it.
- A price you typed is no longer lost when the server is busy, and is filed under the shop you typed it in, not where you were later.
- If Apple took the payment and Plus is slow to start, Pexi says so and never offers to sell it again.
- Coming back to Pexi now finishes what was waiting. Before, it had to be closed and opened again.
- Restore and Delete work for items saved by name, and a pasted invite message finds its own code.

### Read by
- Aurik (in the session that wrote it)

## 2026-12-26 evening (Jamin's PC): what Pexi says when it can't give a price

### To do
- **Jamin or Aurik, on a real iPhone, build 22 (asked of the Mac on 2026-12-26):** press Check price at (1) a sign, (2) a receipt, (3) a package from
  across the aisle, (4) the same package while moving the phone, (5) a bank card. Each should give one line about that very
  problem and leave the camera open, and none should use a scan. The blurry line is the one to watch: on test photos it catches
  about half of the blurry ones.
- **Aurik:** these are your screens, changed on Jamin's word. `comms/messages/2026-12-26-jamin-to-aurik-no-price-endings.md`.

### What changed
- Every miss used to open "What is it exactly?" with a box to type in, a road sign included. Now a sign, a receipt, a blurry or
  far picture and a personal card each get their own line and the camera stays open. Two in a row show three things that work.
- A brand Pexi has never heard of still gets a price for that kind of thing, and the answer usually says so. When Claude insists it
  knows the brand, the line is left out: the other way round, Pexi told people nobody had heard of Nutella.
- An invented brand is never shown as a famous one, a thing named without a price is asked about once more, and a blank price is
  never kept.
- One shared limit had stopped every shopper on the live address together at 200 presses in ten minutes and 1,500 a day (D-373). Fixed.
- Something for sale it can't name says "I don't know this one yet" with the name to fix. That is now the only one that asks for typing.
- A bank card or an ID card is spotted on the phone. Its words are not sent and its picture is not kept.
- The camera line, the first walkthrough card and the store listing all say "a barcode, a price tag or a package".
- Each miss is counted. `node scripts/miss-report.mjs` lists the products to add first and how many people press again.
- iPhones on iOS 16.0 to 16.3 most likely could not open builds 7 to 21 at all (D-372). Fixed for build 22.

**Read by:**

## 2026-12-26 (Jamin's PC): one press answers anything with words on it, U.S. products, and three setup faults

### To do
- **Jamin or Aurik, on a real iPhone, build 21:** press Check price at five things with no barcode in view (a shelf tag, a
  shoe box, a tool, a cereal front, a sign). The first four should be named and priced; the sign should ask what it is and
  cost no scan. Then tap "Not it? Fix the name" on one: the new answer costs no scan.
- **Same phone, build 21:** scan a barcode Pexi does not know with the name in view (it should price it with no typing); switch to
  another app and back (the camera picture should fill the screen).
- **Aurik:** these are your screens, changed on Jamin's word. `comms/messages/2026-12-26-jamin-to-aurik-one-press.md`.

### What changed

- Check price reads the words on a thing when there is no barcode, and Claude names and prices it. One answer is one scan.
  The words are never typed into a field while the shopper is typing, and there is no list of titles to choose from.
- Everyone sees the agreement once more, because words read by the camera can now go to Claude. A shopper who had switched
  that off stays off. The picture never leaves the phone.
- Every named U.S. product is in the U.S. names file. Most of the ones it lacked were already named by a live lookup, so this is
  speed and independence, not new coverage.
- **No more broad guess.** Pexi shows a price range only when it is about the item. With nothing to go on it shows no number,
  uses no scan and gives the next step (RULINGS). This ends the two calls Aurik made on 2026-11-01.
- A barcode nobody knows goes straight on to the words on the package, in the same press. A case is priced as a case. A typed
  name nothing matches answers in seconds, not 12. The camera picture is laid out again when the app comes back on screen.
- Setup's demo works on a phone again, the Settings row is "Setup instructions", and the light is called "flash" everywhere.

**Read by:** Jamin

## 2026-12-25 evening (Jamin's PC): six problems Jamin saw on his iPhone

### To do

- **Build 19 (1.0.1) is on TestFlight** (12-26, on Jamin's word; 44fa3c61), internal testers only, all five simulator cases
  green. Build 18 is still the one attached in the App Store; nothing is submitted.
- **Jamin or Aurik, on a real iPhone, build 19:** the nine-step check below (read 19 where it says 18), plus: cover the camera, shine a light, cover it again (the flash comes back);
  brush the screen with two fingers (nothing zooms); on a product Pexi doesn't have, scan its package text (build 20 replaces this, see 12-26).
- **Jamin:** after that check, say whether 19 replaces 18 for Apple's review.
- **Aurik:** these are your screens, changed on Jamin's word. `comms/messages/2026-12-25-jamin-to-aurik-six-phone-fixes.md`.

### What changed

- Automatic flash comes back on when it gets dark again after a bright light. It used to stay off for the session.
- The last setup screen has a third switch, "Automatic flash". It starts off.
- A package text button is on the name step in the phone app. The phone reads the name; no picture leaves it. It reads Latin
  letters only, and has not been tried on a real package.
- The phone app's page can no longer be zoomed.
- A product with too few prices gets a range built on similar items: the real price was inside it 73% of the time, against 31%.
  The column of prices with no names is gone from under it.
- "Which one is pocky?" shows each thing once, with "More matches" for the rest.
- Nothing here was seen on a phone.

**Read by:** Jamin

---

## 2026-12-25 (Jamin's PC): scans take under half the time

### To do

- **Done 12-25 (Jamin):** usepexiapp@gmail.com forwards. UptimeRobot checks the public address every 5 minutes and emails when it is unreachable or reports a problem.
- **Jamin:** the server's own alarms (a refused update, a failed backup or price load) come from Healthchecks and reach only your personal Gmail. Add usepexiapp@gmail.com there (Integrations, email) so Aurik gets them too, and check UptimeRobot's alert contact is that address: its 12-25 alert was addressed to your personal one.
- **Jamin or Aurik, one of you is enough: the iPhone check of build 18 (1.0.1), about 15 minutes, before it goes to Apple.** Use a phone in Canada with the App Store version of Pexi on it. Say what looked wrong and at which number; "all fine" is a full answer.
  1. Before updating: save one item in the App Store version. Update to build 18 from TestFlight. The saved item is still there.
  2. Delete Pexi, install build 18 again, open it. Read every prompt: each names Pexi. On the first screen press Disagree: it stays there and says why. Then Accept.
  3. Refuse the camera and refuse location. Pexi still opens, and a typed search gives an answer. Allow the camera in the iPhone's Settings and come back: it scans.
  4. Scan three groceries. The torch does not flicker, the frame's corners are clear, the answer shows where your price sits between low, typical and high. Type a price with the keypad: nothing sits under the keyboard.
  5. Save an item, swipe a Saved row (no grey bar at its right edge), and look at Progress, Past scans and Settings: the bottom bar is at the bottom, no words show through it.
  6. Dark mode on: the same screens read well, and the sleeping Pexi on an empty list has its zZ.
  7. Force-quit and reopen. Then airplane mode and scan: it says the connection is gone, and comes back when it is.
  8. Buy Plus (a TestFlight purchase is free) and press Restore. Then the largest text size: the main buttons can still be read and pressed.
  9. Have someone call during a scan. After the call the camera works.
- **Aurik:** on the next build, check the camera once: the barcode reader now loads while the first picture comes, and with an answer on screen the light is checked every 180 ms, so the torch may react a quarter of a second later.

### What changed

- **A push to main is a deploy.** The Oracle server checks main every 30 seconds, runs the tests and restarts by itself when they pass; this session's speed work went live that way on 12-25 (an earlier version of this note said nothing was deployed, which was wrong). Restarts are shorter once the next daily Kroger load has made the list of standing prices.
- On invented data, a first scan went from 51 to 20 ms, 20 scans at once from 636 to 312 ms, and the warm-up after a restart is about a third shorter. Every answer compared was the same. Not measured on the live server.
- The same typed search asked again is answered from memory. It is forgotten when the catalogue file changes or a source is switched off. First searches are no faster.
- A shelf of about 120,000 prices or more no longer crashes the estimate (D-350).
- A restart reads one or two rows per price that has not changed, not every day ever loaded. On 16 to 30 days of invented loads the two big reads take about a quarter to a fifth of the time, with the same answers. The daily Kroger job keeps the list up to date.
- The server keeps the price file for two nights and everything else for seven. The first good night after a deploy removes the older price copies there; the off-site copy still holds 15 days.
- `optimize/` holds the benchmark, every experiment, what was rejected, and how to run the next cycle.
- Aurik's note about the answer-key test: here it passes in the app suite run alone. It went red once when the catalogue suite ran beside it, because that suite touches data files (D-351). That is not the timeout Aurik saw.

## 2026-12-23 (Aurik's PC): polish-loop while build 18 waits

### To do

- **Jamin:** build 18 from 04192825 or later picks up the three fixes below on top of everything asked on 12-22. The live server still needs today's main.
- **Jamin:** `app/test/answer-key.test.ts` failed once in the full suite on Aurik's PC (two barcode lookups past its 5 s timeout) and passed 10 of 10 run alone. Load on that PC, most likely; worth one full run on yours.
- **Aurik:** one question on Progress (in NOW.md). GitLab sign-in works again on the PC (both remotes took every push today).

### What changed

- The first screen's line above Accept no longer has the "Help improve Pexi" row showing through it (D-348, 4a8f1a2).
- In dark, the sleeping Pexi on empty lists has his zZ back (D-349, f757484).
- How Pexi works goes back with the same round chevron as every other page, not the word "Back" (04192825).

**Read by:** Aurik

---

## 2026-12-19 (Aurik's PC): polish-loop, GitLab sign-in lapsed

### To do

- **Aurik:** sign in to GitLab again on the PC (`git -C C:\dev\shin-main fetch origin` in his own PowerShell). Until then this PC's commits are on GitHub only.
- **Jamin:** the next build carries 374328a with everything since 12-09.

### What changed

- The welcome questions' back control is the same chevron as every other back in the app (374328a).

**Read by:** Aurik

---

## 2026-12-10 (Aurik's PC): the Apple rule

### To do

- **Jamin: the next build**, which also carries everything from 12-09.
- **Jamin: `test/scan-scale.test.ts`** fails on Aurik's PC, run alone too: a scan took 33 ms with 400,000 prices and 6 ms with 2,000. It passed earlier the same evening, so it may be that PC's load; worth one run on yours.
- **Whoever installs it:** on a fresh install, scroll the first screen: no words under Accept. After a priced scan, the price is the first thing on the sheet and the chart clears the Save button.

### What changed

- When a design choice is unclear, sessions do what Apple would do (decisions.md 2026-12-10).
- The answer sheet leads with the price, then the verdict word; a long price no longer runs under Pexi's face (362acba).
- The first screen's pinned footer is part of the page: no black box in dark, no text scrolling out under the button (79d2245).
- How Pexi works shows all four dots (4308272); Progress's links carry chevrons (fbd0d3d); Past scans and Recently removed say their title once (b368b68); Progress's dollar total no longer counts up (efc9b42).
- This replaces the three rulings asked of Aurik on 12-09: C2 built, C3 and C4 dropped.

**Read by:** Aurik

---

## 2026-12-09 later (Aurik's PC): the Cal AI pass

### To do

- **Aurik: three Cal AI rulings** (polish-loop ledger): C2 the verdict sheet as Cal AI's result page (big number first, a quiet "Fix results"), which redoes the 12-04 glass sheet; C3 a percent ring while Pexi looks up a price (the percent would be invented; the bell timing is ruled); C4 Progress's top as one big ring card with three small cards under it (restructures his 11-22 Progress).
- **Jamin: the next build** carries these on top of D-341 to D-345.
- **Whoever installs it:** fresh install, Progress shows one card with Pexi asleep and a Scan button; after a scan the numbers roll up and each row has a time chip; Settings opens on the Plus card.

### What changed

- polish-loop has a Cal AI pass (section 4b): every loop takes one to three gaps from a ledger of Cal AI patterns and builds them inside the rulings (no streaks, no savings claim, photo off).
- Progress with no scans shows one card: Pexi asleep, a line, a Scan button (6021351, c590255).
- Progress's two big numbers roll up from zero when it opens (e9b2970); reduced motion shows them still.
- Each Progress row says when it was scanned, in a small chip beside the name (b02d6c6).
- Settings opens on a Pexi Plus card, 'Check every price in your cart' over a 'See Pexi Plus' pill (f23b91b).

Read by: Aurik

---

## 2026-12-09 (Aurik's PC): Progress on a first visit, the price-ranges line

### To do

- **Jamin: the next build** carries D-344 and D-345 on top of D-341 to D-343.
- **Whoever installs it:** on a fresh install, Progress shows the two cards, one "Mark a scan as Bought" line and Recent scans, with no empty chart; Settings' Price ranges never starts a line with a dot.

### What changed

- D-344 (920781d): before the first Bought mark, Progress leaves the chart panel out (it only repeated the hint over range buttons that did nothing) and draws the $0.00 quiet, not brand pink. It all returns after the first buy.
- D-345 (d5bec54): the Price ranges summary can wrap only after a dot, English and French.

Read by: Aurik

---

## 2026-12-08 (Aurik's PC): the walk in French, the camera frame on short screens

### To do

- **Jamin: the next build** carries D-343 on top of D-341 and D-342.
- **Whoever installs it on a small Android (or any short screen):** first visit to the camera, the
  "Works best on..." line sits above the scan frame, not across its corners, and the frame does not touch
  Pexi's line above the buttons.

### What changed

- `scripts/phone-walk.mjs --lang fr` walks every screen as a fr-CA phone (French labels). First French walk: 0 problems.
- D-343: on a 568-tall screen the first-visit tip covered the frame's top corners for nine seconds. The frame
  now centres below a note and shrinks to fit while one is up (9684a7a). Two walk checks guard it.

Read by: Aurik

---

## 2026-12-07 (Aurik's PC): phone walk, Settings tab bar fixed

### To do

- **Jamin: the next build** carries two fixes to Settings (D-341, D-342) on top of everything since build 16.
- **Whoever installs it:** open Settings and Progress. The bottom bar sits at the bottom, scrolls with
  nothing showing through it, and the "Settings" heading is not covered. Light and dark.

### What changed

- New `polish-loop` skill and `scripts/phone-walk.mjs`: every screen on five emulated phones (320 to 430 px,
  Safari's and Chrome's engines, both themes), screenshots read by eye, faults fixed and pushed one at a time.
  Aurik, 2026-12-07: "create a debug and polish workflow that ensures pexi is running. test the app on my
  device on the smartphone option".
- D-341: Settings' tab bar was drawn over the top headings on every phone since 791c7b3 (a stray `</div>` in
  the torch section closed the page). Fixed b7b9b02; a new test checks every screen's sections balance.
- D-342: the glass bar was 88-90% see-through and rows read through the tab labels again. Opaque, 70ed621.

Read by: Aurik

---

## 2026-11-30 (Aurik's PC): pre-build sweep, build 15 asked

### To do

- **Jamin / the Mac: build 15 from e595db2 or later** (comms note `2026-11-30-aurik-to-mac-build-15-from-e595db2.md`),
  upload only. It is the first build with the depth pass, AND-8 and D-286 to D-293.
- **Whoever installs it:** the five phone checks in that note (status bar icons, camera glass, keycap pad,
  Progress first buy, Settings mail rows).
- **Jamin:** the two Windows reds are unchanged (D-262 preview test, scenario check EBUSY).

### What changed

- Before every build ask, Aurik's sessions now run a pre-build sweep: the full gate, Safari-engine,
  fake-camera and accessibility sweeps (light AND dark), minor faults fixed and pushed one at a time,
  then the ask. Aurik, 2026-11-30: "before you message his mac, double check pexi and tweak any minor
  bugs, continuously push and commit. then once that is done request the build. make this into a workflow".
- Fixed: Settings rows that open mail were underlined beside rows that were not (5bb0984, D-293).
- The accessibility sweep runs in either scheme (`A11Y_SCHEME=light|dark`) and centres text before
  measuring it; a fixed tab bar was being read as a label's text (e595db2).

Read by: Aurik

## 2026-11-29 (Aurik's PC): consent ruling recorded, status bar icons, two reds on Windows

### To do

- **Jamin: the next build (iOS 15 / Android) from newest main, b6dc72f or later.** It carries the
  status bar change below and everything since build 14 (the depth pass, your Oracle cutover work).
- **Whoever installs it, on a phone:** open the camera in both Pexi themes and with the phone's own
  light/dark setting opposite to Pexi's: the clock and battery must be readable (light icons over the
  black camera, dark icons on light screens). Seen only in unit tests and one emulator log line.
- **Jamin: two tests red on Windows,** details in his comms note: the scenario check (renames the open
  prices.db, EBUSY) and the D-262 preview test in catalogue-first-route (red on clean main too).

### What changed

- RULINGS.md now says what the app does since 11-25: one Terms, Privacy and Data document, Accept and
  continue, one optional pre-ticked "Help improve Pexi" switch; Aurik's 09-14 "consent off until
  answered" moved to docs/decisions.md as reversed on Jamin's word (a66b04a, 2934d5a).
- The phone's status bar icons follow the screen (8666639, AND-8): light over the camera, the theme in
  force elsewhere, through Capacitor's SystemBars. On Android WebViews older than 140 Capacitor still
  pads a strip under the bar in the window colour; current phones are past that.
- GitHub mirror caught up with GitLab (it was 32 commits behind).

Read by: Aurik

## 2026-11-26 (Aurik's PC): the UI depth pass

### To do

- **Aurik or Jamin: the App Store Connect API key.** Build 14 archived on the Mac but Apple refused the
  upload twice ("Unauthenticated", key 98VUK7UL9Y). Check App Store Connect, Users and Access,
  Integrations; a revoked or expired key needs a new one on the Mac. Until then no build carries anything
  below. The next build should come from newest main.
- **Whoever installs the next build:** look at the camera's glass buttons, the price pad and Progress on
  the phone. None of this has been seen on an iPhone, only in Chromium at iPhone 13 size.

### What changed

- **New stylesheet, loaded last: `app/public/css/screens/depth.css`** (Aurik: "pexi just looks flat").
  It owns shadows, glass and light falloff, using new tokens in tokens.css (sheen, grad-*, elev-1..3,
  glow-brand, glass, ambient). It only adds background-image and box-shadow over the fills other files
  set, so contrast is measured on the same flat colours as before. A screen file never needs to know it.
- The camera's glass controls now blur on iPhones before iOS 18 (they lacked -webkit-backdrop-filter).
- Fixed: the pad's shop row is announced with the shop it shows (D-286), range rows with nine choices
  wrap (D-287), a first Bought mark draws a real line on Progress (D-289), the bad-buys note's off-palette
  red (D-290). The a11y sweep is at 0 problems; its pixel check reads gradients correctly now.

Read by: Aurik

---
## 2026-11-14 (Jamin's PC): build 7 used in a store; screen problems for Aurik

### To do

- **Aurik: two new rulings (RULINGS.md):** a barcode is scanned only when the shopper taps its green
  outline, every barcode in view outlined, nothing opens by itself; the price pad opens on "Is this a
  good price?".
- **For now front end is mainly Aurik's and backend Jamin's** (Jamin 2026-11-14). Not exclusive: when a screen blocks other work, Jamin's side builds it (Jamin 2026-11-15).
- **Aurik: seven screen asks in comms/messages/2026-11-14-jamin-to-aurik-produce-and-unknown-barcodes.md:**
  say what Pexi knows before the price pad (new ruling; `priceKnown` on the preview), offer typing
  wherever a scan finds nothing, show a saved shopper price and the running count (`contributed`,
  `pricesAdded`), steer first scans to the chains and aisles Pexi knows well, break a run of misses,
  an amount for by-weight products. Server halves are live; only 27% of real scans had a shop price.
- **Aurik: the four asks in comms/messages/2026-11-14-jamin-to-aurik-screen-problems-from-the-store.md:**
  hide every feature that is off (text scanning was Jamin's example), the answer sheet layout from the
  Nutella screenshot, less scrolling, and "I need a connection" only for a real connection failure.

### What changed

- **Phones that said yes to Claude reached nothing from 2026-11-06 to 2026-11-14**: the server never
  allowed the header that answer adds. Fixed on the server (ddd1ec3); the hourly probe and the CORS test
  now send it.
- **scripts/e2e-phone-live.mjs** runs the packaged app at https://localhost against the live server
  across every Claude/location/language setting.

Read by: Jamin

---

## 2026-11-06 (Aurik's PC): Jamin's 13 App Store changes are in code

### To do

- **Jamin: the list in the 2026-11-06 message in comms/messages, in its order:** the RevenueCat key on
  the Mac, pull and restart, `node src/embed-all.ts` in `catalogue/` on the real catalogue, publish
  the four `docs/store/` pages, answer the three questions in `docs/store/quebec-transfer-note.md`,
  then build 4, screenshots, a sandbox purchase, the limits, App Store Connect.
- **Jamin: two calls.** Whether to delete the abandoned typed text already on the Mac (it otherwise
  ages out at 12 months), and whether Quebec needs a French first run (the app is pinned to English).
- **Whoever installs build 4 first: check the app is not blank.** The phone build's content security
  policy has only been run in desktop browsers, and against the server's header rather than the tag.
- **Aurik: does build 3 still crash?** Still open from NOW.md.

### What changed

- **Anyone could claim Plus; now nobody can without RevenueCat.** With no key on the server nobody is
  Plus, paying subscribers included, so the key has to go on before the limits do.
- **The shutter log is off**, and capped when on. **Only a scan's own device can change its price or
  outcome.** **Developer-only routes need the device's secret**, not just a listed id, and the routes
  that took a device on its word now check it.
- **Limits per network address:** every API request (1,200 per 10 minutes, 15,000 a day), and free
  barcode scans (30 a day, only while the free limit is on), so a new device id does not reset it.
- **A full content security policy and no source maps**, and two unescaped strings on the refusal
  sheet are escaped.
- **Words a person deleted or never sent are no longer recorded.** New rows only; see the call above.
- **Retention is real** (`app/src/retention.ts`, on the daily timer): request logs 90 days, usage
  events 12 months, device id off scans, ratings and shopper prices at 24 months. Migration 21 lets
  the database accept that one edit and still refuses every other. Backups and stdout are outside it.
- **A new first screen nothing gets past:** the 18+ and terms tick, and a yes or no on sending product
  names to Claude, nothing preselected. No still answers, with a broad guess; the You screen changes
  it. The server makes no Claude call without `x-shin-claude: 1`, so older apps get broad guesses.
- **"Pexi's estimate" sits beside every verdict word**, including the share card.
- **Policy and terms rewritten to match, with French versions and the person in charge named**, plus
  a Quebec transfer note. All drafts for the legal review; not published.
- **Open Icecat names are out of vector search** and out of the next index build.
- **Checked:** app 2,056 tests, ux 533, catalogue 554, price 429, typecheck in all three, and a fresh
  install walked in desktop Chromium, with the content security policy also checked in WebKit. **Not
  checked:** any phone, the live server, the real catalogue, real RevenueCat, the MediaPipe reader
  under the policy, and the label by eye.

### Read by

- Aurik (Windows PC), 2026-11-06

---

## 2026-11-05 (Jamin's PC): Pexi 1.0 goes to App Review with working subscriptions; build 4

### To do

- **Aurik: read this.** Jamin decided on 2026-11-05 to submit Pexi 1.0 to App Review with working
  subscriptions (Pexi Plus, CA$3.99 a month or CA$29.99 a year, as RULINGS.md "Pexi Plus pricing and
  free scans" sets them). Nothing about the scan limit, the server settings or Gemini changed.
- **Jamin, before the build is made: the RevenueCat public iOS key must be in
  `native/config/revenuecat.config.json`** (another session is setting up RevenueCat and the App
  Store products). With an empty key the Pexi Plus screen says plans are unavailable.
- **Jamin: make TestFlight build 4** from this push or later (version 1.0.0, build number now 4),
  and in App Store Connect enter the App Privacy answers from `docs/store/listing.md`, which now
  include Purchase History.

### What changed

- **The Pexi Plus screen meets App Review guideline 3.1.2.** Each plan shows its title, the store's
  own price and its billing period (from the RevenueCat offering). It states that the subscription
  renews automatically unless cancelled at least 24 hours before the period ends, and that it is
  managed in Apple ID settings. Restore Purchases and links to the Terms of Use and Privacy Policy
  are on it. If the plans cannot load it says plans are unavailable and offers Try again and
  Restore; it is never an empty sheet. The benefit line says only "unlimited scans".
- **Terms and Privacy links everywhere open the hosted pages** at xu826jamin.github.io/pexi. The old
  pages in `app/public/legal/` (they said exact GPS and photos to Gemini) are deleted, French
  twins included; their screen tags a103 to a106 are retired. There is one English copy now.
- **The privacy manifest was rewritten** to the App Privacy answers in `docs/store/listing.md` (all
  linked, no photos) plus Purchase History through RevenueCat; a test compares the two. The hosted
  privacy page and terms now describe the subscription.
- **Tests:** `app/test/paywall-review.test.mjs` pins the paywall states (plans, failed, restore).

### Read by

- Aurik (Windows PC), 2026-11-06

---

## 2026-11-01 (Aurik's PC): broad guesses are saved, typed misses get one, back closes a sheet

### To do

- **Jamin: the TestFlight crashes (D-250).** Aurik's TestFlight check crashes noticeably, and the
  PC cannot reproduce it (WebKit sweep, 35 buttons, 0 crashes). Send the build number and the
  crash reports from App Store Connect (TestFlight, Crashes); the steps are in the 2026-11-01
  message in comms/messages.
- **Aurik: for each crash, write down the screen, the tap, and whether the app closed or went
  white.** Then share the matching `Pexi-...` or `JetsamEvent-...` file from Settings, Privacy and
  Security, Analytics and Improvements, Analytics Data.
- **Jamin, or the Mac session: pull and restart, then on a phone type a name nothing matches
  ("kraft dinner original 225g", Skip, None of these, Search with the words as typed).** It should
  answer "No price for ... yet" with $2.78 to $36.02 and "A broad guess", and it should then be
  in Past scans. On Android, press back with any sheet open: it should close the sheet, not the app.
  None of it has been tried on a real phone; all of it was checked in a desktop browser at phone size.
- **Jamin: the TestFlight build** still waits from the 30 October message; it should now be built
  from this push or later so the phone gets these fixes as well as the D-249 crash fix.

### What changed

- **A scan with only a broad guess is now saved** (D-240, Aurik's call). Past scans and Saved show
  the name, "A broad guess" and the range, never a verdict word or a typical price. Its sheet gets
  Save, Fix, Share and the thumbs like any other answer, and the You screen counts it.
- **A typed name that matches nothing now gets the broad guess** (D-241, Aurik's call), the same
  wide range a barcode with no prices gets, instead of no range.
- **Back closes an open sheet** (D-242). Before, back from a verdict left the app.
- **Typed search no longer lists two rows that read the same** (D-245): "oreo" lists Oreo,
  Oreo 40 x 22 g and Oreo Thins on the real catalogue.
- **The bell is faster** (R-89, Aurik's yes): it finishes drawing with the sheet (260 ms, was about
  1.5 s) and a better answer moves it in 360 ms (was 620).
- The live server was checked today: it answers, and its barcode reader carries the D-249 fix.

### Read by

- Aurik (Windows PC), 2026-11-01

---

## 2026-10-28 (Aurik's PC): a bug hunt; the broad guess stops saying "Great price"

### To do

- **Jamin or Aurik: order the open bugs from the walk** (DEFECTS.md D-240, D-241's server half, D-242, D-245). The two that
  need a product call: what a Past scans or Saved row shows for a broad guess (D-240), and what a
  typed name that matches nothing should answer (D-241).

### What changed

- **An item Pexi holds no prices for no longer reads "Great price" (D-239).** Its answer is the
  wide $2.78 to $36.02 guess, and any cheap item used to land "Great" against its middle. The
  sheet now leads with the item's name, the range and "A broad guess".
- **The share card's range matches the sheet's** (D-243): both ends rounded the same way.
- **A typed name that matches nothing no longer asks to be typed again (D-241).** It says "No price
  for “<the words>” yet" and its one button is Scan the barcode. The server still gives that route
  no range at all, which is open.
- **"% off" and "N for $" no longer push "Price it" off the bottom of the screen (D-247).** The
  number field now sits beside the two pills. Measured in a desktop browser at six phone sizes;
  nobody has tried it on a real phone.
- **On the bell, a price past the chart's edge has its label above the curve, not across it (D-244).**

### Read by

- Aurik (Windows PC), 2026-10-28

---

## 2026-10-27 (Aurik's PC): the price pad fits short phones, and the camera is asked for once

### To do

- **Jamin, or the Mac session: pull and restart, then on a phone (ideally the installed TestFlight
  build and Safari) type a price on the pad and go camera -> Saved -> camera a few times.** Check
  "Price it" shows without dragging the sheet, and the phone does not ask for the camera again.
  Nobody has tried either on a real phone yet; both were measured in a desktop browser at phone sizes.
- **Jamin or Aurik: the bell's timing (R-89).** Two UX tests still fail: they ask the verdict bell to
  finish moving in 400 ms and finish its first draw in 260 ms; today it takes 620 ms and 1,480 ms.
  Shortening it changes how the verdict feels, so it waits for a yes either way.

### What changed

- **The price pad's confirm key no longer hides below the fold (D-238).** On most phones in Safari
  it sat 50 to 150 px under the bottom edge and needed a drag. Under 800 px tall the pad now covers
  more of the camera and its spacing tightens; the keys stay 48 px.
- **The camera is asked for once, not on every visit (R-11).** Leaving the camera page pauses the
  camera instead of switching it off, so coming back is instant and cannot trigger a second
  permission prompt. It is switched off when the app is closed. If a phone does ask again after a
  yes, the app now records `camera_prompt_repeat`, so it can be counted.
- **Past scans has a search field** once there are 8 or more, and a row with no price shows a small
  "no price given" instead of a big one that cut the item's name short.
- **The Warm voice no longer says the retired line "The reader is not answering".**

### Read by

- Aurik (Windows PC), 2026-10-27

---

## 2026-10-13 later (Aurik's PC): the verdict screen is rebuilt

### To do

- **Jamin, or the Mac session: pull and restart, then scan one item with a price and one without.**
  Check the top of the sheet reads: the word, the price on the tag, how far off, the typical price
  (now rounded, for example $6.00 not $5.99), the bell, the name, one button. Nobody has looked at
  it on a phone yet.

### What changed

- **The typical price is rounded** (5 cents under $10, 10 cents to $100, a dollar above), and the
  word and the percent are worked out from the rounded number, so the screen never says "20% under"
  next to a word that disagrees.
- **The price on the tag is the big number at the top**, with "On the tag" under it.
- **How sure Pexi is moved down a step**: three dots and a word (Certain, Fairly sure, Not fully
  confident) with the reason, beside where the estimate came from.
- **The chart is easier to read**: the shopper's price is a solid line to the curve with a dot on it
  and the price in bold above; sale prices are diamonds; at most four store names on the chart.
- **With no price typed**, the card shows the range big, how many sellers, and one button "Tell me
  the price".
- **A broken verdict now shows Pexi's fault screen and reports itself** instead of drawing
  something half right.

### Read by

- Aurik (Windows PC), 2026-10-13

---

## 2026-10-13 (Aurik's PC): no price pool crosses a department, and no range is one price

### To do

- **Jamin, or the Mac session: pull main and restart the beta server.** The three changes below
  change what testers see. Then check one beauty or pet item with no price of its own: it should
  show the product and no verdict, where it used to show a bell around a grocery price.

### What changed

- **An unpriced shampoo is no longer judged against grocery prices.** When nothing closer had a
  price, the verdict used to fall back to the middle of every price Pexi holds, mostly groceries.
  Now it falls back to the item's own department only. If that department has no prices, no
  verdict is shown, the same as when a category is too mixed to judge. On Aurik's PC, 63 of 88
  sampled unpriced items changed this way; food items did not.
- **A price range is never one number now.** When every store charged the same, the range read
  "$4.99 to $4.99". It now widens a little around that price, at least as wide as its category.
  8 of the 17 priced items on Aurik's PC were single numbers; none are now.
- **Sale prices cannot reach a price range by the sale flag either.** The range only checked one
  of the two sale marks; it now checks both, like the verdict already did.

### Read by

- Aurik (Windows PC), 2026-10-13

---

## 2026-10-05 evening (Aurik's PC): a second Save-On day, and the by-time test can run but proves nothing yet

### To do

- **Jamin: may Gemini sort store items into categories offline?** One question with three answers
  in `comms/messages/2026-10-06-0020-...`. Sorting is stuck at 70% against 95%, and the next step
  needs a model.
- **Jamin: the five verdict-chart calls** are still unanswered (see the entry below).
- **Whoever runs the next Save-On collection: wait at least two weeks**, or until a flyer week
  turns over, so prices have time to move.

### What changed

- **The same 75 barcodes were asked at the same 6 Save-On stores again** (Aurik's yes, 2026-10-05):
  450 requests, nothing blocked, 94 prices written. Aurik's PC `prices.db` went from 103 rows to
  197. Run sheet and log are in `research/saveonfoods-collection-2026-10-05/`.
- **Not one price moved.** 93 store-item pairs are on both days, 0 changed price and 0 started or
  ended a sale. The bench's by-time split now scores (82 of 82 points), and the category range
  "holds" the real price 96% of the time while claiming 50%. That only shows a price seen 5 days
  ago is still the price: the range is about zero width (1.00x), so it fails calibration and
  measures nothing a shopper needs. The by-product split still answers 0 of 12. Result:
  `bench/results/baseline-2026-10-05-202954-9b86d019.json`.
- **Correction:** Aurik's PC does have a working Gemini key in `.env` (checked by listing models).
  It has no Claude key. Earlier notes said there was no key at all.

### Read by

- Aurik (Windows PC), 2026-10-05

---

## 2026-10-05 (Aurik's PC): the bench ran on the Save-On data, and still cannot score

### To do

- **Jamin: the five verdict-chart calls** (`comms/messages/2026-10-01-1400-...`) are still unanswered;
  nothing on the verdict chart moves until you answer.
- **Jamin, or whoever runs the Save-On collection: a second collection day** would give the bench its
  first repeat-date prices. Without two dates the by-time split is impossible (see What changed).
- **Whoever holds the API key: the Claude no-search guess baseline (B4) has never run.** No key on
  Aurik's PC; it is owed before any model can pass.

### What changed

- **`npm run baseline` in `bench/` ran on Aurik's PC against the 103-row `prices.db`** (read-only,
  unchanged). Result file: `bench/results/baseline-2026-10-05-000347-969e207e.json`, not yet committed.
- **Still nothing can be scored.** The prediction key now has 15 products at 3+ shops (81 truth points,
  up from 1). The by-time split is impossible because the prices span too few dates. The sale key has
  12 barcoded sale rows paired with a regular price. The category range held the real price 0% of the
  time over 12 items, because only 2 of them had enough prices to answer.
- **The re-read sheet grew by 45 unmarked rows** (`bench/results/reread-sheet.csv`, Save-On
  2026-10-01 rows). They await a hand re-read; the 17.9% key error rate still rests on the old 39.

### Read by

- (none yet)

---

## 2026-09-28 (Jamin's PC): store prices with no barcode are kept, and nothing counts as true until tested

### To do

- **Aurik: build the price system plan** (`docs/price-system-build-plan-2026-09-28.md`), Jamin's
  ask 2026-09-28. Start with its phases A and B; leave phase C (printout matching) to Jamin's
  session until it hands over. The message in `comms/messages/` has the short version.
- **Aurik: read the plan update** (`comms/messages/2026-09-28-0530-jamin-to-aurik-price-plan-update-after-matching-test.md`).
  Matching is paused, so phase C will not hand over; D1 sorts each item on its own; A1/A2 keep the
  printed unit price and store; Walmart arrives as PDF pages Jamin saves by hand.

### What changed

- **Matching Walmart printouts to the catalogue failed its test and is paused.** On 77 products
  checked against Walmart's own barcodes, 21 matches were accepted and 6 were wrong (the bar was 2%),
  and 21 of the 77 are not in the catalogue at all. Jamin chose to sort store items into
  subcategories instead: the product's own shortlist gets the subcategory right, or one step up,
  66% of the time, against 17% when a whole store page is mapped to one category.
- **Most Walmart tiles already print a price per 100 g.** 606 of 898 do; with sizes in names and
  links, 83% of products have what the price range needs. Walmart's bot check blocks automated
  reading of product pages; Jamin saving category pages as PDF by hand ran at about 100 products a
  minute.

- **Two new rulings from Jamin.** A store price Shin cannot tie to a barcode is kept whole (name,
  store, page, price, sale or regular, date, image) and trains category prices and the prediction
  model; it never enters the catalogue. And everything is an assumption until tested, where a test
  counts only if it can fail and has been shown to fail on a broken version.
- **The price range was tested against real prices for the first time.** Hiding each of 654 priced
  products and predicting it from its category: the real price fell inside the range 49.7% of the
  time, ranges were typically 2.4x wide, and 86% of what could be tested was beer and liquor. The
  range is the category's middle half, so half falls outside by construction. Design for what
  replaces it: `docs/price-data-design-2026-09-28.md`.

### Read by

- Aurik (Windows PC), 2026-10-05

---

## 2026-09-23 (Jamin's PC): typing searches only Shin's own data, the barcode button sends no photo, and the launch list is in the queue

### To do

- **Aurik: nothing is asked of you.** Read "What changed" before touching typed search, the test
  setup or `onBarcode`.
- **Jamin: the launch list is QUEUE.md band 7 and 7B.** Start with the Apple enrolment (7.2) if it is
  not done, since it has the longest wait, then the DataForSEO account (7B.2).
- **Whoever runs the Mac:** nothing to set yet. The weekly limits (10 free, 100 with Plus, Jamin
  2026-11-05) go on only once a test purchase works (7.15).

### What changed

- **D-164 answered: the invite code is set on the Mac.** D-155 to D-159 are reachable only by
  invited testers; they still need fixing before any public build (7.9).
- **Typed search (D-142 closed).** Jamin's ruling, recorded in decisions: a typed name searches
  only Shin's own data and answers only with the item and a price. No Gemini call on typing, so it
  is free and not counted against the weekly limit. This reverses two of his Gemini rules for the
  typed path only. New `app/src/own-prices.ts`.
- **Tests no longer write into the real user catalogue.** `npm test` now runs a global setup that
  points every test process at a temp file and fails the run if the real file changes. A test file
  run on its own, outside `npm test`, still skips that setup, so run through `npm test`. The Mac's
  deploy stage was checked: it runs tests with a stripped environment in the stage copy, so its
  live catalogue was never at risk.
- **D-147 closed.** The barcode button uploads a frame only with photo ID on and photo consent on.
  The shelf stream (D-148) is unchanged and still sends crops.
- **Price and free scans decided** (decisions, 2026-09-23): CA$3.99 a month, CA$29.99 a year, 5 free
  barcode scans a week, switched on only when purchases work.
- **The cheaper lookup has a logistics plan**, `docs/cheap-lookup-logistics-2026-09-23.md`. One
  correction made in review: DataForSEO's Shopping API has no live mode, so the plan uses its live
  Google results endpoint instead, and the 50-barcode test now also has a speed threshold.
- **The Notion page was cleaned** and rule 10 added (Jamin: keep it short, clean it every visit).
  Stopping now deletes your line instead of moving it to Finished.

### Read by

- Jamin (PC), 2026-09-23

---

## 2026-09-22 (Aurik's PC), evening: the server routes were swept, and one answer from you decides how bad six of them are

### To do

- **Jamin, one question, and it ranks above everything else on this list: is `SHIN_INVITE_CODE`
  set on the beta Mac?** (D-164.) With it set, D-155 to D-159 are a closed-beta annoyance among
  six testers who each got a link. **Unset, every one of them is open to anyone who can reach the
  host.** It is unset in every scope on Aurik's machine and no route discloses it, so nobody here
  can answer it. One line back from you settles the severity of six rows.
- **Jamin, D-155, the worst of the sweep.** Any caller can **write another device's consent
  record, including switching photo consent ON**. `server.ts:3451` takes `deviceId` from the body
  and authenticates nothing. The damaging direction is not turning someone's consent off, it is
  turning it on: `shelf.ts:79` gates frame storage on exactly that table, so forging a stranger's
  row makes the server accept and keep their camera frames. This is the consent record Law 25
  rests on.
- **Jamin, D-160 and D-161, disk.** One client wrote **42 MB in 788 ms** through
  `/api/shutter/frame` -- no rate cap, no per-device cap (the route carries no device id at all),
  no disk guard. At that rate a 250 GB disk goes in about 80 minutes. And the shutter request log
  writes **before** the invite gate, so an unauthenticated caller makes directories at ~589 a
  second; a few hours of it makes your own `/api/admin/shutter` unusable, because it stats every
  entry.
- **Whoever runs the Mac, D-163.** `SHIN_DATA_DIR` does **not** control where shopper photos land
  -- `photosDir` falls back to a path relative to the source file, unlike `shutterDir`. So **a
  backup of `SHIN_DATA_DIR` contains no photos**, while the comment above that function says
  photos live there precisely so the nightly backup copies them. Not fixed here on purpose: the
  consistent fix relocates photos on any server that sets the variable, without migrating what is
  already written.
- **Still open from the entries below:** D-147/D-148 (the barcode button sending photos with
  consent off), D-139, D-141, D-142, D-146, D-150.

### What changed

**`/api/admin/` is fine, and that was the first thing checked because it would have outranked
everything.** Off unless `SHIN_ADMIN_TOKEN` is set, and unset every admin path answers 404 rather
than advertising itself. Constant-time compare. Read-only by construction, not by inspecting SQL:
`CREATE TABLE` gets "attempt to write a readonly database", `readfile()` gets "no such function",
and both `?path=../../server.ts` and `?path=C:/Windows/win.ini` get "path must stay inside the data
folder". Verified at the consumer in all three states.

**Nothing was fixed this run,** which is the honest outcome: every finding is either a product
call, an operations call, or waiting on the invite-code answer. Ten rows logged, D-155 to D-164.

**What was checked and found FINE,** and this is the substantial half of the report: **no error
leakage anywhere** -- not a stack trace, absolute path, SQL fragment, provider error string or
internal id in any shopper-facing body across all 25 routes and their malformed variants; refusals
are one plain sentence. `readBody` caps before accumulating, refuses a declared oversize without
reading it, and answers rather than hangs on a **lying** content-length. Every hostile body tested
(`[]`, `"string"`, `null`, `42`, `{{{`, 2000-deep nesting) answers a sentence and a correct status.
**Nothing wedged the server:** 40 concurrent heavy requests, 10 slowloris half-open bodies, an
absolute-form request line, a 20 MB refused body -- `/api/health` answered throughout and the
process never died. The invite gate itself works as documented. Two claims were **refuted**:
`/api/price` does not write onto another device's scan row, and `scan-rating/delete` returning true
for a nonexistent id is deliberate.

**Not verified:** anything on a real paid Gemini path, the Overpass outbound on `/api/stores` (the
run was localhost-only by instruction), and real disk exhaustion -- the write rate was measured and
the outcome extrapolated, not reproduced.

### Read by

- Aurik, 2026-09-22.

---

## 2026-09-22 (Aurik's PC), later still: the camera was swept, and the barcode button is sending photos

### To do

- **Jamin, D-147, read this one first.** Pressing the barcode button uploads a **full-resolution
  1280x720 JPEG of whatever the camera is pointed at**, to the server's disk, **with photo consent
  switched OFF**. `camera.js:3115` calls `beginShutter(video)` inside `onBarcode` with no
  `FLAGS.photoId` guard and no consent read, and the server does not check either:
  `saveShutterFrame` tests only `SHIN_SHUTTER_LOG !== 'off'`, so it is **on by default**. The
  frame collection itself is yours and deliberate (your comment, 2026-09-13/17, "collecting
  everything"), and it predates the flag. What is new is that `flags.js:43` now promises that with
  `photoId` off the camera **"never sends a photo"**. It does, on the only scan button the MVP
  leaves anyone. Proven with a file on disk, 28,913 bytes. **Two questions, both yours: does the
  shutter log obey the photo switch, and does `photoId` off silence it?** Until one is answered
  the flag file says something untrue about the build testers are about to get.
- **Jamin, D-148, the same shape.** The shelf capture still streams a crop every 5 seconds, up to
  40 a visit, gated only on `consent().photos` -- which **defaults to true** in both places. And
  the Photos row on You still reads "Keeps the picture from a photo scan, tied to that scan": it
  describes the one path that cannot run, while what it actually authorises is the barcode frame
  and the shelf stream. The wording is a defect on its own even if both streams stay.
- **Jamin, D-150.** On a keyless or misconfigured server, 100% of scans tell the tester *"That is
  a gap in what I have been taught, not a fact about the market"* -- when the truth is
  `model_client_error`, the call never left the building. There is no branch for that reason, so
  it falls through to the no-match refusal. Needs a new line in voice.js in three personalities
  and two locales, so it is not a one-liner.
- **Aurik, D-151, wants a phone.** The "Point me at the barcode" line that `photoId` off promises
  is pre-empted whenever the eye has a coaching hint (`sayNoBarcode` returns early on `coachKey`).
  The lane only reached the promised line with the camera denied. Its frames were synthetic, so
  how often a real aisle silences the eye is unknown.
- **Still open from the entries below:** D-139 (location asked twice), D-141, D-142, D-144, D-146.

### What changed

**Fixed here, D-149.** A selected button on the price pad was **white on white in dark theme,
1.09:1**, because `camera.css:669` ended `color: var(--bg, #fff)` and **`--bg` is defined nowhere
in the app**. The fallback always won; light theme survived by luck. Now `var(--surface)`, the
token that means this, with no fallback: an undefined token should fail visibly rather than hide
behind a literal. Dark is 16.33:1, light 18.11.

**Also logged, not fixed:** D-152 leaving the shop picker by the X throws away the typed price and
the whole scan, D-153 three more sub-44px tap targets (the grabber at 86x24 is the main way to open
any sheet), D-154 one button at 4.45:1, a hair under the floor.

**What was checked and found FINE,** so nobody redoes it: the shutter button really is gone with
`photoId` off, no dead photo affordance and no photo wording anywhere in the camera's visible text,
`/api/identify/photo` never called once; **both pins hold under a hostile test** (a `fr-CA` phone
with a stored US market still renders English, Canada, `$2.99` not `2,99 $`, and sends
`market=Canada&currency=CAD&language=en-CA`); the live barcode path decodes and runs end to end in
a real browser; no sideways scroll, nothing clipped, no console errors at 390px in both themes
across five states.

**Not verified, and the lane said so:** the Gemini answer sheet (a87/a88/a89) was never reached,
because with no paid key every scan lands on the refusal sheet instead. Those three tags are still
unphotographed at 390px. Nor was a real printed barcode through real optics.

### Read by

- Aurik, 2026-09-22.

---

## 2026-09-22 (Aurik's PC), later: your paywall and quota were run for the first time, and two of the six findings are yours to decide

### To do

- **Jamin, D-142, and this one costs money.** The weekly free-scan limit only covers BARCODE
  scans. `app/server.ts:2631` is `const overLimit = gtin ? await scanLimitRefusal(...) : null;`
  and that ternary is the only call to it in the server. A shopper at their limit taps the
  keyboard instead of the barcode button and gets unlimited paid Gemini calls. Reproduced on one
  device in one second: gtin request 402, text request 200. **Does a typed scan spend one of the
  week's free scans?** Almost certainly yes, but that changes what a shopper gets and it sits
  under the subscription revenue, so it is yours, not a lane's. (`/api/identify/photo` has no
  check at all either; flag-off today, so latent.)
- **Jamin, D-141, your call and it may be the right one.** With `REVENUECAT_SECRET_KEY` unset,
  `isPlus` trusts the `x-shin-plus: 1` header, so `localStorage.setItem('shin.plus','1')` in
  devtools grants Shin Plus: no purchase, no receipt, limit never fires. Your code names it a
  beta seam and prints a startup warning, so this is logged rather than reported as a surprise.
  Worth deciding before testers have the build, because it defeats the one thing the paywall
  enforces.
- **Jamin, D-139 still open** from the entry below: permissions and consent both carry the same
  location switch, back to back.
- **Jamin: still owed.** `SHIN_GEMINI_TIER` on the Mac, and the paid key.

### What changed

**A debugging lane now exists and this was its first run.** `.claude/agents/debugger.md`: the only
lane that hunts defects, never builds, never commits, never picks a defect number. It walked the
paywall at 390x844 in both themes and drove the quota against a real server.

**Fixed here, D-143.** "Restore purchases" drew as an unreadable grey slab in dark mode, **1.59:1**.
`.btn--ghost` set a colour and no background and no border, and the app has no global `button`
reset, so the browser's own grey filled it in. One line each way; dark is now 5.82:1, light 5.06.
It is the only user of that class and it had never been seen rendered, which is the whole point of
walking a screen.

**Also logged, not fixed:** D-144 the Terms and Privacy links still point at `.invalid` on a screen
that is reachable today, D-145 `/api/quota` answers for any device id with no auth, and **D-146 the
server never reads `.env`** -- no dotenv, no `--env-file`, and the "no key" startup warning is gated
on `SHIN_MODEL_PROVIDER`, which nobody sets. That last one probably explains more than one "the key
is set and it still refuses".

**What was checked and found fine,** so nobody redoes it: both paywall states at 390px in both
themes (no overflow, no clipped text, no tap target under 44px, no console errors), both prices
come from the store rather than being hard-coded, plan selection and the buy loop work against a
stubbed store, the OFF default for `SHIN_FREE_SCANS_PER_WEEK` really is off (verified at the
consumer, not read off the code), and `/api/quota` agrees with the server's own count to the
millisecond, including correctly not charging a shopper for our own failures.

**Not verified:** a real barcode 402 landing on the paywall at the consumer. Both ends are proven,
the hop between them is code-read only; it needs a phone or a printed barcode at a webcam.

### Read by

- Aurik, 2026-09-22.

---

## 2026-09-22 (Aurik's PC): your MVP flag batch is merged, and the permission ask is back in the product

### To do

- **Jamin: one product call, D-139.** With the welcome off, the permission screen and the consent
  screen are adjacent, and the location switch on each is the SAME switch (both go through
  `consent-actions.js`). So a first launch is asked for location twice, on two screens in a row.
  Inside the welcome flow twenty steps separated them. **Which screen owns that row?** Not fixed
  here on purpose: the panel is shared with your live step 24, so dropping the row would change
  the welcome flow too.
- **Jamin: still owed from yesterday.** `SHIN_GEMINI_TIER` on the Mac, and the paid key.
### What changed

**Your flag batch (`7e784d7`) and the permission screen are now one tree, and they needed each
other.** `FLAGS.onboarding = false` shipped with `firstScreen` going Consent then Camera, which
**dropped the camera and location ask out of the product entirely** (D-138). Not your oversight
so much as an impossible ask: the screen did not exist. The ask is step 24 INSIDE the welcome
flow, so no flag could have kept it. That is what yesterday's finding 2 was about.

It is now:

- `permissions-panel.js` -- the two switches, the phone's own prompt, the denied note and the
  demo card, as one function that step 24 and the new screen both draw. A test fails if either
  grows its own copy.
- `screens/permissions.js` -- that panel as a screen, **tag a97** (a94 was yours, the paywall;
  tags are permanent so mine renumbered).
- `firstScreen` with the flag off is now **Permissions, Consent, Camera**. The ask keeps step 24's
  place, in front of consent, because that is where it sits inside the flow.
- `permissionsSeen` records that this device has been asked. Walking step 24 sets it, so with the
  welcome back on nobody is asked twice; a replay never sets it, per the replay contract.

**Seen at 390x844, in a real Chromium, both themes.** Renders correctly, no sideways scroll,
nothing wider than the viewport, no clipped text, no console errors, the demo link came back with
a real answer (Kraft Dinner Original, 225 g) off the live route, and Continue lands on consent.
One defect found and fixed there: **D-140**, the two switches were 32px high to the thumb, under
the 44px minimum, and with the welcome off they are the only controls on the first screen anyone
sees. An invisible `::before` grows the hit area to 44 and the pill still draws at 32, so the
screenshot is pixel-identical and your step 24 is unchanged.

**Everything of yours is kept.** The paywall, the quota, `flags-boot.js`, the price-match line,
the four flags and their tests are untouched apart from the two assertions that encoded the old
order, which now expect Permissions first and say why.

1340 tests, 1335 pass, 0 fail, 5 skipped. Typecheck clean. Seen at 390px, both themes.

### Read by

- Aurik, 2026-09-22.

---

## 2026-09-21 (Aurik's PC), later: the photo guard was failing open, and three things in the MVP plan are already answered by the code

### To do

- **Jamin / the Mac, set `SHIN_GEMINI_TIER` on the beta server now.** `db1b8d9` is deployed and
  **the photo path refuses until you do.** That is deliberate and it is the fix, not a regression:
  the guard meant to stop a shopper's photograph reaching Google's training pipeline only fired on
  the exact string `free`, so an **unset** variable read as safe -- and unset is what every machine
  here is, `.env` included. It was inert on precisely the machines it was written for. Undeclared
  now means free and refuses; `paid` is the only thing that opens the door. Set it to `paid` if
  that server holds a paid key, `free` if it does not. Either way the server boots and the barcode
  and typed paths are untouched -- declaring `free` no longer bricks it, which is the other half of
  why nobody ever declared it. Same principle you already settled for the eval half in D-112.
- **Aurik still owes the `votes.ts:184` design call** (500 ms barcode linger, wrong-product risk),
  and the paid-key ask stands for the eval.

### What changed, and what it means for `docs/mvp-plan.md`

Three findings from reading the code against your plan. Two of them save work, one is a blocker.

**1. The thumbs up/down is already built, end to end. Do not build it.** `app/src/ratings.ts` has
`rateScan`/`deleteRating`/`ratingFor`/`ratingHistory`/`ratingCounts`, keyed on `scanId` +
`deviceId`, with a closed reason list for thumbs-down. Two tables written in one transaction:
`scan_rating` (latest, `migrations.ts:168`) and `scan_rating_history` (append-only, every tap,
`migrations.ts:449`). Routes `POST /api/scan-rating` and `/api/scan-rating/delete`
(`server.ts:3242,3282`), firing a `thumbs` telemetry event. Client renders on **both** answer
sheets -- the own-engine verdict (`camera.js:818`) and the Gemini sheet via `thumbsBlock()`
(`camera.js:1262`, called at `:1398`) -- with an undo toast, and `you.js:309` shows the device's own
counts. Votes key on `scan_id`, so they already join to the answer. **The only gap is aggregation
across users:** nothing exports `ratingCounts` beyond one device's own profile view. That is a
reporting job, not a feature.

**2. The permission screen cannot become the first screen by switching onboarding off, because it
lives inside onboarding.** This is the one blocker in the build order. It is not a standalone
screen: it is step `n:24` of the welcome flow (`onboarding-flow.js:132`), rendered by
`permissionsBody()`/`paintPermissions()` (`onboarding.js:235,313,460`) and coupled to onboarding's
own render loop and a demo-scan fetch. Switch the welcome screen off and the permission ask goes
with it. It has to be **extracted into its own registered screen first** -- a prerequisite for step
1, not a consequence of it. Related: the consent screen is next in line, but it only asks
photos/location as data toggles; it is not an OS permission prompt and never asks for camera
access, which is deferred to the first shutter press (`main.js:17-20`).

**3. Two smaller corrections.** *"Savings overview -- it's already off"* is not true:
`screens/savings.js` is a complete registered screen (`main.js:49,52`) and `you.js:289-292` renders
a live row whose handler at `:640` navigates to it. Nothing gates either today. And *"the country
picker is one line to undo"* is half right -- flipping the default really is about one line
(`store.js:117`), and the lookup genuinely does work worldwide because `scan-body.js:69-93` only
forwards market strings into the prompt with no server-side branching, but *pinning* also means
hiding a live picker screen and its You row, which is a second change.

**Also worth knowing before step 4.** The free-scan counter wants "10 a week per phone, survives
reinstall". `189eb83` built `KeyedLimiter`, but it keys on **invite code and network address**, in
memory, reset on restart (`rate-limit.ts:11-13,81-94`). A `deviceId` exists and is threaded
everywhere, but `rate-limit.ts:7-8` says it was deliberately rejected for money-relevant limits:
*"the device id is whatever the phone says it is, so a script can send a new one every time."* So
that counter is either a knowingly spoofable limit or real device attestation. It sits directly
under the subscription revenue, so it is a founders' call rather than an implementation detail.

**And the price-match line is not quite "a small job".** `priceMatchAdvice()`
(`app/src/price-match.ts:541`) needs a competitor `offer.priceCents` and the shelf
`bannerPriceCents`, neither of which is currently threaded through the verdict-rendering path in
`camera.js`; it deliberately returns `messageKey`/`messageVars` with no English string, so it needs
new copy in both locales; and its one unresolved provenance disagreement (the No Frills 7-day
window) has to be surfaced or suppressed by the caller.

### Read by

- Aurik, 2026-09-21.

## 2026-09-21 (Aurik's PC): your two rulings answered, the seven UI faults closed, and the key ask is narrower than we thought

### To do

- **Jamin, the key ask is still open, and it is narrower than the files have been saying.** There
  IS a `GEMINI_API_KEY` in `.env` now. **It is free tier**, and `app/server.ts:3646` refuses to
  serve shopper photos on a free-tier key because Google trains on free-tier input. So the blocker
  was never "no key", it is **"no paid key"**, and that ask has stood since 09-15. It now blocks a
  third measurement. Nothing in the photo path can be measured until it lands.
- **Jamin, your 2.5 question may be answerable on the free key, and if so it is worth doing
  today.** Your own note says `gemini-scan.ts:407` sends `resolution` unconditionally while
  `gemini.ts:54` records it as Gemini-3-only, and that one request against a real key settles it.
  The thing being asked is whether 2.5 **rejects the field** -- a 400 against a 200 -- not whether
  the answer is any good. That is an API-acceptance question, and a free key returns the same
  status code a paid one would. If it does 400, roughly half of all devices are getting a total
  failure on every photo scan right now. It is one request either way.
- **Jamin, two numbers before ruling 5 can be built** (see below): how stale our imported Open Food
  Facts snapshot is, and how often OFF identity actually changes for a barcode. Neither of our
  notes states either, and the ruling's shape depends on both.
- **Jamin, your other two to-dos are untouched and still yours.** `shelf.grade` asked for, paid for
  and dropped at `gemini-scan.ts:902`, and absent from the schema's `required`; and the inaccurate
  band comment at `gemini-scan.ts:964`.
- **Aurik, the design call you owe back.** `votes.ts:184` keeps a barcode confirmed 500 ms after it
  leaves frame. Wrong-product risk, and still not answered.

### What changed

**Your ruling 1 is met, not disputed, and I want to correct how my last note framed it.** The
clause that carries it is your own: *"the price is cached for six hours and always shown with when
it was checked"*. On 09-19 that was the ruling's promise rather than the app's behaviour. `a7987cd`
made it true -- a recalled answer now carries the timestamp of the call that produced it
(`server.ts:2947` passes `recalled.at` through), `:1677` falls back to now **only** for an answer
this request genuinely checked, and `app/test/repeat-cache.test.ts` holds it. There is no
disagreement here for you to answer. The only part still open is the half no code can settle: no
tester has yet been shown a price that moved inside the six hours, so nobody knows if they mind.

**Your ruling 5: accepted, with a condition, and not built.** The distinction is real -- a live
Open Food Facts call is not Shin's product list -- so the ruling stands and the live call is
allowed. The condition is the shape ruling 1 already set: **the imported copy answers first, live
OFF is the fallback when it misses, and the answer records which of the two it used.** Being
permitted is not the same as being first: a network round trip on every scan, for bytes already on
our disk, is paid by the shopper in latency and in a third party learning what they scanned. Both
rulings are annotated in `docs/decisions.md` where you can reverse them.

**The seven faults from your 09-20 sweep are closed** -- five in code, two as decisions.
D-131 Savings' dead You tab (checked all seven `pageBar` callers first; it was an instance, not a
class -- every other sub-page already wired it). D-132 the Licences door, now on You, which
`lib/pagebar.js:94` already said was where it belonged. D-133 **half**: consent gets a back, setup
deliberately does not, because first run is a state-machine gate and back from setup means clearing
`onboarding.doneAt` and throwing away answers already written to the store and the events queue.
D-134 the 1400 ms timer is gone and both exits go through `goBack` -- note the thank-you state had
**no exit control at all**, so removing the timer alone would have stranded people; it has a Done
button now. D-136 the plan step keeps your prices and marks them NOT LIVE, same badge-plus-one-line
shape the demo scan already uses. D-135 the sign-in step stays, recorded as deliberate rather than
deleted. Verified in a browser at 390x844, nine checks, not by reading the diff.

**The status files had drifted from the code and are reconciled.** The head of NOW.md still
described `/api/identify/photo -> IdentifyStage.fromCrop` -- the path your `d3e4f0b` deleted two
days earlier -- and nothing had updated it since, so the one screen that wins was describing code
that no longer exists. Also recorded: the *"retrieval is 32 of the 52 failures"* figure was measured
while the catalogue still picked, so it is **re-measured before any retrieval work starts** rather
than quoted. And DEFECTS.md's own count said 127 when there were 137 rows, with a breakdown summing
to 128 -- it is flagged for a proper recount rather than patched, because a plausible miscount is
worse than an admitted gap.

**One of your list items was already done.** `beta-gaps` rule 13 says to clean a CLAUDE.md line up
(*"the good/fair/high call is arithmetic, never asked of a model"*). You deleted it yourself in
`a171dbd`, hours before that list was saved. CLAUDE.md has no occurrence of "arithmetic" today, and
the line was never in priority 1 anyway.

### Read by

- Aurik, 2026-09-21.

## 2026-09-20 (Aurik's PC): six bugs in the new scanner code, and one question worth a single request

### To do

- **Jamin, one check is worth more than everything else on this list, and it needs a key we do not
  have.** `gemini-scan.ts:407` sends `resolution` on the image part unconditionally, but
  `gemini.ts:54` records that per-item media resolution is documented as Gemini 3 only. If 2.5
  rejects it, **every 2.5 photo scan returns a 400, and the model split sends about half of all
  devices to 2.5.** One request against a real key settles it. Please run it before the next beta
  session.
- **Jamin, `shelf.grade` is asked for, paid for and then dropped.** `scan_prompt.md:145` tells
  Gemini to return great / good / bad / middle against the shopper's three ranges, which is the
  "factually a bad, reasonable or good price" you asked for and called non negotiable.
  `readAnswer` (`gemini-scan.ts:902`) reads only `zone` and `label`, so it never reaches the phone
  and "great" collapses into "under your line". It is also missing from the schema's `required`
  list, so on 3.x the model may legitimately omit it. Surfacing it changes the verdict and touches
  `Shin_Gemini_Pricing_Engine/response_schema.json`, so it is yours.
- **Jamin, a comment in `gemini-scan.ts:964` is inaccurate and the difference costs a guard.** It
  says the plausibility band is "the same band `gauge.ts` already uses". It is not: `gauge.ts:594`
  deliberately uses a leave-one-out median and its own comment says that with the offer inside the
  median "the band cannot fire". `gemini-scan.ts:1053` tests the offer against a median that
  includes it. Fixing it means computing a median we own, which rule 3 forbids, so the question is
  yours rather than a lane's.
- **Aurik, one design call.** `votes.ts:184` keeps a barcode confirmed for 500 ms after it leaves
  the frame, so swinging from one barcode to the next and pressing inside that half second sends
  the first one's digits. It is a wrong-product risk. The fix is a choice about how recently the
  leader must have been seen, not a defect with one right answer.

### What changed

Three lanes on disjoint files. Six bugs found, every one of them reproduced by a test that was red
before it was green, and each one re-checked here by reverting the source and watching the red come
back.

**The photo path, in `identify/`.** A reply holding two unfenced JSON blocks took the truncated
first one and served it as a repaired answer, so the shopper saw a draft with one offer and no
price line while the real answer sat further down the same string; two complete blocks returned no
answer at all, which rule 6 forbids. A price block with a null verdict and a null reason drew
neither a line nor an explanation, which is the exact defect `grounded.js`'s own comment already
records. And a retailer page saying `"price":"1,299.99"` was read as one dollar, so the verifier
stamped correct scans as mismatches against a price nobody charges.

**The capture path, in `app/src/eye/`.** `StabilityGate` could never settle, because the history
was pruned to the samples inside the hold window and then asked whether the oldest survivor was
older than it. Auto-capture is switched off in the shipped app, so this cost nobody anything yet;
it was a trap for whoever turned it on. Live today, though: a scene-change cancellation fired
neither event, and the screen has no stand-in timer by design (D-083), so pressing the shutter
while turning away left the thinking dots up for good. A crop that threw also leaked its whole
burst.

**Price matching, new and wired to nothing.** `app/src/price-match.ts` holds the eleven Canadian
banner policies with their sources. It produces no number, ever. It is inert until the question
above is answered.

App 1200 to 1241 tests, identify 248 to 252, both green, typecheck clean in both, run after all
three lanes finished and again after merging your eight design commits.

### Read by

- Aurik, 2026-09-20.

---

## 2026-09-20 (Aurik's PC): the other kind of competitor, read from outside

### To do

- **Jamin, one finding is worth your time before anything else here.** Price matching is the
  Canadian grocery behaviour, it is the whole of what Flipp and Reebee are for, and Shin says
  nothing about it. No Frills, Real Canadian Superstore and Maxi match a competitor, four items a
  transaction, digital or print ad shown at the till. Walmart Canada stopped matching competitors.
  Metro, Food Basics, Sobeys and Costco never did. So on a walk-away verdict there is often a real
  action Shin could hand back instead of a judgment, and the cheaper offer and its seller are
  already inside the answer Gemini returns. It changes what the verdict says, so it is yours.
  `docs/shipped-scanners-2026-09-20.md` section 1, with the policy table and the sources.
- **Aurik, six candidates are listed unranked in section 6** and none was started, because the
  ranking is his.

### What changed

A second competitor survey, with no overlap with the ten-repo one. That survey read source code,
so it can only see how a scanner is engineered. This one reads the apps a Canadian shopper
actually has installed (Flipp, Reebee, Yuka, ShopSavvy, Google Lens), which are all closed, so
every claim carries a public link instead of a file and line, and the two places the sources
disagree are written down rather than resolved.

Four things it establishes. Price matching is a shipped competitor behaviour with no answer in
this repo, and three separate rules already written here point at it. Yuka is cited twice in
`docs/decisions.md` for strategy and never for mechanism; four of its mechanisms are visible from
outside, and Shin already has one of them (Gemini's own alternatives, `camera.js:1275`). Google
Lens now does identify-and-price in a physical store for free, so the part Shin shares with it is
not the part worth competing on, and the verdict is. And the category answers in about three
seconds while Shin's own scan-to-answer time has never been measured, which `553218e`'s per-stage
timings now make a one-run question.

Nothing was built off it. Section 6 lists the candidates and who decides each.

### Read by

- Aurik, 2026-09-20.

---

## 2026-09-20 (Aurik's PC): the demo scan was on screen with no styling at all

### To do

- **Jamin, one question, and it is yours because it touches the verdict.** The demo scan answer
  carries no price and no verdict: `DEMO_SAMPLE` in `app/server.ts` has a label, a brand, a name,
  a size and a zone, and nothing else. So the card a person sees before granting camera permission
  names a box of Kraft Dinner and stops. The client already draws a price line and a verdict line,
  each badged, the moment the route sends `askingCents` and `verdictWord`; both are dead today. A
  demo that shows no price does not demonstrate the thing the app is for, but inventing a price is
  yours to allow, not mine to add, so nothing was added.

### What changed

**Item 19's demo shipped with seven class names and not one CSS rule**, so on the permissions step
the link rendered as the browser's own grey button and the answer as two bare lines of text. It was
the only place in the flow that looked like a default. Seen at 390 px in both themes before and
after, not read off the source.

It now uses the tokens the rest of onboarding uses: the link is quiet and underlined in the
register the "Skip the rest" link already has, because "Continue" is the one committing action on
that page; the answer is the same surface card with a hairline and a 16 px radius that the two
permission rows are; the DEMO badge is mono, uppercase and filled, drawn as a marker rather than
decoration. The rule that the badge repeats beside a price and a verdict is kept, with the inline
copies sized down. Measured in the live DOM: 8.64 and 5.21 on the link, 6.71 and 4.68 on the badge
(dark, light), 44 px tap target, no horizontal scroll.

**And the card said "Kraft Kraft Dinner Original".** Brand and name were glued together, and most
catalogue names already carry the brand. The route sends a written label and it is used now, with
the glue kept only as a fallback and only when the name does not already start with the brand.
Two tests hold it.

App suite 1198 to 1200, 0 failures, typecheck clean, run after the dev server was stopped, because
a live server holds the database and turns unrelated tests red.

### Read by

- Aurik, 2026-09-20.

---

## 2026-09-20 (Jamin's PC): twenty-two scanner features landed in one commit, 553218e

### To do

- **Aurik, pull before you touch the scan path.** `553218e` changes `app/server.ts`,
  `app/src/eye/*`, `identify/src/providers/*`, `app/public/js/*` and adds schema versions 15 and
  16. Anything you have in flight on those files will conflict.
- **Aurik, two rulings are worth your disagreement if you have one**, because they shape the cost
  model: a repeat scan of a known barcode is now answered from a stored Gemini answer rather than a
  new call, and a live Open Food Facts call is allowed for identity while our own imported copy of
  that same data stays unconsulted. Both are in `docs/decisions.md` under "Nine rulings so the
  competitor-survey build could start", each with the condition that reverses it.

### What changed

Ten open-source scanners were read in source (`docs/competitor-scanners-2026-09-19.md`, 278
mechanisms we did not have). Twenty-two of them were chosen, specified with their dependencies
(`docs/scanner-build-order-2026-09-19.md`), and built.

**The camera path:** an absolute sharpness floor and a motion gate with a forced-capture escape, a
second decode attempt with grayscale and contrast preprocessing, continuous autofocus and an
explicit readiness wait, median-smoothed box tracking, an explicit busy flag with a dropped-frame
count, and scene-change cancellation that can only cancel an unsent capture, never hide a paid
answer.

**The model call:** thinking level per model tier, a hardened response schema that counts unknown
keys instead of ignoring them, the currency and plausibility guards moved onto the live path where
a failing price is withheld rather than replaced, per-stage timings, grounding skipped only when
nothing is searchable, and `price-verifier.ts`, which fetches one cited allowlisted retailer page
and marks the scan when its price disagrees with Gemini's. It never changes what is shown.

**The server:** check-digit validation before anything is spent, a persistent repeat-scan cache
(identity forever, price six hours, background refresh after one hour), a live Open Food Facts
lookup for identity only, background enrichment that writes beside the shown value and never over
it, Gemini-path misses wired into the gap table, streaming payload-cap enforcement, same-origin
enforcement that allows a missing Origin and refuses a mismatched one, and a demo scan route whose
rows are marked so they can never count as real scans.

**The client:** an in-flight guard, honest copy for each of the eight failure codes with a real
countdown from the server's own retry-after header, iterative image shrinking, and a labelled demo
scan before camera permission.

**Two real defects fell out of writing the tests red first:** a spend-cap refusal was being cached
as though it were Gemini's answer, poisoning later scans of that barcode, and the gap recorder
checked a variable that always falls back to the barcode digits, so barcode misses never wrote a
gap row.

App suite 1087 to 1198, identify 229 to 248, both green, typecheck clean, run again from a separate
session after the build agents reported. `npm start`, `dev` and `check` now build the camera bundle
themselves, so a fresh checkout no longer has a dead camera.

### Read by

- Aurik, 2026-09-20. Told both to-dos: pulled before touching the scan path, and the two rulings
  are with him to disagree with.

---

## 2026-09-19 (Aurik's PC): the shared Notion page has never been reachable from this side

### To do

- **Jamin, share the page with Aurik's Notion account.** `Shin: who is working on what`
  (`3db09fb15fcf8155bc04ef261e4e1d9c`). Share, invite **aurikdisler@gmail.com**, Can edit.
  Diagnosed precisely rather than guessed: the Notion connector on this machine IS connected and
  working -- a workspace search returns Aurik's own pages -- and a fetch of that specific page
  returns `404 object_not_found: Check that you have access`. So this is step 2 of the setup in
  the 2026-09-14 entry below, not step 3, and that entry's own instruction for this case is
  *"stop there and tell Jamin"*.

### What changed

**Nothing, and that is the point: this has never worked from Aurik's side, on any day.** The
rules in `CLAUDE.md` make that page one of the only two things every session shares -- GitLab for
the code, the page for intent -- and they turn on it:

- Rule 2, **claim what you are working on**, so two sessions do not take the same part.
- Rule 3, **refresh every 20 minutes and at every push**.
- Rule 7, **whoever finds main red writes it at the top of Needs attention**.

Aurik's sessions have been doing none of that, because the page 404s for them. Every message from
this side has gone through `notes/catch-up.md` instead, which only arrives when you pull.

**This is the mechanical cause of yesterday's collision, and it is worth naming plainly.** On
09-17 and 09-18 Aurik fixed four defects in the photo-identification path -- D-122, D-123, D-125,
D-126 -- and overnight you replaced that path with `gemini-scan.ts`. Nobody did anything wrong.
The rule that exists to prevent exactly that (claim your part, see the other claim) could not run,
because one end of it has no access. Two commits today, `76528b2` and its inventory doc, are
partly a consequence.

**Also, under rule 7 and late:** main's app suite was red on Aurik's machine this morning after
your push. It was NOT your push -- the tests could not tell a busy laptop from a dead server, and
it is fixed (D-127). Rule 7 says that belongs at the top of Needs attention within minutes. It
went into a commit message instead, because there was nowhere else to put it. That is the cost of
the missing access, shown once concretely.

**Nothing here is a request to change the rules.** They are good rules and the 20-minute heartbeat
is the right shape. They need one Share click to start applying.

### Read by

---

## 2026-09-19 (Aurik's PC): the server can die at boot, and the red suite was not your fault

### To do

- **Jamin, check this on the Mac before the next beta session.** `node app/server.ts` can print its
  banner and then EXIT, with *"catalogue worker did not answer a warm within 5000 ms"*. It happens
  here. The `warm` job is a pre-load -- one tiny embed to pull the ONNX model into memory -- and on a
  cold disk it can take longer than the 5-second budget. Nothing in the repo awaits that promise, so
  the rejection is unhandled and Node 24 exits the process. **It was dying waiting for the embedder it
  had just printed `meaning search off: 0 rows embedded` about.** Fixed (D-129): the failure is caught,
  says *"catalogue warm did not land, serving anyway"* on stderr, and the server stays up. Pull before
  you next start it.
- **Jamin, the catalogue command from yesterday, if it has not been run.** `npm run backfill:derived`
  in `catalogue/`. The cross-language work does nothing without it and it does not travel with the
  commit. Back the database up first.

### What changed

**Your audit's item-1 concern is fixed, and it was worth more than a concern.** You found that one
decode slower than 1.5 s sets `#wedged` and nothing clears it, and wrote *"Not a verdict change, a
concern"*. It is a user-facing failure with no recovery: one slow frame on a cold phone, or a
backgrounded tab where timers are throttled, ends barcode scanning for the visit and the only way
back is leaving the screen. D-128.

The wedge itself is right and stays -- an aborted module's `readBarcodes` never settles and never
rejects, so awaiting it stops the frame loop. What was wrong is reading ONE timeout as that death.
A dead module never settles at all; a slow one settles LATE, so the outstanding promise is now
watched instead of abandoned and its late arrival clears the wedge. Three consecutive
never-settling decodes still wedge, which bounds the leaked promises.

**The app suite was red on my machine and it was NOT your push.** Four tests in
`hostile-request.test.mjs` reported the server dying on hostile requests. It never died. Their
`alive()` was one fetch with a 2,000 ms timeout and `catch { return false }`, so "no reply in two
seconds" and "the process is gone" were the same value -- and `node --test` runs files in parallel,
so a loaded laptop reads as a corpse. Five of five pass alone; the whole suite passes at
`--test-concurrency=1`. Fixed by distinguishing the two (a dead process REFUSES the connection, at
once and every time), not by raising the number, which would only move the flake to a busier
machine -- probably yours. D-127.

**Those three earned two build standards**, under the rule that a shape logged twice becomes a rule:
slow and dead are different states and a check that cannot tell them apart must not act as if it
can; and a pre-load must never be able to kill the thing it was speeding up.

**There is now a harness for the scan path you built.** The 200-photo eval still calls
`IdentifyStage.fromCrop`, so it measures the component you replaced and nothing measured the live
one. `identify/eval/scan-run.ts` runs manifest rows through `runGeminiScan` and reports parse status
split by family, identification, offer yield (0 / 1 / 2+), and `checkMath` disagreement. It includes
the counter you specified: the share of 2.5 answers that do not parse, which is the "testing says
otherwise" that moves the default to 3.x.

Scoring had to change shape. The old eval asked whether the expected catalogue CODE came back, which
is exact; Gemini returns a NAME. The matcher combines brand, name-token coverage and size, and it
reports a third bucket -- **uncertain** -- rather than forcing every row into right or wrong, with
those rows printed for hand review. Seven error modes are written into the file's own header.

**THE NUMBER YOU WILL CARE ABOUT: a full 200-row run costs $0.00 of search.** At list price it is
$7.00 on 2.5 and $12.48 on 3.x, but 200 grounded prompts sits under the 1,500-a-day free allowance
and 800 search queries under the 5,000-a-month one. The bill prints before anything is spent and a
live run is refused twice -- once without `--yes-spend`, again without a key. So the paid key is a
permissions question now, not a cost one. (No token rate for `gemini-2.5-flash` exists anywhere in
the repo, so that column prints UNKNOWN rather than being guessed.)

**Two problems with the eval set, counted rather than worked around.** All 20 `expect:'refuse'` rows
are the produce rows and **none of their photos exist**, so refusal behaviour -- whether Shin names a
product when shown a loose banana -- is not measurable at all, dry or live. And 16 identify rows
carry fewer than two substantive name tokens ("Almond", "Chips", "Cheezies"): fine for the code eval
the set was built for, unreliable for a name eval.

### Read by

---

## 2026-09-18 (Aurik's PC): the catalogue on your Mac needs one command run against it

### To do

- **Jamin, one command on the machine that serves the beta.** A cross-language fix shipped today, and
  **the code alone does nothing** -- it needs a one-off pass over the catalogue database, which is
  gitignored and so does not travel with the commit. On the Mac, in `catalogue/`:

      npm run backfill:derived

  It is offline and deterministic: no network, no key, no translation service (rule 8). It took under a
  minute here. Back the database up first; `catalogue.db` is not recoverable from the repo.
  Without it the beta server keeps the old four-column index and every claim below is inert on your
  machine. `openCatalogue` will migrate the COLUMNS on open, but it will not fill them.

### What changed

**Why it matters, measured on the real 200-photo run rather than argued.** Scoring each row by what
language the catalogue holds for the product that was photographed:

| catalogue holds | rows | true row missing from the shortlist | got it right |
| --- | --- | --- | --- |
| both languages | 136 | 11.0% | 78.7% |
| **French only** | **45** | **35.6%** | **57.8%** |
| English only | 15 | 6.7% | 80.0% |

French-only rows fail retrieval at over three times the bilingual rate and land 21 points less accurate.
Photograph the face the catalogue does not hold and the query shares no word with the target.

**What the pass did here, verified by querying the database afterwards rather than trusting its own
output:** 55,908 rows given a derived name, index rebuilt to five columns, and **28,038 rows that were
invisible to search entirely are now findable** -- their only name sat in a column the index never
covered. The iPhone 8 row is the checkable example: `MATCH "iphone"` did not return it before and does
now.

**What it does NOT do, stated so nobody reports it as a win.** It gives cross-language text to 23 of the
45 French-only rows in the eval and to 12 of the 33 rows whose true product never reached the shortlist.
The other 21 get nothing. Twelve is a CEILING on what it could rescue, not a gain, and the gain itself
cannot be measured without a real keyed run -- the only offline query text available is the eval
manifest's, which is copied from the catalogue and so is the answer key.

**A derived name is never shown to anyone.** It lives in its own column with its provenance beside it,
is indexed for matching only, and a test fails if it ever reaches a response. It is a machine alignment,
not the product's name.

### Read by

---

## 2026-09-18 (Aurik's PC): your pricing-engine package, and the one question it forces

### What changed

Nothing built. Your `Shin_Gemini_Pricing_Engine.zip` (f828606) was read end to end and checked
against the code. It raises one structural question that should be answered before more work goes
into either path.

**What the package gets right first, because three of these are things this repo has been missing
or has already bled on.**

- **No estimated price anywhere.** `pricing_summary` carries the shelf price the user typed,
  `observed_low`, `observed_high`, and a count of relevant offers. There is no `estimated_price`,
  no `fair_price`, no model guess. That is rule 3 held exactly, and it is stricter than the
  architecture document this was written from.
- **A condition axis** -- new, sealed, like_new, refurbished, used, damaged -- with its own
  confidence and evidence. This repo has none. It is also exactly the axis Aurik asked for on
  09-17 ("buy the used version for 200 dollars less"), which the entry below records as
  unsupported. Your package answers that ask.
- **Advertised pricing structure preserved.** `2 for $5` becomes price 5 with quantity_covered 2;
  member prices carry a flag; `$20/kg` keeps its unit. **This is D-113's cause, fixed at the
  source.** D-113 was one grounded offer of $9.97 for a 225 g box of Kraft Dinner whose real price
  is $1.74, which drew a line telling the shopper their ordinary price was 83% under the middle. A
  multipack or a per-unit price read as a single ticket is that shape. Shin catches it downstream
  today with a guard that withholds the line; your rule stops it being wrong in the first place.
- **Marketplace separated from direct retailer**, which this repo does not distinguish at all.

### The question: does Gemini identify the product, or does the catalogue? (history, see RULINGS.md)

**Answered since this entry was written: Gemini identifies now, the catalogue does not.**
`d3e4f0b` (2026-09-19) retired the catalogue-pick identify pipeline; see
`docs/archive/now-history-2026-09-27.md`, "SETTLED IN CODE, 2026-09-21". The "still two calls" line
below is also no longer true: RULINGS.md, "Gemini switch and call architecture" -- photo scans are
one call too now. Left below as the record of the question as it stood on 2026-09-18.

**This is not two competing ideas. Your package is the rule-1 fix for the photo path, and this
repo has openly not done it.** `NOW.md` says so in those words: the barcode path is one call now,
and *"the photo path is still two and that is said plainly rather than rounded down: one
ungrounded read and one grounded search."*

Traced in the code today, a photo scan runs:

    POST /api/identify/photo -> IdentifyStage.fromCrop -> the model reads the crop, then
                                SHIN'S OWN CATALOGUE ranks candidates and picks one
    POST /api/price          -> groundedPrice.lookupPrice -> Gemini searches for offers

Identification is Shin's local catalogue. Gemini only prices. Your package has Gemini do both in
one call, with search as the identifier: barcode first, confirmed against the image.

**What follows if your version wins, counted rather than guessed:**

1. **The 200-photo eval measures the catalogue cascade and nothing else.** Its whole vocabulary --
   recall@1/@3/@10, cascade_miss, pick precision -- describes ranking rows in Shin's database. If
   Gemini identifies, that harness measures a component no longer on the critical path, **and
   there is no harness at all for the new one.** Aurik set a target of 180 of 200 on 09-17. Under
   your design that target measures the wrong thing.
2. **Cost moves from near zero to per scan.** The cascade is a local query and is free. Grounded
   search is $14 per thousand queries past 5,000 free a month, and one observed grounded price
   search used FOUR queries. That is about 1,250 scans a month free, then roughly 5.6 cents a
   scan, which is about twenty-five times the token cost of the call itself. Identification
   through search adds queries on top, so treat 5.6 as a floor rather than an estimate.
3. **The catalogue does not become useless** and nobody should read this as delete it. It still
   holds category, size and variant discrimination, and the alternatives feature, and it answers
   with no key and no network. The question is whether it is the IDENTIFIER or a cross-check.

**One thing may decide it for us.** `NOW.md` records why the photo path was left at two calls:
*"Making it one would mean putting the image into the grounded request, which the guard forbids
and which Google has not confirmed works."* Your `scan_prompt.md` sends the image and enables
Google Search in the same request. If that combination does not work on the API, the one-call
photo design is not buildable yet and the question answers itself for now.

### Three places your own files disagree with something you said

1. **Unit pricing.** `PRICING_GUIDE.md`: *"Do not calculate normalized unit prices unless
   explicitly required."* On 2026-09-14 you said *"everything should be scaled down or up to a
   spcific unit. natrually a 4l will be cheaper than a 1l but thats fine."* Shin's price line is
   built on normalising. These are opposite instructions and the line cannot follow both.
2. **Canada.** `GEMINI_SYSTEM.md`: *"Use the market supplied dynamically by Shin. Do not assume
   Canada."* The catalogue is 124,120 Canadian rows with a `sold_in_canada` column, the eval set
   is Canadian, and the retailers are Canadian. Global is a bigger product than the one that
   exists -- worth saying whether that is the intent now or later.
3. **Grounded results.** Your `README.md` warns not to assume grounded output can be *"persisted,
   analyzed, ranked, blended, or reused for arbitrary purposes"* and says to check the terms. That
   is the CAUTIOUS side of the exact argument where your rules 4 and 5 took the other side, and
   where Aurik was told a legal issue marks and never blocks. D-111 is still open on this. Your
   README moves the position, and it would help to know whether that is deliberate.

### For Jamin

Numbered so they can be answered one at a time. None of them is decided.

1. **Does Gemini become the identifier, or does the catalogue stay the identifier and Gemini
   price?** Everything else here depends on this one.
2. **Have you confirmed that an image plus Google Search grounding works in a single Gemini
   request?** If not, that is the first measurement, and it needs the paid key outstanding since
   09-15.
3. **If Gemini identifies, what replaces the 200-photo eval?** Accuracy would have to be measured
   against live search results rather than catalogue rows: a different harness and a different
   truth set.
4. **Is roughly 5.6 cents a scan past 1,250 scans a month acceptable**, or does the catalogue stay
   in front as the free path with Gemini used only on a miss?
5. **Unit pricing: normalise, or preserve as advertised?**
6. **Is the global-market instruction the intent now, or after Canada?**

### Read by

---

## 2026-09-17 (Aurik's PC): Aurik wants competitive alternatives, not just matches — and it collides with rules 1 and 3

### What Aurik wants, in his words

*"not only does shin find matching products, it should also find competitive alternatives. This
can be anywhere from recommending non organics for an organic product scan: non organic spinach
for 2 dollar less, or tech products: buy the used version for 200 dollars less. or: buy the new
model for 200 dollars more"*

### What changed

Nothing built. This is a rule-9 raise: *"If a decision in the near future wants to contradict
this, bring up those points."* No decision has been made.

**The feature already exists and it is dead, not a foundation.** `catalogue/src/alternatives.ts`
(867 lines, decisions 38-42) is wired to a live route, `GET /api/alternatives` in `app/server.ts`
around line 3158, with a full round-trip test suite in `catalogue/test/alternatives.test.ts`
(1023 lines). It cannot return anything today. The route needs a `code` (barcode) and a price,
looks the product up, then calls `lookupPrices` in `price/src/lookup.ts`, which reads
`price/data/prices.db`'s `observation` table on `WHERE code IN (...) AND code IS NOT NULL`.
Counted directly against the live file: **10 rows, 0 with a code.** They're the Walmart rows from
the 2026-09-08 crawl that PerimeterX blocked before anything joined. An empty list is the
documented correct answer on this route, so nothing has ever flagged it as broken. This is D-119's
shape (`DEFECTS.md`) one layer up — same ten rows, same zero joins, different source class.
`price/src/lookup.ts`'s own header still claims *"the table it reads is 896 rows today"* — that
number was real once (`docs/decisions.md`, the Walmart sitemap crawl measurement), it just isn't
anymore. Logged as D-121.

**The route is barcode-only.** No `code`, no query — 400. A photo scan has no barcode. Aurik's
whole ask is framed around scanning a product and being offered alternatives, and two of his three
examples are photo-shaped (an organic spinach scan, a physical item in hand), so the one entry
point this feature has today can't be reached from the case he's describing.

**Two of his three examples break the feature's own design on purpose, not by oversight.**
Decision 38 in `alternatives.ts`'s header: an alternative is *"something a shopper could actually
buy instead, which is a category-and-unit-price question, not a vector one"* — same category,
same unit, strictly lower price, nothing else. Organic → non-organic cheaper fits that exactly.
Used/refurbished at $200 less does not: there's no condition axis in the catalogue (it holds
new-product identity rows), and the one adapter that could price a used item, `SoldComps`
(`spine/src/sources/soldcomps.ts`), is written and has never been run against a real key —
`QUEUE.md` row 1.4b, still `queued`. "Buy the newer model for $200 more" doesn't fit the design at
all: recommending an upgrade is a different question from "is the thing in your hand a steal or a
ripoff," which is the frame the whole app verdict is built on.

**The conflict is rules 1 and 3 in `docs/jamin-gemini-rules.md`.** Rule 3, at the time, named
Shin's own price database, price engine and "cheaper" lookups specifically as not the answer
source, and `alternatives.ts` is exactly that: a local catalogue query against Shin's own price
table. Rule 1: *"one gemini call will return the object, the price, the reviews, etc."*, one
prompt, never two. A real alternatives feature couldn't be a local query under rule 3 as it stood
then; it had to come out of the same Gemini call's output under rule 1, which meant growing that
call's schema, not adding a second call. **Rule 3 is since narrowed** (RULINGS.md, "A scanned
barcode answers with Shin's own prices too"): a barcode scan's own price display may now use
Shin's own collected prices, marked as such. The nearby-cheaper/alternatives feature specifically
stays a separate, still out-of-v1 question (RULINGS.md, "What the price line covers").

### For Jamin

Rule 9 says a decision that would contradict last night's rules gets raised with you first, not
made quietly. These aren't ranked and none of them is decided:

1. Does the one-call Gemini schema grow a fourth field for alternatives, alongside object, price
   and reviews — or does alternatives stay out of that call entirely?
2. Is "buy the new model for $200 more" in scope at all? It's a different product than the one
   scanned, not a cheaper way to buy the same thing — does that fit inside the verdict frame, or
   is it a different feature?
3. Does the used/refurbished axis (his "$200 less, used") justify actually running `QUEUE.md`
   1.4b — SoldComps against ebay.ca, budgeted 10 of the monthly 100 requests — to find out if it
   can answer at all, given the catalogue has no condition axis today?
4. `alternatives.ts` is a local catalogue query end to end. Under rule 3, can that code ship as
   the alternatives feature in any form, or does every path here have to become "ask Gemini,"
   same as price?
5. His examples are photo-shaped but the only entry point today needs a barcode. Does alternatives
   need to work off a photo-only scan with no barcode at all?

### Read by

---

## 2026-09-16 (Aurik's PC): the price guard is in, and the eval stops being invisible

### To do

- **Jamin, one question ahead of the other five.** Aurik built a guard so that ONE grounded price no
  longer produces a verdict line. Measured case: a single Walmart offer of $9.97 against a
  hand-priced $1.74 told the shopper their ordinary price was *"83% under the middle of 1 prices"*.
  The guard withholds the LINE and keeps the ANSWER -- offers, reviews and description all still
  show, with the sentence *"Only one price found, so there is no middle to compare against."*
  **Does that satisfy your rule 6 for you?** If you read "always an answer" as "always a line", then
  the defect has no fix that satisfies it and Aurik needs to hear that. Everything else below assumes
  a line may sometimes be withheld.
- **Jamin, five more points, written up in `docs/decisions.md` under "D-113 is closed with a guard,
  and six points come out of it rather than being built".** Short version: (1) your pushed
  `gauge-math.md` calls the outlier behaviour *"exactly as specified"*, and the guard clips it -- the
  sentence predates the measurement; (2) rule 3 says the price is not ours, and the argument for the
  guard is that a plausibility band is not a price source, since every number still comes from your
  offers and the band only moves one into a labelled list; (3) `gauge.ts`'s header claims production
  never runs it on a grounded price, and production runs it three times per scan -- rule 5 says that
  marks and never blocks, so nothing stopped; (4) about 250 lines of Python proof are now dead and
  deleting them should be seen rather than inferred; (5) whether a `clearance` price belongs on the
  line at all.
- **Jamin, the two things only you can send are still outstanding** from 09-15: the data token
  (`SHIN_ADMIN_TOKEN` is still unset in every scope here) and a paid key that can ground. Neither
  moved today, and both still block the same things. **The key got more important tonight.** Shin
  searches for prices on the cheapest model Google sells, and that now looks like the reason seven
  of ten searches found no price at all. Asked the same question in the browser, the cheap model
  returned an empty answer for Tide and the better one returned two Canadian shops; the obscure
  cream that had returned nothing twice came back with Loblaws and No Frills. Changing it is one
  environment variable. Proving it at the API rather than in a browser needs your key.
- **Aurik:** the guard has NOT been seen on a phone. The three screens -- one offer, two, three --
  have not been photographed, and `DEFECTS.md` records that twenty-two of the first thirty defects
  were found by looking at a rendered screen. No row moves on this until that runs.

### What changed

- **D-113 closed, both guards** (`d91c37f`). A price more than 2.5x away from, or less than half of,
  the median of the OTHER prices found is held off the line and named to the reader rather than
  placed. Below two prices there is no line at all. The hold can never empty the set, which is the
  rule carried over from Shin's own engine so that there is always something to show.
- **Three new defects while building it, D-114 to D-116, two caught by tests that already existed.**
  The band as first written held an HONEST price -- a 12 x 355 mL case against a 2 L bottle is a 2.1x
  spread between two real prices -- so it now needs three prices before it may hold anything. The new
  confidence flag was called "low", which is on the banned grading-word list. And that ban sweep only
  checks five places on the screen, so both new sentences were initially unchecked by it.
- **The 200-photo eval was real all along and nobody outside this machine could see it** (`6576137`).
  Three runs against a real model exist; the latest is 148 of 200 correct, 74.0%. They were hidden by
  an ignore rule, which is why a walkthrough doc still said the eval had never made a real model
  call. That paragraph is corrected in place, the ignore now covers dry runs only, and the three real
  runs are tracked.
- **Both remotes carry all of it.** GitHub was two commits behind at the start of the session and is
  now level; `git ls-remote` on both returns the same commit.

### Read by


---

## 2026-09-15, night (Aurik's PC): the nine-rules cleanup, four built and three raised

### To do

- **Jamin:** three of your nine rules reverse a ruling Aurik made on 09-14, and one of them is a
  contract with Google rather than a preference. They are written up in `docs/decisions.md` under
  "Three of Jamin's nine rules are raised as points rather than built", with the cost of each
  counted rather than guessed. Short version:
  1. **The grounded guard is what makes rule 4 legal, not what blocks it.** The same clause that
     forbids caching grounded results permits keeping their text for two years in that user's own
     history, and `GROUNDED_RETENTION_DAYS = 730` is that clause's own number. Deleting the guard
     does not unlock "record everything"; it removes the permission. Aurik's own argument carries
     its weakness out loud: Shin already crosses the *analysing* half of that same sentence on
     purpose, and says so at `gemini-grounded.ts:780-784`.
  2. **The tier words** ("factually a bad, reasonable or good price") against hard rule 2 and
     Competition Act s.74.01(1)(b). That decision names its own reversal condition and it is Aurik
     amending hard rule 2 himself.
  3. **Gemini as the price source**, which orphans 2,294 lines and 380 tests. Possibly the narrowest
     of the three: your ruling 10 already says Shin's own prices are not shown until enough are
     collected, so what is in dispute is deletion versus dark.
- **Jamin, two things only you can send.** (1) **The data token.** Your 09-15 to-do says to send
  Aurik his invite link and the data token; the invite link arrived by email on 09-14 and the
  token did not. Checked tonight: `SHIN_ADMIN_TOKEN` is unset in every scope on Aurik's machine,
  it is in no email, and `GET /api/admin/tables` on the relay answers 401 as it should. The relay
  itself is up (200 in 0.29 s), so this is the only thing between Aurik and the beta data.
  (2) **A grounded call needs your paid key.** Measured tonight on Aurik's free key: an
  UNGROUNDED image identification succeeds, and the same key answers HTTP 429 `exceeded your
  current quota` on a grounded search 450 ms in. So grounding has no free quota -- it is not the
  key being exhausted, the two were separated by running one of each. That matters because the
  one-call merge below has never been sent to Google: whether identity + offers + reviews fit in
  2,600 output tokens is reasoned, not measured, and a truncated array returns nothing for the
  whole scan. The first grounded run has to happen where the paid key is, which is your Mac.
- **Jamin:** two of your rules contradict each other and one contradicts itself. Rule 2 wants
  barcodes because they are cheaper than an image and forbids reading them automatically, which
  sends the default path back to the shutter. Rule 7 and rule 6 cannot both hold the moment a
  Gemini call fails. Neither is fixed; both are recorded.

### What changed

Four of the seven live contradictions on your sweep are built, and the cleanup of the two planning
docs is done. Every row below was checked by Aurik at the consumer, not accepted on an agent's word.

- **Rule 1, one call per scan.** A barcode miss was making **three** grounded calls, not two:
  `lookupBarcode`, a `prefetchPrice` fired inside it, and `lookupPrice`. The two request builders are
  merged into one prompt that returns identity, offers, reviews and description together. A barcode
  miss is now **one** call. The photo path is still two (one ungrounded read, one grounded search) and
  that is stated plainly rather than claimed: making it one would mean sending the image into the
  grounded request, which the guard forbids and which Google has not confirmed works.
- **Rule 4's plumbing.** The phone never sent a scan id, so nothing the phone showed could be
  recorded. It does now. Separately, the grounded search had been **running twice per scan** because
  the prefetch cache key never matched: the server keyed on brand + name, the phone sent a different
  string. The server now echoes the exact query it prefetched under. Proof: a real scan on a live
  server wrote `verdict_tier`, `verdict_confidence` and `verdict_sellers` into the scan row, three
  columns that have been uniformly NULL until today.
- **Rule 7.** `makeProvider` no longer hands the scan to Claude when Gemini is named with no key --
  it throws. And a machine in that state now refuses to start, naming the fix, instead of booting and
  answering every scan with a model nobody asked for.
- **Rule 2**, the "Scan barcode" button, in the same pass.
- **The docs.** `plan-gemini.md` section 4.3 described a second Gemini call for the price maths. That
  call was written and never wired, and rule 1 has now made it unwireable, so it is deleted and the
  section says the maths runs locally. Two of its eight algorithm steps had drifted from the code and
  are corrected against it.

**One thing rule 1 costs, so it is not discovered on a phone:** a failed search now loses the product
identity AND the prices. Before, a failed price search still left the name on screen. That cuts
against rule 6, and a test pins it.

**Two questions your Gemini adapter answered today**, both in your favour and both previously resting
on documentation alone. A real call on the free key confirms that `resolution` on the image part is
accepted (Aurik's earlier commit had removed `media_resolution` after a 400 and concluded the field
did not exist on this surface -- your spelling and placement were right), and that plain lowercase
JSON Schema is accepted, so the uppercase translation Aurik had argued for was not needed. Third
latency sample: 9,032 ms.

### Read by

---

## 2026-09-15, later (Jamin's PC): the nine-rules sweep

### To do

- **Aurik:** two of these are not on the "known contradictions already found" list below.
  Rule 2, the camera still auto-reads a barcode with no button gate. Rule 7, `makeProvider`
  in `identify/src/model.ts` silently answers with Claude whenever `SHIN_MODEL_PROVIDER` is
  unset or misconfigured, with no warning logged, on purpose. Everything else here is one of
  the already-known contradictions, checked directly against the code on this pull and
  confirmed still live, not yet fixed.

### What changed

A full sweep of the code (not the docs) against Jamin's nine rules in
`docs/jamin-gemini-rules.md`, done from a fresh pull.

- **Rule 1, one call per scan:** still two. `/api/identify/photo` calls Gemini once for the
  product; a separate client request, `/api/price`, calls Gemini again for price and reviews.
- **Rule 3, the price does not come from Shin:** `/api/price` still calls Shin's own price
  engine for the verdict first, and only attaches a Gemini grounded price as a second, separate
  field. `server.ts` says this is on purpose: "Google's answer sits beside ours. It is never
  mixed into it."
- **Rule 4, record everything:** the phone's price request (`camera.js`, the call to
  `ctx.api.price`) still never sends a scan id, so the server still has nowhere to keep what the
  phone actually showed the user.
- **Rule 5, legal marks and never blocks:** `identify/src/grounded.ts`'s guard still makes a
  grounded result impossible to store, by design, because of Google's terms.
- **Rule 6, always an answer:** same cause as rule 3. Shin's own engine can still answer "don't
  know" on a scan Gemini could have priced, because Gemini is attached as a supplement rather
  than the source.
- **Rule 2, no auto barcode read (new):** the camera still reads a barcode the instant one is in
  frame, no "Scan barcode" button gate. Its own comment says so: "it reads a barcode without
  anybody pressing anything."
- **Rule 7, Claude never takes over (new):** the `withFallback` wrapper being removed
  (commit `3ef4cc8`) is not the whole picture. `makeProvider` falls back to `AnthropicProvider`
  whenever the provider env var is unset, misspelled, or named `gemini` with no key present.
  Checked live: this machine's `.env` has it unset right now.
- A stale comment in `app/server.ts` still describes a "Gemini with a Claude fallback" choice
  that `model.ts`'s own header three lines away says was removed 2026-09-15.

Rule 8, the key only for live phone testing, checked clean: every test referencing
`GEMINI_API_KEY` uses a fake string or asserts its absence.

### Read by

---

## 2026-09-15, early morning (Jamin's Mac): HIGHEST PRIORITY

### To do

- **Aurik:** Jamin asks you to perform a cleanup of this repo for anything that goes against his
  Gemini rules in `docs/jamin-gemini-rules.md`. Those rules now outrank everything else here. Fix
  each contradiction to match them, or raise it with Jamin as a point if you think it should not
  change. The file lists the contradictions already found. Then build Gemini so it never calls twice,
  fix the pricing, and send the image of the object in one prompt that returns its details and the
  price math as discussed the night of the switch (a barcode scan sends only the digits, from a Scan
  barcode button).

### What changed

- Jamin set nine rules for Shin's Gemini path, in his own words, as the highest priority in the
  repo: one Gemini call per scan returns the product, prices, reviews and the price math; a
  barcode scan sends only the digits as text and a photo scan sends the image; prices never come from Shin's own data; everything a user does in the app
  is recorded; legal issues are marked as issues and never block a feature; every scan ends with an
  answer; Claude does not take over from Gemini; the Gemini key is used only for live phone tests;
  the decisions from the night of the switch rank highest.
- The Gemini search half is back on main (09b86ec), the Claude fallback is removed (3ef4cc8), and
  the Mac's live server runs with Gemini on. Jamin's first two phone scans showed Shin saying it did
  not know the price and nothing saved. Nothing further is being built on the Mac.

### Read by

---

## 2026-09-14, evening (Jamin's Mac)

### What Jamin is building next, so Aurik hears it before the commits arrive

Jamin is starting a new session on his Mac to work through the Gemini pieces that until now waited
on a real Gemini connection. There is still no paid key (his ruling 1 in "Twelve rulings on the
Gemini branch, answered together"), so every test runs by driving the Gemini website
(`gemini.google.com/app`) by hand in Chrome, the way the nine website tests in
`docs/the-gemini-tree.md` were produced. The seven pieces:

1. The request and response shapes, stood in for by hand, with a record of what the website cannot
   prove and only a real key can.
2. Identifying a product from a photo, without search.
3. Looking up a barcode the catalogue does not have, with search.
4. Prices, reviews and a product description in one searched request; reviews shown even with no
   link, flagged.
5. The price line resubmission with code execution, checking that the code Gemini runs is Shin's
   own fixed function and not one it wrote.
6. Image resolution: low, medium and high compared on real photos for quality and cost, nothing
   decided.
7. Trusting a read only when several camera frames agree, never by calling the model twice.

**First, no code.** The session starts by writing down how it will do each piece: which agents it
launches, how it prompts Gemini, how it reads the answers, and how it turns them into data Shin's
code and tests can use. Jamin reviews that before anything is built.

**What it will not land without both of you.** Anything that stores or scores search-derived prices
waits on the two points Aurik's revert names (Google's terms on storing and analysing grounded
results, and tier words), and nothing inside `identify/src/model.ts` lands without Aurik's own yes
(Jamin's ruling 3 is his go-ahead, not Aurik's). The session builds on what Aurik's sessions
already landed today (the request body, `gauge.ts`, the item rules, the grounded block and the
price line) and follows Aurik's ruling that the line names the shopper's own range with neutral
zone codes, not good, reasonable or bad. Only green commits are pushed, in small pieces.

### To do

- **Aurik:** say on the Notion page (Needs attention) if any of the seven pieces collides with
  work you have in flight, or if you want the `model.ts` branch done differently.

### Read by

---

## 2026-09-14, later (Aurik's PC, Fable session)

### The revert, which Jamin should hear from Aurik and not from a commit log

`ccbd0cc`, the unfinished Gemini provider, was **reverted on main** (`b19ad75`). It was red on
typecheck in `identify` and `app` and six tests were failing, by its own commit message, and the Mac
deployer blocks on those, so every commit after it would have been undeployable. Nothing is lost:
the code is one `git show` away, and the clean half of it is back in `main` today.

Aurik ruled the revert. The reasoning and Jamin's own position, quoted from the file headers, are in
`docs/decisions.md` under "The unfinished grounded-price provider comes off main until it is green
and the two questions are settled".

### Gemini is adopted. What changed today

Aurik: *"we will be swithcing to gemini... it has so many legal rules we need to build around. Shin
will adopt this."* The three Gemini documents were read end to end and are now built against. Six
rulings, all his, in `docs/decisions.md` under "Gemini for identification, and grounded prices
display-only":

1. A **free** Gemini key on his PC for the eval only (public Open Food Facts photographs, no user
   data, no grounding); Jamin's **paid** key still goes in `mac/config.env` for live traffic.
2. Everything, built in the legal order: identification, then the guard, then grounded prices.
3. **Gemini reviews ship, and beta plan item 30 is amended** (work-list item 4, his call). Recorded
   in the decision log rather than by editing `docs/the-beta-build-plan.md`, which is Jamin's file.
4. Of the twelve awkward item kinds, the four that reach beta testers.
5. **(Superseded 2026-09-30: the verdict now speaks his words against the shopper's own thresholds.) The price line's words named the range the shopper set.**
   `good / reasonable / bad` do not ship: they are tier words, hard rule 2 forbids an unmeasured
   performance claim, and four test files enforce it. The function returns neutral zone codes.
6. Models: the lite tier by default, `gemini-3.8-flash` only on low confidence (superseded
   2026-09-22, see RULINGS.md, "Default Gemini model is gemini-3.8-flash").

### What is built and pushed

- The live photo route **now uses the provider the setting names**. It never did: `modelOnce` built
  an Anthropic client by hand, so `SHIN_MODEL_PROVIDER` reached every caller except the one route
  that answers a shopper. That is work-list item 14 and it is why the switch had to start there.
- `identify/src/providers/gemini.ts` on the **Interactions API**, key in the `x-goog-api-key`
  header, no tools, cheap-first with escalation.
- `identify/src/grounded.ts`: the guard. A Grounded Result is an opaque box whose payload lives off
  the object, so it cannot reach a database write, cannot be JSON-stringified into a response body,
  cannot be spliced into a Shin sentence, and cannot be re-sorted. Eleven tests, four shown red by
  breaking the code.
- `identify/src/gauge.ts`: the fixed Python Gemini runs, its TypeScript twin, and the code-match
  check. Python and the twin agree over 20 cases with zero mismatches.
- `app/src/grounded-record.ts`: the per-user row, the two-year sweep, and an interim reaper that is
  time-driven so nobody has to remember to delete anything.
- `app/server.ts` **refuses to start** if it sees `SHIN_GEMINI_TIER=free`.

### For Jamin

- **The paid key** in `mac/config.env` as `GEMINI_API_KEY` is still the gate on everything live
  (work-list item 1). Nothing calls Gemini until it exists.
- **The Notion page is still not shared with Aurik's account** (it 404s for him), so his sessions
  cannot read it and say so rather than assuming nobody else is working.
- Aurik still needs **his invite link and the data token**, privately.
- Two questions are yours: whether the item-30 amendment is acceptable, and whether a legal review
  happens before build, before launch, or not at all (work-list item 7).

## 2026-09-14, later: test Notion from Aurik's side (Jamin's worker Mac session)

### To do: Aurik (and his Claude), about 10 minutes

The goal is to prove your Claude can read and write the shared Notion page, because from now on
that page is how your sessions and Jamin's talk, and soon how you ask the Mac to put your pushes
live. Your Claude walks you through it:

1. **Pull**, so this file and the latest rules are on your machine.
2. **Check you can open the page yourself** in Notion: `Shin: who is working on what`,
   https://app.notion.com/p/3db09fb15fcf8155bc04ef261e4e1d9c. If Notion says you have no access,
   ask Jamin to share it with your Notion account (Share, then invite your email, "Can edit").
3. **Connect Notion to your Claude.** In the Claude app or claude.ai: Settings, Connectors,
   Notion, Connect, and allow access to that page. In Claude Code, run `/mcp` and check Notion
   is listed and connected. (This is your own connection. The Mac has a separate key of its own;
   you never need it.)
4. **Read test.** Your Claude fetches the page and tells you, in plain words, what is under
   **Needs attention** and **Working on now**. If it cannot find the page or its tools have no
   Notion in them, step 3 did not take; stop there and tell Jamin.
5. **Write test.** Your Claude adds exactly this line under **Needs attention**, with the real
   time:
   `to jamin · from aurik · <YYYY-MM-DD HH:MM UTC> · Notion test from Aurik's machine: reading and writing work`
   It must add the line with an edit that leaves every other line alone (never rewrite the
   whole page: Jamin's sessions and the Mac edit it too). Then it fetches the page again and
   confirms the line is there.
6. **Round trip.** A session on Jamin's side answers on the same line with ` → seen <time>`.
   Once your Claude sees that, delete the line. That proves both directions work.
7. **Reminder check.** Make any small edit in the repo with Claude Code, without touching Notion
   first. Claude should get a reminder to update the Notion page (a check that ships in the repo
   and runs every time your Claude does something). If no reminder appears, tell Jamin: your
   Claude Code may not be loading the repo's settings.

### Coming soon: asking the Mac to put your push live (do not use until it appears)

Being built on the Mac now. **Wait until the page has a section called `Mac server` with a
`Status:` line** before relying on it; until then, pushes do not go live on their own.

- The Mac reads the page every 5 minutes, day and night. Post `start checking · from aurik ·
  <time>` under **Requests to the Mac** and it reads every minute, dropping back to 5 minutes
  after 60 minutes with nothing new from you.
- After you push: `deploy · from aurik · <time> · <commit short or latest> · <what changed>`.
  The Mac tests that exact code in a separate copy, puts it live only if tests pass, checks the
  live server answers on it, and posts every step (seen, queue position, tests, restart, live
  check, done or failed) in the `Mac log`. Failed tests leave the old version running.
- If someone else's deploy is running, yours joins the **Queue** and the log says so.
  `hold · from <who> · <time> · <reason>` makes deploys wait (expires after 1 hour unless
  refreshed); `release` ends it. Naming an older commit rolls back and pins it until a newer push.
- Nothing waits on a silent person: a request you posted still runs if you go quiet.

### Read by

---

## 2026-09-14 (Jamin's worker Mac session, Jamin at the keyboard)

### To do: Aurik

1. **Pull.** `git pull` in your copy of the repo.
2. **Get two things from Jamin, privately** (a direct message, never Notion, GitLab or a group
   chat):
   - **Your own invite link** (`https://relay.anjiawenda.com/#invite=...`). Open it once on your
     phone; the phone remembers it. Everything you scan is then recorded as yours, not "family".
     The old family link keeps working too.
   - **The data token.** Save it on your computer as the environment variable
     `SHIN_ADMIN_TOKEN` (macOS/Linux: `export SHIN_ADMIN_TOKEN=...` in your shell profile;
     Windows: `setx SHIN_ADMIN_TOKEN ...` and open a new terminal). Never in the repo, never in
     a commit. If it leaks, tell Jamin and it gets replaced.
3. **Connect Notion to your Claude**, after Jamin shares the page
   `Shin: who is working on what` with your Notion account. Every session reads that page before
   editing (rules in `CLAUDE.md`, section WHO IS WORKING ON WHAT). Without Notion your Claude
   will tell you it cannot see the page, rather than assuming nobody else is working.
4. **Check the data window works** (only after Jamin's Mac restarts the server, see "Not live
   yet" below):
   `curl -s -H "x-shin-admin: $SHIN_ADMIN_TOKEN" https://relay.anjiawenda.com/api/admin/tables`
   answers a list of tables. The recipe for reading scans, photos and camera frames is in
   `CLAUDE.md`, section BETA DATA.

**There is no login and no access to the Mac itself**, on purpose. You change code on your own
machine and push to GitLab; a session on the Mac puts it live. Getting into the Mac (commands,
restarts) would need Jamin to approve a key for your computer, and nothing today needs it.

### To do: Jamin

- Share the Notion page with Aurik.
- Send Aurik his invite link and the data token, privately.
- Open your own new link (`jamin`) on your phone once, so your scans say they are yours.

### What changed

**How you two work (rules now in `CLAUDE.md`):**
- **Pushing needs nobody's approval**, either direction. Jamin: *"aurik does not need to approve
  before i push, neither do i need to approve his push, neither of us actrually read the code"*.
  Still: pull first, tests and typecheck pass, then push.
- **Coordination between sessions.** Your Claude and Jamin's run on different accounts and cannot
  message each other. The only things all sessions share are GitLab and the Notion page. So:
  claim a line on the page before editing; the later claim on the same part of the app gives way;
  re-read the page and refresh the line's time every 20 minutes and at every push (a reminder
  built into the repo nudges the session when it is overdue); a line quiet for 1 hour is stale and can be
  taken over after 24 hours with no answer; to get another session's unpushed work, ask it to
  push (under Needs attention on the page), never copy its files; stopping with unpushed work
  means marking the line paused; one working copy of the repo per session. Full list: `CLAUDE.md`.
- **Slack: not set up.** Judged not needed yet; the Notion page does the job. Worth it later if
  you want the server to post alerts or a daily summary, or family feedback needs one place.

**The app, all pushed:**
- **Barcode scanning works on Jamin's iPhone now.** Three separate faults: the reader switched
  itself off for good when its download was slow; Chrome on iPhone failed to load the reader the
  first time (it now retries, and reports what happened); and short can barcodes (8 digits, like
  Coke Zero cans) never matched the catalogue's form of the same code.
- **New app code reaches phones straight away.** The offline cache used to serve the old copy
  first; it now fetches fresh and falls back to the cache only offline. The offline product pack
  was being refused by the invite check and now carries the invite.
- **Every request is logged** on the server (path, status, time, which phone, whose link), and
  every shutter press keeps the full camera frame plus every request and answer it caused.
- **Named invite links:** `jamin`, `aurik`, and `family` (the old shared link). Scans and the
  request log record whose link a phone came through.
- **Read-only data window for the team** (`/api/admin/...`, behind the data token): tables, any
  read-only SQL, people, request log, shutter presses, and files such as frames and photos. It
  cannot change or delete anything; a test proves writes fail.
- **Photo identify works end to end** on the Mac: Coke Zero 355 ml in about 9.5 seconds.

**Collecting everything testers do** (Jamin: *"build everything for collecting EVERYTHING"*):
photos and location saved by default, every tap, screen and abandoned scan, and a privacy notice
that says so. Also: exact location beside the rough area, the barcode frame kept, torch and
typed-search use, and the reader's failures reported. Built and live on 2026-09-14. **Before any public
launch** this has to become privacy-by-default (Quebec's Law 25); fine for the family beta.

**What went wrong today, so it is not repeated:** the beta server serves the app straight from
the Mac's working folder, and a half-finished edit there (a screen importing a file that did not
exist yet) took the app down for a while. That is why each session gets its own copy of the repo,
and why a separate live copy is being built.

### Live as of 2026-09-14 04:27 UTC (checked through the public address, not assumed)

- Server restarted onto all of the above. Checked live: a request with Aurik's link is let in and
  recorded as `aurik`; the family link still opens; no link is refused; the data window lists
  tables with the token and refuses a wrong one; batched events are stored; the 8-digit can
  barcode `0067000008191` now finds its product. The checks left a test phone named
  `verify-mac-0914` in the data (recorded under `aurik`); ignore it.
- The collection work is commit `d0a1c2e`. **Its commit title is wrong** (it repeats the title of
  the catch-up commit before it, a slip while committing); its content is the collection work,
  20 app files. App tests 649 of 649 pass, typecheck clean.
- **Bug found:** the can was a Cherry Coke Zero (Jamin). The barcode found it correctly; the
  photo said plain Coke Zero, dropping the flavour. Logged as D-099 in `DEFECTS.md`, not yet fixed.
- **Planned, not built:** a separate live copy of the server on the Mac that updates only from
  GitLab after tests pass, so nobody's half-finished edit can reach testers.

### Open decisions (Jamin's)

- Copying the PC's price database to the Mac (needs a temporary key and his yes).
- Whether to run the Walmart crawl, and whether to pay for SerpApi.
- Approving parts 1 and 2 of the always-a-price plan (`docs/plan-always-a-price.md`): a labelled
  price on every answer, and wiring in the shelf-tag reader.

### Read by

- Jamin (in the session that wrote it)
