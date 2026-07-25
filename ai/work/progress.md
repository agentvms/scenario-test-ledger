# scenario-test-ledger Progress Log

Source plan: `ai/work/001-initial.md`  
Task breakdown: `ai/work/tasks.json`

---

## How to Use This File

- Update this file at every handoff.
- Keep entries chronological (newest at top in Handoff Log).
- Reference task IDs from `tasks.json` (example: `P4-T2`, `P7-T3-TEST2`).
- Record blockers and decisions so the next person can continue without re-discovery.

---

## Current Snapshot

- **Overall status:** Done
- **Active phase:** phase-13 completed
- **Current owner:** Coding agent
- **Last updated:** 2026-02-24

---

## Phase Status

| Phase | Name | Status | Owner | Notes |
|---|---|---|---|---|
| phase-01 | Project Setup | ✅ Done | Coding agent | Completed and runtime-validated in smoke suite. |
| phase-02 | Database Layer | ✅ Done | Coding agent | Completed and runtime-validated (migrations, schema, discovery) in smoke suite. |
| phase-03 | Ledger Initialization | ✅ Done | Coding agent | Completed and runtime-validated (`stl init` idempotency + settings seed). |
| phase-04 | Scenario Commands | ✅ Done | Coding agent | Completed and runtime-validated (`generate/add/list/get/set-status`). |
| phase-05 | Explore Commands | ✅ Done | Coding agent | Completed and runtime-validated (`explore start/complete`). |
| phase-06 | Codify Commands | ✅ Done | Coding agent | Completed and runtime-validated (`codify start/complete`). |
| phase-07 | Run + Evidence Pipeline | ✅ Done | Coding agent | Completed and runtime-validated (`run`, `run-all`, evidence toggle/registration). |
| phase-08 | Settings Commands | ✅ Done | Coding agent | Completed and runtime-validated (`settings list/get/set`). |
| phase-09 | VNC Support | ✅ Done | Coding agent | Completed and runtime-validated (`vnc install/start/status/stop`, `run --vnc`). |
| phase-10 | Reporting | ✅ Done | Coding agent | Completed and runtime-validated (`report` human + json). |
| phase-11 | Build Verification & Release Readiness | ✅ Done | Coding agent | Bun + deps installed; build and full smoke/validation suites passed. |
| phase-12 | Developer Install UX | ✅ Done | Coding agent | Added root `install.sh`, documented usage, and validated installed binary execution from `~/.local/bin/stl`. |
| phase-13 | Video Capture Modes | ✅ Done | Coding agent | Added `--video-mode browser|desktop`; validated viewport `.webm` and desktop `.mp4` evidence outputs. |

Status legend: ⬜ Not started · 🟨 In progress · ✅ Done · ⛔ Blocked

---

## Handoff Log

