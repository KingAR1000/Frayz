#!/usr/bin/env bash
# Downloads and unpacks the pinned Firefox source into $FRAYZ_WORK.
. "$(dirname "$0")/common.sh"

tarball="firefox-$FIREFOX_VERSION.source.tar.xz"
url="https://archive.mozilla.org/pub/firefox/releases/$FIREFOX_VERSION/source/$tarball"

mkdir -p "$FRAYZ_WORK"
cd "$FRAYZ_WORK"
if [ -d "$FRAYZ_TREE" ]; then
  echo "Source already present at $FRAYZ_TREE"
  exit 0
fi
curl -fL --retry 3 -o "$tarball" "$url"
echo "$FIREFOX_SHA256  $tarball" | sha256sum -c -
tar xf "$tarball"
rm "$tarball"
cd "$FRAYZ_TREE"
git init -q
git add -A . >/dev/null
git -c user.name=frayz -c user.email=frayz@localhost commit -qm "Firefox $FIREFOX_VERSION"
echo "Unpacked Firefox $FIREFOX_VERSION into $FRAYZ_TREE"
