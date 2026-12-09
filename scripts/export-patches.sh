#!/usr/bin/env bash
# Writes one patch per modified Firefox file against HEAD into patches/.
# Files that src/ replaces outright (binary ones) are skipped.
. "$(dirname "$0")/common.sh"

enter_tree
rm -f "$FRAYZ_ROOT"/patches/*.patch
git diff HEAD --name-only | while read -r f; do
  [ -e "$FRAYZ_ROOT/src/$f" ] && continue
  grep -qxF "$f" "$FRAYZ_ROOT/scripts/scrub-assets.txt" && continue
  git diff HEAD --no-color -- "$f" > "$FRAYZ_ROOT/patches/$(echo "$f" | tr '/' '-').patch"
done
echo "Exported $(ls "$FRAYZ_ROOT"/patches/*.patch 2>/dev/null | wc -l) patches"

# New files and replaced binaries live in src/ and are not exported.
unsaved="$(
  { git diff HEAD --name-only
    git ls-files --others --exclude-standard -- ':!obj-frayz' ':!mozconfig' \
      ':!browser/components/frayz/shields/lists'
  } | while read -r f; do
    grep -qxF "$f" "$FRAYZ_ROOT/scripts/scrub-assets.txt" && continue
    [ -e "$FRAYZ_ROOT/src/$f" ] || git ls-files --error-unmatch -- "$f" >/dev/null 2>&1 || echo "$f"
    [ ! -e "$FRAYZ_ROOT/src/$f" ] || cmp -s "$f" "$FRAYZ_ROOT/src/$f" || echo "$f"
  done
)"
[ -z "$unsaved" ] || { printf 'Not exported; copy these to src/ yourself:\n%s\n' "$unsaved" >&2; exit 1; }
tree_state > .git/frayz-saved
