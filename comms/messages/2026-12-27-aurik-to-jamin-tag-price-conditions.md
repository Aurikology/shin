# Tag price: quiet on prices with conditions (D-404)

From Aurik's session, 2026-12-27.

Your tag reader (914141ab) offered a coupon's amount, "/month", "starting at", "must buy 3" and a best-before date as the
price. It now says nothing on those, by your own rule that an unclear price is not offered. Tried on typed-in tags only: the
166 Open Prices photos were not rerun, so please run them once against `STRINGS` in `app/public/js/tag-price.js`.

Yours to decide: a member price printed bigger than the regular one is still offered ("Use $3.99 from the tag"). It is right
for a member and wrong for everyone else.
