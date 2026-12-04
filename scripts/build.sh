#!/usr/bin/env bash
# Usage: scripts/build.sh [linux|linux-release|windows|windows-release] [mach build args...]
. "$(dirname "$0")/common.sh"

config="${1:-linux}"
shift || true
export MOZCONFIG="$FRAYZ_ROOT/mozconfigs/$config"
[ -f "$MOZCONFIG" ] || { echo "Unknown config: $config" >&2; exit 1; }
cd "$FRAYZ_TREE"
./mach build "$@"
