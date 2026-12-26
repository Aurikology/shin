#!/bin/bash
# The installed-iPhone-app gate. See README.md.
#   run.sh build <git-ref>                 build that commit for the simulator; prints the .app path
#   run.sh test  <git-ref> <scenario>      allow | deny | once | off ; exit 0 green, 1 red, 2 could not run
set -u
export LANG=en_US.UTF-8
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(git -C "$HERE" rev-parse --show-toplevel)
WORK=${PEXI_GATE_WORK:-$HOME/.cache/pexi-iphone-gate}
CONFIG_FROM=${PEXI_NATIVE_CONFIG:-$HOME/shin/native/config}
PORT=${PEXI_GATE_PORT:-8899}
SIM=${PEXI_GATE_SIM:-pexi-iphone-gate}
BUNDLE=com.getpexi.app
mkdir -p "$WORK"
die() { echo "COULD NOT RUN: $*" >&2; exit 2; }

sim_udid() {
  local u
  u=$(xcrun simctl list devices available | sed -n "s/^ *$SIM (\([0-9A-F-]*\)).*/\1/p" | head -1)
  if [ -z "$u" ]; then
    u=$(xcrun simctl create "$SIM" "iPhone 17") || die "cannot create the simulator"
  fi
  echo "$u"
}

boot() { xcrun simctl boot "$1" 2>/dev/null; xcrun simctl bootstatus "$1" -b >/dev/null || die "simulator will not boot"; }

build() {
  local sha tree log
  sha=$(git -C "$REPO" rev-parse --short "$1^{commit}") || die "no commit $1"
  tree=$WORK/$sha
  APP=$tree/dd/Build/Products/Debug-iphonesimulator/App.app
  TREE=$tree/src
  [ -f "$tree/built" ] && return 0
  mkdir -p "$tree"
  log=$tree/build.log
  : > "$log"
  [ -d "$TREE" ] || git -C "$REPO" worktree add --detach "$TREE" "$sha" >>"$log" 2>&1 || die "worktree, see $log"
  for p in app native spine price catalogue identify; do
    (cd "$TREE/$p" && npm ci --no-audit --no-fund >>"$log" 2>&1) || die "npm ci in $p, see $log"
  done
  # The simulator build talks to a private server on this Mac, never to the live one.
  cp "$CONFIG_FROM/revenuecat.config.json" "$TREE/native/config/" || die "no revenuecat config in $CONFIG_FROM"
  printf '{"apiBase":"http://127.0.0.1:%s","inviteCode":"gate","nativeCameraFallback":false}\n' "$PORT" \
    > "$TREE/native/config/shin-api.config.json"
  (cd "$TREE/native" && node scripts/sync-web.mjs >>"$log" 2>&1 && npx cap sync ios >>"$log" 2>&1) || die "web sync, see $log"
  # Google's ML Kit pods have no arm64 simulator slice, so the simulator copy goes without them.
  # Only this throwaway copy of the Podfile changes; the shipped one is never touched.
  (cd "$TREE/native/ios/App" && sed -i '' '/CapacitorMlkit/d' Podfile && pod install >>"$log" 2>&1) || die "pod install, see $log"
  (cd "$TREE/native/ios/App" && nice xcodebuild -workspace App.xcworkspace -scheme App -configuration Debug \
     -sdk iphonesimulator -destination "id=$(sim_udid)" -derivedDataPath "$tree/dd" build >>"$log" 2>&1) || die "xcodebuild, see $log"
  grep -rq "127.0.0.1:$PORT" "$APP/public/js/native-config.js" || die "the built app does not point at the test server"
  touch "$tree/built"
}

