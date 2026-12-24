// ============================================================
// atlas.js · v5.3 视觉资产映射（12 张素描 + 12 张透明底浮雕 + 21 张叶级 mask）
// 素描 12 个月 + 正/背全身浮雕 + 各训练部位局部浮雕。
// 新图均为中性灰阶/暖纸素描；主题高亮在界面层叠加，不烤进底图。
// ============================================================

const V52_ART_BASE = "assets/v5.3/";
const V52_SKETCH_BASE = V52_ART_BASE + "sketches/";

// 1–11 月：本轮生成的 11 张局部素描；12 月：用户认可的 Instant 肩背局部。
const V52_MONTH_SKETCHES = [
  null,
  { file: "sketch-01-chest-side.png", title: "胸" },
  { file: "sketch-02-back-lats.png", title: "背阔" },
  { file: "sketch-03-deltoid-front.png", title: "肩前束" },
  { file: "sketch-04-deltoid-side.png", title: "肩中束" },
  { file: "sketch-05-deltoid-rear.png", title: "肩后束" },
  { file: "sketch-06-biceps.png", title: "肱二头肌" },
  { file: "sketch-07-triceps.png", title: "肱三头肌" },
  { file: "sketch-08-abs.png", title: "腹直肌" },
  { file: "sketch-09-quads.png", title: "股四头肌" },
  { file: "sketch-10-hamstrings.png", title: "腘绳肌" },
  { file: "sketch-11-forearms.png", title: "前臂" },
  { file: "sketch-12-shoulder-back.png", title: "肩背" }
];

function journalSketchForMonth(month) {
  const item = V52_MONTH_SKETCHES[Number(month)];
  return item ? V52_SKETCH_BASE + item.file : "";
}

function journalSketchTitle(month) {
  const item = V52_MONTH_SKETCHES[Number(month)];
  return item ? item.title : "";
}

const V52_FULL_FRONT = V52_ART_BASE + "relief-full-front.png";
const V52_FULL_BACK = V52_ART_BASE + "relief-full-back.png";
const V52_MASK_BASE = V52_ART_BASE + "masks/";

// 高亮：叶级 id → 正/背底图上的蒙版。父级/束级用组合或母图；蒙版是我们按叶级手工描的，
// 边界羽化后只给形体叠主题色（不烤死蓝色/绿色）。缺小腿/未生成头部局部不冒充。
const V52_FRONT_MASKS = {
  chest: ["front-chest"],
  "chest-upper": ["front-chest-upper"],
  "chest-mid": ["front-chest-mid"],
  deltoid: ["front-deltoid-front", "front-deltoid-side"],
  "deltoid-front": ["front-deltoid-front"],
  "deltoid-side": ["front-deltoid-side"],
  biceps: ["front-biceps"],
  "biceps-long": ["front-biceps"],
  "biceps-short": ["front-biceps"],
  abs: ["front-abs"],
  core: ["front-abs"],
  quads: ["front-quads"],
  legs: ["front-quads"]
};
const V52_BACK_MASKS = {
  back: ["back-back"],
  "back-lats": ["back-back-lats"],
  "back-rhomboids": ["back-back-rhomboids"],
  "back-traps": ["back-back"],
  "back-erectors": ["back-back"],
  deltoid: ["back-deltoid-rear"],
  "deltoid-rear": ["back-deltoid-rear"],
  triceps: ["back-triceps"],
  "triceps-long": ["back-triceps"],
  "triceps-lateral": ["back-triceps"],
  "triceps-medial": ["back-triceps"],
  hamstrings: ["back-hamstrings"],
  calves: ["back-calves"],
  legs: ["back-hamstrings", "back-calves"]
};

function atlasMasksFor(view, ids) {
  const map = view === "front" ? V52_FRONT_MASKS : V52_BACK_MASKS;
  const out = [];
  (ids || []).forEach(id => (map[id] || []).forEach(key => { if (!out.includes(key)) out.push(key); }));
  return out;
}

