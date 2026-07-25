# todo-list example app

Simple static todo app for testing `stl` scenario workflows.

## Run locally

```bash
cd ~/examples/todo-list
python3 -m http.server 4173
```

Open: http://localhost:4173

## App behavior

- Add a todo item
- Toggle complete/incomplete
- Delete an item
- Clear all completed items
- Data persists in `localStorage`

## Scenario files

Scenario drafts live in `./scenarios/*.md` and are already loaded into `.ledger/ledger.db`.

## Update ledger schema (recommended after STL upgrades)

```bash
cd ~/examples/todo-list
stl --ledger .ledger/ledger.db init
# or: npm run ledger:init
```

## Run one scenario with pi

```bash
cd ~/examples/todo-list
scripts/pi-run-scenario.sh 1
```

Optional env overrides:

```bash
PI_MODEL="anthropic/claude-sonnet-4-5" scripts/pi-run-scenario.sh 1
```

This uses:
- `scripts/pi-run-scenario.sh` (wrapper)
- `prompts/pi-run-scenario.md` (agent instructions)

## STL built-in dashboard (recommended)

Serve the first-party STL dashboard (with watch mode and persisted notes/annotations APIs):

```bash
cd ~/examples/todo-list
stl --ledger .ledger/ledger.db dashboard serve --watch --port 4199
# or: npm run dashboard:serve
```

Open:
- http://127.0.0.1:4199

Build export JSON:

```bash
stl --ledger .ledger/ledger.db dashboard build --out .ledger/dashboard.json
# or: npm run dashboard:build
```

### Notes + handoff workflow

```bash
stl --ledger .ledger/ledger.db notes add --run 1 --note "flaky click" --time 4.2
stl --ledger .ledger/ledger.db notes list --run 1 --open-only
stl --ledger .ledger/ledger.db workflow prompt 1
```

`workflow prompt`, `explore start`, and `codify start` now include a **Next run context** section with unresolved notes/annotations.

## Legacy static dashboard prototype (optional)

The older static dashboard remains under `./scenarios/` for reference:

```bash
npm run dashboard:data:legacy
# then open http://localhost:4173/scenarios/
```
