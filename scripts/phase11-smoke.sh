#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="${ROOT_DIR}/dist/stl"
SMOKE_DIR="${1:-/tmp/stl-smoke-repo}"

export PATH="${HOME}/.bun/bin:${PATH}"

echo "[stl] Building binary..."
cd "${ROOT_DIR}"
bun run build
ls -la dist/stl

echo "[stl] Preparing smoke repo at ${SMOKE_DIR}"
rm -rf "${SMOKE_DIR}"
mkdir -p "${SMOKE_DIR}"
cd "${SMOKE_DIR}"

"${BIN}" init
"${BIN}" scenario generate > /tmp/stl-scenario-generate.txt
"${BIN}" scenario add --title "Login flow" --content "# Login flow\n\n1. Open app\n2. Sign in" --slug login-flow --priority high --tags auth,smoke --source-prompt "ticket-123"
"${BIN}" scenario list
"${BIN}" scenario get 1
"${BIN}" scenario set-status 1 ready
"${BIN}" scenario get login-flow --json > /tmp/stl-scenario-get.json

"${BIN}" explore start 1 > /tmp/stl-explore-start.txt
"${BIN}" explore complete 1 --status passed --notes "Navigated successfully" \
  --actions '[{"step":1,"type":"navigate","url":"about:blank","description":"Open blank page"}]' \
  --dom '[{"purpose":"Body root","selector":"body","attributes":{"tag":"body"}}]'

"${BIN}" codify start 1 > /tmp/stl-codify-start.txt
cat > /tmp/login.spec.ts <<'TS'
import { test, expect } from '@playwright/test';

test('login flow smoke', async ({ page }) => {
  await page.goto('about:blank');
  await expect(page).toHaveURL('about:blank');
});
TS
"${BIN}" codify complete 1 --content-file /tmp/login.spec.ts

if [ ! -f package.json ]; then
  bun init -y >/dev/null
fi
if ! bun pm ls | grep -q "@playwright/test"; then
  bun add -d @playwright/test
fi
bunx playwright install chromium

"${BIN}" run 1 --no-evidence
"${BIN}" run-all --no-evidence --json > /tmp/stl-run-all.json

"${BIN}" settings list
"${BIN}" settings set base_display 100
"${BIN}" settings get base_display

"${BIN}" vnc install
"${BIN}" vnc start
"${BIN}" vnc status
"${BIN}" run 1 --vnc --no-evidence
"${BIN}" vnc stop
"${BIN}" vnc status

"${BIN}" report 1
"${BIN}" report 1 --json > /tmp/stl-report.json

echo "[stl] Phase-11 smoke completed successfully."
