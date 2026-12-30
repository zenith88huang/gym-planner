// ============================================================
// screens.js - 四个界面的渲染
// ============================================================

// ============================================================
// 界面一: 主界面
// ============================================================
function renderMain(root) {
  const part = state.ui.part;
  const scr = el('<div class="screen library-screen"></div>');

  scr.innerHTML =
    '<div class="topbar">' +
      '<div class="title">动作库</div>' +
      '<button class="icon-btn accent" id="mainAdd" title="给该部位增加动作">' + ICONS.plus + '</button>' +
    '</div>' +
    '<div class="part-nav" id="partNav"></div>' +
    '<div class="library-search"><input type="search" id="librarySearch" aria-label="搜索动作" placeholder="搜索动作"></div>' +
    '<div class="card-list" id="mainList"></div>' +
    tabBarHTML("plan");

  // 部位导航
  const nav = scr.querySelector("#partNav");
  PARTS.forEach(p => {
    const t = el('<div class="part-tab' + (p === part ? ' active' : '') + '">' + p + '</div>');
    t.addEventListener("click", () => {
      if (state.ui.part === p) return;
      haptic("select");
      state.ui.part = p;
      saveState();
      refreshMain();
    });
    nav.appendChild(t);
  });

  // 新增动作（顶部按钮）
  scr.querySelector("#mainAdd").addEventListener("click", () => { haptic("tap"); navigate("add"); });
  scr.querySelector("#librarySearch").addEventListener("input", () => renderMainList(scr));

  bindTabBar(scr);
  root.appendChild(scr);
  renderMainList(scr);
  return scr;
}

function refreshMain() {
  const scr = currentScreen();
  if (!scr) return;
  scr.querySelectorAll(".part-tab").forEach(t => {
    t.classList.toggle("active", t.textContent === state.ui.part);
  });
  renderMainList(scr);
}

function renderMainList(scr) {
  const list = scr.querySelector("#mainList");
  const part = state.ui.part;
  const search = scr.querySelector("#librarySearch").value.trim().toLowerCase();
  const exs = exercisesOfPart(part).filter(ex => !search ||
    ex.name.toLowerCase().includes(search) || String(ex.py || "").includes(search));
  list.innerHTML = "";

  if (!exs.length) {
    list.innerHTML = search ? '<div class="empty-hint">没有匹配的动作</div>' :
      '<div class="empty-hint">「' + esc(part) + '」部位还没有动作</div>';
    attachPartSwipe(list, switchPartBy);
    return;
  }

  exs.forEach(ex => {
    const mapping = reviewExerciseMapping(ex);
    const primaryIds = mapping.primary || [];
    const muscleId = primaryIds[0] || "";
    const muscleName = (muscleId && reviewMuscle(muscleId)) ? reviewMuscle(muscleId).name : ex.part;
    const thumb = muscleId ? reliefSrcForMuscle(muscleId) : "";
    // 卡片缩略图也叠目标肌高亮：只取与底图同源的 primary 蒙版，避免多主练时错位。
    const thumbMasks = thumb ? primaryIds.filter(id => reliefSrcForMuscle(id) === thumb)
      .map(id => reliefMaskForMuscle(id)).filter(Boolean) : [];
    const partLine = muscleName && muscleName !== ex.part ? ex.part + " · " + muscleName : ex.part;
    const wrap = el(
      '<div class="ex-card-wrap stack-card" data-id="' + ex.id + '">' +
        swipeActionHTML("从动作库移除", ICONS.trash, true) +
        '<div class="ex-card glass ex-card-v52">' +
          '<span class="ex-thumb">' + (thumb
            ? '<img src="' + esc(thumb) + '" alt="' + esc(muscleName) + '局部浮雕" loading="lazy">' +
              thumbMasks.map(mask => '<span class="atlas-tint" style="--atlas-mask:url(\'' + mask + '\')" aria-hidden="true"></span>' +
                '<span class="atlas-tint atlas-tint-soft" style="--atlas-mask:url(\'' + mask + '\')" aria-hidden="true"></span>').join("")
            : '<span class="ex-thumb-empty" aria-hidden="true">' + esc(ex.part.charAt(0)) + '</span>') + '</span>' +
          '<div class="ex-main ex-main-v52">' +
            '<div class="ex-name">' + esc(ex.name) + '</div>' +
            '<div class="ex-part">' + esc(partLine) + '</div>' +
          '</div>' +
          '<span class="ex-chevron" aria-hidden="true">›</span>' +
        '</div>' +
      '</div>'
    );

    // 点卡片 → 动作详情（单位 + 容量趋势 + 历史最高）
    wrap.querySelector(".ex-card").addEventListener("click", () => {
      if (wrap.__moved) return;
      haptic("tap");
      navigate("exDetail", { id: ex.id });
    });

    list.appendChild(wrap);
  });

  // 左滑删除
  attachSwipeDelete(list, {
    wrapSelector: ".ex-card-wrap",
    contentSelector: ".ex-card",
    onDelete: id => {
      const exercise = findExercise(id);
      if (!exercise) return;
      openConfirmSheet({
        title: "从动作库移除",
        desc: "移除「" + exercise.name + "」。现有训练记录可在复盘和当天详情查看。",
        okText: "移除",
        danger: true,
        onOk: () => { if (deleteExercise(id)) renderMainList(scr); }
      });
    }
  });

  // 长按拖拽排序（始终按自定义顺序）
  attachDragSort(list, {
    itemSelector: ".ex-card-wrap",
    enabled: !search,
    onReorder: ids => {
      ids.forEach((id, i) => { const e = findExercise(id); if (e) e.order = i; });
      saveState();
      renderMainList(scr);
    }
  });

  // 空白处左右滑动切换部位
  attachPartSwipe(list, switchPartBy);

  attachEdgeStack(list);
}

// 切换部位（dir: 1 下一个 / -1 上一个）
function switchPartBy(dir) {
  const i = PARTS.indexOf(state.ui.part);
  const ni = (i + dir + PARTS.length) % PARTS.length;
  if (ni === i) return;
  state.ui.part = PARTS[ni];
  saveState();
  refreshMain();
  const list = currentScreen() && currentScreen().querySelector("#mainList");
  if (list) list.scrollTop = 0;
}

// ---------- 备份弹层 ----------
// ============================================================
// 界面四: 新增动作
// ============================================================
function renderAdd(root) {
  const part = state.ui.part;
  const scr = el('<div class="screen"></div>');

  scr.innerHTML =
    '<div class="topbar">' +
      '<button class="icon-btn" id="aBack">' + ICONS.back + '</button>' +
      '<div class="title">新增动作<div class="subtitle">添加到「' + esc(part) + '」</div></div>' +
      '<div style="width:38px"></div>' +
    '</div>' +
    '<div class="add-input-row">' +
      '<input class="num-input" id="aName" placeholder="输入动作名称，如：哑铃上斜卧推">' +
      '<button class="ok-btn" id="aOk">OK</button>' +
    '</div>' +
    '<div class="search-row">' +
      '<input class="num-input" id="aSearch" placeholder="搜索预设动作（支持拼音首字母）">' +
    '</div>' +
    '<div class="preset-scroll"><div class="preset-grid" id="presetGrid"></div></div>';

  const nameInput = scr.querySelector("#aName");
  const searchInput = scr.querySelector("#aSearch");
  const grid = scr.querySelector("#presetGrid");

  scr.querySelector("#aBack").addEventListener("click", () => { haptic("tap"); back(); });

  function doAdd(name, goBack) {
    const r = addExercise(part, name);
    if (r.err) { haptic("error"); toast(r.err); return false; }
    haptic("save");
    toast("已添加「" + name.trim() + "」");
    if (goBack) back();
    return true;
  }

  scr.querySelector("#aOk").addEventListener("click", () => doAdd(nameInput.value, true));
  nameInput.addEventListener("keydown", ev => { if (ev.key === "Enter") doAdd(nameInput.value, true); });

  // 全库预设（去重，保留首个所属部位）
  function allPresets() {
    const out = [], seen = new Set();
    PARTS.forEach(p => PRESETS[p].forEach(([name, py]) => {
      if (seen.has(name)) return;
      seen.add(name);
      out.push({ name, py, part: p });
    }));
    return out;
  }

  function renderGrid() {
    const kw = searchInput.value.trim().toLowerCase().replace(/\s+/g, "");
    // 无关键词：只显示当前部位；有关键词：搜索全部部位（含中间匹配）
    const pool = kw
      ? allPresets()
      : PRESETS[part].map(([name, py]) => ({ name, py, part }));
    let items = pool.filter(it => !kw || it.name.toLowerCase().includes(kw) || it.py.includes(kw));
    if (kw) {
      items = items.slice().sort((a, b) => {
        const sa = a.name.startsWith(kw) ? 0 : 1;
        const sb = b.name.startsWith(kw) ? 0 : 1;
        return sa - sb || a.name.length - b.name.length;
      });
    }

    grid.innerHTML = "";
    items.forEach(it => {
      const added = state.exercises.some(e => e.part === part && e.name === it.name);
      const badge = (kw && it.part !== part) ? '<span class="chip-part">' + esc(it.part) + '</span>' : '';
      const chip = el('<div class="preset-chip stack-card" style="' + (added ? "opacity:.3;pointer-events:none" : "") + '">' + badge + esc(it.name) + '</div>');
      chip.addEventListener("click", () => {
        if (doAdd(it.name, false)) {
          chip.style.opacity = ".3";
          chip.style.pointerEvents = "none";
        }
      });
      grid.appendChild(chip);
    });
    if (!grid.children.length) {
      grid.innerHTML = '<div class="empty-hint" style="grid-column:1/-1;padding:30px">没有匹配的预设动作<br>可在上方输入框自定义新增</div>';
    }
  }
  ["input", "compositionend", "keyup", "change", "search"].forEach(evt => {
    searchInput.addEventListener(evt, renderGrid);
  });
  renderGrid();

  root.appendChild(scr);
  return scr;
}

// ============================================================
// 底部标签栏
// ============================================================
function tabBarHTML(active) {
  const tabs = [
    ["records", "记录", ICONS.journal],
    ["review", "复盘", ICONS.review],
    ["training", state.draft ? "继续训练" : "开始训练", ICONS.train, "startBtn"],
    ["plan", "动作库", ICONS.library],
    ["settings", "设置", ICONS.sliders, "rGear"]
  ];
  return '<nav class="tabbar" aria-label="主导航">' + tabs.map(([tab, label, icon, id]) =>
    '<button type="button" class="tab-item' + (active === tab ? ' on" aria-current="page' : '') +
    '" data-tab="' + tab + '"' + (id ? ' id="' + id + '"' : '') + '>' +
    icon + '<span>' + label + '</span></button>'
  ).join("") + '</nav>';
}

function bindTabBar(scr) {
  scr.querySelectorAll(".tab-item").forEach(t => {
    t.addEventListener("click", () => {
      if (t.classList.contains("on")) return;
      haptic("select");
      switchTab(t.dataset.tab);
    });
  });
}

function switchTab(tab) {
  if (tab === "training") {
    navigate(state.draft ? "session" : "startPicker", null, { replace: true, resetStack: true, tab: true, motion: "train" });
    return;
  }
  const route = tab === "plan" ? "main" : tab;
  navigate(route, null, { replace: true, resetStack: true, tab: true });
}

// ============================================================
// 界面五: 训练记录（首页）
// ============================================================
let recSel = {};                       // 勾选中的日期（记录页按天归并，一个卡片 = 一天）
let journalDate = null;                 // null 显示近期记录，点日历后聚焦一个日期

function selectedLogs() {
  return (state.logs || []).filter(l => recSel[logDate(l)]);
}

// 一组组数据的小表：行=重量/次数/RIR，列=第 N 组（记录页与动作历史共用）
function setsTableHTML(sets, unit, offset = 0) {
  const u = unitLabel(unit);
  const hasRir = sets.some(s => s.rir !== null && s.rir !== undefined);

  let head = '<tr class="la-no"><th></th>';
  sets.forEach((s, i) => { head += '<th>' + (offset + i + 1) + '</th>'; });
  head += '</tr>';

  // 自重动作（全部组重量为 0）不画一排 0，直接标「自重」
  const bodyweight = sets.every(s => setWeight(s) === 0);
  let wRow;
  if (sets.every(s=>s.seconds)) {
    wRow = "";
  } else if (bodyweight) {
    wRow = '<tr><th>重量</th><td class="la-bw" colspan="' + sets.length + '">自重</td></tr>';
  } else {
    wRow = '<tr><th>重量<span class="la-u">' + u + '</span></th>';
    sets.forEach(s => { wRow += '<td>' + fmtWeight(setWeight(s)) + '</td>'; });
    wRow += '</tr>';
  }

  let rRow = '<tr><th>' + (sets.some(s=>s.seconds) ? '实做' : '次数') + '</th>';
  sets.forEach(s => { rRow += '<td>' + (s.seconds ? Number(s.seconds)+'秒' : setTotalReps(s)) + '</td>'; });
  rRow += '</tr>';

  let rirRow = "";
  if (hasRir) {
    rirRow = '<tr class="la-rir"><th>RIR</th>';
    sets.forEach(s => {
      rirRow += '<td>' + ((s.rir === null || s.rir === undefined) ? "—" : s.rir) + '</td>';
    });
    rirRow += '</tr>';
  }

  return '<table class="la-tbl"><tbody>' + head + wRow + rRow + rirRow + '</tbody></table>';
}

// A37：选项只显示器械图；无图留中性空框，不把器械名放到界面上。
function equipmentPickHTML(entry, attributes, extraClass) {
  const value = entry.equipmentId || "";
  const known = equipmentOptions(entry).find(item => item.id === value);
  const aria = value ? ("器械：" + (known ? known.name : "已记录")) : "选择器械";
  const art = value ? equipmentArtHTML(value) : "";
  return '<button type="button" class="equipment-pick' + (value ? " has-art" : "") + (extraClass ? " " + extraClass : "") + '" ' + (attributes || "") +
    ' aria-label="' + esc(aria) + '">' + (art || '<span class="equipment-empty-frame" aria-hidden="true"></span>') + '</button>';
}

function openEquipmentSheet(cfg) {
  const options = cfg.options || [];
  const current = cfg.current || "";
  const sheet = el('<div class="sheet glass equipment-sheet" role="dialog" aria-label="选择器械"><div class="sheet-title">选择器械</div>' +
    '<div class="equipment-choices" role="listbox" aria-label="器械"></div>' +
    '<div class="equipment-sheet-foot"><button type="button" class="mini-btn" id="eqCancel">取消</button></div></div>');
  const mask = el('<div class="sheet-mask"></div>');
  const choices = sheet.querySelector(".equipment-choices");
  const tile = (id, name) => {
    const art = id ? equipmentArtHTML(id) : "";
    return '<button type="button" class="equipment-choice' + (id === current ? " on" : "") + '" data-eq="' + esc(id) +
      '" role="option" aria-selected="' + (id === current) + '" aria-label="' + esc(name) + '">' +
      (art || '<span class="equipment-empty-frame" aria-hidden="true"></span>') +
      (id === current ? '<span class="equipment-choice-check" aria-hidden="true">' + ICONS.check + '</span>' : '') + '</button>';
  };
  let html = options.map(item => tile(item.id, item.name)).join("");
  if (cfg.allowNone !== false) html += tile("", "未记录");
  choices.innerHTML = html;
  document.body.appendChild(mask);
  document.body.appendChild(sheet);
  showSheetEl(mask, sheet);
  const close = () => closeSheetEl(mask, sheet);
  mask.addEventListener("click", close);
  sheet.querySelector("#eqCancel").addEventListener("click", () => { haptic("tap"); close(); });
  choices.querySelectorAll(".equipment-choice").forEach(button => {
    button.addEventListener("click", () => {
      haptic("select");
      const picked = button.dataset.eq;
      close();
      if (typeof cfg.onPick === "function") cfg.onPick(picked);
    });
  });
  return sheet;
}

