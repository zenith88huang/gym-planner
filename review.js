// 复盘：按原始训练场次读取，主目标与协同组数分别归集。
const REVIEW_MUSCLES = {
  chest:             { name: "胸" },
  "chest-upper":     { name: "胸上束", parent: "chest", goal: [4, 6] },
  "chest-mid":       { name: "胸中束", parent: "chest", goal: [8, 10] },
  back:              { name: "背" },
  "back-lats":       { name: "背阔肌", parent: "back", goal: [8, 10] },
  "back-rhomboids":  { name: "菱形肌", parent: "back", goal: [4, 6] },
  "back-traps":      { name: "斜方肌", parent: "back" },
  "back-erectors":   { name: "竖脊肌", parent: "back" },
  deltoid:           { name: "三角肌" },
  "deltoid-front":   { name: "肩前束", parent: "deltoid" },
  "deltoid-side":    { name: "肩中束", parent: "deltoid", goal: [12, 16] },
  "deltoid-rear":    { name: "肩后束", parent: "deltoid", goal: [10, 12] },
  biceps:            { name: "肱二头肌", goal: [8, 10] },
  "biceps-long":     { name: "肱二头肌长头", parent: "biceps" },
  "biceps-short":    { name: "肱二头肌短头", parent: "biceps" },
  triceps:           { name: "肱三头肌", goal: [6, 8] },
  "triceps-long":    { name: "肱三头肌长头", parent: "triceps" },
  "triceps-lateral": { name: "肱三头肌外侧头", parent: "triceps" },
  "triceps-medial":  { name: "肱三头肌内侧头", parent: "triceps" },
  core:              { name: "腹部" },
  abs:               { name: "腹直肌", parent: "core", goal: [10, 12] },
  legs:              { name: "腿部" },
  quads:             { name: "股四头肌", parent: "legs", goal: [6, 8] },
  hamstrings:        { name: "腘绳肌", parent: "legs", goal: [6, 8] },
  calves:            { name: "小腿", parent: "legs", goal: [4, 6] }
};

