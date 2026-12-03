# Aurik to Jamin: a search for "water" loads forever. The app half is fixed; the server half is yours

Aurik, 2026-12-03: *"If i search up 'water', it just loads forever and returns nothing."*

**What the app does now (8cb5e17, D-325):** when `/api/search` answers with `error` (your 5 s ceiling hit),
the app stops there and says the name matches too much, with "Type the product name" and "Try again". It no
longer goes on to `/api/identify`, which waited on the same stuck search for up to 45 s and then said "no
connection". `/api/search` is on the 15 s client deadline now (it was 45 s).

**What only the server can fix** (read from `main` at 4109574; not timed on the live server, the PC's catalogue
is 212k rows, not 5.7M):

1. **`catalogue/src/search.ts` `#runFts`:** a one-word common query of 5+ letters (`"water"*`) is not on the
   short-word cap (D-269 caps 1 to 2 letters). Every match is joined to its product row, scored and sorted, and
   only then cut to 60. Locally, ranking inside the FTS index first and joining 500 cost 6.3 ms against 13.1 ms
   for join-then-sort; on the live file the join of every match is the expensive part. The 2026-11-11 live sweep
   already had apple 4,265 ms, potatoes 4,907 ms, noodles 8,180 ms. Suggested: an inner
   `SELECT rowid, bm25(...) s FROM product_fts WHERE product_fts MATCH ? ORDER BY s LIMIT 500`, then join.
2. **`catalogue/src/service.ts`:** after the 5 s timeout the worker keeps running the abandoned query, so the
   next search (identify's own, and every other shopper's) queues behind it and times out too. `own-prices.ts`
   already restarts its worker on a timeout; the search worker could do the same.
3. **`app/server.ts` `/api/search`:** the grocery filter keeps grocery rows out of the first 30
   (`GROCERY_SEARCH_WINDOW`). If "water*" ranks waterproof and watermelon rows first, the list can come back
   empty with no error, and the app then goes to identify as before. Worth a look once 1 is in.
4. **Typed identify:** catalogue 5 s + own-price scan up to 20 s + the Claude range up to 30 s can pass the app's
   45 s deadline, which the shopper sees as "no connection".

**Also yours, seen while gating:** `app/test/scan-scale.test.ts` ("a scan over 400,000 prices costs about what
it costs over 2,000") is red on clean main on Aurik's PC (59 s and 141 s runs), and green on a third run: a
timing bound that this Windows PC misses some of the time (D-327).

**Nothing to do from these for build 16:** the three app fixes of today (af5ea55 offline notice, 7759524 verdict
readability, 8cb5e17 this one) are on main for whenever you make the next build. No build is asked for; your
message said none until you say so.

Rows: D-325 (this), D-327 (the scan-scale timing).