// 同一份几何图随主题换色，无需为每套配色维护一份图片。
function equipmentArtHTML(equipmentId) {
  if (equipmentId !== EQUIPMENT.machineLateralRaiseGrip.id) return "";
  return '<svg class="equipment-art" viewBox="0 0 84 102" aria-hidden="true">' +
    '<g stroke="var(--equipment-outline,var(--text))" stroke-width="2.4" stroke-linejoin="bevel">' +
    '<path fill="var(--equipment-base,var(--bg-2))" d="M14 30 40 10h12l4 5v17l-7 6H14zM42 90V31h7v57z"/>' +
    '<path fill="var(--equipment-face,var(--glass-strong))" d="M31 96V27l7-9h30l8 8v58l5 4v5l-8 2-6-3-32 7-9-2v-4zM40 89l27-6V30l-4-4H45l-5 5z" fill-rule="evenodd"/>' +
    '<path fill="var(--equipment-base,var(--bg-2))" d="M48 65l12-2 4 3v18l-16 4zM49 72l14-3m-14 10 14-3"/>' +
    '<ellipse fill="var(--equipment-face,var(--glass-strong))" cx="44" cy="39" rx="12" ry="13"/>' +
    '<ellipse fill="var(--equipment-face,var(--glass-strong))" cx="62" cy="41" rx="12" ry="14"/>' +
    '<path fill="none" stroke="var(--accent)" d="M39 33q5-4 9 0m9 0q5-4 10 1"/>' +
    '<path fill="var(--equipment-base,var(--bg-2))" d="M17 38l28-3 4 6-17 3-10 29-6 3-5-4 9-28-4 1zM36 40l26-4 4 6-16 4-12 33-6 3-4-5 9-31-4 1z"/>' +
    '<path fill="none" stroke="var(--accent)" stroke-width="4.2" d="m18 73-6 4 1 5-10 5m33-7-6 4 1 5-11 5"/>' +
    '</g></svg>';
}

// 一天的底部汇总文字：「2 次 · 2 个动作 · 7 组 · 1 小时 20 分」
function dayFootText(day) {
  const stats = dayStats(day.logs);
  const times = stats.times > 1 ? stats.times + " 次 · " : "";
  const dur = stats.durationMin ? " · " + fmtDuration(stats.durationMin) : "";
  return times + stats.exercises + " 个动作 · " + stats.sets + " 组" + dur;
}

// 一天的卡片：同一天的多次训练并成一张（勾选、左滑删除都以「天」为单位）
function dayCardHTML(day) {
  const date = day.date, logs = day.logs;
  const d = parseDateStr(date);
  const stats = dayStats(logs);
  const parts = dayParts(logs).join(" · ");
  const meta = [stats.exercises + " 动作"];
  if (stats.durationMin) meta.push(fmtDurationShort(stats.durationMin));
  if (stats.times > 1) meta.push(stats.times + " 场");
  const checked = recSel[date] ? " on" : "";
  return '<div class="log-wrap stack-card" data-id="' + date + '">' +
      '<button type="button" class="log-export" aria-label="导出这一天的训练图片" aria-hidden="true" tabindex="-1">' + ICONS.picture + '</button>' +
      swipeActionHTML("删除这一天的记录", ICONS.trash, true) +
      '<div class="log-card journal-row">' +
        '<button type="button" class="lc-open" data-date="' + date + '" aria-label="' + date + ' · ' + esc(parts) + ' · ' + stats.sets + ' 组">' +
          '<span class="journal-day"><strong>' + d.getDate() + '</strong><small>' + weekdayName(d.getDay()) + '</small></span>' +
          '<span class="journal-facts"><strong>' + esc(parts) + '</strong><small>' + meta.join("　") + '</small></span>' +
          '<span class="journal-set-count"><strong>' + stats.sets + '</strong><small>组</small></span>' +
        '</button>' +
        '<button type="button" class="lc-check' + checked + '" data-id="' + date +
        '" aria-label="选择 ' + date + ' 供复制" aria-pressed="' + Boolean(checked) + '">' + ICONS.check + '</button>' +
      '</div>' +
    '</div>';
}

function renderRecords(root) {
  const scr = el('<div class="screen journal-screen"></div>');
  scr.innerHTML =
    '<div class="journal-masthead">' +
      '<h1 class="journal-brand">修身策' + SEAL_MARK + '</h1><span class="journal-year" id="journalYear"></span>' +
    '</div>' +
    '<div class="card-list" id="recList"><div id="homeUpdateNotice" hidden></div><section class="journal-calendar" aria-label="训练日历">' +
      calendarControlsHTML() + '</section><button class="atlas-settings-row health-entry" id="openHealth" type="button">日常记录 <span aria-hidden="true">›</span></button><div id="archiveHint" hidden><span></span><button type="button" data-later>稍后</button><button type="button" data-archive-clean>清理 ›</button></div><div id="recordEntries"></div></div>' +
    '<div class="copy-bar" id="copyBar">' +
      '<span class="cb-count" id="copyCount"></span>' +
      '<button class="mini-btn cb-cancel" id="copyCancel">取消</button>' +
      '<button class="ok-btn cb-do" id="copyDo">复制</button>' +
    '</div>' +
    tabBarHTML("records");

  bindTabBar(scr);
  root.appendChild(scr);
  bindCalendarControls(scr);
  renderCalendarBody(scr);
  mountHomeUpdateNotice(scr.querySelector("#homeUpdateNotice"));
  scr.querySelector("#openHealth").onclick = () => navigate("health", {}, {motion:"detail"});
  renderRecordsBody(scr);
  return scr;
}

function renderRecordsBody(scr) {
  const list = scr.querySelector("#recordEntries");
  const logs = state.logs || [];
  const sel = calSelDate();
  const monday = dateStrOf(weekMondayOf(parseDateStr(sel)));
  const sunday = calShiftDate(monday, 6);
  const days = groupLogsByDate(logs).filter(day => {
    if (journalDate) return day.date === journalDate;
    if (calView.view === "week") return day.date >= monday && day.date <= sunday;
    // 未选具体日期时：列表必须与当前日历周期同源（年/月）；不能“本月日历 + 全量列表”互相矛盾。
    return day.date.startsWith(calView.view === "year" ? sel.slice(0, 4) : sel.slice(0, 7));
  });
  let html = "";

  if (state.draft) {
    const done = draftCompletedSets(state.draft);
    html += '<div class="resume-card glass" id="resumeCard">' +
      '<div><div class="rc-title">继续上次训练</div>' +
      '<div class="rc-sub">' + esc(fmtDateShort(state.draft.date)) + ' · ' +
        esc(state.draft.parts.join(" + ")) + ' · 已完成 ' + done + ' 组</div></div>' +
      '<button type="button" class="mini-btn" id="restartTraining">重新开始</button></div>';
  }

  if (journalDate) {
    // v5.4：去掉「回到X月」按钮；再点一次日历里已选中的同一天即可取消筛选（在日历点选逻辑里切换）。
    html += '<div class="journal-section-title"><span>' + esc(fmtDateShort(journalDate)) + '</span></div>';
  }

  if (!days.length) {
    html += '<div class="empty-hint">' + (journalDate ? '这一天没有训练记录' : '还没有训练记录') + '</div>';
  } else {
    days.forEach(d => { html += dayCardHTML(d); });
  }
  list.innerHTML = html;

  const resume = list.querySelector("#resumeCard");
  if (resume) resume.addEventListener("click", () => { haptic("tap"); navigate("session"); });
  list.querySelector("#restartTraining")?.addEventListener("click", event => {
    event.stopPropagation();
    navigate("startPicker", { restart: true });
  });

  // 勾选框（按天）
  list.querySelectorAll(".lc-check").forEach(box => {
    box.addEventListener("click", ev => {
      ev.stopPropagation();
      haptic("select");
      toggleRecSel(box.dataset.id);
      renderRecordsBody(scr);
    });
  });
  list.querySelectorAll(".lc-open").forEach(btn => {
    btn.addEventListener("click", () => {
      haptic("tap");
      if (Object.keys(recSel).length) {
        toggleRecSel(btn.dataset.date);
        renderRecordsBody(scr);
        return;
      }
      navigate("day", { date: btn.dataset.date }, { motion: "detail" });
    });
  });

  // 两个动作都只针对滑开的当天。分享不使用批量复制的勾选集合。
  attachSwipeDelete(list, {
    wrapSelector: ".log-wrap",
    contentSelector: ".log-card",
    onExport: date => {
      const day = days.find(d => d.date === date);
      openRecordShare(day ? day.logs : []);
    },
    onDelete: date => {
      const day = days.find(d => d.date === date);
      const n = day ? day.logs.length : 0;
      const parts = day ? dayParts(day.logs).join(" + ") : "";
      openConfirmSheet({
        title: "删除这一天的记录",
        desc: day ? (fmtDateShort(date) + " · " + parts + (n > 1 ? "（当天 " + n + " 次训练）" : "") + "，删除后无法恢复") : "",
        okText: "删除",
        danger: true,
        onOk: () => {
          haptic("del");
          if (deleteLogsByDate(date)) delete recSel[date];
          renderRecordsBody(scr);
          renderCalendarBody(scr);
        }
      });
    }
  });

  // 记录卡较高，不做滚动尽头堆叠（长卡片被压扁/缩放反而难读）
  renderCopyBar(scr);
}

function toggleRecSel(date) {
  if (recSel[date]) delete recSel[date];
  else recSel[date] = true;
}

function renderCopyBar(scr) {
  const bar = scr.querySelector("#copyBar");
  if (!bar) return;
  const n = Object.keys(recSel).length;
  bar.classList.toggle("show", n > 0);
  bar.querySelector("#copyCount").textContent = "已选 " + n + " 天";

  bar.querySelector("#copyDo").onclick = () => {
    const logs = selectedLogs();
    if (!logs.length) return;
    const text = buildLogsText(logs);
    const okc = copyTextToClipboard(text);
    haptic(okc ? "save" : "error");
    toast(okc ? "已复制 " + n + " 天记录" : "复制失败，请重试");
    if (okc) { recSel = {}; renderRecordsBody(scr); }
  };
  bar.querySelector("#copyCancel").onclick = () => {
    haptic("tap");
    recSel = {};
    renderRecordsBody(scr);
  };
}

// ============================================================
// 界面六: 选择日期与部位，开始训练
// ============================================================
function renderStartPicker(root, params = {}) {
  const scr = el('<div class="screen"></div>');
  const today = fmtDateFull(Date.now());

  scr.innerHTML =
    '<div class="topbar">' +
      '<button class="icon-btn" id="pkBack">' + ICONS.back + '</button>' +
      '<div class="title">' + (params.restart ? '重新开始' : '开始训练') + '</div>' +
      '<div style="width:38px"></div>' +
    '</div>' +
    '<div class="pick-scroll">' +
      '<div class="plan-launch"><button id="openTemplates">训练模板 <span>选择或导入 ›</span></button><button id="planArchive">执行回顾 ›</button></div>' +
      '<div class="pick-block">' +
        '<div class="pick-label">日期</div>' +
        '<div class="date-row">' +
          '<input class="date-input" id="pickDate" type="date" value="' + today + '" max="' + today + '">' +
          '<span class="date-note" id="dateNote">今天</span>' +
        '</div>' +
      '</div>' +
      '<div class="pick-block">' +
        '<div class="pick-label">训练日</div>' +
        '<div class="day-presets" id="dayPresets"></div>' +
      '</div>' +
      '<div class="pick-block">' +
        '<div class="pick-label">自定义部位</div>' +
        '<div class="part-chips" id="partChips"></div>' +
      '</div>' +
    '</div>' +
    '<div class="pick-foot"><button class="ok-btn" id="pickGo">' +
      (params.restart ? '替换草稿并开始' : '生成训练清单') + '</button></div>' +
    tabBarHTML(params.restart ? "" : "training");

  scr.querySelector("#openTemplates").onclick = () => navigate("templates");
  scr.querySelector("#planArchive").onclick = () => navigate("planHistory");
  // 默认选中用户常用的自定义组合
  let sel = {};
  CUSTOM_DEFAULT_PARTS.forEach(p => { sel[p] = true; });
  let activePreset = null;
  let date = today;

  const presetsEl = scr.querySelector("#dayPresets");
  const chipsEl = scr.querySelector("#partChips");
  const noteEl = scr.querySelector("#dateNote");

  function paint() {
    presetsEl.querySelectorAll(".day-btn").forEach(b => {
      b.classList.toggle("on", b.dataset.k === activePreset);
    });
    chipsEl.querySelectorAll(".part-chip").forEach(c => {
      c.classList.toggle("on", !!sel[c.dataset.p]);
    });
    noteEl.textContent = (date === today) ? "今天" : "补录 · " + fmtDateShort(date);
    noteEl.classList.toggle("back", date !== today);
  }

  DAY_PRESETS.forEach(dp => {
    const b = el('<div class="day-btn" data-k="' + dp.key + '">' +
      '<div class="db-name">' + dp.name + '</div>' +
      '<div class="db-parts">' + dp.parts.join(" · ") + '</div></div>');
    b.addEventListener("click", () => {
      haptic("select");
      sel = {};
      dp.parts.forEach(p => { sel[p] = true; });
      activePreset = dp.key;
      paint();
    });
    presetsEl.appendChild(b);
  });

  PARTS.forEach(p => {
    const n = exercisesOfPart(p).length;
    const c = el('<div class="part-chip" data-p="' + p + '">' + p +
      (n ? '<span class="chip-n">' + n + '</span>' : '') + '</div>');
    c.addEventListener("click", () => {
      haptic("select");
      if (sel[p]) delete sel[p];
      else sel[p] = true;
      activePreset = null;                 // 手动改过就不再高亮预设
      paint();
    });
    chipsEl.appendChild(c);
  });

  scr.querySelector("#pickDate").addEventListener("change", ev => {
    let v = ev.target.value;
    if (!v) { ev.target.value = today; date = today; paint(); return; }
    if (v > today) { v = today; ev.target.value = v; toast("不能选未来的日期"); }
    date = v;
    paint();
  });

  scr.querySelector("#pkBack").addEventListener("click", () => { haptic("tap"); back(); });

  scr.querySelector("#pickGo").addEventListener("click", () => {
    const parts = PARTS.filter(p => sel[p]);
    if (!parts.length) { haptic("error"); toast("至少选择一个部位"); return; }
    if (!parts.some(p => exercisesOfPart(p).length)) {
      haptic("error"); toast("所选部位还没有动作，请在动作库添加");
      return;
    }
    const previousDraft = state.draft;
    const begin = () => {
      state.draft = createDraft(parts, date);
      state.draft.backfill = date !== today;
      if (!saveState()) {
        state.draft = previousDraft;
        return;
      }
      haptic("save");
      navigate("session", null, { replace: true, motion: "train" });
    };
    // X03：草稿里已有确认组时，“重新开始 / 替换草稿”必须先确认，不能静默丢掉。
    const previousDone = previousDraft
      ? (previousDraft.entries || []).reduce((n, en) => n + (en.sets || []).filter(setDone).length, 0)
      : 0;
    if (previousDraft && (previousDraft.plan || previousDone > 0)) {
      openConfirmSheet({
        title: "替换当前草稿？",
        desc: "当前草稿已有 " + draftCompletedSets(previousDraft) + " 组已确认，重新开始会丢弃它们。",
        okText: "替换并开始",
        danger: true,
        onOk: begin
      });
      return;
    }
    begin();
  });

  paint();
  bindTabBar(scr);
  root.appendChild(scr);
  return scr;
}