function atlasFigureHTML(view, ids, caption) {
  const src = view === "front" ? V52_FULL_FRONT : V52_FULL_BACK;
  const masks = atlasMasksFor(view, ids);
  return '<figure class="atlas-figure atlas-' + view + '"><div class="atlas-stage">' +
    '<img class="atlas-base" src="' + src + '" alt="' + esc(caption) + '全身拟真浮雕">' +
    masks.map(key => '<span class="atlas-tint" style="--atlas-mask:url(\'' + V52_MASK_BASE + key + '.png\')" aria-hidden="true"></span>' +
      '<span class="atlas-tint atlas-tint-soft" style="--atlas-mask:url(\'' + V52_MASK_BASE + key + '.png\')" aria-hidden="true"></span>').join("") +
    '</div><figcaption>' + esc(caption) + '</figcaption></figure>';
}

function atlasPairHTML(ids) {
  return '<div class="atlas-cover">' + atlasFigureHTML("front", ids, "正面") + atlasFigureHTML("back", ids, "背面") + '</div>';
}

// 主训练部位的局部浮雕。头/束等细分 id 暂回退到母肌群底图。
const V52_LOCAL_RELIEFS = {
  chest: "relief-chest.png",
  back: "relief-back.png",
  "deltoid-front": "relief-deltoid-front.png",
  "deltoid-side": "relief-deltoid-side.png",
  "deltoid-rear": "relief-deltoid-rear.png",
  biceps: "relief-biceps.png",
  triceps: "relief-triceps.png",
  abs: "relief-abs.png",
  quads: "relief-quads.png",
  hamstrings: "relief-hamstrings.png"
};
const V52_LOCAL_FALLBACK = {
  deltoid: "deltoid-side",
  "chest-upper": "chest",
  "chest-mid": "chest",
  "back-lats": "back",
  "back-rhomboids": "back",
  "back-traps": "back",
  "back-erectors": "back",
  "biceps-long": "biceps",
  "biceps-short": "biceps",
  "triceps-long": "triceps",
  "triceps-lateral": "triceps",
  "triceps-medial": "triceps",
  core: "abs",
  legs: "quads"
};

// v5.5：胸上/中束、背阔/菱形肌的局部蒙版（由 v5.3 的整块胸/背蒙版按解剖分区羽化派生；
// 底图仍复用 relief-chest / relief-back，蒙版独立，避免“细分为胸上束却亮整块胸”）。
const V52_LOCAL_MASKS = {
  "chest-upper": "local-chest-upper.png",
  "chest-mid": "local-chest-mid.png",
  "back-lats": "local-back-lats.png",
  "back-rhomboids": "local-back-rhomboids.png"
};

function reliefSrcForMuscle(id) {
  const key = V52_LOCAL_RELIEFS[id] ? id : V52_LOCAL_FALLBACK[id];
  const file = V52_LOCAL_RELIEFS[key];
  return file ? V52_ART_BASE + file : "";
}

// 前景图（可选）：由后处理以纯黑底 / 白色目标肌群生成，供 CSS mask 叠主题色。
function reliefMaskForMuscle(id) {
  if (V52_LOCAL_MASKS[id]) return V52_ART_BASE + "masks/" + V52_LOCAL_MASKS[id];
  const key = V52_LOCAL_RELIEFS[id] ? id : V52_LOCAL_FALLBACK[id];
  if (!key || !V52_LOCAL_RELIEFS[key]) return "";
  return V52_ART_BASE + "masks/local-" + key + ".png";
}

// ============================================================
// v5.4：Canvas 合成高亮（不依赖 CSS mask，Android WebView 也一定显示）
// 真机 v5.3 周图/highlight 只剩灰阶：部分 Android WebView 不渲染
// mask-image + mix-blend-mode 的组合。这里保留 CSS mask 作为桌面回退，
// 同时用 Canvas 把「底图 + 21 张 alpha 蒙版 + 主题色」画成一张覆盖层；
// Canvas 成功覆盖后给 stage 加 .stage-canvas-ready，隐藏 CSS 叠层（不双染）。
// 只用 Canvas 绘制，不读取像素（file:// 图片即使 taint 也可画）。
// ============================================================
let __hlPaintQueued = false;
let __hlGeneration = 0;
let __hlResizeTimer = null;
const __hlMaskCache = new Map();

