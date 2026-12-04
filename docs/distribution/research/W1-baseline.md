# W1: Pexi's starting line, measured fresh (live server, read only)

Measured 2026-12-04 about 19:50 UTC, window 2026-12-02 14:51 UTC (launch) to now. Provisional until the reviewer and Jamin read it.
Method: `sqlite3 -readonly` on /var/lib/pexi/scans.db, corrections.db, people.db, user-catalogue.db; the access log
(access.log-20261203.gz, access.log-20261204, access.log, which together cover 2026-12-02 10:00 to now). Only counts were printed. No ids, IPs or names left the server.

## 1. Verdicts first

- **Strangers who used Pexi since launch: zero found.** The one number that matters: 0 scans by a stranger in about 53 hours.
- Total activity since launch: 3 scans, 2 typed-search events, 1 session (about 36 minutes, 2026-12-03 02:38 to 03:14 UTC, i.e. the evening of 12-02 in Canada), from one network address that had already used the app 147 times before launch. That is a tester's phone.
- No Plus purchase by a stranger. The one Plus event since launch is a tester device (41 scans before launch).
- Server records nothing about where installs came from. No share events. No App Store install counts (those live only in App Store Connect).
- The first real stranger signal cannot come from this server until something sends strangers. Distribution is starting from zero, not from a small base.

## 2. Evidence, item by item

**(1) Distinct devices, testers vs strangers.**
- Source: device_id across scan, event, consent, scan_rating (scans.db), first seen = earliest timestamp in any of them.
- 267 devices ever. 264 first seen before launch, 3 first seen after (all within 2026-12-03 02:57 to 03:14 UTC).
- Those 3 "new" devices are not strangers. Evidence: (a) their events fall in one 40-minute window (02:57 to 03:14 UTC), one after another, each with its own device key, and the access log shows app traffic from only ONE address in that window and none at any other time since launch (the log has no device ids, so this links them by time, not by proof); (b) that address appears 147 times in app traffic before launch (14 distinct app addresses pre-launch, 12 in Canada, 2 US); (c) it is the same minute-by-minute session as a known tester device that tapped the Plus purchase. Best reading: a tester wiped and reinstalled the app (or reset its id) three times while testing onboarding after the store build went live.
- Devices with any activity since launch: 4 (3 new ids plus 1 old tester id). Of them, 3 opened the app, 1 finished onboarding.
- Best bound: strangers since launch = 0 observed, upper bound 0 to 2 (if the "reinstall" reading is wrong, the 3 new ids could be up to 3 people on one shared network, which is very unlikely). I cannot prove who the person was; people.db has no entry after 2026-10-11 (53 rows, 51 devices, labels for founders and testers), so it cannot label new devices.
- Could be wrong: (i) the log's iPhone traffic only counts the iOS app (origin capacitor://localhost); an Android or web user is not in this view; (ii) an app that cannot reach the server (offline, old build, blocked) leaves no trace, so installs without server contact are invisible; (iii) the log ends at the present; scans.db last write is 2026-12-03 03:14 and nothing has been written since, which matches the log (no app traffic after 03:14 on 12-03).

**(2) Scans per new device.**
- Source: scan table. 3 scans since launch in total: 2 by one of the 3 new ids (both refused), 1 by the old tester id (answered). So: new ids scanned 0, 0 and 2 times. New devices that scanned more than once: 1 (the reinstalled id, 2 scans, same minute window). On more than one day: 0.
- For scale, before launch: 751 non-demo scans from 225 devices, on the test builds.

**(3) Outcomes (scan.outcome, failure_class, range_source).**
- Since launch, all scans: 1 answered with a verdict (barcode, "fair", answered from the catalogue; range_source = claude_typical, range_miss_reason = pool_too_wide, so the range was an AI-typical estimate, not a price pool); 2 refused, both failure_class not_in_catalogue (one barcode with no name found, one typed 3-character query).
- By the new-id scans only: 0 answered, 2 refused, 0 with a price range. So the only post-launch strangerlike scans both failed. That is 2 data points, not a rate.
- Pre-launch context (testers): 628 answered, 124 refused, 1 corrected; 607 of those have a range source recorded. The answered share (83%) is a tester figure, taken on products testers chose.
- Could be wrong: outcome 'answered' with a range_source does not prove the shopper saw a price range chart; the table does not record which chart was drawn.

