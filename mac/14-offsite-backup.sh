#!/bin/sh
# mac/14-offsite-backup.sh -- R07: an ENCRYPTED copy of the nightly backup that lives off this Mac.
#
# Why: the nightly backup (mac/07-backup.sh) sits on the same disk as the live data. A dead SSD, a
# theft or a fire takes both. restic encrypts on this Mac before anything leaves it, so the
# destination never sees a readable shopper phone id, photo or database.
#
#   mac/14-offsite-backup.sh              copy the newest nightly backup, check, prune
#   mac/14-offsite-backup.sh --dry-run    say what it would do, touch nothing
#   mac/14-offsite-backup.sh --init       one time: create the restic repository (needs the destination to exist)
#
# Config (mac/config.env):
#   SHIN_RESTIC_REPOSITORY     where the copies go, e.g. /Volumes/BackupDisk/shin-restic, sftp:user@host:/srv/shin,
#                              b2:bucket:shin, s3:s3.amazonaws.com/bucket/shin. Jamin picks it (docs/readiness/needs-jamin.md).
#   SHIN_RESTIC_PASSWORD_FILE  file holding the repository password, mode 600, owned by worker. The ONLY copy of
#                              this password on this Mac; the master copy is in Jamin's password manager. A repository
#                              without its password is unreadable by design.
#   RESTIC_BIN                 optional, path to restic (default: restic on PATH)
#   SHIN_OFFSITE_MAX_AGE_H     optional, the newest nightly backup must be younger than this (default 36)
#
# Retention in the repository: every snapshot from the last 15 days (restic forget --keep-within 15d --prune), the
# same "about 15 days" the privacy policy tells shoppers. The
# nightly folder on this Mac keeps its own 14 nights (07-backup.sh).
#
# Loud failure: health marker `offsite` (mac/lib/health.sh). The EXIT trap makes every early exit
# leave offsite.FAILED, so a missing password file or an unreachable destination is never only a log line.
# Not verified on a Mac from this PC: restic's exact messages. The script only relies on restic's exit status.

set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
# Retired on this machine (the Oracle server runs it since 2026-11-28): a marker file, not root, switches a
# system daemon off when nobody can type the Mac password. Remove the marker to bring the job back.
[ -e "$SCRIPT_DIR/../.mac-retired/offsite" ] && { echo "offsite: retired on this machine (marker $SCRIPT_DIR/../.mac-retired/offsite)"; exit 0; }
DRY=0
INIT=0
for _a in "$@"; do
  case "$_a" in
    --dry-run) DRY=1 ;;
    --init) INIT=1 ;;
    *) echo "14-offsite-backup.sh: unknown argument '$_a'" >&2; exit 2 ;;
  esac
done

CONFIG_FILE="${SHIN_CONFIG_FILE:-$SCRIPT_DIR/config.env}"
if [ -f "$CONFIG_FILE" ]; then
  set -a
  . "$CONFIG_FILE"
  set +a
fi
# shellcheck source=lib/health.sh
. "$SCRIPT_DIR/lib/health.sh"

DONE=0
if [ "$DRY" = 0 ]; then
  trap '_rc=$?; if [ "$DONE" != 1 ]; then health_fail offsite "14-offsite-backup.sh stopped before it finished (exit $_rc); see mac/logs/offsite.err.log"; fi' EXIT
fi

die() {
  echo "14-offsite-backup.sh: $1" >&2
  if [ "$DRY" = 1 ]; then
    echo "14-offsite-backup.sh: (dry run) this would be a FAILURE" >&2
  fi
  exit 1
}

RESTIC="${RESTIC_BIN:-restic}"
command -v "$RESTIC" >/dev/null 2>&1 || die "restic not found ($RESTIC). Install it: brew install restic (needs-jamin.md step)"
[ -n "${SHIN_RESTIC_REPOSITORY:-}" ] || die "SHIN_RESTIC_REPOSITORY is not set in config.env (Jamin picks the destination)"
[ -n "${SHIN_RESTIC_PASSWORD_FILE:-}" ] || die "SHIN_RESTIC_PASSWORD_FILE is not set in config.env"
[ -f "$SHIN_RESTIC_PASSWORD_FILE" ] || die "password file $SHIN_RESTIC_PASSWORD_FILE does not exist"
[ -s "$SHIN_RESTIC_PASSWORD_FILE" ] || die "password file $SHIN_RESTIC_PASSWORD_FILE is empty"
[ -n "${SHIN_BACKUP_DIR:-}" ] || die "SHIN_BACKUP_DIR is not set"
[ -d "$SHIN_BACKUP_DIR" ] || die "SHIN_BACKUP_DIR $SHIN_BACKUP_DIR does not exist"

