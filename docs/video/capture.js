// GymPlanner demo video — capture real UI states with Playwright + installed Edge.
// Every scene is produced by real clicks/navigation in the unmodified App.
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SHOTS = path.join(ROOT, 'shots');
const URL = 'http://127.0.0.1:8765/index.html';
const demo = require(path.resolve(ROOT, '../video-demo-state.json'));
const meta = { generatedAt: new Date().toISOString(), viewport: { width: 390, height: 844 }, shots: {} };

const SELECTORS = [
  '.screen', '.topbar', '.tabbar', '.card-list', '.stat-row', '.stat-card', '#startBtn', '#rCal',
  '.log-wrap', '.log-card', '.la-head', '.la-block', '.la-tbl', '.la-foot', '.lc-check', '.lc-foot', '#copyBar', '#copyCount', '#copyDo', '#copyCancel', '#toast',
  '.pick-block', '.day-btn', '.day-btn .db-name', '.part-chip', '#pickGo', '#pickDate', '.date-row',
  '.sess-head', '#sClock', '#sClockLb', '#sProgBar', '#sProgText', '#sSum', '#sFinish', '#sExit', '.sess-wrap', '.sess-card', '.sc-head', '.sc-name', '.sc-meta', '.set-rows', '.set-row', '.set-edit', '.rep-chip', '.rir-chip', '#stWt', '.sc-add', '.pool-head', '.pool-row', '.pool-name',
  '.sum-wrap', '.sum-icon', '.sum-title', '.sum-date', '.sum-btn',
  '.part-tab', '.ex-card', '.ex-name', '.ex-stat', '#statBtn', '#mainAdd', '#gearBtn',
  '#edBack', '#unitSeg', '#unitSeg div', '.sd-row', '.sd-label', '.sd-value', '.sd-note', '.sd-sets', '.chart-card', '.chart-title', '.vol-chart', '.vol-chart polyline', '.vol-chart circle', '.vol-chart text', '.hist-card', '.hist-day', '.hist-count',
  '.cal-tabs', '.cal-tabs .ct', '.cal-bar', '#calTitle', '#calSub', '.cal-wday', '.cal-wd', '.cal-grid', '.cal-day', '.cal-day.has', '.cal-day.today', '.cal-day.sel', '.cal-note', '.cw-list', '.cw-row', '.yr-grid', '.yr-cell', '.yr-mini i.on', '.day-view',
  '#statsBody', '.st-grid', '.st-cell', '.st-val', '.st-lbl', '.st-card', '.st-card-title', '.st-part', '.st-part .p-fill', '.st-week-chart', '.st-week-chart rect', '.st-week-chart text', '.st-mo-row', '.st-top-row', '.st-rec-row', '.st-foot'
];

async function readMeta(page) {
  return await page.evaluate((sels) => {
    const scr = currentScreen && currentScreen();
    const rectOf = e => { const r = e.getBoundingClientRect(); return { x: +r.x.toFixed(2), y: +r.y.toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2) }; };
    const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
    const rects = {};
    for (const s of sels) {
      try {
        const els = [...document.querySelectorAll(s)];
        if (!els.length) continue;
        rects[s] = els.map(e => ({ ...rectOf(e), vis: vis(e), text: (e.innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 140) }));
      } catch (e) {}
    }
    const scroll = {};
    for (const s of ['.card-list', '#recList', '#sessList', '.pick-scroll', '#statsBody']) {
      const e = document.querySelector(s); if (e) scroll[s] = { top: e.scrollTop, height: e.clientHeight, scrollHeight: e.scrollHeight };
    }
    return {
      screen: scr ? scr.className : '', title: document.title, rects, scroll,
      state: {
        sClock: document.querySelector('#sClock')?.innerText || null,
        sProgText: document.querySelector('#sProgText')?.innerText || null,
        sSum: document.querySelector('#sSum')?.innerText || null,
        recSel: typeof recSel !== 'undefined' ? Object.keys(recSel || {}) : null,
        draftActive: state?.draft?.activeIds?.length ?? null,
        logs: state?.logs?.length ?? null,
        stats: (document.querySelector('.st-grid')?.innerText || '').replace(/\s+/g, ' ').trim(),
        calendarTitle: (document.querySelector('#calTitle')?.innerText || '') + ' | ' + (document.querySelector('#calSub')?.innerText || ''),
        toast: document.querySelector('#toast')?.innerText || null
      }
    };
  }, SELECTORS);
}

