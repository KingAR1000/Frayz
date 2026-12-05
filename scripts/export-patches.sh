#!/usr/bin/env bash
# Writes one patch per modified Firefox file against HEAD into patches/.
. "$(dirname "$0")/common.sh"

cd "$FRAYZ_TREE"
rm -f "$FRAYZ_ROOT"/patches/*.patch
git diff HEAD --name-only | while read -r f; do
  git diff HEAD --no-color -- "$f" > "$FRAYZ_ROOT/patches/$(echo "$f" | tr '/' '-').patch"
done
echo "Exported $(ls "$FRAYZ_ROOT"/patches/*.patch 2>/dev/null | wc -l) patches"
