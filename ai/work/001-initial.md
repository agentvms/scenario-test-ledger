# scenario-test-ledger — Implementation Plan

## Context

This tool solves the problem of untracked, ad-hoc E2E testing by providing a structured, agent-friendly ledger that manages the full lifecycle of a test scenario — from initial prose description, through live agent exploration and codification, to nightly execution and bug filing. It is designed to be driven by humans, coding agents, or cronjobs via a single compiled CLI binary. The ledger (SQLite) lives inside the target repository so it is versioned alongside the code it tests.

---

## Binary & Distribution

- **Name**: `stl` (short for scenario-test-ledger)
- **Package name**: `scenario-test-ledger`
- **Runtime**: Bun — compiled to a single self-contained binary via `bun build --compile`
- **Language**: TypeScript
- **CLI framework**: `commander`
- **SQLite**: `bun:sqlite` (native, no extra dependency)
- **Ledger location**: `.ledger/ledger.db` in the target repo; CLI walks up the directory tree (git-style) to find it. Override with `--ledger <path>`.

---

## Lifecycle & Status Flow

The `scenarios.status` column is the single source of truth for pipeline position:

```
draft             → generated, not yet approved
ready             → approved, queued for agent exploration
exploring         → agent is actively navigating the scenario
explore_failed    → agent could not complete (possible bug, needs review)
explored          → agent navigated successfully, notes captured
codifying         → codifier agent is writing the E2E test
codified          → Playwright test written and linked
running           → nightly run in progress
passing           → nightly run passing
failing           → nightly run failed after 3 attempts; agent assigned to fix
requires_bug_fix  → confirmed bug, ticket filed, parked outside suite
```

**Reset paths:**
- `failing` → agent re-explores → `exploring` → … → `codified`
- `requires_bug_fix` → bug fixed externally → `ready` (full restart)

---

## Schema (8 tables in `.ledger/ledger.db`)

### `settings`
Key/value store for persisted config.
```sql
key        TEXT PRIMARY KEY
value      TEXT NOT NULL
updated_at INTEGER NOT NULL DEFAULT (unixepoch())
```
Default keys: `vnc_enabled` (0), `base_display` (99), `evidence_enabled` (1).

### `scenarios`
The core entity. Scenario content lives here, not in files.
```sql
id            INTEGER PRIMARY KEY AUTOINCREMENT
slug          TEXT UNIQUE NOT NULL          -- kebab-case stable identifier
title         TEXT NOT NULL
content       TEXT NOT NULL                -- full markdown scenario
source_prompt TEXT                         -- the prompt/ticket that spawned it
status        TEXT NOT NULL DEFAULT 'draft'
priority      TEXT NOT NULL DEFAULT 'medium'  -- low|medium|high|critical
tags          TEXT NOT NULL DEFAULT '[]'   -- JSON array
created_at    INTEGER NOT NULL DEFAULT (unixepoch())
updated_at    INTEGER NOT NULL DEFAULT (unixepoch())
```

### `explorations`
One record per agent exploration attempt.
```sql
id               INTEGER PRIMARY KEY AUTOINCREMENT
scenario_id      INTEGER NOT NULL REFERENCES scenarios(id)
status           TEXT NOT NULL DEFAULT 'pending'  -- pending|running|passed|failed
notes            TEXT                             -- narrative from agent
actions          TEXT NOT NULL DEFAULT '[]'       -- JSON array of action objects
dom_observations TEXT NOT NULL DEFAULT '[]'       -- JSON array of DOM observations
error_details    TEXT                             -- populated on failure
agent_id         TEXT                             -- optional agent identifier
started_at       INTEGER
completed_at     INTEGER
created_at       INTEGER NOT NULL DEFAULT (unixepoch())
```

**Actions JSON shape:**
```json
[{ "step": 1, "type": "navigate|click|fill|assert|screenshot|wait",
   "selector": "CSS selector", "value": "input value", "url": "URL if navigating",
   "description": "What you did", "screenshot": "relative path", "timestamp": "ISO" }]
```

