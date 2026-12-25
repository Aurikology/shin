# Report, cycle 1 (2026-12-25)

Compared: 68f89a4 (before) with this cycle's code. Everything below was measured on invented data (250,000 products,
700,000 prices) on one Windows PC. It says which code is faster and that answers did not move. It does not say what the
live server's times are: its files are about ten times larger, and Linux opens files faster than Windows.

## End to end (whole requests through the running server, old/new/new/old)

200 questions, three passes: every answer identical in all four runs.

| | before | after | ratio, 95% interval |
|---|---|---|---|
| Scan, typical | 43.3 ms | 19.2 ms | 0.44 [0.40, 0.51] |
| Scan, slowest 5% | 166.7 ms | 48.1 ms | 0.29 [0.21, 0.42] |
| First scan of an item, typical | 62.9 ms | 32.7 ms | 0.52 [0.42, 0.67] |
| First scan of an item, slowest 5% | 413.6 ms | 220.3 ms | 0.53 [0.34, 1.21], not proven |
| First search for some words, typical | 37.6 ms | 24.4 ms | 0.65 [0.56, 0.75] |
| Warm-up after a restart (two runs each) | 32.9, 31.4 s | 20.3, 23.0 s | no interval, two samples |
| Peak memory (two runs each) | 771, 883 MB | 738, 732 MB | no interval, two samples |

The same search asked again went from 26.3 to 3.4 ms. That is an answer from memory, so it helps only as often as
shoppers repeat each other's words. Nobody has measured how often that is.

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
- **A search whose first pool already held every match skips the long query.**
- **The shop-name list is read in pieces**, so other requests run in between.
- **The camera rests while an answer is on screen**, and the barcode reader loads while the camera opens. No phone has timed either.

## Tried or considered, and rejected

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

Needs a founder's word: a table of standing prices, or an index on the non-US rows (1 and 3) · keeping two nightly copies
(2) · a grocery-only search index, which changes some answers · an earlier name lookup.

Needs none: a stored top 600 for common words (4) · a larger file cache for search · dropping searches the shopper has typed
past · faster rebuilds after new prices land · a phone check of the camera · smaller downloads for the web version ·
nobody has looked at the search by meaning (area 10 in `coverage.md`).

A trap for whoever does the rebuild work: during a rebuild the old answers stand in only if the last read took a second or
more (`SLOW_READ_MS`, `TEXT_SLOW_BUILD_MS`). Making reads faster than that switches the stand-in off.

## Independent review

PENDING
