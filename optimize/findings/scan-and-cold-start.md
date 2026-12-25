# Barcode scan, cold start, cache warming and memory

Source reading at 68f89a4, plus two small in-memory checks (S1, S3). No timings are mine. "Recorded" numbers are from DEFECTS.md 584-604. Effects are estimates. E = `price/src/estimate.ts`, R = `price/src/range.ts`.

## (a) One scan, step by step

1. Quota and address checks: `app/server.ts:3498-3501`.
2. Opens a new prices connection, so an empty page cache and a fresh schema parse, then closes it: `server.ts:1675-1708`.
3. Catalogue lookup: `app/src/catalogue-first.ts:811`.
4. Verdict, `estimate()` (E:1621): own prices, own catalogue row, leaf and parent pools, width flag, same-product match, other-currency prices.
5. Range, `priceRangeFor()` (R:836): own catalogue row and own prices **again**, department, leaf and parent pools, width flag **again**.
6. Writes the scan row: `server.ts:2015-2089`, `scans.ts:837`.

Repeated each scan: two whole pool calculations, roughly 12 to 16 file stats (R:455-467, E:1510), and column lists and SQL prepared from scratch (E:602, E:614, R:386-390, R:692-694).

## (b) What changes a cache version

Size or time of prices.db, the catalogue or either write-ahead log; the UTC day; a restart (E:1510). Everything is then rebuilt. The warm-up reads the price table **five times** (verdict and range pools for CAD and USD, then the text index: `app/src/warm-caches.ts:45-84`). No index on currency, so each pool read is a full scan. During the daily load a rebuild runs about every 10 minutes. Alternatives are S3 to S6.

## Ranked hypotheses

**S1. Stop the width-flag simulation once the answer is settled.**
- Evidence: `price/src/width-flag.ts:71-112` always runs 500 resamples, but `flagWide` only asks whether the 475th smallest width is over 1.5. That is exactly "at least 26 of 500 are over 1.5". Stop at the 26th over, or the 475th not over.
- Checked: 400 random price lists, 0 differences, 41% of the resamples needed. Clearly wide pools need about 5%; clearly narrow ones save only 5%.
- Effect: largest on big, wide categories, where this was the recorded 2.4 to 3.2 s hotspot before D-309. Runs in both ladders. Confidence high on direction, medium on size.
- Risk: very low. Keep the under-5 rule and the throws. Size: ~8 lines.
- Test: old against new in `price/test/width-flag-fast.test.ts`; time 0665081004400 and 0743434017304.

**S2. Give the range the shelves the verdict already has.**
- Evidence: `categoryRange` (R:738-809) walks every priced product for the leaf and again for the parent, and recomputes each member's median. `departmentFromPath` (R:275-284) copies the whole catalogue map. D-315 indexed the verdict's pools (195 to 51 ms recorded) and left these alone.
- Effect: probably the largest part of an ordinary warm scan that still grows with the table. Medium-high confidence.
- Risk: low if shelves keep insertion order (see (d)). Size: 50-70 lines.
- Test: same JSON over a few hundred barcodes; `app/test/scan-scale.test.ts` ratio (now 2x) should approach 1.

**S3. Read less, and read once.**
- (a) Small step. Rows with no barcode are parsed, built and held, then skipped (E:972), because no production caller passes `categoryOfUnbarcoded` (only tests do). A code comment counts 644,000 of them. Drop them in the loop when that option is absent. Also remember date and web-host results, which repeat heavily (E:455, E:537-694, R:383-449). 20-30 lines, low risk.
- (b) Larger step. One pass feeds both ladders and both currencies: four pool reads become one. 100-150 lines, medium risk, because the ladders filter differently on purpose (see (d)).
- Effect: (a) perhaps a quarter to a third off verdict builds, and less memory. (b) perhaps 2x on the recorded 80 s full build. Medium confidence.
- Trap: do not filter in SQL without checking the plan. On an empty in-memory copy of the schema today's queries scan in table order; an OR on the two code columns could move to an index on a file with statistics, and change order. `estimateHeldRows` tests will need new counts.
- Test: same JSON; heap and build time before and after.

