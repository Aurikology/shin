# Typed search, naming and layout

Nothing here was timed on real data: the lane has no catalogue.db or prices.db. Real timings come from DEFECTS.md. "Toy" means one short run on an invented 20,000-row in-memory table, for direction only.

## (a) What one typed search runs, in order

| Step | Where | Touches |
|---|---|---|
| 1. Sized all-words pass, if a size was typed | search.ts:1283 | every match |
| 2. All-words pass | search.ts:1296, 1299 | every match |
| 3. Any-word pass, if step 2 gave under 5 rows | search.ts:1316 | every row holding any word |
| 4. Spelling fix, then steps 1 to 3 again, if weak or empty | search.ts:1609-1611 | same again |
| 5. Vectors | search.ts:1621 | off live at last record |
| 6. Neighbour ring | search.ts:1454, 1523, 1553 | up to 1,500 products |
| 7. All of it again without the category filter, if routed and thin | routing.ts:322 | same again |
| 8. /api/identify only: own-price scan, if nothing resolved | server.ts:1455 | the whole price table |

Each pass is up to two statements (search.ts:1383, 1394). Worst case: 6 per search, 12 with spelling, 24 with routing.

**Repeats.** /api/search (server.ts:3672) and typedCatalogueSearch (server.ts:1368) both ask for 30 rows with the same text, vectors and routing, so the job is identical. The phone does not always send both: it stops at /api/search when there are picks or an error (camera.js:6671, 6690). Identify follows on no grocery match (the slowest case) or when picks are declined (camera.js:6210). Suggestion then Search also repeats.

## (b) Why common words are slow

The score is worked out for every match before the best are kept. FTS5 also walks each word's full list once more to count it, and looks up each matched row's length in a separate table. In the toy, counting 13,157 matches took 2 ms and scoring them 31 ms. The last typed word is always a prefix (query-words.ts:121-131).

| Technique | Verdict |
|---|---|
| Rank first, join later | Already done |
| Stored top lists (static rank) | Best identical fix, Q2 |
| Smaller grocery index | Large, changes answers, Q8 |
| `prefix=` | Only helps typed lengths equal to, or one below, the indexed length (fts5_index.c). Saves finding matches, not scoring. Toy: mixed |
| `ORDER BY rank` | Same rows, slower in all 5 toy queries. Skip |
| `detail=column` or `none` | Breaks the NEAR and phrase searches the app uses (toy: error). Reject |
| External content | Already used. Contentless gains nothing |
| WAND | Not in SQLite. Needs another engine, so different ranking |

## Ranked hypotheses

**Q1. Remember and share identical searches.**
- Evidence: service.ts `send` has no cache and no sharing of a search already running. Repeats as in (a).
- Effect: the second copy drops to about 0 ms. High confidence; how often repeats happen is unknown.
- Risk: none to rows, since the catalogue is opened read-only (schema.ts:255). A remembered miss must still be logged (search.ts:1902). Do not store results until spelling is ready. Clear on worker or file change.
- Size: 25 to 40 lines. Test: send the same text twice, compare JSON, count worker jobs.

**Q2. Store the top 600 rows for each very common word or prefix.**
- Evidence: search.ts:1383 always takes the best 600 of a fixed file, so the answer for one word never changes until the catalogue does. Live warm "apple" is 818 ms, "water" 107 ms; cold "apple" 5,140 ms (DEFECTS D-325).
- Effect: 10x or more on single common words and half-typed words. Medium-high confidence. No help for multi-word or routed searches.
- Risk: identical if built by the same SQL, weights and SQLite version, and refused when the catalogue version differs. If filters leave under 60, use today's path.
- Size: 100 to 150 lines plus a build step. About 7 KB per word, so 3,000 words is roughly 22 MB. Test: build ten words, compare with today's rows and scores.

**Q3. Keep the search file in memory.**
- Evidence: schema.ts:255 sets no pragmas, so SQLite uses a 2 MB cache with memory mapping off (read from this Node build). Cold runs are far slower than warm in D-325. The server is recorded as 12 GB (docs/distribution/research/BRIEF.md:19), the file as 4.5 to 5.6 GB.
- Fix: read the file once in the background at boot, and set `mmap_size` and a 64 to 256 MB cache.
- Effect: large on the first searches after a restart (medium confidence), small when warm (low).
- Risk: none to answers. Never overwrite the file in place while mapped.
- Size: 5 to 20 lines. Test: time "apple" after a restart, with and without.

