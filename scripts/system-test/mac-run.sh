#!/bin/bash
# The server half of the system test in one go on the Mac, in a throwaway copy with no way out to the network and no real
# keys, so it can neither spend nor touch the live server. Needs no one watching; `status` in OUT says how far it is.
#   bash scripts/system-test/mac-run.sh CATALOGUE.db PRICES.db BUGS.json OUT_DIR
set -u
CAT=$1; PRICES=$2; BUGS=$3; OUT=$4
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SHA=$(git -C "$ROOT" rev-parse --short HEAD)
WORK=$(mktemp -d /tmp/pexi-mac-systest.XXXXXX)
mkdir -p "$OUT"
say() { echo "$(date +%T) $*" | tee -a "$OUT/status"; }
trap 'rm -rf "$WORK"' EXIT
for f in "$CAT" "$PRICES" "$BUGS"; do [ -s "$f" ] || { say "STOP missing $f"; exit 2; }; done
git -C "$ROOT" archive HEAD | tar xf - -C "$WORK" || { say "STOP could not copy the code"; exit 2; }
cp "$PRICES" "$WORK/prices-copy.db"
P="$WORK/prices-copy.db"
run() { sandbox-exec -p '(version 1)(allow default)(deny network-outbound)(allow network-outbound (remote ip "localhost:*"))(allow network-outbound (remote unix-socket))' caffeinate -i "$@"; }
# The block is real or nothing runs: a call out must fail.
if run /usr/bin/curl -s -m 8 -o /dev/null https://example.com; then say "STOP the network is not blocked"; exit 2; fi
T="$WORK/scripts/system-test"
cd "$WORK" || exit 2
step() {
  local name=$1; shift
  say "$name started"
  run node --no-warnings "$@" > "$OUT/$name.txt" 2>&1
  local rc=$?
  say "$name ended rc=$rc: $(tail -1 "$OUT/$name.txt" | cut -c1-160)"
}
step routes "$T/run-routes.mjs" --catalogue "$CAT" --prices "$P" --commit "$SHA" --out "$OUT/evidence-routes.json"
step settings "$T/run-settings.mjs" --catalogue "$CAT" --prices "$P" --commit "$SHA" --port 4198 --out "$OUT/evidence-settings.json"
step clean-quick "$T/run-routes.mjs" --quick --catalogue "$CAT" --prices "$P" --commit "$SHA" --out "$OUT/evidence-clean.json"
step planted "$T/run-planted.mjs" --bugs "$BUGS" --clean "$OUT/evidence-clean.json" --catalogue "$CAT" --prices "$P" --commit "$SHA" --out "$OUT/planted.json"
say "ALL DONE"
