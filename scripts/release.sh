#!/usr/bin/env bash
# Usage: FRAYZ_UPDATE_KEY=/path/to/primary.key scripts/release.sh <version> [config]
# Builds the browser and every Linux release file in dist/: tar.xz, .deb, .rpm, .AppImage,
# the signed update (.mar), SHA256SUMS, and the update manifest in website/.
. "$(dirname "$0")/common.sh"

version="$1"
config="${2:-linux-release}"
# One build ID for the binaries and the update manifest, or the browser would
# keep being offered the update it already has.
MOZ_BUILD_DATE="$(date -u +%Y%m%d%H%M%S)"
export MOZ_BUILD_DATE
# apply.sh resets the tree, so stop if it holds edits that patches/ and src/ do not.
unsaved="$(
  enter_tree
  git diff HEAD --name-only | while read -r f; do
    if [ -e "$FRAYZ_ROOT/src/$f" ]; then
      cmp -s "$f" "$FRAYZ_ROOT/src/$f"
    else
      git diff HEAD --no-color -- "$f" | cmp -s - "$FRAYZ_ROOT/patches/$(echo "$f" | tr '/' '-').patch"
    fi || echo "$f"
  done
  git ls-files --others --exclude-standard -- ':!browser/components/frayz/shields/lists' |
    while read -r f; do cmp -s "$f" "$FRAYZ_ROOT/src/$f" || echo "$f"; done
)"
[ -z "$unsaved" ] ||
  { printf 'Unsaved edits in the Firefox tree; export or discard them first:\n%s\n' "$unsaved" >&2; exit 1; }
"$FRAYZ_ROOT/scripts/apply.sh"
"$FRAYZ_ROOT/scripts/build.sh" "$config"
"$FRAYZ_ROOT/scripts/package.sh" "$config"
tarball="$FRAYZ_ROOT/dist/frayz-$version-linux-x86_64.tar.xz"
cp "$FRAYZ_TREE"/obj-frayz/dist/frayz-*.linux-x86_64.tar.xz "$tarball"
"$FRAYZ_ROOT/scripts/package-linux.sh" "$tarball" "$version"
"$FRAYZ_ROOT/scripts/make-update.sh" "$version"
cd "$FRAYZ_ROOT/dist"
sha256sum frayz-"$version"-* > SHA256SUMS
