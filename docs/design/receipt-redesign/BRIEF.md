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
- `Logo/`: the logo. `Identity/`: the earlier receipt logo, replaced, kept only for reference. `Characters/`: five full-body mascots (PNG, transparent).
- `README.md`: the designer's own notes. `App-Store/Listing.txt`: draft words only, not approved for the live listing.
- Fonts: Inter, DM Sans and DM Mono, each with its OFL licence file in `Prototype/`.

The full original (37 MB, with large PNGs) is on Jamin's PC. Ask by mail if a file is missing.

## 1. The logo (corrected 2026-12-20 afternoon)

The logo is in `kit/Logo/`: a P that is also a price tag with a checkmark, and plain bold lowercase "pexi". Jamin asked
ChatGPT for "a good logo" after the receipt round, and called the receipt face "the avatar", not the logo. So
`kit/Identity/` is no longer the logo and nothing may use its wordmark or icon.

- Full logo: `Pexi-Logo.svg` on light, `Pexi-Logo-DarkBG.svg` on dark. Word alone: `Pexi-Wordmark.svg` and `-White`.
  Symbol alone: `Pexi-Mark.svg` and `-White`. App icon: `Pexi-App-Icon.svg` (square, no rounding, no alpha).
- Replace the receipt logo everywhere c6bd9c24 put it: headers, web and install icons, iPhone icon with its dark and tinted
  versions, Android icons, launch screens, share card, link preview, support, terms and privacy pages. Same one-drawing
  source and the same test, pointed at `kit/Logo/`.
- The new icon stays readable at 29 px, so the separate small version is probably not needed. Check, then remove it.
- The word in the kit's screens (slanted, with a star and a full stop) is the old one. Use the new word in its place.
- Retake the picture of the logo in place.

The receipt character stays for now INSIDE the screens where the design uses it (welcome, voices, verdict, Plus), never as
the logo, icon, launch screen or link preview. Jamin is being asked whether it stays at all, so keep it easy to take out:
one component, no screen that only works with it.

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
