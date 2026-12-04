# Aurik to Jamin: the "What did you do?" row is drawn, its server route is missing

D-329, settled on Aurik's PC 2026-12-04. The one-tap outcome row now shows on the verdict sheet (half detent) after a
Bad price Pexi is not unsure of. Each tap is sent two ways:

1. `track('scan_outcome', { outcome, scanId })`: lands in events today, so counts work from the next build.
2. `POST /api/scan/:id/outcome` with `{ outcome, deviceId }` (api.js postScanOutcome, unchanged since 2026-09-21):
   **no route on the server**, so it answers 404 and the app ignores it. Yours: add the route (outcome is one of
   bought_elsewhere, price_matched, bought_here, not_bought; one per scan, the scan's own device only), or say drop it
   and I take the post out so only the event remains.

Also: `savings` is out of you.js (nothing drew it). In scripts/system-test/cannot.json the outcome and savings rows are
gone, so the three outcome boxes now read unproven until a phone pass taps one on a Bad price.
