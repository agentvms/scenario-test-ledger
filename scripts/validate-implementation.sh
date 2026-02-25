#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="${ROOT_DIR}/dist/stl"
WORK_DIR="${1:-/tmp/stl-validate-repo}"
LOG_FILE="${2:-/tmp/stl-validate.log}"

export PATH="${HOME}/.bun/bin:${PATH}"

log() {
  echo "[validate] $*"
}

assert_eq() {
  local actual="$1"
  local expected="$2"
  local message="$3"
  if [[ "$actual" != "$expected" ]]; then
    echo "[validate][FAIL] ${message}: expected='${expected}' actual='${actual}'" >&2
    exit 1
  fi
}

assert_ge() {
  local actual="$1"
  local expected="$2"
  local message="$3"
  if (( actual < expected )); then
    echo "[validate][FAIL] ${message}: expected>=${expected} actual=${actual}" >&2
    exit 1
  fi
}

exec > >(tee "${LOG_FILE}") 2>&1

log "Bootstrapping environment"
bash "${ROOT_DIR}/scripts/bootstrap-env.sh"

log "Building binary"
cd "${ROOT_DIR}"
bun run build
[[ -x "${BIN}" ]]

log "Preparing clean validation workspace: ${WORK_DIR}"
rm -rf "${WORK_DIR}"
mkdir -p "${WORK_DIR}"
cd "${WORK_DIR}"

log "Initializing ledger and checking idempotency"
"${BIN}" init
"${BIN}" init

log "Checking nested upward discovery"
mkdir -p nested/a/b
cd nested/a/b
"${BIN}" scenario list || true
cd "${WORK_DIR}"

log "Adding scenario + lifecycle transitions"
"${BIN}" scenario add --title "Validation login flow" --content "# Validation Flow\n\n1. Open app\n2. Verify URL" --slug validation-login --priority high --tags auth,smoke
"${BIN}" scenario set-status 1 ready

log "Exploration flow"
"${BIN}" explore start 1 >/tmp/stl-validate-explore-start.txt
"${BIN}" explore complete 1 --status passed --notes "Validation exploration complete" \
  --actions '[{"step":1,"type":"navigate","url":"about:blank","description":"Open blank page"}]' \
  --dom '[{"purpose":"Page body","selector":"body","attributes":{"tag":"body"}}]'

log "Codification flow"
"${BIN}" codify start 1 >/tmp/stl-validate-codify-start.txt
cat > /tmp/stl-validate.spec.ts <<'TS'
import { test, expect } from '@playwright/test';

test('validation smoke', async ({ page }) => {
  await page.goto('about:blank');
  await expect(page).toHaveURL('about:blank');
});
TS
"${BIN}" codify complete 1 --content-file /tmp/stl-validate.spec.ts

log "Preparing Playwright deps inside validation repo"
bun init -y >/dev/null
bun add -d @playwright/test
bunx playwright install chromium

log "Run with evidence enabled"
"${BIN}" run 1
EVIDENCE_AFTER_ENABLED=$(sqlite3 .ledger/ledger.db "select count(*) from evidence;")
assert_ge "${EVIDENCE_AFTER_ENABLED}" 1 "evidence count after evidence-enabled run"

log "Run with evidence disabled and ensure no new evidence rows"
BEFORE_DISABLED=$(sqlite3 .ledger/ledger.db "select count(*) from evidence;")
"${BIN}" run 1 --no-evidence
AFTER_DISABLED=$(sqlite3 .ledger/ledger.db "select count(*) from evidence;")
assert_eq "${AFTER_DISABLED}" "${BEFORE_DISABLED}" "evidence count should not increase for --no-evidence"

log "Run-all JSON output"
"${BIN}" run-all --no-evidence --json > /tmp/stl-validate-run-all.json
python3 - <<'PY'
import json
from pathlib import Path
payload=json.loads(Path('/tmp/stl-validate-run-all.json').read_text())
assert 'aggregate' in payload and 'results' in payload
assert payload['aggregate']['total'] >= 1
print('[validate] run-all JSON validated')
PY

log "Settings commands"
"${BIN}" settings set base_display 100
BASE_DISPLAY=$("${BIN}" settings get base_display)
assert_eq "${BASE_DISPLAY}" "100" "base_display roundtrip"

log "VNC command flow + run --vnc"
"${BIN}" vnc install
"${BIN}" vnc start
"${BIN}" vnc status
"${BIN}" run 1 --vnc --no-evidence
"${BIN}" vnc stop

log "Report command checks"
"${BIN}" report 1
"${BIN}" report 1 --json > /tmp/stl-validate-report.json
python3 - <<'PY'
import json
from pathlib import Path
payload=json.loads(Path('/tmp/stl-validate-report.json').read_text())
assert payload['scenario']['slug']=='validation-login'
assert len(payload['explorations']) >= 1
assert len(payload['codifiedTests']) >= 1
assert len(payload['runs']) >= 1
print('[validate] report JSON validated')
PY

log "Notes CLI + workflow handoff checks"
LATEST_RUN_ID=$(sqlite3 .ledger/ledger.db "select id from test_runs order by id desc limit 1;")
"${BIN}" notes add --run "${LATEST_RUN_ID}" --note "validation handoff note" --time 1.25
"${BIN}" notes list --run "${LATEST_RUN_ID}" --json > /tmp/stl-validate-notes.json
python3 - <<'PY'
import json
from pathlib import Path
payload=json.loads(Path('/tmp/stl-validate-notes.json').read_text())
assert isinstance(payload.get('notes'), list)
assert any(note.get('noteText') == 'validation handoff note' and note.get('status') == 'open' for note in payload['notes'])
print('[validate] notes JSON validated')
PY

"${BIN}" workflow prompt 1 > /tmp/stl-validate-workflow.txt
python3 - <<'PY'
from pathlib import Path
text=Path('/tmp/stl-validate-workflow.txt').read_text()
assert 'Next run context (unresolved notes + annotations):' in text
print('[validate] workflow prompt handoff text validated')
PY

"${BIN}" workflow prompt 1 --json > /tmp/stl-validate-workflow.json
python3 - <<'PY'
import json
from pathlib import Path
payload=json.loads(Path('/tmp/stl-validate-workflow.json').read_text())
assert 'unresolvedNotes' in payload
assert isinstance(payload['unresolvedNotes'].get('notes'), list)
assert isinstance(payload['unresolvedNotes'].get('annotations'), list)
print('[validate] workflow prompt JSON handoff validated')
PY

log "Validation suite completed successfully"
log "Workspace: ${WORK_DIR}"
log "Log file: ${LOG_FILE}"
