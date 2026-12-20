# NOW.md entries moved here on 2026-12-20

Moved word for word because NOW.md was over its 150-line limit, which blocks every push.

- **Build 14 IS uploaded (2026-11-27 01:40Z, per the Mac mailbox as read in `notes/launch-readiness-2026-11-26/review-2026-11-27.md` C4):** from 8167364, delivery 2061BD0F-CB63-4977-8F12-DA5E95347199, CFBundleVersion 14; the earlier "Unauthenticated" cleared on a plain retry. Not yet attached to iOS 1.0 (Jamin) and not yet seen on a phone. It does not carry the depth pass (34c0148) or anything after 592f42f; the next build comes from newest main. Launch review 11-27 is the current open list (Jamin's PC); its class (a) items LEG-8, AND-6, AND-9 and G5 (BC liquor job) were closed on Aurik's PC 11-27 (d6a7d1a, 5aa2858, 9f4c4ee); the live server named the App Review barcode 055773000795 with a known price in 0.26 s (preview, 11-27 04:40Z).
- **Build 13 is live in TestFlight (2026-11-26):** processed, "Ready to Submit", 1 install in "Family and team"
  (Jamin's console sweep, `notes/launch-readiness-2026-11-26/consoles.md`; Aurik confirmed). It carries the build 12
  phone review fixes (D-281 to D-285) and the scans-left line. Its commit and .ipa size were not reported back to the
  PC. Next on it: Jamin attaches it to iOS 1.0 (his yes). **Build 13 is the one to install.**
- **Build 12, 2026-11-24 19:20 EST: VALID, in TestFlight's "Family and team"** (from bad2d1f: build 11
  plus the price pad contrast fix 5176dec; delivery a63259f2-cd2d-4e2b-8a1a-e9d865348c71). .ipa
  37.7 MB, 6.4 MB under build 11: the Mac's untracked efficientdet_lite0.tflite was absent this run,
  which only photo scans read (off for 1.0, eye-attach.js), so nothing a shopper uses changed.
  Superseded by build 13.
- **Builds, 2026-11-24:** **build 11 is uploaded to TestFlight** (from 6949171, which carries
  2ee048c; CFBundleVersion 11 read from the archive; .ipa 44.1 MB; delivery
  37ac9f73-b444-4cf0-be63-a54af8b98a31; Apple was still processing it at 13:10 EST). It is the
  first build with everything since 10: R79 restore, D-275, D-276 (photo engine left out), the
  haptics and walkthrough, the five-screen welcome, the Progress tab, the camera redesign and D-277.
  Build 10's size was never recorded, so D-276's saving on the phone is unmeasured. Nothing since
  build 9 has been seen on an iPhone: build 11 is the one to install. Building Android here needs
  JDK 21 (portable, `C:\dev\jdk-21.0.13.1+2`) and `npm ci` in `native/` first.

- **Accessibility, 2026-11-24 (Aurik's PC, R80 desk half):** `scripts/a11y-sweep.mjs` (axe-core
  plus a pixel contrast check, 16 states at iPhone 13 size) gives 0 problems on 5176dec. Its one
  finding, the price pad's faint 0.00 at 1.88:1, was fixed in 5176dec. The VoiceOver pass on a
  phone is still R80's open half.

- **2026-11-21 launch review (Jamin's PC):** not ready to submit; result and per-job findings in
  `docs/readiness/review-2026-11-21/REPORT.md`, phone checklist beside it.

- The design-evidence document (`docs/design/ux-evidence-2026-10-09.md`) exists with 98 blocks and a build order (its section 13).
- The ux test suite (`npm run test:ux` in `app/`) was 241 red on 2026-10-09, 12 red on 2026-10-13,
  2 red by 2026-10-28 (the bell's timing, R-89), **0 red on 2026-11-01** after Aurik said yes to
  260/400 ms (first draw ends by 260 ms, a better answer morphs in 360 ms). The main `npm test` is
  green (1,989 pass, 0 fail). The 2026-10-28 walk's bugs D-240, D-241, D-242 and D-245 are fixed
  (docs/decisions.md "A broad guess is saved, a typed miss gets one, and the bell moves faster"),
  seen in desktop Chromium at phone size only.

- **2026-11-11 bug sweep, screen half (Aurik's PC):** 20 screen fixes pushed (ef44c26 to abe6fea),
  each with a test seen red first; listed in DEFECTS D-259, D-260, D-265, D-268. The server, data and
  search halves went to Jamin in `comms/messages/2026-11-11-aurik-to-jamin-server-halves-of-the-bug-sweep.md`.
  Closed since (checked 2026-11-15): B6 caption 18a859b, D21 past-scan undo 8a81e26, D-264 order
  (Jamin ruled preview first, built 0a44202). D-270 A2 screen half needs no change: a low-confidence
  verdict is already drawn hollow with the plain face (RULINGS "The top of the verdict is for useful
  information only"; AVATAR.md row 25), and Jamin's ba2820d/f60a700 fixed the word and the confidence.
  D-268 A3's phone half (the retry outbox) pushed b106208. Build 8 is on TestFlight (e39310c); build 9 from 7aa7138 asked of the Mac 2026-11-16;
  none of it seen on a phone.
- **2026-11-15, early access (Aurik's ask):** the camera shows "Pexi is in early access" on the first
  visit and an Early access badge after (18db691, tag a113), so a shopper hears before a miss that
  Pexi knows everyday groceries best for now.
- **2026-11-14/15, Jamin's side built every screen ask** from his two 11-14 notes (tap to scan, price
  pad default, hidden dead features, answer sheet layout, connection message, "Pexi doesn't know this
  one yet", "No price here yet", saved-price count, first-run tip, miss-run line, produce amounts).
  Only 27% of 176 real scans had a shop price.
