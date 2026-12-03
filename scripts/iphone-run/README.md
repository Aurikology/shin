# The installed-iPhone-app gate

Runs the real iPhone app in an iPhone simulator on the Mac and reads what a browser test never sees: the system
prompts. Written 2026-12-02 after the App Store build (14) asked for location as "localhost" at launch (D-298). Every
earlier check ran in a browser with location already granted.

## Run it (Mac only)

```
scripts/iphone-run/run.sh test <commit> allow     # clean install, first run, location allowed, force-quit, reopen
scripts/iphone-run/run.sh test <commit> deny      # location refused
scripts/iphone-run/run.sh test <commit> once      # "Allow Once"
scripts/iphone-run/run.sh test <commit> off       # the phone's Location Services switched off
PEXI_GATE_PREV=<commit shoppers have> scripts/iphone-run/run.sh test <commit> extras
node scripts/iphone-run/judge.mjs --selftest      # the rules fail when they should
```

Exit 0 green, 1 red, 2 could not run (which is never a pass). Screenshots, every prompt's text
(`events.jsonl`) and the test server's log land in `~/.cache/pexi-iphone-gate/results/<commit>-<case>/`.

Red means: a prompt says "localhost"; a permission prompt is asked by anyone but "Pexi"; location is asked again on
the second launch (allow and deny); the run never reached the camera; or, on an allow run, no location prompt was ever
seen. `extras` is also red if the saved item is lost by installing over the previous version, the app opens blank with
no server, or a cold start or the largest-text first run never reaches the camera.

Seen red before it was trusted: on 6a7c45a (before the fix) the allow case showed `"localhost" would like to use your
current location` on the first and the second launch. On b7cd94c (with the fix) allow, deny, once and off were green:
the only prompt is `Allow "Pexi" to use your location?`.

In `extras` the previous version is installed first, and what that old version asks is recorded (`"prev": true` in
`events.jsonl`) but not judged: build 14 still says "localhost", which is not the new build's fault.

## What the simulator copy changes, and what it therefore cannot show

- **No ML Kit.** Google's two ML Kit pods have no arm64 simulator slice, so the throwaway Podfile drops them. The
  native barcode and text readers are NOT RUN here.
- **A private test server** on this Mac (port 8899) with an empty price database, so test phones never enter the live
  records. Prices shown in these runs are not real answers.
- A Debug build, not the archived release. The RevenueCat public iOS key is in it, so RevenueCat sees test installs.
- **NOT RUN here:** airplane mode (the simulator has none; `extras` stops the server instead), the camera permission
  prompt (the simulator did not show one), real barcode scanning, purchases, haptics, real GPS, real cold-start time.
  Those stay on the real-phone list (`docs/readiness/RELEASE-CHECKLIST.md`).

Needs Xcode with an iOS runtime, CocoaPods (its bundled `xcodeproj` gem writes the test project), and
`native/config/revenuecat.config.json` in `~/shin` (or `PEXI_NATIVE_CONFIG`). The first run of a commit builds it in its
own throwaway copy under `~/.cache/pexi-iphone-gate/`; delete a commit's folder there (and `git worktree prune`) to
free the space.
