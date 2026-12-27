---
name: polish-loop
description: Pexi's debug-and-polish workflow, run until the app is clean on emulated phones, then improved against Cal AI's patterns (the §4b ledger) one gap per push. Proves Pexi is running (live server, local server, gate), walks every screen on five emulated phones in both themes (scripts/phone-walk.mjs), then fixes every fault it finds one commit and one push at a time through fix-loop, and loops until a walk comes back clean. Use when Aurik says "debug and polish", "make sure pexi is running", "test it on my phone / the smartphone option", "polish pexi", "keep it running", or at the start of a session with no named task once whats-next has nothing more urgent.
---

# polish-loop

Saved 2026-12-07 at Aurik's ask: *"create a workflow and pull the skills that we have to be able to
complete everything. whilst continuosly pushing, i need you to create a debug and polish workflow
that ensures pexi is running. test the app on my device on the smartphone option."* He chose
**phone emulation (Playwright)** for "the smartphone option": exact phone sizes, touch, both
themes, headless, screenshots back to him, nothing in his hands.

It is the conductor; the existing skills do the work. It adds two things they lacked: a "is Pexi
up" check at both ends, and a walk at more than one phone size (every other sweep runs at iPhone 13
only, which is how a 360 px fault, D-294, got through, and how the tab bar drawn over Settings'
headings, D-341, went unseen by every test).

Runs straight through without checking in. Stops only for a ruling, money, keys, a phone in hand,
or a fault in Jamin's lane (that goes to him as a note, and the loop carries on).

## The skills it pulls in

| Step | Skill | What it does here |
|---|---|---|
| 0 | `whats-next` §1 | Orient: NOW.md, catch-up, comms, claims, pull |
| 0 | `fix-loop` §0b | Continuous-push rhythm: claim line, watcher, push per item |
| 1 | (this skill) | Is Pexi running: live server, local server, gate |
| 2 | `screen-walk` | Phone walk on five emulated phones, both themes, screenshots read by eye |
| 3 | `fix-loop` §1 | Triage each finding: fix, ruling, or Jamin's |
| 4 | `fix-loop` §2-7 + `negative-test` | Cause to the line, red test first, smallest fix, gate, push both |
| 4 | `wire-check` | A new check or script is called by something before it is "built" |
| 4b | (this skill) | Cal AI pass: 1-3 ledger gaps per loop, each through `fix-loop` |
| 5 | (loop) | Walk again; repeat 3-4 until clean or only non-fixable items remain |
| 6 | `pre-build` | When the batch is done and a build is due: sweep and ask the Mac |
| 7 | `self-improve` | Learnings to their home; DEFECTS rows; catch-up "Read by" |

## 0. Orient and open the session

- `git pull --ff-only origin main`; `git config user.email` = aurikdisler@gmail.com.
- Read `NOW.md`, top of `notes/catch-up.md`, `comms/messages/` to aurik (read, carry open asks,
  delete), `comms/claims/`.
- Claim line in `comms/claims/aurik.md` ("polish-loop <date>: phone walk + fixes, app/public"),
  `[comms]` commit, push both. Start the watcher in the background:
  `WATCH_AUTHOR='jamin|xu826' node scripts/comms-watch.mjs`.

## 1. Is Pexi running? (record each answer)

