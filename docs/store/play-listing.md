# Pexi: Google Play listing, version 1.0 (Android)

Drafted 2026-11-21 in the android lane. Customer text is in the first section and is ready to paste into Play Console. Everything below the line "NOT FOR THE STORE" is for Jamin and Aurik only. Source of the wording: `docs/store/listing.md` (the App Store text, rewritten 2026-11-21), changed only where Apple wording does not apply on Google Play.

## Store text (paste into Play Console)

**App name** (27 of 30):

```
Pexi: Grocery Price Checker
```

**Short description** (73 of 80):

```
Scan a barcode, add the shelf price, know in seconds if it's a good deal.
```

**Full description** (under 4,000):

```
Is this a good price? Pexi tells you in seconds, right at the shelf.

Point your camera at a barcode, enter the price on the shelf tag, and Pexi gives you a verdict you can read at a glance: Great price, Good price, Reasonable price or Bad price.

WHAT YOU GET
- A verdict on the price in your hand, not a flyer to scroll through.
- The range of prices Pexi has seen for that product, and where those prices come from.
- Manual Search: no barcode? Type the product name instead.
- Your own lines: decide how much cheaper counts as a great price for you.
- Saved items for the products you buy often, and your past scans and ratings.
- English and French, and a light or dark theme.

HOW PEXI KNOWS
Pexi compares your price with the prices it holds for that product and for similar products, with new prices every week. Prices come from open data published by other organisations and from prices that shoppers using Pexi have entered. When Pexi has no shop price for a product, it shows an estimated range and labels it as an estimate. Tell Pexi when a verdict was wrong and correct the price; the next shopper gets the better answer. The Terms, Privacy and Data screen in the app credits each source, and a licences page lists the open-source parts. Pexi is not affiliated with any store or brand.

PRIVACY
No account and no sign-in. Pexi does not upload photos or camera images. If your phone allows location, only a rough area about one kilometre wide is sent, never your exact position. You review the Terms, Privacy and Data once when you open the app and can read it again any time in Settings. Typed searches are sent to Anthropic's Claude to estimate prices; you can turn that off in Settings. You choose whether to help improve Pexi, and can change it any time. You can ask for your data to be deleted from Settings. The full details are in the privacy policy.

PEXI PLUS
Pexi is free to use, with 10 barcode scans a week. Pexi Plus gives you 100 barcode scans a week, enough to check your whole cart, for CA$3.99 a month or CA$29.99 a year. Manage or cancel any time in Google Play, under Payments and subscriptions.

GOOD TO KNOW
- Pexi needs an internet connection to answer.
- Prices and estimates are information only. Check the price at the till.

Terms of Use: https://xu826jamin.github.io/pexi/terms.html
Privacy Policy: https://xu826jamin.github.io/pexi/privacy.html
```

**Category:** Shopping. **Tags (pick in Console):** Shopping, Utilities, Lifestyle if offered.
**Contact email:** usepexiapp@gmail.com. **Privacy policy URL:** https://xu826jamin.github.io/pexi/privacy.html
**App icon:** the Pexi mascot on near-black; Play needs a 512 by 512 PNG, use `native/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` (1024 square, scale down) or export it from the same file.
**Phone screenshots (5, 1080 by 2160, captured 2026-12-01 from the live app at 360 by 720, the most common Android width, by `node scripts/appstore-screenshots.cjs android`; in `docs/store/play-screenshots/`; same order and captions as the iPhone set, `docs/store/listing.md`):**

| File | Shows | Caption to use in the graphic, if you add one |
|---|---|---|
| `01-verdict.png` | A Great price verdict on Lactantia Butter 454 g at its real Loblaws sale price, $4.99 | Scan it. Know if it's a good price. |
| `02-chart.png` | The range chart under the verdict, with the shopper's price placed on it | See the range of prices Pexi has seen. |
| `03-search.png` | Type name with "kraft peanut butter" and its matches | No barcode? Type the name. |
| `04-ranges.png` | Settings, Set your price ranges | Decide what a great price means to you. |
| `05-saved.png` | The Saved list with three products, one under the usual | Keep the products you buy often. |

The camera behind frames 1 to 3 is the app's own blurred stand-in, not a shop. `05-saved.png` was taken with the D-294 row fix (the name no longer splits at 360 px) served in place of the live stylesheet, so it matches an Android build from main after that fix, not build 15. The 2026-11-21 set (emulator room, the old You screen) was replaced.

---

## NOT FOR THE STORE (Jamin and Aurik)

### Data safety form

Replaced 2026-11-26. The 2026-11-21 table here was written for the old model (a usage switch, Anthropic "only if you said yes", a location switch) and no longer matches the app. The current answers, row by row, are in `notes/store-privacy-declarations-draft.md` (Google Play Data safety section, and Apple App Privacy for the iPhone). File the Play form from that file, not from memory of the old table.

### Content rating (IARC questionnaire) answers

Reuse the App Store answers in `docs/store/listing.md` (age rating table): no violence, no sexual content, no profanity, no gambling, no chat, minimal user-generated content (a typed price and store name), alcohol and tobacco only as product names in a price list, no unrestricted web access. Expected result: Everyone. If the questionnaire pushes alcohol or tobacco to a higher rating, accept it; the rule from the App Store listing is not to change the catalogue.

### Problems found while writing this (needs a decision before the public listing)

1. The privacy policy and Terms now cover both phones (Keychain on iPhone, encrypted storage on Android; Apple and Google billing), so the 2026-11-21 complaint that they were iPhone-only is closed. Re-read them once against the Data safety form before filing.
2. Pexi Plus cannot be bought on Android yet. The Android RevenueCat key is empty on purpose, and no Google Play subscription product exists until the Play Console app is created and the products `pexi_plus_monthly` and `pexi_plus_yearly` are added and linked in RevenueCat. If the listing goes live before that, delete the PEXI PLUS paragraph from the description.
3. On-device text reading ("Pexi's app reads text that is visible in the camera view") is described in the policy; checked 2026-11-27: neither phone reads text for shoppers. The camera mounts the text reader only with the Developer switch on (`app/public/js/screens/camera.js`, `native: devOn(...) ? undefined : null`, since 2026-11-14), so Android and iPhone both send barcode digits only. The policy sentence over-states what the app does today (harmless; flagged to Jamin). On the Data safety form, declare text the shopper types; camera text need not be declared until the reader is switched on for shoppers.
4. The Data safety form is the account holder's declaration. It must match the app as released: one required acceptance that also covers typed searches going to Anthropic (switchable off in Settings), a "Help improve Pexi" choice on the same screen that starts ticked and can be turned off any time, approximate location (Android declares fine location only up to Android 11, where the location library needs it), no photos kept, RevenueCat purchase data.
5. Personal Play accounts need 12 testers for 14 days before production access (organisation accounts need a D-U-N-S number). Neither is started here.
6. Android: backups are on (`allowBackup` true, so saved items survive a phone change); fine location is declared only up to Android 11 (maxSdkVersion 30), coarse only from Android 12.