async function shot(page, name, opts = {}) {
  if (opts.wait) await page.waitForTimeout(opts.wait);
  if (opts.before) await opts.before(page);
  const m = await readMeta(page);
  meta.shots[name] = m;
  await page.screenshot({ path: path.join(SHOTS, name + '.png'), animations: 'disabled', caret: 'hide' });
  console.log('SHOT', name, '| screen:', m.screen, '| clock:', m.state.sClock || '-', '| prog:', m.state.sProgText || '-', '| sum:', m.state.sSum || '-', '| toast:', m.state.toast || '-');
  if (opts.after) await opts.after(page);
}

async function fresh(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'zh-CN', colorScheme: 'dark', permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript((s) => { try { localStorage.setItem('gymPlanner.v1', JSON.stringify(s)); } catch (e) {} }, demo);
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('PAGEERROR', e.message));
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(650);
  return { ctx, page };
}

async function dbl(page, locator) {
  await locator.click();
  await page.waitForTimeout(110);
  await locator.click();
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--force-color-profile=srgb', '--disable-features=Translate'] });
  const log = {};

  // ---- Records / plan / exercise detail / copy ----
  {
    const { ctx, page } = await fresh(browser);
    await shot(page, '01-records');
    await page.locator('#recList').evaluate(el => { el.scrollTop = 168; });
    await shot(page, '02-records-table', { wait: 200 });
    // plan page
    await page.locator('.tab-item[data-tab="plan"]').click();
    await shot(page, '15-plan', { wait: 600 });
    // 杠铃卧推 detail (real click)
    await page.locator('.ex-card', { hasText: '杠铃卧推' }).first().click();
    await shot(page, '16-exdetail-top', { wait: 650 });
    log.detailScroll = (await readMeta(page)).scroll;
    await page.locator('.card-list').evaluate(el => { el.scrollTop = 330; });
    await shot(page, '17-exdetail-mid', { wait: 250 });
    await page.locator('.card-list').evaluate(el => { el.scrollTop = el.scrollHeight; });
    await shot(page, '18-exdetail-history', { wait: 250 });
    // back to plan, open 器械夹胸 (片 unit)
    await page.locator('#edBack').click();
    await page.waitForTimeout(600);
    log.afterBack = (await readMeta(page)).screen;
    const plateCard = page.locator('.ex-card', { hasText: '器械夹胸' }).first();
    await plateCard.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await plateCard.click();
    await shot(page, '19-exdetail-plate', { wait: 650 });
    // calendar from records fresh state through tab
    await page.locator('#edBack').click();
    await page.waitForTimeout(600);
    await page.locator('.tab-item[data-tab="records"]').click();
    await page.waitForTimeout(500);
    await page.locator('#rCal').click();
    await shot(page, '21-calendar-month', { wait: 650 });
    await page.locator('.cal-tabs .ct[data-v="week"]').click();
    await shot(page, '22-calendar-week', { wait: 350 });
    await page.locator('.cal-tabs .ct[data-v="year"]').click();
    await shot(page, '23-calendar-year', { wait: 350 });
    await page.locator('.cal-tabs .ct[data-v="month"]').click();
    await page.waitForTimeout(350);
    const targetDate = demo.logs[1].date;
    await page.locator(`.cal-day.has[data-date="${targetDate}"]`).click();
    await shot(page, '24-calendar-day', { wait: 650 });
    // stats: fresh page -> plan -> stats
    await ctx.close();
  }
  {
    const { ctx, page } = await fresh(browser);
    await page.locator('.tab-item[data-tab="plan"]').click();
    await page.waitForTimeout(550);
    await page.locator('#statBtn').click();
    await shot(page, '25-stats-top', { wait: 650 });
    log.statsScroll = (await readMeta(page)).scroll;
    await page.locator('#statsBody').evaluate(el => { const c = [...el.querySelectorAll('.st-card')].find(x => x.innerText.includes('部位分布')); el.scrollTop = c.offsetTop - 80; });
    await shot(page, '26-stats-parts', { wait: 300 });
    await page.locator('#statsBody').evaluate(el => { const c = [...el.querySelectorAll('.st-card')].find(x => x.innerText.includes('近 8 周')); el.scrollTop = c.offsetTop - 80; });
    await shot(page, '27-stats-weekly', { wait: 300 });
    await page.locator('#statsBody').evaluate(el => { const c = [...el.querySelectorAll('.st-card')].find(x => x.innerText.trim().startsWith('纪录')); el.scrollTop = c.offsetTop - 80; });
    await shot(page, '28-stats-records', { wait: 300 });
    await ctx.close();
  }

  // ---- Start picker -> session -> editing -> add -> summary -> records ----
  {
    const { ctx, page } = await fresh(browser);
    await page.locator('#startBtn').click();
    await shot(page, '03-picker-default', { wait: 650 });
    await page.locator('.day-btn[data-k="push"]').click();
    await shot(page, '04-picker-push', { wait: 350 });
    await page.locator('#pickGo').click();
    await shot(page, '05-session-pool', { wait: 650 });
    // single click first (for state verification), then let tap settle; then double click
    const row1 = page.locator('.pool-row', { hasText: '杠铃卧推' }).first();
    await row1.click();
    await page.waitForTimeout(540);
    log.afterSingleTapActive = await page.evaluate(() => state.draft.activeIds.length);
    await row1.click();
    await page.waitForTimeout(110);
    await row1.click();
    await page.waitForTimeout(380);
    log.afterDoubleActive = await page.evaluate(() => state.draft.activeIds.length);
    await shot(page, '06-session-one');
    await page.waitForTimeout(850);
    await shot(page, '07-session-one-1s', { wait: 180 });
    // second exercise double-click
    const row2 = page.locator('.pool-row', { hasText: '上斜哑铃卧推' }).first();
    await row2.click();
    await page.waitForTimeout(110);
    await row2.click();
    await page.waitForTimeout(450);
    log.afterSecondActive = await page.evaluate(() => ({ active: state.draft.activeIds.length, openedAt: state.draft.openedAt }));
    await shot(page, '08-session-two');
    // expand first set row
    await page.locator('.set-row[data-e="0"][data-s="0"]').click();
    await shot(page, '09-session-edit-empty', { wait: 300 });
    // click rep 12
    await page.locator('.rep-chip[data-rep="12"]').click();
    await shot(page, '10-session-rep12', { wait: 350 });
    // weight explicitly stays 45 (from last time); set it via real input event to prove editable
    await page.locator('#stWt').fill('45');
    await page.locator('#stWt').dispatchEvent('change');
    await page.waitForTimeout(250);
    log.weightAfter = await page.evaluate(() => state.draft.entries[0].sets[0]);
    // second set
    await page.locator('.set-row[data-e="0"][data-s="1"]').click();
    await page.waitForTimeout(250);
    await shot(page, '10b-session-row2-edit');
    await page.locator('.rep-chip[data-rep="11"]').click();
    await shot(page, '11-session-rep11', { wait: 350 });
    // add a set
    await page.locator('.sc-add[data-e="0"]').click();
    await shot(page, '12-session-more', { wait: 400 });
    log.afterAdd = await page.evaluate(() => ({ sets: state.draft.entries[0].sets.map(s => ({ w: s.weight, r: s.reps, done: s.done })), sum: document.querySelector('#sSum')?.innerText }));
    // finish + summary
    await page.locator('#sFinish').click();
    await shot(page, '13-summary', { wait: 650 });
    log.summaryText = await page.locator('.sum-wrap').innerText();
    await page.locator('#sumDone').click();
    await shot(page, '14-records-saved', { wait: 650 });
    log.saved = await page.evaluate(() => ({ logs: state.logs.length, draft: state.draft, firstDate: state.logs[0].date, firstSummary: state.logs[0].summary, firstEntries: state.logs[0].entries.map(e => e.name) }));
    await ctx.close();
  }

  // ---- Multi-select + copy ----
  {
    const { ctx, page } = await fresh(browser);
    const dates = demo.logs.map(l => l.date);
    await page.locator(`.lc-check[data-id="${dates[0]}"]`).click();
    await shot(page, '29-records-checked1', { wait: 300 });
    await page.locator(`.lc-check[data-id="${dates[1]}"]`).click();
    await shot(page, '30-records-2days', { wait: 350 });
    const text = await page.evaluate(() => buildLogsText(selectedLogs()));
    fs.writeFileSync(path.join(ROOT, 'qa', 'copied-text.txt'), text, 'utf8');
    log.copiedLength = text.length;
    log.copiedFirst = text.split('\n').slice(0, 10);
    await page.locator('#copyDo').click();
    await shot(page, '31-records-copied', { wait: 180 });
    try { log.clipboard = await page.evaluate(() => navigator.clipboard.readText()); } catch (e) { log.clipboardErr = String(e); }
    await ctx.close();
  }

  await browser.close();
  fs.writeFileSync(path.join(SHOTS, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8');
  fs.writeFileSync(path.join(ROOT, 'qa', 'capture-log.json'), JSON.stringify(log, null, 2), 'utf8');
  console.log('META written:', Object.keys(meta.shots).length, 'shots');
  console.log(JSON.stringify(log, null, 2));
})().catch(err => { console.error('CAPTURE FAILED', err); process.exit(1); });