RESTIC_REPOSITORY=$SHIN_RESTIC_REPOSITORY
RESTIC_PASSWORD_FILE=$SHIN_RESTIC_PASSWORD_FILE
export RESTIC_REPOSITORY RESTIC_PASSWORD_FILE

if [ "$INIT" = 1 ]; then
  if [ "$DRY" = 1 ]; then
    echo "14-offsite-backup.sh (dry run): would run: $RESTIC init   (repository $RESTIC_REPOSITORY)"
    exit 0
  fi
  "$RESTIC" init || die "restic init failed"
  DONE=1
  echo "14-offsite-backup.sh: repository created. Write the password somewhere that is not this Mac."
  exit 0
fi

# Newest nightly folder: names are YYYYmmdd-HHMMSS, so the last in sort order is the newest.
NEWEST=''
for _d in "$SHIN_BACKUP_DIR"/[0-9]*-[0-9]*; do
  [ -d "$_d" ] && NEWEST=$_d
done
[ -n "$NEWEST" ] || die "no nightly backup found in $SHIN_BACKUP_DIR (has 07-backup.sh ever succeeded?)"
[ -f "$NEWEST/manifest.tsv" ] || die "newest backup $NEWEST has no manifest.tsv (an incomplete backup is never copied off-site)"

# Age: the stamp in the folder name is local time. Compare against the manifest file's own mtime
# so no date arithmetic on names is needed. find -mmin works on macOS and Git Bash.
MAX_H="${SHIN_OFFSITE_MAX_AGE_H:-36}"
MAX_MIN=$((MAX_H * 60))
if [ -z "$(find "$NEWEST/manifest.tsv" -mmin "-$MAX_MIN" 2>/dev/null)" ]; then
  die "newest nightly backup ($NEWEST) is older than $MAX_H hours: last night's backup did not happen, so there is nothing fresh to copy"
fi

if [ "$DRY" = 1 ]; then
  echo "14-offsite-backup.sh (dry run): would copy $NEWEST"
  echo "  into restic repository $RESTIC_REPOSITORY (password file $RESTIC_PASSWORD_FILE)"
  echo "  then: restic check, restic forget --keep-within 15d --prune"
  echo "  and record health marker offsite"
  exit 0
fi

# The snapshot names the machine that made it: the Mac keeps its old name (its history stays one group), any other
# box (the Oracle server since 2026-11-28) uses its own host name, so a restore can tell the two apart.
if [ "$(uname -s)" = Darwin ]; then SNAP_HOST=shin-mac; else SNAP_HOST=$(hostname -s 2>/dev/null || hostname); fi
trap 'exit 143' TERM INT HUP # so the health mark above is written when the unit's time limit ends it
# A copy that was killed leaves its lock, and every later night then failed at the check and called the repository damaged
# (D-319). Only locks of processes that are gone are taken away.
"$RESTIC" unlock --quiet || die "restic unlock failed (destination unreachable or wrong password file)"
echo "14-offsite-backup.sh: copying $NEWEST (as host $SNAP_HOST)"
(
  cd "$NEWEST"
  "$RESTIC" backup . --tag shin-nightly --host "$SNAP_HOST" --quiet
) || die "restic backup failed (destination unreachable, wrong password file, or repository not initialised: run --init once)"

echo "14-offsite-backup.sh: checking the repository"
"$RESTIC" check --retry-lock 20m || die "restic check failed: the off-site repository is damaged; do not prune, investigate"

echo "14-offsite-backup.sh: pruning old snapshots"
"$RESTIC" forget --retry-lock 20m --tag shin-nightly --keep-within 15d --prune --quiet || die "restic forget/prune failed (the new copy IS stored; only the clean-up failed)"