1. **Live server** (Jamin's, Oracle Cloud since 11-28): `curl -s -m 10 https://relay.anjiawenda.com/api/health`
   and `/api/quota` answer 200. A down live server is Jamin's: one `aurik-to-jamin` note, pushed at
   once, then carry on with the local checks.
2. **Local server boots**: every walk script starts `app/server.ts` on a free port with temp data and
   waits for `/api/health`; a walk that says "the temp server never answered" is a fault in the tree.
3. **Gate** in `app/`, backgrounded, logs to the scratchpad:
   `npm run typecheck ; npm test ; npm run test:ux`. The two Windows reds that are Jamin's
   (scenario check EBUSY, D-262 preview test) are named, not fixed; anything else red is item one.
4. Optional, when the session touched the network path: `node scripts/e2e-phone-live.mjs --quick`
   (the packaged app against the live server, real CORS and CSP). It writes probe scans to live data.

## 2. The phone walk

`PLAYWRIGHT_DIR` = a folder holding `node_modules/playwright` (search
`%TEMP%\claude\*\*\scratchpad` for `node_modules\playwright`; else `npm i playwright` in the
scratchpad and `npx playwright install webkit chromium`). The a11y sweep also needs
`node_modules/axe-core` in its folder: often a different one (look for a scratchpad `a11y\`).

```
node scripts/phone-walk.mjs --out <scratchpad>\walkN        # five phones x light/dark, ~4 min, 130 shots
node scripts/phone-walk.mjs --only "iPhone SE" --out ...    # one phone, ~1 min, for a re-check after a fix
node scripts/phone-walk.mjs --lang fr --out <scratchpad>\walkN-fr   # the same walk as a fr-CA phone, French labels
```

Walk French too, every session: French is on for shoppers (flags.js `languages`, the phone's
language picks it) and runs longer, so a line that fits in English can wrap into something in French.

Background anything over a minute and wait on the task, not a log grep (pre-build learnings).
Timings on this PC: walk ~4 min; gate ~8 min; each a11y sweep ~6-10 min. Run browser jobs one
after another, never beside the gate: each starts its own server.

Phones: iPhone SE (320, WebKit), Galaxy S8 (360, Chromium), iPhone 13 (390, WebKit), Pixel 7 (412,
Chromium), iPhone 15 Pro Max (430, WebKit). Each is a fresh install: agree, welcome, camera, two
typed searches (one hit, one nonsense), Progress, Settings, Saved items, Past scans, each
photographed at the top and the bottom of its scroll.

It fails on page and console errors, sideways scroll, a control cut off at the edge, a control
under 24 px (inline text links exempt), the tab bar outside its page or not at the bottom, and
setup that never reaches the camera. Controls under 44 px are notes, not failures.

**Then misbehave.** `node scripts/chaos-walk.mjs --seed N [--device "iPhone SE"] [--lang fr]` (2026-12-26): a seeded shopper who
double-taps, backs out mid-scan, loses signal, types junk and turns the phone. New seeds each session, two at a time at most;
`CHROME_PATH` names a cached browser. On this PC run the gate with `--test-concurrency=4`: the default ran it out of memory.

**Then look.** Open the screenshots (Read the PNGs) for at least the 320 and 430 phones in both
themes, and the Chromium phones for anything about weight or contrast (WebKit on Windows draws
every face hairline-thin, so its shots understate both). Read them as a shopper: text over text, a row styled unlike its neighbours, a word
split mid-line, a heading under a bar, an empty state with nothing to do. The script measures
boxes; it does not see. That is `screen-walk`'s rule: write down what was walked.

Then, when screens changed since the last build, the existing sweeps (pre-build §2):
`webkit-sweep.mjs 2`, `fake-camera-check.mjs`, `a11y-sweep.mjs` with `A11Y_SCHEME=light` and `dark`.

**Prove a finding in the DOM before fixing it.** A scratch Playwright probe that walks setup the
same way (agree, `.onb-opt`, Continue x12), then reads `getBoundingClientRect()` and the parent
chain of the suspect element, settles "real or screenshot artefact" in one run. D-341 was proven
this way: the bar's parent was `main#screen`, not `.page`.

## 3-4. Triage and fix, one at a time

`fix-loop` §1 for each finding: search RULINGS and DEFECTS first; Aurik's lane (screens,
`app/public/`, `native/`) gets fixed; Jamin's lane gets one note; a ruling question goes to Aurik.

Each fix: cause found to the line (a DOM probe in the scratchpad beats guessing from a screenshot),
a test seen **red on the old code first**, the smallest fix, the touched suites plus typecheck, one
commit `[app] <what the shopper sees now>` with "Not seen on a phone.", pull, push `origin` and
`github`, `git ls-remote` both = HEAD. Never two fixes in one push; never sit on a green fix.

**Negative-test any new walk check** (`negative-test`): put the pre-fix file back
(`git show <old>:<path> > <path>`), run `--only` one phone, see the check go red, restore the file
from a scratchpad copy, `git status` clean before anything else runs.

A walk finding that turns out to be the script's fault (a wrong selector, a navigation it cannot
make) is fixed in `scripts/phone-walk.mjs` as its own `[scripts]` commit, with the false reading
named, so the next run is cleaner.

## 4b. The Cal AI pass: improve, not only repair

Aurik, 2026-12-09: *"create a workflow that loops and improves the UI again ... look for aspects to
improve based on CAL AI."* A clean walk only means nothing is broken. Every loop also takes **one
to three gaps** from the ledger below, compares Pexi's shot with the Cal AI pattern, and builds the
closest version that the rulings allow. Each gap goes through `fix-loop` like a defect: red test first,
gate, one `[app]` commit per gap, push both remotes.

