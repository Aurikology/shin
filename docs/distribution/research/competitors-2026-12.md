# Pexi competitors in the Canadian App Store, 2026-12-04

Plain-words summary first, tables after.

**What it comes to.** The Canadian "grocery price" shelf is crowded but weak. Nearly every grocery price app was released since late 2025 (most since June 2026) and most have 10 ratings or fewer. The largest are gofer.run (231 ratings), Deal Dish (71) and PriceGoose (37). The big rating counts sit with flyer apps (Flipp 868,573, reebee 404,351), which do a different job. Most price apps answer "which store is cheapest for my list". A few scan barcodes (PriceGoose, Vynn, Deal Dish, BarcodeVibe, Prix Futé) but they show other stores' prices. The nearest thing to Pexi's job is Prix Futé (Quebec only, French, in store scan, "know in 2 seconds if you are overpaying"). No listing describes a typed shelf price rated great, good, reasonable or bad, with the usual range as a chart. Pexi's own listing ranks only for "is this a good price" (9th of 12) and for no other term tested.

## How this was checked (sources and limits)

- S1, search probe and keyword ranks: `https://itunes.apple.com/search?term=<term>&country=ca&entity=software&limit=25` (and `&lang=fr_ca` for French terms), run 2026-12-04. 112 terms in all (77 from the brief's list plus 35 extras). Rank is the order the API returned. **Assumed:** the API order is close to, but not identical with, the order inside the App Store app. It gives no search volume, so "weak competition" does not mean "many searches" (unknown).
- S2, app facts (name, seller, release date, ratings, price, languages, description): `https://itunes.apple.com/lookup?id=<ID>&country=ca` (IDs in the tables). Ratings are counts for Canada only.
- S3, subtitles: the app's page `https://apps.apple.com/ca/app/id<ID>` (English) and `...?l=fr-CA` (French). "none" means the page shows no subtitle.
- S4, the apps' own sites: gofer.run, flipp.com, pricegoose.ca, savr.app, prixfute.com, dealdish.ca, vynnapp.com, kydel.ca, barcodevibe.com (each fetched once on 2026-12-04).
- S5, Apple rule on metadata: `https://developer.apple.com/app-store/review/guidelines/` section 2.3.7.
- "Not stated" means the listing and site (S2 to S4) do not say. It is not a "no". I did not install or test any app, so what an app does inside is read from its own words only.
- The "grocery price app" count in the keyword tables comes from a hand-made list of 55 apps (the ones in the tables below plus a few unrelated-to-Canada look-alikes), so a few French-named newcomers may be missed. Counts are approximate.
- Release dates in the tables are first release as the API reports it.

## (a) Competitors

### A1. Who they are

| App (App Store id) | Exact name | Subtitle (EN; FR where it differs) | Seller | First released | Ratings (count, average) | Price model | Languages shown in listing |
|---|---|---|---|---|---|---|---|
| Flipp (725097967) | Flipp: Flyers & Shopping Deals | Save on Groceries, Food & More; FR name "Flipp - Courses hebdomadaires", FR sub "Économies et aubaines" | Flipp Corporation | 2013-11-05 | 868,573, 4.72 | Free (no purchases listed) | EN, FR |
| reebee (558297215), alive, updated 2026-11-16 | reebee: Flyers & Grocery List | Shop Deals & Save Money Weekly; FR name "reebee: Circulaires et Rabais", FR sub "Épicerie et liste d'achats" | Flipp Corporation | 2012-09-11 | 404,351, 4.69 | Free | EN, FR |
| Checkout 51 (577333970) | Checkout 51: Cash Back Savings | Shopping & Grocery Savings App; FR "Coupons d'epicerie et rabais" | Checkout 51 Mobile Apps ULC | 2012-11-26 | 7,323, 4.57 | Free | EN, FR, ES |
| gofer.run (6504411969) | gofer.run | Save on Groceries | One Red Maple Inc. (North Bay, Ont.) | 2025-11-20 | 231, 4.59 | Free | EN only (site: English only) |
| PriceGoose (6804120078) | PriceGoose: Grocery Prices | Compare grocery prices nearby | Alessio Symons | 2026-08-31 | 37, 4.57 | Free, daily scan limit, no purchases (site) | EN |
| SAVR (6783386543) | SAVR: Compare Grocery Prices (FR "SAVR : Comparer prix épicerie") | Cheapest way to shop your list (FR "Les magasins les moins chers") | Dep Lane Technologies Ltd. | 2026-08-19 | 10, 5.00 | Free (site: "no catch") | EN, FR listing |
| Vynn (6807665708) | Vynn: Grocery Price Compare | Recipes, Lists & Nutrition | Joseph Kantati | 2026-11-30 | 3, 5.00 | Free, optional Vynn+ subscription (price not stated) | EN |
| Tally (6818338509) | Tally: Grocery Price Tracker (FR "Tally: Comparateur Épicerie") | Cheapest store for your list (FR "Prix, liste de courses, budget") | Brothapps S.L. | 2026-10-29 | 0 | Free, one-time Pro purchase, no subscription | EN, FR, DE, ES |
| GroceryChop (6776418172) | GroceryChop: Compare Prices | Cheapest Supermarket Near Me | Azenshials LLC | 2026-06-18 | 0 | Free, optional Premium | EN, US metros only |
| Prix Futé (6797627073) | Prix Futé : Épicerie Québec | none in EN listing; FR "Comparateur de prix d'épicerie" | Innovel Studio | 2026-08-12 | 2, 5.00 | Free, Futé+ CA$7.99/mo or 69.99/yr (14-day trial), Family 12.99/mo or 119.99/yr | Description in French; listing tags EN |
| Price Cruncher (6759057196) | Price Cruncher - Price Compare | Price Comparison Shopping List | Brainservice Incorporated | 2026-03-10 | 2, 5.00 | Free | EN |
| Basket (6800554313) | Basket: Compare Store Prices | Find the best prices | Christopher Weiss | 2026-08-24 | 0 | Free, no paid tier | EN |
| Deal Dish (6739932023) | Deal Dish: Grocery Deals | Flyer recipes & meal planner | Kai Ohno | 2026-01-30 | 71, 4.15 | Free (20 price searches/week), Pro $3.99/mo or $34.99/yr (site) | EN, FR and others |
| Kaso (6789630450) | Kaso: Flyers & Grocery Deals | Save on groceries, food prices | Pierre-Claude Gacette-Sanon | 2026-08-17 | 0 | Free, Premium $9.99/mo or $99.99/yr | EN |
| miamap (6759668923) | miamap: Quebec grocery deals (FR "miamap : aubaines d'épicerie") | FR "Circulaires, liste et recettes" | Technologies Karibew inc. | 2026-11-10 | 1, 5.00 | Free | EN, FR |
| Petite Liste (6782407789) | Petite Liste : rabais épicerie | FR "Recettes selon les circulaires" | Tristan Garbies | 2026-09-12 | 6, 5.00 | Free | French description |
| BarcodeVibe (6782874939) | BarcodeVibe Grocery Prices | Track grocery prices | Applications Ben Cool | 2026-09-21 | 0 | Free | EN |
| Silo (6772420837) | Silo - Grocery Price Tracker | Your personal price diary | Gregory Todd Zmetana | 2026-06-30 | 0 | Free; Silo Pro "coming soon" $3.99/mo or $39.99/yr | EN |
| Merkai (6819122745) | Merkai: Grocery Price Tracker | Receipt Scanner & Pantry List | Jhon Alejandro Ortega Salcedo | 2026-10-14 | 0 | Free | EN |
| Aisle (6774123890) | Grocery Price Tracker: Aisle | Compare Stores & Save Money AI | Aneesh Pradeep | 2026-06-18 | 0 | Listing price $0.99 (text also says free tier) | EN |
| ShelfSum (6812879634) | ShelfSum: Cart Calculator | Supermarket Shopping Budget | Fatima Ezahra Essimmou | 2026-10-11 | 0 | Free | EN |
| Kydel (6762034220) | Kydel | Your True Grocery Price | TvamevaTech Inc. | 2026-04-15 | 2, 5.00 | Free | EN |
| Peek (6787338643) | Peek : Compare Grocery Prices | Recipes, Meal Plans & Savings | Boubacar Ba | 2026-08-28 | 2, 5.00 | Free | EN |
| Cartly (6793694713) | Cartly: Compare Groceries | not fetched | Cartly Incorporated | 2026-11-15 | 0 | Free | EN |
| Savvy Saver (6818018029) | Grocery Compare: Savvy Saver (earlier "Savvy Saver: Prix d'épicerie") | FR "Le vrai coût, essence incluse" | Steven Dunhill | 2026-10-14 | 0 | Free | EN, FR |
| Price Right (6503323683) | Price Right - Grocery Prices | Shared list & unit prices | Vaclav Novak | 2024-05-29 | 0 | Free, "no subscriptions" | 10 languages incl. EN, FR |
| Price Book (1431720584) | Price Book-Track Grocery Price | Price Compare & Shopping List | ZINITT ENTERPRISE | 2018-09-13 | 8, 3.50 | Free | EN, ZH |
| Is That a Good Price (1540685530) | Is That a Good Price | not fetched | Steven Nguyen | 2020-11-22 | 1, 1.00 | Free | EN |
| Assay (6757925961) | Assay - Grocery Price Book | Compare trends across stores | Kevin Ho Get Hui | 2026-01-21 | 1, 5.00 | Free, Premium for more pages | EN |
| Stowe (6771858160) | Stowe: Budget Less, Save More | Spending, Bills, Subscriptions | Stowe Financial Corp. | 2026-06-17 | 19, 5.00 | Free | EN |
| PricePilot (6806509065) | PricePilot: Grocery Deals | Compare local grocery prices | Mohammed Abuaker Hassen | 2026-09-12 | 0 | Free | EN |
| Frugal Grocery (6758312711) | Frugal Grocery: Where's cheap? | not fetched | Salvatore Castellitti | 2026-01-30 | 0 | Free | EN |
| Canadian Grocery Flyers & Deal (6753903055) | Canadian Grocery Flyers & Deal... | not fetched | Zakariya Mohummed | 2025-10-15 | 22, 3.91 | Free | EN |
| GoFlyer (1580987749) | GoFlyer: Asian Grocery Flyers (FR "GoFlyer : Circulaires épicerie") | Daily Grocery Deals Near You (FR "Épiceries asiatiques & locales") | GoFlyer Inc. | 2021-11-08 | 12, 3.83 | Free | EN, FR, Chinese |
| Flashfood (1187314160) | Flashfood - Grocery deals | Big deals on fresh food. | Flashfood Inc. | 2017-01-10 | 29,746, 4.74 | Free | EN |
| FoodHero (1438530120) | FoodHero - Save on Groceries (FR "FoodHero - Économies épicerie") | Save money, waste less food. | FoodHero Market Inc. | 2019-05-14 | 8,051, 4.80 | Free | EN, FR |
| RedFlagDeals (477488511) | RedFlagDeals - Flyers & Deals | not fetched | VerticalScope Inc. | 2011-11-17 | 151, 1.51 | Free | EN |
| SmartCanucks (1462798224) | SmartCanucks - Flyers & Deals | not fetched | Smart Canucks Inc. | 2020-08-26 | 130, 4.38 | Free | EN |
| Flyerdeals.ca (1537358120) | Flyerdeals.ca | not fetched | Kingbee B.V. | 2020-11-02 | 484, 4.45 | Free | EN |
| Price Scanner Barcode (728175625) | Price Scanner Barcode | not fetched | BuyVia, LLC | not fetched | 517 | not fetched | not fetched; general shopping, not grocery (assumed from name only) |
| Price Checker - Price Scanner (6755660779) | Price Checker - Price Scanner | Identify & Estimate Item Price | Wiktor Pabich | 2025-12-04 | 8, 4.88 | Free | 11 languages incl. EN, FR |
| **Pexi (6821190920), live listing today** | Pexi (1.0.1 rename to "Pexi: Grocery Price Checker" not live yet) | Is this price a good deal? (FR: none, shows category "Magasinage") | Jamin Xu | 2026-12-02 | 1, 5.00 | Free with Pexi Plus CA$3.99/mo or CA$29.99/yr, 10 free scans a week | EN in listing |

Not found in the Canadian App Store on 2026-12-04 (search by name, S1): **Many Penny / Many Peny** (a 2024 Vancouver launch per MobileSyrup `https://mobilesyrup.com/2024/01/12/many-peny-helps-users-find-cheapest-groceries-neighbourhood-stores/`; a 2026 Subscribed.FYI page still lists it, so gone or renamed is **unknown**), **Savvie** (press release `https://www.prweb.com/releases/savvie-app-launches-in-canada-a-new-tool-for-families-facing-rising-grocery-prices-302296164.html`), **Shoppy Scan** (`https://www.trendhunter.com/trends/shoppy-scan`), **Grocery Routes** (id 6759638045 returns nothing in CA). Also seen and set aside as not price apps: Basket.app (grocery delivery, id 1261941252), BetterCart (UPF/ingredient scanner), WellValet (wellness score scanner), Walmart, PC Express, Super C and other retailer apps.

### A2. What each one does

| App | Main act | Scans barcode in store | Says whether the shelf price is good | Needs an account | Canadian stores covered | Source |
|---|---|---|---|---|---|---|
| Flipp | Weekly flyers, deals marketplace | Not stated | No (shows deals) | Not stated | Walmart Canada, Real Canadian Superstore, FreshCo, Safeway, Food Basics, Giant Tiger, Sobeys, No Frills, Metro, Costco Canada | S2, S4 flipp.com |
| reebee | Flyers, grocery list, price match | Not stated | No | Not stated | Walmart Canada, Giant Tiger, RCSS, Sobeys, No Frills, Costco, Super C and more | S2 |
| Checkout 51 | Cashback on receipts | No (receipts) | No | Not stated (cashback app, assumed yes) | Offers at many stores | S2 |
| gofer.run | Compare a grocery list across nearby stores, flyers, recipes | No barcode; photo of a product to find prices | No rating; shows lowest and highest and unit prices | Not stated | User picks stores; Valu-mart and Giant Tiger named | S2, S4 gofer.run, trendhunter/newswire launch |
| PriceGoose | Scan a barcode, see prices at nearby stores, cheapest first | Yes ("Point your camera at a barcode") | No ("doesn't judge", tells you to check the shelf) | Optional sign-in for sync, email and scan history stored | 30+ Canadian chains, 35 listed | S2, S4 pricegoose.ca |
| SAVR | Whole-list basket price across up to 5 stores, route, voice list | No (type, voice, photo of notes) | No (cheapest store only) | Not stated, login links on site | 25 stores nationwide and by region incl. Loblaws, Metro, Walmart, No Frills, IGA, Maxi, Save-On-Foods | S2, S4 savr.app |
| Vynn | Search or scan a barcode, compare prices at nearby stores, lists, recipes, nutrition | Yes (scan to find matching products) | No (observations, "not guaranteed checkout prices") | Log in and sign up links, not required stated | Loblaws, Metro, Walmart, No Frills, Sobeys, Costco, RCSS, FreshCo, Food Basics, Shoppers, Dollarama | S2, S4 vynnapp.com |
| Tally | You log shelf prices, it finds the cheapest store for your whole list | Barcode recalls your own earlier entry; camera reads the shelf label | Price history and unit price, not a verdict | No account, works offline | Any store you add | S2 |
| GroceryChop | Compare nearby stores' prices | Not stated | No (price history and deals) | Not stated | US only (100+ chains, 50+ US metros) | S2 |
| Prix Futé | Quebec grocery comparison, lists, rewards, Nutri-Score | Yes ("Scanne un code-barres en magasin") | Claims it: "sache en 2 secondes si tu paies trop cher, et où c'est moins cher à côté"; 12-month history is in the paid tier | Not stated | 1,021 stores in Quebec: IGA, Metro, Maxi, Super C, Provigo, Walmart | S2, S4 prixfute.com |
| Price Cruncher | Unit price calculator | No | Says which size is the better deal | Not stated | None (calculator) | S2 |
| Basket | Your own price log, trip planner | Not stated | Price history shows "whether a current sale is actually good" (your own entries) | No account | Chains you pick | S2 |
| Deal Dish | Flyers turned into recipes, price compare, weekly limits | Yes, "see if it is on sale" | No (aim stated on site, not a feature) | Not stated | 35 banners, 3,500+ stores, 12 provinces and territories | S2, S4 dealdish.ca |
| Kaso | Montreal flyer comparison, "Value Score" on deals | Not stated (receipt scan) | Value Score on flyer deals | Not stated | Metro, Maxi, Super C, IGA (Montreal) | S2 |
| miamap | Quebec flyer-based comparison, week's deals | Not stated | No | Not stated | Quebec banners | S2 |
| Petite Liste | Flyers turned into recipes and a list | No | No | Not stated | Quebec | S2 |
| BarcodeVibe | Scan, track, unit value, shrinkflation, "see if a flyer deal is worth the trip" | Yes | Frames itself as helping you decide if a deal is worth it; mechanism not described | Not stated | Not named on site; site says its own app is "preparing", though the listing is live | S2, S4 barcodevibe.com |
| Silo | Your own scanned price diary, community prices | Yes (logs a price per scan) | Deal scores only in Pro, "coming soon" | Not stated | Any (user-logged) | S2 |
| Merkai | Receipt scanner, price history | No (receipts) | No | No account | Any (No Frills, Loblaws, Metro, Sobeys named) | S2 |
| Aisle | Receipt or quick-log basket by store | No | No | No account | Any (user-logged) | S2 |
| ShelfSum | Scan a shelf label, running cart total | Shelf label scan; barcode recalls your saved price, "does not provide live store prices" | No | No account | None | S2 |
| Kydel | Flyer deals plus credit card cashback and loyalty points = "net effective price" | No | No (net price, not verdict) | Not required to search | No Frills, Loblaws, RCSS, Metro, Food Basics, FreshCo, Sobeys, Walmart, Fortinos, Giant Tiger | S2, S4 kydel.ca |
| Peek | Ontario ingredient price compare, meal plans | Not stated | No | Not stated | Ontario stores | S2 |
| Cartly | Reads flyers, compares your list | Not stated | No | Not stated | Not stated | S2 |
| Savvy Saver | Compares stores incl. gas cost of driving | Not stated | No | Not stated | Walmart, No Frills, RCSS, Loblaw banners, Giant Tiger | S2 |
| Price Right | Shared list, unit prices, AI photo of shelf tag | Photo of shelf tag | No | Not stated | Nearby supermarkets plus Walmart, Amazon | S2 |
| Price Book | Your own price records by barcode | Yes (your records) | Lets you judge "is it a good deal to stock up" from your own history | Not stated | Any | S2 |
| Is That a Good Price | Manual price log | No (typed log) | Yes from your own log, you enter the data | Not stated | Any | S2 |
| Assay | Your own price book | Not stated | No | No login | Any | S2 |
| Stowe | Money app (bank link) with grocery price tracking | No | "Your best sale price, stores with better deals" | Yes, bank accounts via Plaid | Not stated | S2 |
| PricePilot, Frugal Grocery | Basket compare / photo of price tags | Not stated | No | Not stated | Not stated | S2 |
| Flashfood | Discounted surplus food | No | No | Yes ("create an account") | Partner stores | S2 |
| FoodHero | Discounted surplus food | No | No | Not stated | Sobeys, Metro, IGA, Safeway, Foodland | S2 |
| GoFlyer, RedFlagDeals, SmartCanucks, Flyerdeals.ca, Canadian Grocery Flyers & Deal | Flyers and deals (GoFlyer: Asian grocers; Canadian Grocery Flyers: price-drop alerts) | Not stated | No | Not stated | Many | S2 |
| **Pexi (own listing)** | Scan a barcode or type a name, rates the price great, good, reasonable or bad against held prices, shows usual range | Yes | Yes, that is its job | No account | Not store specific (assumed) | S2 id 6821190920, brief |

### A3. Words the competitors lean on (names, subtitles, descriptions; S2 and S3)

- **Flyer and deal apps:** flyers, weekly, deals, coupons, cash back, save, groceries, circulaires, rabais, aubaines (Flipp, reebee, Checkout 51, Kaso, GoFlyer, FoodHero, Deal Dish, miamap, Petite Liste).
- **Price compare apps:** compare, grocery prices, cheapest, nearby, near me, your list, basket, unit price, per 100 g (gofer.run, PriceGoose, SAVR, Vynn, Tally, GroceryChop, Peek, Cartly, PricePilot).
- **Tracker or diary apps:** price tracker, price book, price history, price diary, pantry, receipt (Tally, Silo, Merkai, Aisle, Assay, Price Book, Basket).
- **Scan apps:** scan, barcode, in the aisle, shrinkflation, value (PriceGoose, Vynn, BarcodeVibe, Silo, Prix Futé, ShelfSum).
- **French:** épicerie, prix, comparateur, Québec, circulaires, rabais, économies, panier (Prix Futé, miamap, Petite Liste, Tally FR, SAVR FR, FoodHero FR, reebee FR).
- **Nobody leans on:** "shelf price", "good price", "verdict", "usual price", "price range", "great price" as a promise. "shelf" appears in gofer.run, Tally, ShelfSum and Price Right only as where the data comes from, never as a rating of the shelf price.

## (b) Three candidate one-line differentiators, each checked against the table

Customer-facing lines, confident seller voice. All three are checked against A2 on what competitors say, not on testing inside their apps (so they are "true of the listings"). Check the Pexi side against the shipped build before use.

1. **EN: "Pexi tells you if the price on the shelf is great, good, reasonable or bad, and shows the usual range."**
   **FR: "Pexi te dit si le prix affiché en magasin est excellent, bon, raisonnable ou mauvais, avec la fourchette habituelle en graphique."**
   Check: no listing in A2 describes a four-level verdict on a price you type, or the usual range as a chart. Nearest: Prix Futé (Quebec only, "overpaying" claim, no scale or chart described, 12-month history is paid), Silo Pro (deal scores, "coming soon", built from your own logs), Kaso (Value Score, flyer deals, Montreal), Basket and Price Book (your own log). Holds as written. **Strongest of the three.**
2. **EN: "Most grocery apps find the cheapest store for your list. Pexi tells you if the price in front of you is a fair one, at any store in Canada."**
   **FR: "La plupart des applis cherchent le magasin le moins cher pour ta liste. Pexi te dit si le prix devant toi est juste, dans n'importe quel magasin au Canada."**
   Check: store-and-list comparison is the main act of gofer.run, SAVR, Vynn, PriceGoose, Tally, GroceryChop, Kaso, Deal Dish, Peek, Cartly, Savvy Saver, so "most" is true. Prix Futé and BarcodeVibe partly overlap, which is why the line says "most" and not "all". "Any store in Canada" depends on Pexi's data being store-independent (assumed from the brief, confirm).
3. **EN: "No account, nothing to set up: scan, add the price, get the verdict, in English or French."**
   **FR: "Aucun compte, rien à configurer : scanne, entre le prix, reçois le verdict, en français ou en anglais."**
   Check: accountless apps exist (Tally, Merkai, Aisle, Basket, Kydel, ShelfSum, Assay) but they are logs or calculators; the bilingual apps with FR (Flipp, reebee, Tally, Prix Futé) are flyers, user logs or Quebec comparisons. The combination (verdict, no account, both languages, Canada-wide) is not in any listing. Weakest on its own, since "no account" alone is not unique. Works as a second line under line 1.

Do not claim: "only app that scans barcodes" (false, several do), "cheapest price near you" (not what Pexi does), "free" without the 10 scans a week limit stated.

## Keyword ranking (S1)

Columns: grocery price apps = apps whose main job is comparing, checking or tracking grocery prices; flyer/deal/cashback apps = Flipp, reebee, Flashfood, FoodHero, Checkout 51 and similar; general price-check apps = barcode price checkers that are not grocery (resale, AI estimates, BuyVia and so on). Result count is how many results the API returned (up to 25). "Biggest grocery price app" is its rating count, so a small number means weak competition. Pexi rank is its position in the returned list, "-" means absent.

### English terms

| Term | Results returned | Grocery price apps | Flyer/deal/cashback apps | General price-check apps | Total ratings of the grocery price apps | Biggest grocery price app (ratings) | Result #1 | Pexi rank |
|---|---|---|---|---|---|---|---|---|
| grocery | 23 | 0 | 5 | 0 | 0 | 0 | Flipp: Flyers & Shopping Deals | - |
| grocery price | 24 | 17 | 2 | 0 | 67 | 37 | Flipp: Flyers & Shopping Deals | - |
| grocery prices | 24 | 15 | 4 | 0 | 62 | 37 | Flipp: Flyers & Shopping Deals | - |
| price checker | 23 | 0 | 1 | 18 | 0 | 0 | Price Checker - Price Scanner | - |
| price check | 20 | 0 | 1 | 11 | 0 | 0 | PriceCheck | - |
| compare grocery prices | 21 | 10 | 3 | 0 | 60 | 37 | GroceryChop: Compare Prices | - |
| barcode price | 25 | 0 | 0 | 3 | 0 | 0 | Price Scanner Barcode | - |
| barcode scanner | 20 | 0 | 0 | 2 | 0 | 0 | Barcode Scanner - Price Finder | - |
| price scanner | 24 | 0 | 0 | 6 | 0 | 0 | Price Checker - Price Scanner | - |
| scan price | 25 | 0 | 0 | 5 | 0 | 0 | Price Checker - Price Scanner | - |
| shelf price | 25 | 6 | 0 | 4 | 350 | 231 | ShelfSum: Cart Calculator | - |
| price | 24 | 0 | 1 | 4 | 0 | 0 | Price.com.hk 香港格價網 | - |
| checker | 24 | 0 | 0 | 0 | 0 | 0 | Pregnancy Test Checker | - |
| compare | 23 | 3 | 0 | 3 | 3 | 3 | Which One? Compare Prices | - |
| compare prices | 24 | 5 | 1 | 6 | 50 | 37 | Compare prices - find cheaper | - |
| deal | 21 | 0 | 2 | 0 | 0 | 0 | DealSeek: Coupons & Discounts | - |
| deals | 23 | 0 | 3 | 0 | 0 | 0 | Deals | - |
| grocery deals | 22 | 2 | 7 | 0 | 71 | 71 | Flipp: Flyers & Shopping Deals | - |
| barcode | 24 | 0 | 0 | 1 | 0 | 0 | QR Code Scanner · | - |
| scanner | 20 | 0 | 0 | 0 | 0 | 0 | CamScanner - PDF Scanner App | - |
| scan | 19 | 0 | 0 | 0 | 0 | 0 | CamScanner - PDF Scanner App | - |
| shelf | 25 | 0 | 0 | 0 | 0 | 0 | Shelf: your taste in one place | - |
| inflation | 21 | 0 | 0 | 0 | 0 | 0 | Inflation Fly | - |
| grocery inflation | 24 | 10 | 3 | 0 | 361 | 231 | Save-On-Foods | - |
| save | 24 | 0 | 2 | 0 | 0 | 0 | SAVE : 투자의 모든 소식, 이제 한 곳에서 | - |
| save money groceries | 20 | 3 | 6 | 1 | 302 | 231 | FoodHero – Save on Groceries | - |
| budget | 23 | 0 | 0 | 0 | 0 | 0 | Spending Tracker - Budget App | - |
| grocery budget | 25 | 5 | 2 | 0 | 34 | 12 | TapCook: Budget Meal Plans | - |
| cheap | 25 | 0 | 0 | 0 | 0 | 0 | CheapOair: Flights,Hotels,Cars | - |
| cheap groceries | 21 | 5 | 2 | 0 | 312 | 231 | Flashfood - Grocery deals | - |
| coupon | 24 | 0 | 3 | 0 | 0 | 0 | Koupon: Coupons & Promo Codes | - |
| coupons | 23 | 0 | 3 | 0 | 0 | 0 | Flipp: Flyers & Shopping Deals | - |
| flyer | 23 | 0 | 5 | 0 | 0 | 0 | Flipp: Flyers & Shopping Deals | - |
| flyers | 22 | 0 | 9 | 0 | 0 | 0 | Flipp: Flyers & Shopping Deals | - |
| weekly flyer | 23 | 0 | 10 | 0 | 0 | 0 | Flyerify | - |
| loblaws | 17 | 0 | 3 | 0 | 0 | 0 | PC Express | - |
| no frills | 23 | 0 | 4 | 0 | 0 | 0 | PC Express | - |
| walmart | 19 | 0 | 2 | 0 | 0 | 0 | Walmart: Grocery & Shopping | - |
| costco | 20 | 0 | 1 | 0 | 0 | 0 | Costco | - |
| sobeys | 21 | 0 | 3 | 0 | 0 | 0 | Sobeys: Canada’s Grocery Store | - |
| metro | 24 | 0 | 0 | 0 | 0 | 0 | My Metro | - |
| price tracker | 23 | 0 | 0 | 3 | 0 | 0 | Keepa · Price Tracker | - |
| price history | 22 | 2 | 0 | 2 | 4 | 3 | Keepa · Price Tracker | - |
| grocery list | 22 | 0 | 2 | 0 | 0 | 0 | Our Groceries Shopping List | - |
| supermarket | 22 | 0 | 0 | 0 | 0 | 0 | Fresh Today: Cozy Supermarket | - |
| is this a good price | 12 | 0 | 0 | 0 | 0 | 0 | Is That a Good Price | 9 |
| price comparison | 23 | 3 | 1 | 7 | 5 | 3 | Flipp: Flyers & Shopping Deals | - |
| cashback | 24 | 0 | 2 | 0 | 0 | 0 | Checkout 51: Cash Back Savings | - |
| receipt | 24 | 0 | 1 | 0 | 0 | 0 | ReceiptJar | - |
| food basics | 24 | 0 | 3 | 0 | 0 | 0 | Food Basics | - |
| canadian grocery | 25 | 1 | 5 | 0 | 0 | 0 | Instacart: Groceries & Food | - |
| canada | 24 | 0 | 0 | 0 | 0 | 0 | ArriveCAN | - |
| canadian | 24 | 0 | 1 | 0 | 0 | 0 | Montréal Canadiens | - |
| cheaper | 21 | 0 | 0 | 0 | 0 | 0 | Cheaper - price comparison! | - |
| worth it | 25 | 0 | 0 | 1 | 0 | 0 | Worth It? - Price Checker | - |
| price tag | 25 | 0 | 0 | 3 | 0 | 0 | Best Price Tag | - |
| sale | 25 | 0 | 3 | 0 | 0 | 0 | VarageSale: Buy & Sell | - |
| unit price | 24 | 4 | 0 | 0 | 3 | 3 | Grocery Unit Price Calculator | - |
| shrinkflation | 19 | 1 | 0 | 0 | 0 | 0 | Shrunk: Shrinkflation Scanner | - |
| tracker | 23 | 0 | 0 | 0 | 0 | 0 | Habit Tracker | - |
| grocery store | 24 | 0 | 4 | 0 | 0 | 0 | My Supermarket Simulator 3D | - |
| price compare | 22 | 2 | 1 | 6 | 5 | 3 | Flipp: Flyers & Shopping Deals | - |
| grocery scanner | 25 | 2 | 0 | 2 | 0 | 0 | Yuka - Food & Cosmetic scanner | - |
| grocery price checker | 25 | 13 | 2 | 3 | 65 | 37 | Price Book-Track Grocery Price | - |
| in store price | 23 | 1 | 1 | 2 | 8 | 8 | SPC: Student Discounts | - |
| best price | 23 | 0 | 0 | 4 | 0 | 0 | BEST_PRICE | - |
| price drop | 23 | 0 | 0 | 2 | 0 | 0 | Price Drop: Price Tracker | - |
| grocery barcode | 24 | 4 | 0 | 1 | 40 | 37 | Walmart: Grocery & Shopping | - |
| good deal | 21 | 0 | 3 | 0 | 0 | 0 | DealSeek: Coupons & Discounts | - |
| fair price | 24 | 0 | 0 | 0 | 0 | 0 | FairPrice Group | - |
| supermarket prices | 25 | 3 | 1 | 0 | 4 | 3 | Supermarket Prices Record | - |


### French terms (lang fr_ca)

| Term | Results returned | Grocery price apps | Flyer/deal/cashback apps | General price-check apps | Total ratings of the grocery price apps | Biggest grocery price app (ratings) | Result #1 | Pexi rank |
|---|---|---|---|---|---|---|---|---|
| épicerie | 25 | 2 | 5 | 0 | 3 | 2 | Flipp - Courses hebdomadaires | - |
| prix | 24 | 1 | 0 | 2 | 2 | 2 | Prix Essence Québec : Info Gaz | - |
| prix épicerie | 24 | 7 | 2 | 1 | 14 | 10 | Prix Futé : Épicerie Québec | - |
| comparateur épicerie | 21 | 7 | 1 | 0 | 4 | 2 | Tally: Comparateur Épicerie | - |
| comparer | 25 | 3 | 0 | 2 | 13 | 10 | leDénicheur - Comparez d’abord | - |
| comparer les prix | 25 | 2 | 0 | 3 | 12 | 10 | leDénicheur - Comparez d’abord | - |
| aubaine | 20 | 2 | 1 | 1 | 1 | 1 | Flipp - Courses hebdomadaires | - |
| rabais | 23 | 0 | 5 | 0 | 0 | 0 | reebee: Circulaires et Rabais | - |
| circulaire | 20 | 1 | 5 | 0 | 2 | 2 | reebee: Circulaires et Rabais | - |
| circulaires | 20 | 1 | 5 | 0 | 2 | 2 | reebee: Circulaires et Rabais | - |
| code-barres | 24 | 0 | 0 | 0 | 0 | 0 | QR Code Reader | - |
| scanner code-barres | 25 | 0 | 0 | 0 | 0 | 0 | Lecteur QR Code: Scanner App | - |
| économiser | 22 | 0 | 1 | 0 | 0 | 0 | Économiser de l'argent | - |
| économies | 25 | 0 | 1 | 0 | 0 | 0 | FoodHero - Économies épicerie | - |
| épicerie pas chère | 21 | 1 | 1 | 1 | 2 | 2 | Super C | - |
| inflation | 21 | 0 | 0 | 0 | 0 | 0 | Inflation Fly | - |
| budget épicerie | 25 | 2 | 2 | 0 | 8 | 6 | mise - meal planner | - |
| liste d'épicerie | 24 | 0 | 3 | 0 | 0 | 0 | Liste d'Épicerie - Notes | - |
| supermarché | 18 | 0 | 0 | 0 | 0 | 0 | Le Supermarché de Bébé Panda | - |
| prix du panier | 16 | 4 | 0 | 0 | 12 | 10 | Prix Futé : Épicerie Québec | - |
| vérificateur de prix | 17 | 0 | 0 | 0 | 0 | 0 | SMART Health Card Verifier | - |
| promotions épicerie | 20 | 1 | 4 | 0 | 2 | 2 | FoodHero - Économies épicerie | - |
| IGA | 20 | 0 | 2 | 0 | 0 | 0 | IGA – épicerie et récompenses | - |
| maxi | 24 | 0 | 3 | 0 | 0 | 0 | PC Express | - |
| super c | 19 | 0 | 2 | 0 | 0 | 0 | Super C | - |
| provigo | 20 | 0 | 3 | 0 | 0 | 0 | PC Optimum | - |
| comparateur | 22 | 2 | 0 | 2 | 2 | 2 | idealo - Comparateur de prix | - |
| québec | 24 | 0 | 0 | 0 | 0 | 0 | Urgence Québec | - |
| panier | 21 | 0 | 0 | 0 | 0 | 0 | Too Good To Go : pas de gaspi | - |
| magasin | 23 | 0 | 0 | 0 | 0 | 0 | ZARA | - |
| prix unitaire | 22 | 3 | 0 | 0 | 2 | 2 | Prix Unitaire: Calcul Épicerie | - |
| prix code-barres | 24 | 1 | 0 | 1 | 2 | 2 | QR Code Scanner | - |
| économiser épicerie | 20 | 4 | 2 | 0 | 3 | 2 | FoodHero - Économies épicerie | - |
| scanner prix | 24 | 0 | 0 | 0 | 0 | 0 | Lecteur QR Code: Scanner App | - |
| épicerie québec | 20 | 2 | 1 | 0 | 3 | 2 | Prix Futé : Épicerie Québec | - |
| pas cher | 25 | 0 | 0 | 0 | 0 | 0 | FlightHub - Vols pas chers | - |
| vérifier prix | 21 | 0 | 0 | 0 | 0 | 0 | SMART Health Card Verifier | - |
| inflation épicerie | 19 | 1 | 0 | 0 | 2 | 2 | Calculateur d'inflation | - |
| prix épicerie canada | 18 | 1 | 1 | 0 | 2 | 2 | Prix Futé : Épicerie Québec | - |
| bon prix | 23 | 0 | 0 | 0 | 0 | 0 | H&M | - |
| meilleur prix | 21 | 1 | 0 | 1 | 2 | 2 | MEILLEUR PRIX | - |


### What the tables say

- **Crowded, but weakly held:** "grocery price" (17 of 24 are grocery price apps), "grocery prices" (15), "grocery price checker" (13), "compare grocery prices" (10), "grocery inflation" (10), "prix épicerie" (7 in French). The biggest grocery price app in all of them has 37 to 231 ratings (231 is gofer.run), so a well-ranked Pexi can reach the top ten quickly. These are the terms the name already covers, so no keyword-field space is needed.
- **Empty of grocery price apps, dominated by weak general scanners:** "price checker", "price check", "barcode price", "price scanner", "scan price", "price tag", "worth it". Top results are general price-check or resale scanners with 0 to 517 ratings. The name's "price checker" covers part of this; adding "barcode", "scan", "scanner" in the keyword field gives Apple the combinations.
- **Owned by someone else, skip:** "flyer", "flyers", "weekly flyer", "coupon", "cashback", "deals", "grocery deals" (Flipp 868,573 and reebee 404,351 hold the top spots; different job, so a click would not convert). Store names (loblaws, no frills, walmart, costco, sobeys, metro, IGA, maxi, super c, provigo) return the retailers' own apps with 645 to 516,268 ratings, and Apple's rule 2.3.7 (S5) warns against trademarked terms in metadata, so avoid them. Named cost: review rejection or Apple editing the keywords.
- **Single words that go to unrelated apps:** "scanner", "scan", "barcode" (QR and document scanners with tens of thousands of ratings), "save", "budget", "cheap", "checker", "price", "compare". They are still worth the space because Apple combines keyword-field words with the name's words (assumed standard behaviour, test after release), so "barcode" + "grocery" and "scanner" + "price" become searchable phrases.
- **French is open:** every French grocery price app has 2 to 10 ratings (Prix Futé 2, Tally FR 0, SAVR FR 10, miamap 1). The French shelf is held by Flipp and reebee for "épicerie", "circulaire" and "rabais" (flyers). "comparateur épicerie" (Tally first, 7 of 21 grocery price apps), "prix du panier" (Prix Futé first), "épicerie québec" and "économiser épicerie" have small grocery rivals.
- **Pexi today:** appears only for "is this a good price" (9th of 12). It is absent for every other term including "grocery price" and "prix épicerie". Likely cause is a two-day-old listing with one rating, plus the live name "Pexi" carrying no grocery words (assumed). The 1.0.1 rename should change this; re-run the same terms about a week after it goes live.

## (c) Recommended keyword fields

Rules applied: 100 characters, comma separated, no spaces, no words already in the name, no store names, no competitor names, no prices (S5). Words in the current subtitle ("Is this price a good deal?") are already indexed, so "good", "deal", "price" are left out of the English field. If the 1.0.1 subtitle changes, re-check (assumed that name, subtitle and keywords are combined for phrase matching).

**English (95 characters):**

`barcode,scanner,scan,compare,shelf,inflation,canada,supermarket,save,budget,cheap,worth,history`

Reasoning, word by word:
- barcode, scanner, scan: the in-store job. Few grocery price apps scan (PriceGoose, Vynn, Deal Dish, BarcodeVibe, Prix Futé look prices up by barcode), and "barcode price", "price scanner", "scan price" show no grocery rival (S1). Paired with "grocery" and "price" from the name.
- compare: "compare grocery prices" is the language of the category, held by apps with 37 ratings or fewer.
- shelf: "shelf price" has the lowest rival strength of any on-job term (best grocery app 231 ratings), and it is the exact thing Pexi rates.
- inflation: "grocery inflation" has 10 grocery price apps but all small, and it is a common shopper worry (assumed, no volume data).
- canada, supermarket: location and place words for phrases like "grocery price canada", "supermarket prices" (3 small rivals).
- save, budget, cheap: the money motive; Flipp-type apps hold these words but Pexi's phrases ("save grocery") are open.
- worth, history: "worth it" and "price history" test as nearly empty of grocery apps; they match the verdict and chart.
- Left out on purpose: flyer, coupon, deals, cashback (wrong job, Flipp owns them), store names (trademark rule), unit (Pexi does not do unit price), shrinkflation (not a Pexi feature, BarcodeVibe's word), "range" (untested, add if space allows after the next check).

**French (95 characters, accents kept; assumed that the French store treats accented and plain letters alike, so no duplicate unaccented spellings were spent on):**

`code-barres,scanner,comparateur,comparer,économiser,panier,inflation,canada,québec,aubaine,cher`

Reasoning:
- code-barres, scanner: in-store scan job; "code-barres" returns only QR apps, no grocery rival (S1).
- comparateur, comparer: "comparateur épicerie" is where French grocery apps sit (Tally first), all with 10 ratings or fewer. Both forms are spent because Apple may not stem them (assumed).
- économiser: "économiser épicerie" has 4 small grocery apps; it is the saving motive.
- panier: "prix du panier" has Prix Futé first with 2 ratings.
- inflation: only 1 grocery app and a 2-rating one for "inflation épicerie".
- canada, québec: Quebec is where Prix Futé, miamap, Kaso, Petite Liste are, but Pexi should not look Quebec-only; "québec" is included to be found beside them, and "canada" for the rest of the country.
- aubaine: grocery apps (miamap) use it; Flipp and reebee use it too, so it is shared ground.
- cher: for "moins cher" and "pas cher"; searches for "pas cher" return travel apps, so it is the weakest word, drop it first if you want space for a better one.
- Left out: rabais, circulaire (flyer apps, reebee holds them), store names (IGA, Maxi, Super C, Provigo: trademarks and retailers), "supermarché" (dropped for the 100 limit, "supermarché" returns kids' games).

## Limits and next checks

- No search volume data anywhere here. Weak competition is not proof of demand. After release, read App Store Connect search terms and impressions for a few weeks, and re-run the same searches (S1 URLs above) to see Pexi's rank move.
- All competitor behaviour comes from their own listings and sites. Do not quote anything in A2 as tested fact.
- App Store listings change daily, and nearly all competitors are under four months old, so repeat this in about a month.
