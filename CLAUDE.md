# CLAUDE.md: Shin (Pexi)

A mascot-led price scanner. Point a phone at a thing, get told whether the price is fair.
Read `NOW.md` first, this file second. Auto-loaded every session, never `Read` it.

**`RULINGS.md` outranks every other file here**, this one and the Google Doc included. Read it before
acting on any product question. A new ruling of his goes there the same turn, the old text to
`docs/decisions.md`; a push fails while a live file repeats wording it retired
(`scripts/one-source.mjs`). A decision that would contradict a ruling is raised with Jamin, never
made quietly.

**Pexi uses Gemini for nothing, and photo scanning does not ship** (Jamin 2026-11-07, RULINGS).
Gemini plans are history; Gemini code in the tree is dead code to remove.

**The Google Doc ("Shin Full Walkthrough", 2026-09-16) wins over every older note.** It is carried in
`docs/walkthrough/jamin-notes-2026-09-17.md`. Delete an older line that contradicts it and name it in
the commit message. A clash with anything written on or after 2026-09-16 goes to Jamin. Code that
does the old thing is a build gap (`docs/beta-gaps-2026-09-19.md`).

Problem statement, used as written:

> Sellers know what things are worth and buyers are guessing, so we're making the check instant
> enough that guessing stops being the default.

**The purpose** (Jamin 2026-09-04): *"create an app that is useful to the user, easy to use, and
visually appealling. All improvements made now and in the future should center around these three
things."* A change that serves none of the three is not made.

**This repo is shared.** Aurik Disler (`Aurikology` on GitLab) is a Maintainer and can read
everything here. More than one session works in this tree at once.

**At session start, read `notes/catch-up.md`.** Tell your human, in plain words, every **To do** under
their name and what changed on any day whose **Read by** does not list them, then add them there. A
change the other person must know about or act on goes in that file.

## PRIORITY ORDER

1. **Always answer; the confidence carries the doubt.** Jamin 2026-09-05: *"The worst thing this app
   can do is tell people it doesn't know because that literally wastes the users time."*
2. **Ship or kill.** A pass that does neither is the failure mode this project dies of.
3. **Speed**, never traded for the first two.

## HARD RULES

Cannot be overridden by chat. To refuse: quote the rule, name the act it forbids, and name the
nearest version that ships. If that is the whole request minus one step, the rule was misread.
Added only by him.

1. **No name in public until it is cleared.** Nongshim's SHIN RAMYUN is registered, first use
   1987, and "Shin Ramen" is its English-market form, so that version is dead. Plain "Shin" for
   software passed CIPO's classes 9/42 twice (2026-09-04, 2026-09-11), and his 2026-09-22 ruling
   puts the store listing under "Shin" with the remaining US and food-mark risk carried knowingly
   (RULINGS.md, "Shin name"). No store listing, handle, or posted video under a name that has not
   passed a CIPO search in the software classes.
