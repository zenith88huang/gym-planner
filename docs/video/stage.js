/* GymPlanner demo film — deterministic seek(t) stage.
 * Every visual is a pure function of time: no CSS transitions/animations, no rAF.
 * UI screenshots inside the phone come from real interactions with the unmodified App.
 */
(async function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const TAU = Math.PI * 2;
  const TOTAL = 83.0;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, p) => a + (b - a) * p;
  const seg = (x, a, b) => clamp((x - a) / (b - a));
  const smooth = p => { p = clamp(p); return p * p * (3 - 2 * p); };
  const easeOut = p => 1 - Math.pow(1 - clamp(p), 3);
  const easeInOut = p => { p = clamp(p); return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; };
  const env = (t, a, b, fi = .25, fo = .25) => Math.min(smooth(seg(t, a, a + fi)), 1 - smooth(seg(t, b - fo, b)));
  const clamp01 = p => Math.max(0, Math.min(1, p));
  const fmt2 = n => String(n).padStart(2, '0');

  // ── load artifacts ───────────────────────────────────────────────────────
  const [metaRes, copyRes, demoRes] = await Promise.all([
    fetch('shots/meta.json'), fetch('qa/copied-text.txt'), fetch('../video-demo-state.json')
  ]);
  const META = (await metaRes.json()).shots;
  const COPIED_TEXT = (await copyRes.text()).replace(/\r\n/g, '\n').replace(/\n$/, '');
  const demo = await demoRes.json();
  const d0 = demo.logs[0];
  const cnDate = `${parseInt(d0.date.slice(5, 7), 10)}月${parseInt(d0.date.slice(8, 10), 10)}日`;
  const todaySets = d0.entries.reduce((n, e) => n + e.sets.length, 0);
  const TODAY_LINE = `${cnDate} · ${d0.parts.join(' + ')} · ${d0.entries.length} 个动作 · ${todaySets} 组 · ${d0.durationMin} 分钟`;

  const rectsOf = (shot, sel) => (META[shot] && META[shot].rects && META[shot].rects[sel]) || [];
  const pickRect = (shot, sel, idx = 0, onlyVisible = true) => {
    const a = rectsOf(shot, sel);
    const b = onlyVisible ? a.filter(r => r.vis) : a;
    return b[idx] || a[idx] || null;
  };
  const pickText = (shot, sel, text) => {
    const a = rectsOf(shot, sel);
    const clean = s => String(s || '').replace(/\s+/g, '');
    return a.find(r => clean(r.text) === clean(text)) || a.find(r => clean(r.text).includes(clean(text))) || null;
  };
  const ctr = r => r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : { x: 195, y: 422 };
  const centerOf = (shot, sel, idx = 0) => ctr(pickRect(shot, sel, idx));
  const centerText = (shot, sel, text) => ctr(pickText(shot, sel, text));

  const P = {
    push: centerOf('03-picker-default', '.day-btn', 0),
    pickGo: centerOf('04-picker-push', '#pickGo', 0),
    row1: centerOf('05-session-pool', '.pool-row', 0),
    row2: centerText('06-session-one', '.pool-row', '上斜哑铃卧推'),
    row1set: centerOf('08-session-two', '.set-row', 0),
    chip12: centerText('09-session-edit-empty', '.rep-chip', '12'),
    row2row: centerOf('10-session-rep12', '.set-row', 1),
    chip11: centerText('10b-session-row2-edit', '.rep-chip', '11'),
    add: centerOf('11-session-rep11', '.sc-add', 0),
    add12: centerOf('12-session-more', '.sc-add', 0),
    finish: centerOf('12-session-more', '#sFinish', 0),
    sumdone: centerOf('13-summary', '.sum-btn', 0),
    copyDo: centerOf('30-records-2days', '#copyDo', 0),
    tbl1: centerOf('02-records-table', '.la-tbl', 0),
    chart16: centerOf('16-exdetail-top', '.chart-card', 0),
    chart17: centerOf('17-exdetail-mid', '.chart-card', 0),
    unit16: centerOf('16-exdetail-top', '#unitSeg', 0),
    week27: centerOf('27-stats-weekly', '.st-week-chart', 0)
  };
  console.log('STAGE_TARGETS', JSON.stringify(P));

  // ═════════════════════════════════════════════════════════════════════════
  // 1. COPY / SUBTITLE CONTENT
  // ═════════════════════════════════════════════════════════════════════════
  const COPY = [
    {
      id: 's0', kind: 'hero', idx: '00', t0: 0.00, t1: 4.22, fin: .74, fout: .48,
      kicker: 'A PERSONAL TRAINING LOG', title: 'GymPlanner',
      tagline: '只记事实的健身记录', tags: ['纯本地', '无账号', '无网络'],
      subtitle: '自己写的健身记录 App · 纯本地 · 无账号 · 无网络'
    },
    {
      id: 's1', idx: '01', t0: 3.96, t1: 14.40, fin: .55, fout: .42,
      kicker: '01 · DAILY RECORD',
      title: '一天的训练，<span class="accent">一张卡</span>',
      points: [
        '<b>动作名</b>独占一行，右侧是<b>本次总容量</b>',
        '重量 · 次数 · <b>RIR</b>，按组排开',
        '同一天练两次，<b>自动并成一张</b>'
      ],
      subtitle: TODAY_LINE
    },
    {
      id: 's2', idx: '02', t0: 14.15, t1: 19.30, fin: .50, fout: .38,
      kicker: '02 · START A SESSION',
      title: '选训练日：<span class="accent">推 / 拉 / 腿</span>',
      points: [
        '<b>推</b>、<b>拉</b>、<b>腿</b>，一键带入常用部位组合',
        '也可以自己勾选要练的部位',
        '日期默认今天，也可回选过去补录'
      ],
      subtitle: '也可以自定义部位，或挑一个过去的日期补录'
    },
    {
      id: 's3', idx: '03', t0: 19.06, t1: 27.26, fin: .50, fout: .40,
      kicker: '03 · DOUBLE TAP TO ADD',
      title: '单击只是试按，<span class="accent">双击才加入</span>',
      points: [
        '两次点击间隔 <b>＜380ms</b>，同一动作才激活',
        '<b>加入的先后</b>，就是训练的顺序',
        '第一次双击，计时从 <b>00:00</b> 起步'
      ],
      subtitle: '单击只是试按，双击才加入；加入的先后，就是训练的顺序'
    },
    {
      id: 's4', idx: '04', t0: 27.04, t1: 36.56, fin: .50, fout: .40,
      kicker: '04 · ONE TAP TO LOG',
      title: '点一下次数，就<span class="accent">记好了</span>',
      points: [
        '<b>5–15</b> 预设，一点即写入',
        '次数 <b>＞ 0</b>，自动打勾，不用再点完成',
        '重量可改；RIR 可选，不记也行'
      ],
      subtitle: '点一下次数，自动打勾；自重动作重量留 0 也能记'
    },
    {
      id: 's5', idx: '05', t0: 36.38, t1: 41.32, fin: .50, fout: .40,
      kicker: '05 · ADD A SET',
      title: '组数，<span class="accent">现场加</span>',
      points: [
        '点「<b>加一组</b>」，马上多一行',
        '长按卡片拖动，调整动作顺序',
        '左滑卡片，退回可选动作'
      ],
      subtitle: '组数现场加，顺序长按拖动，不想练的动作左滑退回'
    },
    {
      id: 's6', idx: '06', t0: 41.12, t1: 47.86, fin: .50, fout: .40,
      kicker: '06 · FINISH & SAVE',
      title: '结束，<span class="accent">即保存</span>',
      points: [
        '点右上角 ✓，立刻生成训练总结',
        '新记录并进今天那张卡',
        '完成组数、总容量、PR，一眼看到'
      ],
      subtitle: '今天这张卡，已经并进原来那一天的记录里'
    },
    {
      id: 's7', idx: '07', t0: 47.66, t1: 57.98, fin: .46, fout: .40,
      kicker: '07 · EVERY SET LEAVES A TRACE',
      title: '每个动作，<span class="accent">都有迹可查</span>',
      points: [
        '历史最大容量：哪一天、什么组数',
        '容量趋势折线，每个点标出当次重量',
        'kg / lbs / 片，切换后全局生效（数值不换算）'
      ],
      subtitle: '从历史最大容量到容量趋势、历史记录，全在这一个动作下'
    },
    {
      id: 's8', idx: '08', t0: 57.78, t1: 65.92, fin: .46, fout: .40,
      kicker: '08 · SELECT & COPY',
      title: '选两天，<span class="accent">复制成一段文字</span>',
      points: [
        '记录页右上角方框，跨日期多选',
        '点底部「复制」，得到可直接粘贴的纯文本'
      ],
      subtitle: '动作 · 组数 · 重量 · 次数 · RIR，列是对齐的'
    },
    {
      id: 's9a', idx: '09', t0: 65.72, t1: 71.08, fin: .44, fout: .38,
      kicker: '09 · CALENDAR',
      title: '练了哪天，<span class="accent">一目了然</span>',
      points: [
        '年 / 月 / 周 / 日，四种视图',
        '训练日亮一个蓝点',
        '点任意一天，回看当天记录'
      ],
      subtitle: '有训练的日子，日历上会亮起一个蓝点'
    },
    {
      id: 's9b', idx: '09', t0: 70.96, t1: 77.40, fin: .44, fout: .40,
      kicker: '09 · TRAINING STATS',
      title: '统计：<span class="accent">只汇总事实</span>',
      points: [
        '累计天数 / 次数 / 组数 / 容量',
        '部位分布、近 8 周次数、近 6 月天数',
        '纪录：单日最高容量、最长连续、当前连续'
      ],
      subtitle: '没有「应该练什么」，只有你练过的'
    },
    {
      id: 's10a', kind: 'closing', idx: '10', t0: 77.22, t1: 80.80, fin: .46, fout: .38,
      kicker: '10 · THE QUIET PART',
      lines: [
        { text: '只记事实', cls: '' },
        { text: '不做建议', cls: 'cool' },
        { text: '数据在你手里', cls: 'grad' }
      ],
      note: '自动备份到手机存储 · 保留最近 7 份',
      subtitle: '只记事实 · 不做建议 · 数据在你手里'
    },
    {
      id: 's10b', kind: 'end', idx: '10', t0: 80.40, t1: 83.0, fin: .46, fout: .02,
      kicker: 'A PERSONAL TRAINING LOG', title: 'GymPlanner',
      tagline: '只记事实的健身记录',
      tags: [{ text: '想试的找我要安装包', cls: 'tag cta' }],
      note: '纯本地 · 无账号 · 无网络',
      subtitle: 'GymPlanner · 只记事实的健身记录'
    }
  ];

  const copyRoot = $('#copy-root');
  const subRoot = $('#subtitle-layers');
  const builtCopy = [];

  for (const def of COPY) {
    const el = document.createElement('div');
    el.className = 'copy-scene' + (def.kind ? ' ' + def.kind : '');
    el.dataset.id = def.id;
    let html = `<div class="kicker">${def.kicker}</div>`;
    if (def.kind === 'hero' || def.kind === 'end') {
      html += `<div class="title">${def.title}</div>`;
      html += `<div class="tagline">${def.tagline}</div>`;
      html += `<div class="tags">${(def.tags || []).map(x => {
        if (typeof x === 'string') return `<span class="tag">${x}</span>`;
        return `<span class="${x.cls || 'tag'}">${x.text}</span>`;
      }).join('')}</div>`;
      if (def.note) html += `<div class="end-note">${def.note}</div>`;
    } else if (def.kind === 'closing') {
      html += `<div class="closing-lines">${def.lines.map(l => `<div class="closing-line ${l.cls}">${l.text}</div>`).join('')}</div>`;
      html += `<div class="closing-note">${def.note}</div>`;
    } else {
      html += `<div class="ghost-index">${def.idx}</div>`;
      html += `<div class="title">${def.title}</div>`;
      html += `<div class="points">${def.points.map(p => `<div class="point"><span class="pb"></span><span class="pt">${p}</span></div>`).join('')}</div>`;
    }
    el.innerHTML = html;
    copyRoot.appendChild(el);

    const sub = document.createElement('div');
    sub.className = 'sub-layer'; sub.dataset.id = def.id; sub.textContent = def.subtitle;
    subRoot.appendChild(sub);

    builtCopy.push({
      def, el, sub,
      kicker: $('.kicker', el), title: $('.title', el), tagline: $('.tagline', el),
      tags: $$('.tag', el), points: $$('.point', el), ptBox: $('.points', el),
      lines: $$('.closing-line', el), note: $('.closing-note', el), endNote: $('.end-note', el),
      ghost: $('.ghost-index', el)
    });
  }

  // copied text card — real output from buildLogsText(selectedLogs())
  const TCOPY = { in0: 61.14, out0: 65.68 };
  const tcLines = $('#tc-lines');
  const copyLines = COPIED_TEXT.split('\n');
  const tcBuilt = [];
  for (let i = 0; i < copyLines.length; i++) {
    const s = copyLines[i];
    const d = document.createElement('div');
    d.className = 'tc-line' + (s.trim() === '' ? ' blank' : (s.startsWith('动作') ? ' head' : (s.startsWith('2026-') ? ' date' : '')));
    d.textContent = s === '' ? ' ' : s;
    tcLines.appendChild(d);
    tcBuilt.push(d);
  }

  // ═════════════════════════════════════════════════════════════════════════
  // 2. SHOT STACK (real screenshots)
  // ═════════════════════════════════════════════════════════════════════════
  const stack = $('#shot-stack');
  const frameEls = {};
  for (const key of Object.keys(META)) {
    const frame = document.createElement('div');
    frame.className = 'shot-frame'; frame.dataset.shot = key;
    const img = document.createElement('img');
    img.src = `shots/${key}.png`; img.alt = ''; img.draggable = false;
    const fx = document.createElement('div'); fx.className = 'fx-layer';
    frame.append(img, fx);
    stack.appendChild(frame);
    frameEls[key] = { frame, img, fx };
  }
  const pointerLayer = document.createElement('div'); pointerLayer.id = 'pointer-layer';
  stack.appendChild(pointerLayer);
  const cursor = document.createElement('div'); cursor.className = 'cursor'; pointerLayer.appendChild(cursor);
  const flare = $('#screen-flare');
  const glint = $('.screen-glint');

  // durations chosen against actual interaction timestamps (fires when the UI state changes)
  const RANGES = [
    { shot: '01-records', t0: 0.00, t1: 5.97, fin: 0.001, fout: .55 },
    { shot: '02-records-table', t0: 5.42, t1: 14.55, fin: .55, fout: .42 },
    { shot: '03-picker-default', t0: 14.13, t1: 16.37, fin: .38, fout: .35 },
    { shot: '04-picker-push', t0: 16.02, t1: 19.03, fin: .30, fout: .33 },
    { shot: '05-session-pool', t0: 18.70, t1: 22.26, fin: .32, fout: .27 },
    { shot: '06-session-one', t0: 21.99, t1: 24.36, fin: .22, fout: .25 },
    { shot: '08-session-two', t0: 24.11, t1: 29.10, fin: .24, fout: .24 },
    { shot: '09-session-edit-empty', t0: 28.86, t1: 30.56, fin: .20, fout: .22 },
    { shot: '10-session-rep12', t0: 30.34, t1: 32.39, fin: .20, fout: .23 },
    { shot: '10b-session-row2-edit', t0: 32.16, t1: 33.10, fin: .17, fout: .19 },
    { shot: '11-session-rep11', t0: 32.91, t1: 37.97, fin: .20, fout: .25 },
    { shot: '12-session-more', t0: 37.72, t1: 43.22, fin: .24, fout: .30 },
    { shot: '13-summary', t0: 42.92, t1: 45.98, fin: .28, fout: .30 },
    { shot: '14-records-saved', t0: 45.68, t1: 48.56, fin: .28, fout: .45 },
    { shot: '15-plan', t0: 48.07, t1: 50.22, fin: .42, fout: .40 },
    { shot: '16-exdetail-top', t0: 49.82, t1: 53.72, fin: .38, fout: .36 },
    { shot: '17-exdetail-mid', t0: 53.36, t1: 56.37, fin: .34, fout: .36 },
    { shot: '18-exdetail-history', t0: 56.01, t1: 58.62, fin: .34, fout: .36 },
    { shot: '29-records-checked1', t0: 58.26, t1: 59.72, fin: .34, fout: .31 },
    { shot: '30-records-2days', t0: 59.40, t1: 60.84, fin: .30, fout: .27 },
    { shot: '31-records-copied', t0: 60.57, t1: 66.15, fin: .24, fout: .38 },
    { shot: '21-calendar-month', t0: 65.77, t1: 67.86, fin: .38, fout: .32 },
    { shot: '22-calendar-week', t0: 67.53, t1: 69.02, fin: .30, fout: .28 },
    { shot: '23-calendar-year', t0: 68.72, t1: 70.30, fin: .28, fout: .28 },
    { shot: '24-calendar-day', t0: 70.00, t1: 71.57, fin: .27, fout: .34 },
    { shot: '25-stats-top', t0: 71.18, t1: 72.98, fin: .30, fout: .32 },
    { shot: '26-stats-parts', t0: 72.64, t1: 74.18, fin: .28, fout: .28 },
    { shot: '27-stats-weekly', t0: 73.88, t1: 75.35, fin: .28, fout: .28 },
    { shot: '28-stats-records', t0: 75.05, t1: 77.82, fin: .28, fout: .44 },
    { shot: '01-records', t0: 77.37, t1: 83.0, fin: .50, fout: .001 }
  ];
  const rangesByShot = {};
  for (const r of RANGES) (rangesByShot[r.shot] ||= []).push(r);
  RANGES.forEach((r, i) => { r.order = i; });
  for (const shot of Object.keys(frameEls)) {
    if (!rangesByShot[shot]) frameEls[shot].frame.style.display = 'none';
  }

  // Incoming screenshots fade in over the still-opaque previous screen; this avoids
  // a brightness dip mid-dissolve. Newer ranges get a higher z-index in the stack.
  function shotState(shot, t) {
    let a = 0, z = 1;
    for (const r of (rangesByShot[shot] || [])) {
      if (t < r.t0 || t > r.t1) continue;
      // Fast dissolves (<= ~6 frames) keep live UI text from ghosting for long.
      const fi = smooth(seg(t, r.t0, r.t0 + Math.min(r.fin, 0.22)));
      if (fi > a) { a = fi; z = r.order + 1; }
    }
    return { a: clamp(a), z };
  }

  // ═════════════════════════════════════════════════════════════════════════
  // 3. CAMERA — gentle float, keyed camera moves, gentle zoom
  // ═════════════════════════════════════════════════════════════════════════
  const camKeys = [
    // t, cx, cy, s, rz, rx, ry, op, bri
    [0.00, 1408, 590, .940, 2.3, 4.2, -7.0, 0.00, .85],
    [0.25, 1408, 575, .952, 2.0, 3.6, -6.0, .22, .88],
    [1.22, 1408, 498, 1.000, 0.0, 0.0, 0.0, 1.00, 1.0],
    [3.80, 1408, 498, 1.014, 0.0, 0.0, 0.0, 1.00, 1.0],
    [4.55, 1405, 498, 1.018, -.22, 0, .7, 1, 1],
    [9.20, 1402, 496, 1.023, 0, 0, .25, 1, 1],
    [13.80, 1405, 498, 1.014, 0, 0, 0, 1, 1],
    [15.10, 1400, 500, 1.020, 0, 0, 0, 1, 1],
    [18.55, 1404, 499, 1.025, 0, 0, -.9, 1, 1],
    [19.55, 1400, 500, 1.023, 0, 0, 0, 1, 1],
    [22.20, 1402, 496, 1.030, .22, 0, .5, 1, 1],
    [25.40, 1402, 498, 1.035, 0, 0, 0, 1, 1],
    [27.20, 1400, 500, 1.025, 0, 0, 0, 1, 1],
    [30.00, 1403, 496, 1.035, 0, 0, .8, 1, 1],
    [33.00, 1400, 498, 1.030, 0, 0, 0, 1, 1],
    [36.50, 1400, 500, 1.025, 0, 0, 0, 1, 1],
    [39.00, 1406, 497, 1.040, .2, 0, -.4, 1, 1],
    [41.30, 1400, 500, 1.025, 0, 0, 0, 1, 1],
    [43.20, 1400, 500, 1.025, 0, 0, 0, 1, 1],
    [45.00, 1398, 495, 1.040, 0, 0, -.8, 1, 1],
    [46.20, 1402, 498, 1.030, 0, 0, 0, 1, 1],
    [47.80, 1400, 500, 1.025, 0, 0, 0, 1, 1],
    [50.00, 1405, 498, 1.020, 0, 0, .7, 1, 1],
    [53.50, 1402, 498, 1.030, 0, 0, -.4, 1, 1],
    [56.40, 1404, 497, 1.030, 0, 0, 0, 1, 1],
    [58.20, 1408, 500, 1.025, 0, 0, .8, 1, 1],
    [59.60, 1425, 498, 1.020, 0, 0, .2, 1, 1],
    [60.90, 1460, 495, .990, 0, 0, -1.0, 1, .93],
    [62.40, 1478, 495, .972, .25, 0, -1.5, 1, .88],
    [65.55, 1478, 495, .972, .25, 0, -1.5, 1, .88],
    [66.30, 1420, 499, 1.025, 0, 0, 0, 1, 1],
    [69.00, 1408, 498, 1.030, 0, 0, .4, 1, 1],
    [71.10, 1402, 500, 1.025, 0, 0, 0, 1, 1],
    [73.00, 1405, 497, 1.030, 0, 0, .6, 1, 1],
    [75.40, 1405, 498, 1.030, 0, 0, -.4, 1, 1],
    [77.30, 1402, 500, 1.025, 0, 0, 0, 1, 1],
    [78.20, 1430, 502, 1.000, .2, 0, -1.5, 1, .86],
    [80.30, 1485, 505, .950, .6, 0, -2.6, .95, .68],
    [82.30, 1510, 508, .930, .8, 0, -3.0, .92, .55],
    [83.00, 1510, 508, .930, .8, 0, -3.0, .92, .55]
  ].map(a => ({ t: a[0], cx: a[1], cy: a[2], s: a[3], rz: a[4], rx: a[5], ry: a[6], op: a[7], bri: a[8] }));

  function sampleNumeric(keys, t, names) {
    if (t <= keys[0].t) return names.map(n => keys[0][n]);
    if (t >= keys[keys.length - 1].t) return names.map(n => keys[keys.length - 1][n]);
    let i = 0; while (i < keys.length - 2 && t > keys[i + 1].t) i++;
    const a = keys[i], b = keys[i + 1];
    const p = smooth(clamp((t - a.t) / (b.t - a.t || 1)));
    return names.map(n => lerp(a[n], b[n], p));
  }

  // Zoom is about a point in the 390x844 screenshot — it pushes in on the UI you should read.
  const zoomKeys = [
    // t, z, ox, oy
    [0.00, 1.000, 195, 422], [4.55, 1.000, 195, 422],
    [6.15, 1.000, P.tbl1.x, P.tbl1.y], [8.55, 1.165, P.tbl1.x, P.tbl1.y],
    [10.55, 1.195, P.tbl1.x, P.tbl1.y], [13.85, 1.015, 195, 422], [14.75, 1.000, 195, 422],
    [15.55, 1.000, P.push.x, P.push.y], [16.80, 1.072, P.push.x, P.push.y],
    [18.38, 1.072, P.push.x, P.push.y], [19.25, 1.000, 195, 422],
    [20.20, 1.000, P.row1.x, P.row1.y], [21.10, 1.085, P.row1.x, P.row1.y],
    [22.55, 1.030, P.row1.x, P.row1.y], [24.35, 1.020, P.row2.x, P.row2.y],
    [27.20, 1.018, P.row2.x, P.row2.y], [28.78, 1.018, P.row1set.x, P.row1set.y],
    [29.12, 1.070, P.row1set.x, P.row1set.y], [30.25, 1.070, P.chip12.x, P.chip12.y],
    [30.55, 1.120, P.chip12.x, P.chip12.y], [31.95, 1.050, 195, 260],
    [33.05, 1.035, 195, 280], [36.50, 1.022, 195, 280],
    [37.55, 1.035, 195, 637], [38.08, 1.095, 195, 340],
    [40.85, 1.105, 195, 340], [41.40, 1.020, 195, 422],
    [42.86, 1.020, 195, 422], [43.30, 1.115, 195, 200],
    [44.95, 1.115, 195, 200], [45.95, 1.015, 195, 422],
    [46.22, 1.072, 195, 320], [47.55, 1.055, 195, 320],
    [48.15, 1.000, 195, 422], [49.85, 1.012, 195, 422],
    [50.38, 1.085, P.unit16.x, P.unit16.y], [51.05, 1.085, P.unit16.x, P.unit16.y],
    [51.65, 1.060, P.chart16.x, P.chart16.y], [53.15, 1.125, P.chart16.x, P.chart16.y],
    [53.58, 1.110, P.chart17.x, P.chart17.y], [55.25, 1.165, P.chart17.x, P.chart17.y],
    [56.20, 1.045, 195, 450], [58.25, 1.020, 195, 450],
    [59.05, 1.000, 195, 422], [59.55, 1.000, P.copyDo.x, P.copyDo.y],
    [60.62, 1.052, P.copyDo.x, P.copyDo.y], [61.35, 1.000, 195, 422],
    [65.8, 1.000, 195, 422], [66.5, 1.020, 195, 422],
    [67.8, 1.035, 195, 270], [69.2, 1.032, 195, 260], [70.35, 1.020, 195, 320],
    [71.25, 1.000, 195, 422],
    [72.35, 1.045, 195, 130], [73.0, 1.050, 195, 150],
    [74.2, 1.040, 195, 265], [75.2, 1.052, P.week27.x, P.week27.y],
    [76.05, 1.035, 195, 450], [77.25, 1.010, 195, 422],
    [77.85, 1.000, 195, 422], [83.0, 1.000, 195, 422]
  ].map(a => ({ t: a[0], z: a[1], ox: a[2], oy: a[3] }));

  // ═════════════════════════════════════════════════════════════════════════
  // 4. FX: highlight rings, spotlights, click ripples, cursor, flares
  // ═════════════════════════════════════════════════════════════════════════
  const fxRuntime = [];
  function addFx(kind, shot, rect, o = {}) {
    if (!rect) { console.warn('FX skipped (no rect)', kind, shot, o.sel); return; }
    const fe = frameEls[shot] && frameEls[shot].fx;
    if (!fe) return;
    const el = document.createElement('div');
    el.className = 'fx-' + kind + (o.cls ? ' ' + o.cls : '');
    const pad = o.pad === undefined ? 4 : o.pad;
    el.style.left = (rect.x - pad) + 'px'; el.style.top = (rect.y - pad) + 'px';
    el.style.width = (rect.w + pad * 2) + 'px'; el.style.height = (rect.h + pad * 2) + 'px';
    el.style.setProperty('--r', (o.radius === undefined ? 14 : o.radius) + 'px');
    if (kind === 'spot') el.style.setProperty('--dim', o.dim === undefined ? .25 : o.dim);
    fe.appendChild(el);
    fxRuntime.push({ kind, el, t0: o.t0, t1: o.t1, fi: o.fi || .22, fo: o.fo || .25 });
  }
  function ringSpot(shot, sel, idx, o) {
    const r = sel === null ? o.rect : pickRect(shot, sel, idx, true);
    if (!r) return;
    if (o.spot) addFx('spot', shot, r, { ...o, pad: o.spotPad === undefined ? o.pad : o.spotPad });
    if (o.ring !== false) addFx('ring', shot, r, { ...o, cls: o.cls || 'strong', pad: o.pad === undefined ? 8 : o.pad });
  }
  // S1 table push-in
  ringSpot('02-records-table', '.la-tbl', 0, { t0: 7.05, t1: 12.05, pad: 11, radius: 16, spot: true, dim: .20, spotPad: 12 });
  // S2 push day selected
  ringSpot('04-picker-push', '.day-btn', 0, { t0: 16.16, t1: 17.10, pad: 4, radius: 16, cls: 'soft', ring: true });
  // S3 single-tap feedback and activated cards
  ringSpot('05-session-pool', '.pool-row', 0, { t0: 21.04, t1: 21.62, pad: 2, radius: 15, cls: 'soft' });
  ringSpot('06-session-one', '.sess-wrap', 0, { t0: 22.06, t1: 22.72, pad: 1, radius: 20, cls: 'strong' });
  ringSpot('08-session-two', '.sess-wrap', 1, { t0: 24.17, t1: 24.92, pad: 1, radius: 20, cls: 'soft' });
  // S4 ✓ feedback
  ringSpot('10-session-rep12', '.set-row', 0, { t0: 30.50, t1: 31.62, pad: 1, radius: 12, cls: 'strong' });
  ringSpot('10-session-rep12', '#sSum', 0, { t0: 30.44, t1: 32.08, pad: 2, radius: 9, cls: 'soft' });
  ringSpot('11-session-rep11', '#sSum', 0, { t0: 33.02, t1: 36.35, pad: 2, radius: 9, cls: 'strong' });
  // S5 add a set
  ringSpot('11-session-rep11', '.sc-add', 0, { t0: 36.92, t1: 37.70, pad: 2, radius: 12, cls: 'soft' });
  ringSpot('12-session-more', '.set-row', 3, { t0: 38.03, t1: 41.05, pad: 1, radius: 11, cls: 'strong' });
  // S6 saved summary + merged record
  ringSpot('13-summary', '.stat-row', 0, { t0: 43.25, t1: 45.15, pad: 6, radius: 17, cls: 'soft' });
  ringSpot('14-records-saved', '.log-wrap', 0, { t0: 46.04, t1: 48.08, pad: 3, radius: 22, cls: 'soft' });
  // S7 detail hotspots
  ringSpot('16-exdetail-top', '#unitSeg', 0, { t0: 50.15, t1: 51.22, pad: 4, radius: 11, cls: 'soft' });
  ringSpot('16-exdetail-top', '.chart-card', 0, { t0: 51.60, t1: 53.28, pad: 3, radius: 18, spot: true, dim: .20, spotPad: 4 });
  ringSpot('17-exdetail-mid', '.chart-card', 0, { t0: 53.64, t1: 55.92, pad: 3, radius: 18, spot: true, dim: .16, spotPad: 4 });
  ringSpot('18-exdetail-history', '.hist-day', 0, { t0: 56.32, t1: 58.22, pad: 2, radius: 13, cls: 'soft' });
  // S8 select / copy
  ringSpot('29-records-checked1', '.lc-check', 0, { t0: 58.46, t1: 59.34, pad: 4, radius: 9, cls: 'strong' });
  ringSpot('30-records-2days', '.lc-check', 0, { t0: 59.48, t1: 60.24, pad: 4, radius: 9, cls: 'soft' });
  ringSpot('30-records-2days', '#copyDo', 0, { t0: 59.72, t1: 60.62, pad: 3, radius: 11, cls: 'soft' });
  ringSpot('31-records-copied', '#toast', 0, { t0: 60.75, t1: 62.05, pad: 4, radius: 15, cls: 'soft' });
  // S9 calendar + stats
  ringSpot('21-calendar-month', '.cal-grid', 0, { t0: 66.30, t1: 67.52, pad: 0, radius: 17, cls: 'soft' });
  ringSpot('25-stats-top', '.st-grid', 0, { t0: 71.48, t1: 72.62, pad: 0, radius: 19, cls: 'soft' });
  ringSpot('27-stats-weekly', '.st-week-chart', 0, { t0: 74.02, t1: 75.05, pad: 4, radius: 12, cls: 'strong' });
  ringSpot('28-stats-records', '.st-rec-row', 0, { t0: 75.30, t1: 76.42, pad: 2, radius: 10, cls: 'soft' });

  // Click cue geometry (derived from the real metadata of the screenshot where the tap happens).
  const CLICKS = [
    { t: 16.05, ...P.push, amp: 1.00 },
    { t: 18.70, ...P.pickGo, amp: .9 },
    { t: 21.05, ...P.row1, amp: 1.0, single: true },
    { t: 21.86, ...P.row1, amp: 1.0 },
    { t: 21.99, ...P.row1, amp: 1.12 },
    { t: 23.98, ...P.row2, amp: 1.0 },
    { t: 24.11, ...P.row2, amp: 1.1 },
    { t: 28.86, ...P.row1set, amp: .9 },
    { t: 30.34, ...P.chip12, amp: 1.0 },
    { t: 32.16, ...P.row2row, amp: .95 },
    { t: 32.91, ...P.chip11, amp: 1.0 },
    { t: 37.72, ...P.add, amp: .9 },
    { t: 42.92, ...P.finish, amp: 1.0 },
    { t: 45.68, ...P.sumdone, amp: .95 },
    { t: 60.55, ...P.copyDo, amp: 1.0 }
  ];
  const rippleEls = [];
  for (const c of CLICKS) {
    for (let k = 0; k < (c.single ? 1 : 1); k++) {
      const el = document.createElement('div'); el.className = 'ripple';
      el.style.left = c.x + 'px'; el.style.top = c.y + 'px';
      pointerLayer.insertBefore(el, cursor);
      rippleEls.push({ el, t: c.t + k * .09, amp: c.amp || 1 });
    }
  }
  // camera shake for the single trial tap (gives "not activated" tactile feedback)
  const SHAKES = [{ t: 21.05, amp: 3.2, decay: 19, freq: 112 }];

  const CURSOR_KEYS = [
    [0.00, 338, 700, 0], [14.80, 338, 700, 0], [15.00, 338, 700, 1],
    [15.98, P.push.x, P.push.y, 1], [16.34, P.push.x, P.push.y, 1],
    [18.57, P.pickGo.x, P.pickGo.y, 1], [18.86, P.pickGo.x, P.pickGo.y, 1],
    [19.08, 340, 742, 0], [20.44, 335, 730, 0], [20.62, 335, 730, 1],
    [21.02, P.row1.x, P.row1.y, 1], [21.66, P.row1.x, P.row1.y, 1], [22.25, P.row1.x, P.row1.y, 1],
    [23.95, P.row2.x, P.row2.y, 1], [24.16, P.row2.x, P.row2.y, 1], [27.20, P.row2.x, P.row2.y, 1],
    [28.82, P.row1set.x, P.row1set.y, 1], [29.02, P.row1set.x, P.row1set.y, 1],
    [30.28, P.chip12.x, P.chip12.y, 1], [30.43, P.chip12.x, P.chip12.y, 1],
    [32.08, P.row2row.x, P.row2row.y, 1], [32.22, P.row2row.x, P.row2row.y, 1],
    [32.86, P.chip11.x, P.chip11.y, 1], [33.02, P.chip11.x, P.chip11.y, 1],
    [37.02, P.chip11.x, P.chip11.y, 1], [37.67, P.add.x, P.add.y, 1], [37.84, P.add.x, P.add.y, 1],
    [37.96, P.add12.x, P.add12.y, 1], [41.18, P.add12.x, P.add12.y, 1],
    [42.80, P.finish.x, P.finish.y, 1], [43.0, P.finish.x, P.finish.y, 1],
    [44.92, P.finish.x, P.finish.y, 1],
    [45.60, P.sumdone.x, P.sumdone.y, 1], [45.80, P.sumdone.x, P.sumdone.y, 1],
    [46.0, P.sumdone.x, P.sumdone.y, 0], [59.0, 334, 730, 0], [59.22, 334, 730, 1],
    [60.50, P.copyDo.x, P.copyDo.y, 1], [60.68, P.copyDo.x, P.copyDo.y, 1],
    [60.95, P.copyDo.x + 4, P.copyDo.y + 4, 0], [83, P.copyDo.x + 4, P.copyDo.y + 4, 0]
  ].map(a => ({ t: a[0], x: a[1], y: a[2], o: a[3] }));

  function cursorAt(t) {
    if (t <= CURSOR_KEYS[0].t) return { ...CURSOR_KEYS[0] };
    if (t >= CURSOR_KEYS[CURSOR_KEYS.length - 1].t) return { ...CURSOR_KEYS[CURSOR_KEYS.length - 1] };
    let i = 0; while (i < CURSOR_KEYS.length - 2 && t > CURSOR_KEYS[i + 1].t) i++;
    const a = CURSOR_KEYS[i], b = CURSOR_KEYS[i + 1];
    const p = easeInOut(clamp((t - a.t) / (b.t - a.t || 1)));
    return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), o: lerp(a.o, b.o, smooth(clamp((t - a.t) / (b.t - a.t || 1)))) };
  }

  const FLARES = [
    { t: 21.99, x: P.row1.x, y: P.row1.y, a: .29, d: .55, col: '158,224,255' },
    { t: 30.34, x: P.chip12.x, y: P.chip12.y, a: .20, d: .45, col: '158,224,255' },
    { t: 42.95, x: 195, y: 150, a: .20, d: .55, col: '158,224,255' },
    { t: 60.57, x: P.copyDo.x, y: P.copyDo.y, a: .18, d: .45, col: '158,224,255' }
  ];
  const GLINTS = [
    { t: 0.75, d: .95, a: .82 },
    { t: 21.99, d: .80, a: .80 },
    { t: 30.36, d: .55, a: .55 },
    { t: 42.94, d: .88, a: .78 },
    { t: 50.0, d: .70, a: .55 },
    { t: 60.58, d: .82, a: .66 },
    { t: 77.55, d: 1.0, a: .70 }
  ];

  // ═════════════════════════════════════════════════════════════════════════
  // 5. decorative background particles (deterministic PRNG, pure functions)
  // ═════════════════════════════════════════════════════════════════════════
  let seed = 20261218;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const motes = [];
  const motesRoot = $('#motes');
  for (let i = 0; i < 26; i++) {
    const el = document.createElement('div'); el.className = 'mote';
    const size = 2.2 + Math.pow(rnd(), 2.2) * 13;
    el.style.width = size.toFixed(2) + 'px'; el.style.height = size.toFixed(2) + 'px';
    motesRoot.appendChild(el);
    motes.push({
      el, bx: rnd() * 1920, by: rnd() * 1080, ampX: 18 + rnd() * 70, ampY: 12 + rnd() * 50,
      sp: .10 + rnd() * .23, ph: rnd() * TAU, rise: 1.1 + rnd() * 2.2,
      op: .12 + rnd() * .34, size
    });
  }

  // DOM refs for background animation
  const bg = {
    grid: $('.bg-grid'), a1: $('.a1'), a2: $('.a2'), a3: $('.a3'), a4: $('.a4'), a5: $('.a5'),
    beamA: $('.beam-a'), beamB: $('.beam-b'), orbitA: $('.orbit-a'), orbitB: $('.orbit-b'),
    grain: $('#grain'), floor: $('.bg-floor'), bloom: $('#copy-bloom'), closing: $('#closing-wash'),
    halo: $('.phone-halo'), phoneFloor: $('.phone-floor'), phoneOrbit: $('.phone-orbit'),
    phoneRig: $('#phone-rig'), timecode: $('#timecode'), subProgress: $('#sub-progress-fill'), fade: $('#fade'),
    textCard: $('#text-card'), cut: $('#cut-wash')
  };

  // ═════════════════════════════════════════════════════════════════════════
  // 6. __seek(ms) — the only animation clock
  // ═════════════════════════════════════════════════════════════════════════
  function seek(ms) {
    const t = Math.max(0, Math.min(TOTAL, ms / 1000));
    const closingK = smooth(seg(t, 77.2, 79.6)) * (1 - smooth(seg(t, 82.0, 83.0)));
    const breath = .5 + .5 * Math.sin(t * TAU / 9.6 - .7);

    // —— shots ——
    for (const shot of Object.keys(frameEls)) {
      const { a, z } = shotState(shot, t);
      const fr = frameEls[shot].frame;
      if (a <= 0.0005) { fr.style.opacity = '0'; fr.style.visibility = 'hidden'; }
      else { fr.style.visibility = 'visible'; fr.style.opacity = a.toFixed(4); fr.style.zIndex = String(z); }
    }

    // —— copy scenes ——
    for (let ci = 0; ci < builtCopy.length; ci++) {
      const b = builtCopy[ci];
      const d = b.def;
      // Copy is sequential: the old lines fade/lift out, then the new lines enter.
      // Keeping different headlines from occupying the same spot avoids ghost text.
      const nextD = builtCopy[ci + 1] && builtCopy[ci + 1].def;
      let a = smooth(seg(t, d.t0, d.t0 + d.fin));
      if (nextD) a *= 1 - smooth(seg(t, nextD.t0 - .20, nextD.t0));
      if (a <= 0.0005) { b.el.style.visibility = 'hidden'; b.el.style.opacity = '0'; b.sub.style.opacity = '0'; b.sub.style.visibility = 'hidden'; continue; }
      b.el.style.visibility = 'visible'; b.el.style.opacity = a.toFixed(4);
      const ls = t - d.t0;
      if (b.kicker) {
        const p = easeOut(seg(ls, 0.02, .46));
        b.kicker.style.opacity = p.toFixed(3);
        b.kicker.style.transform = `translate3d(0,${(10 * (1 - p)).toFixed(2)}px,0)`;
      }
      if (d.kind === 'hero' || d.kind === 'end') {
        const p = easeOut(seg(ls, .18, .84));
        b.title.style.opacity = p.toFixed(3);
        b.title.style.transform = `translate3d(0,${(26 * (1 - p)).toFixed(2)}px,0)`;
        const p2 = easeOut(seg(ls, .38, 1.00));
        b.tagline.style.opacity = p2.toFixed(3);
        b.tagline.style.transform = `translate3d(0,${(18 * (1 - p2)).toFixed(2)}px,0)`;
        b.tags.forEach((tag, i) => {
          const pt = easeOut(seg(ls, .62 + i * .11, 1.10 + i * .11));
          tag.style.opacity = pt.toFixed(3);
          tag.style.transform = `translate3d(0,${(12 * (1 - pt)).toFixed(2)}px,0)`;
        });
        if (b.endNote) {
          const pn = easeOut(seg(ls, .62, 1.06));
          b.endNote.style.opacity = pn.toFixed(3);
          b.endNote.style.transform = `translate3d(0,${(10 * (1 - pn)).toFixed(2)}px,0)`;
        }
      } else if (d.kind === 'closing') {
        b.lines.forEach((line, i) => {
          const p = easeOut(seg(ls, .12 + i * .38, .68 + i * .38));
          line.style.opacity = p.toFixed(3);
          line.style.transform = `translate3d(0,${(34 * (1 - p)).toFixed(2)}px,0)`;
        });
        const pn = easeOut(seg(ls, 1.46, 2.05));
        b.note.style.opacity = pn.toFixed(3);
        b.note.style.transform = `translate3d(0,${(12 * (1 - pn)).toFixed(2)}px,0)`;
      } else {
        const pt = easeOut(seg(ls, .16, .80));
        b.title.style.opacity = pt.toFixed(3);
        b.title.style.transform = `translate3d(0,${(24 * (1 - pt)).toFixed(2)}px,0)`;
        if (b.ghost) b.ghost.style.opacity = (pt * .75).toFixed(3);
        // S8: bullets make room for the real copied-text card.
        const pout = d.id === 's8' ? 1 - smooth(seg(t, 60.82, 61.12)) : 1;
        b.points.forEach((point, i) => {
          const p = easeOut(seg(ls, .48 + i * .16, 1.02 + i * .16));
          point.style.opacity = (p * pout).toFixed(3);
          point.style.transform = `translate3d(${(d.id === 's8' ? -14 * (1 - pout) : 0)}px,${(16 * (1 - p)).toFixed(2)}px,0)`;
        });
      }
      // subtitle text layer (fades with the scene alpha)
      b.sub.style.visibility = 'visible';
      b.sub.style.opacity = a.toFixed(4);
      const pin = smooth(seg(t, d.t0, d.t0 + .42));
      b.sub.style.transform = `translate3d(0,${(7 * (1 - pin)).toFixed(2)}px,0)`;
    }

    const b = bg; // visual/background handles for the rest of this frame

    // —— copied text card (S8) ——
    {
      let ta = smooth(seg(t, TCOPY.in0, TCOPY.in0 + .36)) * (1 - smooth(seg(t, TCOPY.out0 - .33, TCOPY.out0)));
      if (ta <= .0005) { b.textCard.style.opacity = '0'; b.textCard.style.visibility = 'hidden'; }
      else {
        b.textCard.style.visibility = 'visible'; b.textCard.style.opacity = ta.toFixed(3);
        b.textCard.style.transform = `translate3d(0,${(18 * (1 - smooth(seg(t, TCOPY.in0, TCOPY.in0 + .42)))).toFixed(2)}px,0)`;
        tcBuilt.forEach((line, i) => {
          const p = easeOut(seg(t, TCOPY.in0 + .16 + i * .058, TCOPY.in0 + .44 + i * .058));
          line.style.opacity = p.toFixed(3);
          line.style.transform = `translate3d(0,${(7 * (1 - p)).toFixed(2)}px,0)`;
        });
      }
    }

    // —— phone camera + screenshot push-in ——
    const [cx, cy, sc, rz, rx, ry, op, bri] = sampleNumeric(camKeys, t, ['cx', 'cy', 's', 'rz', 'rx', 'ry', 'op', 'bri']);
    const floatY = Math.sin(t * .61) * 2.1 + Math.sin(t * .17 + .8) * 1.0;
    const floatRZ = Math.sin(t * .37 + .4) * .16;
    const floatRY = Math.sin(t * .29 + 1.2) * .36;
    b.phoneRig.style.transform =
      `translate3d(${(cx - 960).toFixed(2)}px,${(cy - 540 + floatY).toFixed(2)}px,0) rotateX(${rx.toFixed(3)}deg) rotateY(${(ry + floatRY).toFixed(3)}deg) rotateZ(${(rz + floatRZ).toFixed(3)}deg) scale(${sc.toFixed(4)})`;
    b.phoneRig.style.opacity = op.toFixed(3);
    b.phoneRig.style.filter = `brightness(${bri.toFixed(3)}) saturate(${(0.94 + .06 * bri).toFixed(3)})`;

    const [z, ox, oy] = sampleNumeric(zoomKeys, t, ['z', 'ox', 'oy']);
    let sx = 0, sy = 0;
    for (const s of SHAKES) {
      const dt = t - s.t;
      if (dt >= 0 && dt < .26) {
        const decay = Math.exp(-dt * s.decay) * (1 - dt / .26);
        sx += s.amp * Math.sin(dt * s.freq) * decay;
        sy += s.amp * .35 * Math.sin(dt * s.freq * .87 + .8) * decay;
      }
    }
    const st = stack.style;
    st.transformOrigin = `${ox.toFixed(2)}px ${oy.toFixed(2)}px`;
    st.transform = `translate3d(${sx.toFixed(2)}px,${sy.toFixed(2)}px,0) scale(${z.toFixed(4)})`;

    // —— FX boxes ——
    for (const f of fxRuntime) {
      const a = env(t, f.t0, f.t1, f.fi, f.fo);
      if (a <= .0005) { f.el.style.opacity = '0'; continue; }
      if (f.kind === 'ring') {
        const p = easeOut(seg(t, f.t0, f.t0 + f.fi));
        f.el.style.opacity = (a * (0.83 + .10 * Math.sin((t - f.t0) * 2.8))).toFixed(3);
        f.el.style.transform = `scale(${(.985 + .015 * p).toFixed(4)})`;
      } else if (f.kind === 'spot') {
        f.el.style.opacity = a.toFixed(3);
      }
    }

    // —— ripples ———
    for (const r of rippleEls) {
      const dt = t - r.t;
      if (dt < 0 || dt > .56) { r.el.style.opacity = '0'; continue; }
      const p = clamp(dt / .56);
      const e = easeOut(p);
      r.el.style.opacity = (Math.pow(1 - p, 1.5) * .95 * r.amp).toFixed(3);
      r.el.style.transform = `scale(${(.66 + 1.32 * e).toFixed(3)})`;
    }

    // —— cursor ———
    {
      const c = cursorAt(t);
      cursor.style.transform = `translate3d(${c.x.toFixed(2)}px,${c.y.toFixed(2)}px,0)`;
      cursor.style.opacity = c.o.toFixed(3);
    }

    // —— screen flare ———
    {
      let best = null;
      for (const fl of FLARES) {
        const dt = t - fl.t;
        if (dt >= 0 && dt < fl.d) {
          const a = fl.a * Math.pow(1 - dt / fl.d, 2);
          if (!best || a > best.a) best = { a, x: fl.x, y: fl.y, col: fl.col };
        }
      }
      if (best && best.a > .002) {
        flare.style.opacity = '1';
        flare.style.background = `radial-gradient(circle at ${best.x}px ${best.y}px, rgba(${best.col},${best.a.toFixed(3)}) 0%, rgba(94,178,255,${(best.a * .30).toFixed(3)}) 26%, rgba(94,178,255,0) 62%)`;
      } else flare.style.opacity = '0';
    }

    // —— glass glint sweep over the phone screen ———
    {
      let active = null;
      for (const g of GLINTS) {
        const dt = t - g.t;
        if (dt >= 0 && dt <= g.d) active = { p: dt / g.d, a: g.a };
      }
      if (active) {
        glint.style.opacity = (Math.sin(Math.PI * clamp(active.p)) * active.a).toFixed(3);
        glint.style.left = (-180 + active.p * (390 + 340)).toFixed(1) + 'px';
      } else glint.style.opacity = '0';
    }

    // —— light field / background ——
    const tb = t;
    b.a1.style.transform = `translate3d(${(Math.sin(tb * .083 + .4) * 54).toFixed(1)}px,${(Math.cos(tb * .096) * 36).toFixed(1)}px,0) scale(${(1 + .045 * breath).toFixed(4)})`;
    b.a1.style.opacity = (.58 + .16 * breath + .08 * closingK).toFixed(3);
    b.a2.style.transform = `translate3d(${(Math.sin(tb * .071 + 1.5) * 48).toFixed(1)}px,${(Math.cos(tb * .092 + .2) * 40).toFixed(1)}px,0) scale(${(1 + .06 * (1 - breath)).toFixed(4)})`;
    b.a2.style.opacity = (.58 + .15 * (1 - breath)).toFixed(3);
    b.a3.style.transform = `translate3d(${(Math.sin(tb * .062 + .9) * 38).toFixed(1)}px,${(Math.cos(tb * .055 + .1) * 28).toFixed(1)}px,0) scale(${(1 + .05 * breath).toFixed(4)})`;
    b.a3.style.opacity = (.55 + .22 * breath + .24 * closingK).toFixed(3);
    b.a4.style.transform = `translate3d(${(Math.cos(tb * .067 + 1.7) * 46).toFixed(1)}px,${(Math.sin(tb * .075) * 24).toFixed(1)}px,0) scale(${(1 + .05 * breath).toFixed(4)})`;
    b.a4.style.opacity = (.56 + .12 * breath).toFixed(3);
    b.a5.style.transform = `translate3d(${(Math.sin(tb * .09 + .3) * 30).toFixed(1)}px,${(Math.cos(tb * .07) * 24).toFixed(1)}px,0) scale(${(1 + .04 * breath).toFixed(4)})`;
    b.a5.style.opacity = (closingK * (.48 + .13 * breath)).toFixed(3);
    b.grid.style.transform = `translate3d(${(Math.sin(tb * .062) * 13).toFixed(1)}px,${(Math.cos(tb * .07) * 8).toFixed(1)}px,0) scale(1.01)`;
    b.grid.style.opacity = (.45 + .10 * breath - .11 * closingK).toFixed(3);
    b.beamA.style.transform = `translate3d(${(Math.sin(tb * .127) * 95 - 35).toFixed(1)}px,${(Math.cos(tb * .101 + .4) * 45).toFixed(1)}px,0) rotate(${(-15 + Math.sin(tb * .081) * 1.7).toFixed(2)}deg) scaleX(${(1 + .05 * Math.sin(tb * .111)).toFixed(3)})`;
    b.beamA.style.opacity = (.44 + .18 * Math.sin(tb * .155 + 1.1) + .16 * closingK).toFixed(3);
    b.beamB.style.transform = `translate3d(${(Math.cos(tb * .095) * 70).toFixed(1)}px,${(Math.sin(tb * .11 + .8) * 35).toFixed(1)}px,0) rotate(-27deg) scaleX(${(1 + .06 * Math.sin(tb * .075)).toFixed(3)})`;
    b.beamB.style.opacity = (.38 + .15 * breath + .28 * closingK).toFixed(3);
    b.orbitA.style.transform = `translate(-50%,-50%) rotate(${(tb * .6 + 20).toFixed(2)}deg)`;
    b.orbitA.style.opacity = (.44 + .19 * breath + .18 * closingK).toFixed(3);
    b.orbitB.style.transform = `translate(-50%,-50%) rotate(${(-tb * .33 + 10).toFixed(2)}deg)`;
    b.orbitB.style.opacity = (.40 + .14 * breath + .16 * closingK).toFixed(3);
    b.floor.style.opacity = (.72 + .22 * breath).toFixed(3);
    b.floor.style.transform = `translate3d(${(Math.sin(tb * .1) * 22).toFixed(1)}px,0,0) scale(${(1 + .04 * breath).toFixed(3)})`;
    b.halo.style.opacity = (.78 + .18 * breath + .05 * closingK).toFixed(3);
    b.halo.style.transform = `translate(-50%,-50%) scale(${(1 + .035 * breath).toFixed(4)})`;
    b.phoneFloor.style.opacity = (.8 + .18 * breath).toFixed(3);
    b.phoneOrbit.style.opacity = (.6 + .24 * breath).toFixed(3);
    b.phoneOrbit.style.transform = `translate(-50%,-50%) rotate(${(-6 + Math.sin(tb * .14) * 1.7).toFixed(2)}deg) scale(${(1 + .012 * breath).toFixed(4)})`;
    b.grain.style.opacity = (.34 + .06 * breath).toFixed(3);
    const gf = Math.round(t * 30);
    b.grain.style.backgroundPosition = `${(gf * 71) % 512}px ${(gf * 137) % 512}px`;
    // copy-side bloom: slightly opens for the copied text and the closing
    const tcA = smooth(seg(t, TCOPY.in0, TCOPY.in0 + .4)) * (1 - smooth(seg(t, TCOPY.out0 - .35, TCOPY.out0)));
    b.bloom.style.opacity = clamp(.55 * tcA + .5 * closingK).toFixed(3);
    b.bloom.style.transform = `translate3d(${(Math.sin(tb * .08) * 30).toFixed(1)}px,${(Math.cos(tb * .09) * 20).toFixed(1)}px,0) scale(${(1 + .04 * breath).toFixed(4)})`;
    b.closing.style.opacity = (closingK * .95).toFixed(3);

    // drifting dust motes
    for (const m of motes) {
      const y = ((m.by - tb * m.rise) % 1120 + 1120) % 1120 - 20;
      const x = m.bx + Math.sin(tb * m.sp + m.ph) * m.ampX;
      const xx = x + Math.sin(tb * m.sp * 1.3 + m.ph) * 11;
      const yy = y + Math.cos(tb * m.sp * 1.1 + m.ph) * m.ampY * .25;
      m.el.style.transform = `translate3d(${xx.toFixed(1)}px,${yy.toFixed(1)}px,0)`;
      m.el.style.opacity = (m.op * (.55 + .45 * Math.sin(tb * (.12 + m.sp) + m.ph * 1.8)) * (.75 + .25 * closingK)).toFixed(3);
    }

    // subtle cut wash pulses (soft light breathing at chapter starts, not white flashes)
    let wash = 0;
    for (const p of [4.08, 14.32, 19.35, 27.35, 36.6, 41.4, 47.95, 57.95, 65.9, 71.2, 77.35]) {
      const d = Math.abs(t - p);
      if (d < .75) wash = Math.max(wash, Math.pow(1 - d / .75, 2.4));
    }
    b.cut.style.opacity = (wash * .13).toFixed(3);
    b.cut.style.background = `radial-gradient(ellipse 70% 64% at 59% 44%, rgba(115,195,255,.35) 0%, rgba(94,178,255,0) 72%)`;

    // durations / chrome
    b.timecode.textContent = `${fmt2(Math.floor(t / 60))}:${fmt2(Math.floor(t % 60))} / ${fmt2(Math.floor(TOTAL / 60))}:${fmt2(Math.round(TOTAL % 60))}`;
    b.subProgress.style.width = (clamp(t / TOTAL) * 100).toFixed(3) + '%';

    // opening + closing fades (final safety: never leave a non-black or half-faded tail)
    const fadeIn = 1 - smooth(seg(t, 0.0, .28));
    const fadeOut = smooth(seg(t, 82.22, 83.0));
    b.fade.style.opacity = Math.max(fadeIn, fadeOut).toFixed(4);
  }

  // wait for fonts + all screenshots
  try { await document.fonts.ready; } catch (e) {}
  await Promise.all(Object.values(frameEls).map(f => f.img.decode().catch(() => {})));
  // two warm-up paints (deterministic; just forces font/glyph layout)
  seek(0); await new Promise(r => requestAnimationFrame(() => r(null)));
  window.__TOTAL_MS = TOTAL * 1000;
  window.__seek = seek;
  window.__STAGE_READY = true;
  console.log('STAGE_READY', TOTAL, 'frames', Math.round(TOTAL * 30), 'targets', P);
})();
