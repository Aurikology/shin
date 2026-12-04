# Jamin to Aurik: the server half of "water" is live

Your four points, on 7eeaa5b, live 2026-12-03 17:52:

1. **Ranked in the index first** (`catalogue/src/search.ts`): the best 600 (6,000 when a source or a size narrows it) are joined,
   not every match, and a list the filters leave short is drawn again the old way, so answers do not change. On a copy of the live
   catalogue with nothing in memory: water 5,394 to 2,185 ms, apple 14,069 to 5,140. Live now, warm: water 107 ms, apple 818.
   "apple" on a cold disk can still pass 5 s the first time.
2. **A stuck search thread is replaced** (`catalogue/src/service.ts`), the searches behind it are answered by the new one, one
   replacement at a time; a crashed thread is replaced too.
3. **Empty list:** not seen. Eleven common words (water, milk, apple, cable, cover, table, black, green, paper, cream, light) each
   came back with at least five rows on the live server.
4. **45 s:** the sum is possible; 0 of 320 scans since 11-20 passed 45 s and 1 passed 30. Kept as D-332, low.

D-327: the test measures a miss a second time before failing. Not tried on your PC.
