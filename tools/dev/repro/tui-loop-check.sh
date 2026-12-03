#!/bin/sh
# Reproduces the upstream PR 4 TUI reconnect loop (fixed by tui-sse-resume):
# counts requests the TUI makes through a proxy after one view.changed.
# Before the fix: thousands in 3s. After: ~5.
# usage (inside the toolbox, from the repo): tools/dev/repro/tui-loop-check.sh
set -eu
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(git -C "$HERE" rev-parse --show-toplevel)
TMP=$(mktemp -d); cd "$ROOT"
go build -o "$TMP/flipctld" ./cmd/flipctld && go build -o "$TMP/flipctl-tui" ./cmd/flipctl-tui && go build -o "$TMP/countproxy" "$HERE/countproxy.go"
"$TMP/flipctld" -addr 127.0.0.1:18090 >"$TMP/d.log" 2>&1 & D=$!
"$TMP/countproxy" http://127.0.0.1:18090 127.0.0.1:18091 2>"$TMP/proxy.log" & PX=$!
sleep 0.5
( sleep 2; curl -s -XPOST 127.0.0.1:18090/api/v1/sessions/s-1/actions -H 'content-type: application/json' \
  -d '{"actionId":"app.open","viewId":"home-app-list","revision":1,"params":{"appId":"network.ping"}}' -o /dev/null -w 'action %{http_code}\n' ) &
python3 -I "$HERE/ptyrun.py" 5 "$TMP/tui.out" "$TMP/flipctl-tui" -addr http://127.0.0.1:18091
echo "proxied requests (last counter line):"; tail -1 "$TMP/proxy.log"
kill $D $PX
