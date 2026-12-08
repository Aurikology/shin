---
name: pre-build
description: Pexi's pre-build sweep, run before any build is asked of the Mac. Gate plus browser sweeps on newest main, every minor fault they surface fixed one commit and one push at a time, then one build ask to the Mac listing what the build carries and what to check on the phone. Use when Aurik says "request the build", "message the mac", "ask for build N", "double check pexi before the build", or at the close of any fix-loop batch.
---

# pre-build

Saved 2026-11-30 at Aurik's ask: *"before you message his mac, double check pexi and tweak any
minor bugs, continuously push and commit. then once that is done request the build. make this into
a workflow"*. It sits between `fix-loop` (one fault in, one fix out) and the Mac: a build is only
asked for from a tree that has just been swept, so the phone never meets a fault a desk sweep
could have caught.

Runs straight through without checking in. Stops only for a ruling, money, keys, a phone in hand,
or a red that is not Aurik's and cannot be fixed in his lane.

## 1. Orient

- `git pull --ff-only origin main`; `git config user.email` = aurikdisler@gmail.com.
- Read `NOW.md` (the line naming the last uploaded build and its commit), `notes/catch-up.md` top
  day, `comms/messages/` to aurik (read, carry open asks, delete), `comms/claims/`.
- Find the **base**: the commit the last uploaded build came from (NOW.md, or the newest
  `comms/messages/*-aurik-to-mac-build-*` / `*-build-N-*` note). Everything in
  `git log <base>..HEAD` is what the next build newly carries.
- Claim in `comms/claims/aurik.md` ("pre-build sweep before build N"), commit `[comms]`, push both.

## 2. Sweep (all of these, record each count)

In `app/`, logs to the scratchpad (the run takes several minutes; background it):

```
npm run typecheck ; npm test ; npm run test:ux ; npm run check
```

Then the browser engines, from the repo root, with `PLAYWRIGHT_DIR` at a folder holding
`node_modules/playwright` and `node_modules/axe-core` (an older session's scratchpad usually has
one: search `%TEMP%\claude\*\*\scratchpad` for `node_modules\playwright`; else `npm i playwright
axe-core` in the scratchpad and `npx playwright install webkit chromium`):

```
node scripts/webkit-sweep.mjs 2        # Safari's engine, every button, 0 problems expected
node scripts/fake-camera-check.mjs     # Chromium, fake camera, the barcode press
A11Y_SCHEME=light node scripts/a11y-sweep.mjs   # axe + pixel contrast, every reachable state
A11Y_SCHEME=dark  node scripts/a11y-sweep.mjs   # both: the default run audits only one scheme
node scripts/phone-walk.mjs --out <scratchpad>\walk   # five phone sizes 320-430, both themes (polish-loop, 2026-12-07)
```

Run them one after another, not beside the test suite: each starts its own server.

**Look at the screens, not only the numbers.** Take a viewport screenshot of each tab scrolled to
the bottom in both schemes (a scratch Playwright script; the walk-to-camera steps are in
`scripts/a11y-sweep.mjs`) and read them as a shopper. The sweeps measure contrast and taps; they do
not notice a row styled unlike its neighbours.

Then **read the diff since the base** for `app/public/` and `native/` (`git diff <base> HEAD --
app/public native`). Look for: a listener or timer with no teardown, an id that can appear twice,
on-screen text missing from `ui-strings.js` in English or French, an `aria-label` that hides the
visible text, a stored default changed without the rule (store.js merges stored over defaults).

## 3. Triage what the sweep found

Each finding is one of:

- **Minor and Aurik's** (screens, `app/public/`, `native/`; RULINGS "Who owns what"): fix it now.
- **Jamin's** (server, data, `app/src/`, `price/`, `catalogue/`, legal text, the Mac): one line in
  the build ask's "for Jamin" section, never an edit to his files.
- **Red on clean main too and not caused by this session**: name it in the build ask with the
  commit it is red on. It does not block the ask unless it is a screen fault.
- **Not minor** (needs a ruling, a phone, a redesign): list it for Aurik, do not start it.

## 4. Fix loop, one per minor fault

`fix-loop` steps 2 to 7 for each: cause to the line, red test seen failing first, smallest fix,
the gate again (at least the touched suites plus typecheck; the full gate before the LAST fix's
push), one commit `[app] <what the shopper sees now>`, pull, push `origin` and `github`,
`git ls-remote` both. Never batch two fixes in one push; never sit on a green fix. Refresh the
claim's `updated` on each push.

No faults found is a valid result: say so with the counts, and go to step 5.

## 5. Ask for the build

Only once the tree is swept clean (every remaining red is named and not Aurik's):

- `comms/messages/<date>-aurik-to-mac-build-N-from-<sha>.md`, first line the ask:
  *"Mac: please make build N (iPhone, same settings as build N-1) from <sha> or later, and upload
  it. Do not attach or submit it. If build N is already uploaded, make this one N+1."*
  Then: native or package changes since the base (or "none": the usual `npm ci` in app/ and
  native/, then `npm run cap:sync`); **what it carries since the base**, one line per shopper-visible
  change with its commit; the gate counts on <sha>; the reds that are not this build's, with where
  they are red; **on the phone, check:** numbered steps with what passing looks like. End "Delete
  this file once read."
- `DEFECTS.md` rows for faults fixed in step 4 (fresh pull first; check numbers Jamin took).
- `notes/catch-up.md`: a new day (or the day's entry) with **To do** (Jamin: build N; whoever
  installs: the phone checks) and **What changed**; "Read by: Aurik".
- `NOW.md`: the tester-launch bullet names build N as asked, from <sha>.
- Delete the claim line. Commit `[comms]` with named paths, push both, `ls-remote` both = HEAD.

## 6. Report to Aurik

Answer first: how many faults fixed and pushed (shas), the build asked and from which commit, what
went to Jamin, what is still unverified (everything on a phone until the build is installed). Then
the phone checks as a short numbered list. One-line "next".

## Learnings

- 2026-11-30, first run (build 15 from e595db2): gate as expected (2 Jamin reds on Windows), the
  three sweeps 0 problems in the default scheme. Two things only a second look found: the a11y sweep
  had never run in dark (added `A11Y_SCHEME`), and dark reported Settings' Torch at 1.55:1, a false
  reading because Playwright scrolls to the viewport edge under the fixed tab bar (now centres first).
  Chasing that false reading produced the screenshot that showed the real fault: link rows underlined
  (D-293). A sweep's finding is a lead, not a verdict; check it against the rendered pixels.
- Watch the wait: `grep "check exit"` also matches "typecheck exit". Wait for the gate task itself.
- Two fixes were pushed in one push this run (5bb0984, e595db2). Push each the moment its gate passes.
