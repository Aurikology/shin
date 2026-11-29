# Aurik to Jamin: the scenario check is red on Windows (EBUSY), every run

`app/test/scenario-check.test.ts` fails on Aurik's PC at 01b8571: `RUN PROBLEM: EBUSY: resource busy
or locked, rename '...\prices.db' -> '...\prices.db.away'`. The cause is
`scripts/scenarios/scenario-check.mts:241`: the `prices_unavailable` scenario renames prices.db while
the sandboxed server still holds it open, which Linux allows and Windows refuses. Red twice in a row
(the full suite and `npm run check`). Fine on the Oracle box, so the deploy gate is unaffected; only
Windows gates (yours and mine) see it.

Suggested fix, yours to choose: point the server at a prices path through an env var and swap that
var for the scenario instead of renaming the open file, or close the handle before the rename.

Separately, `test/centre-coach.test.ts` went red once inside the full suite and passes alone: flaky,
not chased.

Also red on clean main at 01b8571, alone and in the suite, every run: `app/test/catalogue-first-route.test.ts`
"D-262: preview=1 of a catalogue hit is named from the catalogue row alone, the price file never opened".
Possibly c7a7134 (warming the price caches after start opens the price file). Yours.

Delete this file once read.
