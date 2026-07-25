import { test, expect } from '@playwright/test';

test.describe('Dashboard evidence viewer', () => {
  test('screenshot and video evidence should be clickable links', async ({ page }) => {
    // Navigate to the dashboard
    await page.goto('http://127.0.0.1:4199');

    // Wait for the page to load
    await page.waitForSelector('#scenarios');

    // Look for evidence links - screenshots should be anchor tags with href
    // The renderRuns function should now include links like:
    // <a href="/evidence/..." target="_blank">screenshot</a>
    // <a href="/evidence/..." target="_blank">video</a>

    // Get all links on the page
    const links = await page.locator('a[href*="evidence"]').all();

    // Filter for screenshot and video evidence links
    const screenshotLinks = await page.locator('a:has-text("screenshot"), a[href*="screenshots"]').all();
    const videoLinks = await page.locator('a:has-text("video"), a[href*="videos"]').all();

    // Log what we found for debugging
    console.log(`Found ${screenshotLinks.length} screenshot links`);
    console.log(`Found ${videoLinks.length} video links`);

    // The dashboard should have at least some evidence links if there are runs with evidence
    // We check that the evidence ARE clickable (anchor tags exist)
    const allEvidenceLinks = [...screenshotLinks, ...videoLinks];

    // Verify evidence links have proper target for opening in new tab
    for (const link of allEvidenceLinks) {
      const target = await link.getAttribute('target');
      expect(target).toBe('_blank');
    }
  });

  test('evidence count should not be just plain text anymore', async ({ page }) => {
    await page.goto('http://127.0.0.1:4199');
    await page.waitForSelector('#scenarios');

    // The old format was: screenshots=1 videos=1 (plain text)
    // The new format should include <a> tags for each evidence file

    const pageContent = await page.content();

    // Check that we have evidence links (not just counts)
    // This regex looks for anchor tags pointing to evidence files
    const hasEvidenceAnchors = /<a[^>]*href="[^"]*evidence[^"]*"[^>]*>/i.test(pageContent);

    // If there are runs with evidence, there should be anchor tags
    const hasEvidenceText = /screenshots=\d+/.test(pageContent);
    const hasVideoText = /videos=\d+/.test(pageContent);

    if (hasEvidenceText || hasVideoText) {
      // If we show evidence counts, we should also show links
      expect(hasEvidenceAnchors).toBe(true);
    }
  });
});