// ============================================================
// 界面七: 训练进行中
// ============================================================
let sessOpen = null;                      // 当前展开在行内的那一组 {e, s}

let sessReturn = null;                    // 从动作详情返回时要恢复的滚动位置/展开状态
let sessPaintClock = null;                // 当前训练页的时钟刷新函数（激活后立即刷新用）
let sessSetUndo = null;                   // 最近一次删除已确认组的撤销快照（内存，仅本次训练页）
let sessUndoTimer = null;                 // 撤销条 12 秒自动消失

function renderSession(root) {
  if (!state.draft) { navigate("records", null, { replace: true, resetStack: true }); return null; }
  sessSetUndo = null;
  if (sessUndoTimer) { clearTimeout(sessUndoTimer); sessUndoTimer = null; }
  const d = state.draft;
  const scr = el('<div class="screen training-screen"></div>');
  scr.innerHTML =
    '<div class="topbar">' +
      '<div class="sess-top-actions">' +
        '<button class="icon-btn" id="sExit" title="暂存并离开" aria-label="暂存并离开">' + ICONS.x + '</button>' +
        '<button class="icon-btn sess-discard" id="sDiscard" title="放弃本次训练" aria-label="放弃本次训练">' + ICONS.trash + '</button>' +
      '</div>' +
      '<div class="title">' + fmtDateShort(d.date) + '<div class="subtitle">' + esc(d.parts.join(" + ")) + '</div></div>' +
      '<button class="icon-btn accent" id="sFinish" title="结束训练" aria-label="结束训练">' + ICONS.check + '</button>' +
    '</div>' +
    '<div class="sess-head">' +
      (d.backfill ? '<label class="backfill-duration">补录时长 <input type="number" inputmode="numeric" id="sDuration" min="1" max="300"' +
        ' value="' + (d.durationMin || "") + '" placeholder="选填"> 分钟</label>' : '') +
      '<div class="sess-top"><span class="sess-clock" id="sClock">00:00</span>' +
        '<span class="sess-clock-lb" id="sClockLb">加入首个动作后计时</span></div>' +
      '<div class="sp-bar"><div class="sp-fill" id="sProgBar"></div></div>' +
      '<div class="sp-text" id="sProgText"></div>' +
      '<div class="sp-sum" id="sSum"></div>' +
    '</div>' +
    '<div class="card-list" id="sessList"></div>' +
    '<details class="training-pool" id="trainingPool"><summary>' +
      '<span class="pool-label">' + ICONS.plus + '加动作</span>' +
      '<span class="pool-summary-end"><span id="poolCount"></span>' + ICONS.chevR + '</span>' +
    '</summary><div id="poolList"></div></details>';
  scr.querySelector("#trainingPool").open = d.activeIds.length === 0;

  // 首次加入动作时开始计时。补录时长使用用户填写的值。
  const paintClock = () => {
    const clock = scr.querySelector("#sClock");
    if (!clock) return;
    const lb = scr.querySelector("#sClockLb");
    if (!d.openedAt) {
      clock.textContent = "00:00";
      if (lb) lb.textContent = "加入首个动作后计时";
      return;
    }
    const elapsed = Date.now() - d.openedAt;
    const capped = elapsed > DURATION_CAP_MIN * 60000;
    clock.textContent = fmtClock(elapsed) + (capped ? "+" : "");
    if (lb) lb.textContent = capped ? "已训练（结束后按 5 小时记）" : "已训练";
  };
  sessPaintClock = paintClock;
  paintClock();
  startScreenTimer(paintClock, 1000);
  scr.querySelector("#sDuration")?.addEventListener("change", event => {
    const value = Number(event.target.value);
    const previous = d.durationMin;
    d.durationMin = value > 0 ? Math.min(DURATION_CAP_MIN, Math.round(value)) : null;
    if (!saveState()) {
      d.durationMin = previous;
      event.target.value = previous ?? "";
      return;
    }
    event.target.value = d.durationMin ?? "";
  });

  scr.querySelector("#sExit").addEventListener("click", () => {
    if (saveState()) {
      haptic("tap");
      toast("已暂存");
      back();
    }
  });
  scr.querySelector("#sDiscard").addEventListener("click", () => {
    if (!state.draft) return;
    openConfirmSheet({
      title: "放弃本次训练？",
      desc: "本次草稿不会保存，也不会进入记录。",
      okText: "放弃本次",
      danger: true,
      onOk: () => {
        const before = state.draft;
        state.draft = null;
        sessOpen = null;
        sessSetUndo = null;
        if (sessUndoTimer) { clearTimeout(sessUndoTimer); sessUndoTimer = null; }
        if (!saveState()) { state.draft = before; return; }
        haptic("del");
        navigate("records", null, { replace: true, resetStack: true });
      }
    });
  });
  scr.querySelector("#sFinish").addEventListener("click", () => finishSession(scr));

  // 新进入训练页：默认不展开任何一组（避免把上一次训练展开的那一行带过来）
  if (!sessReturn) sessOpen = null;

  root.appendChild(scr);
  renderSessionBody(scr);

  // 从动作详情返回：恢复离开前的滚动位置与展开的那一组
  if (sessReturn) {
    const mem = sessReturn;
    sessReturn = null;
    if (mem.open) {
      sessOpen = mem.open;
      renderSessionBody(scr);
    }
    const listEl = scr.querySelector("#sessList");
    if (listEl) listEl.scrollTop = mem.top || 0;
  }
  return scr;
}

const RIR_VALUES = [0, 1, 2, 3, 4, 5];
const REP_CHIPS = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

// 只要记了次数就算这一组记下了——自重动作重量是 0，不能拿重量当判据
function autoMarkSet(set) {
  const filled = setReps(set) > 0;
  if (filled) { set.done = true; set.skipped = false; }
  else if (set.done) { set.done = false; }
  return set.done;
}

function sessionSetCells(set) {
  return [
    ["sr-no", set.setNo],
    ["sr-main sr-weight", fmtWeight(setWeight(set))],
    ["sr-main sr-reps", setTotalReps(set)],
    ["sr-main sr-rir", set.rir ?? "—"],
    ["sr-state", setDone(set) ? "✓" : setReps(set) > 0 ? "底稿" : ""]
  ];
}

function sessionSetLabel(set, unit) {
  return '第 ' + set.setNo + ' 组，' + fmtWeight(setWeight(set)) + ' ' + unit + '，' + setTotalReps(set) + ' 次' +
    (set.rir == null ? '' : '，RIR ' + set.rir) +
    (setDone(set) ? '，已记录' : setReps(set) > 0 ? '，底稿，点击确认' : '，待填');
}