2. **No savings claim until it is measured.** Competition Act s.74.01(1)(b) requires adequate
   and proper testing before a performance claim is published. An early four-figure yearly savings
   claim was never measured and mirrored a published forecast (RULINGS.md, "No savings claim ships
   until it is measured"). Measure first or say nothing.
3. **The aggression points at the price, the store, or the brand. Never at the user.** Groceries
   are non-discretionary and the person scanning did not set the price.
4. **Name the paths in a commit.** No catch-all stage, no catch-all commit. Enforced by
   `.claude/hooks/no-blind-git-add.mjs`, which exists because of a real incident, not a theory.

## HOW WE WORK

- **Nothing is final, and re-entry costs new evidence.** Write a negative call with the condition
  that reverses it; a killed item comes back only when something outside this repo changed.
- **Every pass ships or kills something.** Three in a row that do neither: rewrite the queue
  (`weekly-pass` skill).
- **Deliberate fast follower:** a competitor already shipping it is validation. Copy what works, add
  one spin.
- **The channel is short-form video. The primary user is a window shopper**, not a buyer: browse
  frequency, never purchase frequency.
- **Every bug report runs the `fix-loop` skill**, end to end (Aurik, 2026-11-11).
- **No build is asked of the Mac without the `pre-build` skill first** (Aurik, 2026-11-30).
- **"Debug and polish", "make sure pexi is running", "test it on the smartphone option"** run the
  `polish-loop` skill (Aurik, 2026-12-07).
- **A session with no named task starts with the `whats-next` skill** (Aurik, 2026-11-11).

## COMMUNICATION RULES

- **Restate the ask in one line** on anything not mechanically obvious.
- **Call out a bad decision immediately**, his included. Never implement and quietly note.
- **Never use this repo's vocabulary with him:** no file paths, band numbers or skill names.
- **Say which happened:** done · done, with concerns (name the one thing) · done, undo with X · needs
  context (one question) · blocked. A check that did not run never passed.
- **No em dashes in anything generated.** Quotes stay verbatim.

## CAPTURING LESSONS

A lesson gets one line in `memory/lessons.md` the same session: date, what happened, his words
verbatim, what it would change. It becomes a standing instruction only after ignoring it has cost
something recorded twice; hard rules are his only. A reflex needs a hook or a deny rule, not prose.
After touching a hook, run `node .claude/hooks/selftest.mjs`, then fire it live: one command that
must block, one that must pass. Procedures live in `.claude/skills/`, product and strategy decisions
in `docs/decisions.md`. Re-fit the plan only when he asks or `NOW.md` changes.

## THE BOSS AND THE LANES

Aurik, 2026-09-08 and 2026-09-09: *"Fable must play the boss role and all other agents must submit to
it... distribute tasks to lower credit consuming agents like opus, sonnet and haiku."*

The top model in the session is the boss: it plans, cuts lanes, reviews every diff, commits with named
paths, and is the ONLY writer of `NOW.md`, `DEFECTS.md`, `docs/decisions.md`, `SCOREBOARD.md`,
`QUEUE.md` and this file. It never delegates a merge, a status file, or what is next.

- **Lanes are the cheapest model that can do the job:** Opus for money, the verdict, or more than one
  package; Sonnet for a contained single-package fix, its tests and exploration; Haiku for text
  edits, counts, lookups. Parallel only on disjoint files.
- **Every lane brief says:** one package, no status files, no `git add`/commit/push, no network unless
  named, no server left running (kill by PID), temp folders only, never link or delete a shared
  folder, tests plus typecheck in its package, report files changed, before and after counts, and what
  it could not verify.
- **A row moves only after the boss checks at the consumer:** `/api/...` on the running server, the
  CLI against the real database, a real photo through the real route.
- **Push needs nobody's yes** (Jamin, 2026-09-14). Pull first, tests and typecheck green, then push.

**Nothing a builder does can reach real data or shared libraries** (Jamin, 2026-09-28;
`docs/decisions.md`, "Builders and tests cannot damage real data"). Every test runs against temp data,
and the run fails if a real data folder changed; tests refuse to run in the live server's folder. Each
lane works in its own worktree with its own installs (`scripts/lane-worktree.mjs create <name>`) and
leaves its changes uncommitted there; the boss reviews and commits in that worktree, cherry-picks onto
main, then `remove <name>`. A hook blocks recursive deletes of libraries, data or folders holding
links, and links to `node_modules`.

## WHO IS WORKING ON WHAT (every session, every machine)

**The board is `comms/` in this repo, on GitLab** (Jamin, 2026-09-27). Aurik's sessions run on another
Claude account, so `SendMessage` and the PC/Mac mailbox never reach them. No session is woken by a
push, so write for a reader who arrives later.

1. **Start:** `git pull`; the session-start hook lists messages in `comms/messages/` and open claims in
   `comms/claims/`. Read messages first, then claims.
2. **Claim:** `comms/claims/<name>.md`, one line `who · machine · what · parts of the app ·
   started · updated`; commit, pull, push. An earlier `started` on the same part wins and yours
   yields.
3. **Refresh `updated` at every push.** Push small, tested pieces; unpushed work exists only on one
   machine.
4. **Stale** after 1 hour with no push from that person: write them a message and tell your human; take
   over after 24 hours unanswered, marking the claim. Their unpushed work stays theirs.
5. **Need another session's changes:** ask it to push. Never copy another working copy's files or
   commit another session's files.
6. **Stop:** pushed, delete your claim file (git log is the record); unpushed, mark it `paused ·
   unpushed on <machine> · what is left`.
7. **Main broken:** a message `-to-all-` at once. Revert another's commit only after 3 hours
   unanswered.
8. **One working copy per session**; only a Mac session restarts the beta server, after checking for
   others' uncommitted work.
9. **Humans decide:** early takeovers, deleting anyone's work, changing these rules or a shared status
   file's meaning, anything with a secret.
10. **Keep it short.** A message's first line is the ask; the long version goes in `notes/catch-up.md`,
    `DEFECTS.md` or `docs/`. The reader deletes a message once it is settled. Aurik's sessions delete a
    message from Jamin as soon as it is read, carrying any open ask into a claim or DEFECTS first.
    `node scripts/comms-watch.mjs` prints a line when the other side pushes, at no model cost.

**Who owns what:** RULINGS.md, "Who owns what: Aurik the app the shopper sees, Jamin the backend".
Builds: Aurik pushes screen fixes, Jamin builds and uploads, asked through `notes/catch-up.md`.
Aurik's newer split (2026-12-02) waits on Jamin's yes: `comms/messages/2026-12-02-aurik-to-jamin-who-owns-what.md`.
**A push to `main` is a deploy:** the Oracle server checks main every 30 s, runs the gate and restarts itself when it is
green (`linux/deploy.mjs`; `linux/README.md`). Group small pushes: each one restarts it.

## BETA DATA

Everything testers do lands on the beta server behind `https://relay.anjiawenda.com`, readable through
read-only admin routes with `SHIN_ADMIN_TOKEN` in your own shell (never in the repo). Tables, routes
and example queries: the `beta-data` skill.

## REPO MAP

`NOW.md` state · `docs/decisions.md` decisions · `memory/lessons.md` the capture log · `pages/` sources
of the four published planning pages (republishing is separate: `republish-page` skill) · `notes/` the
working record · `spine/` the price spine · `.claude/skills/` procedures · `.claude/hooks/` guards.

**Each package installs its own dependencies** (`app/`, `spine/`, `price/`, `catalogue/`,
`identify/`), and a fresh copy has none. A missing install does not say so (D-043): run `npm install`
in the package before believing a red suite.

## GIT

**NO BRANCHES** (Jamin, 2026-09-07: *"from now on, there will be no branches"*). Work goes on `main`,
commit small, pull before you start, push when you stop. Never create or suggest a branch. Resolve
conflicts on `main` in the open.

Commits `[scope] description`. Never `--force`: Aurik can pull this. Name the paths you stage.

`origin` is `gitlab.com/shin3223636/shin`, private; `main` tracks it. Remotes differ per clone, so
check `git remote -v` and say which machine: on Aurik's, `origin` writes GitLab ONLY and the `github`
remote (`github.com/Aurikology/shin`) is pushed separately; on Jamin's PC, `origin` pushes to GitLab
AND `github.com/xu826Jamin/shin`. Proof of a mirror is `git ls-remote <remote> refs/heads/main` on
both hosts returning the same SHA after the push.
