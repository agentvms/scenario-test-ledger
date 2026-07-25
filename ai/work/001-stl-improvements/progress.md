# STL Improvements Progress Log

Source plan: `ai/work/001-stl-improvements/001-plan.md`  
Task breakdown: `ai/work/001-stl-improvements/tasks.json`

---

## Current Snapshot

- **Overall status:** ✅ Completed
- **Active phase:** none (all planned phases complete)
- **Current owner:** Coding agent
- **Last updated:** 2026-02-25

---

## Phase Status

| Phase | Name | Status | Owner | Notes |
|---|---|---|---|---|
| phase-14 | Slow mode / Step delay | ✅ Done | Coding agent | Added `--step-delay-ms`, `--slow`, env fallback, DB persistence, and report metadata |
| phase-15 | Preflight checks + doctor | ✅ Done | Coding agent | Added repo-local preflight checks, fail-fast run behavior, and `stl doctor run` |
| phase-16 | Evidence discoverability + VNC run details | ✅ Done | Coding agent | Added per-run evidence rollups in report and VNC connection details in run output |
| phase-17 | Dashboard build + serve | ✅ Done | Coding agent | Added `dashboard build|serve`, exporter, static UI, and watch-mode refresh |
| phase-18 | Run notes + annotations persistence | ✅ Done | Coding agent | Added run note/annotation schema, `stl notes` CLI, dashboard CRUD APIs, and persisted PNG screenshot storage |
| phase-19 | Prompt/workflow notes handoff | ✅ Done | Coding agent | Injected unresolved notes/annotations into workflow/explore/codify prompts and JSON outputs |

Status legend: ⬜ Not started · 🟨 In progress · ✅ Done · ⛔ Blocked

---

## Handoff Log

| Date (UTC) | From | To | Completed | Verified (tests) | Next up | Blockers |
|---|---|---|---|---|---|---|
| 2026-02-25 | Coding agent | Team | Completed phase-19 (`P19-T1`): added reusable unresolved-notes loader, injected handoff sections into `workflow prompt` / `explore start` / `codify start`, and exposed `unresolvedNotes` in JSON outputs | `P19-T1-TEST1` passed (`workflow prompt 1` includes `Next run context` with note/annotation timestamps); `P19-T1-TEST2` passed (`explore start` + `codify start` prompt text include handoff context); `P19-T1-TEST3` passed (`workflow prompt 1 --json` includes `unresolvedNotes.notes[]` + `unresolvedNotes.annotations[]`) | Plan fully complete; optional cleanup/typecheck hardening and docs polish | None |
| 2026-02-25 | Coding agent | Team | Completed phase-18 (`P18-T1`, `P18-T2`, `P18-T3`): added notes/annotations tables + indexes, `stl notes add|list|resolve`, dashboard API CRUD routes, and annotation PNG persistence under `.ledger/evidence/annotations` | `P18-T1-TEST1` passed (`init` migration + `.tables` includes `run_notes` and `run_annotations`); `P18-T2-TEST1` passed (`notes add/list/resolve` roundtrip with timestamp and status transitions); `P18-T3-TEST1/2` passed (annotation persisted in `/data.json` after reload and PNG files written to disk with DB references) | Start phase-19 (`P19-T1` unresolved-notes prompt injection) | None |
| 2026-02-25 | Coding agent | Team | Completed phase-17 (`P17-T1`, `P17-T2`): added dashboard exporter, served UI, and watch-mode data refresh | `P17-T1-TEST1` passed (`dashboard build --out` produced JSON with `summary` + `scenarios`); `P17-T2-TEST1` passed (serve endpoint returned dashboard HTML/JSON); `P17-T2-TEST2` passed (`--watch` reflected new run without restart) | Start phase-18 (`P18-T1` notes/annotations schema migration) | None |
| 2026-02-24 | Coding agent | Team | Completed phase-16 (`P16-T1`, `P16-T2`): added run-level evidence summaries in report and VNC connection details in run output | `P16-T1-TEST1/2` passed (`report` human includes per-run evidence counts/paths; `report --json` includes `runEvidenceSummary` + `runEvidenceByRunId`); `P16-T2-TEST1/2` passed (run output + JSON include display/ports/noVNC URL/cleanup hint) | Start phase-17 (`P17-T1` dashboard exporter) | None |
| 2026-02-24 | Coding agent | Team | Completed phase-15 (`P15-T1`, `P15-T2`): added preflight diagnostics, fail-fast `run` behavior, and `doctor run` command with JSON output | `P15-T1-TEST1` passed (missing local dependency hard-fails, exit code 1, zero `test_runs` rows); `P15-T1-TEST2` passed (`preflight.passed=true` in run JSON on valid setup); `P15-T2-TEST1/2` passed (doctor checklist + machine-readable JSON remediation payload) | Start phase-16 (`P16-T1` report evidence grouping) | None |
| 2026-02-24 | Coding agent | Team | Completed phase-14 (`P14-T1`, `P14-T2`): run delay flags/env precedence, runner slowMo wiring, DB migration + persistence, and report metadata output | `P14-T1-TEST1/2/3` passed (`--slow`, explicit override, env fallback); `P14-T2-TEST1/2` passed (SQLite row values + `report --json` `step_delay_ms`) | Start phase-15 (`P15-T1` preflight checks in run flow) | None |
| 2026-02-24 | User request | Coding agent | Created full implementation plan and task/progress tracking scaffold | N/A | Start phase-14 task P14-T1 | None |

