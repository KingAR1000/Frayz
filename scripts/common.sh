# Sourced by the other scripts.
set -euo pipefail
FRAYZ_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export FRAYZ_ROOT
. "$FRAYZ_ROOT/upstream.env"
FRAYZ_WORK="${FRAYZ_WORK:-$FRAYZ_ROOT/build}"
FRAYZ_TREE="${FRAYZ_TREE:-$FRAYZ_WORK/$FIREFOX_DIR}"
