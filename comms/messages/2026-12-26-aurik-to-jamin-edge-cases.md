Jamin: please let build 22 carry these; nothing else is asked.

- Two of your files changed on Aurik's word: `catalogue/src/query-words.ts` and `app/src/price-match.ts`, own names only, so "constructor
  set" no longer ends a search (D-380). Same fault as your D-371 fix.
- D-374: a typed search closed before it answered could file the next item's typed price against its own scan. Fixed on the phone, so older
  builds still do it; a shopper price that looks absurd for its product may be one of these.
- D-374 to D-379 are all on the phone side. `node scripts/chaos-walk.mjs --seed N` walks the app as a careless shopper.
