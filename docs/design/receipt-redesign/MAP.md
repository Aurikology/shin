# Receipt redesign: what each new screen replaces, what it needs, what it collides with

Prep for Jamin's redesign of 2026-12-20 (stickers, receipts, barcodes; the mascot is a living receipt).
Written 2026-12-20 from f4645dc, before the design files arrived, from a written summary of the chat.
Nothing here describes the look. Where the design files disagree with the summary, the files win.
"Read" means read in the code on this branch. Anything assumed says so.

## The two questions

**Can a scan show a good price before the shopper types one? Yes, with no new server answer.**
`/api/identify` without a shelf price already returns the typical price (`verdict.centreCents`), the
8-in-10 band (`p10Cents`, `p90Cents`), the confidence and the shopper's own thresholds. "Good at $X or
less" is `zoneCuts(centre, thresholds).good`, already on the phone. Today the app asks for the price
first and sends the request after, so the change is the order. Four things come with it:

1. **The free name preview cannot do it.** `preview=1` returns the name and "a price is known", no range.
   Adding a range there would give prices without counting a scan, around the 10-a-week limit.
   Plan: the tap on the barcode sends the one real request, and that is the scan.
2. **A scan is then spent at the tap.** Today, closing the price pad without answering costs nothing.
3. **A late price is not fully filed today.** The going-rate card's "type a price" only moves the mark on the
   phone: the price is never sent. Also, "price saved for the next shopper" runs only when the price rides
   inside the scan request; `/api/scan-price` writes the scan row and a shopper report, not that. If the
   screen order changes and this does not, every typed price stops feeding other shoppers. The branch must
   send the late price and make `/api/scan-price` save it as the scan request does, test first.
4. **Speed.** DEFECTS D-284 records 26 to 77 ms on a local server for a catalogue hit (2026-11-25). Not re-measured today. An
   item that needs the Claude range ask takes longer (not measured) and needs a waiting state.

**Can the drag barcode run on what the server returns? Yes, entirely on the phone.** `zoneFor`, `zoneCuts`
and `shopperFor` (lib/verdict-chart.js) give the word, the percent and the crossing points for any price
with no request per drag. Where it becomes worth buying is `zoneCuts().good`. Three limits:

- Pexi holding nothing (`fixed_prior`) has no zone word by decision (2026-10-13), so no colour and no
  crossing point there. The shopper still gets the range.
- Produce sold by weight is per lb or per kg: the drag must say the unit.
- A dragged price is a "what if". It must never be filed as a shelf price or a shopper report.

## The map

| Design item | Replaces | Main files | Real data needed | Tests that pin it today |
|---|---|---|---|---|
| Scanner, good price first | Camera at rest, price pad, going-rate card (a32 to a36, a45, a49, a83) | screens/camera.js, camera/pad.js, camera.css, ux-scan.css | Full answer without a price: exists. Late-price filing: gap above | scan-price-first, tap-to-scan, barcode-button, pad-*, shopper-price-client, ux-b5-scan, ux-b5-pad, ux-b5-journeys (J1 is 8 taps) |
| Verdict, whole screen changes colour | Verdict sheet peek and half (a38, a39, a40) | camera.js `distributionSheet`, `catalogueSheet`; camera.css, glass.css, tokens.css | Zone and confidence: exist | verdict-top, answer-sheet-top, tokens (contrast, both themes), ux-b6-verdict, ux-b6-failloud, answer-snapshot |
| Drag barcode on the result | The bell chart | lib/verdict-chart.js (its maths stays), camera.js | Centre, spread, thresholds, store prices: exist | verdict-chart, ux-b6-chart |
| Savings, receipt mascot, barcode charts | Progress. The old Savings overview (a85, a86) has no row leading to it | screens/progress.js, lib/progress.js, you.css | Bought marks, typical minus paid, sure answers only: exist | progress, progress-chart-shape, count-up, claims-wording |
| Personalization in real dollars | Price ranges in Settings, setup (a30) | lib/range-picker.js, lib/ranges.js, screens/setup.js, screens/you.js | Percent and dollar modes: exist. The dollar example needs a price: the shopper's last sure scan, else a labelled example | price-ranges, settings-clear |
| Mascot and avatars | 39 face files, 13 states in 3 voices | js/face-art.js, js/shin.js, public/faces/, face.css, scripts/build-faces.mjs | None | faces, svg, ux-b7-mascot, ux-b7-motion |
| Logo and app icon | icon.svg and everything drawn from it | public/icon.svg, icon-180.png, iOS AppIcon, Android mipmaps, splash, manifests | None. The iOS icon is 1024 px with no transparency | head, svg |
| Onboarding: sample scan, guess, answer, voice | Welcome and the four how-it-works cards (a1, a24, guide) | onboarding-flow.js, onboarding-strings.js, screens/onboarding.js, guide.js, main.js | One sample product with a dated, sourced range, marked as a demo; no scan spent | onboarding, onboarding-concise, guide, ux-b5-journeys |
| Paywall | Pexi Plus | screens/paywall.js, paywall-strings.js, paywall.css | The store's own price text, never typed in: exists | paywall-review, paywall-trial, paywall-seller, client-paywall, ux-b2-paywall |
| Six App Store screenshots | Six raw frames, five captions, EN and FR, 6.3 and 6.9 inch | scripts/appstore-screenshots.cjs, appstore-captions.cjs, docs/store/captions.json | Frames shot from the built app | none found |

