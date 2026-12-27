#!/usr/bin/env bash
# The server half of linux/try-words.mjs, run as root: one private round in a sandbox that cannot see Pexi's data, then nothing is left.
# The Claude key is the only thing taken from the settings file; it never leaves this machine and is never printed.
set -eu
DIR="$1"; ARGS="$2"
case "$DIR" in /opt/pexi-try/round-*) ;; *) echo "remote.sh: refusing $DIR" >&2; exit 1;; esac
case "$ARGS" in *[!A-Za-z0-9+/=]*) echo "remote.sh: bad arguments" >&2; exit 1;; esac
KEY="$DIR.key"
trap 'rm -rf -- "$DIR" "$KEY"' EXIT
trap 'exit 130' HUP INT TERM PIPE
exec 9>/run/pexi-try.lock
flock -n 9 || { echo "another round is running; try again when it is done" >&2; exit 75; }

# The deploy checker's own lock, held for the whole round: its gate has timing tests in it, and it replaces the libraries this round
# borrows. A push that lands meanwhile is picked up at the first check after the round (at most RuntimeMaxSec below).
exec 8>>/opt/pexi/state/deploy.lock
if ! flock -w 5 8; then
  echo "a push is being tested on the server; the round starts after it"
  # The line each 20 s is also how a dropped connection is noticed: with nobody reading, the round ends here and asks nothing.
  TRIES=0
  until flock -w 20 8; do
    TRIES=$((TRIES + 1))
    [ "$TRIES" -ge 120 ] && { echo "still being tested after 40 minutes; giving up" >&2; exit 75; }
    echo "waiting for the push's test, $((TRIES * 20)) s"
  done
fi

( umask 077; grep -m1 '^ANTHROPIC_API_KEY=' /etc/pexi/pexi.env > "$KEY" )
chown -R pexi:pexi "$DIR"
mkdir -p "$DIR/data"; chown pexi:pexi "$DIR/data"
BINDS=()
for P in app identify catalogue spine price; do
  if [ -d "/opt/pexi/live/$P/node_modules" ]; then
    mkdir -p "$DIR/$P/node_modules"
    BINDS+=(-p "BindReadOnlyPaths=/opt/pexi/live/$P/node_modules:$DIR/$P/node_modules")
  fi
done
systemd-run --quiet --wait --pipe --collect --unit="pexi-try-$$" \
  -p User=pexi -p Group=pexi -p UMask=0077 -p WorkingDirectory="$DIR" -p EnvironmentFile="$KEY" \
  -p Environment="TRY_DATA=$DIR/data NODE_NO_WARNINGS=1 PATH=/usr/local/bin:/usr/bin:/bin" \
  -p ProtectSystem=strict -p ReadWritePaths="$DIR/data" -p ProtectHome=yes -p PrivateTmp=yes -p NoNewPrivileges=yes \
  -p InaccessiblePaths="/var/lib/pexi /etc/pexi /opt/pexi" "${BINDS[@]}" \
  -p Nice=10 -p CPUWeight=20 -p MemoryMax=2G -p RuntimeMaxSec=600 \
  /bin/sh -c 'if ls /var/lib/pexi >/dev/null 2>&1 || ls /etc/pexi >/dev/null 2>&1 || touch /var/lib/try-words 2>/dev/null; then echo "the sandbox is open to real data; nothing was asked" >&2; exit 1; fi; exec /usr/local/bin/node linux/try-words/run.mjs "$1"' sh "$ARGS"
