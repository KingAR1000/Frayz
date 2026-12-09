#!/usr/bin/env bash
# Usage: scripts/build.sh [linux|linux-release|windows|windows-release] [mach build args...]
. "$(dirname "$0")/common.sh"

config="${1:-linux}"
shift || true
export MOZCONFIG="$FRAYZ_ROOT/mozconfigs/$config"
[ -f "$MOZCONFIG" ] || { echo "Unknown config: $config" >&2; exit 1; }
# One fixed build ID per run: the update manifest must carry the ID compiled into the browser.
case "$config" in *-release) export MOZ_BUILD_DATE="${MOZ_BUILD_DATE:-$(date -u +%Y%m%d%H%M%S)}" ;; esac
cd "$FRAYZ_TREE"
./mach build "$@"
