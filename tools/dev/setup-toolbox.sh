#!/bin/sh
# Everything installed in the `dev` toolbox during this work (never on the
# Fedora Atomic host). usage: toolbox run -c dev tools/dev/setup-toolbox.sh
set -eu
sudo dnf install -y golang make git gh nmap iputils nodejs pnpm podman-compose podman-remote \
  bubblewrap tmux chromium-headless util-linux-script ShellCheck
python3 -m venv "${VENV:-$HOME/.local/share/flipctl-dev-venv}" && "${VENV:-$HOME/.local/share/flipctl-dev-venv}/bin/pip" install -q pyte
echo "gh auth status:"; gh auth status || echo "run: gh auth login"