// v5.5：按个人训练习惯的精细归属。主练 + 协同都可预设；未列出的动作仍回退到部位。
// 兼容旧格式：值是字符串时视为只有主练；对象格式为 { primary: [], secondary: [] }。
const REVIEW_PRESET_MAPPING = {
  // 胸：上斜只算胸上束；平板/器械算胸中束；推胸都带肩前束 + 肱三头肌协同。
  "胸/杠铃平板卧推": { primary: ["chest-mid"], secondary: ["deltoid-front", "triceps"] },
  "胸/哑铃上斜卧推": { primary: ["chest-upper"], secondary: ["deltoid-front", "triceps"] },
  "胸/器械平板卧推": { primary: ["chest-mid"], secondary: ["deltoid-front", "triceps"] },
  "胸/上斜杠铃卧推": { primary: ["chest-upper"], secondary: ["deltoid-front", "triceps"] },
  "胸/上斜器械卧推": { primary: ["chest-upper"], secondary: ["deltoid-front", "triceps"] },
  "胸/哑铃平板卧推": { primary: ["chest-mid"], secondary: ["deltoid-front", "triceps"] },
  "胸/器械夹胸": { primary: ["chest-mid"], secondary: ["deltoid-front"] },
  "胸/哑铃飞鸟": { primary: ["chest-mid"], secondary: ["deltoid-front"] },
  // 背：高位下拉/直臂类走背阔肌；水平划船带菱形肌/肩后束/肱二头肌；开肘划船以菱形肌为主。
  "背/对握高位下拉": { primary: ["back-lats"], secondary: ["biceps"] },
  "背/单臂器械高位下拉": { primary: ["back-lats"], secondary: ["biceps"] },
  "背/直臂下压": { primary: ["back-lats"], secondary: ["triceps-long"] },
  "背/单手器械划船": { primary: ["back-lats"], secondary: ["back-rhomboids", "deltoid-rear", "biceps"] },
  "背/开肘器械划船": { primary: ["back-rhomboids"], secondary: ["deltoid-rear", "back-traps", "biceps"] },
  "背/器械下压": { primary: ["back-lats"], secondary: ["triceps-long"] },
  "背/高位下拉": { primary: ["back-lats"], secondary: ["biceps"] },
  "背/杠铃划船": { primary: ["back-rhomboids"], secondary: ["back-lats", "deltoid-rear", "biceps"] },
  // 肩
  "肩/器械侧平举": { primary: ["deltoid-side"], secondary: [] },
  "肩/器械侧平举（抓手版）": { primary: ["deltoid-side"], secondary: [] },
  "肩/单臂龙门架Y举": { primary: ["deltoid-side"], secondary: ["back-traps"] },
  "肩/单臂龙门架 Y 举": { primary: ["deltoid-side"], secondary: ["back-traps"] },
  "肩/单臂绳索侧平举": { primary: ["deltoid-side"], secondary: [] },
  "肩/器械坐姿推举": { primary: ["deltoid-front"], secondary: ["deltoid-side", "triceps"] },
  "肩/Y举": { primary: ["deltoid-side"], secondary: ["back-traps"] },
  "肩/器械反向飞鸟": { primary: ["deltoid-rear"], secondary: ["back-rhomboids", "back-traps"] },
  "肩/反向飞鸟": { primary: ["deltoid-rear"], secondary: ["back-rhomboids", "back-traps"] },
  "肩/绳索面拉": { primary: ["deltoid-rear"], secondary: ["back-rhomboids", "back-traps"] },
  "肩/面拉": { primary: ["deltoid-rear"], secondary: ["back-rhomboids", "back-traps"] },
  // 肱二 / 肱三：主练用整块目标肌群，避开只记头级而丢失周目标统计。
  "肱二/坐姿绳索弯举": { primary: ["biceps"], secondary: [] },
  "肱二/锤式弯举": { primary: ["biceps"], secondary: [] },
  "肱二/蜘蛛弯举": { primary: ["biceps"], secondary: [] },
  "肱二/器械弯举": { primary: ["biceps"], secondary: [] },
  "肱三/仰卧杠铃臂屈伸": { primary: ["triceps"], secondary: [] },
  "肱三/绳索下压": { primary: ["triceps"], secondary: [] },
  "肱三/单臂臂屈伸": { primary: ["triceps"], secondary: [] },
  // 腹 / 腿
  "腹/器械卷腹": { primary: ["abs"], secondary: [] },
  "腹/绳索卷腹": { primary: ["abs"], secondary: [] },
  "腹/反向卷腹": { primary: ["abs"], secondary: [] },
  "腹/悬垂举腿": { primary: ["abs"], secondary: [] },
  "腿/颈前深蹲": { primary: ["quads"], secondary: ["back-erectors"] },
  "腿/保加利亚分腿蹲": { primary: ["quads"], secondary: ["hamstrings"] },
  "腿/腿举": { primary: ["quads"], secondary: ["hamstrings"] },
  "腿/器械腿举": { primary: ["quads"], secondary: ["hamstrings"] },
  "腿/单腿硬拉": { primary: ["hamstrings"], secondary: ["back-erectors"] },
  "腿/罗马尼亚硬拉": { primary: ["hamstrings"], secondary: ["back-erectors"] },
  "腿/站姿提踵": { primary: ["calves"], secondary: [] },
  "腿/坐姿提踵": { primary: ["calves"], secondary: [] }
};
const REVIEW_BROAD_MAPPING = {
  胸: "chest-mid", 背: "back-lats", 肩: "deltoid", 肱二: "biceps", 肱三: "triceps", 腹: "core", 腿: "legs"
};

function reviewMuscle(id) {
  if (Object.prototype.hasOwnProperty.call(REVIEW_MUSCLES, id)) return REVIEW_MUSCLES[id];
  const name = (state.ui.reviewCustomMuscles || {})[id];
  return typeof name === "string" && name ? { name } : null;
}

function reviewMuscleKeys() {
  return [...new Set([...Object.keys(REVIEW_MUSCLES), ...Object.keys(state.ui.reviewCustomMuscles || {})])]
    .filter(reviewHasMuscle);
}

function reviewHasMuscle(id) {
  return !!reviewMuscle(id);
}

function reviewGoalIds() {
  const order = Array.isArray(state.ui.reviewGoalOrder) ? state.ui.reviewGoalOrder : [];
  return [...new Set([...order, ...reviewMuscleKeys()])].filter(reviewGoal);
}

function reviewMuscleIds(ids) {
  return Array.isArray(ids) ? [...new Set(ids.filter(reviewHasMuscle))] : [];
}

// 同一肌群及其父/子不并选：主练/协同都按叶级计数，宽分类只作原始归属保留。
function reviewMuscleRelated(a, b) {
  if (a === b) return true;
  for (let cur = a; cur; cur = (reviewMuscle(cur) || {}).parent) if (cur === b) return true;
  for (let cur = b; cur; cur = (reviewMuscle(cur) || {}).parent) if (cur === a) return true;
  return false;
}

