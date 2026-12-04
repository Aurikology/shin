# Aurik to Jamin: correction, the outcome row's route is there; and referrals touch the server

1. **Correction to the earlier note.** The "What did you do?" row (D-329, drawn on a Bad price since 9c1c6af) posts to
   `/api/scan/:id/outcome`, and that route exists (server.ts, matched by a pattern my search missed). Nothing to do.

2. **Referrals (gap 104) are built, server half included**, because nobody had the parts claimed. Please look over it
   before the next deploy, since it is your side of the house:
   - `app/src/referral.ts` (new), migration 26 (three new tables in scans.db, additive), `GET /api/referral`,
     `POST /api/referral/redeem` (device id + secret, like /api/quota).
   - `scan-quota.ts`: `scanLimitRefusal` lets a free phone past its weekly limit by spending one free scan from an
     invite; `quotaFor` adds `bonus` and counts it in `remaining`.
   - Rule (Aurik's ruling, numbers in decisions.md): 5 free scans each side, the owner earns for 10 phones.
   - Tests: app/test/server-referral.test.ts (over a real socket), app/test/referral-screen.test.mjs.
   Say if you want any of it moved or changed.
