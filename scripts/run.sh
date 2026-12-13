#!/usr/bin/env bash
. "$(dirname "$0")/common.sh"
export MOZCONFIG="$FRAYZ_ROOT/mozconfigs/${FRAYZ_CONFIG:-linux}"
cd "$FRAYZ_TREE"
exec ./mach run "$@"