**DOM observations JSON shape:**
```json
[{ "purpose": "What this element is for", "selector": "#recommended-selector",
   "attributes": {"id": "...", "class": "...", "type": "..."},
   "text_content": "visible text", "location": "page or modal name" }]
```

### `codified_tests`
The generated Playwright TypeScript test.
```sql
id             INTEGER PRIMARY KEY AUTOINCREMENT
scenario_id    INTEGER NOT NULL REFERENCES scenarios(id)
exploration_id INTEGER NOT NULL REFERENCES explorations(id)
content        TEXT NOT NULL        -- full Playwright test source code
status         TEXT NOT NULL DEFAULT 'active'  -- active|outdated|deprecated
created_at     INTEGER NOT NULL DEFAULT (unixepoch())
updated_at     INTEGER NOT NULL DEFAULT (unixepoch())
```

### `test_runs`
Each execution of a codified test (nightly or manual).
```sql
id               INTEGER PRIMARY KEY AUTOINCREMENT
codified_test_id INTEGER NOT NULL REFERENCES codified_tests(id)
scenario_id      INTEGER NOT NULL REFERENCES scenarios(id)
status           TEXT NOT NULL DEFAULT 'pending'  -- pending|running|passed|failed|error
attempt          INTEGER NOT NULL DEFAULT 1
exit_code        INTEGER
stdout           TEXT
stderr           TEXT
vnc_session_id   INTEGER REFERENCES vnc_sessions(id)
started_at       INTEGER
completed_at     INTEGER
created_at       INTEGER NOT NULL DEFAULT (unixepoch())
```

### `evidence`
Screenshots and videos captured during a test run.
```sql
id          INTEGER PRIMARY KEY AUTOINCREMENT
test_run_id INTEGER NOT NULL REFERENCES test_runs(id)
type        TEXT NOT NULL   -- screenshot|video
file_path   TEXT NOT NULL   -- relative to .ledger/
step_name   TEXT
size_bytes  INTEGER
captured_at INTEGER NOT NULL DEFAULT (unixepoch())
```

Files land in: `.ledger/evidence/runs/{run_id}/screenshots/` and `.../videos/`
Playwright is invoked with `--output .ledger/evidence/runs/{run_id}` and `--screenshot=on --video=on` (toggleable via settings).

### `bug_reports`
Filed when an agent confirms a real bug.
```sql
id          INTEGER PRIMARY KEY AUTOINCREMENT
scenario_id INTEGER NOT NULL REFERENCES scenarios(id)
test_run_id INTEGER REFERENCES test_runs(id)
external_id TEXT            -- Linear/Jira ticket ID
title       TEXT NOT NULL
description TEXT
status      TEXT NOT NULL DEFAULT 'open'  -- open|resolved
created_at  INTEGER NOT NULL DEFAULT (unixepoch())
updated_at  INTEGER NOT NULL DEFAULT (unixepoch())
```

### `vnc_sessions`
Tracks running VNC sessions and their port allocations.
```sql
id             INTEGER PRIMARY KEY AUTOINCREMENT
display_number INTEGER NOT NULL   -- e.g. 99 → DISPLAY=:99
vnc_port       INTEGER NOT NULL   -- 5900 + display_number
ws_port        INTEGER NOT NULL   -- WebSockify port
novnc_port     INTEGER NOT NULL   -- noVNC HTTP port
status         TEXT NOT NULL DEFAULT 'starting'  -- starting|running|stopped|error
pids           TEXT NOT NULL DEFAULT '{}'        -- JSON: {xvfb, x11vnc, websockify, novnc}
started_at     INTEGER
stopped_at     INTEGER
created_at     INTEGER NOT NULL DEFAULT (unixepoch())
```

**Port allocation strategy:** Start from `base_display` setting (default 99). For each candidate display N, check if ports `5900+N`, `6080+N`, `6081+N` are free. Increment N until a free slot is found.

---

## Project Structure

