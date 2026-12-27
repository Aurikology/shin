# NOW, the one thing being worked on

*Keep current state to one screen. This file governs state. RULINGS.md governs rulings. Resolve conflicts here.
Earlier history and the October price-category plan are in `docs/archive/now-history-2026-09-27.md` and `docs/archive/now-history-2026-11-11.md`.*

---

## Current state of the beta: the catalogue

The September catalogue run is in `docs/archive/now-history-2026-12-03.md`.

**Procedural notes for the next catalogue load, still true:**
- Run the canonical-spelling pass AFTER the load, not before. Last time the duplicate cleanup ran
  an hour ahead of the British Columbia load and the load recreated the class behind it.
- After any category fill, restart the search workers: `rebuildCategories` invalidates their
  memoised tag sizes.
- Categories (2026-10-08): every load ends with the canonicalize pass (real Open Food Facts chain,
  raw tags kept); `npm run check:categories` must exit 0 after it. The PC's four pre-change
  backups (before-8digit-canon, before-category-canon, both before-dedupe) were deleted 2026-10-13
  on Jamin's word to free disk; the raw tags in catalogue.db are the undo. The phone pack needs a re-export to carry it.

**Pricing without data, 2026-09-28:** Jamin's nested-category design, the flawed first plan and
why, and the Gemini liquor test (typical within 20% for 61%, its own ranges catch only 53%, 0.7x
to 1.4x of its typical catches 80%; skips 23% of lines): `research/gemini-price-test-2026-09-28/`.

## What is being worked on: the tester launch

