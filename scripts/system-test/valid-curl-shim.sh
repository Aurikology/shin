#!/bin/sh
# A curl that answers the bcldb download with a local made-up CSV ($VD_CSV) and writes the host down in $VD_LOG.
url=""; out=""; prev=""
for a in "$@"; do case "$prev" in -o) out="$a";; esac; case "$a" in http*) url="$a";; esac; prev="$a"; done
host=$(echo "$url" | sed -E 's#^https?://([^/:]+).*#\1#')
echo "ok $host" >> "$VD_LOG"
[ -n "$out" ] && cp "$VD_CSV" "$out"
exit 0