function reviewIsAncestor(ancestor, id) {
  for (let cur = (reviewMuscle(id) || {}).parent; cur; cur = (reviewMuscle(cur) || {}).parent) {
    if (cur === ancestor) return true;
  }
  return false;
}

// 旧自定义映射可能同时存了父级和子级；保留更细的叶级，去掉被包含的父级和与主练冲突的协同。
function reviewCleanMapping(ids) {
  const list = reviewMuscleIds(ids);
  return list.filter(id => !list.some(other => other !== id && reviewIsAncestor(id, other)));
}

function reviewExerciseMapping(entry) {
  const mappings = state.ui.reviewMappings || {};
  // A38：同名 = 同一动作。新映射按名称存；旧的按 exerciseId 存的映射仍可读（迁移）。
  const nameKey = exerciseNameKey(entry.name);
  const legacyId = entry.exerciseId || entry.id;
  const custom = (nameKey && Object.prototype.hasOwnProperty.call(mappings, nameKey) && mappings[nameKey]) ||
    (legacyId && Object.prototype.hasOwnProperty.call(mappings, legacyId) && mappings[legacyId]);
  if (custom) {
    const primary = reviewCleanMapping(custom.primary);
    const secondary = reviewCleanMapping(custom.secondary).filter(id => !primary.some(other => reviewMuscleRelated(id, other)));
    return { primary, secondary, source: "自定义" };
  }
  const preset = REVIEW_PRESET_MAPPING[entry.part + "/" + entry.name];
  let presetPrimary = [], presetSecondary = [];
  if (typeof preset === "string") presetPrimary = [preset];
  else if (preset && typeof preset === "object") {
    presetPrimary = reviewMuscleIds(preset.primary);
    presetSecondary = reviewMuscleIds(preset.secondary);
  }
  if (presetPrimary.length || presetSecondary.length) {
    const primary = reviewCleanMapping(presetPrimary);
    const secondary = reviewCleanMapping(presetSecondary).filter(id => !primary.some(other => reviewMuscleRelated(id, other)));
    return { primary, secondary, source: "预设" };
  }
  const broad = REVIEW_BROAD_MAPPING[entry.part];
  return { primary: reviewMuscleIds([broad]), secondary: [], source: broad ? "原记录部位" : "未归属" };
}

function reviewWeekDate(value, offset = 0) {
  const monday = weekMondayOf(value ? parseDateStr(value) : new Date());
  monday.setDate(monday.getDate() + offset);
  return dateStrOf(monday);
}

function reviewGoal(id) {
  if (!reviewHasMuscle(id)) return null;
  const custom = (state.ui.reviewGoals || {})[id];
  if (custom === null) return null;
  return Array.isArray(custom) && custom.length === 2 && custom.every(n => Number.isInteger(n) && n > 0 && n <= 999) && custom[0] <= custom[1]
    ? custom : reviewMuscle(id).goal || null;
}

function reviewWeekStats(value) {
  const start = reviewWeekDate(value);
  const end = reviewWeekDate(start, 6);
  const muscles = Object.fromEntries(reviewMuscleKeys().map(id => [id, { direct: 0, assisted: 0, sources: [] }]));
  let unattributed = 0;
  let noGoal = 0;
  for (const log of state.logs || []) {
    const date = logDate(log);
    if (date < start || date > end) continue;
    for (const entry of log.entries || []) {
      const sets = (entry.sets || []).filter(set => setDone(set) && !set.skipped && (setTotalReps(set) > 0 || set.seconds > 0)).length;
      if (!sets) continue;
      const mapping = reviewExerciseMapping(entry);
      // 只统计叶级本身；父级不再把子项再累加一次（避免 肩中束 11 + 三角肌 11 / 腹直肌 6 + 腹部 6）。
      // 细分为旧宽分类的动作会直接记到父级，仍保留其原始归属。
      const main = new Set(mapping.primary);
      const support = new Set(mapping.secondary);
      if (!main.size) unattributed += sets;
      else if (![...main].some(reviewGoal)) noGoal += sets;
      for (const id of main) {
        muscles[id].direct += sets;
        muscles[id].sources.push({ logId: log.id, exerciseId: entry.exerciseId, date, name: entry.name, sets, assisted: false, origin: mapping.source });
      }
      for (const id of support) {
        if (main.has(id)) continue;
        muscles[id].assisted += sets;
        muscles[id].sources.push({ logId: log.id, exerciseId: entry.exerciseId, date, name: entry.name, sets, assisted: true, origin: mapping.source });
      }
    }
  }
  return { start, end, muscles, unattributed, noGoal };
}

