# Dashboard UI Improvements Plan

**Date:** 2026-02-26
**Files:** `src/dashboard/static/dashboard.css`, `src/dashboard/static/dashboard.js`
**Server changes required:** None

---

## Background

The STL Dashboard displays a hierarchy of test lifecycle data:
`Scenario → Codified Test → Run → (Notes, Annotations, Evidence)`

With 15 scenarios, 21 runs, and 118 evidence files, the current UI is an extremely long page of dense text with no visual hierarchy, no color coding, and poor information density. Every section is always fully expanded making it unusable in practice.

---

## Problems to Fix

### P1 — Raw key=value metadata strings
**Current:** `slug=dashboard-evidence-viewer status=passing priority=high runs=2 evidence=4 openNotes=0 scenarioNotes=0 annotations=0`
**Problem:** Debug-log format rendered directly as UI text. Unreadable at a glance.

### P2 — No status color coding
**Current:** `passed` and `failed` runs look identical — plain gray text.
**Problem:** With 12 failed / 9 passed runs, failures are invisible. Most critical info has no visual signal.

### P3 — Nothing is collapsible
**Current:** All 15 scenarios are fully expanded with all nested content always visible.
**Problem:** Page is an endless scroll. Users can't focus on what matters.

### P4 — Annotations form always fully visible
**Current:** The full annotation form (including "Optional drawing JSON payload" textarea and file picker) is rendered for every single run, even with 0 annotations.
**Problem:** ~200px of clutter per run for a rarely-used feature.

### P5 — Unix timestamps
**Current:** `created=1772035641`
**Problem:** Meaningless to humans. Should be `Feb 26, 17:14`.

### P6 — Nested bullet-list hierarchy
**Current:** Scenario → Codified Test → Run → Notes uses nested `<ul><li>` indentation at depth 4+.
**Problem:** Hard to track what belongs to what. No visual separation between levels.

### P7 — Orphaned summary card
**Current:** The grid uses `auto-fit minmax(140px, 1fr)`. "Bug Reports" card wraps to a second row alone.
**Problem:** Visually broken on most screen widths.

### P8 — "Optional drawing JSON payload" textarea
**Current:** A raw JSON textarea exposed in every annotation form.
**Problem:** Developer-only internal field that adds noise to the user-facing form.

---

## Changes

### Change 1 — Collapsible scenario cards
**File:** `dashboard.js` (render) + `dashboard.css` (toggle styles)

- Scenario `.head` gets a `▶ / ▼` toggle arrow
- `.body` is hidden by default (`display: none`)
- Click on header expands/collapses
- Auto-expand scenarios that have: `status=failing`, `openNotes > 0`, or `annotations > 0`
- Persist open/closed state in `sessionStorage` keyed by scenario id

```
[▶] #1 Dashboard evidence viewer        [passing] [high] 2 runs · 4 evidence
[▼] #2 Some failing scenario            [failing] [critical] 5 runs · 0 evidence
    └── Codified #1 (active)
        ├── Run #3  [failed]  Feb 26 17:14
        └── Run #4  [passed]  Feb 26 17:22
```

### Change 2 — Status badges with color
**File:** `dashboard.css` (badge styles) + `dashboard.js` (render)

Replace plain text status/priority values with styled `<span class="badge badge--{value}">` elements.

| Value | Color |
|-------|-------|
| `passing / passed` | `#22c55e` green |
| `failing / failed` | `#ef4444` red |
| `running` | `#f59e0b` amber |
| `exploring` | `#3b82f6` blue |
| `draft / codifying` | `#64748b` gray |
| `critical` priority | `#ef4444` red |
| `high` priority | `#f97316` orange |
| `medium` priority | `#eab308` yellow |
| `low` priority | `#64748b` gray |

### Change 3 — Replace meta string with chips
**File:** `dashboard.js` (`renderScenarios`)

Replace the single `<div class="meta">slug=... status=... priority=...` string with:
- Status badge (Change 2)
- Priority badge (Change 2)
- Small stat chips: `2 runs`, `4 evidence`, `1 open note`
- Slug shown as secondary text below title, not in the meta line