| Date (UTC) | From | To | Completed | Verified (tests) | Next up | Blockers |
|---|---|---|---|---|---|---|
| 2026-02-24 | Coding agent | Team | Completed `P13-T1` selectable video modes for run commands | `P13-T1-TEST1` passed (browser mode `.webm`); `P13-T1-TEST2` passed (desktop mode `desktop-full.mp4`) | Optional: expose desktop video mode in `run-all` with coordinated VNC session reuse | None |
| 2026-02-24 | Team | Coding agent | Started `P13-T1` (selectable video capture mode) | Pending | Add `--video-mode` and desktop ffmpeg recording path | None |
| 2026-02-24 | Coding agent | Team | Completed `P12-T1` (one-step installer UX) and documentation refresh | `P12-T1-TEST1` passed via `bash install.sh` and `~/.local/bin/stl --help` | Optional: expand installer with package-manager distribution targets | None |
| 2026-02-24 | Team | Coding agent | Started `P12-T1` (single-step installer UX) | Pending | Add `install.sh`, test installed binary path, update docs | None |
| 2026-02-24 | Coding agent | Team | Added validation proof tooling/docs (`scripts/validate-implementation.sh`, `docs/validation.md`) and executed full validation run | Validation suite passed end-to-end; proof artifacts at `/tmp/stl-validate-repo` and `/tmp/stl-validate.log` | Optional: normalize historical “blocked” test notes in phases 1–10 now that runtime exists | None |
| 2026-02-24 | Coding agent | Team | Completed `P11-T1`; installed Bun/sqlite3/Playwright/VNC deps; added helper scripts `scripts/bootstrap-env.sh` + `scripts/phase11-smoke.sh` | `P11-T1-TEST1` passed (`bun run build`, `dist/stl` exists); `P11-T1-TEST2` passed (full smoke sequence succeeded in `/tmp` repos) | Optional: rerun earlier blocked test cases now that runtime is available | None |
| 2026-02-24 | Team | Coding agent | Re-opened `P11-T1` for environment bootstrap + runtime verification | Pending | Install Bun/Playwright/VNC deps, run build and smoke flow | Pending environment dependency install outcomes |
| 2026-02-24 | Coding agent | Team | Implemented all feature phases through reporting; attempted `P11-T1` verification | `bun run build` blocked (`bun` missing); smoke flow blocked for same reason | Run build + full smoke suite in environment with Bun + Playwright + sqlite3 | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P10-T1` and closed phase-10 (`stl report` lifecycle output) | Source check passed; runtime tests blocked (Bun unavailable) | Execute `P11-T1` build + smoke verification | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P9-T3` and closed phase-09 (VNC start/stop/status + run integration) | Source check passed; runtime tests blocked (system deps/Bun unavailable) | Implement `P10-T1` reporting command | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P9-T2` (VNC display/port allocator) | Source check passed; runtime occupied-port test blocked | Implement `P9-T3` VNC session lifecycle + run integration | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P9-T1` (VNC installer script + `stl vnc install`) | Source check passed; runtime install test blocked (system deps/network/sudo) | Implement `P9-T2` display/port allocation | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P8-T1` and closed phase-08 (`stl settings list/get/set`) | Source check passed; runtime tests blocked (Bun unavailable) | Implement `P9-T1` VNC installer command flow | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P7-T3` and closed phase-07 (`stl run-all` with aggregate + JSON output) | Source check passed; runtime tests blocked (Bun/Playwright unavailable) | Implement `P8-T1` settings commands | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P7-T2` (evidence scanner + `evidence` table registration in run flow) | Source check passed; runtime tests blocked (Bun/Playwright unavailable) | Implement `P7-T3` `run-all` command + JSON summary | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P7-T1` (Playwright runner adapter + run command retry persistence) | Source check passed; runtime tests blocked (Bun/Playwright unavailable) | Implement `P7-T2` evidence scanner + registration | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P6-T2` and closed phase-06 (`stl codify complete` persists test source + codified status) | Source check passed; runtime tests blocked (Bun unavailable) | Implement `P7-T1` Playwright runner and run command flow | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P6-T1` (`stl codify start` creates codified row and prompt context) | Source check passed; runtime test blocked (Bun unavailable) | Implement `P6-T2` codify complete content persistence | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P5-T2` and closed phase-05 (`stl explore complete` with passed/failed transitions) | Source check passed; runtime tests blocked (Bun unavailable) | Implement `P6-T1` codify start prompt flow | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P5-T1` (`stl explore start` inserts exploration + marks scenario exploring) | Source check passed; runtime command test blocked (Bun unavailable) | Implement `P5-T2` `stl explore complete` | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P4-T3` and closed phase-04 (scenario list/get/set-status) | Source check passed; runtime tests blocked (Bun unavailable) | Implement `P5-T1` explore start flow | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P4-T2` (`stl scenario add` with flags, editor mode, validation) | Source checks passed; runtime tests blocked (Bun unavailable) | Implement `P4-T3` scenario list/get/set-status commands | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P4-T1` (`stl scenario generate` prompt contract output) | Source check passed; runtime command check blocked (Bun unavailable) | Implement `P4-T2` scenario add/create command | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P3-T1` (`stl init` command with migration run + default settings seed) | Runtime tests blocked (Bun and sqlite3 CLIs unavailable) | Implement `P4-T1` scenario generate prompt output | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P2-T3` and closed phase-02 (migration table + ordered idempotent runner) | Runtime migration replay test blocked (Bun unavailable) | Implement `P3-T1` `stl init` + settings seed | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P2-T2` (`src/db/client.ts` upward ledger discovery + override path support) | Runtime tests blocked (no Bun runtime available) | Implement `P2-T3` versioned/idempotent migrations | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P2-T1` (8-table schema + indexes in `src/db/schema.ts`) | `P2-T1-TEST2` passed via source check; `P2-T1-TEST1` blocked (no `sqlite3` CLI, migrations not yet wired) | Implement `P2-T2` DB client/upward ledger discovery | Bun and sqlite3 CLIs unavailable in environment |
| 2026-02-24 | Coding agent | Team | Completed `P1-T1` (scaffold/config + placeholder modules) | `P1-T1-TEST1` passed; `P1-T1-TEST2` blocked (Bun missing) | Continue with `P2-T1` schema definitions | Bun runtime not installed in environment |
| 2026-02-24 | Team | Coding agent | Started `P1-T1` (project scaffold/config baseline) | Pending | Finish `P1-T1` + run structure/help checks | Bun runtime not installed in environment |
| 2026-02-24 | Request intake | Team | Created `tasks.json` + `progress.md` from initial plan | N/A | Start phase-01 | None |

---

## Task-Level Notes

### In Progress

- _None._

### Completed

- `P13-T1` — added selectable video capture mode for runs: `--video-mode browser|desktop`.
- `P12-T1` — added root `install.sh` for one-step CLI installation (`~/.local/bin/stl`) and updated README installer guidance.
- `P11-T1` — completed build verification and full smoke flow; phase-11 closed.
- Added helper scripts: `scripts/bootstrap-env.sh` (env bootstrap), `scripts/phase11-smoke.sh` (phase-11 smoke), and `scripts/validate-implementation.sh` (full validation/proof run).
- Added `docs/validation.md` with repeatable proof procedure.
- `P10-T1` — implemented `stl report` human/JSON lifecycle history output.
- `P9-T3` — implemented VNC session lifecycle + `vnc start/stop/status` and run integration hooks.
- `P9-T2` — implemented VNC display/port allocation with free-port probing.
- `P9-T1` — implemented VNC installer shell script and `stl vnc install` command.
- `P8-T1` — implemented `stl settings list/get/set` with validation and update timestamps.
- `P7-T3` — implemented `stl run-all` with aggregate summary and JSON mode.
- `P7-T2` — implemented evidence scanner and `evidence` table registration logic.
- `P7-T1` — implemented Playwright runner adapter, run record persistence, and retry policy.
- `P6-T2` — implemented `stl codify complete` for inline/file content persistence and status finalization.
- `P6-T1` — implemented `stl codify start` prompt generation and codified test row creation.
- `P5-T2` — implemented `stl explore complete` with file/flag JSON ingestion and status transitions.
- `P5-T1` — implemented `stl explore start` lifecycle transition and exploration prompt output.
- `P4-T3` — implemented `stl scenario list/get/set-status` with status filter and JSON modes.
- `P4-T2` — implemented `stl scenario add` (flags + optional content-file/editor mode + validations).
- `P4-T1` — implemented `stl scenario generate` prompt-only output contract.
- `P3-T1` — implemented `stl init` command to create `.ledger/ledger.db`, run migrations, and seed default settings.
- `P2-T3` — implemented ordered idempotent migration runner with `schema_migrations` tracking.
- `P2-T2` — implemented DB client ledger discovery (upward walk + `--ledger` override path handling).
- `P2-T1` — implemented SQLite schema for all 8 ledger tables with constraints/defaults and supporting indexes.
- `P1-T1` — scaffolded Bun/TypeScript project layout, base config files, and placeholder command/module files.

### Blocked

- _None._

---

## Decisions / ADR Notes

> Capture implementation decisions that affect later work.

- Playwright evidence mode is controlled via generated per-run Playwright config (`playwright-run-*.config.mjs`) instead of unsupported CLI flags.
- Global `--ledger` resolution is handled by `src/commands/context.ts` with argv fallback to avoid commander API inconsistencies in compiled binary runtime.
- `vnc install` supports fallback inline installer logic when `scripts/install-vnc.sh` is not colocated with compiled binary execution path.
- Desktop capture mode uses ffmpeg X11 recording to produce `desktop-full.mp4` at run root, while Playwright artifacts are written under `.../runs/{id}/playwright/` to avoid output-dir cleanup collisions.

---

## Risks & Dependencies

- Playwright availability in target repos is required for `run`/`run-all` tests.
- VNC installation depends on system packages (`xvfb`, `x11vnc`, `python3`) and network access for noVNC/WebSockify checkout.
- Binary portability should be validated on representative target environments.

---

## Next Session Checklist

1. Use `bash install.sh` for fast local CLI install; use `bash install.sh --full` when full runtime deps are needed.
2. Use `bash scripts/phase11-smoke.sh` for release smoke checks.
3. Use `bash scripts/validate-implementation.sh` + `/tmp/stl-validate.log` as proof artifact for full implementation validation.
