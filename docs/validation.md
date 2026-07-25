# Validation / Proof Guide

Use this guide to validate and prove the `stl` implementation end-to-end.

## 1) Install CLI and optionally bootstrap environment

Fast CLI install:

```bash
bash install.sh
```

Full environment bootstrap (includes runtime deps):

```bash
bash install.sh --full
# or directly
bash scripts/bootstrap-env.sh
```

This installs:
- Bun
- system deps (`sqlite3`, `xvfb`, `x11vnc`, etc.)
- Playwright Chromium
- noVNC + websockify assets under `~/.stl/`

## 2) Build binary

```bash
bun run build
ls -la dist/stl
```

Expected: `dist/stl` exists and is executable.

## 3) Run full implementation validation

```bash
bash scripts/validate-implementation.sh
```

By default it uses:
- workspace: `/tmp/stl-validate-repo`
- log: `/tmp/stl-validate.log`

Custom paths:

```bash
bash scripts/validate-implementation.sh /tmp/custom-validate-repo /tmp/custom-validate.log
```

## Optional visual mode validation

To validate full desktop video capture (with browser chrome/url bar):

```bash
stl run 1 --vnc --video-mode desktop
```

For viewport-only Playwright capture:

```bash
stl run 1 --vnc --video-mode browser
```

## What the validation script proves

It executes and verifies:
- `init` (including idempotent re-run)
- scenario flow (`generate/add/list/get/set-status`)
- explore flow (`start/complete`)
- codify flow (`start/complete`)
- run flow (`run`, retries, evidence toggle)
- run-all flow (`--json` shape)
- settings flow (`set/get` roundtrip)
- VNC flow (`install/start/status/stop`)
- run with VNC (`run --vnc`)
- reporting (`report` human + json)

It also enforces assertions (e.g. evidence should not increase with `--no-evidence`).

## 4) Additional manual checks (notes/annotations + prompt handoff)

```bash
# Add/list/resolve notes
stl notes add --run 1 --note "flaky click" --time 4.2
stl notes list --run 1 --json
stl notes resolve --note 1

# Verify prompt handoff includes unresolved context
stl workflow prompt 1
stl workflow prompt 1 --json | jq '.unresolvedNotes'
```

Expected:
- `workflow prompt` text includes `Next run context (unresolved notes + annotations)`.
- `--json` output includes `unresolvedNotes.notes[]` and `unresolvedNotes.annotations[]`.

## 5) Quick smoke shortcut (phase-11)

```bash
bash scripts/phase11-smoke.sh
```

This runs the phase-11 sequence quickly and is useful for release checks.