- **2026-12-26 evening (Aurik's PC):** edge cases, what shoppers do that nobody planned. D-374 to D-380 fixed, each red first: a closed search
  no longer files the next item's price or opens the subscription screen, a junk name does not stick to a barcode, a full phone still
  saves, typed barcode digits are scanned, Ask to Buy is not "failed", "constructor set" searches. New `scripts/chaos-walk.mjs`
  (seeded, in the polish-loop skill). Gate ux 595/0, app 3000 with one load timeout (10/10 alone), catalogue 625/0. Not seen on a phone;
  for build 22. Aurik does the phone run tonight. Open for him: the French line `paywall_pending`, and the Progress $0.00 question below.
- **2026-12-26 (Jamin's PC and the Mac):** build 21 (1.0.1, b7ccef27) is on TestFlight, VALID, internal only; 18 is still the one
  attached. Word reading has been on no real iPhone. Next is build 22: what Pexi says when it can't give a price (six endings,
  docs/decisions.md) and the fix for iPhones on iOS 16.0 to 16.3 (D-372). Build 19 (44fa3c61) added
  Jamin's six phone fixes (D-355 to D-358, automatic flash in setup, package text scan) to 18. 18 is still attached; nothing
  submitted. Waits on the real-iPhone check and Jamin's word on which build replaces 18. The price-range fix is live (431384ad).
- **2026-12-23 (Aurik's PC):** polish-loop while build 18 waits on Jamin (Aurik does the phone run tonight). Live server health 200; gate typecheck 0, 2914 pass with one load flake in Jamin's answer-key test (10/10 alone), ux 581/0. Walk EN 0 problems on 110 screens; FR on the two narrowest phones 0 (the five-phone FR walk was stopped by the PC running low on memory). Read by eye: D-348 the Claude line above Accept had the switch row showing through it (4a8f1a2), D-349 the asleep zZ vanished in dark (f757484); ledger A5 How Pexi works' back is the round chevron (04192825). Build 18 from 04192825 or later. **Open for Aurik:** Progress before any Bought mark says "$0.00 · Less than the typical shopper · on 0 buys" (his 11-25 ruling shows the comparison from the first visit); on zero buys that line is a comparison with nothing behind it. Proposed: until the first Bought mark the hero shows only the quiet $0.00 and the line under the tear says what to do. Not built until he rules. Not seen on a phone.
- **2026-12-22 (Aurik's PC):** Jamin's receipt redesign merged to main on Aurik's word (he tried build 17 on his phone; 296912d6, both remotes). His C10/C6/C8/C2 polish is replaced by it. Aurik's ask: the terms screen laid out as Apple's Terms and Conditions sheet (dd1bfc96): one card, lettered rows that jump to each part, Agree with Disagree under it. Disagree records nothing; agreement version unchanged. Gate typecheck 0, 2914/0, ux 580/0. Walk EN 0 problems on 110 screens. The walk now measures tap areas, not drawn boxes, so its 40 standing false notes (switches, setup toggles, the search arrow, all with invisible hit areas) are gone. Aurik's ruling on the 12-19 open item: the terms said twice that typed words go to Claude; the document intro's sentence is cut, the line above the button stays (RULINGS), Part A still carries it. Then Aurik's "complete all of these in order": four launch calls made (decisions.md: referrals as built, Quebec in, text scan off, better-buy hidden); referrals on the no-build switch (284309e0); build 18 asked of Jamin with his Apple/account items (comms 2330). Aurik does the phone run (checklist page https://claude.ai/artifact/VQQkMndjtANUtWDw8xzBnE) and the age rating. App Review notes made true to build 18 (70317eab). Waiting on Jamin: the live server has not deployed main since 17:23Z; App Store screenshots retaken anyway from today's app files with live answers, EN and FR, captioned in the new brand (8c7533ca); that found D-347, the grey strip beside Saved rows (fixed 4e37e6b7). Build 18 from 8c7533ca or later. Not seen on a phone; the terms screen reaches phones with the next build (Jamin's call).
- **2026-12-19 (Aurik's PC):** polish-loop. GitLab sign-in on this PC has expired (Git Credential Manager needs a window the session can't show), so Jamin's work could not be pulled and pushes reach GitHub only until Aurik signs in again. Live server health 200. Gate 2877/0, ux 576/0; `scan-scale` green this run. Walk EN 0 problems on five phones. A4 built: the welcome's back control is pagebar's chevron, not an arrow (374328a). Open for Aurik: the first screen says twice that typed words go to Claude (consent text, not trimmed without his word). Not seen on a phone.
- **2026-12-10 (Aurik's PC): the Apple rule.** Aurik: when unsure, do what Apple would do (decisions.md, polish-loop 4b). C2 built: the price leads the verdict sheet (362acba). First screen's footer fixed (79d2245), step dots, chevrons, titles said once. C3, C4, C11 dropped. Open: `test/scan-scale.test.ts` red on Aurik's PC, alone too (a scan 33 ms with 400,000 prices against 6 ms with 2,000): Jamin's lane. Not seen on a phone.
- **2026-12-09 later (Aurik's PC): the Cal AI pass.** Aurik: "create a workflow that loops and improves the UI ... based on CAL AI".
  polish-loop gained §4b, a ledger of Cal AI patterns built one per commit inside the rulings (94acb95). Built and pushed:
  C6 Progress with no scans is one card, face, line, Scan (6021351, c590255); C8 Progress's big numbers roll up (e9b2970, 6fdb683);
  C5 each Progress row says when (b02d6c6); C10 Settings opens on a Pexi Plus card (f23b91b). Gate on f23b91b: typecheck 0, 2871/0, ux 576/0
  (Jamin's two Windows reds did not show this run). Galaxy S8 walk light and dark 0 problems, read by eye; a11y sweep light and dark 0 problems (15 states, 45 taps each). Jamin: nothing new on main since 12-04.
  **Open for Aurik, three Cal AI rulings:** C2 verdict sheet as Cal AI's result page (redoes 12-04 glass), C3 a percent ring while waiting
  (the percent would be invented), C4 Progress top as one ring card (restructures his 11-22 Progress). Not seen on a phone; next build is Jamin's call.
- **2026-12-09 (Aurik's PC):** polish-loop. Nothing was unpushed at the start (both remotes b0f84b8). Live server health 200.
  Walk EN 0 problems on 130 screens; read by eye at 360 px it showed two look faults, both fixed and pushed one at a time:
  D-344 Progress before the first buy (no empty chart panel repeating the hint over dead range buttons, zero drawn quiet; 920781d)
  and D-345 the Settings price-ranges line wrapping into a stray dot (d5bec54). Gate on 920781d: typecheck 0, 2863/0, ux 574/0.
  Re-walk Galaxy S8 0 problems, both fixes seen in the shots. Not seen on a phone; next build is Jamin's call.
- **2026-12-08 (Aurik's PC):** polish-loop again. Live server health 200; gate 2862/0 and ux 574/0 at the start.
  The walk now runs in French too (`--lang fr`, a43dc59): first French walk 0 problems on 130 screens. Read by eye,
  the 320 x 568 camera showed the first-visit tip lying across the scan frame's top corners (D-343; real on a
  360 x 640 Android after its bars, not on any iOS 16 iPhone). Fixed 9684a7a: the frame centres below a note and
  shrinks to fit (188 px there; 216 everywhere taller); two new walk checks, both seen red first. Double-check on
  9684a7a: walk EN 0 and FR 0, WebKit 39 taps 0, fake camera 0 errors, a11y light and dark 0. One unrelated flake
  in the fix's gate (security-address f8, 3 of 3 green alone). Not seen on a phone; reaches phones with the next
  build (Jamin's call). S3 and the referral reward still wait.
- **2026-12-07 (Aurik's PC):** new `polish-loop` skill and `scripts/phone-walk.mjs` (five emulated phones,
  320 to 430 px, both themes, Aurik's "smartphone option"). First walk found D-341: the Settings tab bar drawn
  over the headings at the top on every phone (a stray `</div>` from the 12-04 reorder), fixed b7b9b02; then
  D-342, rows reading through the bar (glass at 88-90%), fixed 70ed621. Walk after: 0 problems on 130 screens;
  gate 2862/0 and ux 574/0 (no Windows reds this run); a11y light and dark 0. Live server health 200. Not seen
  on a phone; both reach phones with the next build (Jamin's call). S3 and the referral reward still wait.
- **2026-12-06 (Aurik's PC):** no new push from Jamin on main. The Mac lanes report build 16 of 1.0.1 (mac-release-1.0.1,
  from 76d8057; carries the 12-03 fixes but not referrals, glass or D-329) and phone pass 102 on 180a50b (French, Settings
  order, invite offline proven; the question card, Share Pexi and the tap count not proven). The question card's miss
  led to D-340 (875e39b): a review ask that never went out held the card back for good. Fixed, not seen on a phone.
  Share Pexi and the tap count look like driver faults (script click has no user gesture; the walk expected a
  Continue/Skip). Open for Aurik: APP-SPECS S3 (verdict words only, never in the first five minutes) would reverse his
  12-03 rating rule (two clear answers, first visit allowed); not built until he rules.
- **2026-12-05 (Aurik's PC):** A free scan from an invite spent on a lookup that never answered now comes back
  (referral.ts settleSpends, migration 27). Open between the founders: Jamin's distribution plan has the referral reward
  "later, at about 2,000 weekly users" as a month of Plus (docs/distribution/APP-SPECS.md S8), Aurik's ruling is 5 free
  scans now (merged in 180a50b); one of them stands.
- **2026-12-04 (Aurik's PC):** Aurik's four, in order. (1) D-329 settled: "What did you do?" drawn on a Bad
  price (9c1c6af; its server route is Jamin's, comms note), savings handler out. (2) "Pexi's estimate" said once on the
  share card, Saved, Past scans (f656719). (3) Referrals (gap 104) built on Aurik's ruling "referrals get free scan": 5 each, owner earns for 10 phones;
  server half included (referral.ts, migration 26), comms note asks Jamin to look before deploying.
  (4) The verdict sheet goes glass around its tier field (glass.css). None seen on a phone; next build is Jamin's call.
- **2026-12-03 later (Aurik's PC):** Jamin's gap list, Aurik's lines: rating prompt asks after a second clear answer
  (gap 103, 902b07a); Settings first pass (gap 106, 7a3d4b9: one language tick, price ranges fold into one row);
  the glass look on every page behind the camera (0d768ad, glass.css). None seen on a phone; next build is Jamin's
  call. Open: referrals (gap 104, needs a reward decision), D-329's dead buttons, the verdict sheet in glass.
- **2026-12-03 (Aurik's PC):** four phone reports from Aurik. Three fixed in code and pushed, none seen on a
  phone, all waiting for the next build (Jamin holds builds): no-connection pill on every screen (D-323, af5ea55),
  verdict readable at arm's length (D-324, 7759524), a too-broad typed search ends at once with what to do
  (D-325, 8cb5e17; the server half is Jamin's, comms note). Text scan (D-326) was off in store builds on
  purpose; Jamin brought it back on 2026-12-25 as a button on the name step (c6f0b45), for the build after 18. App Store screenshot concepts (6 frames, Cal AI pattern):
  https://claude.ai/artifact/KCrfxUSzi7C1UJ24dsNthq
- **2026-12-01 (Aurik's PC):** no Jamin messages waiting. Play phone set retaken at 360 x 720 from the live
  app (AND-5, 9b80d47; five frames in the iPhone order, uploading to Play Console is Jamin's). The run found
  D-294 (Saved name split mid-word at 360 px), fixed in 2275c6f after build 15's commit: the next build carries it.
- **2026-11-30 (Aurik's PC): build 15 asked of the Mac from e595db2** after a pre-build sweep (gate,
  Safari-engine, fake camera, accessibility in light and dark: 0 problems); one fix pushed on the way
  (D-293, Settings mail rows underlined). Same two Windows reds, Jamin's. Not seen on a phone.
- **2026-11-29 (Aurik's PC):** the server runs on Oracle Cloud since the 11-28 cutover (Jamin; the Mac
  keeps building). Main at b6dc72f carries the status bar icon fix (8666639, AND-8) on top of build 14's
  content and the depth pass: the next build comes from here (asked in notes/catch-up.md). Aurik's
  PC-buildable list is empty; what is left of his needs a phone (D-250 crashes, D-237 torch, VoiceOver,
  a sandbox purchase, D-268 items 18 and 27) or Jamin. On Windows `npm test` has 2 reds that are Jamin's
  (scenario check EBUSY, D-262 preview test), both red on clean main.
- The November entries (builds 11 to 14, the launch review, the bug sweep, early access) are in
  `docs/archive/now-history-2026-12-20.md`.

What stands between the MVP and 10-20 testers is one list: `QUEUE.md` bands 7 (launch) and 7B (the
cheaper lookup, `docs/cheap-lookup-logistics-2026-09-23.md`). Settled in code: a typed name
answers only from Shin's own data (no Gemini call), and the barcode button sends no photo. Settled
in `docs/decisions.md`: CA$3.99 a month, CA$29.99 a year; RULINGS.md, "Shin Plus pricing and
free scans" (2026-11-05): 10 barcode scans a week free, 100 with Plus, once a test purchase works.
The invite code is set on the Mac (D-164).

**Shin is catalogue first, switched on for testers 2026-09-28 (RULINGS.md, "Catalogue first;
Claude, with no web search, is the capped price-range fallback").** The catalogue names the product
(text on the object searched, top 3 returned, manual entry on no match), Shin's own math gives the
price range, and when Shin has no price, Claude is asked for a typical range with no web search,
capped per month. No shopper answer comes from Gemini (Jamin, 2026-09-28: *"We are not using gemini
at all for the client side answers"*). The setting is on by default in code; the Claude range ask
is built (identify/src/range-ask.ts, 2026-10-13) and wired into the barcode and typed paths
(typed path fixed a551c4a, D-274). The old
single-row photo matcher removed in `d3e4f0b` (2026-09-19) stays removed: the new search returns
three for the shopper to pick, never one row forced out of millions.

**Do not quote the old "32 of 52 failures is retrieval" figure as current.** It was measured while
the catalogue still picked the product, which is exactly the work the deletion above removed from
the critical path. Aurik's ruling, 2026-09-21: re-measure before building any retrieval work on it.
No one should quote 32/52 as current.

## Open blockers

**App Store submission of 1.0 (Jamin 2026-11-05: submit, manual release, EU left out).** All that
is left, each item owned by Jamin or Aurik (RULINGS "Who owns what"), is one list:
`docs/launch-gaps-2026-11-06.md`. Top item: the packaged app never completed a server call (fixed in
9a1a9c1, not live yet). Older blockers: `docs/archive/now-history-2026-11-05.md`.

## Waiting on Jamin or Aurik
- **Paywall go-live, 2026-11-17:** `docs/paywall-go-live-2026-11-17.md`. 10 a week free kept. Stage 1 (seller line, cancel row on the iPhone) pushed 4c561dd; build 10 asked of the Mac; Stage 3 with Jamin (trial, store text); next is Aurik's sandbox purchase on build 10, then the limit goes on.
- **D-250 closed 2026-11-17:** Aurik, *"the app does not crash, and the phone screen looks good"*, on the build his phone holds (8 or 9). Paywall purchase (launch gaps 7) still not run.
- **Claude range ask, 2026-11-18 (D-274): live.** Typed unpriced groceries answer with Claude's range
  (Rao's marinara $5.99 to $7.99 a jar); the earlier "no ask" was a probe with no country.
- **The free limit is ON live (2026-11-18 15:10Z, `/api/quota` answers `limit: 10`)**, ahead of
  Stage 4 (the sandbox purchase). Asked of Jamin: keep it on or unset it until the purchase works.

- **Readiness register, 2026-11-20:** 45 of 93 items named in commits since 11-18; Aurik's side built or waiting on his phone. What is left (server code for Aurik's sessions on Jamin's yes, and Jamin-only account steps) is in `comms/messages/2026-11-20-aurik-to-jamin-readiness-register-what-is-left.md`.
- **Desk pass 2026-11-19 (Aurik's PC), for Aurik to read:** storage audit (R79): a wiped phone now gets back its look, language, the newest watchlist entries and Past scans (2026-11-20, not yet on a phone); 4 smaller gaps left in the audit. The invite-code gap is browser-only. Support replies drafted (`docs/support/replies.md`, French needs his read; the one-phone restore paragraph waits on the two-phone sandbox test, R21).

## Next steps

1. Ship `QUEUE.md` bands 7 and 7B to get to 10-20 testers.
2. Confirm unit 16 is live on the Mac server and close the catalogue plan out fully.
