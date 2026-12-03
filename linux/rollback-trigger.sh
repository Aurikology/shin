#!/bin/sh
# linux/rollback-trigger.sh -- run by pexi-rollback.service (root) when the Mac drops a marker into /srv/pexi-drop.
#
# WHY (2026-11-28): nobody can type the Mac password, so the Mac rolls back with no root on either side. The Mac
# writes ROLLBACK (or ROLLBACK-TEST) into its write-only drop folder; pexi-rollback.path starts this script.
#   ROLLBACK-TEST  prove the path: alert "rollback test", change nothing.
#   ROLLBACK       stop the tunnel (the Mac's connector then gets all traffic), take a final consistent backup,
#                  put it in /srv/pexi-outbox/final/ for the Mac's read-only key, write READY, alert.
# The server is left running (not public) so nothing is lost; CUTOVER.md step 12 says how to come back.
set -u
DROP=/srv/pexi-drop
OUT=/srv/pexi-outbox
ALERT="/usr/local/bin/node /opt/pexi/live/linux/alert.mjs"
# The words are passed as arguments, not pasted into the command: a ";" in one ended it there (D-316).
alert() { sudo -u pexi sh -c "set -a; . /etc/pexi/pexi.env; set +a; $ALERT \"\$@\"" alert "$@" || true; }

if [ -e "$DROP/ROLLBACK-TEST" ]; then
  rm -f "$DROP/ROLLBACK-TEST"
  echo "rollback-trigger: test marker seen, nothing changed"
  alert fail rollback-test "rollback path test from the Mac: marker seen, nothing changed"
  alert ok rollback-test
  exit 0
fi
[ -e "$DROP/ROLLBACK" ] || exit 0
rm -f "$DROP/ROLLBACK"
echo "rollback-trigger: ROLLBACK requested by the Mac"
systemctl disable --now pexi-tunnel.service pexi-deadman.timer pexi-deploy.timer
rm -rf "$OUT/final.tmp" "$OUT/final" "$OUT/READY"
mkdir -p "$OUT/final.tmp"
if sudo -u pexi sh -c "cd /opt/pexi/live/mac && sh ./07-backup.sh /etc/pexi/pexi.env"; then
  NEWEST=$(ls -1d /var/lib/pexi/backup/2* | tail -1)
  cp -a "$NEWEST/." "$OUT/final.tmp/"
  [ -f /var/lib/pexi/privacy/request-log.csv ] && cp -a /var/lib/pexi/privacy/request-log.csv "$OUT/final.tmp/"
  chown -R ubuntu:ubuntu "$OUT/final.tmp"
  mv "$OUT/final.tmp" "$OUT/final"
  date -u +%FT%TZ > "$OUT/READY"
  chown ubuntu:ubuntu "$OUT/READY"
  alert fail rollback "ROLLED BACK to the Mac on its request: tunnel stopped, final backup $(basename "$NEWEST") is in the outbox"
else
  alert fail rollback "ROLLBACK requested: tunnel stopped, but the final backup FAILED; the Mac must use its nightly outbox copy"
  exit 1
fi