function reviewWeekCoverage(summary) {
  const active = Object.keys(summary.muscles).filter(id => summary.muscles[id].direct);
  if (!active.length) return '<p class="review-note">本周暂无肌群记录</p>';
  return '<section class="review-cover" aria-label="本周训练覆盖">' + atlasPairHTML(active) + '</section>';
}

function reviewMuscleLabel(id) {
  return esc(reviewMuscle(id).name);
}

function reviewProgress(id, counts) {
  const goal = reviewGoal(id);
  const target = goal ? (goal[0] === goal[1] ? goal[0] : goal.join("–")) + " 组" : "未设目标";
  const targetText = goal ? "目标 " + target : target;
  const fill = goal ? Math.min(100, Math.round(counts.direct / goal[1] * 100)) : 0;
  return '<span class="review-progress-value"><strong>' + counts.direct + '</strong> 组 <small>· ' +
    targetText + '</small></span>' + (goal ? '<span class="review-progress-track" aria-hidden="true" style="--progress:' + fill +
    '%;--threshold:' + Math.round(goal[0] / goal[1] * 100) + '%"></span>' : '');
}

function reviewBodyDataHTML(summary) {
  const goalIds = reviewGoalIds();
  const otherIds = reviewMuscleKeys().filter(id => !reviewGoal(id) && summary.muscles[id].direct);
  const stages = [
    ["训练目标", goalIds],
    ["其他肌群", otherIds]
  ].filter(([, ids]) => ids.length);
  return stages.map(([heading, ids]) => '<section class="glass review-section">' +
      (heading === "训练目标"
        ? '<h2 class="review-goal-heading"><span>训练目标</span><button type="button" class="review-goal-manage" id="manageReviewGoals" aria-label="管理周目标" title="管理周目标">' + ICONS.wrench + '</button></h2>'
        : '<h2>' + heading + '</h2>') +
      ids.map(id => '<button type="button" class="review-row" data-review-muscle="' + id + '"><strong>' +
        reviewMuscleLabel(id) + '</strong><span>' + reviewProgress(id, summary.muscles[id]) + '</span><span aria-hidden="true">›</span></button>').join("") +
      '</section>').join("") +
      (summary.unattributed ? '<p class="review-note">' + summary.unattributed + ' 组未指定主练肌群</p>' : '') +
      (summary.noGoal ? '<p class="review-note">' + summary.noGoal + ' 组的主练肌群未设周目标</p>' : '');
}

