#!/usr/bin/env bash
# Usage: scripts/package.sh [config]
# Produces the distributable archive (tar.xz on Linux, zip and installer on Windows) in dist/.
. "$(dirname "$0")/common.sh"

config="${1:-linux-release}"
export MOZCONFIG="$FRAYZ_ROOT/mozconfigs/$config"
cd "$FRAYZ_TREE"
./mach package
mkdir -p "$FRAYZ_ROOT/dist"
find obj-frayz/dist -maxdepth 2 \( -name 'frayz-*.tar.*' -o -name 'frayz-*.zip' -o -name 'frayz-*.installer.exe' \) -exec cp -v {} "$FRAYZ_ROOT/dist/" \;
