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

3. **2026-12-05, one more server piece for the same look-over:** migration 27 (`referral_spend`, additive). A free scan
   from an invite is spent at the gate; one not followed by a counted scan within 2 minutes is refunded the next time
   that phone's credits are read or spent (`settleSpends` in referral.ts). Before this, a failed lookup cost the scan.

4. **Your distribution plan and the referral reward disagree.** APP-SPECS S8 and DECISIONS.md say "later, at about
   2,000 weekly users", a month of Plus; Aurik ruled 5 free scans now, and the merge kept it. Settle which one ships
   in 1.0.2 with Aurik; if it is yours, the Invite friends section can be hidden without taking the server out.