Every new or changed state also needs a screen tag, English and French text, and a place in the phone walk.

## Collisions

**Settled by Jamin's newer word, build the design and log the reversal in docs/decisions.md with the code:**

1. **Voice picker.** Aurik removed it 2026-11-22. All three voices' words (EN and FR) and faces are still
   there; main.js resets every phone to Deadpan at start and that line must go.
2. **Branch.** CLAUDE.md says no branches (Jamin, 2026-09-07). This one is his 2026-12-20 instruction.
3. **Price before the pad.** The 2026-09 flow asks the price first. These stay: nothing scans until the
   barcode is tapped, an unknown product is said before any price is asked, and the pad opens on "Is this a
   good price?".
4. **Bell chart.** RULINGS "V1 verdict screen mechanics" says the verdict is an animated bell. If the barcode
   replaces it, that entry is rewritten. Plan (assumed): the bars are drawn from the same curve, so the maths
   and the doubt survive.
5. **Aurik's recent screens.** Price first on the verdict (12-10), glass (12-03, 12-04), the quiet Progress
   (12-09) and the Cal AI and Apple direction are replaced on this branch only.

**The design bends to these:**

6. **No savings claim** (Competition Act s.74.01). No "saved $X" on Savings, onboarding, paywall or the store
   frames. Progress's wording stays: under the typical price, on things marked Bought.
7. **Killed rewards.** No streaks, badges, leaderboards or collections, even drawn as stickers.
8. **Colour is the verdict.** The brand colour never appears on a verdict. Low confidence is hollow with a
   plain face, so "the whole screen changes colour" needs a hollow version for every low-confidence word.
9. **Contrast.** Text on every verdict colour clears 4.5 to 1 in light and dark, by test.
10. **Thirteen moods in three voices.** Tests require all 39. If the files hold fewer, the missing moods need
    a decision: draw them, or have moods share a face.
11. **Aggression points at the price, never the shopper.** Includes the line after a wrong guess.
12. **Agreement screen first.** Nothing opens before it, so the sample scan comes after.
13. **Welcome length.** Aurik's limit is five screens, and first launch to first verdict is 8 taps by test.
    Adding sample, guess, answer and voice likely breaks the tap count. Plan (assumed): keep Skip on every
    step and move the test to the measured number.
14. **Paywall.** 100 scans a week, never "unlimited"; no trial; store prices; renewal terms, Restore, Terms and
    Privacy stay on the screen (Apple 3.1.2); the close button stays 44 px.
15. **Fonts.** The app bundles Inter and IBM Plex Mono, both under the Open Font License. Each new font needs its
    licence checked, its licence file shipped, French accents, and no outside download.

## What the design files need to settle

- Which moods of the mascot exist, and whether each voice has its own drawing.
- Light and dark versions, French text, and the low-confidence verdict. The summary mentions none of them.
- Whether the good price shows after the tap or floats over barcodes not yet tapped. Floating would spend scans
  on things nobody chose and break the tap ruling.

## Limits

Branch only: no merge to main, no deploy, no TestFlight or App Store upload, no listing or price change, each
waiting for Jamin's word. Pull main into the branch before each build session, since Aurik works on these screens.
