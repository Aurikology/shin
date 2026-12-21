# Where the receipt redesign stands (2026-12-21, 01:10 Toronto)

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

## Converted: 62 of 80 (SCREENS.md is the count of record)
Camera and scanner, price pad, verdict page, every sheet over the camera (one shared look in `camera.css`, the block at the end:
paper with a round top; the pastel tone fills the sheet only when sure; thin is hollow with a tone outline; refusals dashed on
paper, never red; opened detail torn off under the tone), Progress, Settings, Pexi Plus (with the yearly saving line from the
store's own prices), welcome and the onboarding steps, How Pexi works, Past scans, Saved, Recently removed (empty and with
rows), every reopened scan and saved item (range lavender, refusal on paper with a dashed edge), permissions.

## Next, in this order
1. Camera sheets not yet seen: candidates a47 (candidateSheet, not exported; same .cands rows as a107), correction toast a109,
   a82, pad choice a83, update gate a115, early-access banner a113, no-feed and frozen a35 a36. A toast lives in the sheet's own
   [data-toast-slot], so render it inside a sheet, not over the camera.
   How to see them: a scratch script that imports `app/public/js/screens/camera.js` like `app/test/answer-snapshot-regen.mjs`
   (stub localStorage and navigator.languages, pin Date.now), calls the exported builders, and drops each HTML into `.sheet-slot`
   of the live camera in headless Chrome at 390x844. French needs navigator.languages = fr-CA before the import.
2. Lists: error states a55 a60 a65 only. They use the empty state's `.list-state` (converted), but are not seen: a corrupt
   store also loses the agreement, so the app routes to Terms first. To see them, accept the terms, then corrupt only the lists.
3. The rest (the four follow-up questions a3 a4 a6 a117 are done: a card over the camera, follow-up.js, in the sheet slot):
   country and region pickers a67 a92 a93, correction thank-you a72, share as text a74, render failure a75,
   Plus in a browser a95. (Seen and in the look: deal rules a30, correction a71, agreement a112, Savings a85 a86,
   share card a73 with the pastel band, no-JS a76.)
After each: mark the tag in BUILT (screens-md.mjs), regenerate SCREENS.md, run the touched tests, commit, pull, push, update this
file.

## Then
- Pictures of every reachable tag, light and dark, EN and FR.
- `PEXI_GATE_PREV=<commit shoppers have> node scripts/full-test.mjs --out <folder>` under caffeinate, after the setup in the PC's
  mail 20261220170459-pc-c1168a (~/pexi-playwright, catalogue and prices). Run `--only iphone-rules,iphone-allow,phone-planted,phone`
  first. Fix the runner, never the proof; raise floors, never lower them. Read summary.md, mail the result.
- Make that run unattended under the Mac's one supervisor (the ticker in ~/bin/worker-ticker.sh plus a jobs.census row): weekly
  at night and before any TestFlight build, result mailed pass or fail, a missed run as loud as a failed one, skip and say so on
  low memory or a heavy job.
- The real-phone checklist: a real barcode on the camera, buying and restoring Plus, airplane mode, haptics.

## Tests, as of 7c1aa022
`npm test` in app: 2910 pass, 0 fail. `npm run test:ux`: 574 pass, 0 fail. The old-look test (de9b98e3) fails on a reachable
screen still in an old colour, font, logo or a character drawn outside shin.js.

## Standing points
- The logo is the price-tag P and lowercase "pexi" (`kit/Logo/`). The receipt character is one removable part inside screens,
  never logo, icon, launch screen or link preview. No screen may only work with it.
- Light is the design; dark is ours. Lime cannot be read on paper: never `var(--brand)` as text or a line on paper.
- Late shelf price: filed for the next shopper since 056eca09.
