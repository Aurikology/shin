# Optimization campaign: how it works and where to pick it up

A fresh session continues from this folder alone. Nothing here is a status file for the product;
`NOW.md` stays the state of the beta.

| File | What it holds |
|---|---|
| `README.md` | the protocol, budget, stopping rule (this file) |
| `coverage.md` | every area of the system, who looked, what was found, what nobody has looked at |
| `ledger.jsonl` | one line per hypothesis or experiment, append only. A result is never edited, only followed |
| `findings/` | the investigators' reports |
| `harness/` | the evaluator. Protected, see below |
| `report.md` | the final report of the last cycle |

## What the system must keep doing (the correctness gate)

A change is thrown away, however fast, if any of these moves:
1. **Answers are identical.** The same request set against the baseline and the candidate gives the same
   JSON, apart from fields that are times or ids. A deliberate difference needs a founder's ruling.
2. **Rulings and hard rules** (`RULINGS.md`, `CLAUDE.md`): always answer, faults fail loudly, no build
   step in the front end, no Gemini, no photo scanning.
3. **Every package's tests and typecheck** are as green as on the baseline commit.

## Roles

- **Investigators** read only and write a report. They never measure while the boss measures.
- **Builders** get one hypothesis and one worktree. They never edit `optimize/harness/`.
- **The evaluator** (boss) runs the harness and decides. **Verifiers** are fresh, are given the claim and
  the baseline commit, and are asked to disprove it.

## Evaluator protection

`harness/SEAL.json` holds a SHA-256 of every harness file and of the inputs. `score.mjs` refuses to score when a hash
differs. Changing the harness on purpose means sealing again and saying so in the ledger.

## Running it

```
node optimize/harness/make-data.mts <data dir>                 # the same data every time, from a seed
git archive 68f89a4 app price catalogue spine identify native settings | tar -x -C ../optimize-base   # outside the repo: some tests read every file in it
node optimize/harness/score.mjs ../optimize-base . <data dir> <work dir>   # old new new old, about 5 minutes
BENCH_PROF=<file> node optimize/harness/run.mjs . <data dir> <out.json> 1; node --stack-size=8000 optimize/harness/prof.mjs <file>-start.json
```

The data is invented: 250,000 products and 700,000 prices. It says which code is faster and that answers did not move.
It does not say what the live server's times are, because the live files are about ten times larger.

## Measuring

- Baseline and candidate alternate (A B B A ...) on the same machine and the same data, so drift hits both.
- Warm and cold are separate numbers. The first pass after start is thrown away for warm numbers.
- Report the median and the 95th percentile, with a bootstrap interval on the ratio. A win counts only when
  the whole interval is on the right side of 1 and the end-to-end number moves too.
- Two baseline runs against each other come first (A/A). Their spread is the noise floor.
- One measuring run at a time, nothing else heavy running.
- The interval resamples questions, not runs, so it cannot see one slow run. Read the "by pair" figures too: 0.47 and 1.35 is
  nothing, whatever the interval says. "scan" is the same item asked again; `scan.first` is closer to a shopper.
- The questions hold no unknown barcodes and nothing simultaneous, and the invented names are few. Test those apart.

## Budget and stopping (cycle 1, 2026-12-25)

- At most 5 investigators, 6 builders, 3 verifiers, and 15 scored experiments.
- Disk: the 3 GB floor set here was broken on day one. C: fell to 0.25 GB free while the first price table was being
  built and Windows Update was downloading. That build was stopped and the campaign's own 4 GB scratch catalogue deleted.
  Since then the data is made small (0.3 GB) and the maker refuses to start when under 2.5 GB would be left.
- No live server, no push of code to a live host, no paid API call.
- Stop when the budget is spent, or when 3 scored experiments in a row give no accepted end-to-end win of
  10% or more and no untested hypothesis has a larger estimated win.
- Accept only when the win is worth the lines it adds. A tie goes to the smaller code.
- Ask the founders first: schema migrations of live data, anything on the live server, anything a shopper would notice.
