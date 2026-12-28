#!/usr/bin/env bash
set -euo pipefail
[[ $(uname -m) == aarch64 && $EUID != 0 && -f /sys/fs/cgroup/cgroup.controllers ]] || { echo "Use an unprivileged Ubuntu ARM64 login with sudo and cgroup v2"; exit 1; }
sudo apt-get update
sudo apt-get install -y git curl ca-certificates xz-utils
sudo loginctl enable-linger "$USER"
repo=$HOME/jobsmith
if [[ ! -d $repo/.git ]]; then
  git clone https://github.com/Mayank-jangid007/jobsmith.git "$repo"
fi
cd "$repo"
systemctl --user stop jobsmith.service 2>/dev/null || true
git pull --ff-only
version=v24.11.0
archive=node-$version-linux-arm64.tar.xz
tmp=$(mktemp -d)
(
  cd "$tmp"
  for file in "$archive" SHASUMS256.txt; do
    curl -fsSLO "https://nodejs.org/dist/$version/$file"
  done
  grep "  $archive$" SHASUMS256.txt | sha256sum -c -
  mkdir -p "$HOME/.local/node"
  tar -xJf "$archive" --strip-components=1 -C "$HOME/.local/node"
  unlink "$archive"
  unlink SHASUMS256.txt
)
rmdir "$tmp"
export PATH="$HOME/.local/node/bin:$PATH"
npm ci
node node_modules/playwright/cli.js install --with-deps chromium
mkdir -p ~/.config/systemd/user
[[ -e ~/.config/jobsmith.env ]] || install -m 600 apps/agent/deploy/.env.example ~/.config/jobsmith.env
install -m 644 apps/agent/deploy/jobsmith.service ~/.config/systemd/user/
systemctl --user daemon-reload
echo "Set ~/.config/jobsmith.env before starting jobsmith.service"