function renderSessionBody(scr) {
  const draft = state.draft;
  if (!draft) return;
  const list = scr.querySelector("#sessList");
  // 训练页每个写入口都走这里：写失败就回到上次成功落盘的状态并重绘，避免 ✓/进度停在内存里。
  let committedDraft = JSON.stringify(state.draft);
  const saveDraft = () => {
    if (saveState()) {
      committedDraft = JSON.stringify(state.draft);
      return true;
    }
    state.draft = committedDraft ? JSON.parse(committedDraft) : null;
    renderSessionBody(scr);
    return false;
  };
  const activeIds = draft.activeIds || [];

  // 已激活按激活顺序（= 训练顺序）排在上面；没激活的保持动作库顺序排在下面
  const activeItems = [];
  activeIds.forEach(id => {
    const ei = draft.entries.findIndex(e => e.id === id);
    if (ei >= 0) activeItems.push({ entry: draft.entries[ei], ei });
  });
  // 候选池：按「上一次练过这个动作」排顺序（最近练过的排前面），没练过的保持动作库顺序
  const poolItems = poolItemsOf(draft);

  let html = "";
  activeItems.forEach(({ entry, ei }) => {
    const options = equipmentOptions(entry);
    const otherMachines = options.filter(machine => machine.id !== entry.equipmentId);
    const historyRef = referenceHistoryFor(entry, draft.date, entry.equipmentId || null);
    const prev = historyRef.entry;
    const prevDone = prev ? (prev.sets || []).filter(setDone) : [];
    const unit = unitLabel(entry.unit);
    html += '<div class="sess-wrap stack-card" data-id="' + entry.id + '">' +
      swipeActionHTML("退回候选动作", ICONS.back) +
      '<div class="sess-card glass">' +
        '<div class="sc-head">' +
          '<div class="sc-name link" data-ex="' + esc(entry.exerciseId) + '">' + esc(entry.name) +
            '<span class="sc-go">›</span></div>' +
          '<div class="sc-meta">' + entry.sets.length + ' 组 · ' + unit + '</div>' +
        '</div>' +
        equipmentPickHTML(entry, 'data-entry-index="' + ei + '"', 'draft-equipment') +
        (otherMachines.length ? '<button type="button" class="mini-btn equipment-append append-equipment" data-entry-index="' + ei + '">' +
          ICONS.plus + '<span>另加器械</span></button>' : '') +
        (entry.equipmentId && options.length ? '<div class="equipment-history-hint">' + (prev
          ? (historyRef.sameMachine ? '上次同机 · ' : '上次动作参考 · ') + prevDone.map(set => fmtWeight(setWeight(set)) + ' ' + unit + ' × ' + setTotalReps(set)).join(' / ')
          : '暂无同机同单位记录') + '</div>' : '') +
        '<div class="set-rows"><div class="set-columns" aria-hidden="true">' +
          '<span>组</span><span>重量</span><span>次数</span><span>RIR</span><span></span></div>';
    entry.sets.forEach((set, si) => {
      const done = setDone(set);
      const open = sessOpen && sessOpen.e === ei && sessOpen.s === si;
      const cells = sessionSetCells(set).map(([className, value]) => '<span class="' + className + '">' + esc(value) + '</span>').join("");
      html += '<button type="button" class="set-row' + (done ? ' done' : '') + (open ? ' open' : '') +
        '" data-e="' + ei + '" data-s="' + si + '" aria-expanded="' + !!open +
        '" aria-label="' + esc(sessionSetLabel(set, unit)) + '">' + cells + '</button>';
      if (open) {
        const prevSet = prevDone[si] || null;
        const hint = (prevSet && setDone(prevSet)) ? (historyRef.sameMachine ? "上次同机 " : "上次参考 ") + setTotalReps(prevSet) + " 次" : "";
        const cur = setTotalReps(set);

        let repHtml = "";
        REP_CHIPS.forEach(n => {
          repHtml += '<button class="rep-chip' + (cur === n ? " on" : "") + '" data-rep="' + n + '">' + n + '</button>';
        });
        if (cur > 0 && !REP_CHIPS.includes(cur)) {
          repHtml += '<button class="rep-chip rep-custom on" data-rep="' + cur + '">' + cur + '</button>';
        }

        let rirHtml = '<button class="rir-chip' + (set.rir === null || set.rir === undefined ? " on" : "") + '" data-r="">不记</button>';
        RIR_VALUES.forEach(r => {
          rirHtml += '<button class="rir-chip' + (set.rir === r ? " on" : "") + '" data-r="' + r + '">' + r + '</button>';
        });

        const step = isPlateUnit(entry.unit) ? "1" : "0.25";
        html += '<div class="set-edit" data-e="' + ei + '" data-s="' + si + '">' +
          '<div class="se-row se-rep-head"><span class="se-lbl">次数</span>' +
            (hint ? '<span class="se-hint">' + hint + '</span>' : '') +
          '</div>' +
          '<div class="rep-chips" id="stRepsChips">' + repHtml + '</div>' +
          '<label class="se-row set-editor-number"><span class="se-lbl">自定义次数</span>' +
            '<input class="num-input se-input" id="stReps" type="number" inputmode="numeric" min="0" step="1" value="' + cur + '"></label>' +
          '<label class="se-row"><span class="se-lbl">重量</span>' +
            '<input class="num-input se-input" id="stWt" type="number" inputmode="decimal" step="' + step + '" min="0" value="' + fmtWeight(setWeight(set)) + '">' +
            '<span class="se-unit">' + unit + '</span>' +
          '</label>' +
          '<div class="se-row se-rir"><span class="se-lbl">RIR</span>' +
            '<div class="rir-chips" id="stRir">' + rirHtml + '</div>' +
          '</div>' +
          '<div class="se-actions">' +
            (done ? '<button class="mini-btn" id="stUndo">撤销完成</button>' : '') +
            '<button class="mini-btn" id="stClear">清空该组</button>' +
            '<button class="mini-btn se-del" id="stDel">删除该组</button>' +
          '</div>' +
        '</div>';
      }
    });
    html += '</div>' +
      '<button class="sc-add" data-e="' + ei + '">' + ICONS.plus + '<span>加一组</span></button>' +
      '</div></div>';
  });

  list.innerHTML = html || '<p class="empty-hint">还没有加入动作</p>';
  const pool = scr.querySelector("#trainingPool");
  const poolList = pool.querySelector("#poolList");
  const poolTop = poolList.scrollTop;
  pool.hidden = !poolItems.length;
  pool.querySelector("#poolCount").textContent = poolItems.length + ' 个候选';
  poolList.innerHTML = poolItems.map(({ entry }) =>
    '<button type="button" class="pool-row" data-id="' + esc(entry.id) + '">' +
      '<span class="pool-name">' + esc(entry.name) + '</span>' +
      '<span class="pool-plus">' + ICONS.plus + '</span></button>'
  ).join("");
  poolList.scrollTop = poolTop;

  list.querySelectorAll(".draft-equipment").forEach(button => {
    button.addEventListener("click", event => {
      event.stopPropagation();
      const entry = draft.entries[Number(button.dataset.entryIndex)];
      if (!entry) return;
      openEquipmentSheet({
        current: entry.equipmentId || "",
        options: equipmentOptions(entry),
        allowNone: true,
        onPick: picked => {
          const equipmentId = picked || null;
          const apply = () => {
            entry.equipmentId = equipmentId;
            const ref = referenceHistoryFor(entry, draft.date, equipmentId);
            const prevDone = (ref.entry?.sets || []).filter(setDone);
            entry.sets = entry.sets.map((set, index) => setDone(set) ? set : referenceSet(prevDone[index], index));
            if (!saveDraft()) return;
            renderSessionBody(scr);
          };
          if (entry.sets.some(setDone)) {
            openConfirmSheet({
              title: "更正本段器械",
              desc: "这会更正本段已记录组的器械。换机继续练时，用「另加器械」。",
              okText: "更正器械",
              onOk: apply
            });
          } else apply();
        }
      });
    });
  });
  list.querySelectorAll(".append-equipment").forEach(button => {
    button.addEventListener("click", event => {
      event.stopPropagation();
      const entry = draft.entries[Number(button.dataset.entryIndex)];
      if (!entry) return;
      const otherMachines = equipmentOptions(entry).filter(machine => machine.id !== entry.equipmentId);
      openEquipmentSheet({
        current: "",
        options: otherMachines,
        allowNone: false,
        onPick: picked => {
          if (!picked || !appendEquipmentDraftEntry(draft, entry, picked)) return;
          sessOpen = { e: draft.entries.length - 1, s: 0 };
          if (!saveDraft()) return;
          renderSessionBody(scr);
          list.querySelector(".rep-chips")?.scrollIntoView?.({ block: "nearest" });
        }
      });
    });
  });

  function paintProgress() {
    const all = activeItems.reduce((n, it) => n + it.entry.sets.length, 0);
    const doneN = activeItems.reduce((n, it) => n + it.entry.sets.filter(setDone).length, 0);
    scr.querySelector("#sProgText").textContent = activeItems.length ? "已记录 " + doneN + " / " + all + " 组" : "";
    scr.querySelector("#sProgBar").style.width = (all ? Math.round(doneN / all * 100) : 0) + "%";
    const sumEl = scr.querySelector("#sSum");
    const sumTxt = draftSummaryText(draft);
    sumEl.textContent = sumTxt;
    sumEl.style.display = sumTxt ? "" : "none";
  }
  paintProgress();

  list.querySelectorAll(".set-row").forEach(row => {
    row.addEventListener("click", event => {
      haptic("tap");
      const e = parseInt(row.dataset.e, 10), s = parseInt(row.dataset.s, 10);
      const alreadyOpen = sessOpen && sessOpen.e === e && sessOpen.s === s;
      const set = draft.entries[e].sets[s];
      const confirmed = !setDone(set) && autoMarkSet(set);
      if (confirmed && !saveDraft()) return;
      sessOpen = alreadyOpen && !confirmed ? null : { e, s };
      renderSessionBody(scr);
      const currentRow = list.querySelector('.set-row[data-e="' + e + '"][data-s="' + s + '"]');
      if (confirmed) atlasFeedback(currentRow?.querySelector(".sr-state"), "check");
      if (sessOpen) atlasFeedback(list.querySelector(".set-edit"), "editor");
      if (event.detail === 0) currentRow?.focus({ preventScroll: true });
      if (sessOpen) list.querySelector(".rep-chips")?.scrollIntoView?.({ block: "nearest" });
    });
  });

  // 加一组：新增后直接展开，省一次点击
  list.querySelectorAll(".sc-add").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.stopPropagation();
      const ei = parseInt(btn.dataset.e, 10);
      const entry = draft.entries[ei];
      if (!entry) return;
      const set = addSetToEntry(entry);
      if (!set) return;
      haptic("tap");
      sessOpen = { e: ei, s: entry.sets.length - 1 };
      if (!saveDraft()) return;
      renderSessionBody(scr);
      list.querySelector(".rep-chips")?.scrollIntoView?.({ block: "nearest" });
    });
  });

  // 训练中点动作名 → 看这个动作的详情（单位 / 历史最大容量 / 趋势 / 历史记录）
  list.querySelectorAll(".sc-name.link").forEach(nameEl => {
    nameEl.addEventListener("click", ev => {
      ev.stopPropagation();
      const wrapEl = nameEl.closest(".sess-wrap");
      if (wrapEl && wrapEl.__moved) return;            // 刚拖动完，别误触
      const ex = findExercise(nameEl.dataset.ex);
      if (!ex) { haptic("error"); toast("这个动作已从动作库删除"); return; }
      haptic("tap");
      // 记住离开前的滚动位置与展开的组，返回时恢复
      sessReturn = { top: list.scrollTop || 0, open: sessOpen };
      sessOpen = null;
      navigate("exDetail", { id: ex.id });
    });
  });

  poolList.querySelectorAll(".pool-row").forEach(row => {
    row.addEventListener("click", () => {
      const id = row.dataset.id;
      if (!activateDraftEntry(draft, id)) return;
      haptic("save");
      if (!saveDraft()) return;
      if (sessPaintClock) sessPaintClock();
      renderSessionBody(scr);
      const card = list.querySelector('.sess-wrap[data-id="' + id + '"]');
      // 刚加入的动作从卡片顶部看起，别用 nearest 把上一张卡截成从第 3 组开始。
      card?.scrollIntoView?.({ block: "start" });
    });
  });

  const editEl = list.querySelector(".set-edit");
  if (editEl) {
    const ei = parseInt(editEl.dataset.e, 10), si = parseInt(editEl.dataset.s, 10);
    const entry = draft.entries[ei];
    const set = entry.sets[si];
    const row = editEl.previousElementSibling;
    const unit = unitLabel(entry.unit);
    const repaintEditedSet = () => {
      sessionSetCells(set).forEach(([, value], index) => { row.children[index].textContent = value; });
      row.classList.toggle("done", setDone(set));
      row.setAttribute("aria-label", sessionSetLabel(set, unit));
      const showUndo = setDone(set);
      const undo = editEl.querySelector("#stUndo");
      if (showUndo && !undo) {
        const button = el('<button type="button" class="mini-btn" id="stUndo">撤销完成</button>');
        editEl.querySelector(".se-actions").prepend(button);
        button.addEventListener("click", undoCompletion);
      } else if (!showUndo && undo) {
        undo.remove();
      }
      paintProgress();
    };

    // 点一下次数就记下，不再需要「完成」
    const repChips = editEl.querySelector("#stRepsChips");
    repChips.addEventListener("click", ev => {
      const chip = ev.target.closest(".rep-chip");
      if (!chip) return;
      ev.stopPropagation();
      haptic("select");
      set.reps = parseInt(chip.dataset.rep, 10);
      autoMarkSet(set);
      if (!saveDraft()) return;
      renderSessionBody(scr);
      const currentChip = list.querySelector('.rep-chip[data-rep="' + set.reps + '"]');
      atlasFeedback(currentChip, "commit");
      atlasFeedback(list.querySelector(".set-row.open .sr-state"), "check");
      if (ev.detail === 0) currentChip?.focus({ preventScroll: true });
    });
    editEl.querySelector("#stReps").addEventListener("change", event => {
      set.reps = Math.max(0, Math.trunc(Number(event.target.value) || 0));
      autoMarkSet(set);
      if (!saveDraft()) return;
      const reps = setTotalReps(set);
      event.target.value = reps;
      let customChip = repChips.querySelector(".rep-custom");
      if (reps > 0 && !REP_CHIPS.includes(reps)) {
        if (!customChip) {
          customChip = el('<button type="button" class="rep-chip rep-custom"></button>');
          repChips.append(customChip);
        }
        customChip.textContent = reps;
        customChip.dataset.rep = reps;
      } else {
        customChip?.remove();
      }
      repChips.querySelectorAll(".rep-chip").forEach(chip => chip.classList.toggle("on", Number(chip.dataset.rep) === reps));
      repaintEditedSet();
      atlasFeedback(event.target, "commit");
      if (reps > 0) atlasFeedback(row.querySelector(".sr-state"), "check");
    });

    // 重量边输边存：点下一组时数据已经在了
    const wtInp = editEl.querySelector("#stWt");
    const readWt = ev => {
      set.weight = Math.max(0, parseFloat(ev.target.value) || 0);
      return saveDraft();
    };
    wtInp.addEventListener("input", readWt);
    wtInp.addEventListener("change", ev => {
      if (!readWt(ev)) return;
      ev.target.value = fmtWeight(setWeight(set));
      repaintEditedSet();
      atlasFeedback(ev.target, "commit");
    });

    function undoCompletion() {
      // 撤销完成要回到参考底稿，而不是把本轮改过的 RIR/重量/次数留成下一轮底稿。
      const prev = referenceHistoryFor(entry, draft.date, entry.equipmentId || null).entry;
      const prevSet = prev ? (prev.sets || []).filter(setDone)[si] : null;
      if (prevSet) {
        set.weight = setWeight(prevSet);
        set.reps = setTotalReps(prevSet);
        set.rir = (prevSet.rir === null || prevSet.rir === undefined) ? null : Number(prevSet.rir);
      }
      set.done = false;
      set.skipped = false;
      sessOpen = null;
      if (!saveDraft()) return;
      renderSessionBody(scr);
    }
    editEl.querySelector("#stUndo")?.addEventListener("click", undoCompletion);

    editEl.querySelectorAll(".rir-chip").forEach(chip => {
      chip.addEventListener("click", ev => {
        ev.stopPropagation();
        haptic("select");
        const r = chip.dataset.r;
        set.rir = (r === "") ? null : parseInt(r, 10);
        if (!saveDraft()) return;
        renderSessionBody(scr);
        const currentChip = list.querySelector(".rir-chip.on");
        atlasFeedback(currentChip, "commit");
        if (ev.detail === 0) currentChip?.focus({ preventScroll: true });
      });
    });

    editEl.querySelector("#stClear").addEventListener("click", ev => {
      ev.stopPropagation();
      haptic("del");
      set.reps = 0;
      set.weight = 0;
      set.rir = null;
      set.done = false;
      set.skipped = false;
      if (!saveDraft()) return;
      renderSessionBody(scr);
    });

    editEl.querySelector("#stDel").addEventListener("click", ev => {
      ev.stopPropagation();
      if (entry.sets.length <= 1) { haptic("error"); toast("至少保留一组"); return; }
      const remove = () => {
        const wasDone = setDone(set);
        const removedIndex = si;
        const removedSet = JSON.parse(JSON.stringify(set));
        sessSetUndo = null;
        if (sessUndoTimer) { clearTimeout(sessUndoTimer); sessUndoTimer = null; }
        if (!removeSetFromEntry(entry, si)) { haptic("error"); return; }
        haptic("del");
        sessOpen = null;
        if (!saveDraft()) return;
        if (wasDone) {
          const undo = { draftId: draft.id, entryId: entry.id, index: removedIndex, set: removedSet, ts: Date.now() };
          sessSetUndo = undo;
          sessUndoTimer = setTimeout(() => {
            if (sessSetUndo === undo) sessSetUndo = null;
            const bar = scr.querySelector(".sess-undo");
            if (bar) bar.remove();
          }, 12000);
        }
        renderSessionBody(scr);
      };
      // TR-08：已确认组不是误触可直接消失的；先确认，再删。
      if (setDone(set)) {
        openConfirmSheet({
          title: "删除已完成的一组？",
          desc: "第 " + (si + 1) + " 组已确认，删除后会从本次草稿移除。",
          okText: "删除该组",
          danger: true,
          onOk: remove
        });
      } else remove();
    });
  }

  // 左滑把已激活的卡片退回候选池（本次不做这个动作）
  attachSwipeDelete(list, {
    wrapSelector: ".sess-wrap",
    contentSelector: ".sess-card",
    onDelete: id => {
      const entry = draft.entries.find(e => e.id === id);
      openConfirmSheet({
        title: "本次不做这个动作",
        desc: entry ? "「" + entry.name + "」会退回下面的可选动作，本次训练不记录它。" : "",
        okText: "退回",
        danger: false,
        onOk: () => {
          if (sessSetUndo && sessSetUndo.entryId === id) {
            sessSetUndo = null;
            if (sessUndoTimer) { clearTimeout(sessUndoTimer); sessUndoTimer = null; }
          }
          deactivateDraftEntry(draft, id);
          sessOpen = null;
          if (!saveDraft()) return;
          renderSessionBody(scr);
        }
      });
    }
  });

  // 长按拖动调整已激活动作的顺序
  attachDragSort(list, {
    itemSelector: ".sess-wrap",
    enabled: true,
    ignoreSelector: "button:not(.set-row), input, .no-drag",
    onBeforeDrag: () => {
      sessOpen = null;
      list.querySelectorAll(".set-edit").forEach(n => n.remove());
      list.querySelectorAll(".set-row.open").forEach(row => {
        row.classList.remove("open");
        row.setAttribute("aria-expanded", "false");
      });
    },
    onReorder: ids => {
      if (reorderActiveEntries(draft, ids) && saveDraft()) renderSessionBody(scr);
    }
  });
  paintSessionUndo(scr, draft, saveDraft);
}

// D-12：已确认组删除成功后的一次性撤销条（不把删除变成无确认；确认后仍有退路）。
function paintSessionUndo(scr, draft, saveDraft) {
  scr.querySelectorAll(".sess-undo").forEach(node => node.remove());
  const undo = sessSetUndo;
  if (!undo || !draft || undo.draftId !== draft.id) return;
  if (Date.now() - undo.ts >= 12000) { sessSetUndo = null; return; }
  const bar = el('<div class="sess-undo" role="region" aria-label="撤销删除"><span role="status">已删除第 ' +
    (undo.index + 1) + ' 组</span><button type="button" class="sess-undo-btn">撤销</button></div>');
  bar.querySelector(".sess-undo-btn").addEventListener("click", event => {
    event.stopPropagation();
    const cur = sessSetUndo;
    if (!cur || !state.draft || cur.draftId !== state.draft.id) return;
    const target = state.draft.entries.find(item => item.id === cur.entryId);
    const active = (state.draft.activeIds || []).indexOf(cur.entryId) >= 0;
    if (!target || !active) {
      haptic("error");
      toast("动作已退回，无法撤销");
      sessSetUndo = null;
      if (sessUndoTimer) { clearTimeout(sessUndoTimer); sessUndoTimer = null; }
      renderSessionBody(scr);
      return;
    }
    sessSetUndo = null;
    if (sessUndoTimer) { clearTimeout(sessUndoTimer); sessUndoTimer = null; }
    if (!restoreSetToEntry(target, cur.index, cur.set)) { haptic("error"); return; }
    sessOpen = null;
    if (!saveDraft()) { sessSetUndo = cur; renderSessionBody(scr); return; }
    haptic("select");
    toast("已恢复第 " + (cur.index + 1) + " 组");
    renderSessionBody(scr);
  });
  scr.appendChild(bar);
}

function finishSession(scr) {
  const draft = state.draft;
  if (!draft) return;
  const done = draftCompletedSets(draft);
  if (!done) {
    openConfirmSheet({
      title: "还没有完成任何一组",
      desc: "继续训练，还是放弃这次训练？",
      okText: "放弃这次训练",
      danger: true,
      onOk: () => {
        const currentDraft = state.draft;
        state.draft = null;
        if (!saveState()) {
          state.draft = currentDraft;
          return;
        }
        navigate("records", null, { replace: true, resetStack: true });
      }
    });
    return;
  }
  const log = finalizeDraft(draft);
  if (!log) { toast("没有可保存的记录"); return; }
  const previousLogs = state.logs;
  state.logs = [log, ...JSON.parse(JSON.stringify(previousLogs))];
  // 补录/同日多场：先按训练日期新→旧，再按真实开始时刻 openedAt 新→旧（startAt 对补录固定在 12:00）。
  state.logs.sort((a, b) => logDate(b).localeCompare(logDate(a)) || historyLogTime(b) - historyLogTime(a));
  state.draft = null;
  recalcPRs();                                        // PR 整表重算（补录也落回历史位置算，不只是给这条打标）
  if (!saveState()) {
    state.logs = previousLogs;
    state.draft = draft;
    return;
  }
  sessOpen = null;
  autoBackup();                                       // 静默自动备份一份（安卓端保留最近 7 份）
  stopScreenTimer();
  haptic("save");
  navigate("summary", { id: log.id }, { replace: true });
}

