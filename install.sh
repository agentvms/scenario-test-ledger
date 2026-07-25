#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PREFIX_DIR="${HOME}/.local/bin"
FULL_SETUP=0

usage() {
  cat <<'EOF'
Usage: bash install.sh [options]

Installs the stl CLI binary to a local bin directory.

Options:
  --full            Also run full environment bootstrap (Playwright + VNC deps)
  --prefix <dir>    Install directory for stl binary (default: ~/.local/bin)
  -h, --help        Show help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --full)
      FULL_SETUP=1
      shift
      ;;
    --prefix)
      PREFIX_DIR="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage
      exit 1
      ;;
  esac
done

if ! command -v bun >/dev/null 2>&1; then
  echo "[install] Bun not found. Installing Bun..."
  curl -fsSL https://bun.sh/install | bash
fi

export PATH="${HOME}/.bun/bin:${PATH}"

if [[ "${FULL_SETUP}" == "1" ]]; then
  echo "[install] Running full environment bootstrap..."
  bash "${ROOT_DIR}/scripts/bootstrap-env.sh"
fi

echo "[install] Installing project dependencies..."
cd "${ROOT_DIR}"
bun install

echo "[install] Building stl binary..."
bun run build

echo "[install] Installing binary into ${PREFIX_DIR}"
mkdir -p "${PREFIX_DIR}"
install -m 0755 "${ROOT_DIR}/dist/stl" "${PREFIX_DIR}/stl"

echo "[install] stl installed at ${PREFIX_DIR}/stl"
if [[ ":$PATH:" != *":${PREFIX_DIR}:"* ]]; then
  echo "[install] Add ${PREFIX_DIR} to PATH if needed:"
  echo "          export PATH=\"${PREFIX_DIR}:\$PATH\""
fi

echo "[install] Verify with: ${PREFIX_DIR}/stl --help"
