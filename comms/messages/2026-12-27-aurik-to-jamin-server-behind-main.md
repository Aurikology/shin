Jamin: one ask, about the server; the rest is for your information.

- **The live server had not taken main by 01:20 on 12-27 (Toronto).** It runs d966dfe8 (started 04:28Z); ae997033 (23:26) and 9810fc8c
  (23:39) never came up, and `/api/health` says no problems. On Aurik's PC the app, spine, identify, price, bench and mac/deploy suites are green; catalogue and mac/test were not rerun. Please read
  `/opt/pexi/state/failed.json` and the last folder in `runs/` if the commit carrying this note is not live either.
  A likely cause, not confirmed: my double-tap tests in 9810fc8c needed two taps within 350 ms of real time and failed here when the
  PC was loaded. This commit makes them independent of the machine's speed. It does not explain ae997033.
- For build 22, on top of the last note: the camera returns by itself after a call or another app (D-384, `app/src/eye/camera.ts`), a
  double tap can no longer delete for good or remove two rows (D-385), and usage events wait for the yes (D-354).

**Later on 12-27, checked further.** At 16:20Z the live server is still the process started 04:28Z. I ran the server's own gate (every job in
`gateJobs`, the app suite alone first, then two at a time, two cores, Node 24.14) on Ubuntu against 192ab85d: all green, app 3013/0. Two catalogue
tests were red only because my copy lacked duckdb and `catalogue/data/obf-categories.json`; green once added. So nothing in main explains
it, and it is on the server: please look for `/opt/pexi/state/HOLD`, then `failed.json`, then whether `pexi-deploy.timer` is running. If a
commit is listed as failed and the reason is a timing test, `rm /opt/pexi/state/failed.json` retries it.
- **Build 22:** its number commit (ae41f18c) sits on 9810fc8c, so D-384 to D-392 are not in it. D-392 (a closed pad brings the last product
  back) and D-389 (a paid purchase called failed) are worth a build 23 before 1.0.1 goes to review. Your call.
