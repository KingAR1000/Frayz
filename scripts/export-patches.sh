#!/usr/bin/env bash
# Writes one patch per modified Firefox file against HEAD into patches/.
# Files that src/ replaces outright (binary ones) are skipped.
. "$(dirname "$0")/common.sh"

enter_tree
rm -f "$FRAYZ_ROOT"/patches/*.patch
git diff HEAD --name-only | while read -r f; do
  [ -e "$FRAYZ_ROOT/src/$f" ] && continue
  git diff HEAD --no-color -- "$f" > "$FRAYZ_ROOT/patches/$(echo "$f" | tr '/' '-').patch"
done
echo "Exported $(ls "$FRAYZ_ROOT"/patches/*.patch 2>/dev/null | wc -l) patches"
cd "$FRAYZ_TREE"
tree_state > .git/frayz-saved
