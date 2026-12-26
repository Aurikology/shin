Jamin: please fix D-371, one line in catalogue/src/market.ts `countryCodeOf`; it is the only thing holding the release gate at NOT READY.

- A country of "constructor" or "__proto__" answers 500 on the four scan routes. No real phone sends it. The fix is in the D-371 row.
- The other 12 `/api/words` checks pass. The no-network copy never gets a good Claude answer, so a priced answer is shown only by
  `app/test/words-route.test.ts` (a fake Claude), not by this run.
- The runner's 30 MB, hostile and 50-at-once checks on `/api/words` can meet the rate limiter (429) instead of the thing they
  test. Those three were run again on fresh copies; `/api/match-text` shares that limit and was not looked at.
- `listing` (own-prices-index.ts) is memory only, so its four table boxes are in cannot.json with the reason.
