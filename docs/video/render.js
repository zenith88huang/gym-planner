// Frame-accurate renderer: calls pure __seek(ms) per frame and screenshots the 1920×1080 stage.
// Usage: node render.js [--start=0] [--end=2490] [--fps=30] [--w=1920] [--h=1080] [--q=93]
//        [--out=frames] [--prefix=]
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const args = Object.fromEntries(process.argv.slice(2).map(s => { const m = s.match(/^--([^=]+)=(.*)$/); return m ? [m[1], m[2]] : [s.replace(/^--/, ''), '1']; }));
const FPS = +(args.fps || 30);
const W = +(args.w || 1920), H = +(args.h || 1080);
const Q = +(args.q || 93);
const OUT = path.resolve(__dirname, args.out || 'frames');
const PREFIX = args.prefix || '';
const TOTAL_FRAMES = Math.round(83.0 * FPS);
const START = +(args.start || 0);
const END = +(args.end || TOTAL_FRAMES);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--force-color-profile=srgb', '--disable-features=Translate', '--hide-scrollbars'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('PAGEERROR', e.message));
  await page.goto('http://127.0.0.1:8765/docs/video/stage.html', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__STAGE_READY === true, { timeout: 60000 });
  console.log(`READY viewport=${W}x${H} fps=${FPS} frames=${END - START} range=[${START},${END}) out=${OUT}`);
  const t0 = Date.now();
  for (let f = START; f < END; f++) {
    const t = f * 1000 / FPS;
    await page.evaluate(ms => window.__seek(ms), t);
    const name = `${PREFIX}${String(f).padStart(5, '0')}.jpg`;
    await page.screenshot({ path: path.join(OUT, name), type: 'jpeg', quality: Q });
    if ((f - START) % 75 === 0 || f === END - 1) {
      const dt = (Date.now() - t0) / 1000;
      console.log(`PROGRESS frame=${f} (${(f - START + 1)}/${END - START}) elapsed=${dt.toFixed(1)}s rate=${((f - START + 1) / Math.max(.001, dt)).toFixed(1)}fps eta=${(dt / Math.max(1, f - START + 1) * (END - f - 1)).toFixed(0)}s`);
    }
  }
  console.log(`DONE frames=${END - START} elapsed=${((Date.now() - t0) / 1000).toFixed(1)}s`);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
