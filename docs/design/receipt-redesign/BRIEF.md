# Receipt redesign: the design files and how to build from them

Jamin, 2026-12-20: "build out these screens for pexi", then "yes, also get it to build out the new logo".
The files win over the earlier summary and over MAP.md where they disagree about the look.

## What is in `kit/`

- `Prototype/index.html` (add `?play` for the single phone): scanner, price entry, verdict, drag barcode, store
  comparison, activity, search, settings, deal rules, privacy. Working HTML, CSS and JS: read the exact colours,
  sizes and motion from `style.css` and `app.js`.
- `Prototype/launch/index.html`: brand, onboarding, App Store frames, paywall. These are pictures with tap areas on top.
- `Onboarding/`, `Plus/`, `App-Store/`: the same screens as SVG with real text and positions. The embedded pictures were
  taken out to keep the repo small; the matching finished images are the `.webp` files in `Prototype/launch/`.
- `Identity/`: the logo. `Characters/`: five full-body mascots (PNG, transparent).
- `README.md`: the designer's own notes. `App-Store/Listing.txt`: draft words only, not approved for the live listing.
- Fonts: Inter, DM Sans and DM Mono, each with its OFL licence file in `Prototype/`.

The full original (37 MB, with large PNGs) is on Jamin's PC. Ask by mail if a file is missing.

## 1. The logo, build this first

Nothing about it waits on the screens, so it goes first and as its own commits.

- Wordmark: `Pexi-Ink.svg` on light, `Pexi-White.svg` on dark. Already outlines, so no font is needed.
- App icon: `Pexi-Icon.svg`, the smiling receipt on lime #DBFF49. Small face: `Pexi-Avatar.svg`.
- Replace every place the old logo, icon or wordmark shows: in-app headers, home-screen and browser icon
  (`app/public/icon.svg`, then regenerate `icon-180.png` with `app/scripts/build-icon.mjs`), iOS icon
  (`native/scripts/build-ios-icon.mjs`, no alpha), Android launcher icons, both splash screens, the share card, and the
  site's preview image and public pages. Search for more; this list is from file names, not a full check.
- Check the icon at 29, 40 and 60 px. If the barcode or small stars turn to mush, use a simpler small version and show both.
- Check it against iOS dark and tinted icon modes and Android's round mask.
- Mail a picture of it in place (home screen, header, splash, share card) before moving on. Do not wait for an answer.

## 2. The screens

Build them as designed with real data. The rulings on the open points:

| Point | Do this |
|---|---|
| "Good at $X or less" on the scanner | The design shows it before any tap. Show the same pill on the live camera right after the tap. A barcode nobody tapped must not spend a scan. |
| Scan spent at the tap | Accepted. The shopper has seen the answer by then. |
| Price typed after the answer | Must still reach the server and help the next shopper. Failing test first. |
| Voice picker | Build it: Warm, Deadpan, Blunt. Note the reversal of 2026-11-22 in decisions. |
| Onboarding length | Skip on every step. Anyone who skips still reaches a first answer in 8 taps or fewer; only the full tour may be longer. Keep a test on each path. |
| Activity / savings | Use the look. Never "saved $X" or "See what you saved": use the honest wording Progress has now. The fifth App Store frame needs new words too. |
| The voices' lines | "$1.20 less than usual" is fine. "You save $1.20" is not. |
| Sample product | The kit uses a real brand's can. Do not ship a real brand's packaging or name in onboarding or App Store art: draw an unbranded made-up can in the same style. |
| Store comparison | Only stores and prices Pexi really holds. Never pad to five. |
| Store names and colours | Plain initials, no store logos. |
| Paywall | The design's layout. Prices from the store, renewal terms, Restore, Terms and Privacy all stay. The "37%" must be worked out from the real prices shown. |

## 3. What the design does not include

Checked in the kit: there is no dark version, no French, no low-confidence verdict, no estimate, no "nothing found" and no
waiting state. There are five mascot poses and one face, and the app needs 13 moods. Design these in the same style, and
list them separately in the report so Jamin can see which ones are ours. Low confidence must look hollow, not full colour.

## Limits

Branch only. No merge to main, no deploy, no TestFlight or App Store upload, no change to the live listing or prices.
Push the branch to GitLab. Do not push main to GitHub: the live server deploys from there, and it does not yet have Aurik's
December work, so a push would release all of it at once.

Done means: every screen side by side with the prototype, English and French, light and dark, small and large phone, the
gate green, and screenshots pushed on the branch.
