# Sourced by the other scripts.
set -euo pipefail
FRAYZ_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export FRAYZ_ROOT
. "$FRAYZ_ROOT/upstream.env"
FRAYZ_WORK="${FRAYZ_WORK:-$FRAYZ_ROOT/build}"
FRAYZ_TREE="${FRAYZ_TREE:-$FRAYZ_WORK/$FIREFOX_DIR}"

# Stops unless $FRAYZ_TREE is its own git repository, so git commands run there
# can never act on an enclosing checkout.
enter_tree() {
  cd "$FRAYZ_TREE"
  if [ "$(git rev-parse --show-toplevel 2>/dev/null)" != "$(pwd -P)" ]; then
    echo "$FRAYZ_TREE is not a complete Firefox checkout; delete it and run scripts/fetch.sh" >&2
    exit 1
  fi
}
