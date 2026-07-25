# Debugging Guide

This project uses **Playwright CLI** for interactive browser automation and debugging.

## Quick Start

### Interactive Debug Session
```bash
# Run the debug script
./scripts/debug-dashboard.sh

# Or specify a different URL
./scripts/debug-dashboard.sh http://localhost:4199
```

### Manual Playwright CLI Commands
```bash
export PATH=$PATH:/home/ubuntu/.npm-global/bin

# Open browser
playwright-cli open http://127.0.0.1:4199

# Navigate
playwright-cli goto http://127.0.0.1:4199

# Get page snapshot (accessible element tree)
playwright-cli snapshot

# Take screenshot
playwright-cli screenshot

# Run JavaScript
playwright-cli eval "document.title"
playwright-cli eval "document.querySelectorAll('video').length"

# View console logs
playwright-cli console

# Close browser
playwright-cli close
```

## Available Commands

### Navigation
- `playwright-cli open [url]` - Open browser
- `playwright-cli goto <url>` - Navigate to URL
- `playwright-cli go-back` - Go back
- `playwright-cli reload` - Reload page

### Interaction
- `playwright-cli click <ref>` - Click element
- `playwright-cli type <text>` - Type text
- `playwright-cli fill <ref> <text>` - Fill input
- `playwright-cli press <key>` - Press keyboard key

### Inspection
- `playwright-cli snapshot` - Get page snapshot with element refs
- `playwright-cli screenshot` - Take screenshot
- `playwright-cli eval <js>` - Execute JavaScript
- `playwright-cli console` - View console logs
- `playwright-cli network` - View network requests

### Recording
- `playwright-cli tracing-start` - Start trace recording
- `playwright-cli tracing-stop` - Stop trace recording
- `playwright-cli video-start` - Start video recording
- `playwright-cli video-stop` - Stop video recording

## Files Generated

Debug sessions create files in `.playwright-cli/`:
- `page-*.yml` - Page snapshots (accessible element tree)
- `page-*.png` - Screenshots
- `console-*.log` - Console logs
- `cli.config.json` - Browser configuration

## Common Tasks

### Check Video Elements
```bash
playwright-cli open http://127.0.0.1:4199
playwright-cli eval "document.querySelectorAll('video').length"
```

### Check for Flash Issue
```bash
# Should return 0 annotation wrappers if flash fix is working
playwright-cli eval "document.querySelectorAll('.video-annotation-wrapper').length"
```

### Debug Console Errors
```bash
playwright-cli open http://127.0.0.1:4199
playwright-cli console
```

### Get Full Page HTML
```bash
playwright-cli eval "document.documentElement.outerHTML"
```

## Playwright Test Suite

For automated testing:

```bash
# Run all tests
bunx playwright test

# Run specific test
bunx playwright test tests/video-show-inline-player.spec.ts

# Run with trace recording
bunx playwright test --trace on

# View trace (shows screenshots, console, network, DOM)
bunx playwright show-trace test-results/.../trace.zip

# Run in debug mode (interactive UI)
bunx playwright test --debug

# Run headed (visible browser, requires X server)
bunx playwright test --headed
```

## Custom Debug Scripts

Create custom scripts using Playwright's Node.js API:

```javascript
// debug-example.js
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  // Log everything
  page.on('console', msg => console.log('LOG:', msg.text()));
  page.on('pageerror', err => console.error('ERROR:', err.message));
  
  await page.goto('http://127.0.0.1:4199');
  await page.screenshot({ path: 'debug.png' });
  
  await browser.close();
})();
```

Run with:
```bash
bun debug-example.js
```

## Troubleshooting

### Browser Won't Open
```bash
# Reinstall browsers
playwright-cli install
```

### Missing X Server (for headed mode)
Use headless mode or xvfb:
```bash
xvfb-run bunx playwright test --headed
```

### Stale Browser Sessions
```bash
# Kill all browser sessions
playwright-cli kill-all
```

## Resources

- [Playwright CLI Documentation](https://playwright.dev/docs/tools)
- [Playwright Test Documentation](https://playwright.dev/docs/intro)
- [Trace Viewer](https://playwright.dev/docs/trace-viewer)
