# Request shell, data jobs, tests and dead weight

Read-only, 2026-12-25. Nothing was timed. "Est." marks my arithmetic; other numbers are quoted from the repo.

## The arithmetic behind J1 to J4

- 2.03M price rows on 12-02 (D-295), growing about 225,000 a day (`price/src/trim-log.ts` header, `estimate.ts:624`). Est. today 7M, in 6 months 48M, if the load ran every day.
- About 400 bytes a row with indexes: 1.9 GB file less a 1.1 GB log, over 2.03M rows. Est. 90 MB a day; the file is 2.9 GB today, 19 GB in 6 months.
- Seven nightly full copies on the same disk (`mac/07-backup.sh:280,332`): file plus copies grow est. 0.7 GB a day and reach est. 150 GB in 6 months. The disk is 75 GB (`linux/make-env-example.mjs:73`) or 100 GB (`linux/CUTOVER.md:7`). Est. full in 6 to 11 weeks. `linux/usage-check.mjs:82` warns at 30 days.

## Ranked hypotheses

### J1. Every price cache build reads all history, and the deploy's time limits are close
- **Claim:** the daily load adds a row per barcode, shop and day even when the price is unchanged. Each build scans the whole table and keeps only each shop's standing price.
- **Evidence:** `estimate.ts:541` (readAllRows), `:620` (only `currency = ?`, no currency index, so the Canadian read also walks every US row); `range.ts:394` scans again. `warm-caches.ts:52-62` runs both for CAD and USD, then a name scan and a shop-name scan. On 12-04 the bridge warmed in 106 s and the server in 98 s (D-313). The limits are 300 s (`linux/deploy.mjs:55`) and 240 s (`app/src/handoff.ts:31`).
- **Effect:** est. those limits are crossed between now and mid January. Past them, shoppers meet a cold server at each deploy. Growth: high confidence. Date: medium.
- **Fixes, smallest first:**
  1. Partial index `observation(currency) WHERE currency <> 'USD'`, plus the same term in the non-USD reads. Checked on an empty in-memory table: used only when the query carries that term; barcode lookups keep their index. Row order should stay by rowid. About 10 lines. Helps Canada only.
  2. A standing-price table kept by the writers and read by the builds. 100 to 200 lines. Cost then follows products, not days.
- **Risk:** both change the live file's schema, so ask the founders. Fix 2 must also keep each product's first row and the tie order (`estimate.ts:541-566`).
- **Test:** read the newest "bridge warm in N s" line in the deploy log. Then time a build at 1M and 3M rows from `optimize/harness/make-prices.mts` and compare answers.

### J2. Each scan reads all of its barcode's history, several times
- **Claim:** the comments say "a few rows" (`estimate.ts:587`, `:844`). A daily-loaded barcode gains est. 7 or 8 rows a day, so est. 1,400 after 6 months if the same barcodes reload daily.
- **Evidence:** `estimate.ts:1635`, `range.ts:394` (with codes), `app/src/own-prices.ts:824` (`.all`), `price/src/lookup.ts:111` (`.all`, then keeps the newest per code). `estimate` shows at most 12 dots (`:152`) and one price per shop (`:1854`).
- **Effect:** scan time on common US groceries rises every day, worst when pages are not in memory. High on growth; milliseconds unmeasured.
- **Fix:** `lookup.ts` can stop at the first usable row per code (about 10 lines, no schema change). For the rest, read history once per scan and share it.
- **Risk:** older rows feed the name-join median (`estimate.ts:812-820`) and the pack-size check (`:1772`), so a plain "newest N" can change answers.
- **Test:** one barcode with 10 shops and 30, 180 and 730 days of rows; time the scan and compare answers.

### J3. One daily query freezes the only thread, and it grows
- **Evidence:** `app/src/stores.ts:483` groups every price row by shop name in one synchronous statement. Its comment says 1.3 s live (12-02). Runs in the warm-up (`server.ts:5031`), kept 24 hours.
- **Effect:** est. 4 to 5 s today and 30 s in 6 months, with no request answered meanwhile. Mechanism high, size medium.
- **Fix:** run it in a worker; `app/src/own-prices-worker.ts` is a pattern. 30 to 50 lines.
- **Risk:** low. **Test:** time the query on a 3M-row file.

### J4. Backups multiply the growth and read the file far more than needed
- **Evidence:** `07-backup.sh:154,159,162` does a full integrity check, a full copy, then a second full check, plus a row count per table. `mac/nightly-checks.mjs:49` checked the same file 30 minutes earlier. KEEP=7 was chosen because the Mac's disk was 97% full (`:326`), not for this server. The off-site copy keeps 15 days and is restore-tested weekly.
- **Effect:** keeping 2 local copies of prices.db instead of 7 frees est. 14 GB now, 95 GB in 6 months. Skipping the 03:30 check for files the 04:00 job checks saves one full read. High.
- **Risk:** fewer local restore points. Founders decide. Keep the check before the copy: its comment says a copy can hide damage in the source.
- **Size:** 10 to 25 lines. **Test:** a small temp folder; off-site and restore scripts must still find their files.