function __hlMaskUrls(stage) {
  let spans = stage.querySelectorAll(".atlas-tint"), prop = "--atlas-mask";
  if (!spans.length && stage.classList.contains("relief-stage")) {
    spans = stage.querySelectorAll(".review-relief-tint");
    prop = "--relief-mask";
  } else if (!spans.length) {
    spans = stage.querySelectorAll(".ex-map-tint");
    prop = "--ex-map-mask";
  }
  const urls = [];
  spans.forEach(span => {
    const value = span.style.getPropertyValue(prop).trim();
    const m = value.match(/url\(\s*(['"]?)(.*?)\1\s*\)/);
    if (m && m[2] && urls.indexOf(m[2]) < 0) urls.push(m[2]);
  });
  return urls;
}

function __hlLoadMask(src) {
  if (__hlMaskCache.has(src)) return __hlMaskCache.get(src);
  const pending = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("highlight mask failed: " + src));
    img.src = src;
  });
  __hlMaskCache.set(src, pending);
  pending.catch(() => { if (__hlMaskCache.get(src) === pending) __hlMaskCache.delete(src); });
  return pending;
}

function __hlDraw(stage, base, masks) {
  const cssW = stage.clientWidth || stage.offsetWidth;
  const cssH = stage.clientHeight || stage.offsetHeight;
  if (!cssW || !cssH) return false;
  const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2.5);
  const w = Math.max(1, Math.round(cssW * dpr));
  const h = Math.max(1, Math.round(cssH * dpr));
  const canvas = document.createElement("canvas");
  canvas.className = "highlight-canvas";
  canvas.setAttribute("aria-hidden", "true");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext && canvas.getContext("2d");
  if (!ctx || typeof ctx.drawImage !== "function") return false;
  ctx.imageSmoothingEnabled = true;
  if ("imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";

  // 与 CSS 的 object-fit: cover 同裁切：当前图与容器比例一致，仍保留通用逻辑。
  const iw = base.naturalWidth || base.width, ih = base.naturalHeight || base.height;
  if (!iw || !ih) return false;
  const scale = Math.max(w / iw, h / ih);
  const cw = w / scale, ch = h / scale;
  const sx = (iw - cw) / 2, sy = (ih - ch) / 2;
  ctx.drawImage(base, sx, sy, cw, ch, 0, 0, w, h);

  const accent = (getComputedStyle(document.documentElement).getPropertyValue("--accent") || "#075548").trim() || "#075548";
  const layer = document.createElement("canvas");
  layer.width = w;
  layer.height = h;
  const lctx = layer.getContext && layer.getContext("2d");
  if (!lctx || typeof lctx.drawImage !== "function") return false;
  let colorBlend = false;
  try {
    lctx.save();
    lctx.globalCompositeOperation = "color";
    colorBlend = lctx.globalCompositeOperation === "color";
    lctx.restore();
  } catch (e) { colorBlend = false; }

  for (let i = 0; i < masks.length; i++) {
    const mask = masks[i];
    const miw = mask.naturalWidth || mask.width, mih = mask.naturalHeight || mask.height;
    if (!miw || !mih) continue;
    // 蒙版与底图同坐标；按各自自然尺寸映射同一裁切框，避免比例不一致时偏心。
    const msx = sx / iw * miw, msy = sy / ih * mih, mcw = cw / iw * miw, mch = ch / ih * mih;
    lctx.save();
    lctx.globalAlpha = 1;
    lctx.globalCompositeOperation = "source-over";
    lctx.clearRect(0, 0, w, h);
    lctx.fillStyle = accent;
    lctx.fillRect(0, 0, w, h);
    lctx.globalCompositeOperation = "destination-in";
    lctx.drawImage(mask, msx, msy, mcw, mch, 0, 0, w, h);
    lctx.restore();

    ctx.save();
    if (colorBlend) {
      // 与 CSS 版同配方：color .773 保肌纹体积 + normal .2 保低饱和主题可辨。
      ctx.globalCompositeOperation = "color";
      ctx.globalAlpha = 0.773;
      ctx.drawImage(layer, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.2;
      ctx.drawImage(layer, 0, 0);
    } else {
      // 极老 WebView 无 Canvas blend：退化为直接主题色半透明叠层，仍然可见。
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.46;
      ctx.drawImage(layer, 0, 0);
    }
    ctx.restore();
  }
  stage.querySelectorAll("canvas.highlight-canvas").forEach(c => c.remove());
  stage.appendChild(canvas);
  stage.classList.add("stage-canvas-ready");
  return true;
}

function __hlQueueStage(stage) {
  if (!stage || !stage.isConnected || stage.classList.contains("stage-canvas-ready") || stage.__hlPending) return;
  const base = stage.querySelector("img");
  if (!base) return;
  if (!base.complete || !base.naturalWidth) {
    if (!base.__hlWatching) {
      base.__hlWatching = true;
      const kick = () => { base.__hlWatching = false; __hlQueuePaint(); };
      base.addEventListener("load", kick, { once: true });
      base.addEventListener("error", () => { base.__hlWatching = false; }, { once: true });
    }
    return;
  }
  if (!stage.offsetWidth || !stage.offsetHeight) return; // 折叠在 <details> 里；open 后再画
  const urls = __hlMaskUrls(stage);
  if (!urls.length) return;
  const gen = __hlGeneration;
  stage.__hlPending = true;
  Promise.all(urls.map(__hlLoadMask)).then(list => {
    stage.__hlPending = false;
    if (gen !== __hlGeneration || !stage.isConnected || stage.classList.contains("stage-canvas-ready")) return;
    try { __hlDraw(stage, base, list); } catch (e) { /* 画布失败时保留 CSS mask 回退 */ }
  }).catch(() => { stage.__hlPending = false; });
}

function paintHighlightSurfaces(root) {
  const scope = root || document;
  scope.querySelectorAll(".atlas-stage, .review-relief-v52 .relief-stage, .ex-map-stage, .ex-thumb, .day-muscle-stage").forEach(__hlQueueStage);
}

function __hlQueuePaint() {
  if (__hlPaintQueued) return;
  __hlPaintQueued = true;
  const run = () => { __hlPaintQueued = false; paintHighlightSurfaces(document); };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(run);
  else setTimeout(run, 16);
}

// 主题切换时重画（由 settings.js applyAppTheme 末尾调用）。
function repaintHighlightSurfaces() {
  __hlGeneration++;
  document.querySelectorAll(".stage-canvas-ready").forEach(stage => {
    stage.classList.remove("stage-canvas-ready");
    stage.querySelectorAll("canvas.highlight-canvas").forEach(c => c.remove());
    stage.__hlPending = false;
  });
  __hlQueuePaint();
}

if (typeof MutationObserver === "function") {
  const startHighlightObserver = () => {
    if (!document.body) return;
    // childList：路由/日历/映射内容重绘； open：展开全身浮雕示意后在画布上重画。
    new MutationObserver(() => __hlQueuePaint()).observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ["open"]
    });
    __hlQueuePaint();
    if (typeof window.addEventListener === "function") {
      window.addEventListener("resize", () => {
        clearTimeout(__hlResizeTimer);
        __hlResizeTimer = setTimeout(() => {
          if (document.querySelector(".stage-canvas-ready")) repaintHighlightSurfaces();
          else __hlQueuePaint();
        }, 180);
      });
    }
  };
  if (document.body) startHighlightObserver();
  else document.addEventListener("DOMContentLoaded", startHighlightObserver, { once: true });
}
