# NOW.md entries moved out on 2026-12-26

Settled since: the first-screen wording was ruled on 2026-12-22, and `scan-scale` is green.

- **2026-12-19 (Aurik's PC):** polish-loop. GitLab sign-in on this PC has expired (Git Credential Manager needs a window the session can't show), so Jamin's work could not be pulled and pushes reach GitHub only until Aurik signs in again. Live server health 200. Gate 2877/0, ux 576/0; `scan-scale` green this run. Walk EN 0 problems on five phones. A4 built: the welcome's back control is pagebar's chevron, not an arrow (374328a). Open for Aurik: the first screen says twice that typed words go to Claude (consent text, not trimmed without his word). Not seen on a phone.
- **2026-12-10 (Aurik's PC): the Apple rule.** Aurik: when unsure, do what Apple would do (decisions.md, polish-loop 4b). C2 built: the price leads the verdict sheet (362acba). First screen's footer fixed (79d2245), step dots, chevrons, titles said once. C3, C4, C11 dropped. Open: `test/scan-scale.test.ts` red on Aurik's PC, alone too (a scan 33 ms with 400,000 prices against 6 ms with 2,000): Jamin's lane. Not seen on a phone.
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
