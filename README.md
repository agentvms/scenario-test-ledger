# Scenario Test Ledger

`stl` is a CLI for managing scenario-driven E2E testing lifecycle data in a repo-local SQLite ledger.

## Quick install

From this repository root:

```bash
bash install.sh
```

This will:
- ensure Bun is available
- install project deps
- compile `dist/stl`
- install `stl` to `~/.local/bin/stl`

Optional full setup (system deps + Playwright + VNC assets):

```bash
bash install.sh --full
```

Custom install location:

```bash
bash install.sh --prefix /custom/bin
```

## Queue + workflow helpers

You can ask the ledger for the next ready scenario by priority:

```bash
stl scenario next
# or machine-readable
stl scenario next --json
```

You can also print an embedded end-to-end workflow prompt for agents/humans:

```bash
# for next ready scenario
stl workflow prompt

# for specific scenario
stl workflow prompt 1

# machine-readable wrapper
stl workflow prompt --json
```

Workflow/explore/codify prompt outputs now include a **"Next run context"** section that summarizes unresolved run notes and active annotations for the scenario.

You can manage notes from CLI:

```bash
stl notes add --run 1 --note "flaky click" --time 4.2
stl notes list --run 1 --open-only
stl notes resolve --note 1
```

## Video capture modes

When running tests, you can choose how video is captured:

```bash
# default: Playwright viewport video (no browser chrome/url bar)
stl run 1 --vnc --video-mode browser

# full desktop/X11 recording (captures browser chrome/url bar)
stl run 1 --vnc --video-mode desktop
```

`desktop` mode requires `--vnc` and `ffmpeg`.

## Validate / prove implementation

- Full validation suite: `bash scripts/validate-implementation.sh`
- Phase-11 smoke only: `bash scripts/phase11-smoke.sh`
- Environment bootstrap only: `bash scripts/bootstrap-env.sh`

See: `docs/validation.md`

## Script roles

- `install.sh`: install/build/install-local CLI entrypoint for users.
- `scripts/bootstrap-env.sh`: host provisioning (Bun/system deps/Playwright/VNC assets).
- `scripts/phase11-smoke.sh`: release smoke flow wrapper around `stl` commands.
- `scripts/validate-implementation.sh`: assertion-driven end-to-end validation wrapper around `stl` commands.