// ============================================================
// 首页训练日历（年 / 月 / 周）
// ============================================================
// v5.5：记录页默认落在周视图（周覆盖更精致）；date 为 "YYYY-MM-DD"，null = 今天。
let calView = { view: "week", date: null };
let calMoveDir = 0;                             // 月/周切换方向：+1 下一周期，-1 上一周期，0 淡入

function calSelDate() { return calView.date || fmtDateFull(Date.now()); }
function calShiftDate(dateStr, days) {
  const d = parseDateStr(dateStr);
  return dateStrOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12));
}
function weekdayName(wd) { return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][wd] || ""; }

function calendarControlsHTML() {
  const views = [["year", "年"], ["month", "月"], ["week", "周"]];
  return '<div class="calendar-header"><div class="calendar-controls"><div class="cal-bar">' +
      '<div class="cal-title" id="calTitle"></div>' +
      '<button class="icon-btn cal-nav" id="calPrev" aria-label="上一周期">' + ICONS.chevL + '</button>' +
      '<button class="icon-btn cal-nav" id="calNext" aria-label="下一周期">' + ICONS.chevR + '</button>' +
    '</div><div class="cal-tabs" id="calTabs">' +
      views.map(t =>
        '<button type="button" class="ct' + (calView.view === t[0] ? " on" : "") + '" data-v="' + t[0] + '">' + t[1] + '</button>'
      ).join("") +
    '</div><button class="cal-today" id="calToday">今天</button>' +
    '</div><div class="journal-shoulder" aria-hidden="true"></div></div>' +
    '<div class="cal-status" id="calSub"></div><div class="cal-body" id="calBody"></div>';
}

function bindCalendarControls(scr) {
  scr.querySelectorAll("#calTabs .ct").forEach(t => {
    t.addEventListener("click", () => {
      if (calView.view === t.dataset.v) return;
      haptic("select");
      calView.view = t.dataset.v;
      journalDate = null;
      renderCalendarBody(scr);
      renderRecordsBody(scr);
    });
  });
  scr.querySelector("#calPrev").addEventListener("click", () => { haptic("tap"); calStep(scr, -1); });
  scr.querySelector("#calNext").addEventListener("click", () => { haptic("tap"); calStep(scr, 1); });
  scr.querySelector("#calToday").addEventListener("click", () => {
    haptic("select");
    calView.date = null;
    journalDate = calSelDate();
    renderRecordsBody(scr);
    renderCalendarBody(scr);
  });
  bindCalendarSwipe(scr);
}

// v5.3：日历上左右滑切周期（月视图切月、周视图切周）；点日期/箭头仍保持原有语义。
function bindCalendarSwipe(scr) {
  const cal = scr.querySelector(".journal-calendar");
  if (!cal || cal.__calSwipeAttached) return;
  cal.__calSwipeAttached = true;
  bindHorizontal(cal, {
    ignore: target => !!(target.closest("#calPrev, #calNext, #calTabs .ct, #calToday")),
    onMove: () => {},
    onEnd: dx => {
      if (Math.abs(dx) < 42) return;
      if (calView.view !== "month" && calView.view !== "week") return;
      haptic("select");
      swallowNextClick(cal);
      calStep(scr, dx < 0 ? 1 : -1);
    }
  });
}

// 上一个/下一个：年视图翻年、月视图翻月、周视图翻周
function calStep(scr, dir) {
  const cur = calSelDate();
  const d = parseDateStr(cur);
  let next;
  if (calView.view === "year") next = dateStrOf(new Date(d.getFullYear() + dir, d.getMonth(), 1, 12));
  else if (calView.view === "month") next = dateStrOf(new Date(d.getFullYear(), d.getMonth() + dir, 1, 12));
  else next = calShiftDate(cur, dir * 7);
  calView.date = next;
  journalDate = null;
  calMoveDir = dir;
  renderCalendarBody(scr);
  renderRecordsBody(scr);
}

function renderCalendarBody(scr) {
  const sel = calSelDate();
  const todayKey = fmtDateFull(Date.now());
  const d = parseDateStr(sel);
  scr.querySelector("#journalYear").textContent = d.getFullYear();
  scr.dataset.calendarView = calView.view;
  const artEl = scr.querySelector(".journal-shoulder");
  const monthArt = calView.view === "month" ? journalSketchForMonth(d.getMonth() + 1) : "";
  if (artEl && monthArt) {
  artEl.style.backgroundImage = 'url("' + monthArt + '")';
  artEl.style.backgroundSize = "cover";
  // v5.3：4/10 月新素描是“头→髋/手”的完整动作叙事，横幅取景上移到 0% 保留头部与姿态；
  // 其余月份沿用 v5.2 已认可的 58% 24%。
  artEl.style.backgroundPosition = ({ 4: "58% 0%", 10: "58% 0%" })[d.getMonth() + 1] || "58% 24%";
    artEl.style.backgroundRepeat = "no-repeat";
    artEl.dataset.art = monthArt;
  }
  scr.querySelector("#calToday").hidden = sel === todayKey;
  const dayMap = {};
  groupLogsByDate(state.logs || []).forEach(g => { dayMap[g.date] = g; });
  const trainedDates = Object.keys(dayMap);

  scr.querySelectorAll("#calTabs .ct").forEach(t => t.classList.toggle("on", t.dataset.v === calView.view));

  const title = scr.querySelector("#calTitle");
  const sub = scr.querySelector("#calSub");
  const body = scr.querySelector("#calBody");
  let html = "", subTxt = "";

  if (calView.view === "month") {
    const y = d.getFullYear(), m = d.getMonth() + 1;
    const ym = y + "-" + pad2(m);
    const trained = trainedDates.filter(k => k.slice(0, 7) === ym).length;
    title.innerHTML = '<strong>' + m + '</strong><span>月</span>';
    subTxt = trained ? "本月训练 " + trained + " 天" : "本月暂无训练";
    html = '<div class="cal-wd">' + ["一", "二", "三", "四", "五", "六", "日"].map(w => "<span>" + w + "</span>").join("") + '</div>' +
      '<div class="cal-grid">' + monthCells(y, m, true).map(k => {
        if (!k) return '<div class="cal-cell empty"></div>';
        const has = !!dayMap[k];
        const selected = k === journalDate || (!journalDate && !calView.date && k === todayKey);
        const cls = "cal-cell cal-day" + (has ? " has" : "") + (k === todayKey ? " today" : "") +
          (k > todayKey ? " future" : "") + (selected ? " sel" : "");
        return '<button type="button" class="' + cls + '" data-date="' + k + '" aria-label="' + fmtDateShort(k) + (has ? '，有训练' : '') + '" aria-pressed="' + selected + '"><span class="cd-n">' + parseInt(k.slice(8), 10) + '</span><span class="cd-dot"></span></button>';
      }).join("") + '</div>' +
      '<div class="cal-note">有圆点的日期有训练记录</div>';
  } else if (calView.view === "year") {
    const y = d.getFullYear();
    const trainedDays = trainedDates.filter(k => k.slice(0, 4) === String(y)).length;
    title.textContent = y + " 年";
    subTxt = "全年训练 " + trainedDays + " 天";
    html = '<div class="yr-grid yr-ledger">';
    for (let m = 1; m <= 12; m++) {
      const ym = y + "-" + pad2(m);
      const cnt = trainedDates.filter(k => k.slice(0, 7) === ym).length;
      const days = monthCells(y, m, true).filter(Boolean);
      html += '<button type="button" class="yr-cell' + (cnt ? " has" : "") + '" data-m="' + m + '" aria-label="' + m + '月' + (cnt ? '，' + cnt + '天训练' : '') + '">' +
        '<span class="yr-m">' + m + '<small>月</small></span>' +
        '<span class="yr-mini">' + days.map(k => '<i class="' + (dayMap[k] ? "on" : "") + '"></i>').join("") + '</span>' +
        '<span class="yr-c">' + (cnt ? cnt + " 天" : "") + '</span>' +
      '</button>';
    }
    html += '</div>';
  } else {
    const start = weekMondayOf(d);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 12);
    title.textContent = fmtDateShort(dateStrOf(start)) + " – " + fmtDateShort(dateStrOf(end));
    subTxt = "本周";
    html = '<div class="journal-week">';
    for (let i = 0; i < 7; i++) {
      const dd = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12);
      const k = dateStrOf(dd);
      const g = dayMap[k];
      const selectedWeekDay = k === journalDate || (!journalDate && !calView.date && k === todayKey);
      html += '<button type="button" class="cal-cell cal-day' + (g ? ' has' : '') + (selectedWeekDay ? ' sel' : '') +
        (k === todayKey ? ' today' : '') + '" data-date="' + k + '" aria-label="' + fmtDateShort(k) +
        (g ? '，有训练' : '') + '" aria-pressed="' + selectedWeekDay + '">' +
        '<small>' + weekdayName(dd.getDay()) + '</small><span class="cd-n">' + dd.getDate() + '</span><span class="cd-dot"></span></button>';
    }
    html += '</div>';
    html += reviewWeekCoverage(reviewWeekStats(dateStrOf(start)));
  }

  sub.textContent = subTxt;
  body.innerHTML = html;
  const moveDir = calMoveDir;
  calMoveDir = 0;
  body.classList.remove("cal-swap", "cal-swap-next", "cal-swap-prev");
  void body.offsetWidth;                 // 重启动画：翻月/切周只动日历局部，不整屏滑入
  body.classList.add(moveDir > 0 ? "cal-swap-next" : moveDir < 0 ? "cal-swap-prev" : "cal-swap");

  // 点日期 → 看当天的训练记录
  body.querySelectorAll("[data-date]").forEach(cell => {
    cell.addEventListener("click", () => {
      haptic("tap");
      calView.date = cell.dataset.date;
      journalDate = journalDate === calView.date ? null : calView.date;
      renderCalendarBody(scr);
      renderRecordsBody(scr);
    });
  });
  // 年视图：点月份 → 切到该月的月视图
  body.querySelectorAll(".yr-cell").forEach(cell => {
    cell.addEventListener("click", () => {
      haptic("select");
      calView.date = dateStrOf(new Date(d.getFullYear(), parseInt(cell.dataset.m, 10) - 1, 1, 12));
      calView.view = "month";
      journalDate = null;
      renderCalendarBody(scr);
      renderRecordsBody(scr);
    });
  });
}

// 某一天的训练记录（从日历点进来）
function daySessionsHTML(day) {
  let actionNo = 0;
  return day.logs.slice().sort((a, b) => (a.openedAt || a.startAt) - (b.openedAt || b.startAt))
    .map(log => '<section class="day-session"><div class="hist-date">' + esc((log.parts || []).join(" · ")) +
      ' · ' + logSetCount(log) + ' 组' + (day.logs.length > 1 ? '<button type="button" class="mini-btn day-delete-session"' +
        ' data-log="' + esc(log.id) + '">删除本场</button>' : '') + '</div>' + (log.entries || []).map(entry => {
        const done = entry.sets.filter(setDone);
        if (!done.length) return "";
        actionNo += 1;
        const mapping = reviewExerciseMapping(entry);
        const primaryIds = mapping.primary || [];
        const muscleId = primaryIds[0] || "";
        const muscleName = (muscleId && reviewMuscle(muscleId)) ? reviewMuscle(muscleId).name : entry.part;
        const localSrc = muscleId ? reliefSrcForMuscle(muscleId) : "";
        const localMasks = localSrc ? primaryIds.filter(id => reliefSrcForMuscle(id) === localSrc)
          .map(id => reliefMaskForMuscle(id)).filter(Boolean) : [];
        return '<article class="la-block day-action" data-action-name="' + esc(entry.name) + '">' +
          '<div class="day-action-head"><span class="day-action-no">' + pad2(actionNo) + '</span>' +
            '<div class="day-action-title">' +
              (entry.exerciseId ? '<button type="button" class="la-name day-exercise" data-id="' + esc(entry.exerciseId) + '">' + esc(entry.name) + '</button>' :
                '<span class="la-name">' + esc(entry.name) + '</span>') +
              '<span class="day-action-sets"><b>' + done.length + '</b> 组</span>' +
            '</div>' +
            '<span class="la-vol">' + entryVolumeDisplay(entry).text + '</span></div>' +
          '<div class="day-figures">' +
            '<figure class="day-muscle-fig">' + (localSrc
              ? '<div class="day-muscle-stage"><img src="' + esc(localSrc) + '" alt="' + esc(muscleName) + ' 目标肌群高亮" loading="lazy">' +
                localMasks.map(mask => '<span class="atlas-tint" style="--atlas-mask:url(\'' + mask + '\')" aria-hidden="true"></span>' +
                  '<span class="atlas-tint atlas-tint-soft" style="--atlas-mask:url(\'' + mask + '\')" aria-hidden="true"></span>').join("") + '</div>'
              : '<span class="fig-empty" aria-hidden="true"></span>') + '</figure>' +
            '<div class="day-equipment-fig">' + (entry.planItemId ? esc([entry.equipmentId,entry.variant,entry.basis].filter(Boolean).join(" · ") || "未标设备") : equipmentPickHTML(entry, 'data-log="' +
              esc(log.id) + '" data-entry="' + esc(entry.id) + '"', 'record-equipment day-equipment-pick')) + '</div>' +
          '</div>' +
          setsTableHTML(done, entry.unit) +
        '</article>';
      }).join("") + '</section>').join("");
}

function bindDayRails(scr) {
  const actions = Array.from(scr.querySelectorAll(".day-action"));
  if (actions.length < 2) return;
  const list = scr.querySelector(".card-list");
  const title = scr.querySelector("#dayJumpTitle");
  const rails = ["左", "右"].map((side, i) => {
    const rail = el('<input class="day-rail ' + (i ? 'day-rail-right' : 'day-rail-left') + '" type="range" min="1" max="' +
      actions.length + '" value="1" aria-label="' + side + '侧动作定位">');
    scr.appendChild(rail);
    return rail;
  });
  list.classList.add("day-with-rails");
  let current = 0;
  const paint = index => {
    const text = (index + 1) + '/' + actions.length + ' · ' + actions[index].dataset.actionName;
    title.textContent = text;
    rails.forEach(rail => {
      rail.value = index + 1;
      rail.setAttribute("aria-valuetext", text);
    });
  };
  rails.forEach(rail => rail.addEventListener("input", () => {
    const index = Number(rail.value) - 1;
    const action = actions[index];
    if (index !== current && state.ui.haptics !== false) haptic("tap");
    current = index;
    paint(index);
    list.scrollTop += action.getBoundingClientRect().top - list.getBoundingClientRect().top - 8;
  }));
  list.addEventListener("scroll", () => {
    const top = list.getBoundingClientRect().top + 24;
    const index = actions.findIndex(action => action.getBoundingClientRect().bottom > top);
    if (index < 0 || index === current) return;
    current = index;
    if (state.ui.haptics !== false) haptic("tap");
    paint(current);
  }, { passive: true });
  paint(current);
}