```
scenario-test-ledger/
├── src/
│   ├── cli.ts                      # Entry point, registers all commands
│   ├── db/
│   │   ├── client.ts               # DB connection; walks up dirs to find .ledger/
│   │   ├── schema.ts               # All CREATE TABLE SQL strings
│   │   └── migrations.ts           # Versioned migration runner
│   ├── commands/
│   │   ├── init.ts                 # stl init
│   │   ├── scenario.ts             # stl scenario *
│   │   ├── explore.ts              # stl explore *
│   │   ├── codify.ts               # stl codify *
│   │   ├── run.ts                  # stl run *
│   │   ├── settings.ts             # stl settings *
│   │   ├── vnc.ts                  # stl vnc *
│   │   └── report.ts               # stl report
│   ├── prompts/
│   │   ├── scenario-gen.ts         # Prompt template for scenario generation
│   │   ├── explore.ts              # Prompt template for exploration agent
│   │   └── codify.ts               # Prompt template for codification agent
│   ├── playwright/
│   │   ├── runner.ts               # Invokes playwright CLI, captures exit code
│   │   └── evidence.ts             # Scans output dir, registers files in evidence table
│   └── vnc/
│       ├── ports.ts                # Dynamic port/display allocation
│       ├── session.ts              # Start/stop Xvfb, x11vnc, WebSockify, noVNC
│       └── installer.ts            # Downloads and installs VNC stack
├── scripts/
│   └── install-vnc.sh              # Bash: apt deps + noVNC + WebSockify download
├── dist/                           # Compiled binary output (gitignored)
├── package.json
├── tsconfig.json
└── bunfig.toml
```

---

## CLI Commands

### Ledger Management
```
stl init                            # Create .ledger/ledger.db in current directory
```

### Scenario Commands
```
stl scenario generate               # Print a structured prompt → agent writes the scenario
stl scenario add                    # Import scenario interactively (opens $EDITOR) or via flags
  --title <title>
  --content <text>
  --content-file <path>
  --slug <slug>
  --priority low|medium|high|critical
  --tags <comma-separated>
  --source-prompt <text>
stl scenario list                   # Table of all scenarios with status + priority
  --status <status>                 # Filter by status
  --json                            # JSON output
stl scenario get <id|slug>          # Full detail view of one scenario
  --json
stl scenario set-status <id> <status>  # Manually advance or reset status
```

### Explore Commands
```
stl explore start <scenario-id>     # Print structured prompt for exploration agent
stl explore complete <exploration-id>
  --status passed|failed            # Required
  --notes <text>
  --actions <json-string>
  --actions-file <path>
  --dom <json-string>
  --dom-file <path>
  --error <text>                    # Error details if failed
  --agent-id <id>
```

### Codify Commands
```
stl codify start <exploration-id>   # Print structured prompt for codifier agent
stl codify complete <codified-id>
  --content <code-string>
  --content-file <path>             # Path to .spec.ts file
```

### Run Commands
```
stl run <codified-test-id>          # Run one test via Playwright; capture evidence
  --no-evidence                     # Skip screenshot/video capture
  --vnc                             # Start VNC session before running
stl run-all                         # Run all active codified tests (nightly entry point)
  --no-evidence
  --json                            # JSON output for CI
```

### Settings Commands
```
stl settings list
stl settings get <key>
stl settings set <key> <value>
```

### VNC Commands
```
stl vnc install                     # Download noVNC + WebSockify; install system deps
stl vnc start                       # Allocate display, start Xvfb+x11vnc+WebSockify+noVNC
stl vnc stop [session-id]           # Stop a session (defaults to most recent running)
stl vnc status                      # List all sessions with ports and PIDs
```

### Report Commands
```
stl report <scenario-id|slug>       # Full history: status, explorations, runs, evidence, bugs
  --json
```

---

## Prompts (Output Only — No LLM Calls)

### `stl scenario generate`
Prints a prompt instructing an agent to produce a JSON object with:
`{ slug, title, priority, tags[], content }` — then the human/agent feeds that to `stl scenario add`.

