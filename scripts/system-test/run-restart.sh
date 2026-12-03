#!/bin/bash
# Is a frozen, and a crashed, server back by itself? A copy of the server under systemd with the live unit's own restart
# lines, made to freeze (its one thread never returns) and to crash, timed from the fault to the next good answer.
# On the server machine, as root:   bash scripts/system-test/run-restart.sh CODE_DIR CATALOGUE PRICES SHA OUT.json
set -u
CODE=$1; CAT=$2; PRICES=$3; SHA=$4; OUT=$5
UNIT=pexi-restarttest; PORT=4195
D=$(mktemp -d /var/tmp/pexi-restart.XXXXXX); chmod 755 "$D"; mkdir "$D/data"
trap 'systemctl stop $UNIT 2>/dev/null; systemctl reset-failed $UNIT 2>/dev/null; rm -rf "$D"' EXIT
cat > "$D/fault.mjs" <<'EOF'
process.on('SIGUSR2', () => { console.log('[drill] frozen'); for (;;); });
process.on('SIGALRM', () => { console.log('[drill] crashing'); setImmediate(() => { throw new Error('drill: an unhandled fault'); }); });
EOF
chown -R pexi:pexi "$D/data"
live() { systemctl show pexi-server -p "$1" --value; }
systemd-run --quiet --unit=$UNIT -p User=pexi -p Group=pexi -p WorkingDirectory="$CODE/app" -p CPUWeight=40 -p MemoryMax=4G \
  -p Restart="$(live Restart)" -p RestartSec="$(live RestartUSec)" -p LimitCORE=0 -p StartLimitIntervalSec=0 -p SuccessExitStatus= \
  -p IPAddressDeny=any -p IPAddressAllow=localhost \
  -p Environment="PORT=$PORT SHIN_DATA_DIR=$D/data SHIN_SCANS=$D/data/scans.db SHIN_CORRECTIONS=$D/data/corrections.db SHIN_GAPS=$D/data/gaps.db SHIN_REPEAT_CACHE=$D/data/rc.db SHIN_PHOTOS=$D/data/photos SHIN_CATALOGUE=$CAT SHIN_PRICES=$PRICES SHIN_WARM_CACHES=off NODE_NO_WARNINGS=1" \
  /usr/local/bin/node --import "file://$D/fault.mjs" server.ts || exit 2
up() { [ "$(curl -s -m 2 -o /dev/null -w '%{http_code}' http://127.0.0.1:$PORT/api/health)" = 200 ]; }
wait_up() { for _ in $(seq 1 600); do up && return 0; sleep 0.2; done; return 1; }
wait_up || { echo "never started"; journalctl -u $UNIT -n 5 --no-pager -o cat | cut -c1-200; exit 2; }
RES=''
one() { # name signal limit
  local pid0 t0 t1 pid1 ok
  pid0=$(systemctl show $UNIT -p MainPID --value); t0=$(date +%s.%N)
  kill -s "$2" "$pid0"
  for _ in $(seq 1 900); do pid1=$(systemctl show $UNIT -p MainPID --value); [ "$pid1" != "$pid0" ] && [ "$pid1" != 0 ] && up && break; sleep 0.2; done
  t1=$(date +%s.%N)
  local took; took=$(echo "$t1 - $t0" | bc | cut -c1-6)
  pid1=$(systemctl show $UNIT -p MainPID --value)
  if [ "$pid1" != "$pid0" ] && up && [ "$(echo "$took < $3" | bc)" = 1 ]; then ok=true; else ok=false; fi
  echo "$1: ok=$ok, $took s from the fault to a good answer (limit $3 s), process $pid0 to $pid1, $(journalctl -u $UNIT --since -5min --no-pager -o cat | grep -E "drill\]|freeze" | tail -2 | tr '\n' ' ' | tr -d '"' | cut -c1-160)"
  RES="$RES\"server:$1:restarted\": {\"how\": \"full copy of the server\", \"commit\": \"$SHA\", \"ok\": $ok, \"saw\": \"under systemd with the live unit's restart lines: $took s from the fault to the next good answer, a new process\", \"at\": \"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"},"
  sleep 6
}
one crash ALRM 30
one freeze USR2 120
echo "{${RES%,}}" > "$OUT"; chmod 644 "$OUT"
