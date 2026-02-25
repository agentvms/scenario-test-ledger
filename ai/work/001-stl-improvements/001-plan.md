# STL Improvements — Full Implementation Plan

## Context

This plan implements the improvements captured in:
- `~/examples/todo-list/stl-improvements.md`

Target codebase:
- `/home/ubuntu/repos/scenario-test-ledger`

Current baseline:
- Core lifecycle commands are complete through phase-13 (`run`, `report`, `vnc`, video modes, installer/validation).

---

## Objectives

1. Add native run slowdown controls (`--step-delay-ms`, `--slow`, env fallback).
2. Add preflight diagnostics and `doctor` command with actionable setup fixes.
3. Improve `stl report` evidence discoverability with per-run summaries.
4. Surface VNC connection details directly from `stl run --vnc` output.
5. Add first-party dashboard (`build` + `serve`, optional `--watch`).
6. Add first-class run notes + video annotations + next-run handoff integration.

---

## Scope

### In scope
- CLI additions and output changes.
- DB migrations for new persistence needs.
- Dashboard data export and built-in serving.
- Backend-backed note/annotation persistence.
- Prompt/workflow context injection for unresolved notes.
- Validation script updates and documentation.

### Out of scope (for this plan)
- External auth/permissions model for multi-user dashboard editing.
- Full role-based collaboration/assignment workflows.
- Multi-tenant or remote-hosted dashboard service.

---

## Proposed Delivery Phases

## Phase 14 — Slow mode / Step delay

### Summary
Add run-level delay controls without requiring test-source edits.

### Code changes
- `src/commands/run.ts`
  - Add options:
    - `--step-delay-ms <ms>`
    - `--slow` (default preset: `300ms`)
  - Read env var fallback: `STL_STEP_DELAY_MS`.
  - Resolve precedence:
    1. explicit `--step-delay-ms`
    2. `--slow`
    3. `STL_STEP_DELAY_MS`
    4. default `0`
  - Include `stepDelayMs` in JSON output.
  - Pass `stepDelayMs` into runner.
- `src/playwright/runner.ts`
  - Extend `PlaywrightRunInput` with `stepDelayMs?: number`.
  - Inject `launchOptions: { slowMo: <ms> }` into generated Playwright config when `> 0`.
- `src/db/schema.ts` + `src/db/migrations.ts`
  - Add `test_runs.step_delay_ms INTEGER NOT NULL DEFAULT 0`.
- `src/commands/report.ts`
  - Include `step_delay_ms` in runs payload and text rendering.

### Acceptance criteria
- `stl run <id> --slow` uses 300ms slow mode.
- `stl run <id> --step-delay-ms 500` applies 500ms regardless of `--slow`.
- `STL_STEP_DELAY_MS=700 stl run <id>` applies 700ms.
- `stl run <id> --json` includes `stepDelayMs`.

---

## Phase 15 — Preflight checks + `doctor`

### Summary
Fail fast for missing dependencies and expose actionable remediation commands.

### Code changes
- New: `src/playwright/preflight.ts`
  - checks:
    - `@playwright/test` resolvable from CWD
    - browser availability (`chromium` install)
    - optional app URL reachability when inferable from test content
  - output model: pass/fail + fixes list + hardFail boolean.
- `src/commands/run.ts`
  - Run preflight before first attempt.
  - If hard preflight failure: do not consume retries.
  - Print concise checklist and fix commands.
  - Include preflight result in `--json` output.
- New: `src/commands/doctor.ts`
  - `stl doctor run <codified-test-id> [--json]`
- `src/cli.ts`
  - Register doctor commands.

### Acceptance criteria
- Missing dependency yields immediate actionable error before retry loop.
- `stl doctor run <id>` prints pass/fail checks and exact fix commands.
- JSON mode includes machine-readable checks and remediation list.

---

## Phase 16 — Report evidence discoverability + run VNC details

### Summary
Make run evidence and VNC access details discoverable from normal command output.

### Code changes
- `src/commands/report.ts`
  - Add per-run evidence rollups:
    - `screenshotsCount`, `videosCount`
    - top-N paths for each type
  - In human output, print run-level evidence summary under each run.
  - In JSON output, include grouped evidence by run.
- `src/commands/run.ts`
  - When `--vnc` is active, include in output:
    - display number
    - vnc/ws/novnc ports
    - noVNC local URL
    - cleanup hint (`stl vnc stop <id>`)
  - include same in `--json` under `vnc` object.

### Acceptance criteria
- `stl report <scenario>` immediately shows evidence locations per run.
- `stl run <id> --vnc --json` includes direct noVNC URL and ports.

---

## Phase 17 — First-party dashboard (build + serve)

### Summary
Promote the example dashboard into first-party STL functionality.