### `stl explore start <scenario-id>`
Prints the scenario content + step-by-step instructions for the exploration agent:
- Navigate the app following the scenario steps
- Record every action with selector/URL/value/description
- Note DOM elements (ID, class, attributes) usable as selectors
- When done: call `stl explore complete <exploration-id> --status passed|failed ...`

### `stl codify start <exploration-id>`
Prints the scenario + exploration notes + actions + DOM observations + instructions for the codifier agent:
- Write a complete Playwright TypeScript test
- Use selectors from DOM observations
- Add proper assertions
- When done: call `stl codify complete <codified-id> --content-file path/to/test.spec.ts`

---

## VNC Architecture

**Stack:** Xvfb → x11vnc → WebSockify → noVNC (browser)

**Per session:**
1. Find free display N (starting from `base_display` setting, incrementing)
2. Check ports `5900+N` (VNC), `6080+N` (WebSockify), `6081+N` (noVNC HTTP) are all free
3. Start `Xvfb :N -screen 0 1920x1080x24`
4. Start `x11vnc -display :N -rfbport 5900+N -forever -nopw -noxdamage`
5. Start `websockify 6080+N localhost:5900+N`
6. Serve noVNC HTML on port `6081+N`
7. Store all PIDs in `vnc_sessions.pids` (JSON)
8. Playwright inherits `DISPLAY=:N` from the session

**Auth:** None by default (localhost only). VNC password support planned as a future setting.

**Installer (`scripts/install-vnc.sh`):**
- `apt-get install -y xvfb x11vnc python3`
- Clone noVNC to `~/.stl/novnc`
- Clone WebSockify to `~/.stl/websockify`

---

## Build & Distribution

```json
// package.json (key parts)
{
  "name": "scenario-test-ledger",
  "bin": { "stl": "./dist/stl" },
  "scripts": {
    "build": "bun build --compile --outfile dist/stl src/cli.ts",
    "dev": "bun run src/cli.ts"
  }
}
```

The binary is self-contained; no Bun/Node runtime needed in target repos.

---

## Build Order

1. **Project setup** — `package.json`, `tsconfig.json`, `bunfig.toml`, directory structure
2. **DB layer** — `schema.ts`, `client.ts` (dir-walk), `migrations.ts`
3. **`stl init`** — creates `.ledger/ledger.db`, runs migrations
4. **Scenario commands** — generate, add, list, get, set-status
5. **Explore commands** — start (prompt output), complete (both JSON file + flags)
6. **Codify commands** — start (prompt output), complete
7. **Playwright runner + evidence** — `run` and `run-all` commands
8. **Settings commands**
9. **VNC** — ports, session, installer, vnc commands
10. **Report command**
11. **Build verification** — compile binary, smoke test all commands

---

## Verification

```bash
# Build
bun run build

# Init a test ledger
mkdir /tmp/test-repo && cd /tmp/test-repo
./dist/stl init                        # creates .ledger/ledger.db

# Scenario pipeline
./dist/stl scenario generate           # prints prompt
./dist/stl scenario add --title "Login flow" --content "..." --slug login-flow
./dist/stl scenario list
./dist/stl scenario get 1

# Exploration
./dist/stl explore start 1             # prints exploration prompt (shows exploration ID)
./dist/stl explore complete 1 --status passed --notes "Navigated successfully" \
  --actions '[{"step":1,"type":"navigate","url":"http://localhost:3000","description":"Open app"}]' \
  --dom '[{"purpose":"Login button","selector":"#login-btn","attributes":{"id":"login-btn"}}]'

# Codification
./dist/stl codify start 1              # prints codification prompt (shows codified_test ID)
./dist/stl codify complete 1 --content "import { test } from '@playwright/test'; ..."

# Run (Playwright must be available in the test repo)
./dist/stl run 1

# VNC
./dist/stl vnc install
./dist/stl vnc start
./dist/stl vnc status

# Report
./dist/stl report 1
```