SERVER_PID=
PRICES=
start_server() {
  curl -s -m2 "http://127.0.0.1:$PORT/api/health" >/dev/null && die "port $PORT is already taken"
  (cd "$TREE/app" && exec env -i HOME="$HOME" PATH="$PATH" PORT="$PORT" ${PRICES:+SHIN_PRICES="$PRICES"} node server.ts >"$OUT/server.log" 2>&1) &
  SERVER_PID=$!
  for _ in $(seq 60); do
    curl -s -m2 "http://127.0.0.1:$PORT/api/health" >/dev/null && return 0
    perl -e 'select(undef,undef,undef,0.5)'
  done
  die "test server did not start, see $OUT/server.log"
}
stop_server() { [ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null; wait "$SERVER_PID" 2>/dev/null; SERVER_PID=; }
trap stop_server EXIT

gate_project() {
  local gems
  gems=$(echo /opt/homebrew/Cellar/cocoapods/*/libexec)
  rm -rf "$WORK/gate-project"
  GEM_PATH=$gems /opt/homebrew/opt/ruby/bin/ruby "$HERE/make-project.rb" "$WORK/gate-project" "$HERE" || die "cannot write the test project"
}

# ui <test-method> <answer> : runs one UI test method against the booted simulator, writing into $OUT
ui() {
  TEST_RUNNER_GATE_OUT="$OUT" TEST_RUNNER_GATE_ANSWER="$2" nice xcodebuild test -collect-test-diagnostics never \
    -project "$WORK/gate-project/Gate.xcodeproj" -scheme Gate -destination "id=$UD" \
    -derivedDataPath "$WORK/gate-dd" "-only-testing:GateTests/GateTests/$1" >"$OUT/$1.log" 2>&1 \
    || die "the UI test $1 did not complete, see $OUT/$1.log"
}

clean_install() {
  xcrun simctl terminate "$UD" $BUNDLE 2>/dev/null
  xcrun simctl uninstall "$UD" $BUNDLE 2>/dev/null
  # The app keeps its identity and setup in the Keychain, which outlives an uninstall.
  xcrun simctl keychain "$UD" reset || die "keychain reset"
  xcrun simctl privacy "$UD" reset all || die "privacy reset"
  xcrun simctl location "$UD" set 43.2557,-79.8711 || die "cannot set a location"
  xcrun simctl install "$UD" "$1" || die "install"
}

cmd=${1:-}
ref=${2:-}
[ -n "$cmd" ] && [ -n "$ref" ] || die "usage: run.sh build <ref> | run.sh test <ref> <allow|deny|once|off|extras>"
build "$ref"
[ "$cmd" = build ] && { echo "$APP"; exit 0; }

scenario=${3:-allow}
sha=$(basename "$(dirname "$TREE")")
OUT=${PEXI_GATE_OUT:-$WORK/results}/$sha-$scenario
rm -rf "$OUT"; mkdir -p "$OUT"
UD=$(sim_udid); boot "$UD"
gate_project
if [ "$scenario" = extras ]; then
  # The save check needs a product the server can price: one with no price gets no range, so nothing to save.
  PRICES=$OUT/prices.db
  node "$HERE/seed-prices.mjs" "$TREE" "$PRICES" || die "cannot write the test prices"
fi
start_server
case $scenario in
  allow|deny|once)
    clean_install "$APP"
    ui testFirstAndSecondLaunch "$scenario" ;;
  off)
    clean_install "$APP"
    ui testLocationServicesOff allow
    ui testFirstAndSecondLaunch allow
    ui testLocationServicesOn allow ;;
  extras)
    # install over the previous version with one saved item; cold start; no server; largest text
    [ -n "${PEXI_GATE_PREV:-}" ] || die "set PEXI_GATE_PREV to the commit of the version shoppers have now"
    new_app=$APP new_tree=$TREE
    build "$PEXI_GATE_PREV"; old_app=$APP
    APP=$new_app TREE=$new_tree
    clean_install "$old_app"
    export TEST_RUNNER_GATE_PREV=1
    ui testFirstAndSecondLaunch allow
    ui testSaveItem allow
    TEST_RUNNER_GATE_PHASE=before-update ui testCheckSaved allow
    unset TEST_RUNNER_GATE_PREV
    xcrun simctl terminate "$UD" $BUNDLE 2>/dev/null
    xcrun simctl install "$UD" "$new_app" || die "install over the old version"
    TEST_RUNNER_GATE_PHASE=after-update ui testCheckSaved allow
    ui testColdStart allow
    stop_server
    ui testNoServer allow
    start_server
    xcrun simctl ui "$UD" content_size accessibility-extra-extra-extra-large || die "cannot set the text size"
    clean_install "$new_app"
    ui testScreens allow
    xcrun simctl ui "$UD" content_size large
    grep -E '"type":"(saved-item|cold-start|no-server|screens-walk)"' "$OUT/events.jsonl"
    echo "screenshots and events: $OUT"
    # Prompts still have to name Pexi; a lost saved item or a blank offline screen is red.
    node "$HERE/judge.mjs" "$OUT/events.jsonl" extras
    exit $? ;;
  *) die "unknown scenario $scenario" ;;
esac
node "$HERE/judge.mjs" "$OUT/events.jsonl" "$scenario"
code=$?
echo "screenshots and events: $OUT"
exit $code
