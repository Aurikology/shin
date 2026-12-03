#!/bin/sh
# linux/run-server.sh -- what pexi-server.service runs (the Linux twin of mac/run-server.sh).
#
# systemd has already loaded /etc/pexi/pexi.env into the environment (EnvironmentFile=), so there is no
# config file to source here. It does the one thing the Mac script did besides starting node: it marks the
# folder as the live server's, because app/test/setup/global.mjs refuses to run the test suite while that
# file exists (so no test run can touch the data testers use). exec keeps this shell's PID, so systemd's
# MainPID is node itself and SIGTERM (the 12 s drain in app/src/shutdown.ts) reaches it directly.

set -eu

REPO="${SHIN_REPO_DIR:-/opt/pexi/live}"
NODE="${NODE_BIN:-/usr/local/bin/node}"

[ -f "$REPO/app/server.ts" ] || { echo "run-server.sh: no server at $REPO/app/server.ts" >&2; exit 1; }
[ -x "$NODE" ] || { echo "run-server.sh: node not found at $NODE" >&2; exit 1; }

printf 'live Pexi server started %s, pid %s, by linux/run-server.sh\n' "$(date)" "$$" > "$REPO/.shin-live-server"

cd "$REPO/app"
# Heap: node's own limit on this 12 GB box is 2.2 GB, and the server ran out of it at the UTC day change on
# 2026-11-28 (19:03 Toronto; RSS peak 2.7 GB), and out of 4 GB for seven hours on 2026-12-02 (D-295). 6 GB leaves the
# deploy gate, the collectors and the page cache half the box. The watch (app/src/watch.ts, heap_near_limit) alerts at
# half of whatever limit is in force, and the dead-man probe mails it.
HEAP=6144
# Safe start: three crashes in 15 minutes (times kept by notify-stop.sh) means the next start would probably crash the
# same way. It then builds no price caches ahead of requests and gets 8 GB. Back to normal once the crashes are
# 15 minutes old and the server starts again. An unreadable file is a normal start: this must never stop a start.
HEALTH="${SHIN_HEALTH_DIR:-${SHIN_DATA_DIR:-/var/lib/pexi}/health}"
RECENT=$(awk -v now="$(date +%s)" '/^[0-9]+$/ && now - $1 < 900 { n++ } END { print n + 0 }' "$HEALTH/server-crash.times" 2>/dev/null) || RECENT=0
if [ "${RECENT:-0}" -ge 3 ]; then
  HEAP=8192
  SHIN_WARM_CACHES=off
  export SHIN_WARM_CACHES
  echo "run-server.sh: $RECENT crashes in 15 minutes: safe start (8 GB heap, no cache warm-up)" >&2
fi
exec "$NODE" "--max-old-space-size=$HEAP" server.ts