**(4) Typed searches.**
- Source: event type typed_search (2 events, 2 distinct devices, since launch) and scan kind 'text' (1 scan, refused). The access log shows 9 GET /api/search calls from the iPhone session. Total in the log for /api/search is 79, of which most are from curl or node probes (the rest of the UA mix was 407 node, 155 curl: health checks and our own tests).
- Before launch: 256 typed_search events across all devices.

**(5) Plus.**
- Server-side record: only table plus_seen (device_id, seen_at; devices RevenueCat confirmed as Plus when scan quota was checked) and the events paywall_buy, paywall_restore, paywall_fault, purchase_mark. There is no RevenueCat webhook table or entitlement ledger on this server. RevenueCat's own dashboard is the real source for revenue and I could not see it.
- Since launch: plus_seen has 1 row in total, written 2026-12-03 02:38 UTC, for a tester device with 41 scans before launch. That device logged paywall_buy (tapped, then outcome "done") for the monthly plan at 02:42. It could be a sandbox purchase; the server does not record sandbox or production. Strangers: 0 Plus rows, 0 buy taps.
- Before launch: paywall_buy taps on 11-24, 11-25, 12-03 (3 events, tester devices), 1 paywall_fault on 11-25 ("The device or user is not allowed to make the purchase", a tester without purchase permission). Free-to-paid conversion cannot be computed yet: no stranger exists.

**(6) Countries and versions.**
- Source: access log, fields country (set from the request address by the server), ua, origin. Non-health requests since launch: 720. By user agent: 407 node (probes), 155 curl (our tests), 157 iPhone app (iOS 18.7, origin capacitor://localhost), 1 desktop Chrome (hit "/" from Saudi Arabia, 2026-12-03 07:00 UTC, one request, a crawler or bored visitor).
- App requests: 157, all from Canada, one address. Zero from the US, so no sign of leakage from the Canada-only launch.
- Versions: the user agent does not carry the App Store version. scans.app_version is the web bundle build: since launch only 2026-11-26.11 (3 scans). The store version 1.0 is not recorded anywhere I could find; 1.0.1 will not be separable by version unless the app starts sending it.
- Could be wrong: country is from the address, not the phone's region; VPNs, Wi-Fi calling, and carriers can differ.

**(7) Install source.**
- Source: the access log and the table list. `/api/attribution` is NOT install attribution. In the code (app/src/attribution.ts) it returns the list of price data sources in plain words ("where our prices come from"); its calls since launch (8 GET) are from node and curl probes, plus no query-string campaign fields. No UTM, referrer, campaign, or install-source table or event exists on the server (event types checked for attribut*, referr*, share*, review*; none apart from the paywall and purchase events above). Referer field on app requests is empty.
- So today the server cannot say whether a first-time user came from TikTok, a friend or the store. Cheapest fix (for the plan, not done here): a first-open event carrying a one-word source, set by the landing link (App Store campaign link `ct=` parameters give counts in App Store Connect with no server work).

**(8) Share card.**
- No share event exists (no event type matching share, in all 41 types seen, 2026-09-14 to 2026-12-03). Either share is not instrumented or it was never used. By design the card carries no download link, so even if shared it would not be countable here.

## 3. For Pexi

- The starting line is zero strangers. Any distribution test should assume the first install count is what the test itself produces.
- Everything shown on the server is from testers, a tiny sample: do not compute rates (answered share, typed share, Plus conversion) from it as if shoppers' behaviour. Two refused scans in the first real-looking session is a warning, not a statistic: a new shopper's first try (a barcode not in the catalogue, a 3-character search) failed. The catalogue-hit rate on strangers' products is unknown; this deserves a check before spending on installs (what share of barcodes are not_in_catalogue historically: 124 refused out of 752, about 16%, mostly in tester use).
- Cheap instrumentation to add before any paid or borrowed-audience test (founder hours, small): first_open event with source word; app version from the store build; share event. App Store Connect (App Analytics, campaign links) is the authority for downloads, so the first number to read each day is there, not here.
- Server load risk: none visible. 15,000 requests in 53 hours, almost all health checks (17,682 GET and 561 HEAD health calls in the window).

## 4. Open questions

1. Who was the 12-03 02:38 to 03:14 UTC person? Jamin or Aurik can say in one line; that settles whether the "0 strangers" is exactly 0 or a few.
2. How many installs does App Store Connect show since 12-02 (units, impressions, product page views)? That tells how many strangers installed and never reached the server.
3. What does RevenueCat show for the 12-03 02:42 monthly "done": sandbox or real money?
4. Is the store build sending its own version string? (Not found in the server data.)
5. Android and web: not measured here; the log covers only the iOS app by origin and the iPhone user agent.