function renderReview(root, params = {}) {
  const scr = el('<div class="screen review-screen"></div>');
  scr.innerHTML = '<div class="topbar"><span class="review-bar-side"></span><div class="title">复盘</div>' +
    '<span class="review-bar-side"></span></div>' +
    '<div class="card-list review-body"><div class="review-switch" role="group" aria-label="复盘视图">' +
    '<button type="button" data-review-mode="week">周目标</button>' +
    '<button type="button" data-review-mode="stats">统计</button>' +
    '</div><div id="reviewPanel"></div></div>' + tabBarHTML("review");
  const panel = scr.querySelector("#reviewPanel");
  let week = reviewWeekDate(params.week);
  let mode = params.mode || "week";
  function paint() {
    params.week = week;
    params.mode = mode;
    scr.querySelectorAll("[data-review-mode]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.reviewMode === mode)));
    if (mode === "stats") {
      panel.innerHTML = '<section id="statsBody" aria-label="训练统计">' + statsBodyHTML() + '</section>';
      return;
    }
    const summary = reviewWeekStats(week);
    panel.innerHTML = '<div class="review-week" aria-label="周范围"><button type="button" class="mini-btn" data-review-week="-7" aria-label="上一周">‹</button>' +
      '<strong>' + fmtDateShort(summary.start) + ' – ' + fmtDateShort(summary.end) + '</strong>' +
      '<button type="button" class="mini-btn" data-review-week="7" aria-label="下一周"' + (week >= reviewWeekDate() ? ' disabled' : '') + '>›</button></div>' +
      reviewBodyDataHTML(summary);
  }
  scr.addEventListener("click", event => {
    if (event.target.closest("#manageReviewGoals")) { navigate("reviewGoals", { week }); return; }
    const button = event.target.closest("[data-review-mode], [data-review-week], [data-review-muscle], [data-review-mapping]");
    if (!button) return;
    if (button.dataset.reviewMode && mode !== button.dataset.reviewMode) {
      mode = button.dataset.reviewMode;
      paint();
      atlasFeedback(panel, "panel-in");
    } else if (button.dataset.reviewWeek) {
      const direction = Number(button.dataset.reviewWeek);
      week = reviewWeekDate(week, direction);
      paint();
      atlasFeedback(panel, direction > 0 ? "panel-next" : "panel-prev");
    }
    else if (button.dataset.reviewMuscle) navigate("muscle", { id: button.dataset.reviewMuscle, week });
    else if (button.dataset.reviewMapping) navigate("muscleMapping", { id: button.dataset.reviewMapping });
  });
  paint();
  bindTabBar(scr);
  root.appendChild(scr);
  return scr;
}

function reviewDetailImage(id) {
  const src = reliefSrcForMuscle(id);
  if (!src) return "";
  const mask = reliefMaskForMuscle(id);
  const label = reviewMuscle(id) ? reviewMuscle(id).name : "";
  // 底图是中性灰阶浮雕；主题色只叠在（后处理生成的）局部蒙版上，换主题即换高亮。
  return '<figure class="review-relief review-relief-v52" data-relief="' + esc(id) + '">' +
    '<div class="relief-stage"><img class="review-relief-img" src="' + esc(src) + '" alt="' + esc(label) + '局部拟真浮雕" loading="lazy">' +
    (mask ? '<span class="review-relief-tint" style="--relief-mask:url(\'' + mask + '\')" aria-hidden="true"></span>' +
      '<span class="review-relief-tint review-relief-tint-soft" style="--relief-mask:url(\'' + mask + '\')" aria-hidden="true"></span>' : "") +
    '</div><figcaption>' + esc(label) + ' · 局部形态</figcaption></figure>';
}

function renderMuscle(root, params = {}) {
  const id = reviewHasMuscle(params.id) ? params.id : "deltoid";
  const muscle = reviewMuscle(id);
  const summary = reviewWeekStats(params.week);
  const counts = summary.muscles[id];
  const goal = reviewGoal(id);
  const family = muscle.parent || id;
  const siblings = reviewMuscleKeys().filter(key => reviewMuscle(key).parent === family);
  const scr = el('<div class="screen review-screen"></div>');
  const sources = counts.sources.slice().sort((a, b) => b.date.localeCompare(a.date));
  scr.innerHTML = '<div class="topbar"><button type="button" class="icon-btn" id="reviewBack" aria-label="返回">' + ICONS.back + '</button>' +
    '<div class="title">' + reviewMuscleLabel(id) + '<div class="subtitle">' + fmtDateShort(summary.start) + ' – ' + fmtDateShort(summary.end) +
    '</div></div><span class="review-bar-side"></span></div><div class="card-list review-body">' +
    (siblings.length ? '<div class="review-switch review-muscle-tabs" role="group" aria-label="细分部位">' + [family, ...siblings].map(key =>
      '<button type="button" data-review-muscle="' + key + '" aria-pressed="' + (key === id) + '">' + reviewMuscleLabel(key) + '</button>').join("") + '</div>' : '') +
    reviewDetailImage(id) + '<section class="glass review-section"><h2>本周组数</h2>' + reviewProgress(id, counts) +
    '<p class="review-note">协同 ' + counts.assisted + ' 组，单独统计。</p>' +
    '<details class="review-goal-edit"><summary>' + (goal ? '调整目标' : '设置目标') + '</summary><form id="reviewGoalForm">' +
    '<p class="review-note">目标区间适用于各周，已记录的组数保持原值。</p>' +
    '<label>最少组数<input name="lower" type="number" inputmode="numeric" required min="1" max="999" value="' + (goal ? goal[0] : "") + '"></label>' +
    '<label>最多组数<input name="upper" type="number" inputmode="numeric" required min="1" max="999" value="' + (goal ? goal[1] : "") + '"></label>' +
    '<button type="submit" class="mini-btn">保存</button><output id="reviewGoalError" role="status"></output></form></details></section>' +
    '<section class="glass review-section"><h2>组数来源</h2>' + (sources.length ? sources.map(source =>
      '<button type="button" class="review-row" data-review-date="' + esc(source.date) + '"><strong>' + esc(source.name) +
      '</strong><span>' + fmtDateShort(source.date) + ' · ' + source.sets + ' 组<small>' + (source.assisted ? '协同' : source.origin) +
      '</small></span><span aria-hidden="true">›</span></button>').join("") : '<p class="review-note">暂无归属到这个部位的记录。</p>') +
    '</section></div>';
  scr.querySelector("#reviewBack").addEventListener("click", back);
  scr.addEventListener("click", event => {
    const muscleButton = event.target.closest("[data-review-muscle]");
    const sourceButton = event.target.closest("[data-review-date]");
    if (muscleButton && muscleButton.dataset.reviewMuscle !== id) navigate("muscle", { id: muscleButton.dataset.reviewMuscle, week: summary.start }, { replace: true });
    if (sourceButton) navigate("day", { date: sourceButton.dataset.reviewDate }, { motion: "detail" });
  });
  scr.querySelector("#reviewGoalForm").addEventListener("submit", event => {
    event.preventDefault();
    const lower = Number(event.currentTarget.elements.lower.value);
    const upper = Number(event.currentTarget.elements.upper.value);
    if (!Number.isInteger(lower) || !Number.isInteger(upper) || lower < 1 || upper > 999 || lower > upper) {
      scr.querySelector("#reviewGoalError").textContent = "请输入有效的组数区间。";
      return;
    }
    state.ui.reviewGoals = { ...state.ui.reviewGoals, [id]: [lower, upper] };
    saveState();
    navigate("muscle", params, { replace: true });
  });
  root.appendChild(scr);
  return scr;
}

// v5.3：周目标页按首页年鉴语言升级（Codex B 方案：题字 + 横线 + 衬线区间 + 刻度 + 整理模式）。
// 交互 hook 保持：#reviewBack、[data-goal]/[data-edit]/[data-move]/[data-remove]、
// #reviewAddGoal（muscle/name/lower/upper/output）、#resetGoalList、#reviewGoalForm（详情页）。
function renderReviewGoals(root, params = {}) {
  const ids = reviewGoalIds(), remaining = reviewMuscleKeys().filter(id => !reviewGoal(id));
  const limit = Math.ceil(Math.max(16, ...ids.map(id => reviewGoal(id)[1])) / 4) * 4;
  const scr = el(`<div id="reviewGoals" class="screen review-screen">
    <header><button id="reviewBack" aria-label="返回">${ICONS.back}复盘</button><button id="organize" aria-pressed="${!!params.organize}">${params.organize ? '完成' : '整理'}</button></header>
    <div class="card-list folio">
    <div class="mast"><h1>管理周目标</h1><button id="jumpAdd">＋ 添加目标</button></div>
    <div class="key ${limit >= 100 ? 'large' : ''}"><span>肌群 · ${ids.length}</span><div class="scale">${[0, 1, 2, 3, 4].map(n => '<span>' + n * limit / 4 + '</span>').join('')}</div><span>每周组数</span></div>
    ${ids.map((id, i) => {
      const [a, b] = reviewGoal(id);
      return `<div class="goal-management-row" data-goal="${esc(id)}">
      <button type="button" data-edit><strong>${reviewMuscleLabel(id)}</strong>
      <span class="rail" aria-hidden="true"><i style="left:${100 * a / limit}%;width:${100 * (b - a) / limit}%"></i></span>
      <span class="interval ${b > 99 ? 'wide' : ''}">${a}–${b}<small>组</small></span></button>
      <div class="tools" ${params.organize ? '' : 'hidden'}><button data-move="-1" aria-label="上移" ${i ? '' : 'disabled'}>↑</button>
      <button data-move="1" aria-label="下移" ${i < ids.length - 1 ? '' : 'disabled'}>↓</button><button data-remove>停止追踪</button></div></div>`;
    }).join('') || '<p>暂无追踪肌群</p>'}
    <form id="reviewAddGoal"><h2>添加目标</h2>
    <label>肌群<select name="muscle"><option value="">自定义肌群</option>${remaining.map(id => '<option value="' + esc(id) + '">' + reviewMuscleLabel(id) + '</option>').join("")}</select></label>
    <label>自定义名称<input name="name" maxlength="24" placeholder="输入肌群名称"></label>
    <div class="bounds">${atlasBounds()}</div>
    <output role="status"></output><button type="submit">添加</button></form>
    <button id="resetGoalList">恢复预设</button></div></div>`);
  const paper = scr.querySelector('.folio');
  scr.querySelector('#organize').onclick = e => {
    params = { ...params, organize: !params.organize };
    e.currentTarget.textContent = params.organize ? '完成' : '整理';
    e.currentTarget.setAttribute('aria-pressed', String(params.organize));
    scr.querySelectorAll('.tools').forEach(t => { t.hidden = !params.organize; });
  };
  const add = scr.querySelector('#reviewAddGoal');
  scr.querySelector('#jumpAdd').onclick = () => {
    add.scrollIntoView({ block: 'start' });
    add.elements.muscle.focus({ preventScroll: true });
  };
  add.elements.muscle.onchange = () => { add.elements.name.parentElement.hidden = !!add.elements.muscle.value; };
  requestAnimationFrame(() => { paper.scrollTop = params.pos || 0; });

  const repaint = () => {
    saveState();
    navigate("reviewGoals", { ...params, pos: paper.scrollTop }, { replace: true });
  };
  scr.querySelector("#reviewBack").addEventListener("click", back);
  scr.querySelectorAll("[data-goal]").forEach(row => {
    const id = row.dataset.goal;
    row.querySelector("[data-edit]").addEventListener("click", () => navigate("muscle", { id, week: params.week }));
    row.querySelector("[data-remove]").addEventListener("click", () => {
      state.ui.reviewGoals = { ...state.ui.reviewGoals, [id]: null };
      repaint();
    });
    row.querySelectorAll("[data-move]").forEach(button => button.addEventListener("click", () => {
      const index = ids.indexOf(id);
      const position = index + Number(button.dataset.move);
      [ids[index], ids[position]] = [ids[position], ids[index]];
      state.ui.reviewGoalOrder = ids;
      repaint();
    }));
  });
  scr.querySelector("#reviewAddGoal").addEventListener("submit", event => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = form.elements.name.value.trim();
    const lower = Number(form.elements.lower.value);
    const upper = Number(form.elements.upper.value);
    let id = form.elements.muscle.value;
    if (lower > upper || (!id && (!name || reviewMuscleKeys().some(key => reviewMuscle(key).name === name)))) {
      form.querySelector("output").textContent = "请填写有效的组数区间和不重复的肌群名称。";
      return;
    }
    if (!id) {
      id = "custom-" + uid();
      state.ui.reviewCustomMuscles = { ...state.ui.reviewCustomMuscles, [id]: name };
    }
    state.ui.reviewGoals = { ...state.ui.reviewGoals, [id]: [lower, upper] };
    state.ui.reviewGoalOrder = [...ids, id];
    repaint();
  });
  scr.querySelector("#resetGoalList").addEventListener("click", () => openConfirmSheet({
    title: "恢复预设周目标",
    desc: "恢复预设区间与顺序；自定义肌群与历史归属保留。",
    okText: "恢复预设",
    onOk: () => {
      state.ui.reviewGoals = {};
      state.ui.reviewGoalOrder = [];
      repaint();
    }
  }));
  root.appendChild(scr);
  return scr;
}

