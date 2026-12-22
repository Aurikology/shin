# Where the receipt redesign stands (2026-12-21, 13:10 Toronto): THE ORDER IS FINISHED

Kept current after every screen, so a fresh session loses nothing. Read BRIEF.md first, then this, then SCREENS.md (generated:
`node docs/design/receipt-redesign/built/screens-md.mjs`). The job's mail history is `node ~/claude-mailbox/mail.mjs job
pexi-redesign --all`; the PC's open order is 20261221052347-pc-2c09f4 (taken by the Mac, ack it when the order is finished).

## If you were started by the Mac's resumer
`~/bin/pexi-resume.sh` started you because nobody was on the job after a usage limit. It wrote `~/.worker-state/pexi-redesign/owner`
naming your pid, and it will not start another session while yours writes its transcript or runs a command. Just carry on from
"Next" below. When the whole order is done, post `mail progress --to pc --job pexi-redesign --done --note "<result>"`: that mark
is what stands the resumer down for good.

## The order being worked (PC, 2026-12-21 00:23, Jamin's words relayed)
Remaining reachable screens in SCREENS.md, most used first. Push after every screen (named paths only, never `git add -A`), add
each to the comparison sheet when the kit has the screen (`built/sheet.mjs`), a progress note at least hourly. When all 80 are
converted: the full test run (below), results mailed. Branch `jamin/receipt-redesign` only. Commits carry no attribution lines.

## Converted: 77 of 77 reachable (SCREENS.md is the count of record)

The 80 became 77 on 2026-12-21: the country picker and its two states (a67 a92 a93) cannot be reached in this build.
The market flag is off, so You has no market row and ?s=market goes to the camera (checked in the running app).
screens-md.mjs now asks the router, so they come back into the count the day the flag goes on. Assumed, not asked.
Camera and scanner, price pad, verdict page, every sheet over the camera (one shared look in `camera.css`, the block at the end:
paper with a round top; the pastel tone fills the sheet only when sure; thin is hollow with a tone outline; refusals dashed on
paper, never red; opened detail torn off under the tone), Progress, Settings, Pexi Plus (with the yearly saving line from the
store's own prices), welcome and the onboarding steps, How Pexi works, Past scans, Saved, Recently removed (empty and with
rows), every reopened scan and saved item (range lavender, refusal on paper with a dashed edge), permissions; the camera
states and overlays (2dca8d6e): stand-in list, earlier-prices chart, correction toast as the black pill above the bar,
groceries banner on paper, update screen (it threw in a real browser before: fixed, with French), no feed, frozen frame,
pad choice (drawn only when switching answers, SWITCHING_ON). Pictures: the scratch drivers `left-sheets.mjs` and `shots.mjs`
(lib from the 01:00 session's `shots/lib.mjs`) in the session scratchpad; rebuild them from this note if it is gone.

## Next, in this order
1. (done 2dca8d6e) Camera sheets.
2. (done) List error states a55 a60 a65: the empty state's shape, Pexi unsure, Try again as the black pill. Seen by keeping
   the agreement and corrupting only the lists inside the running app (store.reload() then store.update(the rest)).
3. (done) Render failure page (paper, ink, never red, the black pill), correction thank-you (Done full width), share as
   text and Plus in a browser (already in the look, seen EN/FR light/dark).
After each: mark the tag in BUILT (screens-md.mjs), regenerate SCREENS.md, run the touched tests, commit, pull, push, update this
file.

## Then
- (done) Pictures of every reachable tag, light and dark, EN and FR: `built/tags/index.md`, one JPEG a tag (74 of 77; a83 is
  not drawn in this build, a94 and a96 need the App Store's prices inside the phone app).
- Full test, first pass (Mac-only steps, cb21f65e, 05:38-06:57): iPhone rules, iPhone allow, planted faults all PASS; the
  whole-app iPhone pass stopped at 210 of 250 results because its update check needs the previous version (b7cd94c) built:
  built since (`scripts/iphone-run/run.sh build b7cd94c`, cached in ~/.cache/pexi-iphone-gate). It found Settings' invite
  "Use" doing nothing on an empty press: fixed c04e6380.
- Full test, whole run (in progress since 07:17, via the unattended runner, on c04e6380, folder ~/pexi-fulltest/runs/20261221-0717):
  every code suite PASS. walk-en, walk-fr, a11y failed there on the camera's renamed search button (the walks looked for "Type
  name"): fixed c527e712; walk-fr also found the frame under a three-line French camera line on the 375 phone: fixed b5995fd9.
  Those three re-run by hand on b5995fd9. The run mails its own result to the PC when it ends. No PEXI_GATE_PREV known
  (the commit shoppers have), so iphone-extras says it could not run: write it to ~/.worker-state/pexi-fulltest/prev.
  Load-sensitive: app's scan-lock-wait test failed once at load average 14 (1279 ms against its limit), passes alone 3 of 3.
- 09:05 note: on c04e6380 settings hit its 60 min limit and prices and routes failed with the test server stalling at load
  14, read as unproven. 09:38 resumed session: those three re-running from this worktree on a69e23dd (has 20cf2622) at load
  about 3, data as cp -c clones in the session scratchpad (`full-test.mjs --only prices,routes,settings`).
- The whole run's iPhone pass (step phone) still going at 09:40, plugin-failure rounds. One FAIL so far: ref-share offline
  "changed nothing". Not an app fault as far as can be read: both invite buttons hand their words to the phone's own share
  sheet, which the page cannot see (tell-friend passed only on a client-error call). The checker now has a row for each
  (a69e23dd, phone-answers.mjs): right when navigator.share or the clipboard got the invite. The running pass uses the old
  script, so after it ends: `PHONE_ROWS=ref-share,tell-friend` with `run-phone.mjs --phases answers`.
- 11:10: the whole run ended FAIL (runner mailed it). Its iPhone pass stopped at 211 of 250 because the update phase could
  not find the built b7cd94c (run.sh named the folder b7cd94cf): fixed d5e310de. Re-run on the c04e6380 build with the new
  script (`PHONE_ROWS=ref-share,tell-friend run-phone.mjs --phases answers,update`): both invite buttons proven normal, twice
  fast and offline; after an update 14 of 21 screens proven, 0 failing (the 7 others are the same 7 every condition lists).
  Prices PASS on a69e23dd. Routes' 60 KB address check read Node's own 431-then-close race as a failure (25 of 300 on a bare
  Node server): fixed d5e310de. Open, being re-run with the Mac idle (simulator shut down): routes warm-up (slowest health
  answer 6.8 s against 1.1 s on 12-03), a third identify waiting 17 s with outside services slow or refusing (8.4 s on 12-03),
  and settings (60 min limit hit at 113 rows, scattered identify no-answer in 20 s, PORT unset ended code 1).
- 12:05, idle Mac (simulator shut down, load about 2.5), on 0cadf9e0: settings 218 results, 0 failed, 50 min (PORT unset said
  not proven: this Mac's own server holds 4173; run from a temp folder now, so no files named on/-1 land in app/; step limit
  90 min, 72fd1af4). Routes: everything passes but the warm-up, slowest health answer 3.0 s against a 2 s limit (1.1 s on
  12-03; 4.8 and 6.8 s with the Mac loaded). Read as a server fault on main, not this branch (the branch changes no warm-up
  code): app/src/warm-caches.ts builds the price caches and the typed-name index (3.9 s) on the main thread with
  DatabaseSync, pausing only between steps. Reported, not fixed here: moving it off the main thread is server work for main.
- 12:10: iphone-extras running by hand (`PEXI_GATE_PREV=2001dab run.sh test c04e6380 extras`): install over build 16 with a
  saved item, cold start, no server, largest text. Then the results mail, the order's ack, and --done.
- 12:51: iphone-extras GREEN on c04e6380 over build 16 (2001dab), after the check learnt the redesign's words (54a30748):
  the item saved in build 16 is listed before and after the update, cold start 4.9-6.0 s, no-server opens on the camera.
  Its largest-text paywall showed the plan's name one word a line beside the price: fixed 6b46ed5a (price under the name
  from 125% text; WebKit at 390 seen, not yet on an iPhone at the largest size). app 2913/0, ux 576/0.
- 13:10: FINISHED. Results mailed to the PC, order 20261221052347-pc-2c09f4 acked, job marked --done.
  Open, none of it this branch's: the server's warm-up stall on main (above); the real-phone checklist (below), a person's.
- PEXI_GATE_PREV is 8167364 (build 14, 1.0): read from App Store Connect 2026-12-21, that is what shoppers have. Build 16 (2001dab) is only attached to the unsubmitted 1.0.1; the earlier "assumed" 16 was wrong. Build 17 (5f79ec62) is on TestFlight, internal only, install-over from 14 GREEN.
- (done 05:43) Unattended: `~/bin/pexi-fulltest.sh`, spawned by the ticker every cycle (line after pexi-resume in
  `~/bin/worker-ticker.sh`, ticker recycled and seen spawning it). Weekly at 01-04h once the last completed run is 7 days
  old, and at any hour when `~/.worker-state/pexi-fulltest/request` exists (`~/bin/pexi-fulltest.sh request` before a
  TestFlight build). Skips and mails why (once a day) on memory under 35% free, disk under 10 GB, or another heavy job.
  Own clone `~/pexi-fulltest/repo` detached at `~/.worker-state/pexi-fulltest/ref` (default origin/main; set to origin/jamin/receipt-redesign until the merge), data as copy-on-write clones
  (cp -c; sqlite backup if a clone will not open), category files copied from ~/shin-live/catalogue/data, deleted after, result mailed pass or fail, a failure also in the problems drop-box. Census rows
  `pexi fulltest done` (9 days, so a missed run goes loud) and `pexi fulltest beat`. Dry-run selftest: PEXI_FT_DRY=1 with
  PEXI_FT_STATE/HOUR/MINFREE/MINDISK seams, six cases seen.
- The real-phone checklist: a real barcode on the camera, buying and restoring Plus, airplane mode, haptics.

## Tests, as of 7c1aa022
`npm test` in app: 2910 pass, 0 fail. `npm run test:ux`: 574 pass, 0 fail. The old-look test (de9b98e3) fails on a reachable
screen still in an old colour, font, logo or a character drawn outside shin.js.

## Standing points
- The logo is the price-tag P and lowercase "pexi" (`kit/Logo/`). The receipt character is one removable part inside screens,
  never logo, icon, launch screen or link preview. No screen may only work with it.
- Light is the design; dark is ours. Lime cannot be read on paper: never `var(--brand)` as text or a line on paper.
- Late shelf price: filed for the next shopper since 056eca09.
