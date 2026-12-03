#!/bin/sh
# Run flipctl-tui in a detached tmux session and capture the pane every time
# the daemon's registry version changes.
# usage: tui_tmux.sh TUI_BINARY BASE_URL OUT_DIR STOP_FILE
TUI=$1; BASE=$2; OUT=$3; STOP=$4; S=flipctl-live
mkdir -p "$OUT"
ver() { curl -fsS "$BASE/api/v1/plugins" 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin)["registryVersion"])' 2>/dev/null; }
until [ -n "$(ver)" ]; do sleep 0.5; done
tmux kill-session -t $S 2>/dev/null
tmux new-session -d -s $S -x 140 -y 48 "TERM=xterm-256color $TUI -addr $BASE"
sleep 2; tmux capture-pane -p -t $S > "$OUT/tui-live-00-start.txt"
last=$(ver); n=0; changed=""
while [ ! -e "$STOP" ]; do
  sleep 0.2; v=$(ver)
  if [ -n "$v" ] && [ "$v" != "$last" ]; then last=$v; changed=$(date +%s%N); fi
  if [ -n "$changed" ] && [ $(( ($(date +%s%N) - changed) / 1000000 )) -gt 1000 ]; then
    n=$((n+1)); tmux capture-pane -p -t $S > "$OUT/tui-live-$(printf %02d $n)-registry-v$last.txt"; changed=""
  fi
done
tmux kill-session -t $S
