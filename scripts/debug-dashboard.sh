#!/bin/bash
# Debug dashboard using playwright-cli
# Usage: ./scripts/debug-dashboard.sh [url]

set -e

URL="${1:-http://127.0.0.1:4199}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/.."

export PATH=$PATH:/home/ubuntu/.npm-global/bin

echo "=== Dashboard Debug Session ==="
echo "URL: $URL"
echo ""

# Open browser
echo "Opening browser..."
playwright-cli open "$URL"

sleep 2

# Capture snapshot
echo ""
echo "=== Page Snapshot ==="
playwright-cli snapshot

# Count videos
echo ""
echo "=== Video Elements ==="
VIDEO_COUNT=$(playwright-cli eval "document.querySelectorAll('video').length" 2>&1 | grep "^[0-9]" || echo "0")
echo "Video elements: $VIDEO_COUNT"

# Count annotation wrappers (should be 0 if flash fix is working)
echo ""
echo "=== Annotation Wrappers ==="
WRAPPER_COUNT=$(playwright-cli eval "document.querySelectorAll('.video-annotation-wrapper').length" 2>&1 | grep "^[0-9]" || echo "0")
echo "Annotation wrappers: $WRAPPER_COUNT"

if [ "$WRAPPER_COUNT" -gt 0 ]; then
  echo "⚠️  WARNING: Annotation wrappers found! This may cause flashing."
else
  echo "✓ No annotation wrappers - flash fix is working!"
fi

# Check console errors
echo ""
echo "=== Console Logs ==="
playwright-cli console 2>&1 | grep -v "favicon.ico" || echo "No console errors (except favicon)"

# Take screenshot
echo ""
echo "=== Screenshot ==="
playwright-cli screenshot
echo "Screenshot saved to: .playwright-cli/page-*.png"

# Show last snapshot file
SNAPSHOT_FILE=$(ls -t .playwright-cli/page-*.yml 2>/dev/null | head -1)
if [ -n "$SNAPSHOT_FILE" ]; then
  echo ""
  echo "=== Snapshot file: $SNAPSHOT_FILE ==="
  echo "View full snapshot with: cat $SNAPSHOT_FILE | less"
fi

echo ""
echo "=== Session Info ==="
playwright-cli list

echo ""
echo "Commands you can run now:"
echo "  playwright-cli goto <url>      - Navigate to URL"
echo "  playwright-cli click <ref>     - Click element"
echo "  playwright-cli type <text>     - Type text"
echo "  playwright-cli eval <js>       - Run JavaScript"
echo "  playwright-cli screenshot      - Take screenshot"
echo "  playwright-cli snapshot        - Get page snapshot"
echo "  playwright-cli console         - View console logs"
echo "  playwright-cli close           - Close browser"
echo ""
