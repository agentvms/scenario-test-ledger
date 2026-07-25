# Dashboard Evidence Viewer Fix - Status Report

**Date:** 2026-02-25
**Last Updated:** 2026-02-25 16:45 UTC

---

## Completed

### SCENARIO #1: Dashboard evidence viewer (links)
**Status:** passing ✅

Screenshots and videos now show as clickable links (not plain text counts).

---

## Atomic User Action Scenarios

Each scenario = 1 atomic user action = 1 testable behavior.

### VIDEO EVIDENCE (6 scenarios)

| ID | Slug | User Action |
|----|------|-------------|
| 6 | video-show-inline-player | See `<video controls>` instead of download link |
| 7 | video-featured-large | Featured video displays at large size |
| 8 | video-annotation-canvas | Canvas overlay appears for drawing |
| 9 | video-save-annotation | Save annotation with note at timestamp |
| 10 | video-annotation-timeline | See markers on timeline for annotations |
| 11 | video-annotation-seek | Click marker to seek video |

### SCREENSHOT EVIDENCE (1 scenario)

| ID | Slug | User Action |
|----|------|-------------|
| 12 | screenshot-show-inline | See `<img>` instead of download link |

### NOTES & HANDOFF (3 scenarios)

| ID | Slug | User Action |
|----|------|-------------|
| 13 | run-notes-add | Add note to specific run |
| 14 | scenario-notes-add | Add note to scenario (new) |
| 15 | notes-copy-handoff | Copy all notes as agent handoff |

---

## Pipeline Order

Each scenario follows: `Explore → Codify → Run`

**Suggested order:**
1. Start with #6 (video inline) - simplest video change
2. Then #12 (screenshot inline) - similar pattern
3. Then #7 (featured video) - styling enhancement
4. Then #8-#11 (annotations) - requires #6 first
5. Then #13-#15 (notes) - independent of video

---

## Reference

Todo-list dashboard: `~/examples/todo-list/scenarios/dashboard.js`

---

## Running Dashboard

```bash
# Start dashboard
tmux new-session -d -s dashboard "cd /home/ubuntu/repos/scenario-test-ledger && bun run src/cli.ts dashboard serve --host 0.0.0.0 --port 4199 > /tmp/dashboard.log 2>&1"

# View logs
tail -f /tmp/dashboard.log

# Proxy URL
https://tiny-monkey-34-4199.pxy.staging.agentvms.com
```

---

## Current Scenarios

```
ID   SLUG                         STATUS   PRIORITY
1    dashboard-evidence-viewer    passing  high
6    video-show-inline-player    draft    high
7    video-featured-large        draft    high
8    video-annotation-canvas     draft    high
9    video-save-annotation       draft    high
10   video-annotation-timeline   draft    high
11   video-annotation-seek       draft    high
12   screenshot-show-inline     draft    high
13   run-notes-add              draft    high
14   scenario-notes-add         draft    high
15   notes-copy-handoff         draft    high
```

---

## Next Step

Start with **Scenario #6**: Explore todo-list code → Create test → Implement inline video player.
