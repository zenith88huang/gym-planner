// ============================================================
// ui.js - 线性图标 / 震动反馈 / Toast
// ============================================================

const SVG_HEAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">';

const SEAL_MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M0 0h20l4 4v20H0z"/>' +
  '<path fill="none" stroke="var(--on-accent)" stroke-width="1.6" stroke-linecap="square" d="M8 5 4 11m2-2v10m4-12v11m4-12-2 4m2-2h6m-6 2 5 2m-1 1-4 2m5 0-6 4m7-2-5 3"/></svg>';

const ICONS = {
  journal: SVG_HEAD + '<path d="M5 3h12l4 4v14H5z"/><path class="nav-filled" d="M5 3v18M9 10h8m-8 5h6"/></svg>',
  review: SVG_HEAD + '<path d="M2 20h20M4 19V11h3v8m3 0V4h4v15m3 0V8h3v11M2 14h7m7-3h6"/><path class="nav-filled" d="M12 7v10"/></svg>',
  train: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M0 8h2v8H0zm3-3h2v14H3zm16 0h2v14h-2zm3 3h2v8h-2zM8 6h6l3 3v9H7V7z"/>' +
    '<path fill="none" stroke="var(--on-accent)" stroke-width="1.7" d="M12 9v6m-3-3h6"/></svg>',
  library: SVG_HEAD + '<path d="M5 8V4h6l2 3h6v3M3 10h18v10H3z"/><path class="nav-filled" d="M9 15h6"/></svg>',
  sliders: SVG_HEAD + '<path d="M2 7h11m5 0h4M2 17h4m5 0h11"/><path class="nav-filled" d="M13 5h5v4h-5zM6 15h5v4H6z"/></svg>',
  plus:      SVG_HEAD + '<path d="M12 5v14M5 12h14"/></svg>',
  pencil:    SVG_HEAD + '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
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