### J5. The deploy gate uses one core for its longest job
- **Evidence:** the app suite runs first and alone (`mac/deploy/lib.mjs:689`, `deployer.mjs:153`), about 18 minutes on the 2-core server (`linux/deploy.mjs:56`). No package passes `--test-concurrency`, and Node 24's documented default is cores minus one, so one file at a time there.
- **Fixes:**
  1. `--test-concurrency=2` for the server's app job only: est. 18 minutes down to 10 to 13. 1 line or so. Parallel load once caused false failures (`app/test/hostile-request.test.mjs:58-62`, since handled), so prove it over several runs. The live server shares the box; the job runs at Nice 10.
  2. Skip the gate and restart when a push touches only notes, comms or docs. 65 of 222 commits since 12-01 were like that (upper bound, since pushes batch). About 15 lines. Some tests read docs, so still run those.
  3. Run the independent steps in `scripts/checks.mjs` together. About 20 lines.
- **Confidence:** cause high, minutes medium. **Test:** time the app suite at 1 and 2 on an idle machine.

### J6. Every price is written twice, then the copy is deleted
- **Evidence:** triggers copy each insert into `observation_log` (`price/src/store.ts:677-679`, two more indexes at `:672-673`); `mac/kroger-refresh.sh:75` deletes the copies after each load. Logged deletes are kept forever, and the weekly Hammer import deletes and rewrites its matched and loose rows (`price/src/hammer.ts:460-461`), leaving a full set each time.
- **Effect:** roughly half the load's writes. No shopper effect. Medium.
- **Fix:** stop logging plain inserts (the intake check at `price/src/intake.ts:301-306` relies on them), or upsert the Hammer rows and delete only those that vanished (30 lines).
- **Risk:** touches the "keep every price" rule, so ask.

### J7. The rate limiter keeps one timestamp per call
- **Evidence:** `app/src/rate-limit.ts:91-104` copies the whole list on every check, then filters it once per window. One shared address may hold 75,000 entries.
- **Effect:** nothing at today's traffic; est. a millisecond or more for a busy shared address. Low urgency.
- **Fix:** drop expired entries from the front and count by position, which keeps decisions identical. About 20 lines.
- **Test:** replay random call times through both versions.

### J8. Small per-request work
- `app/src/admin.ts:81-103` writes "last seen" to people.db on every named-invite request with a device id. Once an hour per phone is enough. 5 lines.
- `server.ts:1675` opens and closes the prices file for every scan. Keeping it open must handle a replaced file.
- `/api/health` opens the prices file twice per call (`prices-health.ts:43,100`). Cache for 10 s, 5 lines.
- Each is likely under a millisecond; do them only if a profile shows them.

### J9. Weight that can go
| Item | Who still uses it | Call |
|---|---|---|
| `identify/src/describe.ts`, `confidence.ts`, `providers/price-verifier.ts` (737 lines, 409 of tests) | only their own tests; `app/src/migrations.ts` mentions the last by name | Remove |
| `gauge.ts`, `gauge-variant.ts` (1,437 lines) | each other, tests, `identify/eval/zone-truth.ts` | Ask: `RULINGS.md:306` and `:324` name gauge.ts as governed |
| `onnxruntime-node`, `@huggingface/transformers` (about 367 MB) | dynamic imports in `catalogue/src/embed.ts:77`, `name-meaning.ts:359` | Keep, but make optional and skip on the server if meaning search is off. |
| `@mediapipe/tasks-vision` | `app/src/eye/detector.ts:199`, only with photo scans on and a model present; phone builds already omit it | Low gain. Ask |
| `catalogue/src/vector-worth-it.ts`, `vector-shapes.ts`, `answer-change-2026-09-26.ts` (1,628 lines) | no importer; `server.ts:330` cites the first | Remove after a yes, git keeps them |

Gemini labels and migrations stay while old rows carry them. Photo identification returns as text read on the phone plus catalogue search (`RULINGS.md`, "v1 floor"), so the pack reader, camera eye and text matching stay. `eye-attach.js` runs with photo scans off.

## Checked and fine

- Request writes do not wait for the disk; WAL folding runs on a worker (`checkpoints.ts`).
- `bindDevice` writes only for a new phone. Event batches share one transaction.
- The access log is asynchronous and trimmed at 90 days. The overload queue is bounded.
- Open Prices reads only new rows, full pass every 28 days (`openprices.ts:252`). BCLDB skips a loaded file.
