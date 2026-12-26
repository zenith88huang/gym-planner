// ============================================================
// ui.js - 线性图标 / 震动反馈 / Toast
// ============================================================

const SVG_HEAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">';

// v5.3：替换“方印 + 修”的旧 SEAL_MARK；短杠铃成为页眉/已保存页/launcher/底栏同一套力量记号。
const SEAL_MARK = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M0 9l1-1h2v8H1l-1-1zM4.5 5l1-1H8v6.5h8V4h2.5l1 1v14l-1 1H16v-6.5H8V20H5.5l-1-1zM21 8h2l1 1v6l-1 1h-2z"/></svg>';

const ICONS = {
  // W2-07：底栏五枚为统一的抽象几何记号（账线 / 回环 / 杠铃 / 四格 / 三轨），不再强塞叙事插画。
  journal: SVG_HEAD + '<path d="M5 6.5h14M5 12h14M5 17.5h9"/></svg>',
  review: SVG_HEAD + '<path d="M19.2 10.7A7.6 7.6 0 1 0 19.4 13"/><path d="M19.5 5.2v5.3h-5.3"/></svg>',
  train: SVG_HEAD + '<path d="M3 9.5v5M6.2 7.5v9M17.8 7.5v9M21 9.5v5M6.2 12h11.6"/></svg>',
  library: SVG_HEAD + '<rect x="4" y="4" width="6.4" height="6.4" rx="2"/><rect x="13.6" y="4" width="6.4" height="6.4" rx="2"/><rect x="4" y="13.6" width="6.4" height="6.4" rx="2"/><rect x="13.6" y="13.6" width="6.4" height="6.4" rx="2"/></svg>',
  sliders: SVG_HEAD + '<path d="M4 7h5M13 7h7M4 12h11M19 12h1M4 17h2M10 17h10"/><circle cx="11" cy="7" r="1.9"/><circle cx="17" cy="12" r="1.9"/><circle cx="8" cy="17" r="1.9"/></svg>',
  plus:      SVG_HEAD + '<path d="M12 5v14M5 12h14"/></svg>',
  pencil:    SVG_HEAD + '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
  wrench:    SVG_HEAD + '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
  trash:     SVG_HEAD + '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
  check:     SVG_HEAD + '<path d="M4 12.5 9.5 18 20 6.5"/></svg>',
  x:         SVG_HEAD + '<path d="M6 6l12 12M18 6 6 18"/></svg>',
  chevL:     SVG_HEAD + '<path d="M15 5l-7 7 7 7"/></svg>',
  chevR:     SVG_HEAD + '<path d="M9 5l7 7-7 7"/></svg>',
  back:      SVG_HEAD + '<path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  sortAlpha: SVG_HEAD + '<path d="M4 6h9M4 12h7M4 18h5"/><path d="M15 15l3 3 3-3M18 9v9"/></svg>',
  sortCustom:SVG_HEAD + '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
  gear:      SVG_HEAD + '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>',
  download:  SVG_HEAD + '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 19h16"/></svg>',
  upload:    SVG_HEAD + '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 19h16"/></svg>',
  list:      SVG_HEAD + '<path d="M8 6h12M8 12h12M8 18h8"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
  picture:   SVG_HEAD + '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="m3 17 5-4 3.5 3 4.5-5 5 5"/></svg>',
  chart:     SVG_HEAD + '<path d="M4 19V11M10 19V5M16 19v-5M22 19H2"/></svg>',
  stats:     SVG_HEAD + '<path d="M4 20h16"/><path d="M7 20v-6M12 20V6M17 20v-9"/></svg>',
  calendar:  SVG_HEAD + '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01"/></svg>',
  clock:     SVG_HEAD + '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
};

function swipeActionHTML(label, icon, danger = false) {
  return '<button type="button" class="ex-delete' + (danger ? ' danger' : '') +
    '" aria-label="' + esc(label) + '" aria-hidden="true" tabindex="-1">' + icon + '</button>';
}

// ---------- 屏幕级计时器（切界面时自动清理） ----------
let screenTimer = null;
function startScreenTimer(fn, ms) {
  stopScreenTimer();
  screenTimer = setInterval(fn, ms);
}
function stopScreenTimer() {
  if (screenTimer) { clearInterval(screenTimer); screenTimer = null; }
}

// ---------- 震动反馈 ----------
const HAPTIC_MAP = {
  tap:     [8],
  select:  [12],
  toggle:  [10],
  drag:    [16],
  drop:    [8, 40, 8],
  del:     [20, 40, 20],
  save:    [12, 50, 12],
  error:   [30, 60, 30],
  switch:  [6]
};
function haptic(type) {
  try {
    if (navigator.vibrate) navigator.vibrate(HAPTIC_MAP[type] || HAPTIC_MAP.tap);
  } catch (e) {}
}

// ---------- Toast ----------
let toastTimer = null;
function toast(msg) {
  let el = document.getElementById("toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 1800);
}
function hideToast() {
  clearTimeout(toastTimer);
  const el = document.getElementById("toast");
  if (el) el.classList.remove("show");
}

// ---------- DOM 辅助 ----------
function el(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