### Code changes
- New command group: `src/commands/dashboard.ts`
  - `stl dashboard build`
    - exports dashboard data JSON from ledger/evidence
    - options: `--out <path>` and `--ledger <path>`
  - `stl dashboard serve`
    - serves static UI + data endpoint
    - options: `--port`, `--host`, `--watch`
- New modules:
  - `src/dashboard/export.ts` (port logic from todo-list Python exporter)
  - `src/dashboard/server.ts` (Bun server)
- New static assets (ported/adapted):
  - `src/dashboard/static/index.html`
  - `src/dashboard/static/dashboard.js`
  - `src/dashboard/static/dashboard.css`
- `src/cli.ts` register dashboard commands.

### Acceptance criteria
- `stl dashboard build` generates valid dashboard JSON from `.ledger/ledger.db`.
- `stl dashboard serve` renders scenario list/runs/logs/evidence in browser.
- `--watch` refreshes data as runs complete.

---

## Phase 18 — Run notes + annotations persistence + handoff

### Summary
Replace localStorage-only notes with ledger-backed persisted notes/annotations and agent handoff context.

### Data model
Add tables:
- `run_notes`
  - `id`, `scenario_id`, `test_run_id` (nullable for scenario-level notes), `note_text`, `status` (`open|resolved`), `author`, `created_at`, `resolved_at`
- `run_annotations`
  - `id`, `test_run_id`, `timestamp_seconds`, `note_text`, `drawing_payload` (JSON), `screenshot_path`, `author`, `created_at`, `deleted_at` (nullable)

Add indexes on `scenario_id`, `test_run_id`, `status`.

### Code changes
- `src/db/schema.ts` + migrations for new tables/indexes.
- New command group: `src/commands/notes.ts`
  - `stl notes add --run <id> --note "..." [--time <seconds>] [--author <id>]`
  - `stl notes list --run <id> [--open-only] [--json]`
  - `stl notes resolve --note <id>`
- `src/commands/dashboard.ts` + server APIs
  - POST/GET/DELETE for notes and annotations
  - save annotation screenshots to `.ledger/evidence/annotations/...`
- Dashboard UI updates
  - load/save annotations via backend APIs instead of localStorage
  - keep timeline markers, jump/delete, screenshot preview/download
  - "Copy handoff for agent" uses persisted run notes + annotations

### Acceptance criteria
- Notes/annotations persist across browser refreshes and sessions.
- Annotation screenshots are stored on disk under `.ledger/evidence/annotations/...`.
- CLI can list/resolve notes independent of UI.

---

## Phase 19 — Prompt/workflow handoff integration

### Summary
Automatically inject unresolved human notes into next automation passes.

### Code changes
- `src/commands/workflow.ts`
  - include unresolved notes in `workflow prompt` output.
- `src/commands/explore.ts` + `src/prompts/explore.ts`
- `src/commands/codify.ts` + `src/prompts/codify.ts`
  - append unresolved run notes/annotations context block.
- Optional: add setting key for injection behavior:
  - `notes_injection_scope=all|explore|codify|run`

### Acceptance criteria
- Generated prompts include unresolved notes by default.
- JSON outputs include a structured `unresolvedNotes` section.

---

## Cross-Cutting Work

### Validation scripts
- Update:
  - `scripts/validate-implementation.sh`
  - `scripts/phase11-smoke.sh` (or add new smoke script for phases 14-19)
- Add tests for:
  - slow mode precedence and persistence
  - preflight fail-fast
  - report evidence grouping
  - run VNC details in output
  - dashboard build/serve baseline
  - notes/annotations CRUD + prompt injection

### Documentation updates
- `README.md`
  - new run flags (`--step-delay-ms`, `--slow`)
  - doctor and dashboard commands
  - notes/annotations workflow
- `docs/validation.md`
  - additional validation/proof steps for new features.

---

## Execution Order (recommended)

1. Phase 14 (low risk, high utility)
2. Phase 15 (fail-fast reliability)
3. Phase 16 (output quality improvements)
4. Phase 17 (dashboard foundations)
5. Phase 18 (persistence and APIs)
6. Phase 19 (prompt/handoff integration)

---

## Risks / Mitigations

- **Migration compatibility risk**
  - Mitigate with additive migrations only and validation on existing ledgers.
- **Dashboard scope creep**
  - Phase 17 keeps read-first behavior; mutations introduced in phase 18 only.
- **Annotation storage growth**
  - Keep PNG captures optional per annotation and document retention/cleanup path.
- **Prompt bloat**
  - Truncate/normalize long note payloads and provide compact summaries.

---

## Deliverables

- New/updated command set:
  - `stl run --step-delay-ms/--slow`
  - `stl doctor run`
  - `stl dashboard build|serve`
  - `stl notes add|list|resolve`
- DB migrations for new columns/tables.
- Dashboard static assets + server/export modules.
- Updated prompts with unresolved-notes injection.
- Updated validation scripts and docs.
