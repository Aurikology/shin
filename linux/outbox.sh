#!/bin/sh
# linux/outbox.sh -- nightly (pexi-outbox.timer, root): copy the newest nightly backup to /srv/pexi-outbox/nightly/
# so the Mac's read-only key can keep a warm copy (at most a day old) for a rollback when this box is dead.
# Hard links where possible, so the copy costs almost no disk on the same volume.
set -eu
OUT=/srv/pexi-outbox
NEWEST=$(ls -1d /var/lib/pexi/backup/2* 2>/dev/null | tail -1)
[ -n "$NEWEST" ] && [ -f "$NEWEST/manifest.tsv" ] || { echo "outbox: no complete nightly backup" >&2; exit 1; }
rm -rf "$OUT/nightly.tmp"
mkdir -p "$OUT"
cp -al "$NEWEST" "$OUT/nightly.tmp" 2>/dev/null || cp -a "$NEWEST" "$OUT/nightly.tmp"
chown -R ubuntu:ubuntu "$OUT/nightly.tmp"
rm -rf "$OUT/nightly"
mv "$OUT/nightly.tmp" "$OUT/nightly"
basename "$NEWEST" > "$OUT/nightly/NAME"
echo "outbox: $(basename "$NEWEST") ready"
