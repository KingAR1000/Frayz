#!/usr/bin/env bash
# Resets the Firefox tree to the pristine release, then applies Frayz on top:
# patches/ changes existing Firefox files, src/ adds new ones.
. "$(dirname "$0")/common.sh"

enter_tree
git reset -q --hard HEAD
git clean -qfd -e obj-frayz -e mozconfig

shopt -s nullglob
for p in "$FRAYZ_ROOT"/patches/*.patch; do
  git apply --whitespace=nowarn "$p" || { echo "Failed to apply $(basename "$p")" >&2; exit 1; }
done
cp -a "$FRAYZ_ROOT/src/." "$FRAYZ_TREE/"
echo "Applied $(ls "$FRAYZ_ROOT"/patches/*.patch 2>/dev/null | wc -l) patches and the src/ overlay"
"$FRAYZ_ROOT/scripts/fetch-lists.sh"
python3 "$FRAYZ_ROOT/scripts/scrub-assets.py" "$FRAYZ_TREE"
tree_state > .git/frayz-saved
