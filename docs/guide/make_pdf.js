// Export the self-contained guide to A4 PDF using the same Edge + playwright-core
// already installed for the video pipeline (docs/video/node_modules).
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require(path.join(__dirname, '..', 'video', 'node_modules', 'playwright-core'));

(async () => {
  const htmlPath = path.join(__dirname, 'GymPlanner-Quickstart.html');
  const pdfPath = path.join(__dirname, 'GymPlanner-Quickstart.pdf');
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--force-color-profile=srgb'] });
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  page.on('pageerror', e => console.error('PAGEERROR', e.message));
  page.on('console', m => { if (m.type() === 'error') console.error('CONSOLE', m.text()); });
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images).map(img => img.complete ? Promise.resolve() : img.decode().catch(() => {})));
  });
  await page.pdf({ path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false });
  console.log('PDF', pdfPath, (fs.statSync(pdfPath).size / 1024 / 1024).toFixed(2) + ' MiB');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
