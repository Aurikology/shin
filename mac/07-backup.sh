#!/bin/sh
# mac/07-backup.sh -- item 1g, first half.
#
# A REAL, RUNNABLE nightly backup. Backs up every database and store the
# running server writes at runtime, into $SHIN_BACKUP_DIR/<timestamp>/,
# plus a manifest.tsv (file, size, per-table row counts) that
# mac/07-restore.sh checks a restore against.
#
# What this covers, read from settings/src/index.ts (the one place every
# SHIN_* env var the live code reads is listed) and mac/config.env.example:
#   sqlite databases (VACUUM INTO, see below): SHIN_SCANS, SHIN_REPEAT_CACHE,
#     SHIN_PEOPLE_DB, SHIN_PRICES, SHIN_CORRECTIONS, SHIN_GAPS,
#     SHIN_USER_CATALOGUE
#   small JSON stores (plain copy): SHIN_SPEND_CAP_STORE_PATH,
#     SHIN_RANGE_ASK_STORE_PATH
#   the access log (plain copy): SHIN_ACCESS_LOG
#   folders of image files (plain copy): SHIN_PHOTOS, SHIN_SHUTTER_DIR
#
# What this SKIPS, on purpose: SHIN_CATALOGUE (catalogue.db). It is
# read-only at runtime -- nothing in app/, price/ or catalogue/'s runtime
# code writes to it, only the offline load/embed/infer scripts do, and none
# of those run on the beta Mac -- and it is ~4 GB, which would make a
# nightly backup take longer than the night. If it is ever lost, it is
# reacquired the same way mac/04-catalogue-acquire.md describes, not
# restored from here.
#
# A var not set in mac/config.env is treated as "not configured on this
# deployment" and skipped (noted in the manifest), not as a failure -- this
# is also what lets a small test config back up just the two or three
# stores it actually created. A var that IS set but whose file is missing
# IS a failure: it means a database the server is supposed to be writing
# is not there, and the script exits non-zero rather than silently
# producing a partial backup that looks complete.
#
# Each sqlite database is opened read-only and copied with SQLite's own
# VACUUM INTO (node:sqlite's DatabaseSync, since node is always present on
# this box -- the server itself requires it). VACUUM INTO is SQLite's
# supported online-backup equivalent to the old `sqlite3 db .backup`
# command: it reads a consistent snapshot even while the server holds the
# file open in WAL mode (catalogue/src/schema.ts, catalogue/src/gaps.ts and
# app/src/scans.ts all set PRAGMA journal_mode = WAL). A plain `cp` of a
# live .db file can copy it mid-write and silently produce a torn,
# unusable copy -- this script never does that to a .db file. Image files
# in the photos/shutter folders do not have this problem (a JPEG is
# written once, atomically, by the shutter/photo code, then never touched
# again) so those are a plain recursive copy, which item 5 of the brief
# that asked for this script explicitly allows.
#
# The two small JSON stores (spend-cap.json, range-ask.json) and the
# access log are also plain copies. This is a considered simplification,
# not an oversight: VACUUM INTO is a SQLite operation and does not apply
# to a JSON file, these files are small and written rarely (a spend
# increment, a monthly cap reset, one log line per request) compared to a
# live WAL database under constant read/write traffic, and a torn read of
# a single small write is a real but much smaller risk than of a live
# multi-file WAL database. If that risk ever matters, the fix is the
# app writing these through write-then-rename, not this script.
#
# Usage:
#   mac/07-backup.sh [path-to-config.env]
# With no argument, sources mac/config.env next to this script (the same
# convention every other mac/*.sh script uses). Every var above must be set
# there for a full production backup; an unset one is skipped, not failed.

set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
# Retired on this machine (the Oracle server runs it since 2026-11-28): a marker file, not root, switches a
# system daemon off when nobody can type the Mac password. Remove the marker to bring the job back.
[ -e "$SCRIPT_DIR/../.mac-retired/backup" ] && { echo "backup: retired on this machine (marker $SCRIPT_DIR/../.mac-retired/backup)"; exit 0; }

CONFIG_FILE="${1:-$SCRIPT_DIR/config.env}"
if [ -f "$CONFIG_FILE" ]; then
  set -a
  . "$CONFIG_FILE"
  set +a
fi

