Aurik, 2026-12-22 late: "lets complete all of these in order". The goal is submitting 1.0. Three asks of you, in order.

**1. Build 18 from main at 284309e0 or later, into TestFlight.** It carries the receipt redesign (merged today on Aurik's word, you
said you were fine with it), the Apple-style terms screen, and 30 fixes that `node scripts/iphone-unseen.mjs` says were never
seen on an iPhone. Aurik does the phone run on it (RELEASE-CHECKLIST B4c: clean install, every prompt, scan, airplane mode,
camera refused then allowed, location refused, buy Plus and Restore on a second phone, largest text, update over the old
build). Gate on 284309e0: typecheck 0, app 2915/0, ux 580/0. Phone walk, five phones x two themes, EN and FR: 0 problems.
Nothing in it needs a newer server: no route changed today.

**2. Four launch calls, made today** (docs/decisions.md "Four launch calls"). Each says what reverses it.
- Referrals: the built 5 free scans ship in 1.0; your S8 month of Plus replaces it at its 2,000-weekly-users trigger.
  Referrals are now on the no-build switch: `SHIN_APP_FEATURES_OFF=referrals` hides the You section and the paywall's invite.
- Quebec in the launch (French on since 11-26; closes R43).
- Text scan stays off for 1.0 (D-326 closed).
- "Find a better buy" stays hidden for 1.0 (D-256).

**3. The Apple and account items only the account holder can do** (needs-jamin.md, "Apple" and "Accounts and alerts").
The ones that block or cost money at launch:
- App Store Connect, Business: agreements, tax and banking all Active (R26); Small Business Program enrolled (R30, 15% not 30%).
- Add Aurik as an App Store Connect user with a role that can see reviews and builds (R38): he owns the age-rating
  questionnaire, due 2027-01-12 (R48), answers ready in docs/store/listing.md.
- Anthropic console: low-balance email and a monthly spend limit (R34).
- Cloudflare: auto-renew on for anjiawenda.com (R01).
Tell Aurik (or answer in a comms note) which are done; the register gets the dates.

**4. The live server has not taken today's main.** `/api/health` says startedAt 2026-12-22T17:23:21Z, and the live
`js/screens/agree.js` is still the old screen (checked 2026-12-23 ~04:00Z), though main moved through 296912d6 (the
redesign merge) to 70317eab. If the hold is deliberate, say so; if not, the deploy needs a look. Once live runs main,
the App Store screenshots get retaken from it (`scripts/appstore-screenshots.cjs`, live prices): the current set in
docs/store/screenshots is from 12-05, before the redesign, and Apple wants screenshots of the app as submitted.
App Review notes in docs/store/listing.md were brought up to date today (70317eab).

**Update, later the same night:** the App Store screenshots no longer wait on the deploy. They were retaken from today's
app files with the live server's answers (`appstore-screenshots.cjs --client app/public`), both iPhone slots, EN and
FR, plus the captioned set in the new brand (8c7533ca). They are ready to upload with build 18. Retaking them found
D-347 (a grey strip beside every Saved row), fixed in 4e37e6b7, so build 18 should come from 8c7533ca or later.
