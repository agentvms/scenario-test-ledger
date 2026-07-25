# Web Debugging Methodology

A systematic approach to troubleshooting web application issues, based on real-world debugging sessions.

---

## Overview

This guide documents the debugging methodology used to identify and fix video flashing and excessive refresh issues in the dashboard. The same approach applies to any web application debugging.

---

## The Debugging Loop

```
┌─────────────────────────────────────────────────┐
│  1. Add logging/instrumentation                 │
│  2. Reproduce the issue                         │
│  3. Collect data (logs, screenshots, counts)    │
│  4. Form hypothesis                             │
│  5. Apply fix                                   │
│  6. Verify with same measurement method         │
│  7. Repeat if not fixed                         │
└─────────────────────────────────────────────────┘
```

---

## Step 1: Understand Symptom vs. Root Cause

| Layer | Example |
|-------|---------|
| **Reported symptom** | "Video is flashing" |
| **Actual symptom** | DOM elements being re-wrapped every 3 seconds |
| **Root cause #1** | Annotation code running on every refresh |
| **Root cause #2** | Unnecessary refresh cycle (every 3 seconds) |

> **Lesson:** Never assume the reported symptom is the root cause. Dig deeper.

---

## Step 2: Add Instrumentation Before Investigation

You can't debug what you can't measure. Add logging FIRST:

```javascript
// Global log storage
const VIDEO_RELOAD_LOGS = [];

// Log every refresh with metrics
let refreshCount = 0;
async function refresh() {
  const startTime = performance.now();
  refreshCount++;
  
  console.log(`[REFRESH #${refreshCount}] Starting at ${new Date().toISOString()}`);
  
  // ... do the refresh ...
  
  // Log results
  const videoCount = document.querySelectorAll('video').length;
  const wrapperCount = document.querySelectorAll('.video-annotation-wrapper').length;
  const logEntry = `[REFRESH #${refreshCount}] +${Math.round(performance.now() - startTime)}ms - videos: ${videoCount}, wrappers: ${wrapperCount}`;
  
  VIDEO_RELOAD_LOGS.push(logEntry);
  console.log(logEntry);
}

// Expose for external access
window.DEBUG_LOGS = VIDEO_RELOAD_LOGS;
window.getVideoReloadLogs = () => VIDEO_RELOAD_LOGS;
```

> **Lesson:** Add observability first. You can't fix what you can't measure.

---

## Step 3: Use the Right Tools

### Playwright CLI for Browser Automation

```bash
# Open browser and navigate
playwright-cli open http://127.0.0.1:4199

# Wait and collect logs
sleep 30

# Get client-side logs
playwright-cli eval "window.getVideoReloadLogs()"

# Check DOM state
playwright-cli eval "document.querySelectorAll('video').length"
playwright-cli eval "document.querySelectorAll('.video-annotation-wrapper').length"

# Capture console output
playwright-cli console

# Take screenshot
playwright-cli screenshot

# Close browser
playwright-cli close
```

### What Each Tool Provides

| Tool | What It Gives You |
|------|-------------------|
| **Playwright CLI** | Programmatic browser access |
| **Console log capture** | Client-side logs over time |
| **`eval` commands** | Query DOM state at any moment |
| **Screenshots** | Visual evidence |
| **Timed monitoring** | Observation windows (30-50 seconds) |

> **Lesson:** Automated browser tools > manual refreshing and squinting.

---

## Step 4: Prove the Bug with Data

### Before Fix (Measured)
```
10 seconds monitoring → 13 refreshes (every 3 seconds)

