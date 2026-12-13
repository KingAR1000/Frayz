#!/usr/bin/env bash
. "$(dirname "$0")/common.sh"
cd "$FRAYZ_TREE"
exec ./mach --no-interactive bootstrap --application-choice browser
