// 复盘：按原始训练场次读取，主目标与协同组数分别归集。
const REVIEW_MUSCLES = {
  chest:             { name: "胸", goal: [12, 14] },
  back:              { name: "背阔／背", goal: [12, 14] },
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

// v3.0 中有明确归属的动作及词库里的同名动作，未列出的只使用已有部位。
const REVIEW_PRESET_MAPPING = {
  "肩/器械侧平举": "deltoid-side",
  "肩/器械侧平举（抓手版）": "deltoid-side",
  "肩/单臂龙门架Y举": "deltoid-side",
  "肩/单臂龙门架 Y 举": "deltoid-side",
  "肩/单臂绳索侧平举": "deltoid-side",
  "肩/器械坐姿推举": "deltoid-front",
  "肩/Y举": "deltoid-side",
  "肩/器械反向飞鸟": "deltoid-rear",
  "肩/反向飞鸟": "deltoid-rear",
  "肩/绳索面拉": "deltoid-rear",
  "肩/面拉": "deltoid-rear",
  "背/开肘器械划船": "deltoid-rear",
  "肱二/蜘蛛弯举": "biceps-short",
  "肱三/绳索下压": "triceps-lateral",
  "腹/器械卷腹": "abs",
  "腹/绳索卷腹": "abs",
  "腹/反向卷腹": "abs",
  "腹/悬垂举腿": "abs",
  "腿/颈前深蹲": "quads",
  "腿/腿举": "quads",
  "腿/器械腿举": "quads",
  "腿/单腿硬拉": "hamstrings",
  "腿/罗马尼亚硬拉": "hamstrings",
  "腿/站姿提踵": "calves",
  "腿/坐姿提踵": "calves"
};
const REVIEW_BROAD_MAPPING = {
  胸: "chest", 背: "back", 肩: "deltoid", 肱二: "biceps", 肱三: "triceps", 腹: "core", 腿: "legs"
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

function reviewExerciseMapping(entry) {
  const mappings = state.ui.reviewMappings || {};
  const exerciseId = entry.exerciseId || entry.id;
  const custom = Object.prototype.hasOwnProperty.call(mappings, exerciseId) && mappings[exerciseId];
  if (custom) {
    const primary = reviewMuscleIds(custom.primary);
    return { primary, secondary: reviewMuscleIds(custom.secondary), source: "自定义" };
  }
  const preset = REVIEW_PRESET_MAPPING[entry.part + "/" + entry.name];
  const broad = REVIEW_BROAD_MAPPING[entry.part];
  return { primary: reviewMuscleIds([preset || broad]), secondary: [], source: preset ? "预设" : broad ? "原记录部位" : "未归属" };
}

function reviewWithParents(ids) {
  const all = new Set();
  ids.forEach(id => {
    for (let current = id; current; current = reviewMuscle(current).parent) all.add(current);
  });
  return all;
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
      const sets = (entry.sets || []).filter(set => setDone(set) && !set.skipped && setTotalReps(set) > 0).length;
      if (!sets) continue;
      const mapping = reviewExerciseMapping(entry);
      const main = reviewWithParents(mapping.primary);
      const support = reviewWithParents(mapping.secondary);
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

const REVIEW_FRONT_AREAS = [
  ["deltoid", "M39 28l-13 6-7 13 10 6 10-10 6-10z M61 28l13 6 7 13-10 6-10-10-6-10z"],
  ["chest", "M45 34l4 3v20l-9 3-11-7 10-12z M55 34l-4 3v20l9 3 11-7-10-12z"],
  ["biceps", "M19 49l10 5-4 20-8 3-5-5z M81 49l-10 5 4 20 8 3 5-5z"],
  ["abs", "M40 61l10-2 10 2 4 21-4 14-10 4-10-4-4-14z"],
  ["quads", "M37 100l12 7-3 31-8 7-7-7-2-20z M63 100l-12 7 3 31 8 7 7-7 2-20z"],
  ["calves", "M33 145l8 4-2 20-4 11-5-1-1-13z M67 145l-8 4 2 20 4 11 5-1 1-13z"]
];
const REVIEW_REAR_AREAS = [
  REVIEW_FRONT_AREAS[0],
  ["back", "M44 33l6 5 6-5 11 12 2 9-7 21-12 15-12-15-7-21 2-9z"],
  ["triceps", "M19 49l10 5-4 20-8 3-5-5z M81 49l-10 5 4 20 8 3 5-5z"],
  ["hamstrings", "M37 100l12 7-3 31-8 7-7-7-2-20z M63 100l-12 7 3 31 8 7 7-7 2-20z"],
  REVIEW_FRONT_AREAS[5]
];

function reviewBodyMap(view, selection, action = "muscle") {
  const areas = view === "正面" ? REVIEW_FRONT_AREAS : REVIEW_REAR_AREAS;
  return '<figure class="review-figure"><svg viewBox="0 0 100 190" aria-label="' + view + '肌群位置示意">' +
    '<path class="review-silhouette" d="M40 13l4-7h12l4 7-2 9 15 7 10 9 9 35-6 12-7-2-8-19-4 16 8 31-4 31 2 26-3 18h-9l-4-21-6-47-6 47-4 21h-9l-3-18 2-26-4-31 8-31-4-16-8 19-7 2-6-12 9-35 10-9 15-7z"/>' +
    areas.map(([id, shape]) => '<path d="' + shape + '" class="review-region' + (selection.has(id) ? ' on' : '') +
      '"' + (action ? ' data-review-' + action + '="' + id + '" role="button" tabindex="0" aria-label="' +
        reviewMuscleLabel(id) + '"' : '') + '/>').join("") + '</svg><figcaption>' + view + '</figcaption></figure>';
}

function reviewWeekCoverage(summary) {
  const active = new Set(Object.keys(summary.muscles).filter(id => summary.muscles[id].direct));
  if (!active.size) return '<p class="review-note">本周暂无肌群记录</p>';
  return '<section class="review-plate" aria-label="本周训练覆盖">' +
    reviewBodyMap("正面", active, null) + reviewBodyMap("背面", active, null) + '</section>';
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
  ];
  return stages.map(([heading, ids]) => '<section class="glass review-section"><h2>' + heading + '</h2>' +
      (heading === "训练目标" ? '<button type="button" class="mini-btn" id="manageReviewGoals">管理目标</button>' : '') +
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
    '<button type="button" data-review-mode="week">周目标</button><button type="button" data-review-mode="trends">动作趋势</button>' +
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
    if (mode === "trends") {
      const recorded = new Map();
      state.logs.forEach(log => log.entries.forEach(entry => {
        if (entry.exerciseId && entry.sets.some(setDone) && !recorded.has(entry.exerciseId)) {
          recorded.set(entry.exerciseId, findExercise(entry.exerciseId) || { ...entry, id: entry.exerciseId });
        }
      }));
      panel.innerHTML = PARTS.map(part => {
        const entries = [...recorded.values()].filter(ex => ex.part === part)
          .sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
        if (!entries.length) return "";
        return '<section class="review-section"><h2>' + part + '</h2>' + entries.map(ex =>
          '<div class="review-trend-row"><button type="button" data-review-exercise="' + esc(ex.id) + '">' +
          esc(ex.name) + ' <span aria-hidden="true">›</span></button></div>').join("") + '</section>';
      }).join("") || '<p class="review-note">暂无训练趋势</p>';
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
    const button = event.target.closest("[data-review-mode], [data-review-week], [data-review-muscle], [data-review-exercise], [data-review-mapping]");
    if (!button) return;
    if (button.dataset.reviewMode) { mode = button.dataset.reviewMode; paint(); }
    else if (button.dataset.reviewWeek) { week = reviewWeekDate(week, Number(button.dataset.reviewWeek)); paint(); }
    else if (button.dataset.reviewMuscle) navigate("muscle", { id: button.dataset.reviewMuscle, week });
    else if (button.dataset.reviewExercise) navigate("exDetail", { id: button.dataset.reviewExercise });
    else if (button.dataset.reviewMapping) navigate("muscleMapping", { id: button.dataset.reviewMapping });
  });
  reviewBindMapKeys(scr);
  paint();
  bindTabBar(scr);
  root.appendChild(scr);
  return scr;
}

function reviewBindMapKeys(scr) {
  scr.addEventListener("keydown", event => {
    if (!event.target.matches(".review-region") || !["Enter", " "].includes(event.key)) return;
    event.preventDefault();
    event.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

function reviewDetailImage(id) {
  if (id !== "deltoid-side") return "";
  // 遮罩沿样稿已有的肩部高亮区域绘制，只叠加主题色，保留冷灰底图的明暗。
  return '<figure class="review-relief"><svg viewBox="198 36 454 636" role="img" aria-label="肩中束局部风格示意">' +
    '<image class="review-relief-art" href="assets/muscle-shoulder-relief.png" width="1536" height="1024"/>' +
    '<path class="review-relief-highlight" d="M480 119 C524 127 586 169 616 227 C643 280 640 336 621 386 C608 433 576 479 555 549 C544 586 541 630 536 653 C536 606 525 559 526 518 C523 468 516 432 502 398 C487 363 478 325 479 293 C477 239 489 178 480 119Z"/>' +
    '</svg><figcaption>局部形态示意</figcaption></figure>';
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
    if (sourceButton) navigate("day", { date: sourceButton.dataset.reviewDate });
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

function renderReviewGoals(root, params = {}) {
  const ids = reviewGoalIds();
  const remaining = reviewMuscleKeys().filter(id => !reviewGoal(id));
  const scr = el('<div class="screen review-screen"><div class="topbar"><button type="button" class="icon-btn" id="reviewBack" aria-label="返回">' +
    ICONS.back + '</button><div class="title">管理周目标</div></div><div class="card-list review-body">' +
    ids.map((id, index) => '<div class="goal-management-row" data-goal="' + esc(id) + '">' +
      '<button type="button" class="mini-btn" data-edit>' + reviewMuscleLabel(id) + '　' + reviewGoal(id).join("–") + ' 组</button>' +
      '<button type="button" class="mini-btn" data-move="-1" aria-label="上移"' + (index ? '' : ' disabled') + '>↑</button>' +
      '<button type="button" class="mini-btn" data-move="1" aria-label="下移"' + (index < ids.length - 1 ? '' : ' disabled') + '>↓</button>' +
      '<button type="button" class="mini-btn" data-remove>停止追踪</button></div>').join("") +
    '<form id="reviewAddGoal" class="review-section"><h2>添加目标</h2>' +
      '<label>肌群<select name="muscle"><option value="">自定义肌群</option>' + remaining.map(id =>
        '<option value="' + esc(id) + '">' + reviewMuscleLabel(id) + '</option>').join("") + '</select></label>' +
      '<label>自定义名称<input name="name" maxlength="24"></label>' +
      '<label>最少组数<input name="lower" type="number" min="1" max="999" required></label>' +
      '<label>最多组数<input name="upper" type="number" min="1" max="999" required></label>' +
      '<button type="submit" class="mini-btn">添加</button><output role="status"></output></form>' +
    '<button type="button" class="mini-btn" id="resetGoalList">恢复预设目标</button></div></div>');
  const repaint = () => {
    saveState();
    navigate("reviewGoals", params, { replace: true });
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
    desc: "将恢复预设目标的区间与顺序。自定义肌群和历史归属继续保留。",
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
  const initial = reviewExerciseMapping(ex);
  const assignments = new Map(initial.secondary.map(id => [id, "secondary"]));
  initial.primary.forEach(id => assignments.set(id, "primary"));
  function nextAssignment(id) {
    const current = assignments.get(id);
    if (current === "secondary") assignments.delete(id);
    else assignments.set(id, current === "primary" ? "secondary" : "primary");
    paint();
  }
  function paint() {
    const selected = new Set([...assignments.keys()]);
    panel.innerHTML = '<p class="review-note">点选部位，在主目标、协同和未设置之间切换。保存后用于统计这个动作的训练记录。</p>' +
      '<section class="review-plate">' + reviewBodyMap("正面", selected, "assignment") + reviewBodyMap("背面", selected, "assignment") + '</section>' +
      '<section class="glass review-section"><h2>部位归属</h2>' + reviewMuscleKeys().map(id =>
        '<button type="button" class="review-row" data-review-assignment="' + id + '"><strong>' + reviewMuscleLabel(id) +
        '</strong><span>' + (({ primary: "主目标", secondary: "协同" })[assignments.get(id)] || "未设置") + '</span></button>').join("") +
      '</section><div class="review-map-actions"><button type="button" class="mini-btn" id="reviewMappingReset">恢复预设</button>' +
      '<button type="button" class="ok-btn" id="reviewMappingSave">保存</button></div>';
  }
  panel.addEventListener("click", event => {
    const button = event.target.closest("[data-review-assignment], #reviewMappingSave, #reviewMappingReset");
    if (!button) return;
    if (button.dataset.reviewAssignment) { nextAssignment(button.dataset.reviewAssignment); return; }
    const data = { ...state.ui.reviewMappings };
    if (button.id === "reviewMappingReset") {
      delete data[ex.id];
    } else {
      const ids = type => [...assignments].filter(([, value]) => value === type).map(([id]) => id);
      Object.defineProperty(data, ex.id, { value: { primary: ids("primary"), secondary: ids("secondary") }, enumerable: true, configurable: true, writable: true });
    }
    state.ui.reviewMappings = data;
    saveState();
    back();
  });
  reviewBindMapKeys(scr);
  paint();
  return scr;
}
