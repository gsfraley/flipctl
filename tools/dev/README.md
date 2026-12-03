# Local dev harness (fork-only, not for upstream)

This branch (`tools/dev-harness`) is `runtime-plugin-registration` plus this
directory. It holds the tooling used to build and verify the runtime
registration proposal on a Fedora Atomic laptop. It is **not** part of any PR
and should never be proposed upstream. Context and decisions live in the fork's
"Working notes" issue.

All commands run **inside the `dev` toolbox** (`toolbox enter dev`) from
anywhere in the repo. Nothing is installed on the host.

| Path | What it is |
| --- | --- |
| `setup-toolbox.sh` | Installs every package used in the toolbox (Go, gh, nmap, iputils, Node/pnpm, podman-compose, bubblewrap, tmux, headless Chromium, `script`, ShellCheck) and a venv with `pyte`. |
| `shim/podman`, `shim/docker` | `podman` forwards to the host's podman via `flatpak-spawn --host`; `docker` maps `docker compose …` to `podman-compose --podman-path shim/podman` and everything else to podman. Put `tools/dev/shim` first on `PATH` to run PR 4's docker-based Make targets unmodified. |
| `each-commit.sh [BASE] [TIP]` | `go vet` + Go 1.22.12 tests on every commit from BASE (default `pr4`) to TIP (default `runtime-plugin-registration`) in a throwaway worktree. |
| `live/run_live_demo.sh OUT_DIR` | Runs `examples/runtime-registration/demo.sh` with bubblewrap while a live TUI (tmux) and a headless Chromium page watch the same daemon; writes the captures used in `docs/evidence/runtime-registration/`. |
| `live/tui_tmux.sh` | Live TUI capture: `tmux capture-pane` after every registry version change. |
| `live/web_live.mjs` | Live Web capture: one page load in headless Chromium over the DevTools protocol (Node 22 built-in WebSocket), a screenshot after every registry change, and a `timeOrigin` check proving no reload. |
| `live/tui_live.py` | Earlier pyte-based TUI capture (needs the venv). Superseded by `tui_tmux.sh`, kept because it is handy without tmux. |
| `repro/tui-loop-check.sh` | Reproduces the upstream PR 4 TUI reconnect loop: counts TUI requests through `repro/countproxy.go` after one `view.changed`. About 7,500 in 3 s on `pr4`, about 5 with the fix. To see the bug: `git checkout pr4 -- cmd/flipctl-tui` in a scratch worktree first. |
| `repro/ptyrun.py` | Minimal pty driver that answers the TUI's OSC 10/11 and cursor-position queries (Bubble Tea blocks without answers). |
| `pr-bodies/*.md` | The bullet-only bodies used for fork PRs 1–4. |

## Recipes

```bash
# PR 4's checks, the way CI runs them (CI uses VP=pnpm)
make check VP=pnpm && make ci-support VP=pnpm && go test -race ./...

# Container smokes through podman
PATH="$PWD/tools/dev/shim:$PATH" make docker-fake-smoke
PATH="$PWD/tools/dev/shim:$PATH" make arm64-userspace-smoke   # needs host qemu-aarch64 binfmt

# The demo through podman-compose
COMPOSE="podman-compose --podman-path $PWD/tools/dev/shim/podman" ./examples/runtime-registration/demo.sh
COMPOSE="podman-compose --podman-path $PWD/tools/dev/shim/podman" DEMO_SANDBOX=bwrap ./examples/runtime-registration/demo.sh

# Regenerate demo evidence
tools/dev/live/run_live_demo.sh /tmp/flipctl-live
```

## Gotchas learned the hard way

- `go test -race ./internal/api` needs `nmap` installed (CI installs it); one PR 4 test also scans `ya.ru` for real.
- Bubblewrap inside rootless podman on Fedora needs `label=disable` **and** relaxed `/proc` masking (`systempaths=unconfined`); that is what `examples/runtime-registration/compose.bwrap.yaml` sets. In the toolbox itself bwrap works as-is.
- `pkill -f <pattern>` from an agent shell can match and kill its own shell; use PIDs.
- `gh pr view --comments` without a TTY prints comments only; use `--json body,comments`.
- PR 4's smoke scripts write untracked artifacts to `docs/plans/`; do not commit them.