function atlasBounds() {
  return ['lower', 'upper'].map((key, i) => '<label>' + (i ? '最多' : '最少') + '组数<input type="number" required inputmode="numeric" min="1" max="999" name="' + key + '"></label>').join("");
}

function renderMuscleMapping(root, params = {}) {
  const ex = findExercise(params.id);
  const scr = el('<div class="screen review-screen"></div>');
  scr.innerHTML = '<div class="topbar"><button type="button" class="icon-btn" id="reviewBack" aria-label="返回">' + ICONS.back +
    '</button><div class="title">肌群归属' + (ex ? '<div class="subtitle">' + esc(ex.name) + '</div>' : '') +
    '</div><span class="review-bar-side"></span></div><div class="card-list review-body"><div id="reviewMapping"></div></div>';
  scr.querySelector("#reviewBack").addEventListener("click", back);
  const panel = scr.querySelector("#reviewMapping");
  root.appendChild(scr);
  if (!ex) { panel.textContent = "找不到该动作。"; return scr; }
  const mappingKey = exerciseNameKey(ex.name) || ex.id;
  const initial = reviewExerciseMapping(ex);
  const assignments = new Map(initial.secondary.map(id => [id, "secondary"]));
  initial.primary.forEach(id => assignments.set(id, "primary"));
  let errorText = "";
  const idsOf = role => [...assignments].filter(([, value]) => value === role).map(([id]) => id);
  function optionsHTML(placeholder) {
    const used = [...assignments.keys()];
    const available = reviewMuscleKeys().filter(id => !used.some(other => reviewMuscleRelated(id, other)));
    if (!available.length) return '<option value="">没有其他可添加的肌群</option>';
    return '<option value="">' + placeholder + '</option>' + available.map(id =>
      '<option value="' + esc(id) + '">' + reviewMuscleLabel(id) + '</option>').join("");
  }
  function listHTML(role, ids) {
    if (!ids.length) return '<li class="mapping-empty">' + (role === "primary" ? "还没有主练肌群" : "没有协同肌群") + '</li>';
    return ids.map(id => '<li class="mapping-item" data-assigned="' + esc(id) + '"><strong>' + reviewMuscleLabel(id) +
      '</strong><span class="mapping-item-actions"><button type="button" data-move-to="' + (role === "primary" ? "secondary" : "primary") +
      '" data-muscle="' + esc(id) + '">' + (role === "primary" ? "改为协同" : "改为主练") +
      '</button><button type="button" data-remove-muscle="' + esc(id) + '" aria-label="移除' + reviewMuscleLabel(id) + '">移除</button></span></li>').join("");
  }
  function paint() {
    const primary = idsOf("primary"), secondary = idsOf("secondary");
    const selectedIds = [...assignments.keys()];
    panel.innerHTML = '<p class="review-note">先定主练，再把顺带参与的加入协同；同一肌群只算一次。</p>' +
      '<details class="mapping-preview"><summary>全身浮雕示意</summary>' + atlasPairHTML(selectedIds) + '</details>' +
      '<section class="mapping-block"><div class="mapping-head"><h2>主练肌群</h2><span class="mapping-count">' + primary.length + ' 个</span></div>' +
      '<p class="review-note">主要发力，可多个；组数记主练。</p><ul class="mapping-list" data-mapping-list="primary">' +
      listHTML("primary", primary) + '</ul><div class="mapping-add"><label for="mapPrimaryAdd">添加主练肌群</label>' +
      '<select id="mapPrimaryAdd">' + optionsHTML("选择肌群") + '</select><button type="button" class="mini-btn" data-add-role="primary">添加</button></div></section>' +
      '<section class="mapping-block"><div class="mapping-head"><h2>协同肌群</h2><span class="mapping-count">' + secondary.length + ' 个</span></div>' +
      '<p class="review-note">顺带参与，只记协同，不计主练目标。</p><ul class="mapping-list" data-mapping-list="secondary">' +
      listHTML("secondary", secondary) + '</ul><div class="mapping-add"><label for="mapSecondaryAdd">添加协同肌群</label>' +
      '<select id="mapSecondaryAdd">' + optionsHTML("选择肌群") + '</select><button type="button" class="mini-btn" data-add-role="secondary">添加</button></div></section>' +
      '<output id="mappingError" class="mapping-error" role="alert">' + esc(errorText) + '</output>' +
      '<div class="review-map-actions"><button type="button" class="mini-btn" id="reviewMappingReset">恢复预设</button>' +
      '<button type="button" class="ok-btn" id="reviewMappingSave">保存</button></div>';
  }
  panel.addEventListener("click", event => {
    const move = event.target.closest("[data-move-to]");
    if (move) {
      if (assignments.has(move.dataset.muscle)) {
        assignments.set(move.dataset.muscle, move.dataset.moveTo);
        errorText = "";
        paint();
      }
      return;
    }
    const remove = event.target.closest("[data-remove-muscle]");
    if (remove) { assignments.delete(remove.dataset.removeMuscle); errorText = ""; paint(); return; }
    const add = event.target.closest("[data-add-role]");
    if (add) {
      const role = add.dataset.addRole;
      const select = panel.querySelector(role === "primary" ? "#mapPrimaryAdd" : "#mapSecondaryAdd");
      if (!select || !select.value) { errorText = "先选择一个肌群。"; paint(); return; }
      const id = select.value;
      if (reviewMuscleKeys().some(other => other !== id && assignments.has(other) && reviewMuscleRelated(id, other))) {
        errorText = "这个肌群或它的父/子肌群已经归属，不能再重复添加。"; paint(); return;
      }
      assignments.set(id, role); errorText = ""; paint(); return;
    }
    const button = event.target.closest("#reviewMappingSave, #reviewMappingReset");
    if (!button) return;
    const previousMappings = state.ui.reviewMappings || {};
    const data = { ...previousMappings };
    if (button.id === "reviewMappingReset") {
      delete data[ex.id];
      delete data[mappingKey];
      state.ui.reviewMappings = data;
      if (!saveState()) { state.ui.reviewMappings = previousMappings; errorText = "保存失败，请重试。"; paint(); return; }
      back();
    } else {
      const primary = idsOf("primary");
      if (!primary.length) { errorText = "至少选择一个主练肌群。"; paint(); return; }
      const ids = role => idsOf(role);
      delete data[ex.id];
      Object.defineProperty(data, mappingKey, { value: { primary: ids("primary"), secondary: ids("secondary") }, enumerable: true, configurable: true, writable: true });
      state.ui.reviewMappings = data;
      if (!saveState()) { state.ui.reviewMappings = previousMappings; errorText = "保存失败，请重试。"; paint(); return; }
      back();
    }
  });
  paint();
  return scr;
}