---

## Task-Level Notes

### In Progress

- _None._

### Completed

- Planning bootstrap:
  - `ai/work/001-stl-improvements/001-plan.md`
  - `ai/work/001-stl-improvements/tasks.json`
  - `ai/work/001-stl-improvements/progress.md`
- `P14-T1` — added run delay controls and precedence resolution:
  - `src/commands/run.ts` (`--slow`, `--step-delay-ms`, `STL_STEP_DELAY_MS`, JSON output `stepDelayMs`)
  - `src/playwright/runner.ts` (`launchOptions.slowMo` injection)
- `P14-T2` — added delay persistence/reporting:
  - `src/db/schema.ts` (`test_runs.step_delay_ms`)
  - `src/db/migrations.ts` (`002_add_test_runs_step_delay_ms`)
  - `src/commands/report.ts` (`step_delay_ms` in run JSON/human output)
- `P15-T1` — added run preflight diagnostics and fail-fast behavior:
  - `src/playwright/preflight.ts` (dependency/browser/url checks + remediation model)
  - `src/commands/run.ts` (preflight execution before attempts, hard-fail short-circuit, JSON preflight payload)
- `P15-T2` — added doctor command group:
  - `src/commands/doctor.ts` (`stl doctor run <codified-test-id> [--json]`)
  - `src/cli.ts` (doctor command registration)
- `P16-T1` — improved report evidence discoverability:
  - `src/commands/report.ts` (per-run `screenshotsCount`/`videosCount`, top-N paths, grouped JSON fields)
- `P16-T2` — surfaced VNC connection details in run output:
  - `src/commands/run.ts` (human output details + JSON `vnc` object with ports and noVNC URL)
- `P17-T1` — added first-party dashboard export:
  - `src/dashboard/export.ts` (summary/scenario/run/evidence export model)
  - `src/commands/dashboard.ts` (`stl dashboard build --out ...`)
- `P17-T2` — added dashboard server + static UI:
  - `src/dashboard/server.ts` (`/`, `/dashboard.js`, `/dashboard.css`, `/data.json`, `--watch` behavior)
  - `src/dashboard/static/index.html`
  - `src/dashboard/static/dashboard.js`
  - `src/dashboard/static/dashboard.css`
  - `src/cli.ts` (dashboard command registration)
- `P18-T1` — added notes/annotation persistence schema:
  - `src/db/schema.ts` (`run_notes`, `run_annotations`, supporting indexes)
  - `src/db/migrations.ts` (`003_add_run_notes_and_annotations`)
- `P18-T2` — added notes CLI and note persistence helpers:
  - `src/commands/notes.ts` (`stl notes add|list|resolve`)
  - `src/notes/store.ts` (shared note/annotation DB CRUD helpers)
  - `src/cli.ts` (notes command registration)
- `P18-T3` — added dashboard annotation/notes persistence APIs + UI wiring:
  - `src/dashboard/server.ts` (`/api/runs/:id/notes`, `/api/runs/:id/annotations`, resolve/delete routes, static evidence serving)
  - `src/dashboard/export.ts` (run-level `notes` + `annotations` in dashboard data)
  - `src/dashboard/static/dashboard.js` (backend-backed note/annotation create/resolve/delete)
  - `src/dashboard/static/dashboard.css` (forms/panels for notes + annotations)
- `P19-T1` — injected unresolved notes/annotations into prompt flows:
  - `src/notes/handoff.ts` (reusable unresolved note/annotation loader + compact context formatter)
  - `src/commands/workflow.ts` (`workflow prompt` text/JSON include handoff context + `unresolvedNotes`)
  - `src/commands/explore.ts` (`explore start` text/JSON include handoff context + `unresolvedNotes`)
  - `src/commands/codify.ts` (`codify start` text/JSON include handoff context + `unresolvedNotes`)
  - `src/prompts/workflow.ts`
  - `src/prompts/explore.ts`
  - `src/prompts/codify.ts`
- Validation/docs updates for phase-19 and notes handoff:
  - `scripts/validate-implementation.sh` (notes roundtrip + workflow handoff assertions)
  - `README.md` (notes CLI + prompt handoff mention)
  - `docs/validation.md` (manual notes/handoff checks)

### Blocked

- _None._

---

## Next Session Checklist

1. Optional: run `bash scripts/validate-implementation.sh` in a clean environment to re-confirm end-to-end behavior after merge/rebase.
2. Optional: address existing TypeScript strict-mode baseline errors unrelated to this plan (legacy typing cleanup).
3. If new requirements arrive, open `ai/work/002-...` follow-up plan with scoped tasks and test cases.