Already taken from Cal AI (decisions.md, do not redo them): SF Pro / Inter face, paywall with a
yearly trial, five-screen welcome, Progress tab, camera with X, chip row, torch at the bottom,
glass pages, App Store screenshot pattern.

**Limits that win over Cal AI:** no streaks (RULINGS, killed); never "saved" or a savings claim
(Competition Act, RULINGS "No savings claim ships until it is measured"); photo scanning and Library
stay off; the welcome stays at five screens (R-77); first launch to first verdict stays ≤ 8 taps (J1).
If a Cal AI pattern breaks one of these, the ledger says "ruling" and it goes to Aurik. It is not built.

**When unsure, do what Apple would do.** Aurik, 2026-12-10: *"continously look for improvements ... whenever you feel
uncertain about something think of what APPLE would do because they keep such minimal and helpful and amazing
designs"*. In practice, in this order: (1) one thing leads the screen; (2) take something away before adding; (3) say it
once; (4) a plain system control over a clever one; (5) motion only when it explains what changed, and never a price
counting up (DESIGN.md section 6). It settles doubt without asking Aurik; a ruling still wins over it.

How to compare: open the walk's 390 px light shot of the screen next to the pattern written in the
ledger, and write down what differs in a phrase: hierarchy, one primary action, number size, card
grouping, empty state, motion. Then build the smallest change that closes that difference.

### Ledger (status: open / built <sha> / ruling / dropped)

| # | Cal AI pattern | Pexi screen | Status |
|---|---|---|---|
| C1 | Onboarding: thin progress bar and a back chevron at the top of every question; one full-width black pill at the bottom | onboarding.js | built before 12-09 (onb-bar, onb-back) |
| C2 | Result: a big hero number first, the item name under it, then evidence in small cards; one primary "Done" and a quiet "Fix results" | verdict sheet | built 362acba (price, then word, then item; Fix results was already the quiet pill) |
| C3 | While waiting, the pending item appears at the top of the recent list with a circular percent ring, not a blank wait | camera → verdict, Progress recent | dropped (Aurik 12-10): the percent would be invented |
| C4 | Home card: one very large number with a ring, sub-stats in three small equal cards below | Progress top | dropped (Aurik 12-10): no goal for a ring to fill toward |
| C5 | Recent list rows: thumbnail tile, name, time chip right-aligned, one-line facts in small icons | Progress recent, Past scans | built b02d6c6 (time chip on Progress rows; Past scans already shows when) |
| C6 | Empty states: one card with an illustration, one line and an arrow toward the + button | Progress, Saved, Past scans | built 6021351 (Progress; c590255 compact face; Saved and Past scans already had it) |
| C7 | Settings: grouped cards on a flat grey page, row label left, value right in grey, chevron | you.js | mostly there (glass grouped cards, chevrons); value-right only where a row has a value |
| C8 | Number changes animate (count up), presses scale down slightly | everywhere | built e9b2970 (Progress scan count only; the dollar total is still, DESIGN.md section 6) |
| C9 | Paywall: trial timeline (Today / Day 2 reminder / Day 3 billed) | paywall.js | built before 12-09 (paywall steps; no reminder promised, Pexi sends none) |
| C10 | Settings: the upgrade is a hero card at the top (dark card, one line, one pill), not a plain row with a caption under it | you.js | built f23b91b |
| C11 | The verdict's numbers (typical, range) roll up like C8 when the sheet opens | verdict sheet | dropped 12-10: DESIGN.md section 6, a price never counts up |
| A1 | Apple: a pinned footer is part of the page | first screen, welcome | built 79d2245 |
| A2 | Apple: say it once | Past scans, Recently removed | built b368b68 |
| A3 | Apple: page dots, and a chevron on every row that goes somewhere | How Pexi works, Progress | built 4308272, fbd0d3d |
| A4 | Apple: one back control, the same chevron everywhere | welcome questions (drew a long arrow) | built 374328a |
| A5 | Apple: one back control (A4 again) | How Pexi works (wrote the word "Back") | built (this commit) |

New gaps found while comparing go to the bottom of the table with the next number.

## 5. Loop, then double-check

Walk again after each batch of fixes. Done when a walk returns 0 problems, or every problem left is
named as Jamin's, a ruling, or needing a real phone. Hard stop at 5 walks in a session: what is
left goes in the report.

