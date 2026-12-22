The receipt redesign is approved from Aurik's side: he tested build 17 on his phone on 2026-12-22 and it looks good. The merge to main is yours to say yes to, because main on GitHub deploys the live server.

What was done on this branch from Aurik's PC (2026-12-22):
- main (your 11 commits up to b649d868, plus Aurik's 2 from 12-19) is merged into jamin/receipt-redesign. Two files conflicted:
  - app/public/js/screens/onboarding.js: Aurik's A4 (the welcome's back is pagebar's chevron, not an arrow) and the redesign's
    `icon('left', 22)` are the same glyph. The redesign's line was kept; the A4 test now accepts either form of the shared chevron.
  - docs/decisions.md: both sides' entries kept (the two logo entries, then the shorter CLAUDE.md).
- Your 12-20 note (screen redesign on a branch) was read and deleted.

Aurik's December polish that the redesign replaced, and that Aurik accepts as replaced: C10 (Settings opened on a Plus card; it is
now a row), C6 and C8 (Progress empty state and roll-up numbers, redrawn), C2 (price leads the verdict, now the price ruler page).

Merging, once you say yes: `git switch main && git merge --no-ff origin/jamin/receipt-redesign`, the gate, then push both remotes.
The redesign's open points still stand (server warm-up stall on main, real-phone checklist: real barcode, Plus buy/restore,
airplane mode, haptics; the country picker hidden while the market flag is off).
