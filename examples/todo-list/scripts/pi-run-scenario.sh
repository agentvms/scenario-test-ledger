#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  scripts/pi-run-scenario.sh <scenario-id>

Environment overrides:
  PI_BIN       pi executable (default: pi)
  PI_MODEL     optional model id/pattern (e.g. anthropic/claude-sonnet-4-5)
  PI_PROVIDER  optional provider name (e.g. anthropic)
  STL_BIN      stl binary path/command (default: stl)
EOF
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi

SCENARIO_ID="${1:-}"
if [[ -z "${SCENARIO_ID}" || ! "${SCENARIO_ID}" =~ ^[0-9]+$ ]]; then
  usage
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PI_BIN="${PI_BIN:-pi}"
STL_BIN="${STL_BIN:-stl}"
PROMPT_FILE="${ROOT_DIR}/prompts/pi-run-scenario.md"

if ! command -v "${PI_BIN}" >/dev/null 2>&1; then
  echo "[pi-run-scenario] Missing pi CLI: ${PI_BIN}" >&2
  exit 1
fi

if ! command -v "${STL_BIN}" >/dev/null 2>&1 && [[ ! -x "${STL_BIN}" ]]; then
  echo "[pi-run-scenario] Missing stl command/binary: ${STL_BIN}" >&2
  exit 1
fi

if [[ ! -f "${PROMPT_FILE}" ]]; then
  echo "[pi-run-scenario] Missing prompt file: ${PROMPT_FILE}" >&2
  exit 1
fi

cd "${ROOT_DIR}"
"${STL_BIN}" scenario get "${SCENARIO_ID}" --json >/dev/null

SERVER_PID=""
if ! curl -fsS "http://localhost:4173" >/dev/null 2>&1; then
  echo "[pi-run-scenario] Starting local app server on http://localhost:4173"
  python3 -m http.server 4173 >/tmp/todo-list-http-server.log 2>&1 &
  SERVER_PID="$!"
  sleep 1
fi

cleanup() {
  if [[ -n "${SERVER_PID}" ]]; then
    kill "${SERVER_PID}" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

PI_ARGS=()
if [[ -n "${PI_PROVIDER:-}" ]]; then
  PI_ARGS+=(--provider "${PI_PROVIDER}")
fi
if [[ -n "${PI_MODEL:-}" ]]; then
  PI_ARGS+=(--model "${PI_MODEL}")
fi

echo "[pi-run-scenario] Running scenario ${SCENARIO_ID} with pi"
"${PI_BIN}" "${PI_ARGS[@]}" --no-session -p --tools read,bash,edit,write \
  "@${PROMPT_FILE}" \
  "Scenario ID: ${SCENARIO_ID}" \
  "Repository root: ${ROOT_DIR}" \
  "stl binary: ${STL_BIN}"
