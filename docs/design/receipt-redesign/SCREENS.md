# Every screen tag, and where the receipt redesign stands on it

Written by `built/screens-md.mjs` from `app/public/js/screen-tags.js`; do not edit by hand. Reachable is worked out:
a live tag in the app whose screen this build's flags allow, and for onboarding only the steps the flow shows (welcome, permissions) and the follow-up questions
(heard, frequency, shops, gender). "Kit" names the kit screen a tag follows; "ours" means the kit has no such screen and it is drawn
in the kit's style. "Picture" points at the comparison sheet (`built/screens.jpg`).

**Counts:** 118 tags, 9 retired. Reachable 77: 33 in the kit, 44 ours to design. Converted 77 of 77.

| Tag | Screen | Reachable | Kit | Converted | Picture |
|---|---|---|---|---|---|
| a1 | Welcome, the PEXI name | yes | Welcome | yes | sheet: welcome |
| a2 | Welcome, the one-line promise | no (not in the flow) |  |  |  |
| a3 | Welcome question: where do you shop most | yes | ours | yes |  |
| a4 | Welcome question: how often per week | yes | ours | yes |  |
| a5 | Welcome question: main shopping priority | no (not in the flow) |  |  |  |
| a6 | Welcome question: where did you hear about us | yes | ours | yes |  |
| a7 | Welcome question: tried other price apps | no (not in the flow) |  |  |  |
| a8 | Welcome: savings trend chart | no (not in the flow) |  |  |  |
| a9 | Welcome question: percent or dollar deal threshold | no (not in the flow) |  |  |  |
| a10 | Welcome: set your deal threshold slider | no (not in the flow) |  |  |  |
| a11 | Welcome question: loyalty programs and coupon apps | no (not in the flow) |  |  |  |
| a12 | Welcome question: primary goal with PEXI | no (not in the flow) |  |  |  |
| a13 | Welcome: monthly savings target stepper | no (not in the flow) |  |  |  |
| a14 | Welcome question: how aggressive deal alerts are | no (not in the flow) |  |  |  |
| a15 | Welcome: a smarter way to shop (comparison) | no (not in the flow) |  |  |  |
| a16 | Welcome question: biggest shopping frustration | no (not in the flow) |  |  |  |
| a17 | Welcome: your savings potential | no (not in the flow) |  |  |  |
| a18 | Welcome: thank you for trusting us | no (not in the flow) |  |  |  |
| a19 | Welcome: join other smart shoppers, rating and reviews | no (not in the flow) |  |  |  |
| a20 | Welcome: setting up your deal engine | no (not in the flow) |  |  |  |
| a21 | Welcome: your savings goal progress | no (not in the flow) |  |  |  |
| a22 | Welcome: save your progress, sign in | no (not in the flow) |  |  |  |
| a23 | Welcome: try PEXI Pro for free | no (not in the flow) |  |  |  |
| a24 | Welcome: camera and location permissions | yes | ours | yes |  |
| a25 | Welcome: plans, 3-day free trial | no (not in the flow) |  |  |  |
| a26 | Welcome tip: get the best scan | no (not in the flow) |  |  |  |
| a27 | Welcome tip: PEXI evaluates your item | no (not in the flow) |  |  |  |
| a28 | Welcome tip: adjust shelf price or store | no (not in the flow) |  |  |  |
| a29 | Welcome tip: for highest accuracy | no (not in the flow) |  |  |  |
| a30 | Pick your Pexi (attitude and your three price ranges) | yes | Deal rules | yes |  |
| a31 | Retired: Your data (photos and location switches) | retired |  |  |  |
| a32 | Camera (where the app opens) | yes | Scanner | yes | sheet: scanner |
| a33 | Camera, barcode found, barcode button lit | yes | Scanner | yes | sheet: scanner |
| a34 | Camera at rest (photo button) | yes | Scanner | yes | sheet: scanner |
| a35 | Camera with no live feed (drawn shelf instead) | yes | Scanner | yes |  |
| a36 | Camera, frame frozen while Pexi reads it | yes | Scanner | yes |  |
| a37 | Working sheet, the three-step wait | yes | ours | yes |  |
| a38 | Verdict sheet, first look (word and price) | yes | ours | yes |  |
| a39 | Verdict sheet, half open (rail, why, correct and share) | yes | ours | yes |  |
| a40 | Verdict sheet, fully open (Pexi's lines, thumbs, Done) | yes | ours | yes |  |
| a41 | Thanks toast after the thumbs, with Undo | yes | ours | yes |  |
| a42 | Refusal sheet, first look (Pexi will not call this) | yes | ours | yes |  |
| a43 | Refusal sheet, half open (evidence and cheaper swaps) | yes | ours | yes |  |
| a44 | Needs a connection sheet (scan with no signal) | yes | ours | yes |  |
| a45 | Going rate card, first look (range, no shelf price typed) | yes | ours | yes |  |
| a46 | Going rate card, half open (the sellers behind the range) | yes | ours | yes |  |
| a47 | Which one is it? (stand-in item list) | yes | Search | yes |  |
| a48 | Not this? (other search results) | yes | Search | yes |  |
| a49 | Price pad (type the shelf price) | yes | Price entry | yes | sheet: pad |
| a50 | Which shop are you in? (store picker) | yes | Price entry (store) | yes |  |
| a51 | Price written down card (price saved with no verdict) | yes | ours | yes |  |
| a52 | Type what it is (name the item) | yes | Search | yes |  |
| a53 | Saved (the list) | yes | ours | yes |  |
| a54 | Saved, nothing saved yet | yes | ours | yes |  |
| a55 | Saved, could not be read (Try again) | yes | ours | yes |  |
| a56 | Saved item detail, with its scan (read only) | yes | ours | yes |  |
| a57 | Saved item detail, saved facts only | yes | ours | yes |  |
| a58 | Past scans (the list) | yes | History | yes | sheet: pastscans |
| a59 | Past scans, nothing scanned yet | yes | History | yes |  |
| a60 | Past scans, could not be read (Try again) | yes | History | yes |  |
| a61 | Past scan detail, a verdict (read only) | yes | History | yes |  |
| a62 | Past scan detail, a refusal (read only) | yes | History | yes |  |
| a63 | Recently removed (the list) | yes | ours | yes |  |
| a64 | Recently removed, nothing removed | yes | ours | yes |  |
| a65 | Recently removed, could not be read (Try again) | yes | ours | yes |  |
| a66 | You (settings, data, language) | yes | Settings | yes | sheet: settings |
| a67 | Where do you shop? (country picker) | no (switched off by a flag) | Settings (region) |  |  |
| a68 | Retired: Where this comes from (data sources list) | retired |  |  |  |
| a69 | Retired: Where this comes from, loading | retired |  |  |  |
| a70 | Retired: Where this comes from, could not load (Try again) | retired |  |  |  |
| a71 | Tell Pexi the price (correction form) | yes | ours | yes |  |
| a72 | Tell Pexi the price, thank-you state | yes | ours | yes |  |
| a73 | Share (the card image) | yes | ours | yes |  |
| a74 | Share, card drawn as plain text | yes | ours | yes |  |
| a75 | This screen could not open (render failure page) | yes | ours | yes |  |
| a76 | Pexi cannot open (JavaScript off) | yes | ours | yes |  |
| a77 | Page: The Terminating Loop (master plan) | not in the app |  |  |  |
| a78 | Page: First Scan to Habit (walkthrough) | not in the app |  |  |  |
| a79 | Page: The Hard Dozen | not in the app |  |  |  |
| a80 | Page: The Correcting Build | not in the app |  |  |  |
| a81 | Retired: Camera, Manual Search mode | retired |  |  |  |
| a82 | Answer sheet with your earlier prices (price history chart) | yes | ours | yes |  |
| a83 | Price pad with the good-price or better-buy choice | yes | Price entry | yes |  |
| a84 | Welcome: Evaluating Deal (progress bar, last welcome step) | no (not in the flow) |  |  |  |
| a85 | Savings Overview (recently scanned, measured savings) | yes | ours | yes |  |
| a86 | Savings Overview, nothing scanned yet | yes | ours | yes |  |
| a87 | Answer sheet, first look (headline and figures) | yes | ours | yes |  |
| a88 | Answer sheet, half open (sources, other options, correct it) | yes | ours | yes |  |
| a89 | Answer sheet, fully open (thumbs, Done) | yes | ours | yes |  |
| a90 | Answer sheet, could not answer (Try again) | yes | ours | yes |  |
| a91 | Past scan detail, an answer (read only) | yes | History | yes |  |
| a92 | Where do you shop, region step | no (switched off by a flag) | Settings (region) |  |  |
| a93 | Where do you shop, no country matches the search | no (switched off by a flag) | Settings (region) |  |  |
| a94 | Pexi Plus (subscription screen) | yes | Plus | yes | sheet: paywall |
| a95 | Pexi Plus, in a browser (Subscribe in the app) | yes | Plus | yes |  |
| a96 | Pexi Plus, the two plans with store prices | yes | Plus | yes | sheet: paywall |
| a97 | Camera and location permissions, on its own | yes | ours | yes |  |
| a98 | Catalogue answer sheet (the product and its price range) | yes | Verdict (range) | yes |  |
| a99 | Not in the catalogue (type the product name) | yes | Search | yes |  |
| a100 | Price verdict bell, first look (his word, the bell, Save) | yes | Verdict | yes | sheet: great |
| a101 | Price verdict bell, half open (notes, prices seen, correct it) | yes | Verdict | yes |  |
| a102 | Price verdict bell, fully open (thumbs, Done) | yes | Verdict | yes |  |
| a103 | Retired: Page: Terms of Use | retired |  |  |  |
| a104 | Retired: Page: Privacy Policy | retired |  |  |  |
| a105 | Retired: Page: Terms of Use, French | retired |  |  |  |
| a106 | Retired: Page: Privacy Policy, French | retired |  |  |  |
| a107 | Which one is it? (the typed name's top three catalogue matches) | yes | Search | yes |  |
| a108 | Pexi hit a problem sheet (server fault on a scan) | yes | ours | yes |  |
| a109 | Price saved toast after a correction, back on the viewfinder | yes | ours | yes |  |
| a110 | Past scan detail, a price range with no verdict (read only) | yes | History | yes |  |
| a111 | Saved item detail, a price range with no verdict | yes | ours | yes |  |
| a112 | Terms, Privacy and Data (the one document, Accept and continue) | yes | Privacy | yes |  |
| a113 | Everyday groceries banner over the camera | yes | Scanner | yes |  |
| a114 | Pexi is busy sheet (a web page came back instead of an answer) | yes | ours | yes |  |
| a115 | Please update Pexi (this build is too old) | yes | ours | yes |  |
| a116 | How Pexi works, the new-user walkthrough | yes | ours | yes | sheet: guide |
| a117 | Welcome: choose your gender | yes | ours | yes |  |
| a118 | Progress: scans, under the typical price, chart, Bought | yes | Activity | yes | sheet: progress |