**S4. Stop rebuilding because the day changed.**
- Evidence: each row stores its age relative to `asOf`, and `asOf` is in the version. Store the seen day instead and compute age when read.
- Effect: removes the daily rebuild at 19:00 Toronto (winter), a shopping hour. Recorded: 18.0 s first scan after a restart or day change, before stand-ins. Medium confidence.
- Risk: medium. Rows still enter or leave at edges: 730 days (E), 90 days (R:76), future-dated rows, and the 366-day rule (R:84). Size: 60-100 lines.
- Test: build for day D, ask for D+1, compare with a fresh build, with fixtures on each edge.

**S5. Apply only the changed rows.**
- Evidence: `observation_log` (`price/src/store.ts:588-691`) already records every insert, update and delete with a rising id.
- Effect: a rebuild during the load goes from the whole table to the changed products. 10x or more on that work. Low-medium confidence on total gain.
- Risk: medium-high. An update can move a row to another product; the log is trimmed (`trim-log.ts`), so gaps must force a full read; order must match a full read. Size: 150-250 lines.
- Test: replay a day of changes, compare with a full rebuild after each batch.

**S6. The 10x design: a separate summary file.**
- Per-product rows with an order number, indexed by currency and leaf, tag and brand. Built by the loader or a second process, swapped in whole. The server reads only the shelves a scan needs.
- Effect: cold start and pool memory near zero. Direction high confidence, scan speed unknown: large tag shelves may be slower than memory.
- Cost: 300-500 lines, a second file to keep in step, disk space, and founders' approval for the live server. No change to prices.db itself.
- Smaller variant: save the built pools and load them at start if the version matches (60-100 lines). Helps crash restarts only; deploys already warm first (`app/src/handoff.ts`).
- A worker thread alone is weaker: returning a large object graph is a blocking copy.
- Try S1 to S4 first. They may make this unnecessary.

**S7. Shrink the text index (typed search, not barcode scans).**
- Evidence: `spine/src/sources/observed.ts:148-171` indexes every row. Rows with identical name and brand score the same and the first wins, so keep only the first.
- Also, the constructor counts the table twice (433-444), and the warm-up constructs one every 5 minutes. Both counts walk a whole index.
- Effect: index smaller by the repeat factor, which I could not measure. Risk low. Size: 5-15 lines.

**S8. Keep the category guess across restarts.**
- Evidence: a product with no category is sorted by a name search, recorded at 1.2 s (`app/src/distribution.ts:85-105`). The 2,000 kept answers live in memory only.
- Effect: only the first such scan of each product after a restart. Size: ~30 lines. Risk: must be discarded when the catalogue or search code changes.

**S9. Precompute product and sibling keys.** E:1905 and E:1197-1220 rerun text normalising over a whole brand per scan. Remember them per product: ~10 lines, low risk, gain depends on brand size.

**S10. Reuse one prices connection and its statements.** Likely a few ms. Must reopen if the file is replaced. ~30 lines. Do last.

## Trap for every speed-up

Old answers stand in during a rebuild only if the last read took 1 second or more (R:481-509, `observed.ts:135`). Make reads faster than that and every file change starts a rebuild that scans wait for. Revisit this rule with S3 to S5.

## (d) What must stay identical

- **Pool order.** R:779 passes prices to the seeded simulation unsorted, so product order (first appearance in the table) can flip `wide`.
- **Ties.** First met wins in latest-price-per-shop, newest, bigger-pack and catalogue-row picks. Unit-price ties break on barcode.
- **Dates.** Age drives weights (180-day half-life), the old-price note (365), fresh shops (90) and the edges in S4.
- **The ladders differ:**

| | Verdict | Range |
|---|---|---|
| Barcode | falls back to page barcode | joined barcode only |
| Window | 730 days | 90 days |
| Price | pre-tax first | shelf price |
| Sales | separated | excluded |
| Catalogue size | quantity text first | size columns first |
| Missing leaf | last tag | none |

## Comments that are wrong or doubtful

- E:838-840 says the page barcode has no index. It has two partial ones (`store.ts:515-521`).
- `observed.ts:433` calls a whole-index count cheap. `warm-caches.ts` says an unchanged pass costs milliseconds, but it includes both counts.
- `server.ts:3319` still says barcodes go to Gemini.

## Checked and fine

Own-price lookups are indexed. The verdict's shelves exist. Concurrent builds are shared and cut into 50 ms slices. The scan store is one open connection that does not wait for the disk. Catalogue leaf and tag are indexed (`catalogue/src/schema.ts:157,177`).

## Not verified

Live timing of any step, pool sizes, the live file's query plans, repeat factor of listings, memory per structure. C: showed 2.2 GB free, under the README's 3 GB floor.
