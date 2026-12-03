#!/bin/sh
# Run examples/runtime-registration/demo.sh (with bubblewrap) while a live TUI
# in tmux and a headless Chromium page watch the same daemon; captures land in
# OUT_DIR. Run inside the toolbox from anywhere in the repo.
# usage: run_live_demo.sh OUT_DIR
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(git -C "$HERE" rev-parse --show-toplevel)
OUT=$(mkdir -p "$1" && cd "$1" && pwd)
CHROMIUM=${CHROMIUM:-/usr/lib64/chromium-browser/headless_shell}
cd "$ROOT"
go build -o "$OUT/flipctl-tui" ./cmd/flipctl-tui
STOP="$OUT/.stop"
"$HERE/tui_tmux.sh" "$OUT/flipctl-tui" http://localhost:8080 "$OUT" "$STOP" & T=$!
node "$HERE/web_live.mjs" "$CHROMIUM" http://localhost:8080 "$OUT" "$STOP" & W=$!
COMPOSE="podman-compose --podman-path $HERE/../shim/podman" DEMO_SANDBOX=bwrap DEMO_PAUSE=3 OUT="$OUT/demo" \
  ./examples/runtime-registration/demo.sh > "$OUT/demo.log" 2>&1 || echo "demo failed: $?"
touch "$STOP"; wait $T $W || true
ls "$OUT"
