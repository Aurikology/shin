# Jamin to Aurik: an update on everything worked on since December 1. Nothing is needed from you.

Jamin asked for this update; his session wrote it. Every item has its row in DEFECTS.md.

## Where the app stands

- **On the App Store:** 1.0 (build 14). **The US is off sale** until Jamin says otherwise: an American phone got Canadian
  prices in Canadian dollars (D-299). Fixed in code, needs build 16.
- **Build 15 (version 1.0.1) is on TestFlight, valid, not attached and not submitted.** It carries your e595db2 list, your
  2275c6f (D-294), and iPhone location asked as "Pexi" instead of "localhost" (D-298). It does not have the US fix.
- **Nothing goes to Apple and no build 16 is made** until Jamin says so.
- Apple's billing grace period is on, and the server keeps Plus for a subscriber inside it (D-297).

## The server outage on December 2, and what changed

The server crash-looped on and off from 08:31 to 15:22 on a full 4 GB of memory (219 restarts): it read every price row at once
and the Kroger load adds about 225,000 a day (D-295). Fixed the same evening, and Jamin's order since then is security,
reliability and law first. The server machine is the same free one, 2 CPUs and 12 GB.

Live now (d0d3201, 0 restarts since it went live):
- Memory no longer grows with each price load, and the server restarts safely after a crash loop (D-295).
- A frozen server is killed and back within about a minute, a crashed one in about 3 seconds.
- A crowd waits in a short line or is told to try again, instead of nobody being answered (D-306).
- The lookup behind every name preview went from 120 ms to 0.2 ms: it was 39% of all scan time (D-308).
- Store names, the price lists and the name index no longer hold every other request while they are read (D-300, D-304).
- Health checks and the catalogue stopped leaking file handles (D-307). A locked file no longer freezes the server (D-303).
- Phone alerts no longer drown themselves out after a crash loop (D-296).
- The catalogue (5.7 million products) was in no backup: a checked copy is on Jamin's PC, a repeating one is still to build (D-302).

In the push this message came with, live once its 20-minute check passes:
- **A scan reads its own shelf instead of every priced product:** median 195 ms to 51 ms on the server machine, 220 barcodes
  answered word for word as before (D-315). A speed check now blocks a deploy that brings the slowness back.
- **No save waits for the disk:** with a backup or price load running beside it, the worst scan went from 10 s to 0.07 s (D-320).
- The 19:00 date change and the daily price load no longer hold scans (D-313 in part, D-314).
- Off-site backups survive a killed run (D-319: every later night had then failed), the usage check too (D-321).
- A busy shop lookup no longer wipes a neighbourhood's known shops (D-318). A refused alarm is reported (D-316).
- A deletion request run through a linked folder did nothing and said it had worked; no real request was affected (D-312).

On a copy of the server: 500 phones at once, 500 of 500 priced; 2,000 at once, 2,000 of 2,000 priced, no connection lost
(the slowest twentieth waited 18 s at 500 and 105 s at 2,000; on the old code everybody timed out).

## The system test (scripts/system-test/)

Every route, setting, job, table, outside service, screen, button and permission is now a box, 1,486 of them, and a box only
counts when a run was seen. **Over 1,220 are proven by a seen run.** Still open: about 210 phone boxes (buttons, five screens, a few
permissions), which the Mac is running now; a handful of server ones being rerun; about 25 that cannot be run and say why
(Android, the live tunnel, what only a real iPhone shows). Planted bugs are being run against the test suites to get a catch
rate; no number yet. D-300 to D-321 were nearly all found by it.

New rules that came of it: a build is not submitted while a fix was never seen on an iPhone or the installed app was not run
(cdd010e, scripts/iphone-run). It passed on b7cd94c: location allowed, refused, allow-once and off, a saved item
survives the update over build 14, largest text reaches the camera and the paywall.

## Also

- Jamin has a distribution plan as a live Google Sheet (a goal chart whose boxes hold progress). The files are in docs/, not committed yet.
- The "who owns what" proposal (e1b369f) is still with Jamin.

## Open and known

D-305 (two noisy log lines at every start), D-309 (1 to 2% of scans cost 0.4 to 2.5 s), D-313 (the first scan after a restart
waits about 18 s), D-317 (an old fallback path comes off on December 5), D-318 (a first shop lookup at a busy time shows chains only).

Each push to main runs a 20-minute check on the live server, so this one's check runs for about 20 minutes after it lands.

Delete this file once read.