```html
<div class="head">
  <div class="head-title">
    <h3>#1 Dashboard evidence viewer</h3>
    <span class="slug">dashboard-evidence-viewer</span>
  </div>
  <div class="head-badges">
    <span class="badge badge--passing">passing</span>
    <span class="badge badge--high">high</span>
    <span class="chip">2 runs</span>
    <span class="chip">4 evidence</span>
    <span class="chip chip--alert">1 open note</span>
  </div>
</div>
```

### Change 4 — Human-readable timestamps
**File:** `dashboard.js`

Add a `formatDate(value)` utility:
- If value is a Unix integer (10 digits, all numeric): convert via `new Date(value * 1000)`
- If value is ISO string: parse directly
- Format as `Feb 26, 17:14` (short month + day + time, no seconds, no year if current year)
- Keep `formatTimestamp()` as-is for duration values (seconds)

Apply to: `run.createdAt`, `note.createdAt`, `note.resolvedAt`, `annotation.createdAt`

### Change 5 — Collapsible run detail panels
**File:** `dashboard.js` + `dashboard.css`

- Run Notes and Annotations panels: collapsed by default if empty
- Show `Run Notes (0)` / `Annotations (0)` as a clickable toggle header
- If there are existing notes/annotations, auto-expand that panel
- Collapse the add-form inside each panel behind an `+ Add note` / `+ Add annotation` button

```
[Run Notes (0)]     ← click to expand, shows form
[Annotations (0)]   ← click to expand, shows form
```

vs when populated:

```
▼ Run Notes (2)     ← auto-expanded
  #3 Login page is slow · open · author=agent
  #4 Retry worked · resolved
  [+ Add note]
```

### Change 6 — Colored left border on runs
**File:** `dashboard.css`

Run `<li>` elements get a 3px left border colored by status:
- `passed` → `border-left: 3px solid #22c55e`
- `failed / error` → `border-left: 3px solid #ef4444`
- `running` → `border-left: 3px solid #f59e0b`
- `pending` → `border-left: 3px solid #64748b`

Run items also get a subtle background tint matching the border color at low opacity.

### Change 7 — Fix summary grid
**File:** `dashboard.css`

Replace `repeat(auto-fit, minmax(140px, 1fr))` with a two-row intentional layout:
- Row 1 (5 cards): Scenarios, Explorations, Codified Tests, Runs, Evidence Files
- Row 2 (5 cards): Passed Runs, Failed Runs, Open Notes, Annotations, Bug Reports

Use `grid-template-columns: repeat(5, 1fr)` and let the 10 cards fill naturally.
On narrow screens (<768px), fall back to `repeat(3, 1fr)`.

### Change 8 — Hide drawing JSON payload field
**File:** `dashboard.js` (`renderAnnotations`)

- Remove the `drawingPayload` textarea from the default annotation form view
- It is still submitted if present, but the field is hidden with `display:none`
- Add an `<!-- advanced -->` comment so it's easy to re-expose for development

---

## Implementation Order

1. Change 7 — Summary grid fix (CSS only, isolated, quick win)
2. Change 2 — Badge styles (CSS only)
3. Change 4 — Timestamp formatting (JS utility, no render changes)
4. Change 3 — Meta chips (JS render change, uses badges from #2)
5. Change 6 — Run border colors (CSS + small JS class addition)
6. Change 1 — Collapsible scenarios (JS + CSS, biggest change)
7. Change 5 — Collapsible panels (JS + CSS, depends on #1 patterns)
8. Change 8 — Hide drawing payload (JS, 1 line)

---

## What Is NOT Changing

- API endpoints and data model — no server changes
- The smart refresh / hash-based polling logic
- Video annotation UI code (already disabled, leave as-is)
- Evidence media rendering (thumbnails/video players work fine)
- XSS escaping (`escapeHtml`) — preserve all existing usage
- Form submission logic — only the form *presentation* changes
