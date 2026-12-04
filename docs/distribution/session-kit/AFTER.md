# After a session (same day)

1. **Count the session.** On the PC, with the start and end times in UTC (Toronto in January is UTC-5, so 14:00 is
   19:00Z), run:

   ```
   node scripts/distribution/weekly.mjs --window 2027-01-12T19:00:00Z/2027-01-12T21:00:00Z
   ```

   It writes `docs/distribution/weekly/session-<date>T<time>.md`: new phones first seen in the window, how many got a
   first answer, what their first scan returned, and the "In a store" / "School or campus" answers. Run it again a week
   later with the same window: the "came back on another day within 7 days" row fills in then. Phones that do nothing
   until later are not in it, and a person who installs after you leave is only counted if it is inside the window, so
   widen the end by an hour.

2. **Type the log** into `docs/distribution/session-kit/log-<date>.csv` (header in FAILURE-LOG.md). Claude takes it
   from there: each notfound and wrongname barcode is checked against the catalogue and becomes catalogue work; each
   confused line goes to APP-SPECS as a candidate fix; the "so Pexi is for..." lines go into the listing and the
   differentiator check.

3. **Judge it** (SYSTEMS.md R0): strangers who got a first answer, and how many came back within a week. The stop rule:
   when a session's log finds no new kind of failure.
