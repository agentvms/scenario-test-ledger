---
name: stl-scenario-runner
description: Use this skill when working scenario-test-ledger (stl) lifecycle tasks in this repo. It covers queue selection, exploration, codification, execution, and reporting, with expected plain-text outputs and ID handoffs.
---

# STL Scenario Runner

## When to use

Use this skill when a user asks to:
- pick the next scenario to work on
- run a specific scenario through the ledger lifecycle
- understand what `stl` command to run next

## Preconditions

1. Run from the target repo root (`~/examples/todo-list`) when possible.
2. Ledger exists (`.ledger/ledger.db`). If missing:
   - `stl init`
3. App is reachable at `http://localhost:4173`. If not:
   - `python3 -m http.server 4173`
4. For `stl run`, Playwright must be available in the repo.

If `stl` is not in `PATH`, use:
- `/home/ubuntu/repos/scenario-test-ledger/dist/stl`

If not in repo root, pass ledger explicitly:
- `stl --ledger ~/examples/todo-list/.ledger/ledger.db <command>`

## Core commands and what to expect

- `stl scenario next`
  - Plain text queue result with ID/slug/title/priority.
  - If none: `No ready scenarios found.`

- `stl workflow prompt [scenario-id-or-slug]`
  - Embedded full workflow prompt from `stl`.
  - If no argument, chooses next ready scenario.

- `stl explore start <scenario-id-or-slug>`
  - Prints prompt beginning with `Exploration ID: <n>`.
  - Capture `<n>` for `explore complete`.

- `stl explore complete <exploration-id> --status passed|failed --notes "..." --actions '[...]' --dom '[...]'`
  - Moves scenario to `explored` (passed) or `explore_failed` (failed).

- `stl codify start <exploration-id>`
  - Prints prompt beginning with `Codified Test ID: <n>`.
  - Capture `<n>` for `codify complete`.

- `stl codify complete <codified-id> --content-file path/to/test.spec.ts`
  - Saves test source and moves scenario to `codified`.

- `stl run <codified-test-id>`
  - Executes up to 3 attempts.
  - Plain output includes final status and attempts.

- `stl report <scenario-id-or-slug>`
  - Prints lifecycle summary (explorations, codified tests, runs, evidence, bugs).

> JSON is optional for programmatic use: add `--json` where supported.

## Standard single-scenario workflow

1. Select scenario:
   - `stl scenario next`
2. Print orchestration instructions:
   - `stl workflow prompt <scenario-id>`
3. Start exploration:
   - `stl explore start <scenario-id>`
   - Capture `Exploration ID`.
4. Complete exploration:
   - `stl explore complete <exploration-id> --status passed --notes "..." --actions '[...]' --dom '[...]'`
5. Start codification:
   - `stl codify start <exploration-id>`
   - Capture `Codified Test ID`.
6. Write test file (Playwright `.spec.ts`) in repo.
7. Complete codification:
   - `stl codify complete <codified-id> --content-file <path>`
8. Run test:
   - `stl run <codified-id> --no-evidence`
9. Summarize:
   - `stl report <scenario-id>`

## Troubleshooting quick checks

- `Error: Ledger database not found...`
  - `cd` into repo with `.ledger`, or pass `--ledger`.

- `Codified test <id> has empty content.`
  - Ensure `codify complete` was run with non-empty test source.

- `playwright` not found / browser missing
  - Install project deps and Chromium before `stl run`.
