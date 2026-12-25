# Report, cycle 1 (2026-12-25)

Compared: 68f89a4 (before) with this cycle's code. Everything below was measured on invented data (250,000 products,
700,000 prices) on one Windows PC. It says which code is faster and that answers did not move. It does not say what the
live server's times are: its files are about ten times larger, and Linux opens files faster than Windows.

## End to end (whole requests through the running server, old/new/new/old)

These are the numbers a fresh reviewer measured on the reviewed code. 200 questions, three passes: every answer identical
in all four runs. With the reviewer's own questions, 5,683 more requests: no answer differed.

| | before | after | ratio, 95% interval | reviewer's own questions |
|---|---|---|---|---|
| First scan of an item, typical | 50.7 ms | 19.8 ms | 0.39 [0.35, 0.44] | 0.33 |
| First scan of an item, slowest 5% | 154.4 ms | 95.5 ms | 0.62 [0.48, 0.75] | 0.84 |
| Same item scanned again, typical | 40.0 ms | 16.0 ms | 0.40 [0.34, 0.44] | 0.38 |
| Same item scanned again, slowest 5% | 110.1 ms | 35.7 ms | 0.32 [0.26, 0.48] | 0.34 |
| First search for some words | 21.8 ms | 21.8 ms | 1.00 [0.92, 1.12] | about 1 |
| 20 scans at once | 636 ms | 312 ms | one pair of runs | |
| Warm-up after a restart | 36.8, 37.6 s | 28.5, 23.0 s | two runs each | 22.0 to 15.2 s |
| Peak memory | 849, 767 MB | 713, 713 MB | two runs each | about 5% less |

The same search asked again went from 19.8 to 2.5 ms. That is an answer from memory, so it helps only as often as
shoppers repeat each other's words. Nobody has measured how often that is.

About 10 ms of each scan here is Windows opening files, which Linux does much faster. On the real server both columns lose it.

## Parts measured alone (not felt as such by a shopper)

| | before | after |
|---|---|---|
| Shelf statistics over 320 scans | about 1.3 s | 0.57 s |
| Longest freeze while the daily shop-name list is read | 742 ms | 32 ms |
| Camera frames copied in 3 s with no barcode wanted (stubbed camera) | 188 | about 16 |

A fault went too: a shelf of about 120,000 prices or more crashed the estimate. It now answers.

## What changed in the design

- **A range reads only its own shelf**, and stops its width test once the outcome is settled.
- **The large price readers read in two passes**: the few columns that decide which rows stand, then the full row for those only.
- **Each distinct listing text is indexed once**, however many price rows carry it.
- **The search thread remembers 500 answers.** They are dropped when the catalogue file changes, when spelling help becomes
  ready, or when a source is switched off or on.
- **The shop-name list is read in pieces**, so other requests run in between.
- **The camera rests while an answer is on screen**, and the barcode reader loads while the camera opens. No phone has timed either.

## Tried or considered, and rejected

- **"First searches are a third faster": withdrawn.** The harness took the larger of two samples as the middle, and one old run
  was slow. Corrected, the change behind it (skipping the long query when a count shows it is not needed) gained nothing and
  was taken out.
- Holding the price file open between scans: 2.5 ms an open on Windows, 0.8 ms on Linux, where the server will run.
- Dropping rows with no barcode during the read, and other shapes of the catalogue lookup: no gain.
- Sharing catalogue rows between the two currencies' warm-up: about 7% of warm-up for more code. Not built.

## What still limits the system

1. **Warm-up grows with the price table**, about 225,000 rows a day by the investigators' estimate. The live warm-up was
   98 to 106 s on 2026-12-04 against deploy limits of 240 and 300 s. This cycle buys time and does not remove the growth.
2. **Seven nightly copies of the price file** fill the server's disk in an estimated 6 to 11 weeks.
3. **A scan reads a barcode's whole price history**, not only the prices that stand.
4. **Common words rank a long list** on the first search.

## Next cycle

Built 2026-12-25 on Jamin's yes, after this report: the list of standing prices (1; `price/src/standing.ts`, timed by
`optimize/harness/history.mts`) and two nightly copies of the price file (2). A barcode's own history (3) is still read whole.

Needs a founder's word: a grocery-only search index, which clashes with RULINGS "Shin finds the price of anything, not only
groceries" and changes some answers · an earlier name lookup.

Needs none: a stored top 600 for common words (4) · a larger file cache for search · dropping searches the shopper has typed
past · faster rebuilds after new prices land · a phone check of the camera · smaller downloads for the web version ·
nobody has looked at the search by meaning (area 10 in `coverage.md`).

A trap for whoever does the rebuild work: during a rebuild the old answers stand in only if the last read took a second or
more (`SLOW_READ_MS`, `TEXT_SLOW_BUILD_MS`). Making reads faster than that switches the stand-in off.

## Independent review

Three fresh reviewers were each asked to break the work. All three found something:

1. **Prices** (about 180,000 random comparisons, then 152,556 after the fixes with no difference). A price file missing one of its
   first columns was read as if the column were empty, where it used to fail. An all-zero barcode changed a shelf's department.
   Both fixed.
2. **Search memory, shop names, camera** (80,520 searches, 800 lists, 500 camera scripts). Loading the barcode reader before the
   camera was allowed could leave it dead after a refusal and a failed download together. The memory missed writes made through its
   own connection. A shop name that is not text threw. All fixed. Before that, the package's own tests had caught the memory still
   showing a source that had been switched off.
3. **Speed** disproved the search claim above and found the harness's fault.

Known and left as they are:
- With no barcode wanted, the camera checks the light every 180 ms, so the torch can react up to 240 ms later.
- An index that rebuilds in under a second is rebuilt at once when the file changes, so a faster read can answer from a newer
  file than before.
- Memory was still climbing at the end of the reviewer's run. Measured after a forced collection it is flat over 6,000
  requests that never repeat.

Not covered by anyone: files of the live size, Linux, prices landing during a run, a real phone.

## Tests

price 755, spine 230, identify 193, app 2,924 and screens 581, all with 0 failures. Catalogue 615 of 617: one failure needs a
Python library this PC lacks and one a data file the working copy lacks; neither is touched by this work.
