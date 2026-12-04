#!/usr/bin/env bash
# linux/install-units.sh -- install (or refresh) the systemd units from the live clone. Run with sudo.
#
#   sudo bash /opt/pexi/live/linux/install-units.sh                     core units, collectors left off
#   sudo bash /opt/pexi/live/linux/install-units.sh --with-collectors   also enable kroger, hammer, openprices, bcldb timers
#   sudo bash /opt/pexi/live/linux/install-units.sh --dry-run
#
# Enables: pexi-server, and the integrity, backup, offsite, logrotate, restoretest and usage timers (deploy and deadman: CUTOVER step 11).
# Does NOT enable pexi-tunnel (the cutover does, see linux/CUTOVER.md) and does not start the server unless
# /etc/pexi/pexi.env has been filled in (it refuses to start a server with the template's blanks).
# Re-run after a deploy that changed linux/systemd/ (the deploy checker cannot reload systemd: it has no root).

set -euo pipefail

SRC="${PEXI_LIVE:-/opt/pexi/live}/linux"
DEST=/etc/systemd/system
ENV_FILE=/etc/pexi/pexi.env
DRY=0
COLLECTORS=0
for a in "$@"; do
  case "$a" in
    --dry-run) DRY=1 ;;
    --with-collectors) COLLECTORS=1 ;;
    *) echo "usage: install-units.sh [--with-collectors] [--dry-run]" >&2; exit 2 ;;
  esac
done

run() { if [ "$DRY" = 1 ]; then printf '[dry-run] %s\n' "$*"; else "$@"; fi; }

[ "$(id -u)" = 0 ] || { echo "run with sudo" >&2; exit 1; }
[ -d "$SRC/systemd" ] || { echo "no $SRC/systemd: clone the repo into /opt/pexi/live first" >&2; exit 1; }
id pexi >/dev/null 2>&1 || { echo "no pexi user: run linux/provision.sh first" >&2; exit 1; }

echo "== units"
for f in "$SRC"/systemd/*.service "$SRC"/systemd/*.timer "$SRC"/systemd/*.path; do
  run install -m 0644 -o root -g root "$f" "$DEST/$(basename "$f")"
done
run systemctl daemon-reload
if [ "$DRY" = 0 ]; then
  # A typo in a unit shows here, not at 04:00. (Warnings about units not on disk yet are expected for pexi-alert@.)
  systemd-analyze verify "$DEST"/pexi-*.service "$DEST"/pexi-*.timer 2>&1 | grep -v 'pexi-alert@' || true
fi

echo "== sudoers: pexi may restart the server unit and start or stop the deploy bridge, nothing else"
SUDOERS_TMP=$(mktemp)
printf 'pexi ALL=(root) NOPASSWD: /usr/bin/systemctl restart pexi-server.service, /usr/bin/systemctl is-active pexi-server.service, /usr/bin/systemctl start pexi-bridge.service, /usr/bin/systemctl stop pexi-bridge.service, /usr/bin/systemctl reset-failed pexi-bridge.service\n' > "$SUDOERS_TMP"
if [ "$DRY" = 0 ]; then
  visudo -cf "$SUDOERS_TMP" >/dev/null
  install -m 0440 -o root -g root "$SUDOERS_TMP" /etc/sudoers.d/pexi-deploy
fi
rm -f "$SUDOERS_TMP"

echo "== /etc/pexi"
if [ ! -f "$ENV_FILE" ]; then
  run install -m 0600 -o pexi -g pexi "$SRC/pexi.env.example" "$ENV_FILE"
  echo "   created $ENV_FILE from the template: fill the blanks, then run this script again"
fi
[ "$DRY" = 1 ] || { chown pexi:pexi "$ENV_FILE"; chmod 0600 "$ENV_FILE"; }

echo "== enable timers"
# pexi-deploy and pexi-deadman are NOT here: CUTOVER step 11 enables them once traffic has moved. Enabled earlier, the
# dead-man pinged FAIL into the Mac's own Healthchecks check while the Mac was still live (2026-11-28).
TIMERS="pexi-integrity pexi-backup pexi-outbox pexi-offsite pexi-logrotate pexi-restoretest pexi-usage"
[ "$COLLECTORS" = 1 ] && TIMERS="$TIMERS pexi-kroger pexi-hammer pexi-openprices pexi-bcldb"
for t in $TIMERS; do run systemctl enable --now "$t.timer"; done
# The Mac's no-password rollback: a marker in /srv/pexi-drop starts linux/rollback-trigger.sh (CUTOVER step 12).
run systemctl enable --now pexi-rollback.path

echo "== server"
# Template blanks mean a half-filled file; refuse to start rather than run with no API key. The network salt may
# instead be the file <data>/network-salt copied from the Mac (app/src/network-hash.ts reads either); with neither,
# the server would make a NEW salt and split every shopper network, so that also refuses.
SALT_OK=0
grep -qE '^SHIN_NETWORK_SALT=.+' "$ENV_FILE" && SALT_OK=1
[ -s /var/lib/pexi/network-salt ] && SALT_OK=1
if [ "$DRY" = 0 ] && { grep -qE '^(ANTHROPIC_API_KEY|SHIN_ADMIN_TOKEN)=$' "$ENV_FILE" || [ "$SALT_OK" = 0 ]; }; then
  echo "   NOT started: $ENV_FILE has a blank ANTHROPIC_API_KEY or SHIN_ADMIN_TOKEN, or there is no network salt (SHIN_NETWORK_SALT or /var/lib/pexi/network-salt from the Mac)"
  run systemctl enable pexi-server.service
else
  run systemctl enable --now pexi-server.service
fi

echo "done. Check: systemctl list-timers 'pexi-*' ; systemctl status pexi-server"
