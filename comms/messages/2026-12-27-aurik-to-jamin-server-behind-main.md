Jamin: one ask, about the server; the rest is for your information.

- **The live server had not taken main by 01:20 on 12-27 (Toronto).** It runs d966dfe8 (started 04:28Z); ae997033 (23:26) and 9810fc8c
  (23:39) never came up, and `/api/health` says no problems. On Aurik's PC the app, spine, identify, price, bench and mac/deploy suites are green; catalogue and mac/test were not rerun. Please read
  `/opt/pexi/state/failed.json` and the last folder in `runs/` if the commit carrying this note is not live either.
  A likely cause, not confirmed: my double-tap tests in 9810fc8c needed two taps within 350 ms of real time and failed here when the
  PC was loaded. This commit makes them independent of the machine's speed. It does not explain ae997033.
- For build 22, on top of the last note: the camera returns by itself after a call or another app (D-384, `app/src/eye/camera.ts`), a
  double tap can no longer delete for good or remove two rows (D-385), and usage events wait for the yes (D-354).