**Double-check before calling the session clean** (Aurik, 2026-12-07: "update the workflow and
double check"): on the pushed HEAD, one after another, the full phone walk, `webkit-sweep.mjs 2`,
`fake-camera-check.mjs`, and the a11y sweep in light and dark if CSS changed. Every count goes in
the report; `git ls-remote` both remotes = HEAD.

## 5b. Then keep going

Aurik, 2026-12-07: "then we will continue to complete what needs to be finished". A clean walk
hands over to `whats-next` (desk mode, §5b there): what his PC can finish, each through
`fix-loop`, each pushed. Stop only for a ruling, a phone in hand, money or keys.

## 6-7. Close

- `DEFECTS.md` rows for faults fixed (fresh pull; check numbers Jamin took), each "Not yet seen on a phone".
- If a build is due (shopper-visible fixes since the last build), run `pre-build`.
- `NOW.md` tester-launch bullet for today; `notes/catch-up.md` day entry, "Read by: Aurik".
- Delete the claim line, `[comms]` commit, push both, `ls-remote` both.
- `self-improve` on anything learned; add it under Learnings below.

## Report to Aurik

Answer first: Pexi running yes/no (live server, gate counts), walk result before and after
(problems per phone), each fix with its sha, what went to Jamin, what still needs a real phone.
Attach the 2-4 screenshots that show the change. One-line "next".

## Learnings

- 2026-12-07, first run: the first walk found the tab bar drawn at the TOP of Settings over its
  headings on every phone (D-341). Cause: Jamin's 12-04 Settings reorder (791c7b3) left the haptics
  block's closing `</div>` in the torch section, and a stray `</div>` inside a section closes the
  page itself in a browser. Every unit test passed because they check strings, not a parsed tree.
  Guard: `test/section-balance.test.mjs` (every section's divs balance, every screen).
- Same run: after D-341 the 320 px shots showed rows reading through the bar (D-342, the glass
  pass set it to 88-90% opacity; depth.css had made it opaque on 11-26 for this exact fault).
- **Measure contrast from Chromium shots, never WebKit-on-Windows ones.** Playwright's WebKit on
  Windows draws every face in a hairline weight, so a tab label read 1.98:1 there and 5.28:1 in
  Chromium (the real bold). The a11y sweep (Chromium) is the contrast authority.
- A one-phone re-check after a fix (`--only "iPhone SE"`, the narrowest) took a minute and was
  enough to see D-342 fixed; the full five-phone walk is for the start and the double-check.
- 2026-12-08: the 320 x 568 walk showed the first-visit tip lying across the scan frame's top
  corners (D-343). The script measured boxes and passed; only reading the camera shot caught it.
  Now a check (a note over the frame, the frame into Pexi's line). Before calling a 320 x 568 fault
  "not a real phone", check the native minimums: iOS 16 has no 568-tall iPhone, but Android API 24
  does (360 x 640 less its two bars). The first fix only moved the frame and ran it into the
  bubble; the second check exists because of that.
- The "Search 30x30" note on the typed-name sheet is drawn size only: its tap area is 44 through a
  pseudo element (D-153). The walk measures the drawn box; not a fault.
- 2026-12-09, first Cal AI pass: the gate catches what a Cal AI change breaks in old tests: a data attribute on <p class="prog-big"> broke D14's exact-markup match, and a new button without a declared 44 px min-height broke R-13. Find elements by their card class, and give every new button min-height: 44px.
- A walk serves app/public live from the working tree: an edit made mid-walk shows in the later phones' shots. Edit after the walk, or say which shots carry it.
- Walks ran 2-3x slower than on 12-07 (English ~12 min for five phones). Budget for it.
- The first walk's "control too small" hits were the support email link inside a sentence
  (inline, exempt) and its "no Saved items control" was the script looking for a tab that is a
  Settings row. A walk finding is a lead; confirm it in the DOM before fixing.
- 2026-12-10: the phone walk never reaches a priced answer sheet. To see one, render `distributionSheet` with test/verdict-fixtures.mjs inside `.cam > .sheet-slot` in a scratch Playwright page; that is how the chart hidden behind Save was found.
- 2026-12-19: on WebKit-on-Windows shots, bold item names (the "Which one is" picker) draw in a serif face. The stack asks for `-apple-system` first, which is SF Pro on an iPhone; Windows WebKit has no bold system face and falls past it. Chromium shots show Inter. Not a fault; check the Chromium shot before chasing a font.
- 2026-12-19: the welcome's back control drew `&larr;` while every other back is pagebar's chevron (ledger A4). Read the setup shots for glyphs that differ from the rest of the app, not only for overlap.
