const { chromium } = require('playwright');

(async () => {
  // Launch browser (headless for server environment)
  const browser = await chromium.launch({ 
    headless: true,
    slowMo: 500 // Slow down operations
  });
  
  const page = await browser.newPage();
  
  // Enable console logging
  page.on('console', msg => {
    console.log(`[CONSOLE ${msg.type()}] ${msg.text()}`);
  });
  
  page.on('pageerror', error => {
    console.error('[PAGE ERROR]', error.message);
  });
  
  // Navigate to dashboard
  console.log('Navigating to dashboard...');
  await page.goto('http://127.0.0.1:4199', { 
    waitUntil: 'networkidle',
    timeout: 30000 
  });
  
  console.log('Page loaded. Waiting 10 seconds to observe...');
  
  // Take initial screenshot
  await page.screenshot({ path: 'debug-screenshot-0.png' });
  
  // Wait and observe (dashboard refreshes every 3 seconds)
  await page.waitForTimeout(10000);
  
  // Take another screenshot
  await page.screenshot({ path: 'debug-screenshot-10s.png' });
  
  // Get all console logs
  console.log('\n=== Page Content ===');
  const html = await page.content();
  console.log('Page length:', html.length, 'characters');
  
  // Check for video elements
  const videoCount = await page.$$eval('video', videos => videos.length);
  console.log('Video elements found:', videoCount);
  
  // Check for annotation wrappers
  const wrapperCount = await page.$$eval('.video-annotation-wrapper', els => els.length);
  console.log('Annotation wrappers:', wrapperCount);
  
  console.log('\nDone! Check debug-screenshot-*.png files');
  
  // Keep browser open for manual inspection (optional)
  // await page.waitForTimeout(60000);
  
  await browser.close();
})();