# THE CATALOGUE (D-302). It is in no nightly backup (4.5 GB) and changes about once a week, so it goes off-site when it has
# changed since the last copy that worked, at most every six days, two copies kept. Restore:
#   restic restore latest --tag pexi-catalogue --target DIR
CATMARK="$SHIN_BACKUP_DIR/.catalogue-offsite"
if [ "$(uname -s)" != Darwin ] && [ -n "${SHIN_CATALOGUE:-}" ] && [ -f "$SHIN_CATALOGUE" ] \
  && { [ ! -f "$CATMARK" ] || { [ -n "$(find "$CATMARK" -mmin +8640)" ] && { [ "$SHIN_CATALOGUE" -nt "$CATMARK" ] || [ "$SHIN_CATALOGUE-wal" -nt "$CATMARK" ]; }; }; }; then
  CATDIR="$SHIN_BACKUP_DIR/.catalogue-copy"
  rm -rf "$CATDIR"
  mkdir -p "$CATDIR"
  trap '_rc=$?; rm -rf "$CATDIR"; if [ "$DONE" != 1 ]; then health_fail offsite "14-offsite-backup.sh stopped before it finished (exit $_rc); see mac/logs/offsite.err.log"; fi' EXIT
  # Twice the file must be free: the copy, and as much again left for the live data.
  FREE_KB=$(df -Pk "$SHIN_BACKUP_DIR" | awk 'NR==2{print $4}')
  NEED_KB=$(( $(wc -c < "$SHIN_CATALOGUE") / 512 ))
  [ "$FREE_KB" -gt "$NEED_KB" ] || die "no room to copy the catalogue ($FREE_KB KB free, $NEED_KB wanted; tonight's backup IS stored)"
  echo "14-offsite-backup.sh: copying the catalogue"
  touch "$CATDIR/started"
  CATFROM="$SHIN_CATALOGUE" CATTO="$CATDIR/catalogue.db" "${NODE_BIN:-node}" --no-warnings -e '
    const { DatabaseSync } = require("node:sqlite");
    const from = new DatabaseSync(process.env.CATFROM, { readOnly: true });
    const n = from.prepare("SELECT count(*) n FROM product").get().n;
    from.exec("VACUUM INTO \x27" + process.env.CATTO.replace(/\x27/g, "\x27\x27") + "\x27");
    const to = new DatabaseSync(process.env.CATTO, { readOnly: true });
    const m = to.prepare("SELECT count(*) n FROM product").get().n;
    const ok = to.prepare("PRAGMA quick_check(1)").get().quick_check;
    if (m < n || m === 0 || ok !== "ok") { console.error("catalogue copy is wrong: " + m + " of " + n + " rows, " + ok); process.exit(1); }
  ' || die "the catalogue copy failed (tonight's backup IS stored)"
  ( cd "$CATDIR" && "$RESTIC" backup catalogue.db --tag pexi-catalogue --host "$SNAP_HOST" --quiet ) || die "restic backup of the catalogue failed (tonight's backup IS stored)"
  mv "$CATDIR/started" "$CATMARK"
  "$RESTIC" forget --retry-lock 20m --tag pexi-catalogue --group-by tags --keep-last 2 --prune --quiet || die "restic forget of old catalogues failed (the new copy IS stored)"
  rm -rf "$CATDIR"
fi

# HOW FULL THE REPOSITORY IS (2026-12-04). The repository is a Cloudflare R2 bucket on its free allowance (10 GB stored,
# from memory of Cloudflare's pricing page, not re-read that day); past it, storage is billed. It held 1.1 GB before the
# weekly catalogue copy joined it. Past SHIN_OFFSITE_MAX_GB (default 7) this run fails loudly, so there are weeks to act
# before any bill. The copy above IS stored either way.
MAX_GB=${SHIN_OFFSITE_MAX_GB:-7}
STATS=$("$RESTIC" stats --mode raw-data --json 2>/dev/null) || die "could not read the repository's size (tonight's copy IS stored)"
STORED=$(printf '%s' "$STATS" | sed -n 's/.*"total_size":\([0-9][0-9]*\).*/\1/p')
[ -n "$STORED" ] || die "the repository's size was not in restic's answer (tonight's copy IS stored)"
[ "$STORED" -le $((MAX_GB * 1000000000)) ] || die "the off-site repository holds $STORED bytes, over its ${MAX_GB} GB line (free allowance 10 GB): shrink it before it bills (tonight's copy IS stored)"
echo "14-offsite-backup.sh: repository $STORED bytes of a ${MAX_GB} GB line"

DONE=1
health_ok offsite "copied $(basename "$NEWEST") to $RESTIC_REPOSITORY"
echo "14-offsite-backup.sh: OK"