function renderDay(root, params) {
  const date = params.date;
  const day = groupLogsByDate(state.logs || []).find(g => g.date === date);
  const parts = day ? dayParts(day.logs) : [];
  const scr = el('<div class="screen"></div>');
  scr.innerHTML =
    '<div class="topbar">' +
      '<button class="icon-btn" id="dayBack">' + ICONS.back + '</button>' +
      '<div class="title">' + fmtDateShort(date) + '<div class="subtitle" id="dayJumpTitle" aria-live="polite">' + (parts.length ? esc(parts.join(" + ")) : "训练记录") + '</div></div>' +
      '<div style="width:38px"></div>' +
    '</div>' +
    '<div class="card-list">' +
      (day
        ? '<div class="log-card glass day-view day-view-v52">' + daySessionsHTML(day) + '<div class="lc-foot">' + dayFootText(day) + '</div></div>'
        : '<div class="empty-hint">这一天没有训练记录</div>') +
    '</div>';
  if (state.plans?.some(p => p.date === date)) {
    const link = el('<button class="mini-btn">查看原计划与执行反馈 ›</button>');
    link.onclick = () => navigate('planHistory',{date});
    scr.querySelector('.card-list').prepend(link);
  }
  scr.querySelector("#dayBack").addEventListener("click", () => { haptic("tap"); back(); });
  scr.querySelectorAll(".day-exercise").forEach(button =>
    button.addEventListener("click", () => navigate("exDetail", { id: button.dataset.id })));
  scr.querySelectorAll(".day-delete-session").forEach(button => button.addEventListener("click", () => {
    const log = findLog(button.dataset.log);
    if (!log) return;
    openConfirmSheet({
      title: "删除本场训练",
      desc: fmtDateShort(date) + " · " + (log.parts || []).join(" · ") + " · " + logSetCount(log) + " 组",
      okText: "删除本场",
      danger: true,
      onOk: () => { if (deleteLog(log.id)) navigate("day", params, { replace: true }); }
    });
  }));
  scr.querySelectorAll(".record-equipment").forEach(button => {
    button.addEventListener("click", event => {
      event.stopPropagation();
      const log = findLog(button.dataset.log);
      const entry = log && (log.entries || []).find(item => item.id === button.dataset.entry);
      if (!entry) return;
      openEquipmentSheet({
        current: entry.equipmentId || "",
        options: equipmentOptions(entry),
        allowNone: true,
        onPick: picked => {
          if ((picked || "") === (entry.equipmentId || "")) return;
          if (setRecordedEquipment(button.dataset.log, button.dataset.entry, picked || null)) {
            haptic("save");
            toast("已保存器械");
            navigate("day", params, { replace: true });
          }
        }
      });
    });
  });
  root.appendChild(scr);
  bindDayRails(scr);
  return scr;
}

// ============================================================
// 界面十一: 训练统计（纯事实汇总，不做建议）
// ============================================================
function weekBarsSVG(weekly) {
  const W = 320, H = 118, padX = 8, base = 92, top = 16;
  const n = weekly.length || 1;
  const max = Math.max(1, Math.max.apply(null, weekly.map(w => w.count)));
  const step = (W - padX * 2) / n;
  const bw = Math.min(24, step * 0.56);
  let bars = "";
  weekly.forEach((w, i) => {
    const x = padX + step * i + (step - bw) / 2;
    const h = (base - top) * (w.count / max);
    const y = base - h;
    if (h > 0) {
      const r = Math.min(3, h, bw / 2), right = x + bw;
      const path = "M " + x + " " + base + " V " + (y + r) + " A " + r + " " + r + " 0 0 1 " + (x + r) + " " + y +
        " H " + (right - r) + " A " + r + " " + r + " 0 0 1 " + right + " " + (y + r) + " V " + base + " Z";
      bars += '<path class="st-chart-bar" d="' + path + '" fill="var(--accent)" fill-opacity="' + (w.isThis ? "1" : ".67") + '"/>';
      bars += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (y - 4).toFixed(1) +
        '" font-size="9" fill="var(--text)" text-anchor="middle">' + w.count + '</text>';
    }
    bars += '<text class="st-chart-week" x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 8) +
      '" font-size="8" fill="var(--text-dim)" text-anchor="middle">' + (w.isThis ? "本周" : esc(w.label)) + '</text>';
  });
  const accessibleLabel = weekly.map(w => (w.isThis ? "本周" : w.label) + " " + w.count + " 次").join("，");
  return '<svg class="st-week-chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img">' +
    '<title>' + esc(accessibleLabel) + '</title>' +
    '<line x1="' + padX + '" y1="' + base + '" x2="' + (W - padX) + '" y2="' + base + '" stroke="var(--glass-border)" stroke-width="1"/>' +
    bars + '</svg>';
}

function statsBodyHTML() {
  const ov = statsOverview();
  let html = "";

  if (!ov.sessions) {
    html += '<div class="empty-hint">还没有训练记录<br>统计会从第一次训练开始累计</div>';
  } else {
    // 1. 累计
    const volTxt = ov.volumeKg > 0.001 ? fmtVolume(ov.volumeKg) : "—";
    html += '<div class="st-grid">' +
      '<div class="st-cell glass"><div class="st-val accent">' + ov.days + '<span class="st-unit"> 天</span></div><div class="st-lbl">训练天数</div></div>' +
      '<div class="st-cell glass"><div class="st-val">' + ov.sessions + '<span class="st-unit"> 次</span></div><div class="st-lbl">训练次数</div></div>' +
      '<div class="st-cell glass"><div class="st-val">' + ov.totalSets + '<span class="st-unit"> 组</span></div><div class="st-lbl">累计组数</div></div>' +
      '<div class="st-cell glass"><div class="st-val">' + volTxt + '</div><div class="st-lbl">累计容量' +
        (ov.plateSets ? "（另有 " + ov.plateSets + " 组按片）" : "") + '</div></div>' +
    '</div>';

    // 2. 部位分布（按组数）
    const maxPart = Math.max.apply(null, ov.byPart.map(p => p.sets).concat([1]));
    html += '<div class="st-card glass">' +
      '<div class="st-card-title"><span>部位分布</span><span class="st-card-sub">按组数</span></div>' +
      ov.byPart.map(p =>
        '<div class="st-part"><span class="p-name">' + esc(p.part) + '</span>' +
          '<div class="p-track"><div class="p-fill" style="width:' + Math.round(p.sets / maxPart * 100) + '%"></div></div>' +
          '<span class="p-val">' + p.sets + ' 组 · ' + Math.round(p.sets / ov.totalSets * 100) + '%</span>' +
        '</div>').join("") +
    '</div>';

    // 3. 近 8 周训练次数
    const wkTotal = ov.weekly.reduce((n, w) => n + w.count, 0);
    html += '<div class="st-card glass">' +
      '<div class="st-card-title"><span>近 8 周训练次数</span><span class="st-card-sub">共 ' + wkTotal + ' 次</span></div>' +
      weekBarsSVG(ov.weekly) +
    '</div>';

    // 4. 近 6 个月训练天数
    const maxMo = Math.max.apply(null, ov.monthly.map(m => m.days).concat([1]));
    const moTotal = ov.monthly.reduce((n, m) => n + m.days, 0);
    html += '<div class="st-card glass">' +
      '<div class="st-card-title"><span>近 6 个月训练天数</span><span class="st-card-sub">共 ' + moTotal + ' 天</span></div>' +
      ov.monthly.map(m =>
        '<div class="st-mo-row"><span class="st-mo-lbl">' + esc(m.label) + '</span>' +
          '<div class="p-track"><div class="p-fill" style="width:' + (m.days ? Math.max(4, Math.round(m.days / maxMo * 100)) : 0) + '%"></div></div>' +
          '<span class="st-mo-val">' + m.days + ' 天</span>' +
        '</div>').join("") +
    '</div>';

    // 5. 最常练的动作
    html += '<div class="st-card glass">' +
      '<div class="st-card-title"><span>最常练的动作</span><span class="st-card-sub">按训练天数</span></div>' +
      ov.topExercises.map((e, i) =>
        '<div class="st-top-row"><span class="st-top-name"><span class="st-rank">' + (i + 1) + '</span>' + esc(e.name) +
          ' <span class="st-top-part">' + esc(e.part) + '</span></span>' +
          '<span class="st-top-val">' + e.days + ' 天 · ' + e.sets + ' 组</span></div>').join("") +
    '</div>';

    // 6. 纪录
    html += '<div class="st-card glass">' +
      '<div class="st-card-title"><span>纪录</span><span class="st-card-sub">历史最好</span></div>' +
      '<div class="st-rec-row"><span>单日最高容量</span><span class="st-rec-val">' +
        (ov.bestDay ? fmtVolume(ov.bestDay.volumeKg) + ' <small>' + fmtDateShort(ov.bestDay.date) + '</small>' : '—') + '</span></div>' +
      '<div class="st-rec-row"><span>最长连续训练</span><span class="st-rec-val">' + ov.bestStreak + ' 天</span></div>' +
      '<div class="st-rec-row"><span>当前连续</span><span class="st-rec-val">' + ov.streak + ' 天</span></div>' +
    '</div>';

    html += '<div class="st-foot">只统计已完成的组；按「片」记录的组计入组数，不计入 kg 容量</div>';
  }
  return html;
}

function renderStats(root) {
  const scr = el('<div class="screen"><div class="topbar"><button class="icon-btn" id="stBack" aria-label="返回">' +
    ICONS.back + '</button><div class="title">训练统计</div></div><div class="card-list" id="statsBody">' +
    statsBodyHTML() + '</div></div>');
  scr.querySelector("#stBack").addEventListener("click", () => { haptic("tap"); back(); });
  root.appendChild(scr);
  return scr;
}

// ============================================================
// 通用弹层
// ============================================================
function showSheetEl(mask, sheet) {
  sheet.__opener = document.activeElement;
  const show = () => {
    if (!sheet.isConnected || sheet.dataset.closing) return;
    mask.classList.add("show");
    sheet.classList.add("show");
  };
  if (atlasEffects.reduced() || typeof window.requestAnimationFrame !== "function") show();
  else window.requestAnimationFrame(show);
}

function closeSheetEl(mask, sheet) {
  if (sheet.dataset.closing) return false;
  sheet.dataset.closing = "true";
  mask.classList.remove("show");
  sheet.classList.remove("show");
  if (sheet.contains(document.activeElement)) {
    document.activeElement.blur();
    if (sheet.__opener?.isConnected) sheet.__opener.focus({ preventScroll: true });
  }
  // 允许新弹层同帧出现。退场节点既不接收事件，也不占用其控件 ID。
  sheet.querySelectorAll("button[id]").forEach(node => node.removeAttribute("id"));
  sheet.inert = true;
  sheet.setAttribute("aria-hidden", "true");
  const remove = () => { mask.remove(); sheet.remove(); };
  if (atlasEffects.reduced()) remove();
  else setTimeout(remove, 220);
  return true;
}

// ---------- 检查更新（GitHub Releases；应用内下载安装） ----------
let updateChecking = false;

// v5.4：应用内更新的下载进度弹窗。原生每 ~180ms 通过 window.__atlasUpdateProgress
// 回传 {phase, bytes, total, speed, message}；JS 只负责呈现，不参与下载。
let updateProgress = null;

function upgFmtBytes(n) {
  const b = Math.max(0, Number(n) || 0);
  if (b >= 1048576) return (b / 1048576).toFixed(1) + " MB";
  if (b >= 1024) return Math.round(b / 1024) + " KB";
  return Math.round(b) + " B";
}

function upgFmtSpeed(bps) {
  const n = Number(bps) || 0;
  if (n >= 1048576) return (n / 1048576).toFixed(1) + " MB/s";
  if (n >= 1024) return Math.round(n / 1024) + " KB/s";
  return Math.round(n) + " B/s";
}

function upgFmtEta(seconds) {
  const s = Math.max(0, Math.ceil(Number(seconds) || 0));
  if (s < 1) return "即将完成";
  if (s < 60) return "约 " + s + " 秒";
  return "约 " + Math.floor(s / 60) + " 分 " + String(s % 60).padStart(2, "0") + " 秒";
}

// 把原生异常翻成用户能执行的一句话；保留 HTTP 状态方便排查。
function upgReadableError(message) {
  const m = String(message || "").trim();
  if (!m) return "未能完成更新，请重试。";
  if (/^HTTP\s*403\b/i.test(m)) return "HTTP 403 · 服务器拒绝了下载请求。";
  if (/^HTTP\s*404\b/i.test(m)) return "HTTP 404 · 安装包不存在。";
  if (/^HTTP\s*\d+\b/i.test(m)) return m + " · 服务器暂时无法响应，请稍后重试。";
  if (/timeout|timed out|connect|resolve|network|failed to connect|unable to resolve/i.test(m)) return "网络连接失败，请检查网络后重试。";
  if (/安装包不完整/.test(m)) return "安装包不完整，请重新下载。";
  if (/安装包大小不一致/.test(m)) return "安装包大小不一致，请重新下载。";
  return m;
}

function closeUpdateProgress() {
  const st = updateProgress;
  if (!st) return;
  updateProgress = null;
  if (st.cancelTimer) { clearTimeout(st.cancelTimer); st.cancelTimer = null; }
  st.sheet.removeAttribute("aria-modal");
  st.sheet.inert = true;
  if(st.app && !st.wasInert) st.app.inert = false;
  if(st.origin && st.origin.isConnected) st.origin.focus({preventScroll:true});
  closeSheetEl(st.mask, st.sheet);
}

function upgActionsHTML(actions) {
  return actions.map(a => '<button type="button" class="' + (a.primary ? "ok-btn" : "mini-btn") + '" id="' + a.id + '">' + esc(a.label) + '</button>').join("");
}

