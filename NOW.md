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

- **2026-12-29 (Aurik's PC):** **1.0.3 is on the App Store in Canada** (Apple's lookup, 14:25Z). Whether it holds the 12-27 and 12-28 example and saved greeting is not
  confirmed. "Type a name instead" on the subscription screen opens the name field (D-418; it opened a bare camera), and a saved item has "Check a new price", which opens the
  pad on it. Phone walk 0 problems on the two narrowest phones, EN and FR. Not seen on a phone; phones get both with the next build. The live web files matched a5ee0d31.
- **2026-12-28 (Aurik's PC):** a return visit is greeted with a saved item and its usual price, one tap to Saved (camera.js savedReturnFacts). Before a push:
  `node scripts/server-gate.mjs`. Not seen on a phone.
- **2026-12-27 late (Aurik's PC):** Aurik's three open calls are answered (docs/decisions.md): the two purchase lines in French approved, the rating prompt stays on the
  second clear answer, and "Nothing handy? Try one" is built (camera/example.js, a120). Phone walk 0 problems on the two narrowest phones, EN and FR. Not seen on a phone;
  build 23 has it only if built from this commit or later.
- **2026-12-27 night (Jamin's PC):** a pass over all of Pexi (D-399 to D-402, D-405, D-406; catch-up has it in plain words). Weekly price loads run again; packs are not
  priced twice; a package with store prices is priced by them; world names file live on the server (refresh by hand, monthly: header of
  catalogue/src/fetch_us_names.py). The tag's price is offered, the barcode stays the scan. The open calls are decided (RULINGS, "Five open calls"); Kroger stays on by Jamin's word. Build 23 is asked of the Mac.
  Jamin's 25 shop photos were run through it: a shop's own tag now names its product (D-411 to D-414). Not yet seen on a real iPhone.
- **2026-12-27 (Aurik's PC):** seventeen more edge cases, D-386 to D-397, D-403, D-404 and D-407 to D-409: the share card, yesterday's shop is not today's, a shop in any alphabet can be picked, a closed pad no longer brings the last product back for the next
  thing, a paid purchase is never called failed, typed prices survive a busy server and keep their place, Removed works for items saved by
  name. French: "tu" on the price screens, grammar in the terms. Not seen on a phone; build 22 (from 9810fc8c) has none of it.
  **Server:** since 12-27 evening it follows GitLab with a read-only key, so Aurik's pushes go live on their own. D-386 to D-403 are live on the web; phones get them only with build 23.
  **For Aurik:** the phone run, the age-rating form by 2027-01-12.
- **2026-12-26 evening (Aurik's PC):** edge cases, what shoppers do that nobody planned. D-374 to D-380 fixed, each red first: a closed search
  no longer files the next item's price or opens the subscription screen, a junk name does not stick to a barcode, a full phone still
  saves, typed barcode digits are scanned, Ask to Buy is not "failed", "constructor set" searches. New `scripts/chaos-walk.mjs`
  (seeded, in the polish-loop skill). Gate ux 595/0, app 3000 with one load timeout (10/10 alone), catalogue 625/0. Not seen on a phone;
  for build 22. Aurik does the phone run tonight. Open for him: the French line `paywall_pending`. Progress $0.00 is ruled and built. Haptics (D-382, the ruler) and double taps (D-383, D-385) too.
  The camera returns by itself after a call (D-384), and usage events wait for the yes (D-354).
- **2026-12-26 (Jamin's PC and the Mac):** build 21 (1.0.1, b7ccef27) is on TestFlight, VALID, internal only; 18 is still the one
  attached. Word reading has been on no real iPhone. Build 22 is asked of the Mac (from de8ad5a or later): what Pexi says when it can't give a price (six endings,
  docs/decisions.md) and the fix for iPhones on iOS 16.0 to 16.3 (D-372). Build 19 (44fa3c61) added
  Jamin's six phone fixes (D-355 to D-358, automatic flash in setup, package text scan) to 18. 18 is still attached; nothing
  submitted. Waits on the real-iPhone check and Jamin's word on which build replaces 18. The price-range fix is live (431384ad).
- **2026-12-23 (Aurik's PC):** polish-loop while build 18 waits on Jamin (Aurik does the phone run tonight). Live server health 200; gate typecheck 0, 2914 pass with one load flake in Jamin's answer-key test (10/10 alone), ux 581/0. Walk EN 0 problems on 110 screens; FR on the two narrowest phones 0 (the five-phone FR walk was stopped by the PC running low on memory). Read by eye: D-348 the Claude line above Accept had the switch row showing through it (4a8f1a2), D-349 the asleep zZ vanished in dark (f757484); ledger A5 How Pexi works' back is the round chevron (04192825). Build 18 from 04192825 or later. **Open for Aurik:** Progress before any Bought mark says "$0.00 · Less than the typical shopper · on 0 buys" (his 11-25 ruling shows the comparison from the first visit); on zero buys that line is a comparison with nothing behind it. Proposed: until the first Bought mark the hero shows only the quiet $0.00 and the line under the tear says what to do. Not built until he rules. Not seen on a phone.
- **2026-12-22 (Aurik's PC):** Jamin's receipt redesign merged to main on Aurik's word (he tried build 17 on his phone; 296912d6, both remotes). His C10/C6/C8/C2 polish is replaced by it. Aurik's ask: the terms screen laid out as Apple's Terms and Conditions sheet (dd1bfc96): one card, lettered rows that jump to each part, Agree with Disagree under it. Disagree records nothing; agreement version unchanged. Gate typecheck 0, 2914/0, ux 580/0. Walk EN 0 problems on 110 screens. The walk now measures tap areas, not drawn boxes, so its 40 standing false notes (switches, setup toggles, the search arrow, all with invisible hit areas) are gone. Aurik's ruling on the 12-19 open item: the terms said twice that typed words go to Claude; the document intro's sentence is cut, the line above the button stays (RULINGS), Part A still carries it. Then Aurik's "complete all of these in order": four launch calls made (decisions.md: referrals as built, Quebec in, text scan off, better-buy hidden); referrals on the no-build switch (284309e0); build 18 asked of Jamin with his Apple/account items (comms 2330). Aurik does the phone run (checklist page https://claude.ai/artifact/VQQkMndjtANUtWDw8xzBnE) and the age rating. App Review notes made true to build 18 (70317eab). Waiting on Jamin: the live server has not deployed main since 17:23Z; App Store screenshots retaken anyway from today's app files with live answers, EN and FR, captioned in the new brand (8c7533ca); that found D-347, the grey strip beside Saved rows (fixed 4e37e6b7). Build 18 from 8c7533ca or later. Not seen on a phone; the terms screen reaches phones with the next build (Jamin's call).
- The entries of 12-03 to 12-09 are in `docs/archive/now-history-2026-12-28.md`.
- The November entries (builds 11 to 14, the launch review, the bug sweep, early access) are in
  `docs/archive/now-history-2026-12-20.md`; 11-29 to 12-01, 12-10 and 12-19 in `now-history-2026-12-26.md` beside it.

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

**1.0 is on the App Store in Canada since 2026-12-02** (Apple's lookup, read 2026-12-27). What blocks 1.0.1: the real-iPhone check and
Jamin's word on which build goes to review. The list 1.0 was submitted from is `docs/launch-gaps-2026-11-06.md`.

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
