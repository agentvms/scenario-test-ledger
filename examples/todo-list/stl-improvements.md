# STL Improvements (draft)

Notes from hands-on usage in `~/examples/todo-list` on 2026-02-24.

## 1) Add built-in test interaction delay ("slow mode")

**Why:** During `stl run`, browser actions are too fast to observe in VNC/live demos. We had to add custom `STEP_DELAY_MS` logic directly inside test files.

**Proposal:** Add a native run-level delay option that works without modifying test code.

### Suggested UX

- CLI flag: `stl run <id> --step-delay-ms 500`
- Optional shorthand: `stl run <id> --slow` (maps to e.g. 300ms)
- Also support env var: `STL_STEP_DELAY_MS=500`
- Include chosen delay in JSON output (`--json`) and run metadata.

### Expected behavior

- Applies globally to Playwright actions for generated/codified tests.
- Works in headless and `--vnc` modes.
- Default remains no delay (`0ms`) for CI speed.

### Benefit

- Better debugging and demo ergonomics.
- No test-file pollution with `waitForTimeout()` helpers.

---

## 2) Add preflight dependency check with actionable output

**Why:** Initial runs failed repeatedly when `@playwright/test` was missing; STL retried 3 times before surfacing a pass after manual setup.

**Proposal:** Before first attempt, detect common setup issues and print a targeted checklist.

### Suggested checks

- `@playwright/test` resolvable
- Playwright browser installed (Chromium)
- App URL reachable (if required by scenario)

### Suggested output

- `stl doctor run <id>` command (or automatic preflight block)
- Clear fix commands (e.g., `npm i -D @playwright/test`, `npx playwright install chromium`)

---

## 3) Better evidence discoverability in `stl report`

**Why:** Evidence files were present, but finding exact screenshot/video paths required manual filesystem lookup.

**Proposal:** Add per-run evidence summary and top file links directly in report output.

### Suggested report snippet

- Run #12: `passed`
  - screenshots: 1 (`.ledger/evidence/runs/12/.../test-finished-1.png`)
  - videos: 1 (`.ledger/evidence/runs/12/.../video.webm`)

---

## 4) Surface VNC access details when using `--vnc`

**Why:** `stl run --vnc --json` returned `vncSessionId`, but we still had to manually discover ports/URLs.

**Proposal:** Print connection details directly:

- local noVNC URL
- (if available) proxy URL
- session status and cleanup hint

---

## 5) Add lightweight web app integration for scenario/run visibility

**Why:** We built a local dashboard to show scenario status, run history, logs, and evidence. This was very useful for debugging and sharing progress, but required custom scripting.

**Proposal:** Add first-party STL support for a small static dashboard.

### Suggested UX

- `stl dashboard build` → exports JSON (or full static site) from `.ledger/ledger.db`
- `stl dashboard serve` → serves a local web UI
- Optional `--watch` mode to auto-refresh as runs complete

### Suggested dashboard views

- Scenario list with status/priority/tags
- Run timeline per scenario (attempts, duration, pass/fail)
- Log viewer (`stdout`/`stderr`)
- Evidence gallery (screenshots/videos/artifacts) with links

### Benefit

- Faster triage and demoing
- Easier sharing with non-CLI users
- Reduces repeated custom one-off tooling per repo

---

## 6) Add first-class video annotations + run notes + next-run agent handoff

**Why:** During review, humans need to mark exact moments in run videos (e.g., flaky click target at `00:04.2`) and communicate that context to the next automation pass.

**Prototype in this repo now:**
- Latest run has a larger video player.
- Users can draw on a canvas overlay at current timestamp and save a note.
- Annotation markers appear on a timeline under the video.
- Each saved annotation captures a PNG screenshot of the current video frame + drawing overlay.
- Users can jump/delete annotations, preview/download annotation screenshots, and leave free-form run notes.
- A "Copy handoff for agent" action composes run notes + timestamped annotations.

(Currently this prototype stores notes + annotation screenshots in browser `localStorage`; this is intentionally lightweight for UI iteration.)

**Important product requirement:** the embedded STL web UI should run with a small backend (not static-only) so it can persist annotation screenshots/images directly to disk (e.g. `.ledger/evidence/annotations/...`) and store references in the ledger DB.

**Proposal for STL core product:**

### Data model

- Persist annotations in ledger (`test_runs`-scoped):
  - timestamp
  - note text
  - optional drawing strokes payload
  - rendered screenshot path (`.ledger/evidence/...`) for the annotated frame
  - author / created_at
- Persist run notes (`test_runs` or `scenario` scope) with status (open/resolved).

### CLI + workflow integration

- `stl notes add --run <id> --time 4.2 --note "..."`
- `stl notes list --run <id>`
- `stl notes resolve --note <id>`
- Inject unresolved run notes/annotations into next relevant agent prompt (`explore`, `codify`, or `run`) automatically.

### UX behavior

- Show markers in built-in dashboard video timeline.
- Clicking marker seeks to timestamp and shows note/drawing.
- "Next run context" panel summarizes unresolved human notes that the agent must consider.

### Benefit

- Human-in-the-loop debugging becomes structured and auditable.
- High-signal feedback survives across reruns.
- Agent behavior can explicitly incorporate reviewer guidance on the next cycle.

---

## Open questions for STL team

1. Preferred naming for delay option: `--slow`, `--step-delay-ms`, or both?
2. Should delay value be persisted per scenario/codified test profile?
3. Should preflight failures short-circuit retries (instead of burning attempts)?
4. Should `stl report` include evidence counts by default or behind a verbose flag?
5. Should dashboard support be JSON-only export first, or a built-in static UI from day one?
6. Should `stl dashboard` be read-only, or eventually allow status transitions/actions from the UI?
7. For annotations, should drawing payloads be stored directly in SQLite (JSON) or as sidecar files with DB references?
8. At which workflow stage should unresolved run notes be injected by default (`explore`, `codify`, `run`, or all three)?
9. Should notes support assignment/ownership (human vs agent) and resolved state transitions?
