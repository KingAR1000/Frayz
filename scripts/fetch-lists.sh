#!/usr/bin/env bash
# Downloads the filter lists that are bundled into the build. They are not kept
# in this repository because they change daily and carry their own licenses.
. "$(dirname "$0")/common.sh"

dest="$FRAYZ_TREE/browser/components/frayz/shields/lists"
mkdir -p "$dest"
fetch() {
  curl -fL --retry 3 -o "$dest/$1.tmp" "$2"
  [ "$(wc -c < "$dest/$1.tmp")" -gt 10240 ] || { echo "$1 looks truncated" >&2; exit 1; }
  mv "$dest/$1.tmp" "$dest/$1"
}
fetch easylist.txt "https://easylist.to/easylist/easylist.txt"
fetch easyprivacy.txt "https://easylist.to/easylist/easyprivacy.txt"
fetch peterlowe.txt "https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=1&mimetype=plaintext"
wc -l "$dest"/*.txt
