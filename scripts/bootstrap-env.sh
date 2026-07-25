#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if ! command -v bun >/dev/null 2>&1; then
  echo "[stl] Installing Bun..."
  curl -fsSL https://bun.sh/install | bash
  export PATH="${HOME}/.bun/bin:${PATH}"
else
  echo "[stl] Bun already installed: $(bun --version)"
fi

export PATH="${HOME}/.bun/bin:${PATH}"

echo "[stl] Installing system dependencies (sqlite3, xvfb, x11vnc, ffmpeg, python3, git)..."
sudo DEBIAN_FRONTEND=noninteractive apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y \
  sqlite3 xvfb x11vnc ffmpeg python3 git \
  libatk1.0-0 libatk-bridge2.0-0 libcups2 libxkbcommon0 \
  libatspi2.0-0 libgbm1 libcairo2 libpango-1.0-0

cd "${ROOT_DIR}"

echo "[stl] Installing JS dependencies..."
bun install

if ! bun pm ls | grep -q "@playwright/test"; then
  bun add -d @playwright/test
fi

echo "[stl] Installing Playwright Chromium..."
bunx playwright install chromium

echo "[stl] Installing VNC noVNC/websockify assets..."
bash scripts/install-vnc.sh

echo "[stl] Environment bootstrap complete."
