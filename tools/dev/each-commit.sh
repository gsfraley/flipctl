#!/bin/sh
# go vet + Go 1.22 tests on every commit of the stack, in a throwaway worktree
# (never touches your checkout). usage: each-commit.sh [BASE] [TIP]
set -eu
BASE=${1:-pr4}; TIP=${2:-runtime-plugin-registration}
ROOT=$(git rev-parse --show-toplevel)
WT=$(mktemp -d)/wt
git -C "$ROOT" worktree add -q --detach "$WT" "$TIP"
trap 'git -C "$ROOT" worktree remove --force "$WT"' EXIT
cd "$WT"
for c in $(git rev-list --reverse "$BASE..$TIP"); do
  git checkout -q "$c"
  if go vet ./... >"$WT/../each.log" 2>&1 && GOTOOLCHAIN=go1.22.12 go test -count=1 ./... >>"$WT/../each.log" 2>&1; then r=PASS; else r=FAIL; fi
  echo "$r $(git log -1 --format='%h %s')"
done
