# Coverage map

Status: `open` nobody looked · `read` investigated · `measured` has a baseline number · `changed` an experiment was accepted

| # | Area | Main files | Status | Report |
|---|---|---|---|---|
| 1 | Barcode scan: identify, estimate, range, verdict | app/server.ts, app/src/catalogue-first.ts, price/src/estimate.ts, price/src/range.ts | changed | findings/scan-and-cold-start.md |
| 2 | Cold start, cache warming, memory held | app/src/warm-caches.ts, price/src/estimate.ts, handoff | changed | findings/scan-and-cold-start.md |
| 3 | Typed search and naming | catalogue/src/search.ts, service.ts, app/src/own-prices.ts, spine observed.ts | changed | findings/search-and-layout.md |
| 4 | Request shell: door, logs, rate limits, static files | app/server.ts, access-log, overload, checkpoints | read | findings/shell-jobs-tests.md |
| 5 | Phone app: start, payload, camera loop, screens | app/public | changed | findings/phone-app.md |
| 6 | Data jobs: loads, crawls, placement, packs, backups | catalogue/src, price/src, mac/ | read | findings/shell-jobs-tests.md |
| 7 | Database layout: size, indexes, duplicated data | schema.ts, store.ts | read | findings/search-and-layout.md |
| 8 | Tests and gate time | scripts/, app/test | read | findings/shell-jobs-tests.md |
| 9 | Dependencies and dead code (Gemini, photo) | package.json files, app/src/eye, identify | read | findings/shell-jobs-tests.md |
| 10 | Vectors and meaning search | catalogue/src/knn*, embed*, vector-shapes.ts | open | |