**Q4. Skip the second statement when the first saw everything.**
- Evidence: search.ts:1392 falls through whenever under 60 rows survive. If the inner query returned fewer than its limit, no other match exists and the second statement repeats finished work. The comment at 1378 misses this.
- Effect: up to half of a warm pass that has few matches, mostly specific names containing a common word. Little cold, since the pages are already read. High confidence it is wasted, medium on size.
- Risk: none expected, ties included. Equal rows on 5 toy queries.
- Size: 10 to 15 lines. The 'zzwater' test in search-rank-first.test.ts asserts both run, so it must change. Test: that file's row-for-row comparison.

**Q5. Drop searches the shopper has typed past.**
- Evidence: suggestions fire 120 ms after a keystroke from the third letter (camera.js:3307-3323). Old replies are ignored, but I found nothing that cancels them, and one thread runs everything in turn.
- Effect: removes queueing while typing. Medium confidence.
- Risk: final answer identical. Skip only waiting jobs from the same device.
- Size: 20 to 40 lines. Test: queue "wat", "wate", "water"; only the running one and the last should run.

**Q6. Take text lookups off the server's main thread.**
- Evidence: text-match.ts:532-560 runs up to 40 brand lookups per label. `DISTINCT ... LIMIT 25` cannot stop early when a brand has one spelling. probeCatalogue (user-catalogue.ts:457-489) is also given the main-thread handle (server.ts:1455-1460).
- Effect: everyone else's requests stop waiting. Medium confidence.
- Risk: identical if row order is kept.
- Size: 40 to 80 lines. Test: log time per call for one label.

**Q7. Stop scanning the whole price table for a name.**
- Evidence: own-prices-scan.ts:31-38 uses `LIKE '%word%'`, which no index serves, over about two million rows (D-308). It starts only after the catalogue search ends.
- Fix: keep the distinct listings in memory per file version (observed.ts:138-215 does something similar).
- Effect: 10x or more on that step, only for names the catalogue cannot resolve. Medium confidence.
- Risk: identical if substring matching is kept. A word index alone would lose "berry" inside "strawberry".
- Size: 40 to 80 lines. Test: compare rows for 50 words.

**Q8. Grocery-only search index. Needs a founder ruling.**
- Evidence: grocery-scope.ts drops most icecat rows after the search; its header counts 4.97M of them. The catalogue held 5.7M rows on 11-26.
- Effect: perhaps 5x to 10x fewer matches. Low to medium confidence.
- What changes: word weights, so order can move; grocery rows fill places electronics held, so lists get longer and some misses become hits; "confident" can change.
- Size: 100+ lines and a rebuild. Test: compare the top 5 for 200 real searches.

**Q9. A replacement search thread rebuilds spelling during a jam.**
- Evidence: worker.ts:46. service.ts:137-146 replaces the thread, but the stuck query keeps running until it returns. Until spelling is rebuilt, `correct` returns null, so a misspelt word can get a different answer.
- Effect: shorter jams, steadier answers. Medium confidence.
- Size: 20 to 40 lines. Test: force a timeout, then search a misspelling.

## (c) Layout: Q10, mostly disk. Needs founders, since it migrates live data

- `product_category` holds tag and row number twice (primary key plus tag index). Keying on (tag, row) would roughly halve it. Offline purge and load code reads by row (purge-source.ts:97, 112). My guess is 1 to 1.4 GB today.
- `product_leaf`: the only reader I found (estimate-gate.ts:96) joins it by OR to a LIKE, which forces a full scan. Likely unused.
- `product_canada`: only a boot log count and an offline check use it.
- `name` repeats name_en or name_fr on 184,302 rows.
- Vectors: 437,574 rows, about 0.67 GB if still in the file, unread while meaning search is off.
- `observation_log` stores every price row again, by design.

`dbstat` gives exact sizes.

## Checked and fine

Barcode lookups use the primary key. Tag counts are capped and remembered. The observed-price text index is in memory and shared. knn.ts and knn-worker.ts are offline only.

## Not verified

Live row counts, table sizes, query plans, the live vector setting, server memory, and how often phones repeat a search.
