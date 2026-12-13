#!/usr/bin/env bash
# Usage: FRAYZ_UPDATE_KEY=/path/to/primary.key scripts/release.sh <version> [config]
# Builds the browser and every Linux release file in dist/: tar.xz, .deb, .rpm, .AppImage,
# the signed update (.mar), SHA256SUMS, and the update manifest in website/.
. "$(dirname "$0")/common.sh"

version="$1"
config="${2:-linux-release}"
python3 "$FRAYZ_ROOT/scripts/sync-legal.py" --check
# One build ID for the binaries and the update manifest, or the browser would
# keep being offered the update it already has.
MOZ_BUILD_DATE="$(date -u +%Y%m%d%H%M%S)"
export MOZ_BUILD_DATE
# apply.sh resets the tree, so stop if it was edited since patches/ and src/ last matched it.
(
  enter_tree
  [ -z "$(git status --porcelain --untracked-files=all)" ] || [ "$(tree_state)" = "$(cat .git/frayz-saved 2>/dev/null)" ] || {
    echo "The Firefox tree has edits. Save them with scripts/export-patches.sh or discard them with scripts/apply.sh" >&2
    exit 1
  }
)
"$FRAYZ_ROOT/scripts/apply.sh"
"$FRAYZ_ROOT/scripts/build.sh" "$config"
"$FRAYZ_ROOT/scripts/package.sh" "$config"
tarball="$FRAYZ_ROOT/dist/frayz-$version-linux-x86_64.tar.xz"
cp "$FRAYZ_TREE"/obj-frayz/dist/frayz-*.linux-x86_64.tar.xz "$tarball"
"$FRAYZ_ROOT/scripts/package-linux.sh" "$tarball" "$version"
"$FRAYZ_ROOT/scripts/make-update.sh" "$version"
# FRAYZ_WINDOWS=1 also cross-builds the Windows installer, zip and signed update.
if [ -n "${FRAYZ_WINDOWS:-}" ]; then
  "$FRAYZ_ROOT/scripts/build.sh" windows-release
  "$FRAYZ_ROOT/scripts/package.sh" windows-release
  cp "$FRAYZ_TREE"/obj-frayz-win/dist/frayz-*.win64.installer.exe "$FRAYZ_ROOT/dist/frayz-$version-win64-setup.exe"
  cp "$FRAYZ_TREE"/obj-frayz-win/dist/frayz-*.win64.zip "$FRAYZ_ROOT/dist/frayz-$version-win64.zip"
  "$FRAYZ_ROOT/scripts/make-update.sh" "$version" windows
fi
cd "$FRAYZ_ROOT/dist"
sha256sum frayz-"$version"-* > SHA256SUMS
python3 "$FRAYZ_ROOT/scripts/ci/check-release.py" "$version" ${FRAYZ_WINDOWS:+--windows}