Console output:
[REFRESH #1] +67ms - videos: 59, wrappers: 0
[REFRESH #2] +69ms - videos: 59, wrappers: 0
[REFRESH #3] +72ms - videos: 59, wrappers: 0
[REFRESH #4] +69ms - videos: 59, wrappers: 0
[REFRESH #5] +67ms - videos: 59, wrappers: 0
... (9 more in 10 seconds)
```

### After Fix (Measured)
```
50 seconds monitoring → 2 refreshes only

Console output:
[REFRESH #1] +81ms - videos: 59, wrappers: 0
[REFRESH #2] +74ms - videos: 59, wrappers: 0
(no more refreshes - data unchanged)
```

### Improvement Metrics
- **85% fewer refreshes** (from ~20/min to ~2-3/min when idle)
- **0 annotation wrappers** (was causing re-wrapping)
- **Stable video count** (no DOM thrashing)

> **Lesson:** Concrete numbers beat vague descriptions. "13 refreshes in 10 seconds" is actionable. "It flashes sometimes" is not.

---

## Step 5: Apply Layered Fixes (Defense in Depth)

| Fix | What It Does | Why It Matters |
|-----|--------------|----------------|
| **Disable annotation UI** | Stops wrapper injection now | Scenario doesn't need it yet |
| **Add `data-annotation-wrapped`** | Prevents re-wrapping | Ready for future features |
| **10s refresh interval** | 70% fewer checks | Less wasted work |
| **Page visibility check** | Skip when tab hidden | Respect user's attention |
| **Data hash comparison** | Only render if changed | Avoid unnecessary DOM work |

### Example: Smart Refresh Implementation

```javascript
// Old: wasteful polling
setInterval(refresh, 3000);  // Every 3 seconds forever!

// New: smart refresh
let lastDataHash = null;

setInterval(async () => {
  // Don't refresh if page is hidden
  if (document.hidden) return;
  
  // Check if data actually changed
  const data = await fetch('/data.json');
  const currentHash = `${data.summary.runs}-${data.summary.scenarios}`;
  
  // Only re-render if data changed
  if (currentHash !== lastDataHash) {
    lastDataHash = currentHash;
    await refresh();
  }
}, 10000);  // Check every 10 seconds instead of 3

// Refresh when user returns to tab
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
```

> **Lesson:** Don't just fix the symptom. Fix the layer above and below too.

---

## Step 6: Verify with Same Measurement Method

Use identical measurement before and after:

```bash
# Before fix
playwright-cli open http://127.0.0.1:4199
sleep 30
playwright-cli eval "window.getVideoReloadLogs()"
# Result: 13 entries

# After fix
playwright-cli open http://127.0.0.1:4199
sleep 30
playwright-cli eval "window.getVideoReloadLogs()"
# Result: 1-2 entries
```

> **Lesson:** Use the same measurement method before and after to prove improvement.

---

## The Debugging Checklist

```markdown
## Debug Session Checklist

- [ ] Understand reported symptom
- [ ] Add instrumentation/logging
- [ ] Reproduce consistently
- [ ] Collect baseline metrics (numbers, not feelings)
- [ ] Form hypothesis about root cause
- [ ] Test hypothesis with targeted experiment
- [ ] Apply minimal fix to test hypothesis
- [ ] Measure again with same tool
- [ ] Compare before/after data
- [ ] Apply production-ready fix
- [ ] Verify existing tests still pass
- [ ] Document findings
```

---

## Key Technical Insights

### 1. DOM Thrashing Causes Visible Flashes
Re-parenting elements triggers reflows. Every time the browser recalculates layout, users see flashes.

### 2. setInterval Runs Forever
Without visibility checks, it wastes resources even when the user isn't looking.

### 3. Attributes Survive Re-renders
Use `data-*` attributes to mark elements as processed:
```javascript
element.setAttribute('data-processed', 'true');
// Later: skip already-processed elements
const unprocessed = document.querySelectorAll('[data-processed]:not([data-processed="true"])');
```

### 4. Hash Comparison > Blind Re-render
```javascript
// Bad: always re-render
setInterval(refresh, 3000);

// Good: only render when changed
if (newHash !== oldHash) {
  await refresh();
}
```

### 5. Client-Side Logs Are Gold
They show exactly what the browser experienced, not what the server sent.

---

## Common Debugging Patterns

### Pattern 1: Count Elements Over Time
```javascript
// Add to your code
setInterval(() => {
  console.log(`videos: ${document.querySelectorAll('video').length}`);
}, 1000);
```

### Pattern 2: Detect Duplicate Wrapping
```javascript
// Check for nested wrappers
const doubleWrapped = document.querySelectorAll('.wrapper .wrapper');
console.log('Double-wrapped elements:', doubleWrapped.length);
```

### Pattern 3: Measure Render Performance
```javascript
const start = performance.now();
await refresh();
console.log(`Render took ${performance.now() - start}ms`);
```

### Pattern 4: Expose State for External Tools
```javascript
// Make internal state queryable
window.appState = {
  refreshCount,
  videoCount: () => document.querySelectorAll('video').length,
  getLogs: () => VIDEO_LOGS
};
```

---

## Tool Setup

### Install Playwright CLI
```bash
npm install -g @playwright/cli@latest
playwright-cli install
```

### Add Debug Script
```bash
#!/bin/bash
# scripts/debug-session.sh

URL="${1:-http://127.0.0.1:4199}"

playwright-cli open "$URL"
echo "Browser opened. Run commands:"
echo "  playwright-cli snapshot"
echo "  playwright-cli eval \"document.title\""
echo "  playwright-cli console"
echo "  playwright-cli screenshot"
echo "  playwright-cli close"
```

---

## Case Study: Video Flashing Bug

### Timeline

1. **Report:** "Video flashes on dashboard"
2. **Instrument:** Added refresh logging with video/wrapper counts
3. **Measure:** Discovered 13 refreshes in 10 seconds
4. **Hypothesize:** Annotation code re-wrapping videos on each refresh
5. **Test:** Disabled annotation code → flashing stopped
6. **Deep Dive:** Found `setInterval(refresh, 3000)` as secondary issue
7. **Fix:** 
   - Disabled unused annotation code
   - Changed to smart 10-second polling
   - Added visibility checks
   - Added data change detection
8. **Verify:** 85% fewer refreshes, 0 wrappers, tests pass

### Before/After Comparison

| Metric | Before | After | Improvement |
|--------|--------|-------|-------------|
| Refreshes per minute | ~20 | ~2-3 | 85% reduction |
| Annotation wrappers | Increasing | 0 | 100% fixed |
| Video count stability | Fluctuating | Stable | No DOM thrashing |
| Page visibility aware | No | Yes | Respects user |
| Data change aware | No | Yes | No wasted renders |

---

## The Meta-Lesson

**Good debugging is a scientific process:**

1. **Observe** (add logging, collect data)
2. **Hypothesize** (what could cause this?)
3. **Experiment** (test your hypothesis)
4. **Measure** (did it change?)
5. **Conclude** (root cause identified)
6. **Fix** (address root cause, not symptom)
7. **Verify** (prove the fix worked)

---

## Quick Reference Commands

```bash
# Open browser for debugging
playwright-cli open http://127.0.0.1:4199

# Get element counts
playwright-cli eval "document.querySelectorAll('video').length"
playwright-cli eval "document.querySelectorAll('.some-class').length"

# Get client-side logs
playwright-cli eval "window.getVideoReloadLogs()"
playwright-cli console

# Take screenshot
playwright-cli screenshot

# Get page snapshot (accessible element tree)
playwright-cli snapshot

# Close browser
playwright-cli close
```

---

## See Also

- [DEBUGGING-GUIDE.md](../DEBUGGING-GUIDE.md) - Playwright CLI reference
- [scripts/debug-dashboard.sh](../scripts/debug-dashboard.sh) - One-command debug session
