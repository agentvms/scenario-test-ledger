#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STL_HOME="${HOME}/.stl"
NOVNC_DIR="${STL_HOME}/novnc"
WEBSOCKIFY_DIR="${STL_HOME}/websockify"

echo "[stl] Installing VNC dependencies (xvfb, x11vnc, ffmpeg, python3, git)..."
if command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update
  sudo apt-get install -y xvfb x11vnc ffmpeg python3 git
else
  echo "[stl] apt-get not found; install xvfb/x11vnc/ffmpeg/python3/git manually."
fi

mkdir -p "${STL_HOME}"

if [ ! -d "${NOVNC_DIR}/.git" ]; then
  echo "[stl] Cloning noVNC to ${NOVNC_DIR}"
  git clone https://github.com/novnc/noVNC.git "${NOVNC_DIR}"
else
  echo "[stl] noVNC already present; pulling latest"
  git -C "${NOVNC_DIR}" pull --ff-only
fi

if [ ! -d "${WEBSOCKIFY_DIR}/.git" ]; then
  echo "[stl] Cloning websockify to ${WEBSOCKIFY_DIR}"
  git clone https://github.com/novnc/websockify.git "${WEBSOCKIFY_DIR}"
else
  echo "[stl] websockify already present; pulling latest"
  git -C "${WEBSOCKIFY_DIR}" pull --ff-only
fi

echo "[stl] VNC installer completed."