# R52 / R16: this job reports "worked" or "failed" to the health markers
# (mac/lib/health.sh, read by /api/health and the alarm), so a dead backup is not
# only a line in backup.err.log. The EXIT trap covers every early exit: whatever
# stops this script before the final line below leaves backup.FAILED behind.
# shellcheck source=lib/health.sh
. "$SCRIPT_DIR/lib/health.sh"
BACKUP_DONE=0
trap '_rc=$?; if [ "$BACKUP_DONE" != 1 ]; then health_fail backup "07-backup.sh stopped before it finished (exit $_rc); see mac/logs/backup.err.log"; fi' EXIT

if [ -z "${SHIN_BACKUP_DIR:-}" ]; then
  echo "07-backup.sh: SHIN_BACKUP_DIR is not set (fill it in config.env first)" >&2
  exit 1
fi

# A relative SHIN_BACKUP_DIR is refused outright, not silently resolved
# against whatever directory this happened to be launched from. This
# script both creates (mkdir -p) and DELETES (the pruning step's rm -rf)
# inside $SHIN_BACKUP_DIR -- a relative value landing on an unintended
# working directory is not a cosmetic bug, it is this script creating or
# deleting the wrong folder tree. Accepts a POSIX absolute path (/...,
# what config.env.example and every real Mac deployment use) or a Windows
# drive-letter absolute path (C:/..., only ever seen running this script
# under Git Bash for a test on this PC, never in production).
case "$SHIN_BACKUP_DIR" in
  /*) ;;
  [A-Za-z]:/*) ;;
  *)
    echo "07-backup.sh: SHIN_BACKUP_DIR must be an absolute path, got '$SHIN_BACKUP_DIR' -- refusing to treat it as relative to the working directory" >&2
    exit 1
    ;;
esac

if ! command -v node >/dev/null 2>&1; then
  echo "07-backup.sh: node is not on PATH; node:sqlite is required for a live-safe backup" >&2
  exit 1
fi

NODE_NO_WARNINGS=1
export NODE_NO_WARNINGS

mkdir -p "$SHIN_BACKUP_DIR"
STAMP=$(date +%Y%m%d-%H%M%S)
DEST="$SHIN_BACKUP_DIR/$STAMP"
mkdir -p "$DEST"

FAILED=0
MANIFEST="$DEST/manifest.tsv"
TAB=$(printf '\t')
{
  printf '# shin backup manifest\n'
  printf '# created %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  printf '# type%sname%sfile%ssize_bytes%sextra\n' "$TAB" "$TAB" "$TAB" "$TAB"
} > "$MANIFEST"

# node:sqlite VACUUM INTO one database, then read back table:count pairs
# from the COPY (never the live source, so this never re-touches a live
# WAL file after the snapshot is taken). Single-quoted SQL literal,
# internal single quotes doubled, since VACUUM INTO needs a string
# literal, not a bareword/identifier.
#
# Read with a while loop, not $(cat <<'JS' ... ): macOS /bin/sh is bash 3.2,
# which misparses the quotes in this script when the here-document sits inside
# $( ), and every run died at this line (launch gaps item 3c).
BACKUP_ONE_JS=''
while IFS= read -r _js_line; do
  BACKUP_ONE_JS="$BACKUP_ONE_JS$_js_line
"
done <<'JS'
const { DatabaseSync } = require("node:sqlite");
const [src, dest] = process.argv.slice(1);
try {
  const db = new DatabaseSync(src, { readOnly: true });
  // R16: a damaged database is named BEFORE it is copied into 14 nights of backups, and
  // the copy is checked again below. VACUUM INTO can rebuild a clean-looking copy from a
  // damaged file, so the source check is the one that matters.
  const before = db.prepare("PRAGMA integrity_check").all().map((r) => String(Object.values(r)[0]));
  if (before.length !== 1 || before[0] !== "ok") {
    throw new Error("integrity_check on the live database failed: " + before.slice(0, 5).join(" | "));
  }
  const lit = dest.replace(/'/g, "''");
  db.exec("VACUUM INTO '" + lit + "'");
  db.close();
  const out = new DatabaseSync(dest, { readOnly: true });
  const after = out.prepare("PRAGMA integrity_check").all().map((r) => String(Object.values(r)[0]));
  if (after.length !== 1 || after[0] !== "ok") {
    throw new Error("integrity_check on the backup copy failed: " + after.slice(0, 5).join(" | "));
  }
  const tables = out.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
  ).all();
  const parts = [];
  for (const t of tables) {
    const row = out.prepare('SELECT COUNT(*) AS c FROM "' + t.name.replace(/"/g, '""') + '"').get();
    parts.push(t.name + ":" + row.c);
  }
  out.close();
  process.stdout.write(parts.length ? parts.join(",") : "-");
} catch (err) {
  process.stderr.write(String((err && err.stack) || err) + "\n");
  process.exit(1);
}
JS

backup_sqlite() {
  # $1 = manifest name  $2 = env var NAME holding the source path  $3 = dest filename
  _name=$1; _envvar=$2; _destfile=$3
  eval "_src=\${$_envvar:-}"
  if [ -z "$_src" ]; then
    echo "07-backup.sh: $_envvar not set; skipping $_name" >&2
    printf 'skipped\t%s\t-\t-\t%s not set\n' "$_name" "$_envvar" >> "$MANIFEST"
    return 0
  fi
  if [ ! -f "$_src" ]; then
    # The repeat cache held stored Gemini answers; Gemini left 2026-11-07, so the file may never exist
    # (the Mac's backup failed on it 2026-11-21; mac/nightly-checks.mjs OPTIONAL_IF_ABSENT, commit 1de1191).
    # Skipped and written in the manifest. Every other missing database still fails the night.
    if [ "$_envvar" = SHIN_REPEAT_CACHE ]; then
      echo "07-backup.sh: $_envvar=$_src does not exist; skipping retired $_name" >&2
      printf 'skipped\t%s\t%s\t-\tretired, file does not exist\n' "$_name" "$_src" >> "$MANIFEST"
      return 0
    fi
    echo "07-backup.sh: FAILED $_name -- $_envvar=$_src does not exist" >&2
    printf 'failed\t%s\t%s\t-\tsource missing\n' "$_name" "$_src" >> "$MANIFEST"
    FAILED=1
    return 0
  fi
  _destpath="$DEST/$_destfile"
  if _tables=$(node -e "$BACKUP_ONE_JS" "$_src" "$_destpath"); then
    _size=$(wc -c < "$_destpath" | tr -d ' ')
    printf 'database\t%s\t%s\t%s\t%s\n' "$_name" "$_destfile" "$_size" "$_tables" >> "$MANIFEST"
    echo "07-backup.sh: backed up $_name ($_src -> $_destfile, $_size bytes, tables: $_tables)"
  else
    echo "07-backup.sh: FAILED $_name -- VACUUM INTO $_src -> $_destpath (see node error above)" >&2
    printf 'failed\t%s\t%s\t-\tvacuum into failed\n' "$_name" "$_src" >> "$MANIFEST"
    FAILED=1
  fi
}

backup_file() {
  # Plain copy: JSON stores and the access log. $1 name $2 envvar $3 dest filename
  _name=$1; _envvar=$2; _destfile=$3
  eval "_src=\${$_envvar:-}"
  if [ -z "$_src" ]; then
    echo "07-backup.sh: $_envvar not set; skipping $_name" >&2
    printf 'skipped\t%s\t-\t-\t%s not set\n' "$_name" "$_envvar" >> "$MANIFEST"
    return 0
  fi
  if [ ! -f "$_src" ]; then
    echo "07-backup.sh: FAILED $_name -- $_envvar=$_src does not exist" >&2
    printf 'failed\t%s\t%s\t-\tsource missing\n' "$_name" "$_src" >> "$MANIFEST"
    FAILED=1
    return 0
  fi
  _destpath="$DEST/$_destfile"
  if cp "$_src" "$_destpath"; then
    _size=$(wc -c < "$_destpath" | tr -d ' ')
    printf 'file\t%s\t%s\t%s\t-\n' "$_name" "$_destfile" "$_size" >> "$MANIFEST"
    echo "07-backup.sh: backed up $_name ($_src -> $_destfile, $_size bytes)"
  else
    echo "07-backup.sh: FAILED $_name -- copy $_src -> $_destpath" >&2
    printf 'failed\t%s\t%s\t-\tcopy failed\n' "$_name" "$_src" >> "$MANIFEST"
    FAILED=1
  fi
}

backup_dir() {
  # Plain recursive copy: image folders. $1 name $2 envvar $3 dest subfolder name
  _name=$1; _envvar=$2; _destsub=$3
  eval "_src=\${$_envvar:-}"
  if [ -z "$_src" ]; then
    echo "07-backup.sh: $_envvar not set; skipping $_name" >&2
    printf 'skipped\t%s\t-\t-\t%s not set\n' "$_name" "$_envvar" >> "$MANIFEST"
    return 0
  fi
  if [ ! -d "$_src" ]; then
    echo "07-backup.sh: FAILED $_name -- $_envvar=$_src is not a directory" >&2
    printf 'failed\t%s\t%s\t-\tsource missing\n' "$_name" "$_src" >> "$MANIFEST"
    FAILED=1
    return 0
  fi
  _destpath="$DEST/$_destsub"
  if mkdir -p "$_destpath" && cp -R "$_src/." "$_destpath/"; then
    _count=$(find "$_destpath" -type f | wc -l | tr -d ' ')
    _size=$(find "$_destpath" -type f -exec wc -c {} + 2>/dev/null | awk '{sum+=$1} END {print sum+0}')
    printf 'folder\t%s\t%s\t%s\tfiles:%s\n' "$_name" "$_destsub" "$_size" "$_count" >> "$MANIFEST"
    echo "07-backup.sh: backed up $_name ($_src -> $_destsub/, $_count files, $_size bytes)"
  else
    echo "07-backup.sh: FAILED $_name -- copy $_src -> $_destpath" >&2
    printf 'failed\t%s\t%s\t-\tcopy failed\n' "$_name" "$_src" >> "$MANIFEST"
    FAILED=1
  fi
}

if [ -n "${SHIN_CATALOGUE:-}" ]; then
  echo "07-backup.sh: skipping SHIN_CATALOGUE ($SHIN_CATALOGUE) -- read-only at runtime, ~4 GB, reacquired per mac/04-catalogue-acquire.md, not backed up here" >&2
  printf 'skipped\tcatalogue\t%s\t-\tread-only, not backed up (item 1g)\n' "$SHIN_CATALOGUE" >> "$MANIFEST"
fi

backup_sqlite scans          SHIN_SCANS               scans.db
backup_sqlite repeat_cache   SHIN_REPEAT_CACHE        repeat-cache.db
backup_sqlite people         SHIN_PEOPLE_DB           people.db
backup_sqlite prices         SHIN_PRICES              prices.db
backup_sqlite corrections    SHIN_CORRECTIONS         corrections.db
backup_sqlite gaps           SHIN_GAPS                gaps.db
backup_sqlite user_catalogue SHIN_USER_CATALOGUE      user-catalogue.db
# The US names index (app/src/us-names-index.ts): read-only at runtime, rebuilt from Open Food Facts by
# catalogue/src/fetch_us_names.py. Backed up anyway (42 MB) so a lost file is a restore, not a 7.7 GB download.
# Same default path the server reads when SHIN_US_NAMES_INDEX is unset; a machine that never built it skips it.
US_NAMES_BACKUP_SRC=${SHIN_US_NAMES_INDEX:-$SCRIPT_DIR/../catalogue/data/us-names.db}
if [ -f "$US_NAMES_BACKUP_SRC" ]; then
  backup_sqlite us_names US_NAMES_BACKUP_SRC us-names.db
else
  printf 'skipped\tus_names\t%s\t-\tnot built on this machine\n' "$US_NAMES_BACKUP_SRC" >> "$MANIFEST"
fi

backup_file spend_cap   SHIN_SPEND_CAP_STORE_PATH  spend-cap.json
backup_file range_ask   SHIN_RANGE_ASK_STORE_PATH  range-ask.json
backup_file access_log  SHIN_ACCESS_LOG            access.log
# The pack-read store (its monthly spend count: losing it resets the cap) and the two answer logs beside the paid
# stores (every paid call, identify/src/*-store.ts). None was in any backup until 2026-11-28. A store is only made on
# its first call, so absent is noted, not failed.
for _pair in "pack_read:SHIN_PACK_READ_STORE_PATH:pack-read.json" "range_ask_answers:SHIN_RANGE_ASK_STORE_PATH:range-ask.answers.jsonl" "pack_read_answers:SHIN_PACK_READ_STORE_PATH:pack-read.answers.jsonl"; do
  _n=${_pair%%:*}; _rest=${_pair#*:}; _v=${_rest%%:*}; _dest=${_rest#*:}
  eval "_store=\${$_v:-}"
  case "$_dest" in *.answers.jsonl) _file="${_store%.json}.answers.jsonl" ;; *) _file="$_store" ;; esac
  if [ -n "$_store" ] && [ -f "$_file" ]; then
    EXTRA_FILE="$_file"; backup_file "$_n" EXTRA_FILE "$_dest"
  else
    printf 'skipped\t%s\t%s\t-\tnot made yet or %s unset\n' "$_n" "${_file:--}" "$_v" >> "$MANIFEST"
  fi
done
# The network salt (app/src/network-hash.ts): when SHIN_NETWORK_SALT is unset, the server makes one once and keeps it
# in <data>/network-salt. Losing it splits every shopper network in two, and a restore without it makes a new one.
# It was missing from every backup until 2026-11-28 (found seeding the Oracle server). Set in config instead: nothing to copy.
# Absent (a box whose server never started) is noted, not failed: the server's own watch (network_salt_missing) covers a lost one.
NETWORK_SALT_FILE="${SHIN_DATA_DIR:-}/network-salt"
if [ -n "${SHIN_NETWORK_SALT:-}" ]; then
  printf 'skipped\tnetwork_salt\t-\t-\tSHIN_NETWORK_SALT is set in config\n' >> "$MANIFEST"
elif [ -f "$NETWORK_SALT_FILE" ]; then
  backup_file network_salt NETWORK_SALT_FILE network-salt
else
  echo "07-backup.sh: no network salt at $NETWORK_SALT_FILE yet (the server makes it on first start); not copied" >&2
  printf 'skipped\tnetwork_salt\t%s\t-\tnot made yet\n' "$NETWORK_SALT_FILE" >> "$MANIFEST"
fi

backup_dir photos   SHIN_PHOTOS        photos
backup_dir shutter  SHIN_SHUTTER_DIR   shutter

# Keep the newest KEEP backups (7 since 2026-11-24, Jamin: the Mac disk was 97% full), remove older ones -- ONLY directory entries
# directly under $SHIN_BACKUP_DIR whose name matches this script's own
# timestamp pattern exactly (case is a full-string match, not a prefix or
# substring match), so this can never reach into a folder it did not
# create or touch anything outside $SHIN_BACKUP_DIR.
KEEP=7
# prices.db is nearly all of a night's folder and every load adds to it: seven full copies would have filled the server's
# disk in weeks. The newest KEEP_PRICES nights keep it (Jamin, 2026-12-25); older nights keep everything else, and the
# off-site copy holds 15 days of all of it. The manifest says so, so 07-restore.sh still proves an older night.
KEEP_PRICES=2
drop_old_prices() {
  _file="$1/prices.db"
  [ -f "$_file" ] || return 0
  _manifest="$1/manifest.tsv"
  if [ -f "$_manifest" ]; then
    awk -F'\t' -v OFS='\t' '$1=="database" && $2=="prices" {print "skipped", "prices", $3, "-", "older than the newest nights that keep it; see the off-site copy"; next} {print}' "$_manifest" > "$_manifest.new" &&
      mv -f -- "$_manifest.new" "$_manifest" || { echo "07-backup.sh: could not note it in $_manifest; prices.db left there" >&2; rm -f -- "$_manifest.new"; return 0; }
  fi
  echo "07-backup.sh: removing the old copy $_file"
  rm -f -- "$_file"
}
prune_old_backups() {
  _count=0
  for _d in $(ls -1 "$SHIN_BACKUP_DIR" 2>/dev/null | LC_ALL=C sort -r); do
    case "$_d" in
      [0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9][0-9][0-9])
        _count=$((_count + 1))
        if [ "$_count" -gt "$KEEP" ]; then
          _target="$SHIN_BACKUP_DIR/$_d"
          if [ -d "$_target" ]; then
            echo "07-backup.sh: pruning old backup $_target"
            rm -rf -- "$_target"
          fi
        elif [ "$_count" -gt "$KEEP_PRICES" ]; then
          drop_old_prices "$SHIN_BACKUP_DIR/$_d"
        fi
        ;;
      *)
        ;;
    esac
  done
}

# A failed night does NOT prune: the older folders are the last good copies, and a
# bad night must never be the thing that pushes one of them out (R52).
if [ "$FAILED" -ne 0 ]; then
  _names=$(awk -F'\t' '$1=="failed"{printf "%s ", $2}' "$MANIFEST")
  echo "07-backup.sh: one or more backups FAILED -- see above. Partial backup left at: $DEST (nothing pruned)" >&2
  BACKUP_DONE=1
  health_fail backup "night $STAMP: failed ${_names}(partial copy left at $DEST, nothing pruned)"
  exit 1
fi

prune_old_backups

echo "07-backup.sh: OK -- backup complete: $DEST"
echo "07-backup.sh: manifest: $MANIFEST"
# The last step, and only reached when everything above worked: the dated "last good backup" mark.
BACKUP_DONE=1
health_ok backup "night $STAMP ok: $DEST"
