# NOW.md entries of 2026-12-03 to 2026-12-09, moved 2026-12-28

History, not state. NOW.md holds the current state.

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
  12-03 rating rule (two clear answers, first visit allowed); he kept his rule on 12-27.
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
