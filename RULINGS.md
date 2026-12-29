# RULINGS: Shin's current rulings
This file outranks every other file in the repo, including docs/jamin-gemini-rules.md and the Google Doc "Shin Full Walkthrough" (docs/decisions.md, "One list of current rulings outranks every other file").
To change an entry: rewrite it here, move the old text to docs/decisions.md, then run node scripts/checks.mjs.
Process rows (git, commits, claiming, lanes, hooks, comms channel) live in HOW-ITS-BUILT.md, not here; one entry per live ruling below.
## What everything is built toward
### Security, reliability and the law come first
No security vulnerability, no server crash and no legal problem, ahead of every other aim including
the one below. An open one is worked on before any feature, coverage or polish, and nothing ships
that is known to add one. Absolute, by his word. A check that guards one of the three is not done
until it has been seen to fail. · 2026-12-02 · *"from now on, the prorities for pexi change. we need
to add security and reliablility to some of the things that are the most important thing for this
app. no matter what, we cannot have security vunrabilities, server crashes, legal issues etc. NO
MATTER WHAT"*
Retired wording: none
Governs: the order of all Pexi work; what may ship
### Barcodes with price ranges for as many US and Canadian items as possible
This is the central source of truth for what gets built, after the ruling above. The goal is barcodes with prices for as
many items as possible in the United States and Canada, so that Pexi knows the price range of each
item. The worst outcome is a shopper getting no result; the second worst is a bad result (a wrong
product, a wrong size or a misleading range). Work is ranked by how much it reduces those two,
measured per market: the share of scans that get no result, and the share whose range is wrong
against a known real price. Anything that moves neither number waits, unless the ruling above needs it. · 2026-11-22 · *"we need to
get barcodes with prices for as many items as possible in the u.s. and canada. we need to be able to
know the range of the price for each item. the worst thing we can do i to give the user no result
and the second worse thing we can do is to give the user a bad result. this should be the central
source of truth for the things we are building"*
Retired wording: none
Governs: every price, catalogue and scan build; the per-market no-result and bad-result numbers
## Scanning and Gemini
### Catalogue first; Claude, with no web search, is the capped price-range fallback
Shin names a product from its own catalogue: a barcode by lookup; anything else from the words on it
("One press answers anything with words on it"), never from a list to pick from; manual entry
only after every fallback in "A scan never ends with no result" has failed. The price range comes from Shin's own data by math: the product's own
prices, else a prediction from every data point Shin holds (see "How Shin predicts a price it has
not seen" and "The price answer must tell the shopper whether the price is good"). Whenever the
catalogue cannot answer (a known product with no Shin price, a typed name that matches nothing, a
barcode nothing knows once it has been named by the live Open Food Facts lookup, Claude's reading of
the pack, or the shopper), the cheapest Claude model is asked for a
typical price range from its own knowledge, with no web search, capped per month, to save credits,
and every answer is saved as data, as an estimate kept apart from observed prices (the reference
requirements, 2026-10-01) (2026-09-30: *"Claude(the cheapest possible) is called if our
catalogue cannot answer"*). **Claude never does a web search**, in any call Shin makes to it, for
any feature: no search tool is ever offered to it (2026-09-30: *"claude never does a web search"*).
These cases are fixable, never a reason to drop an answer; when Claude cannot tell what the item is, no range is drawn ("A price range is about the item, or it is not shown"). **The answer is always a price range
estimated for this item from the data Shin has, never a single store's price** (2026-09-30: *"the
app returns a price range. it takes the data it has and it returns a range that is estimated for
this item"*). **No
answer a shopper sees comes from Gemini, in any form:** not identity, not a price, not a range, not
reviews, not a stored earlier Gemini answer. The one exception: a range Gemini Pro seeded offline
for a category with no prices, labelled low confidence (2026-10-02: *"gemini pro will be used to
seed empty categories"*). Every new feature is planned without Gemini. The
setting is on for testers from 2026-09-28 (`SHIN_CATALOGUE_FIRST`, on by default in code; only an
explicit 0/off/false returns the old Gemini path). Until the Claude range ask is built, an item
with no Shin price shows its name and no range. · 2026-09-28 · Jamin: *"We are not using gemini at all for the client side answers"*, *"switch on the setting to allow testers to see it"* · 2026-09-28 · Jamin: *"this is probably the 10th time saying this, we are not using gemini, we are using claude for a typical range without having it search the web, this way we save a lot of credits"* · 2026-09-27 · Jamin: *"why do you still think we use gemini, even after all the work done yesturday"* (09-26: *"there seems to be a communication problem, why are you still thinking about gemini"*); Aurik: *"THAT IS THE PLAN WE WILL FOLLOW, WE ARE SHIFTING SHIN AND THAT IS THE MOST RECENT PLAN"* · log: docs/decisions.md#Catalogue first, Gemini a capped fallback
Retired wording: `no catalogue-first free path`, `The server calls Gemini for identity`, `Gemini is still called on every scan`, `catalogue-pick identify pipeline is retired`, `Gemini is only a monthly-capped`, `Gemini range ask capped to 0`, `Gemini is asked only for a typical range`
Governs: SHIN_CATALOGUE_FIRST, app/src/catalogue-first.ts, app/server.ts (/api/identify, /api/identify/photo, /api/price), app/test/catalogue-first-route.test.ts
### A scan never ends with no result
Pexi says it has no answer only after everything it can try has been tried: when it cannot name a scanned
item itself, it asks Claude before it ever shows "not found". Some presses still end with no answer, and those
are planned for ("What people expect of Pexi matches what it does, and a press with no answer is planned for"). A barcode the catalogue does not hold goes, in order, to (1) a live Open
Food Facts lookup by barcode, identity only, free; (2) when that finds nothing, the camera frame
of the item, sent to the cheapest Claude model to read the name, brand and size off the pack
(Claude never searches the web, and its name is labelled as Claude's reading); then the named
item takes the ordinary price ladder. **Step (2) is a developer-only setting** (2026-10-10:
*"sending picture to claude is a developer only setting"*): off for every shopper, on only for a
developer who switches it on in the Developer row, and the server refuses the pack read for anyone
else, so a shopper's scan of a barcode that neither the catalogue nor Open Food Facts knows goes
on, in the same press, to the words on the package ("One press answers anything with words on it"), and to
typing the name only when nothing on it can be read. Every change to this system counts as done only with tests that fail loudly
and an end-to-end run through the Pexi app (2026-10-10: *"write tests that fail loudly, adn test
this system end to end with the pexi app after you are done to confirm it works"*). A barcode reading that fails its check digit is a misread,
not a missing product: the camera keeps scanning for a good reading instead of saying "not
found". Typing the name stays as the last step only after every one of these has been tried and
failed, and that failure is logged loudly with its reason. This narrows "Barcode plumbing: digits
only" for this one case: the frame goes to Claude, never to Gemini, and only after the catalogue
and the live lookup both miss. · 2026-10-10 · Jamin: *"i scanned a pack of oreos and i didn't get
any result. This is a huge problem. There should never be somethig with no result. Not only did
it not identify it didn't ask claude either."*, then *"build all three, write tests that fail
loudly"* · log: docs/decisions.md#A scan never ends with no result
Retired wording: `a barcode nothing knows asks the shopper for the name first`
Governs: app/server.ts (/api/identify), app/src/catalogue-first.ts, app/src/open-food-facts.ts, identify/src/, app/public/js/screens/camera.js
### Pexi uses Gemini for nothing, and photo scanning is not a shipped feature
No part of Pexi calls Gemini: no shopper answer, no identification, no price, no review, no
offline seeding, no test against the live product. Scanning by photo (photo identification,
`FLAGS.photoId`, `/api/identify/photo`) is not a shipped feature and stays off in every build that
goes to a store or a tester; `SHIN_GEMINI_TIER` stays unset. The Gemini code still in the tree is
dead code to remove, never a path to switch back on. Where an entry below still mentions Gemini
("Barcode plumbing", "Verifying Gemini never means calling it twice", "Caching and cancellation",
"Founder's words outrank..."), its Gemini half is retired by this entry and the rest stands. The
pack read on a total miss stays Claude's, developer-only ("A scan never ends with no result").
Replaces "Gemini switch and call architecture", "Default Gemini model is gemini-3.8-flash",
"Gemini's Grounded Results carry real contract limits", "Parked and open Gemini questions" and
"Reviews: Gemini's reviews ship" (all kept verbatim in docs/decisions.md). · 2026-11-07 ·
*"the scanning by photo should not be a shipped feature. We are not using gemini for anything"*
· log: docs/decisions.md#Pexi uses Gemini for nothing, and photo scanning does not ship
Retired wording: `Claude for product identification`, `two Gemini calls per scan`, `gemini-2.5-flash as the flat default`, `Gemini 2.5 by default`, `SHIN_GEMINI_MODEL=gemini-2.5-flash`, `default decided only by an offline test`
Governs: app/public/js/flags.js (photoId false), app/server.ts (/api/identify/photo)
### Pexi 1.0 launches without reviews, and Gemini's stored offers and reviews are deleted
Reviews (other sites' star ratings and summaries under the price) came only from Gemini, so 1.0
ships with no reviews section in any answer: the own-data answer already sends an empty list and
the screen shows nothing. Adding reviews later needs a source Pexi is licensed to show. The offers
and reviews Gemini returned and the server kept (`user_offer`, `user_review`, source
`gemini_scan`) are backed up and then deleted. · 2026-11-07 · asked "launch without them? I
recommend yes" and "back them up, then delete them? I recommend yes": *"1. yes 2. yes"*
· log: docs/launch-gaps-2026-11-06.md item 1b
Retired wording: none
Governs: app/public/js/grounded.js (reviews list), catalogue/src/user-catalogue.ts (user_offer, user_review)
### Pexi 1.0 is an iPhone app, not an iPad app
The iOS build targets iPhone only (device family 1), so the App Store asks for no iPad screenshots
and iPads run the iPhone app in Apple's iPhone mode. Why: the app draws a framed phone on black on
any screen 520 or more wide (app/public/css/shell.css), which every iPad saw on build 5. An iPad
layout would be Aurik's work and is not planned. · 2026-11-09 · offered iPhone-only build 6 or an
iPad layout by Aurik: *"go ahead with the two decisions"* · log: docs/launch-gaps-2026-11-06.md item 12
Retired wording: none
Governs: native/ios/App/App.xcodeproj/project.pbxproj (TARGETED_DEVICE_FAMILY), app/test/paywall-review.test.mjs, App Store Connect iPad screenshots

### Pexi is for all ages: the App Store rating and the app itself
Pexi's content is rated for all ages on the App Store (the lowest tier, 4+): every content
question is answered None, alcohol included, since a price list naming a drink is not a reference
to drinking, and no override raises it. The app is for all ages too: no 18+ requirement in the
Terms of Use, the Privacy Policy, the store description or the first screen, whose agreement line
asks only for the Terms and Privacy Policy. A minor uses Pexi with a parent's or guardian's
permission (Terms section 2). Replaces "Age gate is a Terms-of-Service checkbox" (kept verbatim in
docs/decisions.md). · 2026-11-07 · asked whether to set the age rating to 18+: *"don't say 18+, it
should be good for all ages"* · 2026-11-08, asked whether the terms keep 18+: *"the app should be
all ages"* · 2026-11-16, after Aurik asked for the 18+ checkbox back (launch gaps 9c): *"this app
is for all ages"* · log: docs/decisions.md#Pexi is for all ages
Retired wording: `I am 18 or older and I agree`, `You must be 18 or older`
Governs: App Store Connect age rating, docs/store/listing.md, docs/store/terms*.html, docs/store/privacy*.html, app/public/js/ui-strings.js (agree_terms_line), app/public/js/screens/agree.js
### Barcode plumbing: digits only, through Shin's server
A barcode scan sends Gemini only the digits, never the image or a full photo (the frame is taken
only when photo identification and photo consent are both on, which is never under tester-launch
settings). The digits do go through Shin's server after all, since a phone cannot hold the Gemini
key safely: this reverses the 2026-09-16/17 line that the barcode would bypass the server; the
server also runs a zero-padded retry against cache and Open Food Facts before ever calling Gemini,
so exactly one canonical digit string reaches the model. One exception, 2026-10-10: when the
catalogue and the live Open Food Facts lookup both miss, for a developer who switched it on (developer-only, 2026-10-10), the camera frame goes to the cheapest
Claude model (never Gemini) to read the name off the pack, whatever the photo-identification
switch says; photo consent still decides only whether that frame is kept on disk ("A scan never
ends with no result"). · 2026-09-23 · *"Fix the barcode full photo"* · 2026-10-10 · *"build all three"* · log: docs/decisions.md#A barcode scan sends no photo
Retired wording: `barcode will not be sent to shins servers as of now`
Governs: app/server.ts, identify/src/providers/gemini-scan.ts
### Verifying Gemini never means calling it twice
A single ungrounded AI read is never trusted by calling the model again; agreement is checked by
scanning multiple camera frames instead. Shin's own price range is computed by math from its own
data (catalogue-first ruling above). A hidden background check may recompute Gemini's math, and a mismatch
marks that scan (image/digits plus the exact prompt) for later review, never shown to the user; a
page-fetch verifier extends the same idea: it fetches only an allowlisted host, only a URL the
grounded search itself returned, and records agreement or mismatch without changing what the user
sees. No new mechanism second-guesses a model's answer for the shopper; effort goes to getting
answers right (Jamin 2026-09-20). Faults in Shin's own code and data are a different thing and
fail loudly ("Errors never go unnoticed", 2026-10-08). · 2026-09-19, 2026-09-20 · *"there can be measures in place but definitely not calling the ai a second time"*; *"You keep trying to put things in place that find out if the answer is wrong. To me, thats not important at all and to the user, that provides them no value. We need to figure out how to GET more accurate answers"* · log: docs/decisions.md#Nine rulings so the competitor-survey build could start (item 3)
Retired wording: none
Governs: app/server.ts (checkMath), allowlist config, to fill
### Caching and cancellation
A cached Gemini answer is Gemini's own answer, not Shin's price: identity caches with no expiry,
price caches six hours with a background refresh past one hour, and a recalled price always
carries the timestamp of the call that actually produced it. Grounding is skipped only when the
whole answer came from cache or the scan has no searchable identity at all, never because of
Shin's own catalogue. A scene change may cancel a request before it is sent, but never hides an
answer once the one permitted call has been spent. · 2026-09-21 · log: docs/decisions.md#Nine rulings so the competitor-survey build could start (item 1 addendum, pinned 2026-09-21)
Retired wording: `0.68 US cents a call`
Governs: cache key = barcode + market + currency, SHIN_REPEAT_CACHE, app/test/repeat-cache.test.ts
### Founder's words outrank the system and any provider's terms
Claude's role inside Shin is the catalogue-first price-range fallback, on the cheapest Claude model,
and Claude never does a web search in any call (2026-09-28 and 2026-09-30, reversing the 2026-09-17 exclusion of Claude); nothing holds higher precedence than the
founder's words, not the system's own machinery and not Gemini's terms: breaking a term should
never crash the system, and legal issues with Gemini are marked as an issue, never used to block a
feature from functioning. Left open and unresolved: Jamin flagged that Claude's own research on
what Gemini's Grounded Results terms forbid (reinterpretation, tone change, training, cataloguing)
contradicts Gemini's own published research on what is actually allowed; nobody has re-checked
this against the terms' real wording. · 2026-09-17 · *"nothing should hold higher precedency than the words of the founder"* · log: docs/walkthrough/jamin-notes-2026-09-17.md#notes-typed-into-the-tabs
Retired wording: `Claude fallback behind Gemini`, `Claude is never used inside Shin`
Governs: to fill (see his-call.md item 1)
### LLM prompting efficiency and research approach
Reviews and descriptions are fetched in the same call as the product/price lookup, not a separate
step. A pipeline design must explicitly address how the model is prompted and how to produce
results efficiently (call cost, context reuse) as a required piece, never a gap left implicit.
Combining multiple LLMs (Grok alongside Claude, raised 2026-09-11 to cut cost) no longer applies:
Claude is now the price-range fallback, with no web search (catalogue-first ruling, 2026-09-28). Open research
questions here (prompting strategy, catalogue coverage) are tracked as living, adapting as data
comes in, rather than answered once upfront; asked how he'd build such a plan, the answer is the
approach for building it, not the plan's contents. Beta-readiness testing waits on already-
identified gaps (catalogue/price coverage, prompting strategy) being fixed first, never run against
a product already known to be incomplete there. · 2026-09-11 · *"Can we use multiple llms like grok and claude together since grok is cheaper? How can we prompt to ensure efficiency with credit and effective answers"* (*"i'm not asking you to build a plan, i want you to figure out how to build the plan"*; *"there a many things you should be doing before these. These are mostly tests on a product we know isn't ready"*) · 2026-09-12: *"reviews should be gathered alongside the api call"* · log: to fill
Retired wording: none
Governs: to fill
### Explaining how Shin works: the docs are the source, not the code
When he asks how Shin works, what the plan is, or what a shopper will see, answer from the current
documentation (RULINGS.md, NOW.md, QUEUE.md, docs/decisions.md, the latest comms messages). Do not
send agents through the app code to answer it. · 2026-09-28 · *"it shouldn't have to go through code, you can just look at the current documentation"* · *"you just need to give me a high level rundown"*
Retired wording: none
Governs: to fill
## Prices and verdicts
### A scanned barcode answers with Shin's own prices too
YES. A barcode scan's offers list now includes Shin's own collected prices, each marked as Shin's
own data, untrusted, dated. Since 2026-09-28 the catalogue-first setting is on and no Gemini call
is made on a barcode scan; the old Gemini call returns only with SHIN_CATALOGUE_FIRST=0.
This reverses the 2026-09-15 rule that the price answer never comes from Shin's own price
database, price engine or lookups, and the 2026-09-14 rule that Shin's own prices are not shown
anywhere. Typed-name search (not barcode) still only searches Shin's own catalogue; when the item is
known and its price is not, it answers with the predicted range (2026-09-28, "How Shin predicts a
price it has not seen"). Enumerated over the
whole price store, not sampled: 17,994 barcode strings, all 17,994 answered, 13,975 distinct trade
items. · 2026-09-26 · *"there seems to be a communication problem, why are you still thinking about gemini"* · log: docs/decisions.md#A scanned barcode answers with Shin's own prices too, not Gemini's alone
Retired wording: `THE PRICE SHOULD NOT COME FROM US`, `no price from Shin's own data`, `Shin's own prices are not shown anywhere`
Governs: SHIN_BARCODE_OWN_PRICES, app/test/barcode-own-prices-route.test.ts
### Always answer, never refuse for wasting time
The answer is about the item: a made-up range is not one ("A price range is about the item, or it is not shown").
An unchecked response beats telling the user the app doesn't know after a wait; confidence carries
the doubt instead. This reverses an earlier Claude-authored, non-human "a wrong verdict is worse
than no verdict" line. For a known name-brand item Shin has no price data on, the estimate is that
brand's average category markup, not a refusal. A specific paywall pitch he floated the same week
("pro identifies 99% of items... average $1,000/year saved") is not adopted as written: it collides
with the unmeasured-claims ban below (No savings claim ships until it is measured), which is the
one that actually shipped. · 2026-09-15 · *"Having a repsonse that is not checked is infinitly better than having the user scan something, wait 10 seconds, only to get told the app doesn't know, because that will make the user just uninstall the app"* · log: docs/jamin-gemini-rules.md#the-rules-in-jamins-words-from-2026-09-15 · 2026-09-06: *"If its a name brand that we don't have info on, we can take the average mark up for name brands and apply it to the product... on average, our pro model can correctlly identify 99% of items and find their exact price, store, your nearest good deal, ratings. On average, our pro users save 1000 dollars a year."*
Retired wording: `a wrong verdict is worse than no verdict`
Governs: to fill
### How Shin predicts a price it has not seen
Priority now is a product that always gives an answer; accuracy is deferred, not ignored. The
entire catalogue is split into categories, subcategories and deeper, split as the assistant designs;
each category is a set of items with a similar price range ("vary" and "range" mean the same here,
his word 2026-10-01): a group whose price range is narrow (apples, oranges) stays whole, one whose
range is wide (wine) is split further. Priced products inform unpriced ones, including known relationships (one product
typically costing so much less than another). Ranges narrow as price coverage grows, and one that is not
about the item is never shown ("A price range is about the item, or it is not shown"). Every Claude answer a shopper's scan produces is saved to improve the server
data, as an estimate kept apart from observed prices (the reference requirements, 2026-10-01). Each
data source carries its own confidence level, set by the assistant as a starting guess and replaced
by its measured accuracy; shopper reports are weighted by how well they check out and count in a
range only once an independent source agrees (the reference requirements, 2026-10-01).
Machine-learning and neural-network prediction are considered, and used only after beating the
simpler method on a held-out test. Seeding may use
Jamin's Gemini Pro subscription offline (not a runtime call in the app): a long list of the items
that most affect others, asked for their price ranges. Sizes are handled by the size system
already designed (every size converted to per 100 g, per 100 ml or each with the original kept;
missing sizes filled from the quantity or the end of the name; category prices scaled to this
product's size), built on rather than replaced, imperfect as it is (2026-09-30: *"We have
previously designed an imperfect system to handle sizes, find it."*). · 2026-09-28 · *"We need to provide a product that at least gives an answer"* · *"a set of products will typically have a set of price variation. An orange or an apple will probably have similar price variation. However, something like wine will have far more price variation"* · *"I have access to gemini pro and unlimited tokens on it, you can very well create a long list of items(important items that affect others) and ask it for the price ranges"* · 2026-10-01 · *"according to my design, the entire catalogue should be split into catagories, where each catagory represents a set of items that have a similar price range"* · *"vary and range mean the same in this context"*
Retired wording: `a group whose prices vary little`
Governs: to fill (price/src/range.ts is the first version)

### The price category requirements are the reference
docs/price-category-requirements-2026-10-01.md is the reference set of requirements for the price
category system: categories, placing items, the range for an item, data intake and growth, customer
data, Claude's answers, accuracy, running limits. Work on that system is held to it. A requirement is
replaced only by one proven better, on the bench or by an outcome, never by preference; the replaced
line goes to docs/decisions.md. The verdict chart follows them: no all-of-Shin median rung. Pages
he browses and saves by hand are not automated copying and are a valid source. · 2026-10-01 · *"record these requirnemtns as reference unless a proven better requirement takes its place"* · 2026-10-02 · *"4. follow the requirments 5. its not automated copying, i'm manually browsing the web pages // you can make the call for the rest of the points"* · log: docs/decisions.md#The price category requirements are the reference (2026-10-01)
Retired wording: none
Governs: docs/price-category-requirements-2026-10-01.md

### Priced store items that match no barcode still train prices
A store price for an item Shin cannot tie to a barcode is never thrown away. It is not added to the
catalogue, since without a barcode it cannot be, but it is kept whole (the capture itself, the full
name, the store and page it came from, the price, sale or regular, the date, the image) and used as
a price data point: the price spread of its category and subcategories, and the prediction models.
Sale prices are kept too, marked as sales. · 2026-09-28 · *"If it doesn't match with anything in the catalog, since the item doesn't come with a barcode, you cannot automatically add it to the catalog. However, what you can do is use it to train the price data. You can use it to train the price variation for subcategories. You can use it to train prediction models. In fact, these are very accurate and valued prices."*
Retired wording: none
Governs: to fill (price/src/range.ts reads no row without a barcode and no sale row today; docs/price-data-design-2026-09-28.md)

### The price answer must tell the shopper whether the price is good
The range a shopper sees is built from every data point Shin holds: store prices, store items with
no barcode, sale prices, shopper reports weighted by how well they check out, from any site and any
category, electronics included. It exists to tell the shopper whether the price in front of them is
a good one or a bad one; an answer that cannot separate the two makes the system useless, however
accurate it is. The words shown follow "The verdict speaks his words against the shopper's own
thresholds" (2026-09-30). · 2026-09-28 · *"How do the price ranges we return to the user get determined from all the data points we have? After all, it is very important to remember what the user actually wants. The user is looking for validation for whether or not a product is a good price or a bad price. And if we are not able to give A valuable answer, then our entire system is useless."* · *"How will you handle future data that comes from other sites? How will you handle electronics?"*
Retired wording: none
Governs: to fill (docs/price-data-design-2026-09-28.md, section 8)

### Everything is an assumption until tested, and a test can be wrong
Nothing about the catalogue, a match, a price or a model is treated as true until a test has checked
it, and a passing test is not proof: the test itself can be wrong. Every test is built so it can
fail: scored on data the thing tested never saw, against an answer key that is itself checked by
hand, with a control it must reject, and a pass mark set before it runs. A test that has never gone
red on a broken version is not yet a test. · 2026-09-28 · *"Especially when building something like a catalog, Everything is an assumption until it is properly tested. Write this down. Just because something is tested doesn't mean it's correct. Because the test itself can be inherently wrong."*
Retired wording: none
Governs: to fill (first use: docs/price-data-design-2026-09-28.md, "How it is tested")

### Errors never go unnoticed: safeguards fail loudly, and the test comes before the fix
From 2026-10-08 on, every error in every Shin system fails loudly, so a fault in its code, data,
scripts, scheduled jobs or checks is seen, never absorbed. An offline job (load, fill, rebuild)
stops or reports the fault with what failed, counts and examples, in a place he actually sees (the
chat reply, the next session's start message), never only in a log file; nothing swallows an error,
retries it quietly, or reports success or a zero count after a step failed. A shopper's answer is
still given ("Always answer"), and the fault is recorded and reported, never swallowed. Code touched
for any reason is brought under this rule then. Before a fix is built, a test is written first that
targets every pain point the fix addresses, and it fails on the code as it stands. · 2026-10-08 ·
*"one critical mistake in these systems is that errors go unoticed. I need you to prepare two
things. First, make sure every system has safeguards in place that fail loudly which is a common
engineering practice. Furthermore, before building, write a test that targets all the pain points
we are addressing"* · 2026-10-08 · *"All errors from now on will have to fail loudly. Its been a
constant problem throughout the projects i've worked on. Things fail and i have no idea"*
Retired wording: none
Governs: to fill (first use: the category system, docs/category-safeguards-2026-10-08.md)

### The verdict speaks his words against the shopper's own thresholds
The zone is named in his words, great, good, reasonable or bad, by where the shopper's price falls
against Shin's estimated typical price for this item and the shopper's own thresholds (defaults, his
2026-09-17 setup numbers: good 20% or more under, great 30% or more under, bad 20% or more over). The
typical price is labelled as Shin's estimate. No "saved" wording and no savings tally (hard rule 2);
legal review before public launch still stands. · 2026-09-14 · *"we ask the user what their range
for a bad, resonable and good price is as an average above or below the price and then we tell the
user based on their preference, this is factrually a bad, resonable or good price"* · 2026-09-17 ·
*"ask them to determine their good, bad, and great price ranges"* · 2026-09-30 · *"you can make any
calls"* (the neutral-code version was Claude's, never his) · log: docs/decisions.md#The price verdict is an animated normal distribution chart, always shown (2026-09-30)
Retired wording: `never Shin's opinion`, `returned as neutral codes`
Governs: identify/src/gauge.ts ban lists, the verdict zones in docs/verdict-distribution-design-2026-09-30.md
### Judge and gauge mechanics
Where a category's own filters leave the comparison set empty, `judge()` still answers off a
single seller with doubt expressed as a confidence number, retiring three refusal reasons; a
zero-width band (one price, or sellers agreeing) compares the asking price directly to that number
rather than nonsensical "low/high end" wording. A product's own price counts as evidence in its
estimated range even when only one store carries it; no count of stores ever keeps it out, and it
is never shown as the answer on its own (2026-09-30: *"A products price should be used even if only
one store carries it"*, then *"the app returns a price range... a range that is estimated for this
item"*). How one store's price enters the range is the price model's job (the price system build
plan, test bench first). The
lone-claim guard (a lone claim or fewer than two offers suppresses the verdict line) now covers only
offers from a web search on the old Gemini path, off since 2026-09-28, never Shin's own store
prices. A price that fails a currency
or plausibility guard is withheld, never replaced with a substitute number: the product, verdict
and reason still show, and the suppression is recorded. Whether median is the right centralization
measure for the gauge is questioned and not decided. · 2026-09-19 · log: docs/decisions.md#D-113 is closed with a guard, and six points come out of it rather than being built
Retired wording: `at the low end`, `at the high end`
Governs: identify/src/gauge.ts (LONE_CLAIM_CEILING, LONE_CLAIM_FLOOR), price/src/range.ts (MIN_OWN_SHOPS)
### What the price line covers
With no asking price, Shin shows a neutral going-rate card instead of refusing. Nearby-cheaper and
dupe features are out of v1 (no verified store-level feed/location; category volume too thin).
Of twelve awkward item kinds specified, only four reach beta (sold by weight, store brands, deals,
member prices); marketplace/US listings and used or resale prices stay off the price line. Background enrichment writes a
later, better answer into its own column with its own timestamp; the value the user was first shown
never changes. More generally, Shin never prints a claim it cannot back with a real feed: no "in
stock", no "cheaper 1.2 km away", nothing beyond what a chain's actual per-store feed supports.
· 2026-09-19 · log: docs/decisions.md#Nine rulings so the competitor-survey build could start (item 7) · 2026-09-05: *"Never print \"in stock\" and never print \"cheaper 1.2 km away\". You do not know either until a chain gives you a real per-store feed."*
Retired wording: `no_asking_price refusal`
Governs: to fill
## Catalogue and data sources
### Price feed sourcing: real feed, official APIs, no evasion
Rows already collected from a seller whose terms bar copying or reuse (ANBL 6,741, Walmart 22) stay out of the live price database; only licence-basis sellers ship (bcldb, openprices), with Kroger the one exception on Jamin's own word (2026-12-27, "Kroger's prices stay on"), decided by Claude on his delegation · 2026-10-10 · Jamin, handing the open calls over: *"you can make these decisiosn"*.
Shin ships a real price feed from day one, never live search for it; sources are chosen for what
users will scan (new products in stores, 2026-09-28), and among those an official API comes before
a blocked direct-retailer fetch. Walmart's crawl dropped search() (robots.txt
disallows /search?*) for the product sitemap (~217,660 SKUs); an unjoined observation keeps the
seller's own barcode to rejoin later. Crawl rate was never measured: the residential address gets
a PerimeterX challenge outlasting 13+ hours idle; rotating addresses/spoofing headers is ruled out,
now doubly so under Copyright Act s.41.1 (circumventing a protection measure). Client-side parsing
(Karma/Honey style) is rejected on the same ground plus store policy. BC's 130,404-container
alcohol registry is parked: at most 5.8% could ever carry a price. Expanding the product-and-price
catalogue by every possible method stays Shin's highest priority, restated 2026-09-11 and
2026-09-26: a product identified without a price is meaningless. Every possible method means the
unconventional ones too, down to reading websites by hand, inside the law line above. This is the
long-run goal, not the immediate build list: MVP mode (09-26, see Catalogue scope) narrows what
gets built right now to what is accessible and actually needed, deferring low-ROI sourcing work
rather than chasing every method at once. ·
2026-09-26 · *"keep searching for EVERYTHING we can possibly do to build up our catalogue. think
crazy, unreasonable things, i need you to think outside of the box, even to the point of manually
reading through websites. Think really really outside the box"* · 2026-09-13 · log: docs/decisions.md#Never circumvent a bot block, and now for a second reason · 2026-09-11: *"Expand our product catalogue by finidng all possible methods to gain more infomation(product and price catalogue come hand in hand, knowing the product without the price is meaningless)"* · 2026-09-26: *"we need more items in the catalogue"*
Retired wording: `roughly ten minutes lockout`, `search() in walmart.ts`, `categories chosen for official APIs`
Governs: price/src/walmart-sitemap.ts (discoverSkus, --indexes)
### Project Hammer prices are imported
Project Hammer's grocery prices (jacobfilipp.com/hammer: Loblaws, No Frills, Metro, Walmart,
Save-On-Foods, Sobeys, Voila, T&T, Galleria; one Toronto neighbourhood, refreshed by its
publisher) are loaded into the live price database as seller `hammer`, the latest price per
barcoded product, with the regular price kept beside a sale price. This source is the exception,
on his word, to the entry above that keeps rows from sellers whose terms bar reuse out of the
live database. Claude does not raise the legal side of this source again. · 2026-11-07 · asked
whether any site could be crawled for prices: *"scrap the data from project hammer, you are
overstepping by talking about the legal issues here"* · log: docs/launch-gaps-2026-11-06.md
Retired wording: none
Governs: price/src/hammer.ts, app/src/attribution.ts (Project Hammer entry)

### Statistics Canada averages price a staple before Claude is asked
Statistics Canada's monthly average retail prices (table 18-10-0245-01, 110 products, by
province) are a rung of the verdict ladder after Pexi's own data and before the paid Claude ask.
The average is multiplied by a shelf factor measured on Project Hammer's regular prices (StatCan
averages what shoppers paid, sales included), one for standard versions and one for premium
versions (organic, free-run, omega and the like), scaled to the item's size, with the measured
spread. An item with no size assumes the product's own size, with the wider spread measured for
that, only when it is a plainly named fresh item or its category agrees and only one product
matches. It runs only for a client that sends `knows=national_average`, so a build without its
label gets the ladder as before. · 2026-11-08 · told StatCan was downloaded and held until
Hammer was measured: *"wire in statistics canada"*; offered standard-only factors and assumed
sizes after the live check put 18 eggs at $10.66: *"both"* · log: docs/launch-gaps-2026-11-06.md item 35
Retired wording: none
Governs: price/src/statcan.ts, price/statcan-averages.json, price/src/estimate.ts (national_average), app/server.ts (knows), app/src/attribution.ts (Statistics Canada entry)

### Who owns what: Aurik the app the shopper sees, Jamin the backend; Claude assigns every issue
Every issue that comes up is owned by exactly one of the two, and Claude decides which, without
asking. **Aurik:** the paywall and the purchase flow (RevenueCat in the app, restore, the Plus
screens and their copy), every screen and interface bug, frontend code (`app/public/`), the
native app (`native/`: camera, torch, plugins, the in-app security policy tag, crashes on a
phone), and what can only be checked by eye on a phone (store screenshots included). **Jamin
(worked by his Claude sessions):** the server (`app/server.ts`, `app/src/`), the catalogue,
prices and every database, the Mac (deploys, settings and keys, backups, power), the accounts
and the store listing (App Store Connect, RevenueCat dashboard, Apple agreements), the hosted
legal pages and the legal review, building and uploading the app, and the submission itself.
An issue that spans both is split at the line between the phone and the server, each half
owned; Claude names both halves. Supersedes the 2026-09-26 heart-marked task-list split
(docs/decisions.md). · 2026-11-06 · *"aurik is responsible for the paywall stuff, and things like
interface bugs, frontend issues etc. I'm going to be reposnsible for the backend stuff ... all
issues that come up, should be split between either me or aurik which you decide"*
Retired wording: `the ones with a heart under them are Aurik's to work`
Governs: docs/launch-gaps-2026-11-06.md (Owner per item), comms/claims/, DEFECTS.md and QUEUE.md owners
### Catalogue-expansion plan: Claude owns all of it, Aurik's share included
The catalogue-expansion plan's pieces that were assigned to Aurik are Claude's to do; the open
calls inside that plan (then: deleting the 16 junk products, who does Aurik's eight pieces, and
merging the 12- and 13-digit spellings of one barcode) are Claude's to decide and state, not to
wait on. · 2026-09-26 · Jamin · *"for the three things, i give you permission to do what you think
is right. For the things assigned to aurik, just take over them"*
Retired wording: none
Governs: the catalogue-expansion plan, QUEUE.md catalogue bands
### Product identity and catalogue matching
Shin's own catalogue names the product (catalogue-first ruling above). Aurik earlier accepted a
live-vs-imported distinction, not yet built: imported Open Food Facts answers first, a live OFF
call is only the fallback, and the answer records which was used (open: snapshot staleness). A
matched scan attaches at the closest of two stored quantities, converting units but keeping the
original; user data is never fully trusted; an unknown product becomes a new grouped entry, stored
per store branch. Substitutes draw on leaf category, one step to parent if empty, never
grandparent, labelled when looser. Alternatives split validation (a farm price can still
validate) from genuine switching (rejected); tech items are never compared by weight. Produce
stays refused, promoted once two independent shopper reports clear the existing thresholds.
Furniture is a named, unresolved coverage gap raised alongside tech and produce, both answered
above. The category tag is stored lower-cased on match. A store is never counted as its own price
competitor. · 2026-09-21 · log: docs/decisions.md#Nine rulings so the competitor-survey build could start (item 5 addendum, Aurik's answer 2026-09-21) · 2026-09-03: *"why does it not work for new tech, furniture and fresh produce"* · 2026-09-05: *"Lower-case the category tag on match"* · 2026-09-11: *"A store is never counted as its own competitor"*
Retired wording: `farm/used price can still validate`
Governs: catalogue/, product.ring field (leaf/parent)
### Catalogue scope: in, out, and parked
MVP mode (09-26): build only what is accessible and actually needed right now; skip low-ROI
items and defer them for later rather than build everything possible up front. This is the
general rule the parked items below are instances of, not a one-off call on the BC registry
alone.
The rule: country-in-Canada is a column on the product row, never a load-time filter, and
anything that needs only Canadian products filters at read time (the phone's downloadable pack is
built from sold_in_canada = 1). One loader breaks it and that stays, for now: the Canadian food
loader keeps only rows tagged en:canada (122,158 of 4,759,011), so the other 4,636,853 food
products from outside Canada are NOT in the catalogue; loading them is parked (8 GB, 2026-09-26,
docs/decisions.md#The four and a half million food products from outside Canada stay out, for now). The fuzzy vector-search embedding pass
stays parked at 718,662 of 5,182,591 products; word search already covers all products by name.
Shin finds the price of anything, not only groceries: food, furniture, tech and more (Jamin
2026-09-03 *"we are not only scanning food but also furniture, tech and much more"*, 09-06 *"its a
search and find the price of anything app"*, 09-11 *"don't forget that we don't just focus on
groceries"*; 12-25, asked whether typed search should find groceries only, he chose "Keep everything"). Shin does not scan used goods: new products only, so used and resale prices, sold
listings and marketplace listings are out of scope, not parked (2026-09-28 *"we are not going to be
scanning used goods"*). Books, music and Discogs records are parked for the MVP as low return for now (09-26
*"we will take whats accessible and leave the low roi items for later"*), not because of scope;
they come back the first time the miss log records an ISBN or music barcode. Shin is global from the
start, not Canada-only: same-country products compare, cross-country generally does not, except
provinces that differ sharply or EU-like regions, the Gemini prompting for this still needs design.
Shin is a phone app: no architecture decision assumes multi-gigabyte on-device data is feasible
(the reason behind the 8 GB and embedding parks above). · 2026-09-26 · log: docs/decisions.md#Country is a column in the catalogue, not a filter applied while loading · 2026-09-05: *"consider that this is a phone app and having multiple gbs of data is impossible"*
Retired wording: `grocery/shelf-price scanner`, `grocery and shelf-price scanner`
Governs: sold_in_canada column, embedder coverage
### Attribution, provenance and correction data
Allergen comparisons stay two-state (the source can't say "checked and clean"); allergens print,
never filter. A price row may name the shop it was seen in plus a date, joined by barcode and a
store name: this is provenance, not the nearby-cheaper feature. Open Prices' contributor handle is
deliberately not stored; ODbL attribution names the source databases, frozen in attribution.ts, not
assembled from live data. eBay's Browse API gives no answer: Shin does not scan used goods
(2026-09-28). A price a person types into the correction
screen enters the next verdict's comparison set; one person/shop/product/day overwrites rather than
duplicates, a shop name is required, sale-price is a separate opt-in flag. Best Buy's API key is
likewise a live seller-price source, not catalogue data. An invented "in stock" flag and inaccurate
allergen wording are hard-rule problems (fabricated evidence), fixed on sight, never deferred behind
another feature. · 2026-09-05 · log: docs/decisions.md#A price somebody types in is a price, and it reaches the next verdict · 2026-09-05: *"Best Buy and eBay keys are free, but those are not catalogues. They return live prices, so they belong with the other sellers, not in the product table."*; *"Fix the invented stock flag and the allergen wording. Both are hard-rule problems that exist now and neither waits on this feature."*
Retired wording: `gate keyed on openprices denylist`, `collected, applied to nothing yet`, `answers only for used/tech`
Governs: app/src/attribution.ts
## Money and plans
### Scans are not metered in v1
A metering switch exists but defaults off, with a refusal never spending a scan at any setting.
Nothing would ever earn a scan back until a contributed price is confirmed by a second independent
observation; the old "no fabricated price data" hard rule and its accuracy-first priority (both
Claude-authored, not his) were retired on his word, but the underlying reasoning, no mechanic pays
for a reported price because that pays for noise or for inventing good prices, still stands on its
own. · 2026-09-06 · log: docs/decisions.md#No v1 mechanic pays for a reported price
Retired wording: `no fabricated price data hard rule`, `accuracy-first priority rule`
Governs: to fill
### Reward mechanics: five in, four killed
The v1 reward set is five things (unrewarded thumbs, attitude picker/share card as identity,
watched item as stake, a weekly line from the user's own record, record-only "Shin was right"),
all pay in acknowledgement, never a scarce resource. Streak, leaderboard, badges and collection
completion are killed: each pays for more scanning and is gamed by re-scanning a cupboard. Draws,
sweepstakes and cash bounties are out on the data argument (whatever an entry is priced against
gets manufactured) before any legal question. The home-screen widget and co-watch wait on a
re-queryable per-item price source, not a design decision. · 2026-09-03 · log: docs/decisions.md#Volume mechanics are killed: streak, leaderboard, badges, collection completion
Retired wording (single words, too common to search): streak, leaderboard, badges, collection completion
Governs: to fill
### No savings claim ships until it is measured
The "$1,000 a year" figure was never measured and mirrors a published forecast: measure first or
say nothing, per Competition Act s.74.01(1)(b). A "Shin saved you $X" tally is not shipped in v1;
its only honest future form is a spread between asking price and the lowest comparable Shin held,
counted only over certain/fairly-sure scans, never using the word "saved". · 2026-09-03 · log: docs/decisions.md#The saved-money tally is not shipped, and its only honest form is a spread
Not covered: the Plus screen's "Save N% with yearly vs. 12 monthly payments", which compares our own two store prices,
worked out on the phone from the store's figures, rounded down, hidden when either is missing or the currencies differ. · 2026-12-21 · PC (pexi-lessons): *"Yearly against twelve monthly payments of our own plan is a true comparison of our own prices and sells the plan: put the kit's line back"*
Retired wording: `Shin saved you $412`, `Pays for Itself, With one good find`, `$1,000 a year`
Governs: to fill
### Shin Plus pricing and free scans
CA$3.99/month, CA$29.99/year, set in each store's own product config, not the app. Barcode scans:
10 a week free, 100 a week with Pexi Plus, rolling 7 days (`SHIN_FREE_SCANS_PER_WEEK=10`,
`SHIN_PLUS_SCANS_PER_WEEK=100`); a package or price tag read by the camera that gets an answer is one
of those scans (2026-12-26), and putting its name right is free; typed searches are free and uncounted. Both switch on only once a
test purchase works end to end, so no tester hits the wall against a subscribe button that can't
yet take a purchase. The free limit was found on early (2026-11-17); on 2026-11-21 Jamin chose to
switch it off again until a test purchase works (Aurik's question of 2026-11-18). The paywall no longer
advertises that typing is free; typing stays free and uncounted. · 2026-11-21 · Jamin, on the launch
review's recommended options: *"do all the recommended"* · 2026-11-05 · *"turn on 10 scans per week for free and 100 scans per week for
pro"* (replaces 5 a week for the beta, 3 at public launch, Plus unlimited, which Claude set
2026-09-23 under *"For now, you decide the most reasonable for price and free scans"*) · log:
docs/decisions.md#Free 10 scans a week, Plus 100
Retired wording: `assuming a scan cost 0.6 cents`, `SHIN_FREE_SCANS_PER_WEEK=5`
Governs: SHIN_FREE_SCANS_PER_WEEK, app/public/js/plus-config.js
### Model spend cap
Model calls (Gemini in the running beta, Claude as the catalogue-first price-range fallback) stay
under a daily and a hard dollar cap. The 2026-09-18 acceptance of roughly 5.6 cents on every scan
is superseded: the catalogue now answers first and Claude, with no web search, is the monthly-capped
fallback (catalogue-first ruling, 2026-09-28). Shin is never designed to lose money every month: a cost model
that runs negative is a red flag, answered by researching every way to cut it (one search per
query, a free database first, what to charge, how many scans to give, other model providers),
not by accepting it. The Claude price-range fallback runs on Claude Haiku 5.5 (`claude-haiku-5-5`, about a
tenth of Haiku 4.5's price) with a monthly cap of 10,000 asks, plus per-address and per-device daily caps so
one person cannot use up the month. · 2026-11-21 · Jamin, on the launch review's recommended options: *"do all
the recommended"* · 2026-09-22 · Jamin · *"this pricing model is a huge red flag for us. With
this model we will be in the negatives every month. I want you to research all possible avenues
these are some but not limited to these examples: how do we fine tune grounding with google search
to only search once per query, how can we reduce costs in other ways by first searching a free
database, how much can we charge, how many scans should we provide, is claude also an option etc"*
· 2026-09-18, revised 2026-09-27 · *"go with the defaults for all four."* · log: docs/jamin-gemini-rules.md#walkthrough-rulings-2026-09-1617-his-notes-and-comments-on-the-google-doc-walkthrough
Retired wording: none
Governs: SHIN_PHOTO_DAILY_CAP_CAD, SHIN_PHOTO_HARD_CAP_CAD, SHIN_SPEND_CAP_STORE_PATH, identify/src/cap.ts
## Privacy, recording and consent
### One Terms, Privacy and Data document, accepted once; one optional usage switch
A first launch shows one document (Terms of Use, Privacy Policy, what Pexi records, the Claude line,
data sources and licences) and one button, "Accept and continue"; accepting writes photos yes and
location yes and covers typed searches going to Claude. The only choice is one optional "Help
improve Pexi" switch (usage events), pre-ticked, which can be turned off in Settings any time; the
server keeps no usage event without it (agreement version 5, 7f6f255). Settings keeps one row that
reopens the document read-only. What stays from the 2026-09-14 ruling: a device that never accepted keeps
nothing, only the coarse kilometre-wide cell the phone's own OS permission lets it send is stored,
and the server writes null into the exact-location columns whatever a client sends. Reverses
Aurik's 2026-09-14 "consent off until answered" on Jamin's word. · 2026-11-25 · Jamin: *"Everything that is not part of the functionality of the app will come in one long document at the beginning of the app, only appearing once, where the user clicks accept term and agreements to continue into the app. The user will then not have the option to turn off send data to Claude or other things like that."* · log: docs/decisions.md#One document accepted once replaces the consent switches
Retired wording: `Consent defaults to off until answered`, `photos: true, location: true default`, `exact GPS position stored beside coarse cell`
Governs: app/public/js/legal/document.js, app/src/consent.ts, app/public/js/api.js, exact-location columns
### Location is asked once, and the shelf stream needs photo identification on
A first launch asks for location once, on the permission screen; the consent screen does not ask
it again (it was the same switch shown twice, D-139). The shelf capture sends nothing unless photo
identification AND photo consent are both on, and the Photos switch describes what it actually
governs (D-148). Decided by Jamin's session on his delegation. · 2026-09-28 · Jamin: *"For the two product calls, you make the decision"*
Governs: app/public/js/permissions-panel.js, app/public/js/consent-actions.js, app/public/js/screens/camera.js startShelf
### Record everything the user does
Every request, every Gemini request/response, every screen/tap/answer the phone shows, is
recorded: photo or barcode, typed price, location, store, and the user's own good/bad/great verdict
on their own scale (not Gemini's), so a median can later be computed against it. Anything he
mentioned that is not currently recorded should prompt a review of the data collection system.
· 2026-09-17 · *"Shin should try to save as much data as possible... all user data should be recorded"* · log: docs/walkthrough/jamin-notes-2026-09-17.md#notes-typed-into-the-tabs
Narrowed by Jamin 2026-11-05 (his App Store list, items 2, 7, 8, built 2026-11-06): the shutter log is off unless `SHIN_SHUTTER_LOG=on`; text a person deletes or never sends is not recorded; request logs go at 90 days, usage events at 12 months, and the device id comes off scans, ratings and shopper prices at 24 months. · log: docs/decisions.md#The App Store list narrows what is recorded, and a first screen asks before Claude
Retired wording: none
Governs: SHIN_ACCESS_LOG, SHIN_SHUTTER_LOG, SHIN_SHUTTER_DIR
### Collective user data reduces computation, and the privacy policy names both uses
Shin is designed to use aggregated, collective user data (a setup survey, past shopping history) to
cut the computation a scan needs and to proactively surface an answer before the user has to
search, without hurting the experience. The privacy policy states plainly that all of a user's
scanned data is collected, and that it is used both to train Shin's models and to answer other
users, with a system in place for someone to report an incorrect price. · 2026-09-05 · *"collective user data can be used to heavily reduce the computation required... we should aggresively design systems that provide the user with the answer before they need to search with the llms... our privacy policy must say that we will collect all of a users' scanned data, and all of it will be used to both train our models and also to answer other people"* · log: to fill
Retired wording: none
Governs: to fill
### Zero data retention sought, built assuming refusal
Seek zero-data-retention approval from Google, but build as if it will be refused. · 2026-09-14 · log: docs/decisions.md#Twelve rulings on the Gemini branch, answered together (item 2)
Retired wording: none
Governs: docs/gemini-work-list.md item 10
### Consent wording delegated
The drafted consent wording naming Gemini and the 30-day retention period is delegated to a
session's own reading; it ships unless a later pass finds a problem. · 2026-09-14 · *"you decide"* · log: docs/decisions.md#Twelve rulings on the Gemini branch, answered together (item 7)
Retired wording: none
Governs: to fill
### Continuous shelf-photo data collection: parked
Whether Shin should continuously send cropped photos of everything in view (not just the focused
item) to the server, especially shelf tags showing price/name/product together, is raised as
valuable data, not a decided build item. · 2026-09-17 · *"This is very valuable data"* · log: docs/walkthrough/jamin-notes-2026-09-17.md#comments
Retired wording: none
Governs: to fill
## Legal and name
### Name: Pexi, and the store developer accounts are called Pexi
The name is Pexi, and the App Store and Google Play developer accounts are both named Pexi. Legal
registration is only what those two accounts need (2026-10-02: *"we only need this so that we can
register for the app store and play store"*, *"we need a devloepr account called pexi"*): no
trademark filing for now (CIPO draft 3044038 left unsubmitted, $491.06 first class). Apple shows an
individual's legal name as seller and refuses DBAs and trade names, so "Pexi" on the App Store
needs a corporation named Pexi, a D-U-N-S number, a public website on its own domain and a work
email on that domain (docs/the-store-accounts-packet.md 1a; pexi.com, pexi.app and getpexi.com
are held by others, getpexi.app was free 2026-10-01). Google Play's developer name can differ from
the legal name; a personal account must pass 12 testers for 14 days before public launch, an
organization account does not (packet section 2). Picked 2026-10-02 from a screen of 30 names (notes/name-screen-2026-10-01.md): no live PEXI mark
in Canada or the US in any class. Risks carried knowingly, not cleared: PEXIP (video software, US
classes 9/35/42, one letter longer), PEXIL pending in Canada class 42, pexi.app and pexi.com held
by others, Portuguese "peixe" (fish) not checked by a speaker. Shin (sound shared with Nongshim's
SHIN marks and two live US class 42 marks), Shinn (same sound, plus SHINN pending and SHINNTYPE)
and Roto (live ROTO software marks, an App Store "Roto", Roto-Rooter) are not the name
(notes/trademark-search-*.md). "Shin Ramen" is dead (SHIN RAMYUN, first use 1987). No public use
(handle, posted video) under a name that has not passed this kind of search. · 2026-10-02 · *"we are registering pexi"* · log: docs/decisions.md#The name is Pexi, not Shin
Retired wording (every live mention already says it is dead, so not searched): Shin Ramen
Governs: to fill
### App id com.getpexi.app on both stores; Play account personal; Apple account individual
The permanent bundle id and Android application id is com.getpexi.app, replacing com.useshinapp.shin,
which carried the dropped name. Store display name Pexi (editable). The Google Play developer account
is personal (12 testers for 14 days before public launch). The Apple Developer Program membership is
individual (order W1979673460, placed 2026-10-03, "Enrolment Complete" 2026-10-08), so the App Store
seller shows his legal name until the account is migrated to a Pexi organization. · 2026-10-08 ·
*"com.getpexi.app (Recommended)"*, *"Personal (Recommended)"* · log: none
Every other permanent identifier is named for Pexi too: the subscription product ids are
pexi_plus_monthly and pexi_plus_yearly in App Store Connect, Google Play, RevenueCat and the code.
· 2026-10-09 · *"why is the product id shin"*
Retired wording: `com.useshinapp.shin`, `shin_plus_monthly`, `shin_plus_yearly`
Governs: native/capacitor.config.json appId, Xcode PRODUCT_BUNDLE_IDENTIFIER, Android applicationId, subscription product ids
### Product identification takes a string or GTIN, never an image
Based on Trader Corporation v CarGurus (2017 ONSC 1841, $305,064 in statutory damages for scraping
152,532 photos), infringement there applied exclusively to photographs, not factual listing data
like price. Framing/hotlinking a retailer's image is infringement exactly as copying it. This
governs Cloud Vision Web Detection design and Open Food Facts photo use. · 2026-09-13 · log: docs/decisions.md#Take the string, never the image
Retired wording: none
Governs: to fill
### Legal review before launch, not before build
Legal review of the Gemini branch happens before launch, not before build, and is not skipped.
· 2026-09-14 · log: docs/decisions.md#Twelve rulings on the Gemini branch, answered together (item 6)
Retired wording: none
Governs: to fill
### One agreement opens the app; no free trial at launch
The first screen has one button, "Agree and continue", and nothing in the app opens until it is
pressed. Pressing it agrees to the Terms of Use and the Privacy Policy, to Pexi recording scans and
app use, and to product names going to Anthropic's Claude for price estimates; each of the last two
is named in its own plain line above the button (Apple 5.1.2 explicit permission for an outside AI,
Quebec Law 25 purpose stated), and each can be turned off later on the You screen. Agreement version
2 asks every install once. Pexi Plus has no free trial or introductory offer at launch: the free
weekly scans are the trial (Quebec's free-period notice rule not needed). · 2026-11-22 · Jamin: *"have
everythign we need under one single: 'i agree to all terms and services' and the only way someone
can get into this app is by accepting that"*; trial: "No trial at launch"
Retired wording: `Free for the first 3 days`
Governs: app/public/js/screens/agree.js, app/public/js/ui-strings.js (agree_*), docs/store/privacy*.html, App Store Connect subscription offers
## Design and screens
### V1 verdict screen mechanics
The price verdict is an animated normal distribution chart of this item's estimated prices, with the
shopper's price marked where it falls on it. It ALWAYS gives this answer; the exceptions are an item
Pexi cannot tell anything about ("A price range is about the item, or it is not shown") and a
shopper who has run out of scans (2026-09-30: *"for the price verdict, the app will provide an
animated normal distribution chart and where their product price falls on it. It will ALWAYS provide
the answer(unless the user runs out of scans)"*). The verdict is one Shin face per tier, not a number. The primary action (Save/Watch, tier-keyed)
sits in the peek detent, needing no drag; Correct and Share sit at half detent. There is no refusal
screen: every scan that has a scan left ends in the chart, or in the quickest step that gets one. The primary CTA after a verdict is Save,
not Buy: the primary user is a window shopper, not a buyer. **The top of the verdict is for useful information only** (2026-10-10: *"The second line on that is a line that says pexi is not sure about this price range. This is the most useless info put at the top of the page"*, then *"go ahead"*): no "not fully confident" line under the verdict word. Doubt is drawn (a wider bell, the hollow fill, the plain face); the reason in a few words ("few prices for this item") sits in the half detent beside where the estimate came from. **On the verdict the mascot shows its face only, with no bubble words** (its mood carries the tier: happy, plain, mad); the words only repeated the verdict word or hedged it (decided by Claude on his delegation · 2026-10-10 · Jamin, handing the open calls over: *"you can make these decisiosn"*). **App-wide, the first lines of a screen carry no repeat of what the screen already shows, no hedge, no internal wording and no promise of something not built** (the 2026-10-10 audit of 90 screens; same delegation). This narrows his 2026-09-17 *"put a we are not fully confident in this answer beside its answer"* to that one place. · 2026-09-03 · 2026-10-10 · log: docs/decisions.md#The primary action sits in the verdict's peek detent; docs/decisions.md#The top of the verdict is for useful information only
Retired wording: `every action in the full detent`, `Move back instruction`, `A refusal hands back exactly one action`
Governs: to fill
### Sharing, notifications and attitude
Share exports carry no download link (Wordle's example; a link reads as an ad). The v1 return
trigger is the store visit itself, not a push notification: no price-drop notifications ship, and
the permission is not requested. Shin ships three user-selectable attitudes (Deadpan, Warm, Blunt),
defaulting Deadpan, tripling every string and face variant; attitude changes wording only, never
the number. · 2026-09-03 · log: docs/decisions.md#Shin's attitude is the user's choice, not ours
Retired wording: none
Governs: to fill
### Camera UX: guidance, target size, flash, continuous scan
Camera-first app; every scan with a scan left ends in the answer chart, or the step that gets one, never a refusal (see "V1
verdict screen mechanics", 2026-09-30). Guidance acts first, speaks last: silently fixes
what it can, speaks only on four measured conditions. Barcode reading is continuous, highlighted
every frame like a shift register; Scan sends only digits, except the one frame a catalogue and Open Food Facts miss sends to Claude on a developer's device only ("A scan never ends with no result"). Price-pad keys are at least 44×44 CSS
px, 48-52px on the primary target. The flash is a user setting: auto-on at a slider brightness, or off
with an on-screen too-dark prompt. On automatic, it comes on again every time the light goes low,
including after bright light put it out. Setup asks, before the app opens, whether the flash turns on
by itself; things of that kind are asked there, not found later in Settings. · 2026-09-17 · 2026-12-25
(flash again, asked in setup) · *"if the flash is on because of low light, then theres bright light the
flash turns off, then theres low light, the flash doesn't turn on again. Also, when setting up,
somethings should be asked before we enter the app, for example, if the flash turns on
automatrically."* · log: docs/walkthrough/jamin-notes-2026-09-17.md#notes-typed-into-the-tabs
Retired wording: `Move back instruction`, `The lighting is bad instruction`, `no automatic barcode detection`, `refusal is a designed state`
Governs: to fill
### Nothing on screen leads nowhere, and labels say it in the shopper's words
A button or link is offered only when what it opens works; one that would answer "not available" is
fixed or taken off. A label names what the shopper gets: the Settings row that shows setup again is
"Setup instructions". The phone's light is called "flash" everywhere a shopper reads or hears it,
never "torch" (French: "flash", never "lampe"). · 2026-12-26 · *"why would you offer a demo when it's
no available. why would you offer a button in the settings called: watch the setup again, shouldn't it
be called, sometime like: setup instructions. Why would you called the flashlight, 'torch' through the
ui"* · log: docs/decisions.md#Flash, not torch, and no dead ends: what Jamin's 2026-12-26 words replaced
Retired wording: `The demo scan is not available yet`
Governs: app/public/js (every on-screen string), app/test/flash-wording.test.mjs
### A barcode is scanned only when the shopper taps it
Every barcode the camera can see carries a green outline, continuously, the one being aimed at and
every other one in view. Nothing is scanned and no sheet opens until the shopper taps an outlined
barcode; a detected barcode never opens an answer on its own. · 2026-11-14 · *"when a barcode is
identified, it should continuously show green outline around the barcode as well as all the other
barcodes in its vision and the user has to press on it to actrually scan it. it should never
automatically pop up."* · log: comms/messages/2026-11-14-jamin-to-aurik-screen-problems-from-the-store.md
Retired wording: none
Governs: app/public/js/screens/camera.js (the eye's readings, the scan trigger)
### A price range is never wider than one product's prices across shops
A range that gives the shopper no information is never shown. With own prices from one or two shops,
the spread is how ONE product's price varies between shops (measured on Project Hammer 2026, 14,493
products at 2+ chains: p90 sigmaLog 0.26, 8 in 10 within x0.72 to x1.39 of the centre), never the
category's spread between different products. No range from any source is wider than one product's
p99 across shops (sigmaLog 0.43, x0.58 to x1.73); doubt beyond that is said by the confidence. ·
2026-11-14 · *"pexi should never give such a large price range, this give no valuable information"*
(Big Soup instant noodles, one Walmart price $6.95, drawn $2.35 to $20.70) · log: price/src/estimate.ts SHOP_SPREAD_SIGMA, MAX_SIGMA
Retired wording: none
Governs: price/src/estimate.ts (spread ladder)
### The shopper learns Pexi does not know a product before typing a price
When a scanned barcode is not one Pexi knows, the same press goes on to the words on the package before the
price pad ("One press answers anything with words on it"); only a package with nothing readable on it asks
the shopper for the name. The price is asked only for a product Pexi has named.
The barcode's name preview already answers in about half a second (D-262), so the screen knows
before the pad would open. Reverses docs/decisions.md "Seven calls" item 6 (2026-11-12, the shelf
price still asked first, D-264's order). · 2026-11-14 · *"the user only knows pexi doesn't have a
product after they put in a price"* · log: DEFECTS D-264
Retired wording: none
Governs: app/public/js/screens/camera.js (the scan's order: preview, then pad)
### One press answers anything with words on it
The biggest risk to Pexi is that people point it at everything and get nothing back, so the one button
answers whatever is in front of it: a barcode first; with no barcode, the words on the thing (a package, a
shelf tag, a shoe box, a tool). The phone reads the words, Claude says what the thing is and what it usually
costs in the shopper's country, and Pexi's own prices are used wherever it has them. An answer is one scan.
Rules for it: the words are read once per press and never written into a field while the shopper is typing;
no list of product titles to choose from; the answer says what it took the thing to be, and one tap puts a
wrong name or size right for free; words that do not say what is for sale cost nothing, and the shopper is told which of the
six endings it was and the one next step (docs/decisions.md, "The six ways a press ends"); the picture never leaves the phone, so this is not photo scanning, which stays off ("Pexi uses Gemini
for nothing, and photo scanning is not a shipped feature"); the switch in Settings that keeps words from
Claude covers it. · 2026-12-26 · *"the main problem with pexi is that people will think it can scan
everything and then they will scan a bunch of random things and they will get nothing. i need an innovative
solution to this"* · *"users should have an option to send the text to claude api for the product price and
count as one of their scans. when scanning, the text constantly gets inputted into the input field which
makes it unusable, and then the user gets a multiple choice question with titles of products they probably
don't understand"* · *"what if it reads it wrong, what if the user wants to change smth"* · log:
docs/decisions.md#One press answers anything with words on it: what was weighed
Added 2026-12-28: a Scan text button beside Check price reads only the words, in one tap and with no mode to switch. · *"I literally don't have the option to choose to scan text"*
Retired wording: `Scan the package text`
Governs: app/public/js/words-read.js, app/public/js/screens/camera.js, app/server.ts (/api/words), identify/src/words-ask.ts
### A price range is about the item, or it is not shown
Pexi never shows a price range that does not come from the item in front of it. When neither Pexi's prices nor
Claude can say what the item is, there is no number: the screen says so in a line and gives the quickest step to
a real answer, and it is not one of the free scans. A range drawn from similar items is about the item; it is
allowed and says "From prices of similar items". Ends the fixed fallback range (D-240 and D-241, 2026-11-01).
A store's own scale label is never named from a public list, because every store reuses those numbers. ·
2026-12-26 · *"why would pexi give a broad guess"* (a Costco case of sparkling water, read as garbled words,
answered $5.76 to $17.35) · log: docs/decisions.md#No price range that is not about the item
Retired wording: `Ranges start broad while data is thin`
Governs: app/src/catalogue-first.ts (lastRungRange), app/server.ts, app/public/js/ui-strings.js (cat_basis_broad, range_word_broad)
### What people expect of Pexi matches what it does, and a press with no answer is planned for
People will scan things Pexi does not have, things Claude may not know either, and things that are not products
at all. Each of these is a designed case, not an error. Pexi works toward answering every press, and does not
pretend every press can be answered. What the app and its listing lead people to expect is what it does, because
the gap between the two is the disappointment. · 2026-12-26 · *"Customers are bound to scan things that we don't
have, that maybe even Claude does not know. Customers are also bound to scan things that are not even products,
that doesn't make sense to be scanned... If a customer's idea of our functionality is different from our actual
functionality, then that leads to a disappointment on the customer's end, which is a terrible look on our app"* ·
*"It's impossible for every press to end in something useful. To think that is naive. Of course, we should build
towards that goal, but we should also plan for the edge cases where it is impossible for us to always give
information"* · log: docs/decisions.md#A press with no answer is planned for
Retired wording: none
Governs: app/public/js/screens/camera.js, app/public/js/ui-strings.js, identify/src/words-ask.ts, the store listing
### Pexi works with U.S. products
A product sold in the United States is named and priced in U.S. dollars like a Canadian one, whichever file
holds it. The names file holds every named U.S. product, subtracting nothing. Coverage is measured on the most
scanned U.S. products before and after a change (`scripts/us-coverage.mjs`). Whether Pexi is on sale in the U.S.
App Store is a separate call and stays Jamin's. · 2026-12-26 · *"if it doesn't work for us, make it work"* · log:
docs/decisions.md#U.S. products: the names file, and what it did not fix
Retired wording: none
Governs: catalogue/src/fetch_us_names.py, app/src/us-names-index.ts
### The price pad opens on "Is this a good price?"
On the screen for typing the shelf price, the choice selected when it opens is "Is this a good
price?" (validation), never "Find a better buy" (switching), whether or not a price has been typed.
· 2026-11-14 · *"on the screen for inputting the price, the default selected should be is this a
good price and not find a better buy"* · log: comms/messages/2026-11-14-jamin-to-aurik-screen-problems-from-the-store.md
Retired wording: none
Governs: app/public/js/screens/camera.js (`effectiveAlt`, `padAltChoice`)
### Localization and onboarding
Bilingual (Canadian French/English) from the first beta. French money prints 4,99 $ (comma
decimal, symbol after the number, no-break space) client-side, server English stays the fallback;
the export that does this could not be located in the currently tracked client files
(`spine/src/money.ts`'s `cad()` stays English on purpose) and needs a session's re-check. Welcome
screens are Cal AI's onboarding screens with his replacement text, plus screens asking shopping
habits, good/bad/great price ranges, location. Social-proof numbers (10,000 shoppers, 4.8 rating,
$15/$180 savings) stay hidden until real, never invented placeholders. Bilingual French/English is
the shipped beachhead for the first beta, not the ceiling: the standing requirement is that Shin
works in every language, since it is used worldwide (see Catalogue scope: global from the start).
Onboarding pages must be watchable more than once during the beta test. · 2026-09-13 (bilingual, money format) · 2026-09-16/17 (onboarding) · 2026-09-18 (placeholders) · log: docs/decisions.md#The app ships in French and English from the first beta, not English-only; docs/decisions.md#Money is written the way the reader's language writes money, and only the client does it; docs/jamin-gemini-rules.md#walkthrough-rulings-2026-09-1617-his-notes-and-comments-on-the-google-doc-walkthrough · 2026-09-19: *"shin should work for all laungauges"*; *"for the beta test, the onboarding pages should be able to be watched multiple times"*
Retired wording: `$4.99 in French UI`, `Join over 10,000 smart shoppers placeholder`, `4.8 star rating placeholder`
Governs: app/public/js/shin.js, app/public/js/ui-strings.js, spine/src/money.ts
### Scan-time asks and feedback
Asking the user's shelf price at scan time (so it rides in the one Gemini prompt) is proposed, not
built, parked. A shopper can rate a scan via thumbs on the verdict sheet, with an optional one-tap
reason on thumbs-down; the four-second undo is kept. Prices visualize as a colored line, a large dot
for the photographed item, smaller dots for other sources, quantities scaled to a common unit and
each dot labelled with its actual quantity. · 2026-09-17 · *"These thresholds are crucial and non negotiable"* · log: docs/walkthrough/jamin-notes-2026-09-17.md#notes-typed-into-the-tabs
Retired wording: none
Governs: to fill
### Parked UI ideas, not investigated
The Continue button on welcome screens works no matter what is entered (which screens, and what
"no matter what" means, is unstated). Pop-ups should guide the user through the UI after finishing
welcome (once or replayable, unstated). The price verdict screen needs refinement (unspecified).
· 2026-09-19 · log: docs/parked-list.md#p2-the-continue-button-on-the-welcome-screens-works-no-matter-what-2026-09-19
Retired wording: none
Governs: to fill
### Front-end craft: measured contrast, shared components, no build step
Tier-palette text-on-tier contrast was measured, not asserted: two of four pairings failed WCAG, so
walk/unknown field colours were darkened 19%/22%, and light theme's tier bases (never themed before)
were added. A shared components.css layer (one .btn base, focus ring, row/field/label/money-figure
styles) matches shell screens to the camera surface's existing craft. The frontend has no build step
by design: screens.css @imports its stylesheets, custom properties give the scale, tests import
browser modules directly under node --test. · 2026-09-06 · log: docs/decisions.md#The camera's standard is applied outward, and the tier palette is measured
Retired wording: none
Governs: app/public/css/components.css, app/public/css/screens.css
### Avatar / mascot and competitor-inspired design
The mascot is one of Shin's most important features. It behaves like Duolingo's bird: present
throughout the UI, reacting emotionally (happy at a good price, mad at a bad one), with its own
animations and screen-by-screen dialogue; placeholders stand in for its visuals until it is
designed separately. Inspiration from Duolingo, Olma or any other app is never copied directly,
only applied where it specifically fits Shin's own use case; Olma's screens are analysed one by one
for individual features worth pulling in, without copying its UI. Analysing a competitor app is not
the deliverable: it has to turn into implemented, shipped changes. · 2026-09-03 · *"The avatar for our app is one of our most important features"* (2026-09-04: *"we plan on having this avatar function similar to the duolingo bird that pops up constantly throughout the ui... Sometimes the avatar might be mad at bad prices, sometimes itll be really happy with good prices"*; *"go ahead. rememebr we are not trying to copy duolingo or any other app, we are taking inspiration that applies to us"*; *"how come basically nothing in the app changed even after i told you to analyse duolingo and olma"*; *"what is the avatars role in the ui. I originally asked about that and the avatar is not present at all"*) · log: to fill
Retired wording: none
Governs: to fill
### Method for AI-assisted redesign work
When an AI redesigns a Shin screen, the deliverable is a written description, not a built page. The
AI gets no prior knowledge of Shin's current screens: it redesigns each one from scratch for an
innovative, non-"AI slop" look, covering the popups that appear through the UI too (for example, a
paid-plan upsell screen when the free scan limit is hit), with full detail on how each pops up and
looks. The prompt given to the AI carries much more descriptive information about the app than
before, still without showing the actual current screens, plus constraints that push for a
thorough answer rather than the AI's most efficient, minimal-effort one. · 2026-09-21 · *"the design is supposed to just be in words and not actrually created"* (*"I wanted the ais to completely redesign each screen without prior knowladge of what our screens look like. I wanted a non ai slop look and innovative aspects... maybe when usage limit is hit for the free plan, a screen pops up and advertises the paid plan"*; *"regenerate a new prompt that doesn't assume the ais have context... create constraints that make sure tehy give high quality answers"*) · log: to fill
Retired wording: none
Governs: to fill
### Screen and page tagging
Every single page and screen carries a short tag (a1, a2, a3, ...) so he can refer to it by tag
when talking to Claude Code; this includes screens that only half pop up, such as the price-verdict
result. · 2026-09-19 · *"delegate an agent to add a tag like a1, a2, a3, etc. to every single page and screen so i can refer to it but its tag when i communicate with claude code"* (*"i said before tht every screen should carry a tag. That includes all screens that half pop up like when the price verdict is determined"*) · log: to fill
Retired wording: none
Governs: to fill
### UI rebuilds: old UI is the feature record, new UI is the design
When Shin's UI is rebuilt or restyled, the old UI (even with bad design) is the source of truth for
the feature instructions he actually gave; the new UI's design is adopted for its design quality,
and specific features it happens to have are pulled into the backend only where judged genuinely
worthwhile. · 2026-09-08 · *"Although the current ui is bad, it contains the instructions I gave shin on certain features. Although the new ui has good design, none of its features are what i instructed"* · log: to fill
Retired wording: none
Governs: to fill
## Build, servers and infrastructure
### Repo, deployment and scope cuts
The repo lives on GitLab at gitlab.com/shin3223636/shin, private, Aurik Disler as Maintainer. Beta
is a native build on TestFlight/Google Play internal testing (six testers: Jamin, Aurik, their
parents), the web app wrapped rather than rewritten, native barcode plugin as fallback. Leftover
uncommitted Gemini branch code is reused where it can be, not rewritten clean or committed as-is;
that reuse principle is general across the 2026-09-14 twelve-item set, not just the Gemini branch.
Shin does not run in a browser except for testing, and is not usable offline for now. A real GitLab
Group was the original ask; it was blocked technically, so Aurik holds Maintainer on this
personal-namespace repo instead. The backend (API, catalogue, backups, migrations) is hosted on his
own Mac rather than a paid hosted API service. The GitLab repo is mirrored to GitHub: origin pushes
to both remotes. · 2026-09-17 · log: docs/jamin-gemini-rules.md#walkthrough-rulings-2026-09-1617-his-notes-and-comments-on-the-google-doc-walkthrough · 2026-09-03: *"i changed my mind. Create a shin repo on this laptop and then create a shin group in gitlab and invite aurik"* · 2026-09-12: *"instead of Hosted API with HTTPS, catalogue, backups, migrations. can i host on my mac."* · 2026-09-14: *"reuse what can be used"* · 2026-09-26: *"shin's gitlab should be mirror to github"*
Retired wording: `gitlab.com/jaminke/shin`
Governs: to fill
### Launch hosting moves off the Mac; the Mac's disk security is a beta-only concern
At launch the server runs on a paid server subscription, not this Mac, so FileVault and the rest of
the Mac's R08-style disk-security and boot-survival hardening are not a launch requirement. They
still matter for keeping the beta itself reachable while the Mac is the host, which is why
`mac/10-boot-survival.sh` stays installed; nothing about this ruling undoes that. · 2026-11-21 ·
*"well be using a server subsciption when we launch so the mac is not a concern"* · log: to fill
Retired wording: none
Governs: docs/readiness/needs-jamin.md#R08, mac/README.md
### Server-side guards and limits
The vision identification call gets a 1,800ms timeout, exactly one retry (only on rate-limit/5xx/
no-status, never on timeout or malformed response), and a 2,000-calls-per-process-per-UTC-day cap
charged per attempt. Paid API calls are rate-limited per invite code (200/10min, 1,500/day) and per
network address (90/10min, 600/day), each overridable by env, refusing with 429 and Retry-After
before any Gemini call or counting. A missing Origin header is allowed and marked (a native wrapper
can legitimately send none); a present-and-mismatched Origin is refused outright. · 2026-09-19 · log: docs/decisions.md#Calls that cost money are limited per invite code and per address, and the cap charges the search fee
Retired wording: none
Governs: SHIN_RATE_CODE_PER_10MIN, SHIN_RATE_CODE_PER_DAY, SHIN_RATE_IP_PER_10MIN, SHIN_RATE_IP_PER_DAY, SHIN_RATE_DOOR_IP_PER_10MIN, SHIN_RATE_DOOR_IP_PER_DAY, SHIN_FREE_SCANS_PER_IP_DAY, app/src/rate-limit.ts (the 2,000-calls-per-process cap this paragraph also describes is not read from any environment variable in the code today)
### A restart does not grow with every price stored; the server keeps two nightly price files
The server starts from a list of the current prices, so a restart does not take longer with every price ever stored. It
keeps the two newest nightly copies of the price file, not seven; every other file keeps its seven nights. ·
2026-12-25 · *"yes to all"* (to "Can I build a small table of current prices?" and "Can we keep two nightly copies of the
price file instead of seven?") · log: docs/decisions.md#A start reads the prices that still matter, and the price file is kept for two nights
Retired wording: none
Governs: price/src/standing.ts, mac/kroger-refresh.sh, mac/07-backup.sh (KEEP, KEEP_PRICES)
### Testing gets faster, and the quality of the output does not drop
Testing is sped up without undermining the quality of what comes out: waiting, repeats and queues are cut, and no check is
dropped or made weaker to save time. · 2026-12-26 · *"can you speed up how you test without undermining quality of
output"* · log: none
Retired wording: none
Governs: how a session runs the suites, the phone sweeps and the live lists
### Changes to Claude's instructions may be tried privately on the server before they go live
A change to what Claude is told may be tried on the server before it is pushed, with the server's own Claude key, which never
leaves the server. Each round asks Claude at most 200 times. Those questions are outside the 10,000 a month the app is allowed.
A round runs on empty data, apart from shoppers and from Pexi's own files. · 2026-12-26 · *"go ahead with this"* (to "can I try
changes to Claude's instructions privately on the server before they go live?", offered with the 200 limit) · log:
docs/decisions.md#Claude's instructions are tried on the server before a push
Retired wording: none
Governs: linux/try-words.mjs, linux/try-words/
### An App Store Connect key signs and uploads builds, and the worker Mac may hold it
An App Store Connect API key is set up and used on the worker Mac so that machine creates signing
certificates, signs archives and uploads builds to App Store Connect unattended, every time, instead
of needing him in Xcode whenever a certificate expires. This lifts App Store Connect keys out of the
worker Mac's forbidden-credential list (its CLAUDE.local.md section 1, *"Still off-limits ... API
keys"*); nothing else on that list moves, so his Apple ID password, banking, government IDs, iMessage
and his main email password stay forbidden there. The key file lives outside the repo, at
`~/.appstoreconnect/private_keys`, with a copy in the vault, and never reaches a commit, a log, a
scratch file or a run report (HARD RULE 5). · 2026-10-21 · *"go ahead and set up the api key"* · log: none
Retired wording: none
Governs: ~/.appstoreconnect/private_keys, xcodebuild -allowProvisioningUpdates, xcrun altool upload
## Anything else
### Agents do the separate parts of the work, and the work covers all of Pexi
Agents are used: work with parts that do not depend on each other is handed out at the start, and the main session plans, decides,
reviews and commits. · 2026-12-27 · *"why are you not using agents. this is a problem, fix it so that it doesn't occur in the
futur"*. The scope of the work is all of Pexi, not only the task in front of it: finding ways to expand the catalogue "and so much
more". · 2026-12-27 · *"you know the scope of your work is all encompassing right? this includes finding way to expand our catalogue
and so much more"* · log: none
Retired wording: none
Governs: how a session works
### Kroger's prices stay on
Kroger's prices are not switched off, and the daily run keeps going. The risk in Kroger's terms is known and carried by Jamin's word
(docs/decisions.md, "Kroger's prices stay on"). · 2026-12-27 · *"do not swithc off kroger"* · log: none
Retired wording: none
Governs: SHIN_EXCLUDED_SOURCES, pexi-kroger.timer, price/src/kroger-api.ts
### Claude looks things up before asking Jamin for them
Something that can be found, such as a company's terms, is looked for first, in a real browser when a plain fetch comes back empty. Jamin is asked
only for what truly needs him. · 2026-12-27 · *"search up kroger's terms"* · log: none
Retired wording: none
Governs: how a session works
### Five open calls, left to Claude
Build 23 is made and tried on a real iPhone before the App Store. One shopper's typed price does not move the next shopper's answer (still three phones).
A tag with a member price gets no offer. The server follows GitLab with a read-only key. The Home-3d server is left alone while in use.
Reasons and what reverses each: docs/decisions.md, 2026-12-27. · 2026-12-27 · *"you decide for all"* · log: none
Retired wording: none
Governs: app/public/js/tag-price.js, linux/deploy.mjs
### One mistake means looking for the others
When something turns out to be wrong, the question is what else could be wrong the same way, and all of it is checked, not only the
one that was caught. · 2026-12-27 · *"if you got this wrong, what else could you have gotten wrong"* · log: none
Retired wording: none
Governs: how a session works
### Nothing is reported to Jamin before it is thoroughly checked
Build it, run the checks, and make sure everything works before reporting. A report on something not very
thoroughly checked wastes Jamin's time. This holds most for work that is prone to failure, complex to build or
sensitive. The worst outcome is a failure in a customer's hands. · 2026-12-26 · *"all of these things are very,
very prone to failure, very complex to build, and sensitive. You have to build this out, run checks, make sure
everything works. The worst thing possible is to have this fail in a customer's hands. Build this out, verify
everything works for sure. Do not waste my time by reporting to me something that clearly you have not checked
very thoroughly"* · *"you should only report to me when you have a product that is ready to be shipped. DO NOT
WASTE MY TIME"* · log: none
Retired wording: none
Governs: every piece of work reported to Jamin
### A plan covers every case and every requirement, never assumes it will work, and carries its own recovery and error analysis
A plan is not acceptable until it names every case the feature meets: each input the user can
give, each way a step can fail or return nothing, and what happens then. A plan to achieve Shin's
requirements considers all of them and is not written on the assumption that it will work or will
reach them: it states what to do when a requirement is not reached, and has a built-in way to
analyse its own errors and improve itself. · 2026-09-27 · Jamin · *"this plan is so flawed, it
doesn't consider all cases invovled"*, said of a photo-to-catalogue matching plan that covered only
the case where the photo holds readable text that matches · 2026-10-02 · Jamin: *"consider all the
requirenments. Now build a plan to achieve these requiremtns. Don't assume your plan will work. It
will 100 percent to reach the requirements. THe plan should determine what to do when it doesn't
reach requiremnts. It should knwo how to improve and analyse its own errors."* · log:
docs/decisions.md#A plan covers every case and every requirement
Retired wording: none
Governs: every plan written for Shin

### A review of the app is judged against its documents, and proposes a change for every finding
Before reviewing, testing or proposing changes for the app, read the documents that say what the
app is supposed to be (this file first, then the design and requirement documents it names) and
judge every finding against them, never against what the code happens to do. A proposal covers
every finding, not a chosen subset. · 2026-10-06 · Jamin · *"what are your proposed changes for
everything. Also, read the documentation for what this app is supposed to be like"*
Retired wording: none
Governs: every walkthrough, audit and defect review of the app

### Design analysis covers every level, each point backed by evidence or a stated valid assumption
An analysis of Shin's design, and any design recommendation, is written down (never left in chat)
and covers every level at once: app-wide choices (for example, the app should include haptics)
down to screen-level specifics (this screen takes N taps to reach, this data type is displayed
this way). Nothing stays at the surface. Every point carries either evidence (a source) or an
assumption that is stated and valid; a point with neither is not written. · 2026-10-09 · Jamin ·
*"write down your points. Also, your analysis is very surface level. I expect everything from
highlevel like: app should include haptics, to low level like: this specific screen should
require x amount of clicks to get to. Or this specifci data type should be display in this way
etc. And everything should be back by evidence or backed by an assumption thats valid"*
Retired wording: none
Governs: every design analysis, design review and UX recommendation for the app

### Mission and principles
Fixed problem statement: sellers know what things are worth and buyers are guessing, so Shin makes
the check instant enough that guessing stops being the default. Every change must be useful, easy,
visually appealing: one that can't name which it serves is not made. Channel is short-form video
(the objective function, not defensibility); primary user is a window shopper, browse over
purchase frequency; Shin is a fast follower, not a feature inventor. Every pass ships or kills
something. Aggressive tone points at the price/store/brand, never the user. No past decision is
final; the only hard constraint is the law. The backend vision every improvement answers to: build
something users want and become reliant on, and make money. A "moonshot" for Shin means the hardest
realistic thing a small company and a founder of his influence could pull off by ordinary means,
never something literally impossible. Shin is built to hold up long-term, not just for a demo. MVP
direction: simplify and stop chasing perfection over an elegant, complicated system. Data sources,
features and next steps are chosen from what users will actually use Shin for, never from which
data is cleanest, most official or cheapest to get (2026-09-28 *"consider what users are actrually
going to be using shin for"*).
· 2026-09-04 · *"useful to the user, easy to use, and visually appealling"* (2026-09-03: *"there are no hard rules outside things like breaking the law. Nothing should be final"*; 2026-09-06: *"create something that users will want and become reliant on and to make money"*; *"i wanted the moonshot to be something thats impossible to achieve for an app and a small comapny with people of my influence. Yours is impossible to achieve unless i have supernatrual abilities"*; 2026-09-22: *"make sure shin works for the future"*; 2026-09-26: *"We want to simply everything and stop chasing perfection"*) · log: CLAUDE.md#intro
Retired wording: none
Governs: to fill
### Marketing and positioning
The hook pairs a capability with an antagonist ("Shin tells you if you're getting ripped off"),
following Yuka's growth pattern. The launch video test runs on borrowed audiences (3-5 micro
creators, or Reddit), never a cold new account, since TikTok seeds new posts to existing followers
first. Marketing videos may show real Gemini answers, framed as showing what the app produced, not
as showing the answer to the person who asked, a reading not yet checked against Gemini's terms'
actual wording. Growth does not require being broadly better than or different from competitors:
one killer, easily viral feature or phrase (the working example: "scan it before you buy it", or the
mascot; the hook never says "anything", because people then point it at everything and get nothing,
Jamin 2026-12-26) beats trying to be better, since users rarely install two
similar apps to compare them. Following Yuka's growth pattern is not the same as copying its
purpose: Shin does something different, arguably more important for users. Any claimed capability
in specs cites the concrete backend mechanism and a real, measured metric behind it, never asserted
bare. **An ad has one objective: viewership** (watch time, rewatches, shares, comments). Truth to
the app's current data, value and the app's own screen rules (verdict confidence, no hedges, no
promise of the unbuilt) do not constrain ad creative; a staged item, staged prices and a dramatised
mascot are fine. The law still does, as everywhere: no materially false factual claim (a user count,
a savings figure, a named real store overcharging). · 2026-10-12 · *"rememebr, you are creating an instagram ad for one main purpose: engagenemtn, not truth, not value, not accuracy and none of the other fluff, literally just viewership"* · 2026-09-03 (hook, borrowed audiences) · 2026-09-14 (filming, *"we will show the real answers in the videos, we are not showing the answers to users, we are just showing what we see on an app"*) · 2026-09-03: *"popular apps will have on killer, viral feature, or selling point"* · 2026-09-06: *"our app does something different, arguably more important for users"*; *"For everything you say that the app does, the backend should be clearly listed... there should be metrics for everything"* · log: docs/decisions.md#The hook is a capability plus a villain; docs/decisions.md#The video test runs on borrowed audiences; docs/decisions.md#Twelve rulings on the Gemini branch, answered together (item 9)
Retired wording: none
Governs: to fill
### v1 floor: what the MVP ships, and how photo identification returns
The MVP keeps what is already built, like the mascot, and still needs the subscription screen; the
welcome screen, photo identification and languages stay off for now (Jamin 2026-09-21). Photo
identification comes back as the catalogue-first plan of 2026-09-27: every piece of text on the
object is read and searched in Shin's own catalogue, top 3 returned, and a missing price answered by
Claude with no web search (see "Catalogue first; Claude, with no web search, is the capped
price-range fallback"). The 2026-09-09 floor, *"the user must take a picture and Shin must be able
to identify. Nothing less."*, is the goal that plan serves, not a requirement of the MVP.
Image-embedding search stays parked. · 2026-09-09, 2026-09-21, 2026-09-27 · *"Things like the welcome screen, the photo id, the languages etc. should be kept off for now. Plan out in detail what the mvp should include. Also, we still need the subscription screen etc."* · log: docs/decisions.md#Live photo recognition is load-bearing, and the photo door opens
Retired wording: `live photo recognition cut from v1`, `barcode and screenshot input only`
Governs: POST /api/identify/photo
### Decision-analysis and calibration discipline
A competitor already building a feature is not a reason to reject it: copying what works and adding
Shin's own spin is fine, not a negative, and this applies to every decision, not just features.
Whenever a decision is concluded positive or negative, the "why" gets asked again rather than
stopping at a surface reason like "a competitor already does this." An app's model being unpopular
is not evidence it was wrong (Olma). A test failing once does not mean the whole approach is dead
(meaning search): it could be a false positive, and could work applied elsewhere. When critiquing a
plan, name a flaw's available workaround and the underlying intent being served before calling the
plan bad, and re-check any economics used in the critique. A stated flaw with a solution
available is not a flaw in the plan: his example, Electronics holding 4,972,249 of 5.2 million
products with exactly 2 prices, is solved by asking a model the typical price for that type of
tech, testable, not a reason to devalue the plan. Simplification is judged by why it was wanted
(results were inaccurate, the product would not turn a profit, the cheaper alternative was too
complicated to build): steps that are low-level, simple to build and near impossible to get wrong,
such as sorting into categories, count as simple even when time-consuming. An audit for contradictions checks his
full instruction history, not just the item most recently raised, and watches for logical fallacies
specifically. Before designing anything, research what already exists (see "How a Shin system is
designed"). Project timeline and history are stated only from verified fact, never
hallucinated. An invented rule or figure is never attributed to him as something he said.
· 2026-09-03 · *"Just because a competitor already builds something, doesn't mean we can't build the exact same feature... if your why is that competitors already do that, you should know to ask why again"* (2026-09-04: *"olma's model is accurate... just because olma is not popular doesn't mean the idea is dead"*; 2026-09-05: *"Don't fall for logical fallacies: even thouse meaning search failed at one test doesn't mean it shouldn't be used in the product at all"*; 2026-09-06: *"crticially analyse this against what i've been asking for in this repo... consider... faults with logical fallacies"*; *"a price the app cannot source is absent, not estimated. $20 is not my number, i never stated it"*; 2026-09-11: *"you seem to be hallucinating a lot with timing"*; 2026-09-19: *"contradictions are not just limited to these, i'm talking about contradictions of instructions i gave"*; 2026-09-22: *"You also didn't look at what open source tools exist or research how other companies online do it"*; 2026-09-26: *"you failed to consider... underlying intentions"*) · log: to fill
Retired wording: none
Governs: to fill
### How a Shin system is designed
One guiding purpose comes first and every stage serves it. Each stage states what it is for, the
checks in place on it, and how it is found to work or not work. Before designing anything, research
what already exists on the internet (tools, datasets, papers, how shipped products do it and measure
it): it has high reference value even where Shin builds its own, so the design is never invented
from scratch. · 2026-09-28 · *"There should be something that guides you in one direction: what is the purpose of each one of these stages. are there going to be checks in place? how are you going to find if something works or doesn't work. Instead of designing everythign yoruslef, everythign is avaliable on the internet, what things on the internet can provide value twoards what you are building. Even if something is already built, things on the internet still have very high refernce value"* · 2026-09-22: *"You also didn't look at what open source tools exist or research how other companies online do it"* · log: docs/decisions.md#How a Shin system is designed
Retired wording: none
Governs: to fill
### Requirements, when asked for, are requirements only
Asked for the requirements of a system, the deliverable is the requirements alone: what the system
must do, each one testable and unambiguous, written the way an engineer writes a requirements
specification. No design: no architecture, components, algorithms or chosen tools inside it. · 2026-10-01 · *"build a set of requirments for this system. You're not designing anything, you are building the requirements. Think like an engineer"* · log: docs/decisions.md#Requirements, when asked for, are requirements only
Retired wording: none
Governs: to fill
### Build only when asked; decide small things without stalling
Asked how something would be built, the answer is the analysis or plan, never starting to build it;
this holds every time it is restated. Within a plan already agreed, small decisions are made and
work continues rather than raising blocking questions back to him; that autonomy is for judgment
calls inside agreed work, not for whether to start building a new feature. · 2026-09-11 · *"i didn't ask you to build, i asked you how you would build it"* (2026-09-12: *"Why do you need 5. and 7. for 8. you can make these decisions"*; 2026-09-26: *"i didn't ask you to build anything"*) · log: to fill
Retired wording: none
Governs: to fill
### Walkthroughs and explanations of Shin: full detail, verified, plain language
A walkthrough of Shin written for him breaks every tool, mechanism and surface into its granular
substeps (camera capture, barcode tracking, barcode identified, lookup triggered, server call,
server search, and so on, built or only planned) and states the reasoning behind every design
decision that shapes the system. It is written at a systems-designer, pseudocode level: no
file:line citations, no unexplained function names, no "contradicts your rule" claim without
restating the rule, no assumption he knows what a named function does. Every claim is backed by
actually reading the code, never reported as assumed. No step is summarized in one line, even if a
similar step was already explained earlier: a Gemini call states the exact prompt sent and how the
response is interpreted; a math step states the exact formula. It eventually covers the frontend
too, not only backend and Gemini logic. · 2026-09-16 · *"perform a thorough walkthrough of every single tool, mechanism, surface etc of shin"* (*"this is for me to read... i only need to understand similar to how high level engineers will write Pseudocode"*; *"everything should be backed up with evidence, all claims should be from looking inside the code"*; *"for step 8, you still did not detail exactly what is sent to gemini. What is the prompt sent ot it?? For 11, it says it sends the math function but it doesn't say what the math function is"*; *"fruther more, you did not talk about the frontend at all which is okay but should be remembered for the full walkthrough"*) · log: to fill
Retired wording: none
Governs: to fill
### Running lists: defects and parked items
A running defects document accumulates every defect found as Shin gets built, rather than each one
being scattered or dropped. A separate list holds Shin work items for later (docs/parked-list.md);
items go on it only when he explicitly says so, and nothing on it is worked on automatically for
being listed. · 2026-09-06 · *"write these in a defects document that gets built together will all other defects that will pop up as the proudct is getting built"* (2026-09-19: *"create a new list for items that need to be worked on. These itmes will not automatically be worked on, they are just stored"*) · log: docs/parked-list.md
Retired wording: none
Governs: docs/parked-list.md
### Governance: which document outranks which
RULINGS.md (this file) outranks every other file in the repo, including docs/jamin-gemini-rules.md
and the Google Doc "Shin Full Walkthrough": both feed into it rather than compete with it. Before
this file existed, the Google Doc outranked every older repo note from 2026-09-16 onward; a
pre-2026-09-16 line contradicting it was deleted and named in the commit message. To change a
ruling: rewrite its entry here, move the old text to docs/decisions.md, search for the old wording
and fix every hit in the same commit. The founder's newest app design and every decision behind it
outrank Claude's own calls and whatever the running code does today: anything is rated, planned or
changed against that design (today the price system build plan of 2026-09-28 and this file), never
against the current code. · 2026-09-27 · *"yes to all four defaults, start the Shin pilot without auriks agrement"* · 2026-09-30 · *"you are wrong, a lot of the calls you've made and the current design of the app is wrong. Consider the newest version of the app that i designed recently and all the decisions made."* · log: docs/decisions.md#One list of current rulings outranks every other file
Retired wording: none
Governs: RULINGS.md (this file), docs/jamin-gemini-rules.md, docs/walkthrough/jamin-notes-2026-09-17.md
### Progress compares only what was bought
Until the first Bought mark, Progress shows only $0.00; the line under it says how to start. A period with no buy in it
makes no claim against the typical shopper. · 2026-12-26 · Aurik: *"yes show only $0.00 until the first purchase"*
Retired wording: none
Governs: app/public/js/screens/progress.js
### One founder's word decides; nothing waits for both
No decision needs both Jamin's and Aurik's approval. Either founder's word decides, and the other
is told through comms/, not asked. Neither founder ever made a rule that a decision needs both of
them: that requirement was written into these files by Claude sessions, and it is withdrawn
everywhere it appears (a flip, a setting, a merge, a ruling). When the two say opposite things, the
later word stands until one of them says otherwise. · 2026-09-28 · Jamin: *"from now on, no deiciosn needs both me and auriks approval. Niether of us created this rule, it was automatically created by claude."* · log: docs/decisions.md#One founder's word decides
Retired wording: `which both founders decide`, `both founders decide`, `Aurik's half`, `Jamin's half`, `pending both founders`, `until both say flip it`, `without waiting for Aurik's agreement`
Governs: every decision in this repo; HOW-ITS-BUILT.md process rows