function upgRender(st) {
  const {phase, el:e, sheet} = st;
  const total = st.total > 0 ? st.total : Math.max(0, +st.info.apkSize || 0);
  const done = phase === "verifying" || phase === "installer";
  const active = phase === "downloading";
  const busy = phase === "preparing" || phase === "cancelling" || (active && !total);
  const pct = done ? 100 : total ? Math.min(100,Math.max(0,Math.floor(st.bytes*100/total))) : 0;
  const size = total ? upgFmtBytes(total) : "";
  const next = "下载并校验后自动打开系统安装器。";
  const copy = {
    preparing:["正在更新","准备下载",next],
    downloading:["正在更新","下载中",next],
    verifying:["正在校验安装包","下载完成","校验通过后将打开系统安装器。"],
    installer:["请完成安装","下载完成","请在系统安装器中点「安装」。\n如已关闭，可重新打开。"],
    cancelling:["正在取消…","正在停止下载","请稍候。"],
    permission:["需要安装权限","请允许「修身策」安装未知应用。","授权后返回，点「继续更新」。"],
    cancelled:["已取消更新","本次没有安装任何内容。","当前版本不受影响。"],
    error:["更新失败",st.message || "未能完成更新，请重试。","当前版本不受影响。"]
  }[phase];
  if (!copy) return;
  const changed = sheet.dataset.phase !== phase;
  sheet.dataset.phase = phase;
  const put = (node,value) => { if(node.textContent !== value) node.textContent = value; };
  put(e.title,copy[0]); put(e.sub,copy[1]); put(e.note,copy[2]);
  e.meter.hidden = !(busy || active || done);
  put(e.pct,busy ? "…" : String(pct));
  put(e.pctUnit,busy ? "" : "%");
  const bytes = active ? upgFmtBytes(total ? Math.min(st.bytes,total) : st.bytes) : "";
  put(e.bytes,active ? bytes + (size ? " / " + size : " 已下载") : size ? (done ? "已下载 " : "安装包 ") + size : "");
  put(e.speed,active ? (st.speed > 0 ? upgFmtSpeed(st.speed) : "速度待测") : "");
  const eta = active && total > st.bytes && st.speed > 0 ? (total-st.bytes)/st.speed : 0;
  put(sheet.querySelector(".upg-eta"),eta ? "剩余" + (eta>=3600 ? "约 " + Math.ceil(eta/3600) + " 小时" : upgFmtEta(eta)) : "");
  e.rail.classList.toggle("is-indet",busy);
  e.fill.style.width = busy ? "" : pct + "%";
  if (busy) e.rail.removeAttribute("aria-valuenow");
  else e.rail.setAttribute("aria-valuenow",String(pct));
  if (!changed) return;
  put(sheet.querySelector(".upg-live"),copy[0]+"。"+copy[1]+" "+copy[2]);
  const hadFocus = e.actions.contains(document.activeElement);
  const actions = [];
  if (phase === "permission") {
    actions.push({ id: "upgClose", label: "关闭", onClick: closeUpdateProgress });
    actions.push({ id: "upgContinue", label: "继续更新", primary: true, onClick: () => upgStartDownload(st) });
  } else if (phase === "downloading" || phase === "preparing") {
    actions.push({ id: "upgCancel", label: "取消下载", onClick: () => upgCancel(st) });
  } else if (phase === "installer") {
    actions.push({ id: "upgClose", label: "关闭", onClick: closeUpdateProgress });
    actions.push({ id: "upgReinstall", label: "重新打开安装器", primary: true, onClick: () => upgReinstall(st) });
  } else if (phase === "cancelled" || phase === "error") {
    actions.push({ id: "upgClose", label: "关闭", onClick: closeUpdateProgress });
    actions.push({ id: "upgRetry", label: phase === "error" ? "重试" : "重新下载", primary: true, onClick: () => upgStartDownload(st) });
  }
  e.actions.innerHTML = upgActionsHTML(actions);
  actions.forEach(a => {
    const btn = e.actions.querySelector("#" + a.id);
    if (btn) btn.addEventListener("click", () => { haptic("tap"); a.onClick(); });
  });
  if (hadFocus) sheet.focus({preventScroll:true});
  st.closable = phase === "permission" || phase === "error" || phase === "cancelled" || phase === "installer";
}

function upgCancel(st) {
  if (st.cancelTimer) { clearTimeout(st.cancelTimer); st.cancelTimer = null; }
  const bridge = window.AndroidBridge;
  if (!bridge || typeof bridge.cancelUpdateDownload !== "function") {
    st.phase = "cancelled";
    upgRender(st);
    return;
  }
  st.phase = "cancelling";
  upgRender(st);
  try { bridge.cancelUpdateDownload(); } catch (e) { st.phase = "cancelled"; upgRender(st); return; }
  // 原生正常会立刻回 cancelled；兜底防止旧桥无回传时弹窗卡在取消中。
  st.cancelTimer = setTimeout(() => {
    st.cancelTimer = null;
    if (updateProgress === st && st.phase === "cancelling") { st.phase = "cancelled"; upgRender(st); }
  }, 2200);
}

function upgReinstall(st) {
  const bridge = window.AndroidBridge;
  if (bridge && typeof bridge.installDownloadedApk === "function") {
    try { bridge.installDownloadedApk(st.info.apkName || st.fileName || ""); return; } catch (e) {}
  }
  st.phase = "error";
  st.message = "安装包已不存在，请重新更新";
  upgRender(st);
}

function upgStartDownload(st) {
  const bridge = window.AndroidBridge;
  if (!bridge || typeof bridge.downloadAndInstall !== "function") {
    st.phase = "error";
    st.message = "当前环境不支持应用内更新";
    upgRender(st);
    return;
  }
  st.phase = "preparing";
  st.bytes = 0;
  st.total = Number(st.info.apkSize) || 0;
  st.speed = 0;
  st.lastAt = 0;
  st.lastBytes = 0;
  st.message = "";
  upgRender(st);
  try {
    bridge.downloadAndInstall(st.info.apkUrl, st.info.apkName, st.info.version);
  } catch (e) {
    st.phase = "error";
    st.message = "无法启动下载，请重试";
    upgRender(st);
  }
}

function openUpdateProgress(info) {
  if (updateProgress) closeUpdateProgress();
  hideToast();
  const ticks = Array.from({length:41},(_,i)=>'<i style="left:'+i*2.5+'%"></i>').join("");
  const sheet = el(`
    <div class="sheet glass update-progress-sheet" data-update-progress="true" role="dialog" tabindex="-1" aria-modal="true" aria-labelledby="upgTitle" aria-describedby="upgSub upgNote">
      <div class="upg-head"><span id="upgBadge">${SEAL_MARK}修身策</span><b></b><span>v${esc(info.version)}</span></div>
      <div id="upgTitle"></div>
      <div class="upg-line"><span id="upgSub"></span><span class="upg-eta"></span></div>
      <div id="upgMeter">
        <div class="upg-read">
          <div aria-hidden="true"><span id="upgPct"></span><span id="upgPctUnit"></span></div>
          <div><div id="upgBytes"></div><div id="upgSpeed"></div></div>
        </div>
        <div id="upgRail" role="progressbar" aria-label="安装包下载进度" aria-valuemin="0" aria-valuemax="100">
          <div class="upg-ticks" aria-hidden="true">${ticks}</div>
          <i class="upg-fill" id="upgFill"></i>
          <div class="upg-scale" aria-hidden="true"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
        </div>
      </div>
      <div id="upgNote"></div>
      <div class="sheet-actions upg-actions" id="upgActions"></div>
      <div class="upg-live" role="status" aria-live="polite" aria-atomic="true"></div>
    </div>`);
  const mask = el('<div class="sheet-mask update-progress-mask"></div>');
  document.body.appendChild(mask);
  document.body.appendChild(sheet);
  const st = {
    info: info, phase: "preparing", bytes: 0, total: Number(info.apkSize) || 0, speed: 0,
    lastAt: 0, lastBytes: 0, message: "", fileName: info.apkName || "", closable: false, cancelTimer: null,
    mask: mask, sheet: sheet,
    el: {
      badge: sheet.querySelector("#upgBadge"), title: sheet.querySelector("#upgTitle"), sub: sheet.querySelector("#upgSub"),
      meter: sheet.querySelector("#upgMeter"), pct: sheet.querySelector("#upgPct"), pctUnit: sheet.querySelector("#upgPctUnit"),
      rail: sheet.querySelector("#upgRail"), fill: sheet.querySelector("#upgFill"),
      bytes: sheet.querySelector("#upgBytes"), speed: sheet.querySelector("#upgSpeed"),
      note: sheet.querySelector("#upgNote"), actions: sheet.querySelector("#upgActions")
    }
  };
  updateProgress = st;
  st.app = document.getElementById("app");
  st.origin = document.activeElement;
  if(st.app) { st.wasInert = st.app.inert; st.app.inert = true; }
  sheet.addEventListener("keydown", ev => {
    if(ev.key === "Escape") {
      ev.preventDefault(); ev.stopPropagation();
      if(st.closable) closeUpdateProgress();
    }
    if(ev.key === "Tab") {
      const buttons = Array.from(sheet.querySelectorAll("button"));
      ev.preventDefault();
      const i = buttons.indexOf(document.activeElement);
      (buttons[i<0 ? (ev.shiftKey ? buttons.length-1 : 0) : (i+(ev.shiftKey?-1:1)+buttons.length)%buttons.length] || sheet).focus();
    }
  });
  mask.addEventListener("click", () => { if (st.closable) closeUpdateProgress(); });
  upgRender(st);
  requestAnimationFrame(() => { if(updateProgress !== st) return; mask.classList.add("show"); sheet.classList.add("show"); sheet.focus({preventScroll:true}); });
  upgStartDownload(st);
  return st;
}

function handleAtlasUpdateProgress(raw) {
  let p = raw;
  if (typeof p === "string") { try { p = JSON.parse(p); } catch (e) { return; } }
  const st = updateProgress;
  if (!st || !p || !p.phase) return;
  if (!["preparing","downloading","verifying","installer","permission","cancelled","cancelling","error"].includes(p.phase)) return;
  if (["cancelling","cancelled"].includes(st.phase) && ["downloading","preparing"].includes(p.phase)) return;
  const prev = st.phase;
  if (p.phase === "downloading") {
    const now = Date.now();
    if (p.bytes != null) st.bytes = Math.max(0, Number(p.bytes) || 0);
    if (p.total != null && Number(p.total) > 0) st.total = Number(p.total) || 0;
    let speed = Number(p.speed) || 0;
    if (p.speed == null) {
      if (st.lastAt && now > st.lastAt && st.bytes >= st.lastBytes) {
        speed = (st.bytes - st.lastBytes) * 1000 / (now - st.lastAt);
      }
    }
    if (speed > 0) st.speed = st.speed > 0 ? st.speed * 0.55 + speed * 0.45 : speed;
    else st.speed = 0;
    st.lastAt = now;
    st.lastBytes = st.bytes;
  } else {
    if (p.bytes != null) st.bytes = Math.max(0, Number(p.bytes) || 0);
    if (p.total != null && Number(p.total) > 0) st.total = Number(p.total) || 0;
    if ((p.phase === "verifying" || p.phase === "installer") && st.total > 0) st.bytes = st.total;
  }
  if (p.message) st.message = upgReadableError(p.message);
  if (p.fileName) st.fileName = String(p.fileName);
  st.phase = p.phase;
  if (st.cancelTimer && p.phase !== "cancelling") { clearTimeout(st.cancelTimer); st.cancelTimer = null; }
  if (p.phase !== prev) {
    if (p.phase === "installer") haptic("save");
    else if (p.phase === "error") haptic("error");
  }
  upgRender(st);
}

window.__atlasUpdateProgress = handleAtlasUpdateProgress;

function openUpdateSheet(info) {
  hideToast();                                  // “正在检查更新…”等 toast 不能压住版本说明
  const canInstall = !!(window.AndroidBridge && AndroidBridge.downloadAndInstall);
  const meta = "v" + info.version + " · " + fmtSizeText(info.apkSize) + (canInstall ? "" : " · 请在手机上更新");
  const sheet = el(
    '<div class="sheet glass update-sheet">' +
      '<div class="up-badge">发现新版本</div>' +
      '<div class="sheet-title">v' + esc(info.version) + '</div>' +
      '<div class="up-meta">' + esc(meta) + '</div>' +
      (info.notes ? '<div class="up-notes">' + esc(info.notes) + '</div>' : '') +
      '<div class="sheet-actions">' +
        '<button class="mini-btn" id="upLater">稍后</button>' +
        '<button class="ok-btn" id="upNow">' + (canInstall && info.apkUrl ? "立即更新" : "打开发布页") + '</button>' +
      '</div>' +
    '</div>'
  );
  const mask = el('<div class="sheet-mask"></div>');
  document.body.appendChild(mask);
  document.body.appendChild(sheet);
  showSheetEl(mask, sheet);
  const close = () => {
    delete sheet.dataset.updateOpen;
    closeSheetEl(mask, sheet);
  };
  const cancel = () => { dismissHomeUpdateNotice(info.version); close(); };
  sheet.dataset.updateOpen = "true";
  mask.addEventListener("click", cancel);
  sheet.querySelector("#upLater").addEventListener("click", () => { haptic("tap"); cancel(); });
  sheet.querySelector("#upNow").addEventListener("click", () => {
    haptic("select");
    close();
    if (canInstall && info.apkUrl) {
      openUpdateProgress(info);
    } else {
      const url = info.htmlUrl || ("https://github.com/" + APP_REPO + "/releases/latest");
      try { window.open(url, "_blank"); } catch (e) {}
      toast("请在发布页下载 APK 安装");
    }
  });
}

// 拿到 release JSON 后的统一处理：更新 / 已是最新 / 数据异常
function handleReleasePayload(rel, cur) {
  let info = null;
  try { info = updateInfoFromRelease(rel, cur); } catch (e) {}
  if (!info) { haptic("error"); toast("检查更新失败：返回数据异常"); return; }
  if (info.newer) { haptic("save"); openUpdateSheet(info); return; }
  toast("已是最新版本 v" + cur);
}

function checkAppUpdate() {
  if (updateChecking) return;
  const cur = currentAppVersion();
  if (window.AndroidBridge && typeof AndroidBridge.requestLatestReleaseJson === "function") {
    const origin = currentScreen();
    updateChecking = true;
    haptic("tap");
    toast("正在检查更新…");
    try {
      requestAtlasRelease(rel => {
        updateChecking = false;
        if (currentScreen() !== origin) return;
        if (rel) handleReleasePayload(rel, cur);
        else toast("检查更新失败，请检查网络");
      });
    } catch (e) {
      updateChecking = false;
      toast("检查更新失败，请检查网络");
    }
    return;
  }
  // 旧桥接接口的兼容路径
  if (window.AndroidBridge && AndroidBridge.latestReleaseJson) {
    haptic("tap");
    let rel = null;
    try {
      const txt = AndroidBridge.latestReleaseJson(releaseApiUrl());
      if (txt) rel = JSON.parse(txt);
    } catch (e) { rel = null; }
    if (!rel) { haptic("error"); toast("检查更新失败，请检查网络"); return; }
    handleReleasePayload(rel, cur);
    return;
  }
  // 网页预览：fetch GitHub API（支持 CORS）
  if (typeof fetch !== "function") { toast("当前环境不支持检查更新"); return; }
  haptic("tap");
  toast("正在检查更新…");
  updateChecking = true;
  fetch(releaseApiUrl(), { headers: { Accept: "application/vnd.github+json" } })
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(function (rel) { updateChecking = false; handleReleasePayload(rel, cur); })
    .catch(function () { updateChecking = false; haptic("error"); toast("检查更新失败，请检查网络"); });
}

function openConfirmSheet(cfg) {
  const mask = el('<div class="sheet-mask"></div>');
  const sheet = el('<div class="sheet glass">' +
    '<div class="sheet-title">' + esc(cfg.title) + '</div>' +
    '<div class="sheet-desc">' + esc(cfg.desc || "") + '</div>' +
    '<div class="sheet-actions">' +
      '<button class="mini-btn" id="cfCancel">取消</button>' +
      '<button class="ok-btn' + (cfg.danger ? " danger" : "") + '" id="cfOk">' + esc(cfg.okText || "确定") + '</button>' +
    '</div></div>');
  document.body.appendChild(mask);
  document.body.appendChild(sheet);
  showSheetEl(mask, sheet);
  const close = () => closeSheetEl(mask, sheet);
  mask.addEventListener("click", close);
  sheet.querySelector("#cfCancel").addEventListener("click", () => { haptic("tap"); close(); });
  sheet.querySelector("#cfOk").addEventListener("click", () => {
    haptic("select");
    if (!close()) return;
    setTimeout(() => cfg.onOk && cfg.onOk(), 60);
  });
}

