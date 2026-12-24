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
  "biceps-long": "biceps",
  "biceps-short": "biceps",
  "triceps-long": "triceps",
  "triceps-lateral": "triceps",
  "triceps-medial": "triceps",
  core: "abs",
  legs: "quads"
};

function reliefSrcForMuscle(id) {
  const key = V52_LOCAL_RELIEFS[id] ? id : V52_LOCAL_FALLBACK[id];
  const file = V52_LOCAL_RELIEFS[key];
  return file ? V52_ART_BASE + file : "";
}

// 前景图（可选）：由后处理以纯黑底 / 白色目标肌群生成，供 CSS mask 叠主题色。
function reliefMaskForMuscle(id) {
  const key = V52_LOCAL_RELIEFS[id] ? id : V52_LOCAL_FALLBACK[id];
  if (!key || !V52_LOCAL_RELIEFS[key]) return "";
  return V52_ART_BASE + "masks/local-" + key + ".png";
}
