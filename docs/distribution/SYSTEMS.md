# Pexi distribution routines (phase 4, 2026-12-04)

A routine is what runs an avenue week after week: who does it, how often, what goes in, what it may cost, the one number
it is judged on, and when it stops. Claude sessions do the repeatable work; the founders do what needs a face, a store, a
signature or a yes. By hard rule 2, nothing is posted, pitched or sent to a person outside Pexi on Claude's own word: each
outward act is a draft that Jamin approves (his yes is the send).

Customer-facing words in every routine (posts, pitches, creator briefs, store listing) follow the profit-first voice: lead with
what the shopper gets; no internal doubts; nothing false.

## R0. Founders in the aisle (January, after finals; Jamin and Aurik; free)

- **Work:** two or three sessions of about two hours: outside or inside a grocery store near campus (with the manager's
  permission inside), in a student residence, at a campus club. Ask people to scan one thing they were about to buy. Write down
  every scan that fails or confuses, and what people say Pexi is for.
- **Claude's part:** the one-page script and the failure log template; afterwards, the misses go to the catalogue work and
  the confusions to APP-SPECS.
- **Judged on:** strangers who got a first verdict; how many came back within a week (R1). **Stop rule:** when the failure
  log stops finding new kinds of failure.

## R1. Weekly numbers (every Monday; Claude; free)

- **Inputs:** live server, read only (new devices, first verdicts, answer rate on new devices' first scans, day-7 return,
  heard answers, shares, review asks, Plus by RevenueCat's confirmation); App Store Connect analytics (impressions, page views,
  installs by source and by campaign link; requested 2026-12-04, first data in 1 to 2 days) and sales reports (needs the
  vendor number from Jamin); RevenueCat dashboard figures he reads or a read-only key.
- **Output:** one short table in chat and in docs/distribution/weekly/, funnel by source: seen, installed, first verdict,
  back on day 7, paid, kept. Each number marked measured or missing.
- **Judged on:** it arrives every Monday. **Stop rule:** none; this is the measuring stick for every other routine.
- **Fails loudly:** if a source cannot be read, the report says which, rather than leaving a blank that reads as zero.

## R2. App Store listing (monthly, and after each release; Claude drafts, the Mac sets it through the API)

- **Inputs:** ranks for the search words that matter ("grocery price", "price checker", "price check", "épicerie", "prix"),
  impressions and conversion from R1.
- **Work:** English and French (Canada) name, subtitle, 100-character keywords (no word repeated from name or subtitle),
  screenshot captions written as search phrases, What's New. One change at a time, dated, so a rank move can be tied to it.
- **Judged on:** impressions from search, and page view to install. **Stop rule:** a change that lowers conversion two weeks
  running is reverted.
- First jobs: the French listing (none exists), then screenshot captions.

## R3. Answer-rate check before any push (Claude; before each R4 to R6 action)

- **Work:** scan a random sample of 200 Canadian grocery barcodes (drawn from a source the catalogue does not import, so the
  sample is not already biased toward hits) against the live server, read only; report the share answered from observed
  prices, from an AI estimate, a typical price only, or "not found"; send the misses to the catalogue work. Once strangers
  exist, the same split on their real first scans replaces the sample. Plus the server checks: burst capacity and the AI
  monthly cap against the expected crowd.
- **Gate:** about 70% answered, and the observed-price share known, before Reddit, press, creators, Android or any spend.
  **Judged on:** both numbers rising.

## R4. Price stories (press and community; Claude drafts, Jamin approves each send)

- **Starts:** only when R3 shows enough observed prices for one true, dated claim (an AI-estimated range is never the
  basis of a story). Many Penny got this kind of coverage in January 2024 and is gone now, so this is a support avenue,
  not the engine.
- **Cadence:** one story a fortnight, sooner when grocery prices are in the news (a price report, a boycott, a Competition
  Bureau release).
- **Work:** find one true, surprising finding in Pexi's own data (the same product's price across chains; a price that jumped;
  a size that shrank), make one chart, write a 150-word pitch and a Reddit post that is the finding itself, never an ad, with
  Pexi named only as the source. Check each community's current rules first and message the moderators where asked.
- **Who:** Claude drafts; Jamin approves and sends (pitches go from the app's own address, usepexiapp@gmail.com).
- **Cost:** about 1 founder hour a story. **Judged on:** installs in the 7 days after (campaign link, heard answers).
  **Stop rule:** six stories with no measurable installs and no coverage: drop to monthly.
- Keeps a press list: Canadian outlets and reporters who covered grocery prices 2023 to 2026 (from W2 research).

## R5. Creator learning spend (once, if approved: at most CA$300, 10 Canadian micro creators)

- **What it buys:** numbers, not growth: cost per install, which hook and format work. At today's value per install it is
  expected to lose money.
- **Prerequisites:** finals over; R3 gate passed; Jamin approves the money.
- **Attribution:** campaign links show nothing under 5 installs, so each creator also gets their own offer code or their
  name in the "how did you hear" choices for the test weeks.
- **Work:** Claude finds 20 Canadian creators (5,000 to 50,000 followers) in grocery, budgeting, student life, frugal
  living, in English and French; Jamin picks 10. Each gets a one-page brief (the hook: scan it in the aisle and see if you are
  being ripped off; what Pexi does; what not to claim), CA$30 for one video, a campaign link, and the disclosure the
  Competition Act and Ad Standards require (#ad or the platform's paid-partnership label). Quebec creators get a French brief.
- **Judged on:** cost per install and per first verdict, by campaign link and the heard answer; which hook and format worked.
- **Stop or scale:** scale only if measured cost per paying customer is under about CA$15 (what one is worth in a year);
  otherwise stop and keep the lessons for the listing and the app.
  This is also the "borrowed audience" video test on record (decisions.md).

## R6. Ambassadors (small test, paid in Plus time)

- 10 students or keen shoppers, each with 3 months of Plus (offer codes), asked to use Pexi in the aisle and tell people
  where it helped. No cash, no reward for ratings (Apple). Their own posts carry a disclosure if they post (they got Plus).
- **Judged on:** installs by their campaign links, and the price corrections they type (catalogue value).
- **Stop rule:** after 6 weeks, keep the ones with installs, end the rest.

## R7. Reviews and support (daily when there are reviews; Claude drafts, Jamin approves)

- Draft a reply to every App Store review within a day; collect each week's top complaint and file it as a defect.
- **Judged on:** rating average and count; the share of complaints fixed within two weeks.

## R8. Experiments sheet (the tracker)

- The 2026-12-02 plan sheet's Bets tab holds one row per test: hypothesis, cap, success line, end date, result. Its 64 habits
  were picks, not research, and are replaced by these routines; its goal (1,000 strangers by 2027-03-31) becomes a target
  set from the first month of R1 numbers.

## What each routine costs a founder, per month (estimate)

| Routine | Jamin | Aurik | Money |
|---|---|---|---|
| R0 in the aisle | 4 to 6 h in January | 4 to 6 h | 0 |
| R1 weekly numbers | 10 min reading | 0 | 0 |
| R2 listing | 10 min approving | 0 | 0 |
| R3 answer rate | 0 | 0 | 0 (AI calls inside the cap) |
| R4 stories | 2 to 4 h | optional | 0 |
| R5 creators | 2 h picking, approving | 0 | CA$300 once, if approved |
| R6 ambassadors | 1 h | 1 h recruiting | 0 (Plus time) |
| R7 reviews | 15 min a week | 0 | 0 |
