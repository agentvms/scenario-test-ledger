# STL Project Prime - Dynamic Context Discovery

**Purpose:** Quick commands to discover and understand the Scenario Test Ledger (stl) project at any time.

**Project location:** `/home/ubuntu/repos/scenario-test-ledger`

**Trigger:** `/prime`

---

## 🤖 Agent Instructions

### When to Invoke
Use this prompt when:
- **Starting a new task** - Get oriented with current project state
- **Resuming after a break** - Check what changed, what's running
- **User asks "what's the status?"** - Quick project overview
- **Debugging issues** - Verify environment, services, data
- **Before making changes** - Understand current state first

### Pre-Flight Checklist (run these FIRST)
1. `stl scenario list` - See all scenarios and their status
2. `cat progress.md` - What was being worked on last
3. `cat .tmux-sessions.json` + `tmux ls` - What services are running
4. `git status` - Any pending changes

### What to Report Back
After running discovery, summarize:
- **Scenario count by status** (e.g., "2 passing, 13 draft")
- **Next scenario in queue** (if any)
- **Running services** (dashboard, VNC sessions)
- **Recent activity** (last 3-5 test runs)
- **Git status** (clean or dirty, on which branch)
- **Any blockers** (missing dependencies, failed services)

---

## 🔍 Quick Discovery Commands

### Get Current State (run these first)

```bash
cd /home/ubuntu/repos/scenario-test-ledger

# What scenarios exist and their status?
stl scenario list

# What's next in the queue?
stl scenario next

# Check if ledger exists and has data
sqlite3 .ledger/ledger.db "SELECT COUNT(*) FROM scenarios; SELECT COUNT(*) FROM test_runs;"

# Recent activity?
sqlite3 .ledger/ledger.db "SELECT id, slug, status, updated_at FROM scenarios ORDER BY updated_at DESC LIMIT 10;"
```

### Check Running Services

```bash
# Any tmux sessions running?
cat .tmux-sessions.json

# Check active tmux sessions
tmux ls 2>/dev/null || echo "No active sessions"

# Dashboard running?
curl -s http://localhost:4199 >/dev/null && echo "Dashboard UP on 4199" || echo "Dashboard DOWN"

# Any VNC sessions?
sqlite3 .ledger/ledger.db "SELECT id, display_number, status FROM vnc_sessions WHERE status='running';"
```

---

## 📁 Project Structure Discovery

```bash
# What's in the repo?
ls -la

# Source code structure
find src -name "*.ts" | head -20

# Recent changes?
git log --oneline -10

# Any pending changes?
git status
```

---

## 🗄️ Database Discovery

```bash
# All tables and row counts
sqlite3 .ledger/ledger.db ".tables"
sqlite3 .ledger/ledger.db "SELECT 'scenarios: ' || COUNT(*) FROM scenarios UNION ALL SELECT 'explorations: ' || COUNT(*) FROM explorations UNION ALL SELECT 'codified_tests: ' || COUNT(*) FROM codified_tests UNION ALL SELECT 'test_runs: ' || COUNT(*) FROM test_runs;"

# Scenario status breakdown
sqlite3 .ledger/ledger.db "SELECT status, COUNT(*) FROM scenarios GROUP BY status;"

# Recent test runs
sqlite3 .ledger/ledger.db "SELECT tr.id, tr.status, tr.attempt, s.slug FROM test_runs tr JOIN scenarios s ON tr.scenario_id = s.id ORDER BY tr.id DESC LIMIT 10;"

# Evidence collected
sqlite3 .ledger/ledger.db "SELECT type, COUNT(*) FROM evidence GROUP BY type;"
```

---

## 📚 Learn the Codebase

```bash
# Read the main CLI entry point
cat src/cli.ts

# Read a specific command
cat src/commands/<command>.ts

# Database schema
cat src/db/schema.ts

# Prompts used for AI agents
ls src/prompts/
cat src/prompts/*.ts

# Recent documentation
cat progress.md
cat README.md
```

---

## 🛠️ Environment Check

```bash
# Is stl CLI installed?
which stl || echo "stl not in PATH - run: bash install.sh"

# Bun available?
bun --version

# Playwright browsers?
playwright --version

# Check ledger location
stl settings get ledger_path 2>/dev/null || echo "Using default: .ledger/ledger.db"
```

---

## 🎯 Typical Entry Points

### "I want to add a new test scenario"
```bash
stl scenario generate          # See the prompt template
stl scenario add --title "..." # Create it
```

### "I need to continue work on a scenario"
```bash
stl scenario get <id>          # Read full scenario
stl workflow prompt <id>       # Get AI workflow prompt
```

### "I want to run tests"
```bash
stl run <codified-id>          # Single test
stl run-all                    # All active tests
```

### "Something broke, debug it"
```bash
stl doctor                     # Diagnostic check
bash scripts/validate-implementation.sh  # Full validation
```

---

## 📖 Context Files

| File | Purpose |
|------|---------|
| `CLAUDE.md` | Agent instructions |
| `README.md` | Project overview |
| `progress.md` | Current work status |
| `docs/validation.md` | Validation guide |
| `.ledger/ledger.db` | State database |

---

## 💡 Quick Tips

- **Always run `stl scenario list` first** to see current state
- **Check `progress.md`** for what was being worked on
- **Use `--json` flag** for machine-readable output
- **Ledger is source of truth** - scenarios flow: `draft → ready → exploring → explored → codifying → codified → running → passing/failing`
- **Preview URLs:** `https://tiny-monkey-34-{PORT}.pxy.staging.agentvms.com`

---

### Usage Pattern

```
User: "Continue working on the dashboard"
Agent: [invokes /prime]
Agent: "Here's the current state:
  - 15 scenarios (2 passing, 13 draft)
  - Dashboard running on port 4199
  - Last work: scenario #3 (dashboard-inline-screenshots)
  - Git: clean on main branch
  
  Ready to continue. Which scenario should I focus on?"
```

---

**Summary:** This is your **project orientation** prompt. Run it early, run it often. The ledger database (`.ledger/ledger.db`) is the source of truth for all scenario state.