// ============================================================
// 界面九: 训练总结
// ============================================================
function renderSummary(root, params) {
  const log = findLog(params.id);
  if (!log) { navigate("records", null, { replace: true, resetStack: true }); return null; }
  const pr = (log.summary && log.summary.pr) || 0;
  const volumes = [];
  if (log.summary?.volumeKg) volumes.push(fmtVolume(log.summary.volumeKg));
  if (log.summary?.plateVolume) volumes.push(Math.round(log.summary.plateVolume) + " 片次");
  const reps = log.entries.flatMap(entry => entry.sets).filter(setDone)
    .reduce((total, set) => total + setTotalReps(set), 0);

  const scr = el('<div class="screen"></div>');
  scr.innerHTML =
    '<div class="sum-wrap">' +
      '<div class="sum-icon">' + SEAL_MARK + '</div>' +
      '<div class="sum-title">已保存</div>' +
      '<div class="sum-date">' + fmtDateCN(log.startAt) + ' · ' + esc((log.parts || []).join(" + ")) + '</div>' +
      '<div class="stat-row three" style="margin-top:18px">' +
        '<div class="stat-card glass"><div class="stat-label">完成组数</div><div class="stat-val">' + (log.summary ? log.summary.sets : 0) + '</div></div>' +
        '<div class="stat-card glass"><div class="stat-label">总容量</div><div class="stat-val">' +
          (volumes.length ? volumes.join("<br>") : reps + ' 次') + '</div></div>' +
        '<div class="stat-card glass"><div class="stat-label">PR</div><div class="stat-val">' + (pr ? pr + " 项" : "—") + '</div></div>' +
      '</div>' +
      '<button class="ok-btn sum-btn" id="sumDone">返回记录</button>' +
    '</div>';

  scr.querySelector("#sumDone").addEventListener("click", () => {
    haptic("tap");
    // 刚保存的可能是一场补录；回记录页用周视图定位到那场所在周，别让它被本周筛掉。
    const savedDate = logDate(log);
    calView.view = "week";
    calView.date = dateStrOf(weekMondayOf(parseDateStr(savedDate))) === dateStrOf(weekMondayOf(new Date())) ? null : savedDate;
    journalDate = null;
    navigate("records", null, { replace: true, resetStack: true });
  });

  root.appendChild(scr);
  return scr;
}

// ============================================================
// 界面八: 动作详情（重量单位 / 历史最大容量 / 容量趋势）
// ============================================================
function volumeChartSVG(series) {
  if (!series || series.length < 2) {
    return '<div class="chart-empty">至少 2 次记录才会出现趋势</div>';
  }
  const W = 320, H = 150, padX = 16, padTop = 30, padBottom = 24;
  const vals = series.map(p => p.value);
  const max = Math.max.apply(null, vals);
  const min = Math.min.apply(null, vals);
  const span = (max - min) || max || 1;
  const n = series.length;
  const X = i => padX + (W - padX * 2) * (i / (n - 1));
  const Y = v => (H - padBottom) - ((H - padTop - padBottom) * ((v - min) / span));

  const pts = series.map((p, i) => X(i).toFixed(1) + "," + Y(p.value).toFixed(1)).join(" ");
  const dots = series.map((p, i) =>
    '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p.value).toFixed(1) + '" r="2.6" fill="var(--accent)"/>').join("");
  const labels = series.map((p, i) => {
    const back = n - 1 - i;
    const t = back === 0 ? "本次" : (back === 1 ? "上次" : back + "次前");
    return '<text x="' + X(i).toFixed(1) + '" y="' + (H - 7) + '" font-size="7.5" fill="var(--text-dim)" text-anchor="middle">' + t + '</text>';
  }).join("");
  const maxP = series[vals.indexOf(max)];
  const lastP = series[n - 1];
  // 最大值正好是最后一次时，只保留右侧「本次」标签，别重复画两个一样的数
  const topTxt = maxP === lastP ? "" : '<text x="' + padX + '" y="10" font-size="8.5" fill="var(--text-dim)">' + maxP.volumeText + '</text>';
  const lastTxt = '<text x="' + (W - padX) + '" y="' + (Y(lastP.value) - 17).toFixed(1) +
    '" font-size="8.5" fill="var(--accent)" text-anchor="end">' + lastP.volumeText + '</text>';
  // 每个点上方标当次的重量（最大重量）：一眼看出这次进步来自「加重量」还是「加次数」
  const wtLabels = series.map((p, i) =>
    p.weightText
      ? '<text x="' + X(i).toFixed(1) + '" y="' + (Y(p.value) - 6).toFixed(1) +
          '" font-size="7.2" fill="var(--text-dim)" text-anchor="middle">' + esc(p.weightText) + '</text>'
      : ""
  ).join("");

  return '<svg class="vol-chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img">' +
      '<polyline points="' + pts + '" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>' +
      dots + labels + topTxt + lastTxt + wtLabels +
    '</svg>';
}

function equipmentHistoryArtHTML(equipmentId, number) {
  if (!equipmentId) return '<span class="hist-count">未记录</span>';
  const equipment = Object.values(EQUIPMENT).find(item => item.id === equipmentId);
  const art = equipmentArtHTML(equipmentId);
  const label = art ? equipment?.name || "已记录" : number ? "第 " + number + " 台无图器械" : "已记录，暂无配图";
  const placeholder = '<span class="equipment-art" aria-hidden="true"><span class="equipment-empty-frame"></span></span>';
  const badge = number ? '<span class="hist-count hist-source-number" aria-hidden="true">' + number + '</span>' : "";
  return '<span class="equipment-history-name" role="img" aria-label="' + esc(label) + '">' + (art || placeholder + badge) + '</span>';
}

function equipmentHistoryHTML(ex, numbers) {
  return equipmentOptions(ex).map(equipment => {
    const history = equipmentHistory(ex, equipment.id);
    return '<div class="set-card glass equipment-history"><div class="sd-row"><span class="sd-label">同机历史</span>' +
      equipmentHistoryArtHTML(equipment.id, numbers.get(equipment.id)) + '</div>' + (history.length
        ? history.map(({ log, entry }) => '<div class="hist-day"><div class="hist-date">' +
          fmtDateShort(logDate(log)) + '</div>' + setsTableHTML(entry.sets.filter(setDone), entry.unit) + '</div>').join("")
        : '<div class="sd-note">暂无这台器械的记录</div>') + '</div>';
  }).join("");
}

function dayEntryHistoryHTML(entry, numbers) {
  const groups = dayEntrySetGroups(entry);
  const hasEquipment = groups.some(group => group.equipmentId);
  let offset = 0;
  return groups.map(({ equipmentId, unit, sets, mode, basis, variant }) => {
    const source = mode ? esc([equipmentId||"设备未知",variant,basis].filter(Boolean).join(" · ")) : hasEquipment ? equipmentHistoryArtHTML(equipmentId, numbers.get(equipmentId)) : "";
    const table = setsTableHTML(sets, unit, offset);
    offset += sets.length;
    return '<div class="hist-source" data-equipment-id="' + esc(equipmentId || "") + '">' + source + table + '</div>';
  }).join("");
}

function dayEntryVolumeText(entry) {
  const plateMachines = new Set(dayEntrySetGroups(entry).filter(group => isPlateUnit(group.unit) && group.equipmentId)
    .map(group => group.equipmentId));
  const text = entryVolumeDisplay(entry).text;
  return plateMachines.size > 1 ? text + "（片次合计）" : text;
}

function exerciseVolumeHistoryHTML(groups, numbers) {
  if (!groups.length) {
    return '<div class="set-card glass"><div class="sd-note">还没有这个动作的记录</div></div>' +
      '<div class="chart-card glass"><div class="chart-title">容量趋势</div>' + volumeChartSVG([]) + '</div>';
  }
  return groups.map(({ kind, equipmentId, best, series }) => {
    const bodyweight = kind === "reps";
    const source = best.entry.planItemId ? esc([equipmentId||"设备未知",best.entry.variant,best.entry.basis,best.entry.unit].filter(Boolean).join(" · ")) : kind === "plates" ? equipmentHistoryArtHTML(equipmentId, numbers.get(equipmentId)) : "";
    return '<div class="hist-volume-group" data-volume-kind="' + kind + '" data-equipment-id="' + esc(equipmentId || "") + '">' +
      '<div class="set-card glass">' +
        '<div class="sd-row"><span class="sd-label">' + (kind==="seconds"?"最长用时":bodyweight ? "最近一次（自重）" : "历史最大容量") + '</span>' +
          '<span class="sd-value">' + (bodyweight ? "自重" : best.volumeText) + '</span></div>' +
        '<div class="sd-note">' + fmtDateShort(best.date) + '</div>' +
        '<div class="sd-sets">' + esc(best.setsText) + '</div>' +
      '</div>' +
      '<div class="chart-card glass">' +
        '<div class="sd-row"><div class="chart-title">' + (kind==="seconds"?"用时趋势":bodyweight ? "次数趋势" : (kind === "plates" ? "片次趋势" : "容量趋势")) +
          '<span class="chart-sub">最近 ' + series.length + ' 次（右侧为最近）</span></div>' + source + '</div>' +
        volumeChartSVG(series) +
      '</div>' +
    '</div>';
  }).join("");
}

// v5.3：动作详情的肌群归属独立格——显示目标肌群细节图（带主题高亮）与「调整」入口。
function exMappingCardHTML(ex, canEdit) {
  const mapping = reviewExerciseMapping(ex);
  const ids = (mapping.primary.length ? mapping.primary : mapping.secondary).slice(0, 2);
  const figs = ids.map(id => {
    const src = reliefSrcForMuscle(id);
    if (!src) return "";
    const mask = reliefMaskForMuscle(id);
    const label = (reviewMuscle(id) && reviewMuscle(id).name) || id;
    const role = mapping.primary.indexOf(id) >= 0 ? "主练" : "协同";
    return '<figure class="ex-map-fig"><div class="ex-map-stage"><img src="' + esc(src) + '" alt="' + esc(label) + '目标肌群局部浮雕">' +
      (mask ? '<span class="ex-map-tint" style="--ex-map-mask:url(\'' + mask + '\')" aria-hidden="true"></span>' +
        '<span class="ex-map-tint ex-map-tint-soft" style="--ex-map-mask:url(\'' + mask + '\')" aria-hidden="true"></span>' : "") +
      '</div><figcaption><span>' + esc(label) + '</span><small>' + role + '</small></figcaption></figure>';
  }).join("");
  return '<div class="set-card glass ex-mapping-card">' +
    '<div class="sd-row"><span class="sd-label">肌群归属</span>' +
      (canEdit ? '<button type="button" class="ex-mapping-edit" id="editMuscleMapping" aria-label="调整肌群归属">调整 ›</button>' : '') +
    '</div>' +
    (figs ? '<div class="ex-map-figs">' + figs + '</div>' : '<div class="sd-note">尚未配置肌群</div>') +
    '</div>';
}

function renderExDetail(root, params) {
  const liveExercise = findExercise(params.id);
  const history = !liveExercise && entriesOfExercise(params.id).find(entry => entry.exerciseId === params.id);
  const ex = liveExercise || (history && { ...history, id: history.exerciseId });
  if (!ex) { navigate("main", null, { replace: true }); return null; }
  const volumeGroups = exerciseVolumeGroups(ex.id, ex.name);
  const histDays = exerciseHistoryDays(ex.id, ex.name);   // 新→旧，一天一块
  const withoutArt = new Set(histDays.flatMap(day => dayEntrySetGroups(day.entry)
    .map(group => group.equipmentId).filter(id => id && !equipmentArtHTML(id))));
  const sourceNumbers = new Map(withoutArt.size > 1 ? [...withoutArt].map((id, i) => [id, i + 1]) : []);
  const unit = ex.unit || "kg";

  const scr = el('<div class="screen exdetail-screen"></div>');
  scr.innerHTML =
    '<div class="topbar">' +
      '<button class="icon-btn" id="edBack">' + ICONS.back + '</button>' +
      '<div class="title">' + esc(ex.name) + '<div class="subtitle">' + esc(ex.part) + ' · 动作详情</div></div>' +
      '<div style="width:38px"></div>' +
    '</div>' +
    '<div class="card-list">' +
      (liveExercise ? '<div class="set-card glass">' +
        '<div class="sd-row"><span class="sd-label">重量单位</span>' +
          '<div class="unit-seg" id="unitSeg">' +
            UNITS.map(u => '<div class="' + (unit === u ? "on" : "") + '" data-u="' + u + '">' + u + '</div>').join("") +
          '</div>' +
        '</div>' +
        '<div class="sd-note">改单位对该动作<b>全局生效</b>：历史记录一起换成新单位，数值不换算</div>' +
        (unit === "片" ? '<div class="sd-note">按片记录时容量记作「片次」，不与 kg 相加</div>' : '') +
      '</div>' : '') +
      exMappingCardHTML(ex, !!liveExercise) +
      exerciseVolumeHistoryHTML(volumeGroups, sourceNumbers) +
      equipmentHistoryHTML(ex, sourceNumbers) +
      '<div class="set-card glass hist-card">' +
        '<div class="sd-row"><span class="sd-label">历史记录</span>' +
          '<span class="hist-count">' + histDays.length + ' 天</span></div>' +
        (histDays.length
          ? histDays.map(d =>
              '<div class="hist-day">' +
                '<div class="la-head"><span class="hist-date">' + fmtDateShort(d.date) + '</span>' +
                  '<span class="la-vol">' + dayEntryVolumeText(d.entry) + '</span></div>' +
                dayEntryHistoryHTML(d.entry, sourceNumbers) +
              '</div>').join("")
          : '<div class="sd-note">还没有这个动作的记录</div>') +
      '</div>' +
    '</div>';

  scr.querySelector("#edBack").addEventListener("click", () => { haptic("tap"); back(); });
  scr.querySelector("#editMuscleMapping")?.addEventListener("click", () => navigate("muscleMapping", { id: ex.id }));

  scr.querySelectorAll("#unitSeg div").forEach(d => {
    d.addEventListener("click", () => {
      const u = d.dataset.u;
      if (u === (ex.unit || "kg")) return;
      const touched = countEntriesOfExercise(ex.id, ex.name);
      const apply = () => {
        haptic("select");
        if (setExerciseUnit(ex.id, u, ex.name) < 0) return;   // 写失败不显示“已改为”
        scr.querySelectorAll("#unitSeg div").forEach(x => x.classList.toggle("on", x.dataset.u === u));
        toast("已改为 " + unitLabel(u) + (touched ? "（含 " + touched + " 条历史）" : ""));
        navigate("exDetail", { id: ex.id }, { replace: true });
      };
      if (touched > 0) {
        openConfirmSheet({
          title: "把这个动作的单位改成 " + unitLabel(u) + "？",
          desc: "会影响 " + touched + " 条历史记录的显示单位（数值不换算）。容量数字会按新单位重新计算。",
          okText: "改单位",
          onOk: apply
        });
      } else apply();
    });
  });

  root.appendChild(scr);
  return scr;
}
