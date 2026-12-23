// ============================================================
// screens.js - 四个界面的渲染
// ============================================================

// ---------- 计划页动作卡：名称 + 历史最大容量 ----------
function exStatHTML(ex) {
  const best = exerciseMaxVolume(ex.id, ex.name);
  if (!best) return '<div class="ex-stat-empty">还没有记录 · 练一次就有数据</div>';
  return '<div class="ex-stat">' +
      '<div class="es-vol">' + best.volumeText + '</div>' +
      '<div class="es-date">' + fmtDateShort(best.date) + ' · ' + (best.isBodyweight ? "最近一次（自重）" : "历史最大") + '</div>' +
      '<div class="es-sets">' + esc(best.setsText) + '</div>' +
    '</div>';
}

// ============================================================
// 界面一: 主界面
// ============================================================
function renderMain(root) {
  const part = state.ui.part;
  const scr = el('<div class="screen"></div>');

  scr.innerHTML =
    '<div class="topbar">' +
      '<button class="icon-btn" id="statBtn" title="训练统计">' + ICONS.stats + '</button>' +
      '<div class="title">动作库<div class="subtitle">长按拖动排序</div></div>' +
      '<button class="icon-btn accent" id="mainAdd" title="给该部位增加动作">' + ICONS.plus + '</button>' +
      '<button class="icon-btn" id="gearBtn" title="返回设置">' + ICONS.gear + '</button>' +
    '</div>' +
    '<div class="part-nav" id="partNav"></div>' +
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

  // 训练统计
  scr.querySelector("#statBtn").addEventListener("click", () => { haptic("tap"); navigate("stats"); });

  // 备份菜单
  scr.querySelector("#gearBtn").addEventListener("click", () => { haptic("tap"); back(); });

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
  const exs = exercisesOfPart(part);
  list.innerHTML = "";

  if (!exs.length) {
    list.innerHTML = '<div class="empty-hint">「' + esc(part) + '」部位还没有动作<br>点击右上角的 + 添加<br><span style="font-size:12px">左右滑动空白处可切换部位</span></div>';
    attachPartSwipe(list, switchPartBy);
    return;
  }

  exs.forEach(ex => {
    const wrap = el(
      '<div class="ex-card-wrap stack-card" data-id="' + ex.id + '">' +
        '<div class="ex-delete">删除</div>' +
        '<div class="ex-card glass">' +
          '<div class="ex-name">' + esc(ex.name) + '</div>' +
          '<div class="ex-main">' + exStatHTML(ex) + '</div>' +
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
      haptic("del");
      const w = list.querySelector('[data-id="' + id + '"]');
      if (w) {
        w.style.transition = "all .3s var(--ease-out)";
        w.style.height = w.offsetHeight + "px";
        w.style.overflow = "hidden";
        requestAnimationFrame(() => {
          w.style.height = "0"; w.style.opacity = "0"; w.style.marginBottom = "0";
        });
        setTimeout(() => { deleteExercise(id); renderMainList(scr); }, 300);
      } else {
        deleteExercise(id); renderMainList(scr);
      }
    }
  });

  // 长按拖拽排序（始终按自定义顺序）
  attachDragSort(list, {
    itemSelector: ".ex-card-wrap",
    enabled: true,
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
  return '<div class="tabbar">' +
    '<div class="tab-item' + (active === "records" ? " on" : "") + '" data-tab="records">' +
      ICONS.chart + '<span>记录</span></div>' +
    '<div class="tab-item' + (active === "training" ? " on" : "") + '" data-tab="training">' +
      ICONS.plus + '<span>训练</span></div>' +
    '<div class="tab-item' + (active === "review" ? " on" : "") + '" data-tab="review">' +
      ICONS.list + '<span>复盘</span></div>' +
  '</div>';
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
  if (tab === "training") navigate(state.draft ? "session" : "startPicker");
  else if (tab === "review") navigate("review", null, { replace: true, resetStack: true });
  else navigate("records", null, { replace: true, resetStack: true });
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
function setsTableHTML(sets, unit) {
  const u = unitLabel(unit);
  const hasRir = sets.some(s => s.rir !== null && s.rir !== undefined);

  let head = '<tr class="la-no"><th></th>';
  sets.forEach((s, i) => { head += '<th>' + (i + 1) + '</th>'; });
  head += '</tr>';

  // 自重动作（全部组重量为 0）不画一排 0，直接标「自重」
  const bodyweight = sets.every(s => setWeight(s) === 0);
  let wRow;
  if (bodyweight) {
    wRow = '<tr><th>重量</th><td class="la-bw" colspan="' + sets.length + '">自重</td></tr>';
  } else {
    wRow = '<tr><th>重量<span class="la-u">' + u + '</span></th>';
    sets.forEach(s => { wRow += '<td>' + fmtWeight(setWeight(s)) + '</td>'; });
    wRow += '</tr>';
  }

  let rRow = '<tr><th>次数</th>';
  sets.forEach(s => { rRow += '<td>' + setTotalReps(s) + '</td>'; });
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

function equipmentSelectHTML(entry, attributes) {
  const options = equipmentOptions(entry);
  if (!options.length) return "";
  const value = entry.equipmentId || "";
  const choices = [{ id: "", name: "器械未记录" }, ...options];
  if (value && !options.some(item => item.id === value)) {
    choices.push({ id: value, name: "已记录的器械（目录未收录）" });
  }
  return '<label class="equipment-field">' + equipmentArtHTML(value) + '<span>器械</span><select ' + attributes + '>' +
    choices.map(item => '<option value="' + esc(item.id) + '"' + (item.id === value ? ' selected' : '') + '>' +
      esc(item.name) + '</option>').join("") + '</select></label>';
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
  const parts = dayParts(logs);
  const pr = logs.reduce((n, l) => n + ((l.summary && l.summary.pr) || 0), 0);
  const checked = recSel[date] ? " on" : "";
  return '<div class="log-wrap stack-card" data-id="' + date + '">' +
      '<div class="ex-delete">删除</div>' +
      '<div class="log-card glass">' +
        '<div class="lc-head">' +
          '<div class="log-date">' + fmtDateShort(date) + ' · ' + esc(parts.join(" + ")) + '</div>' +
        '</div>' +
        '<div class="lc-check' + checked + '" data-id="' + date + '">' + ICONS.check + '</div>' +
        '<div class="journal-session-list">' + logs.slice().sort((a, b) => (a.openedAt || a.startAt) - (b.openedAt || b.startAt)).map(log => {
          const actions = (log.entries || []).filter(entry => entry.sets.some(setDone));
          return '<div class="journal-session"><strong>' + esc((log.parts || []).join(" · ")) + ' · ' + logSetCount(log) + ' 组</strong><span>' +
            actions.map(entry => esc(entry.name) + ' ' + entry.sets.filter(setDone).length + ' 组').join(' · ') + '</span></div>';
        }).join("") + '</div>' +
        '<div class="lc-foot">' + dayFootText(day) +
          (pr ? ' · <span class="pr-badge">' + pr + ' PR</span>' : '') +
        '</div>' +
        '<button type="button" class="mini-btn lc-open" data-date="' + esc(date) + '">查看当天</button>' +
      '</div>' +
    '</div>';
}

function renderRecords(root) {
  const scr = el('<div class="screen journal-screen"></div>');
  scr.innerHTML =
    '<div class="topbar">' +
      '<button class="icon-btn" id="rCal" title="显示最近记录" aria-label="显示最近记录">' + ICONS.calendar + '</button>' +
      '<div class="title journal-brand">修身策<div class="subtitle">训练记录</div></div>' +
      '<button class="icon-btn" id="rGear" title="设置" aria-label="设置">' + ICONS.gear + '</button>' +
    '</div>' +
    '<div class="card-list" id="recList"><div id="homeUpdateNotice" hidden></div><section class="journal-calendar" aria-label="训练日历">' +
      calendarControlsHTML() + '</section><div id="recordEntries"></div></div>' +
    '<div class="copy-bar" id="copyBar">' +
      '<span class="cb-count" id="copyCount"></span>' +
      '<button class="mini-btn cb-cancel" id="copyCancel">取消</button>' +
      '<button class="ok-btn cb-do" id="copyDo">复制</button>' +
    '</div>' +
    tabBarHTML("records");

  scr.querySelector("#rCal").addEventListener("click", () => { haptic("tap"); journalDate = null; renderRecordsBody(scr); });
  scr.querySelector("#rGear").addEventListener("click", () => { haptic("tap"); navigate("settings"); });
  bindTabBar(scr);
  root.appendChild(scr);
  bindCalendarControls(scr);
  renderCalendarBody(scr);
  mountHomeUpdateNotice(scr.querySelector("#homeUpdateNotice"));
  renderRecordsBody(scr);
  return scr;
}

function renderRecordsBody(scr) {
  const list = scr.querySelector("#recordEntries");
  const logs = state.logs || [];
  const days = groupLogsByDate(logs).filter(day => !journalDate || day.date === journalDate);
  const ws = weekStats();
  let html = "";

  if (state.draft) {
    const done = state.draft.entries.reduce((n, e) => n + e.sets.filter(setDone).length, 0);
    html += '<div class="resume-card glass" id="resumeCard">' +
      '<div><div class="rc-title">继续上次训练</div>' +
      '<div class="rc-sub">' + esc(fmtDateShort(state.draft.date)) + ' · ' +
        esc(state.draft.parts.join(" + ")) + ' · 已完成 ' + done + ' 组</div></div>' +
      '<div class="rc-go">继续 ›</div></div>';
  }

  html += '<div class="start-btn" id="startBtn">' + ICONS.plus + '<span>开始训练</span></div>';
  html += '<div class="journal-section-title">' + (journalDate ? esc(fmtDateShort(journalDate)) : '最近记录') +
    '<span>本周 ' + ws.count + ' 场 · ' + ws.sets + ' 组</span></div>';

  if (!days.length) {
    html += '<div class="empty-hint">' + (journalDate ? '这一天没有训练记录' : '还没有训练记录') + '</div>';
  } else {
    days.forEach(d => { html += dayCardHTML(d); });
  }
  list.innerHTML = html;

  const resume = list.querySelector("#resumeCard");
  if (resume) resume.addEventListener("click", () => { haptic("tap"); navigate("session"); });

  list.querySelector("#startBtn").addEventListener("click", () => {
    haptic("tap");
    if (state.draft) {
      openConfirmSheet({
        title: "还有一次训练没结束",
        desc: "当前草稿已完成 " + state.draft.entries.reduce((n, e) => n + e.sets.filter(setDone).length, 0) + " 组。开始新的训练会丢弃它。",
        okText: "丢弃并重新开始",
        danger: true,
        onOk: () => { state.draft = null; saveState(); navigate("startPicker"); }
      });
      return;
    }
    navigate("startPicker");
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
    btn.addEventListener("click", () => { haptic("tap"); navigate("day", { date: btn.dataset.date }); });
  });

  // 左滑删除：删掉这一天的全部记录
  attachSwipeDelete(list, {
    wrapSelector: ".log-wrap",
    contentSelector: ".log-card",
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
          delete recSel[date];
          deleteLogsByDate(date);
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
function renderStartPicker(root) {
  const scr = el('<div class="screen"></div>');
  const today = fmtDateFull(Date.now());

  scr.innerHTML =
    '<div class="topbar">' +
      '<button class="icon-btn" id="pkBack">' + ICONS.back + '</button>' +
      '<div class="title">开始训练<div class="subtitle">选日期与部位</div></div>' +
      '<div style="width:38px"></div>' +
    '</div>' +
    '<div class="pick-scroll">' +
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
    '<div class="pick-foot"><button class="ok-btn" id="pickGo">生成训练清单</button></div>';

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
      haptic("error"); toast("所选部位还没有动作，先去计划页添加");
      return;
    }
    state.draft = createDraft(parts, date);
    saveState();
    haptic("save");
    navigate("session", null, { replace: true });
  });

  paint();
  root.appendChild(scr);
  return scr;
}

// ============================================================
// 界面七: 训练进行中
// ============================================================
let sessOpen = null;                      // 当前展开在行内的那一组 {e, s}

let sessReturn = null;                    // 从动作详情返回时要恢复的滚动位置/展开状态
let sessPaintClock = null;                // 当前训练页的时钟刷新函数（激活后立即刷新用）

function renderSession(root) {
  if (!state.draft) { navigate("records", null, { replace: true, resetStack: true }); return null; }
  const d = state.draft;
  const scr = el('<div class="screen"></div>');
  scr.innerHTML =
    '<div class="topbar">' +
      '<button class="icon-btn" id="sExit" title="暂存并离开">' + ICONS.x + '</button>' +
      '<div class="title">' + fmtDateShort(d.date) + '<div class="subtitle">' + esc(d.parts.join(" + ")) + '</div></div>' +
      '<button class="icon-btn accent" id="sFinish" title="结束训练">' + ICONS.check + '</button>' +
    '</div>' +
    '<div class="sess-head">' +
      '<div class="sess-top"><span class="sess-clock" id="sClock">00:00</span>' +
        '<span class="sess-clock-lb" id="sClockLb">双击下方动作开始</span></div>' +
      '<div class="sp-bar"><div class="sp-fill" id="sProgBar"></div></div>' +
      '<div class="sp-text" id="sProgText"></div>' +
      '<div class="sp-sum" id="sSum"></div>' +
    '</div>' +
    '<div class="card-list" id="sessList"></div>';

  // 训练计时：第一次双击激活才开始（openedAt 为空时不动），与结束时写入的 durationMin 同一口径
  const paintClock = () => {
    const clock = scr.querySelector("#sClock");
    if (!clock) return;
    const lb = scr.querySelector("#sClockLb");
    if (!d.openedAt) {
      clock.textContent = "00:00";
      if (lb) lb.textContent = "双击下方动作开始";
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

  scr.querySelector("#sExit").addEventListener("click", () => {
    haptic("tap");
    toast("已暂存，可在记录页继续");
    back();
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
const POOL_DBL_MS = 380;                  // 两次点击间隔小于它算双击

// 只要记了次数就算这一组记下了——自重动作重量是 0，不能拿重量当判据
function autoMarkSet(set) {
  const filled = setReps(set) > 0;
  if (filled) { set.done = true; set.skipped = false; }
  else if (set.done) { set.done = false; }
  return set.done;
}

let poolTap = { id: null, t: 0 };         // 候选行的上一次单击（用于判定双击）

function renderSessionBody(scr) {
  const draft = state.draft;
  if (!draft) return;
  const list = scr.querySelector("#sessList");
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
    const prev = options.length ? lastEquipmentEntry(entry, entry.equipmentId, draft.date) : lastEntryFor(entry.exerciseId, entry.name);
    const unit = unitLabel(entry.unit);
    html += '<div class="sess-wrap stack-card" data-id="' + entry.id + '">' +
      '<div class="ex-delete">删除</div>' +
      '<div class="sess-card glass">' +
        '<div class="sc-head">' +
          '<div class="sc-name link" data-ex="' + esc(entry.exerciseId) + '">' + esc(entry.name) +
            '<span class="sc-go">›</span></div>' +
          '<div class="sc-meta">' + entry.sets.length + ' 组 · ' + unit + '</div>' +
        '</div>' +
        equipmentSelectHTML(entry, 'class="draft-equipment" data-entry-index="' + ei + '"') +
        (entry.equipmentId && options.length ? '<div class="equipment-history-hint">' + (prev
          ? '上次同机 · ' + prev.sets.filter(setDone).map(set => fmtWeight(setWeight(set)) + ' ' + unit + ' × ' + setTotalReps(set)).join(' / ')
          : '暂无同机同单位记录') + '</div>' : '') +
        '<div class="set-rows">';
    entry.sets.forEach((set, si) => {
      const done = setDone(set);
      const cls = done ? "done" : "";
      const open = sessOpen && sessOpen.e === ei && sessOpen.s === si;
      html += '<div class="set-row ' + cls + (open ? " open" : "") + '" data-e="' + ei + '" data-s="' + si + '">' +
        '<div class="sr-no">' + set.setNo + '</div>' +
        '<div class="sr-main">' + setTotalReps(set) + ' 次 · ' + fmtWeight(setWeight(set)) + ' ' + unit +
          (set.rir !== null && set.rir !== undefined ? ' <span class="rir-tag">RIR ' + set.rir + '</span>' : '') + '</div>' +
        '<div class="sr-state">' + (done ? "✓" : "") + '</div>' +
      '</div>';
      if (open) {
        const prevSet = prev && prev.sets ? prev.sets[si] : null;
        const hint = (prevSet && setDone(prevSet)) ? (options.length ? "上次同机 " : "上次 ") + setTotalReps(prevSet) + " 次" : "";
        const cur = setTotalReps(set);

        let repHtml = "";
        if (cur > 0 && REP_CHIPS.indexOf(cur) < 0) {
          repHtml += '<button class="rep-chip on" data-rep="' + cur + '">' + cur + '</button>';
        }
        REP_CHIPS.forEach(n => {
          repHtml += '<button class="rep-chip' + (cur === n ? " on" : "") + '" data-rep="' + n + '">' + n + '</button>';
        });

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
          '<div class="se-row"><span class="se-lbl">重量</span>' +
            '<input class="num-input se-input" id="stWt" type="number" inputmode="decimal" step="' + step + '" min="0" value="' + fmtWeight(setWeight(set)) + '">' +
            '<span class="se-unit">' + unit + '</span>' +
          '</div>' +
          '<div class="se-row se-rir"><span class="se-lbl">RIR</span>' +
            '<div class="rir-chips" id="stRir">' + rirHtml + '</div>' +
          '</div>' +
          '<div class="se-actions">' +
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

  if (poolItems.length) {
    html += '<div class="pool-head"><span>可选动作</span><span class="pool-tip">双击加入本次训练</span></div>';
    poolItems.forEach(({ entry }) => {
      html += '<div class="pool-row" data-id="' + entry.id + '">' +
        '<span class="pool-name">' + esc(entry.name) + '</span>' +
        '<span class="pool-plus">' + ICONS.plus + '</span>' +
      '</div>';
    });
  } else if (!activeItems.length) {
    html += '<div class="empty-hint">这个部位还没有动作<br>先去「计划」页添加</div>';
  }
  list.innerHTML = html;

  list.querySelectorAll(".draft-equipment").forEach(select => {
    select.addEventListener("change", () => {
      const entry = draft.entries[Number(select.dataset.entryIndex)];
      entry.equipmentId = select.value || null;
      saveState();
      renderSessionBody(scr);
    });
  });

  const all = activeItems.reduce((n, it) => n + it.entry.sets.length, 0);
  const doneN = activeItems.reduce((n, it) => n + it.entry.sets.filter(setDone).length, 0);
  scr.querySelector("#sProgText").textContent = activeItems.length
    ? "已记录 " + doneN + " / " + all + " 组"
    : "双击下面的动作加入本次训练";
  scr.querySelector("#sProgBar").style.width = (all ? Math.round(doneN / all * 100) : 0) + "%";
  const sumEl = scr.querySelector("#sSum");
  if (sumEl) {
    const sumTxt = draftSummaryText(draft);
    sumEl.textContent = sumTxt;
    sumEl.style.display = sumTxt ? "" : "none";
  }

  list.querySelectorAll(".set-row").forEach(row => {
    row.addEventListener("click", () => {
      haptic("tap");
      const e = parseInt(row.dataset.e, 10), s = parseInt(row.dataset.s, 10);
      sessOpen = (sessOpen && sessOpen.e === e && sessOpen.s === s) ? null : { e, s };
      renderSessionBody(scr);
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
      saveState();
      renderSessionBody(scr);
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

  // 候选行动作：单击只给震动反馈，双击才激活
  list.querySelectorAll(".pool-row").forEach(row => {
    row.addEventListener("click", () => {
      const id = row.dataset.id;
      const now = Date.now();
      if (poolTap.id === id && now - poolTap.t <= POOL_DBL_MS) {
        poolTap = { id: null, t: 0 };
        if (activateDraftEntry(draft, id)) {
          haptic("save");
          saveState();
          if (sessPaintClock) sessPaintClock();      // 首次激活：计时立刻起步，不等下一秒
          renderSessionBody(scr);
          // 新卡片排在已激活区末尾，滚动到能看见它
          const card = list.querySelector('.sess-wrap[data-id="' + id + '"]');
          if (card && typeof card.scrollIntoView === "function") {
            try { card.scrollIntoView({ block: "nearest" }); } catch (e) {}
          }
        }
        return;
      }
      poolTap = { id: id, t: now };
      haptic("tap");
      row.classList.add("tap");
      setTimeout(() => { if (row.isConnected) row.classList.remove("tap"); }, 180);
    });
  });

  const editEl = list.querySelector(".set-edit");
  if (editEl) {
    const ei = parseInt(editEl.dataset.e, 10), si = parseInt(editEl.dataset.s, 10);
    const entry = draft.entries[ei];
    const set = entry.sets[si];

    // 点一下次数就记下，不再需要「完成」
    editEl.querySelectorAll(".rep-chip").forEach(chip => {
      chip.addEventListener("click", ev => {
        ev.stopPropagation();
        haptic("select");
        set.reps = parseInt(chip.dataset.rep, 10);
        autoMarkSet(set);
        saveState();
        renderSessionBody(scr);
      });
    });

    // 重量边输边存：点下一组时数据已经在了
    const wtInp = editEl.querySelector("#stWt");
    const readWt = ev => {
      set.weight = Math.max(0, parseFloat(ev.target.value) || 0);
      autoMarkSet(set);
      saveState();
    };
    wtInp.addEventListener("input", readWt);
    wtInp.addEventListener("change", ev => {
      readWt(ev);
      renderSessionBody(scr);
    });

    editEl.querySelectorAll(".rir-chip").forEach(chip => {
      chip.addEventListener("click", ev => {
        ev.stopPropagation();
        haptic("select");
        const r = chip.dataset.r;
        set.rir = (r === "") ? null : parseInt(r, 10);
        saveState();
        renderSessionBody(scr);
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
      saveState();
      renderSessionBody(scr);
    });

    editEl.querySelector("#stDel").addEventListener("click", ev => {
      ev.stopPropagation();
      if (entry.sets.length <= 1) { haptic("error"); toast("至少保留一组"); return; }
      if (!removeSetFromEntry(entry, si)) { haptic("error"); return; }
      haptic("del");
      sessOpen = null;
      saveState();
      renderSessionBody(scr);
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
        danger: true,
        onOk: () => {
          deactivateDraftEntry(draft, id);
          sessOpen = null;
          saveState();
          renderSessionBody(scr);
        }
      });
    }
  });

  // 长按拖动调整已激活动作的顺序
  attachDragSort(list, {
    itemSelector: ".sess-wrap",
    enabled: true,
    onBeforeDrag: () => {
      sessOpen = null;
      list.querySelectorAll(".set-edit").forEach(n => n.remove());
      list.querySelectorAll(".set-row.open").forEach(r => r.classList.remove("open"));
    },
    onReorder: ids => {
      if (reorderActiveEntries(draft, ids)) { saveState(); renderSessionBody(scr); }
    }
  });
}

function finishSession(scr) {
  const draft = state.draft;
  if (!draft) return;
  const activeSet = activeIdSet(draft);
  const activeEntries = draft.entries.filter(e => !draft.activeIds || activeSet[e.id]);
  const done = activeEntries.reduce((n, e) => n + e.sets.filter(setDone).length, 0);
  if (!done) {
    openConfirmSheet({
      title: "还没有完成任何一组",
      desc: "继续训练，还是放弃这次训练？",
      okText: "放弃这次训练",
      danger: true,
      onOk: () => {
        state.draft = null;
        saveState();
        navigate("records", null, { replace: true, resetStack: true });
      }
    });
    return;
  }
  const log = finalizeDraft(draft);
  if (!log) { toast("没有可保存的记录"); return; }
  state.logs.unshift(log);
  state.logs.sort((a, b) => b.startAt - a.startAt);   // 补录的旧日期要落到正确位置
  state.draft = null;
  sessOpen = null;
  recalcPRs();                                        // PR 整表重算（补录也落回历史位置算，不只是给这条打标）
  saveState();
  autoBackup();                                       // 静默自动备份一份（安卓端保留最近 7 份）
  stopScreenTimer();
  haptic("save");
  navigate("summary", { id: log.id }, { replace: true });
}

// ============================================================
// 首页训练日历（年 / 月 / 周）
// ============================================================
let calView = { view: "month", date: null };    // date 为 "YYYY-MM-DD"，null = 今天

function calSelDate() { return calView.date || fmtDateFull(Date.now()); }
function calShiftDate(dateStr, days) {
  const d = parseDateStr(dateStr);
  return dateStrOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12));
}
function weekdayName(wd) { return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][wd] || ""; }

function calendarControlsHTML() {
  const views = [["year", "年"], ["month", "月"], ["week", "周"]];
  return '<div class="cal-tabs" id="calTabs">' +
      views.map(t =>
        '<button type="button" class="ct' + (calView.view === t[0] ? " on" : "") + '" data-v="' + t[0] + '">' + t[1] + '</button>'
      ).join("") +
    '</div>' +
    '<div class="cal-bar">' +
      '<button class="icon-btn cal-nav" id="calPrev" title="上一个">' + ICONS.chevL + '</button>' +
      '<div class="cal-title" id="calTitle"></div>' +
      '<button class="icon-btn cal-nav" id="calNext" title="下一个">' + ICONS.chevR + '</button>' +
      '<button class="cal-today" id="calToday">今天</button>' +
    '</div>' +
    '<div class="cal-status" id="calSub"></div><div class="cal-body" id="calBody"></div>';
}

function bindCalendarControls(scr) {
  scr.querySelectorAll("#calTabs .ct").forEach(t => {
    t.addEventListener("click", () => {
      if (calView.view === t.dataset.v) return;
      haptic("select");
      calView.view = t.dataset.v;
      renderCalendarBody(scr);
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
  renderCalendarBody(scr);
}

function renderCalendarBody(scr) {
  const sel = calSelDate();
  const todayKey = fmtDateFull(Date.now());
  const d = parseDateStr(sel);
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
    title.textContent = y + "年 " + m + "月";
    subTxt = trained ? "本月训练 " + trained + " 天" : "本月暂无训练";
    html = '<div class="cal-wd">' + ["日", "一", "二", "三", "四", "五", "六"].map(w => "<span>" + w + "</span>").join("") + '</div>' +
      '<div class="cal-grid">' + monthCells(y, m).map(k => {
        if (!k) return '<div class="cal-cell empty"></div>';
        const has = !!dayMap[k];
        const cls = "cal-cell cal-day" + (has ? " has" : "") + (k === todayKey ? " today" : "") + (k === sel ? " sel" : "");
        return '<button type="button" class="' + cls + '" data-date="' + k + '" aria-label="' + fmtDateShort(k) + (has ? '，有训练' : '') + '" aria-pressed="' + (k === sel) + '"><span class="cd-n">' + parseInt(k.slice(8), 10) + '</span><span class="cd-dot"></span></button>';
      }).join("") + '</div>' +
      '<div class="cal-note">有圆点的日期有训练记录</div>';
  } else if (calView.view === "year") {
    const y = d.getFullYear();
    const trainedDays = trainedDates.filter(k => k.slice(0, 4) === String(y)).length;
    title.textContent = y + " 年";
    subTxt = "全年训练 " + trainedDays + " 天";
    html = '<div class="yr-grid">';
    for (let m = 1; m <= 12; m++) {
      const ym = y + "-" + pad2(m);
      const cnt = trainedDates.filter(k => k.slice(0, 7) === ym).length;
      html += '<button type="button" class="yr-cell' + (cnt ? " has" : "") + '" data-m="' + m + '">' +
        '<div class="yr-head"><span class="yr-m">' + m + '月</span><span class="yr-c">' + (cnt ? cnt + " 天" : "—") + '</span></div>' +
        '<div class="yr-mini">' + monthCells(y, m).map(k => k ? '<i class="' + (dayMap[k] ? "on" : "") + '"></i>' : '<i class="blank"></i>').join("") + '</div>' +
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
      html += '<button type="button" class="cal-cell cal-day' + (g ? ' has' : '') + (k === sel ? ' sel' : '') +
        (k === todayKey ? ' today' : '') + '" data-date="' + k + '" aria-label="' + fmtDateShort(k) +
        (g ? '，有训练' : '') + '" aria-pressed="' + (k === sel) + '">' +
        '<small>' + weekdayName(dd.getDay()) + '</small><span class="cd-n">' + dd.getDate() + '</span><span class="cd-dot"></span></button>';
    }
    html += '</div>';
  }

  sub.textContent = subTxt;
  body.innerHTML = html;

  // 点日期 → 看当天的训练记录
  body.querySelectorAll("[data-date]").forEach(cell => {
    cell.addEventListener("click", () => {
      haptic("tap");
      calView.date = cell.dataset.date;
      journalDate = calView.date;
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
      renderCalendarBody(scr);
    });
  });
}

// 某一天的训练记录（从日历点进来）
function daySessionsHTML(day) {
  return day.logs.slice().sort((a, b) => (a.openedAt || a.startAt) - (b.openedAt || b.startAt))
    .map(log => '<section class="day-session"><div class="hist-date">' + esc((log.parts || []).join(" · ")) +
      ' · ' + logSetCount(log) + ' 组</div>' + (log.entries || []).map(entry => {
        const done = entry.sets.filter(setDone);
        if (!done.length) return "";
        return '<div class="la-block day-action" data-action-name="' + esc(entry.name) + '"><div class="la-head"><span class="la-name">' + esc(entry.name) +
          '</span><span class="la-vol">' + entryVolumeDisplay(entry).text + '</span></div>' +
          '<div class="day-action-meta">' + esc(entry.part) + ' · ' + done.length + ' 组</div>' +
          equipmentSelectHTML(entry, 'class="record-equipment" data-log="' + esc(log.id) + '" data-entry="' + esc(entry.id) + '"') +
          setsTableHTML(done, entry.unit) + '</div>';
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
        ? '<div class="log-card glass day-view">' + daySessionsHTML(day) + '<div class="lc-foot">' + dayFootText(day) + '</div></div>'
        : '<div class="empty-hint">这一天没有训练记录</div>') +
    '</div>';
  scr.querySelector("#dayBack").addEventListener("click", () => { haptic("tap"); back(); });
  scr.querySelectorAll(".record-equipment").forEach(select => {
    select.addEventListener("change", () => {
      if (setRecordedEquipment(select.dataset.log, select.dataset.entry, select.value || null)) {
        const label = select.closest(".equipment-field");
        const illustration = label.querySelector(".equipment-art");
        if (illustration) illustration.remove();
        label.insertAdjacentHTML("afterbegin", equipmentArtHTML(select.value));
        haptic("save");
        toast("已保存器械");
      }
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
    const h = w.count ? Math.max(3, (base - top) * (w.count / max)) : 1.5;
    const y = base - h;
    bars += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) +
      '" rx="3" fill="' + (w.isThis ? "#5eb2ff" : "rgba(94,178,255,.38)") + '"/>';
    if (w.count) {
      bars += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (y - 4).toFixed(1) +
        '" font-size="8" fill="#8a97ad" text-anchor="middle">' + w.count + '</text>';
    }
    bars += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 8) +
      '" font-size="7" fill="#55617a" text-anchor="middle">' + (w.isThis ? "本周" : esc(w.label)) + '</text>';
  });
  return '<svg class="st-week-chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img">' +
    '<line x1="' + padX + '" y1="' + base + '" x2="' + (W - padX) + '" y2="' + base + '" stroke="rgba(255,255,255,.08)" stroke-width="1"/>' +
    bars + '</svg>';
}

function renderStats(root) {
  const ov = statsOverview();
  const scr = el('<div class="screen"></div>');
  let html =
    '<div class="topbar">' +
      '<button class="icon-btn" id="stBack">' + ICONS.back + '</button>' +
      '<div class="title">训练统计<div class="subtitle">只汇总已记录的事实</div></div>' +
      '<div style="width:38px"></div>' +
    '</div>' +
    '<div class="card-list" id="statsBody">';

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
  html += '</div>';

  scr.innerHTML = html;
  scr.querySelector("#stBack").addEventListener("click", () => { haptic("tap"); back(); });
  root.appendChild(scr);
  return scr;
}

// ============================================================
// 通用弹层
// ============================================================
function closeSheetEl(mask, sheet) {
  mask.classList.remove("show");
  sheet.classList.remove("show");
  setTimeout(() => { mask.remove(); sheet.remove(); }, 380);
}

// ---------- 检查更新（GitHub Releases；应用内下载安装） ----------
let updateChecking = false;

function openUpdateSheet(info) {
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
  requestAnimationFrame(() => { mask.classList.add("show"); sheet.classList.add("show"); });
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
      AndroidBridge.downloadAndInstall(info.apkUrl, info.apkName, info.version);
      toast("正在下载 v" + info.version + "…");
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
  // 安卓端：原生同步 GET（跑在 JavaBridge 线程），避开 WebView 跨域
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
  requestAnimationFrame(() => { mask.classList.add("show"); sheet.classList.add("show"); });
  const close = () => closeSheetEl(mask, sheet);
  mask.addEventListener("click", close);
  sheet.querySelector("#cfCancel").addEventListener("click", () => { haptic("tap"); close(); });
  sheet.querySelector("#cfOk").addEventListener("click", () => {
    haptic("select");
    close();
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

  const scr = el('<div class="screen"></div>');
  scr.innerHTML =
    '<div class="sum-wrap">' +
      '<div class="sum-icon">' + ICONS.check + '</div>' +
      '<div class="sum-title">已保存</div>' +
      '<div class="sum-date">' + fmtDateCN(log.startAt) + ' · ' + esc((log.parts || []).join(" + ")) + '</div>' +
      '<div class="stat-row three" style="margin-top:18px">' +
        '<div class="stat-card glass"><div class="stat-label">完成组数</div><div class="stat-val">' + (log.summary ? log.summary.sets : 0) + '</div></div>' +
        '<div class="stat-card glass"><div class="stat-label">总容量</div><div class="stat-val">' +
          ((log.summary && log.summary.volumeKg) ? fmtVolume(log.summary.volumeKg)
            : ((log.summary && log.summary.plateVolume) ? Math.round(log.summary.plateVolume) + ' 片次' : '0 kg')) + '</div></div>' +
        '<div class="stat-card glass"><div class="stat-label">PR</div><div class="stat-val">' + (pr ? pr + " 项" : "—") + '</div></div>' +
      '</div>' +
      '<button class="ok-btn sum-btn" id="sumDone">返回记录</button>' +
    '</div>';

  scr.querySelector("#sumDone").addEventListener("click", () => {
    haptic("tap");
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
  const vals = series.map(p => p.volumeKg);
  const max = Math.max.apply(null, vals);
  const min = Math.min.apply(null, vals);
  const span = (max - min) || max || 1;
  const n = series.length;
  const X = i => padX + (W - padX * 2) * (i / (n - 1));
  const Y = v => (H - padBottom) - ((H - padTop - padBottom) * ((v - min) / span));

  const pts = series.map((p, i) => X(i).toFixed(1) + "," + Y(p.volumeKg).toFixed(1)).join(" ");
  const dots = series.map((p, i) =>
    '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p.volumeKg).toFixed(1) + '" r="2.6" fill="#5eb2ff"/>').join("");
  const labels = series.map((p, i) => {
    const back = n - 1 - i;
    const t = back === 0 ? "本次" : (back === 1 ? "上次" : back + "次前");
    return '<text x="' + X(i).toFixed(1) + '" y="' + (H - 7) + '" font-size="7.5" fill="#55617a" text-anchor="middle">' + t + '</text>';
  }).join("");
  const volTxt = p => (p.volumeText || fmtVolume(p.volumeKg));
  const maxP = series[vals.indexOf(max)];
  const lastP = series[n - 1];
  // 最大值正好是最后一次时，只保留右侧「本次」标签，别重复画两个一样的数
  const topTxt = maxP === lastP ? "" : '<text x="' + padX + '" y="10" font-size="8.5" fill="#55617a">' + volTxt(maxP) + '</text>';
  const lastTxt = '<text x="' + (W - padX) + '" y="' + (Y(lastP.volumeKg) - 17).toFixed(1) +
    '" font-size="8.5" fill="#5eb2ff" text-anchor="end">' + volTxt(lastP) + '</text>';
  // 每个点上方标当次的重量（最大重量）：一眼看出这次进步来自「加重量」还是「加次数」
  const wtLabels = series.map((p, i) =>
    p.weightText
      ? '<text x="' + X(i).toFixed(1) + '" y="' + (Y(p.volumeKg) - 6).toFixed(1) +
          '" font-size="7.2" fill="#8a97ad" text-anchor="middle">' + esc(p.weightText) + '</text>'
      : ""
  ).join("");

  return '<svg class="vol-chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img">' +
      '<polyline points="' + pts + '" fill="none" stroke="#5eb2ff" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>' +
      dots + labels + topTxt + lastTxt + wtLabels +
    '</svg>';
}

function equipmentHistoryHTML(ex) {
  return equipmentOptions(ex).map(equipment => {
    const history = equipmentHistory(ex, equipment.id);
    return '<div class="set-card glass equipment-history"><div class="sd-row"><span class="sd-label">同机历史</span>' +
      '<span class="hist-count equipment-history-name">' + equipmentArtHTML(equipment.id) + esc(equipment.name) + '</span></div>' + (history.length
        ? history.map(({ log, entry }) => '<div class="hist-day"><div class="hist-date">' +
          fmtDateShort(logDate(log)) + '</div>' + setsTableHTML(entry.sets.filter(setDone), entry.unit) + '</div>').join("")
        : '<div class="sd-note">暂无这台器械的记录</div>') + '</div>';
  }).join("");
}

function renderExDetail(root, params) {
  const ex = findExercise(params.id);
  if (!ex) { navigate("main", null, { replace: true }); return null; }
  const best = exerciseMaxVolume(ex.id, ex.name);
  const series = exerciseVolumeSeries(ex.id, ex.name, 8);
  const histDays = exerciseHistoryDays(ex.id, ex.name);   // 新→旧，一天一块
  const unit = ex.unit || "kg";

  const scr = el('<div class="screen"></div>');
  scr.innerHTML =
    '<div class="topbar">' +
      '<button class="icon-btn" id="edBack">' + ICONS.back + '</button>' +
      '<div class="title">' + esc(ex.name) + '<div class="subtitle">' + esc(ex.part) + ' · 动作详情</div></div>' +
      '<div style="width:38px"></div>' +
    '</div>' +
    '<div class="card-list">' +
      '<div class="set-card glass">' +
        '<div class="sd-row"><span class="sd-label">重量单位</span>' +
          '<div class="unit-seg" id="unitSeg">' +
            UNITS.map(u => '<div class="' + (unit === u ? "on" : "") + '" data-u="' + u + '">' + u + '</div>').join("") +
          '</div>' +
        '</div>' +
        '<div class="sd-note">改单位对该动作<b>全局生效</b>：历史记录一起换成新单位，数值不换算</div>' +
        '<button type="button" class="mini-btn" id="editMuscleMapping">配置肌肉归属</button>' +
        (unit === "片" ? '<div class="sd-note">按片记录时容量记作「片次」，不与 kg 相加</div>' : '') +
      '</div>' +
      (best
        ? '<div class="set-card glass">' +
            '<div class="sd-row"><span class="sd-label">' + (best.isBodyweight ? "最近一次（自重）" : "历史最大容量") + '</span>' +
              '<span class="sd-value">' + best.volumeText + '</span></div>' +
            '<div class="sd-note">' + fmtDateShort(best.date) +
              (best.isBodyweight ? ' · 自主动作没有重量，按总次数看趋势' : '') + '</div>' +
            '<div class="sd-sets">' + esc(best.setsText) + '</div>' +
          '</div>'
        : '<div class="set-card glass"><div class="sd-note">还没有这个动作的记录</div></div>') +
      '<div class="chart-card glass">' +
        '<div class="chart-title">' + (best && best.isBodyweight ? "次数趋势" : "容量趋势") +
          '<span class="chart-sub">最近 ' + series.length + ' 次（右侧为最近）</span></div>' +
        volumeChartSVG(series) +
      '</div>' +
      equipmentHistoryHTML(ex) +
      '<div class="set-card glass hist-card">' +
        '<div class="sd-row"><span class="sd-label">历史记录</span>' +
          '<span class="hist-count">' + histDays.length + ' 天</span></div>' +
        (histDays.length
          ? histDays.map(d =>
              '<div class="hist-day">' +
                '<div class="la-head"><span class="hist-date">' + fmtDateShort(d.date) + '</span>' +
                  '<span class="la-vol">' + entryVolumeDisplay(d.entry).text + '</span></div>' +
                setsTableHTML(d.entry.sets, d.entry.unit) +
              '</div>').join("")
          : '<div class="sd-note">还没有这个动作的记录</div>') +
      '</div>' +
    '</div>';

  scr.querySelector("#edBack").addEventListener("click", () => { haptic("tap"); back(); });
  scr.querySelector("#editMuscleMapping").addEventListener("click", () => navigate("muscleMapping", { id: ex.id }));

  scr.querySelectorAll("#unitSeg div").forEach(d => {
    d.addEventListener("click", () => {
      const u = d.dataset.u;
      if (u === (ex.unit || "kg")) return;
      const touched = countEntriesOfExercise(ex.id, ex.name);
      const apply = () => {
        haptic("select");
        setExerciseUnit(ex.id, u, ex.name);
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
