// UI 集成测试主体（在 jsdom 窗口中、与业务脚本同一作用域内执行）
function cur(sel) { const s = currentScreen(); return s && s.querySelector(sel); }
function curAll(sel) { const s = currentScreen(); return s ? Array.from(s.querySelectorAll(sel)) : []; }
function lastEl(sel) { const l = document.querySelectorAll(sel); return l.length ? l[l.length - 1] : null; }
function tapTab(name) {
  const t = curAll(".tab-item").find(x => x.dataset.tab === name);
  if (!t) {
    const s = currentScreen();
    console.log("NO TAB [" + name + "] screen=" + (s && s.className) + " tabs=" + curAll(".tab-item").length +
      " text=" + (s ? s.textContent.slice(0, 60).replace(/\s+/g, " ") : "null"));
    throw new Error("缺少标签: " + name);
  }
  t.click();
}
function change(el, v) { el.value = v; el.dispatchEvent(new window.Event("change", { bubbles: true })); }
function dblClick(el) { el.click(); el.click(); }          // 双击激活候选行
function activateRow(i) {
  const rows = curAll(".pool-row");
  if (!rows[i]) throw new Error("候选行不存在: 索引 " + i + "，当前 " + rows.length + " 行");
  dblClick(rows[i]);
}

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log("FAIL:", m); } }

const TODAY = fmtDateFull(Date.now());

// 1. 首页是记录页
ok(!!cur("#recList"), "首页应为训练记录");
ok(cur(".tab-item.on").dataset.tab === "records", "默认标签应为记录");
ok(curAll(".tab-item").map(item => item.dataset.tab).join(",") === "records,review,training,plan,settings" &&
  curAll('.tab-item[aria-current="page"]').length === 1, "五栏应保留顺序并唯一标记当前页");
ok(/还没有训练记录/.test(currentScreen().textContent), "空状态缺失");
ok(!cur(".log-export"), "空状态不能出现导出按钮");
ok(curAll(".tabbar .nav-lens").length === 1 && curAll(".tabbar button").length === 5,
  "透镜不能额外复制可操作的导航按钮");

// 2. 切到计划页
tapTab("plan");
ok(!!cur("#mainList"), "未能进入计划页");
ok(curAll(".part-tab").length === 7, "部位导航应为 7 个: " + curAll(".part-tab").length);
ok(curAll(".part-tab").map(t => t.textContent).join(",") === "胸,背,肩,肱二,肱三,腿,腹", "部位名称错误");

// 3. 添加动作（胸）
cur("#mainAdd").click();
ok(!!cur("#aName"), "未能进入新增动作界面");
cur("#aName").value = "杠铃卧推";
cur("#aOk").click();
ok(state.exercises.length === 1, "动作未添加");

// 4. 添加动作（肱二）
state.ui.part = "肱二";
refreshMain();
cur("#mainAdd").click();
cur("#aName").value = "杠铃弯举";
cur("#aOk").click();
ok(state.exercises.length === 2 && state.exercises[1].part === "肱二", "肱二动作未添加");

// 5. 计划卡片：无记录时的空态
state.ui.part = "胸";
refreshMain();
ok(!!cur(".ex-card .ex-thumb img") && /胸/.test(cur(".ex-card .ex-part").textContent) &&
  !/还没有记录|历史最大|480 kg/.test(cur(".ex-card").textContent), "无记录计划卡应显示部位+肌肉缩略图，不写历史最大");

// 6. 开始训练页：默认日期 / 三个训练日 / 默认勾选
tapTab("records");
cur("#startBtn").click();
ok(!!cur("#pickDate"), "缺少日期选择");
ok(curAll(".tabbar .tab-item").length === 5 && cur(".tabbar .tab-item.on")?.dataset.tab === "training",
  "开始训练选日页也应保持同一底栏");
ok(cur("#pickDate").value === TODAY, "日期默认应为今天: " + cur("#pickDate").value);
ok(curAll(".day-btn").length === 4 && /补强/.test(curAll(".day-btn")[3].textContent), "应有推/拉/腿/补强训练日");
ok(/推/.test(curAll(".day-btn")[0].textContent) && /拉/.test(curAll(".day-btn")[1].textContent) && /腿/.test(curAll(".day-btn")[2].textContent), "训练日名称错误");
ok(curAll(".part-chip").length === 7, "自定义部位应列出全部 7 个部位");
ok(curAll(".part-chip.on").map(c => c.dataset.p).join(",") === "肩,肱二,肱三,腹",
  "自定义默认勾选错误: " + curAll(".part-chip.on").map(c => c.dataset.p).join(","));

// 7. 点「推」→ 选中 胸肩肱三腹
curAll(".day-btn")[0].click();
ok(curAll(".part-chip.on").map(c => c.dataset.p).join(",") === "胸,肩,肱三,腹", "推日选中错误");
ok(curAll(".day-btn")[0].classList.contains("on"), "推日未高亮");

// 8. 手动取消一个部位 → 预设高亮消失
curAll(".part-chip").find(c => c.dataset.p === "腹").click();
ok(!curAll(".day-btn")[0].classList.contains("on"), "手动改动后预设不应继续高亮");
ok(curAll(".part-chip.on").map(c => c.dataset.p).join(",") === "胸,肩,肱三", "取消勾选失败");
curAll(".part-chip").find(c => c.dataset.p === "腹").click();

// 9. 日期：补录 + 未来日期拦截
change(cur("#pickDate"), "2026-11-20");
ok(/补录/.test(cur("#dateNote").textContent), "补录日期未提示");
change(cur("#pickDate"), "2099-01-01");
ok(cur("#pickDate").value === TODAY, "未来日期应被纠正: " + cur("#pickDate").value);
change(cur("#pickDate"), "2026-11-20");

// 10. 生成清单
cur("#pickGo").click();
ok(!!state.draft, "草稿未生成");
ok(state.draft.date === "2026-11-20", "草稿日期错误: " + state.draft.date);
ok(!!cur("#sessList"), "未能进入训练页");
ok(state.draft.entries.length === 1, "只有胸有动作，条目数应为 1: " + state.draft.entries.length);
ok(state.draft.entries[0].sets.length === 3, "无历史应生成 3 组");
ok(state.draft.parts.join(",") === "胸,肩,肱三,腹", "草稿应保留选中的四个部位: " + state.draft.parts.join(","));
ok(state.draft.activeIds.length === 0, "刚生成清单不应有已激活动作");
ok(curAll(".pool-row").length === 1, "应只显示候选行: " + curAll(".pool-row").length);
ok(curAll(".sess-wrap").length === 0, "未激活不应出现记录卡");
ok(cur("#sClock").textContent === "00:00", "未激活时计时不应开始: " + cur("#sClock").textContent);
ok(/加入首个动作/.test(cur("#sClockLb").textContent), "未加入时应提示计时条件");

// 10.1 单击追加，连续点按同一行不会重复加入
const poolRow0 = curAll(".pool-row")[0];
poolRow0.click();
ok(state.draft.activeIds.length === 1, "单击应加入");
ok(cur("#trainingPool").open, "加入后候选池应保持展开，不再每加必折叠");
poolRow0.click();
ok(state.draft.activeIds.length === 1, "连点不应重复加入");
ok(curAll(".sess-wrap").length === 1, "激活后应出现记录卡");
ok(curAll(".pool-row").length === 0, "激活后候选行应消失");
ok(typeof state.draft.openedAt === "number", "首次激活应开始计时");
ok(!!cur("#sClock") && /^\d{1,2}:\d{2}$/.test(cur("#sClock").textContent), "训练页缺少计时: " + (cur("#sClock") && cur("#sClock").textContent));

// 11. 次数用 5–15 预设，填完自动记录（不需要点完成）
curAll(".set-row")[0].click();
ok(!!cur(".set-edit"), "点行未展开编辑区");
ok(cur('button.set-row[aria-expanded="true"]') === cur(".set-row") &&
  cur(".set-row .sr-rir").textContent === "—", "组行应可键盘操作，未填 RIR 独立显示");
ok(curAll(".rep-chip").length === 11, "次数预设应为 5–15 共 11 个: " + curAll(".rep-chip").length);
ok(curAll(".rep-chip")[0].dataset.rep === "5", "预设应从 5 开始");
curAll(".rep-chip").find(c => c.dataset.rep === "12").click();
ok(state.draft.entries[0].sets[0].reps === 12, "点预设未写入次数");
ok(state.draft.entries[0].sets[0].done === true, "只记了次数就应算记下（自重动作重量为 0）");
ok(curAll(".set-row")[0].classList.contains("done"), "行上未出现完成标记");
const firstRirTarget = cur('.rir-chip[data-r="0"]');
const nextSetTarget = curAll(".set-row")[1];
change(cur("#stWt"), "40");
ok(firstRirTarget === cur('.rir-chip[data-r="0"]') && nextSetTarget === curAll(".set-row")[1],
  "重量失焦时保留准备点按的 RIR 和下一组节点");
ok(cur(".set-row .sr-weight").textContent === "40" && cur(".set-row .sr-reps").textContent === "12",
  "改重量应原位同步组表");
change(cur("#stReps"), "19");
ok(cur(".rep-chip.on").dataset.rep === "19" && cur(".sr-reps").textContent === "19" &&
  firstRirTarget === cur('.rir-chip[data-r="0"]'), "自定义次数应同步选中值且保留 RIR 按钮");
change(cur("#stReps"), "12");
ok(!cur(".rep-custom") && cur('.rep-chip.on').dataset.rep === "12", "返回预设次数后应清掉临时选项");
firstRirTarget.click();
ok(cur(".sr-rir").textContent === "0" && cur(".set-row").getAttribute("aria-label").includes("RIR 0"),
  "RIR 为零时，表格和无障碍名称都应保留零");
ok(state.draft.entries[0].sets[0].weight === 40, "改重量失败");
ok(state.draft.entries[0].sets[0].done === true, "填了重量后仍应保持完成");

// 11.1 RIR 仍可补
ok(curAll(".rir-chip").length === 7, "RIR 应有「不记」+0~5 共 7 个");
curAll(".rir-chip").find(c => c.dataset.r === "2").click();
ok(state.draft.entries[0].sets[0].rir === 2, "RIR 未记录");

// 11.2 清空该组 → 自动取消完成 → 重新填回
cur("#stClear").click();
ok(state.draft.entries[0].sets[0].reps === 0 && state.draft.entries[0].sets[0].weight === 0, "清空未归零");
ok(state.draft.entries[0].sets[0].done === false, "清空后不应仍算记下");
change(cur("#stWt"), "40");
curAll(".rep-chip").find(c => c.dataset.rep === "12").click();
ok(state.draft.entries[0].sets[0].done === true, "重新填写后未自动完成");
ok(state.draft.entries[0].sets[0].rir === null, "清空应把 RIR 也清掉");
curAll(".rir-chip").find(c => c.dataset.r === "2").click();
ok(state.draft.entries[0].sets[0].rir === 2, "清空后 RIR 补不回来");

// 11.3 组数：加一组 / 删一组
ok(curAll(".set-row").length === 3, "初始应 3 行");
cur(".sc-add").click();
ok(state.draft.entries[0].sets.length === 4, "点「加一组」未增加组");
ok(state.draft.entries[0].sets[3].weight === 40, "新增组应沿用已填重量");
ok(state.draft.entries[0].sets[3].reps === 12, "新增组应沿用最后一组次数");
ok(state.draft.entries[0].sets[3].done === false, "新增组不应自动算完成");
ok(/4 组/.test(cur(".sc-meta").textContent), "组数未刷新");
cur("#stDel").click();
ok(state.draft.entries[0].sets.length === 3, "删除该组未生效");
ok(state.draft.entries[0].sets.map(s => s.setNo).join(",") === "1,2,3", "删组后组号未重排");

// 11.4 D-12 已确认组：删除前必确认，确认成功后提供一键撤销
curAll(".set-row")[0].click();
ok(!!cur(".set-edit"), "已确认组应可展开以删除");
const beforeDel = JSON.parse(JSON.stringify(state.draft.entries[0].sets[0]));
cur("#stDel").click();
ok(!!document.querySelector("#cfOk"), "删除已确认组必须先确认");
const realSetTimeout = window.setTimeout;
window.setTimeout = (fn, ms) => (ms <= 500 ? (fn(), 0) : realSetTimeout(fn, ms));
document.querySelector("#cfOk").click();
window.setTimeout = realSetTimeout;
ok(state.draft.entries[0].sets.length === 2, "确认后应删除已确认组");
ok(!!cur(".sess-undo") && /已删除第 1 组/.test(cur(".sess-undo").textContent), "删除已确认组后应提供一键撤销");
cur(".sess-undo-btn").click();
ok(state.draft.entries[0].sets.length === 3, "撤销应把删除的组放回");
ok(state.draft.entries[0].sets.map(s => s.setNo).join(",") === "1,2,3", "撤销后组号应重排");
const restoredSet = state.draft.entries[0].sets[0];
ok(restoredSet.reps === beforeDel.reps && restoredSet.weight === beforeDel.weight &&
  restoredSet.rir === beforeDel.rir && restoredSet.done === true, "撤销应保留原组次数/重量/RIR/完成态");
ok(!cur(".sess-undo"), "撤销后撤销条应消失");

// 12. 结束 → 汇总（含本次时长）
ok(finalizeDraft(state.draft).durationMin === null, "未填写的补录时长不能按录入耗时计算");
change(cur("#sDuration"), "37");
const existingDraft = state.draft;
window.AndroidBridge = { loadData: () => "", saveData: () => false };
cur("#sFinish").click();
ok(state.draft === existingDraft && state.logs.length === 0 && !!cur("#sessList"), "主存写失败后应保留草稿并允许重试");
delete window.AndroidBridge;
cur("#sFinish").click();
ok(!!cur("#sumDone"), "未进入汇总页");
ok(state.logs.length === 1, "记录未保存");
ok(state.logs[0].date === "2026-11-20", "记录日期错误");
ok(state.logs[0].summary.sets === 1, "组数错误");
ok(state.logs[0].summary.volumeKg === 480, "容量错误: " + state.logs[0].summary.volumeKg);
ok(state.logs[0].parts.join(",") === "胸", "标题应只保留实际练过的部位: " + state.logs[0].parts.join(","));
ok(state.logs[0].durationMin === 37, "补录应保存明确填写的时长");

// 13. 记录摘要展开一步即可看表格明细
cur("#sumDone").click();
ok(!!cur("#recList"), "未返回记录页");
const quickCard = curAll(".log-card")[0];
ok(!quickCard.querySelector(".la-tbl") && quickCard.querySelector(".journal-set-count strong")?.textContent === "1", "记录首页应压缩成组数摘要");
quickCard.querySelector(".lc-open").click();
const card0 = cur(".day-view");
ok(card0.classList.contains("day-view-v52"), "日详情外层应为无框版式");
ok(!!card0.querySelector(".la-tbl"), "当天详情未显示完整组表");
ok(!!card0.querySelector(".la-name"), "动作名未单独成行");
ok(/480 kg/.test(card0.querySelector(".la-vol").textContent), "动作行尾未显示本次总容量: " + card0.querySelector(".la-vol").textContent);
ok(/11月20日/.test(currentScreen().textContent), "详情未显示日期");
ok(/分钟/.test(card0.textContent), "卡片未显示训练时长");
ok(card0.querySelectorAll(".la-tbl td").length === 3, "1 组数据应有 3 个单元格（重量/次数/RIR）: " + card0.querySelectorAll(".la-tbl td").length);
const tblRows = Array.from(card0.querySelectorAll(".la-tbl tr"));
ok(/重量/.test(tblRows[1].textContent) && /kg/.test(tblRows[1].textContent), "重量行应带单位");
ok(/次/.test(tblRows[2].textContent), "缺次数行");
ok(/RIR/.test(tblRows[3] ? tblRows[3].textContent : ""), "记录过 RIR 应显示 RIR 行");
ok(card0.querySelector(".la-tbl td").textContent === "40", "重量数值错误");
ok(card0.querySelector(".lc-rows") === null, "旧的一行四列布局应已移除");
back();
{
  const row = cur(".log-wrap");
  const action = row.querySelector(".ex-delete");
  const picture = row.querySelector(".log-export");
  ok(picture.tabIndex === -1 && picture.getAttribute("aria-hidden") === "true" &&
    picture.querySelector("svg") && !picture.textContent.trim(), "收起时导出图标不可聚焦");
  picture.click();
  ok(!document.querySelector("#recordShareDialog") && !document.querySelector("#cfOk"),
    "隐藏的导出键不能触发分享或删除");
  ok(action.getAttribute("aria-hidden") === "true" && action.tabIndex === -1, "收起时删除操作应退出焦点顺序");
  row.querySelector(".log-card").dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 220 }));
  window.dispatchEvent(new MouseEvent("pointermove", { clientX: 130 }));
  ok(row.classList.contains("swipe-revealed") && row.querySelector(".log-card").style.getPropertyValue("--swipe-space") === "64px",
    "v5.3 左滑一开始就应切到完整露出删除位的第二状态（64px）");
  window.dispatchEvent(new MouseEvent("pointermove", { clientX: 40 }));
  ok(row.querySelector(".log-card").style.getPropertyValue("--swipe-space") === "64px",
    "v5.3 删除按钮完全露出后继续左滑不应再多滑一截");
  window.dispatchEvent(new MouseEvent("pointerup", { clientX: 130 }));
  ok(picture.tabIndex === 0 && picture.getAttribute("aria-hidden") === "false" &&
    picture.getAttribute("aria-label").includes("导出"), "展开后导出键应提供可访问名称");
  ok(row.classList.contains("swipe-revealed") && action.getAttribute("aria-hidden") === "false" &&
    action.getAttribute("aria-label") === "删除这一天的记录" && !action.querySelector("span") &&
    action.textContent.trim() === "" && !!action.querySelector("svg"), "左滑应只露出无文字图标（无障碍名仍在）");
  cur("#recordEntries").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  cur("#recordEntries").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  ok(!row.classList.contains("swipe-revealed") && state.logs.length === 1, "收起左滑操作应保留记录");
  const originalShare = openRecordShare;
  let requested = null;
  try {
    openRecordShare = logs => { requested = logs; };
    const swipe = (x, type) => {
      row.querySelector(".log-card").dispatchEvent(new MouseEvent("pointerdown", {bubbles:true,clientX:200}));
      window.dispatchEvent(new MouseEvent("pointermove", {clientX:x}));
      window.dispatchEvent(new MouseEvent(type, {clientX:x}));
      row.dispatchEvent(new MouseEvent("click", {bubbles:true}));
    };
    swipe(100, "pointercancel");
    ok(!row.__open && picture.tabIndex === -1, "中断手势不应留下可操作按钮");
    swipe(100, "pointerup");
    swipe(290, "pointerup");
    ok(!row.__open && picture.tabIndex === -1 && action.tabIndex === -1, "右滑应关闭两项操作");
    swipe(110, "pointerup");
    picture.querySelector("svg").dispatchEvent(new MouseEvent("click", {bubbles:true}));
    ok(requested?.length === 1 && requested[0] === state.logs[0] && !row.__open &&
      !document.querySelector("#cfOk"), "点导出仅传入当天记录并收起按钮，不弹删除确认");
  } finally { openRecordShare = originalShare; }
}

// 14. 勾选 + 复制（文本要带 RIR 与本次时长）
curAll(".lc-check")[0].click();
ok(cur("#copyBar").classList.contains("show"), "勾选后未出现复制条");
ok(/已选 1 天/.test(cur("#copyCount").textContent), "选中数量错误: " + cur("#copyCount").textContent);
const selLogs = selectedLogs();
ok(selLogs.length === 1, "selectedLogs 数量错误");
const ctext = buildLogsText(selLogs);
ok(/RIR/.test(ctext), "复制文本缺 RIR 列:\n" + ctext);
ok(/\dmin/.test(ctext), "复制文本缺本次时长:\n" + ctext);
ok(/2026-11-20/.test(ctext) && /杠铃卧推/.test(ctext) && /40 kg/.test(ctext), "复制文本内容错误:\n" + ctext);
ok(/12/.test(ctext.split("\n").pop() || ""), "复制文本缺次数:\n" + ctext);
document.execCommand = () => true;          // jsdom 无剪贴板，桩掉兜底路径
cur("#copyDo").click();
ok(!cur("#copyBar").classList.contains("show"), "复制后应清空选择");

// 15. 计划卡：归属部位 + 肌肉缩略图（不再把历史最大/日期/组串塞进列表）
tapTab("plan");
state.ui.part = "胸";
refreshMain();
const planTxt = curAll(".ex-card").map(c => c.textContent).join(" ");
ok(!!cur(".ex-card .ex-thumb img") && cur(".ex-card .ex-thumb img").getAttribute("src") === "assets/v5.3/relief-chest.png",
  "计划卡应显示该动作的局部肌肉缩略图: " + (cur(".ex-card .ex-thumb img") && cur(".ex-card .ex-thumb img").getAttribute("src")));
ok(/胸/.test(planTxt) && !/480 kg|11月20日|历史最大/.test(planTxt),
  "计划卡不应再展示历史最大/日期/组串: " + planTxt.slice(0, 120));

// 16. 动作详情：三种单位 + 改单位全局生效
curAll(".ex-card")[0].click();
ok(currentScreen().classList.contains("exdetail-screen"), "动作详情应使用无框账页分节");
ok(!!cur(".ex-mapping-card") && !!cur("#editMuscleMapping") && !!cur(".ex-map-fig img") &&
  cur("#editMuscleMapping").closest(".ex-mapping-card") === cur(".ex-mapping-card"),
  "v5.3 动作详情应有独立肌群归属格（目标肌群图 + 调整入口）");
ok(curAll("#unitSeg div").length === 3, "单位应有 kg/lbs/片 三种: " + curAll("#unitSeg div").length);
ok(/历史最大容量/.test(currentScreen().textContent), "详情页缺少历史最大容量");
ok(/至少 2 次/.test(currentScreen().textContent), "只有一次记录时应提示无法画趋势");
curAll("#unitSeg div").find(d => d.dataset.u === "lbs").click();
ok(!!document.querySelector(".sheet"), "有历史时改单位应弹二次确认");
document.querySelector(".sheet-mask").click();
setExerciseUnit(state.exercises[0].id, "lbs");
ok(findExercise(state.exercises[0].id).unit === "lbs", "单位未保存");
ok(state.logs[0].entries[0].unit === "lbs", "历史记录的 unit 未同步为 lbs");

// 16.1 改成「片」：容量改按片次，不与 kg 相加
setExerciseUnit(state.exercises[0].id, "片");
ok(state.logs[0].entries[0].unit === "片", "片单位未同步到历史");
ok(/片次/.test(entryVolumeDisplay(state.logs[0].entries[0]).text), "片单位容量应显示片次: " + entryVolumeDisplay(state.logs[0].entries[0]).text);
ok(entryVolumeKg(state.logs[0].entries[0]) === 0, "片单位不应折算成 kg");
ok(state.logs[0].summary.plateSets === 1, "记录未单独统计片的组数");
setExerciseUnit(state.exercises[0].id, "kg");   // 后面的断言要用 kg
back();
ok(!!cur("#mainList"), "从动作详情返回失败");

// 17. 第二次训练（同一个动作）→ 沿用上次 + 趋势图
tapTab("records");
cur("#startBtn").click();
ok(curAll(".part-chip.on").map(c => c.dataset.p).join(",") === "肩,肱二,肱三,腹", "再次进入应回到自定义默认勾选");
curAll(".day-btn")[0].click();
cur("#pickGo").click();
ok(state.draft.entries[0].sets.length === 1, "应沿用上次 1 组: " + state.draft.entries[0].sets.length);
ok(curAll(".pool-row").length === 1 && curAll(".sess-wrap").length === 0, "再次训练也应先显示候选行");
activateRow(0);
ok(!!cur(".sc-name.link"), "训练页动作名应可点进详情");
cur("#sessList").scrollTop = 120;                  // 模拟滚到中途
cur(".sc-name.link").click();
ok(/动作详情/.test(currentScreen().textContent), "训练中点动作名未进入动作详情");
back();
ok(!!cur("#sessList"), "从动作详情返回训练页失败");
ok(cur("#sessList").scrollTop === 120, "从详情返回应恢复滚动位置: " + cur("#sessList").scrollTop);
ok(state.draft.entries[0].sets[0].reps === 12 && state.draft.entries[0].sets[0].weight === 40, "应沿用上次次数与重量");
curAll(".set-row")[0].click();
curAll(".rep-chip").find(c => c.dataset.rep === "12").click();
ok(state.draft.entries[0].sets[0].done === true, "点同值预设也应记为完成");
cur("#sFinish").click();
ok(state.logs.length === 2, "第二条记录未保存");
ok(state.logs[0].date === TODAY, "新记录应排在最前");
cur("#sumDone").click();

// 17.1 训练顺序 = 双击顺序；拖动重排；取消激活回到候选池
state.draft = createDraft(["胸", "肱二"], TODAY);
navigate("session");
ok(state.draft.entries.length === 2, "应生成两个动作条目: " + state.draft.entries.length);
ok(curAll(".pool-row").length === 2 && curAll(".sess-wrap").length === 0, "初始应全是候选行");
const poolRows = curAll(".pool-row");
const idA = poolRows[0].dataset.id, idB = poolRows[1].dataset.id;
dblClick(poolRows[1]);
ok(state.draft.activeIds.join(",") === idB, "第一个激活的应排在最前");
dblClick(curAll(".pool-row")[0]);
ok(state.draft.activeIds.join(",") === idB + "," + idA, "训练顺序应为双击顺序: " + state.draft.activeIds.join(","));
ok(curAll(".sess-wrap")[0].dataset.id === idB, "第一张卡片应为先双击的动作");
const sessList = cur("#sessList");
ok(!!sessList.__swipeOpts && sessList.__swipeOpts.wrapSelector === ".sess-wrap", "训练页未挂载左滑删除");
ok(!!sessList.__dragOpts && sessList.__dragOpts.itemSelector === ".sess-wrap" && sessList.__dragOpts.enabled, "训练页未开启长按拖拽");
ok(reorderActiveEntries(state.draft, [idA, idB]) === true, "重排返回失败");
ok(state.draft.activeIds[0] === idA, "重排结果错误");
ok(deactivateDraftEntry(state.draft, idA) === true, "取消激活失败");
ok(state.draft.activeIds.join(",") === idB, "取消后应只剩另一个");
renderSessionBody(currentScreen());
ok(curAll(".pool-row").length === 1, "取消激活后应退回候选池: " + curAll(".pool-row").length);
ok(curAll(".sess-wrap").length === 1, "取消后应剩一张卡片");
state.draft = null;
saveState();
navigate("records", null, { replace: true, resetStack: true });

// 17.2 记录里的动作顺序 = 双击顺序（不是动作库顺序）
state.draft = createDraft(["胸", "肱二"], "2026-11-21");
navigate("session");
ok(state.draft.entries.map(e => e.name).join(",") === "杠铃卧推,杠铃弯举",
  "草稿应是动作库顺序: " + state.draft.entries.map(e => e.name).join(","));
dblClick(curAll(".pool-row").find(r => r.querySelector(".pool-name").textContent === "杠铃弯举"));   // 先双击库顺序在后的
dblClick(curAll(".pool-row").find(r => r.querySelector(".pool-name").textContent === "杠铃卧推"));
ok(state.draft.activeIds.map(id => state.draft.entries.find(e => e.id === id).name).join(",") === "杠铃弯举,杠铃卧推",
  "激活顺序应为双击顺序");
// 两张卡各记一组
curAll(".sess-wrap")[0].querySelector(".set-row").click();
curAll(".rep-chip").find(c => c.dataset.rep === "10").click();
change(cur("#stWt"), "20");
curAll(".sess-wrap")[1].querySelector(".set-row").click();
curAll(".rep-chip").find(c => c.dataset.rep === "10").click();
change(cur("#stWt"), "30");
cur("#sFinish").click();
const log172 = state.logs.find(l => l.date === "2026-11-21");
ok(!!log172 && log172.entries.map(e => e.name).join(",") === "杠铃弯举,杠铃卧推",
  "记录动作顺序应等于双击顺序: " + (log172 ? log172.entries.map(e => e.name).join(",") : "无记录"));
cur("#sumDone").click();
const card172 = cur('.log-wrap[data-id="2026-11-21"]');
ok(!!card172, "找不到 11月21日 的记录卡");
ok(!card172.textContent.includes("杠铃弯举") && /2 动作/.test(card172.textContent), "首页摘要只保留动作数");
card172.querySelector(".lc-open").click();
ok(curAll(".day-action .la-name").map(n => n.textContent).join(",") === "杠铃弯举,杠铃卧推", "详情动作应保持顺序");
const rails172 = curAll(".day-rail");
rails172[0].value = "2";
rails172[0].dispatchEvent(new window.Event("input", { bubbles: true }));
ok(rails172[1].value === "2" && /杠铃卧推/.test(cur("#dayJumpTitle").textContent), "左右定位条应同步动作");
const tx172 = buildLogsText([log172]);
ok(tx172.indexOf("杠铃弯举") >= 0 && tx172.indexOf("杠铃弯举") < tx172.indexOf("杠铃卧推"),
  "复制文本动作顺序应等于双击顺序:\n" + tx172);
// 清掉这条测试记录，避免影响后面按「几天记录」写死的断言
state.logs = state.logs.filter(l => l.date !== "2026-11-21");
recalcPRs();
saveState();
navigate("records", null, { replace: true, resetStack: true });

// 18. 趋势图（两次记录）
tapTab("plan");
state.ui.part = "胸";
refreshMain();
curAll(".ex-card")[0].click();
ok(!!cur(".vol-chart"), "两次记录后应出现趋势折线");
ok(curAll(".vol-chart polyline").length === 1, "趋势图缺少折线");
ok(curAll(".hist-day").length === 2, "动作详情的历史记录应有 2 天: " + curAll(".hist-day").length);
ok(curAll(".hist-date")[0].textContent === fmtDateShort(TODAY), "历史记录应新的在上: " + curAll(".hist-date")[0].textContent);
ok(!!cur(".hist-card .la-tbl"), "历史记录里应有重量/次数表格");
back();

// 19. 拉日：只有肱二有动作
tapTab("records");
cur("#startBtn").click();
curAll(".day-btn")[1].click();
cur("#pickGo").click();
ok(state.draft.parts.join(",") === "背,肱二,腹", "拉日部位错误");
ok(state.draft.entries.length === 1 && state.draft.entries[0].name === "杠铃弯举", "拉日清单应只有肱二的动作");
activateRow(0);
curAll(".set-row")[0].click();
curAll(".rep-chip").find(c => c.dataset.rep === "10").click();
change(cur("#stWt"), "20");
ok(state.draft.entries[0].sets[0].done === true, "拉日一组未自动记下");
cur("#sFinish").click();
ok(state.logs.length === 3, "拉日记录未保存");
cur("#sumDone").click();

// 19.1 同一天的两次训练合并成一张卡片；当前月只显示今天的卡（11-20 在上月，按新口径不混入）
ok(curAll(".log-card").length === 1, "当前月应只显示今天的合并卡: " + curAll(".log-card").length);
const todayWrap = curAll(".log-wrap").find(w => w.dataset.id === TODAY);
ok(!!todayWrap, "缺少今天的卡片");
ok(/2 场/.test(todayWrap.textContent), "同日两次应标注「2 场」");
ok(/2 动作/.test(todayWrap.textContent), "两个动作应合并在同一张日条目里: " + todayWrap.textContent.replace(/\s+/g, " "));
ok(!/杠铃卧推|杠铃弯举/.test(todayWrap.textContent), "摘要不应重复逐动作数据");
ok(todayWrap.dataset.id === TODAY, "卡片的 data-id 应为日期");

// 20. 草稿暂存与恢复
cur("#startBtn").click();
cur("#pickGo").click();
activateRow(0);
curAll(".set-row")[0].click();
curAll(".rep-chip").find(c => c.dataset.rep === "8").click();
change(cur("#stWt"), "40");
cur("#sExit").click();
ok(!!state.draft, "离开后草稿未保留");
ok(!!cur("#resumeCard"), "记录页未显示继续训练");
cur("#resumeCard").click();
ok(!!cur("#sessList"), "未能恢复训练");
state.draft = null;
saveState();

// 21. 旧备份迁移（臂 → 肱二/肱三，核心 → 腹）
const legacy = JSON.stringify({
  exercises: [
    { id: "x1", part: "臂", name: "哑铃弯举", py: "ylwj", order: 0, patterns: [{ id: "p", sets: [{ reps: 10, weight: 20 }] }] },
    { id: "x2", part: "臂", name: "绳索下压", py: "ssxy", order: 1 },
    { id: "x3", part: "核心", name: "卷腹", py: "jf", order: 0 }
  ],
  logs: []
});
state = defaultState();
ok(applyImportedJSON(legacy) === true, "旧备份导入失败");
ok(state.exercises[0].part === "肱二" && state.exercises[1].part === "肱三" && state.exercises[2].part === "腹",
  "旧部位迁移错误: " + state.exercises.map(e => e.part).join(","));

// 22. 安卓桥接回调
ok(typeof window.__androidBack === "function", "缺少返回键回调");
ok(typeof window.__importBackupJson === "function", "缺少导入回调");

// 23. 计划页：首字母排序移除，改为统计入口
navigate("records", null, { replace: true, resetStack: true });
tapTab("plan");
ok(!cur("#sortBtn"), "首字母排序按钮应已移除");
ok(!cur("#statBtn"), "动作库不应重复提供统计入口");
tapTab("review");
ok(curAll("[data-review-mode]").map(x => x.textContent.trim()).join(",") === "周目标,统计",
  "复盘应只有周目标/统计两栏（动作趋势已删）");
cur('[data-review-mode="stats"]').click();
ok(!!cur("#statsBody"), "未进入复盘统计");
ok(/还没有训练记录/.test(currentScreen().textContent), "空数据时应给出提示");
tapTab("plan");
ok(!!cur("#mainList"), "从统计切换到动作库失败");

// 24. 首页日历年/月/周与当天记录联动
tapTab("records");
ok(!!cur("#calTabs") && !cur("#rCal"), "记录首页应直接提供日历，未筛选时无清除按钮");
ok(curAll(".ct").map(t => t.textContent).join("") === "年月周", "日历视图切换应含 年/月/周");
ok(currentScreen().dataset.calendarView === "week" && curAll(".journal-week .cal-day").length === 7,
  "v5.5 记录首页应默认进入周视图: " + currentScreen().dataset.calendarView + " / " + curAll(".cal-day").length);
ok(curAll(".cal-day.has").length === 0, "空数据不应有标记");

// 造一条今天的记录，切视图触发重绘
const exCurl = state.exercises.find(e => e.name === "哑铃弯举");
state.logs = [
  { id: "cl1", date: TODAY, startAt: Date.now(), openedAt: Date.now(), durationMin: 30, parts: ["肱二"],
    entries: [{ id: "ce1", exerciseId: exCurl.id, name: "哑铃弯举", part: "肱二", unit: "kg",
      sets: [{ setNo: 1, weight: 20, reps: 10, rir: 1, done: true }] }] }
];
curAll(".ct").find(t => t.dataset.v === "month").click();
ok(curAll(".cal-day").length >= 28, "月视图日期格数量不足: " + curAll(".cal-day").length);
curAll(".ct").find(t => t.dataset.v === "week").click();
ok(curAll(".journal-week .cal-day").length === 7, "周视图应有 7 个日期");
ok(!!cur('.journal-week [data-date="' + TODAY + '"].has'), "周视图未标出今天的训练");
curAll(".ct").find(t => t.dataset.v === "year").click();
ok(curAll(".yr-cell").length === 12, "年视图应有 12 个月: " + curAll(".yr-cell").length);
ok(curAll(".yr-mini i.on").length === 1, "年视图应标出 1 个训练日: " + curAll(".yr-mini i.on").length);
curAll(".ct").find(t => t.dataset.v === "month").click();
ok(curAll(".cal-day.has").length === 1, "月视图应标出 1 天: " + curAll(".cal-day.has").length);
curAll(".cal-day.has")[0].click();
ok(!cur("#rCal") && /肱二/.test(cur("#recordEntries").textContent), "v5.4 点日期应更新首页摘要，且不再出现回到XX月按钮");
cur(".lc-open").click();
ok(!!cur(".day-view") && /RIR/.test(currentScreen().textContent), "展开日期应有完整明细");
back();
ok(!!cur("#calBody"), "从日期详情返回日历失败");
ok(curAll(".cal-day.has").length === 1, "返回日历后应保留月视图与标记");
curAll(".ct").find(t => t.dataset.v === "year").click();
curAll(".yr-cell")[0].click();
ok(!!cur(".cal-grid"), "点年份里的月份应切到月视图");
cur("#calToday").click();
ok(!!cur(".cal-day.today"), "今天按钮应回到本月");
cur(".cal-day.today").click();
ok(!!cur("#recList") && journalDate === null, "v5.4 再点已选中的日期应取消筛选、回到最近记录");

// 24.1 v5.3 日历左右滑切周期（月视图切月 / 周视图切周）
{
  const mBefore = cur("#calTitle").textContent;
  const body = cur(".cal-body");
  body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 230, clientY: 500 }));
  window.dispatchEvent(new MouseEvent("pointermove", { clientX: 120, clientY: 505 }));
  window.dispatchEvent(new MouseEvent("pointermove", { clientX: 70, clientY: 505 }));
  window.dispatchEvent(new MouseEvent("pointerup", { clientX: 70, clientY: 505 }));
  ok(mBefore !== cur("#calTitle").textContent, "月视图左滑应切到下个月: " + mBefore + "→" + cur("#calTitle").textContent);
  curAll(".ct").find(t => t.dataset.v === "week").click();
  const wBefore = cur("#calTitle").textContent;
  const wb = cur(".cal-body");
  wb.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 80, clientY: 500 }));
  window.dispatchEvent(new MouseEvent("pointermove", { clientX: 200, clientY: 500 }));
  window.dispatchEvent(new MouseEvent("pointerup", { clientX: 200, clientY: 500 }));
  ok(wBefore !== cur("#calTitle").textContent, "周视图右滑应切到上一周: " + wBefore + "→" + cur("#calTitle").textContent);
  cur("#calToday").click();
  curAll(".ct").find(t => t.dataset.v === "month").click();
}

// 25. 统计视图（有数据）
tapTab("review");
cur('[data-review-mode="stats"]').click();
ok(!/还没有训练记录/.test(currentScreen().textContent), "有数据时不应显示空提示");
ok(curAll(".st-cell").length === 4, "总览应有 4 个数字卡: " + curAll(".st-cell").length);
const stTxt = currentScreen().textContent;
ok(/累计组数/.test(stTxt) && /部位分布/.test(stTxt) && /近 8 周训练次数/.test(stTxt) && /最常练的动作/.test(stTxt), "统计视图缺少板块");
ok(curAll(".st-week-chart .st-chart-bar").length === statsOverview().weekly.filter(w=>w.count>0).length,
  "周图只能为非零周画柱");
{
  const testChart = document.createElement("div");
  testChart.innerHTML = weekBarsSVG(Array.from({length:8},(_,i)=>({count:i===2?4:i===5?2:0,label:"week"+i})));
  const bars = testChart.querySelectorAll(".st-chart-bar");
  ok(testChart.querySelectorAll(".st-chart-week").length === 8 && Array.from(bars).every(
    b => (b.getAttribute("d").match(/ A 3 3 /g) || []).length === 2), "周柱仅柱顶使用两个 3px 圆角，刻度齐全");
  ok(bars.length === 2 && testChart.textContent.includes("week0") && testChart.textContent.includes("week7") &&
    !/NaN|Infinity/.test(testChart.innerHTML), "零记录周保留日期刻度且没有假柱");
}
ok(curAll(".st-part").length === 1 && /肱二/.test(curAll(".st-part")[0].textContent), "部位分布错误: " + curAll(".st-part").map(p => p.textContent).join("|"));
ok(/哑铃弯举/.test(stTxt), "常练动作里应有 哑铃弯举");
ok(/200 kg/.test(stTxt), "单日最高容量应显示 200 kg");
tapTab("plan");
ok(!!cur("#mainList"), "从统计切换到动作库失败");

// 26. 候选池排序（上次练过的排前面）+ 训练页本次汇总
state.draft = createDraft(["肱二", "肱三", "腹"], TODAY);
navigate("session");
const poolNames = curAll(".pool-row").map(r => r.querySelector(".pool-name").textContent);
ok(poolNames.join(",") === "哑铃弯举,绳索下压,卷腹", "候选池应按上次训练排序: " + poolNames.join(","));
ok(!cur(".set-edit"), "新进入训练页不应有展开的组");
dblClick(curAll(".pool-row")[0]);
ok(cur("#sSum").textContent === "", "还没记录时不应显示汇总");
curAll(".set-row")[0].click();
curAll(".rep-chip").find(c => c.dataset.rep === "10").click();
change(cur("#stWt"), "20");
ok(/已记 1 组/.test(cur("#sSum").textContent) && /200 kg/.test(cur("#sSum").textContent), "训练页顶部汇总错误: " + cur("#sSum").textContent);
state.draft = null;
saveState();

// 27. 趋势图每个点标重量
state.logs.push({
  id: "cl2", date: "2026-12-10", startAt: new Date("2026-12-10T12:00:00").getTime(), openedAt: Date.now(),
  durationMin: 30, parts: ["肱二"],
  entries: [{ id: "ce2", exerciseId: exCurl.id, name: "哑铃弯举", part: "肱二", unit: "kg",
    sets: [{ setNo: 1, weight: 25, reps: 8, rir: null, done: true }] }]
});
state.ui.part = "肱二";
navigate("main", null, { replace: true, resetStack: true });
curAll(".ex-card")[0].click();
const chartTxt = cur(".vol-chart").textContent;
ok(/20kg/.test(chartTxt) && /25kg/.test(chartTxt), "趋势图未标出每次的重量: " + chartTxt);
back();

// 28. 结束训练触发自动备份；备份弹层显示上次自动备份时间
const backupCalls = [];
window.AndroidBridge = {
  autoBackup: function (json, name, keep) { backupCalls.push({ json: json, name: name, keep: keep }); },
  lastAutoBackup: function () { return "2026-12-18 14:35"; }
};
state.draft = createDraft(["肱二"], TODAY);
navigate("session");
dblClick(curAll(".pool-row")[0]);
curAll(".set-row")[0].click();
curAll(".rep-chip").find(c => c.dataset.rep === "9").click();
cur("#sFinish").click();
ok(backupCalls.length === 1, "结束训练应触发一次自动备份: " + backupCalls.length);
ok(backupCalls[0].keep === 7 && /^健身计划自动备份_\d{8}_\d{6}\.json$/.test(backupCalls[0].name), "自动备份参数错误: " + backupCalls[0].name);
const backupState = JSON.parse(backupCalls[0].json);
ok(backupState.logs.length === state.logs.length && backupState.draft === null, "自动备份内容应为保存后的最新状态");
cur("#sumDone").click();
cur("#rGear").click();
ok(!!cur("#settingsBackup") && !!cur("#settingsRestore"), "设置应有备份与恢复入口");
for (const [id,attr,value] of [["settingsReduceMotion","motion","reduce"],["settingsReduceTransparency","opacity","solid"]]) {
  const snapshot = JSON.stringify(state);
  cur("#"+id).click();
  ok(document.documentElement.dataset[attr] === value, "设置降级未生效 " + attr);
  cur("#"+id).click();
  ok(document.documentElement.dataset[attr] !== value && JSON.stringify(state) === snapshot,
    "显示偏好不能污染训练存档 " + attr);
}
const backupText = currentScreen().textContent;
ok(/自动备份/.test(backupText) && /2026-12-18 14:35/.test(backupText), "设置应显示自动备份说明/上次时间");
window.AndroidBridge = undefined;

// 29. 检查更新：备份弹层入口 → 更新弹层 → 点「立即更新」调用原生下载安装
const upCalls = [];
window.AndroidBridge = {
  appVersion: function () { return "4.7.1"; },
  latestReleaseJson: function (url) {
    upCalls.push({ type: "check", url: url });
    return JSON.stringify({
      tag_name: "v4.8.0", body: "新功能：应用内检查更新", html_url: "https://github.com/zenith88huang/gym-planner/releases/tag/v4.8.0",
      assets: [{ name: "GymPlanner-v4.8.0.apk", size: 73000000, browser_download_url: "https://github.com/zenith88huang/gym-planner/releases/download/v4.8.0/GymPlanner-v4.8.0.apk" }]
    });
  },
  downloadAndInstall: function (url, name, ver) { upCalls.push({ type: "install", url: url, name: name, ver: ver }); },
  cancelUpdateDownload: function () { upCalls.push({ type: "cancel" }); },
  installDownloadedApk: function (name) { upCalls.push({ type: "reinstall", name: name }); }
};
ok(/检查更新/.test(cur("#settingsCheckUpdate").textContent), "设置应有检查更新入口");
toast("正在检查更新…");
cur("#settingsCheckUpdate").click();
const upSheet = lastEl(".sheet");
ok(!!upSheet && upSheet.classList.contains("update-sheet"), "有新版本时应弹出更新弹层");
ok(!document.getElementById("toast").classList.contains("show"), "打开更新弹层后检查中 toast 应关闭，不盖说明");
ok(/v4\.8\.0/.test(upSheet.textContent) && /新功能：应用内检查更新/.test(upSheet.textContent), "更新弹层应显示版本号与说明: " + upSheet.textContent);
ok(/69\.6 MB/.test(upSheet.textContent), "更新弹层应显示安装包大小: " + upSheet.textContent);
const checkCall = upCalls.find(c => c.type === "check");
ok(!!checkCall && checkCall.url === "https://api.github.com/repos/zenith88huang/gym-planner/releases/latest", "应请求 latest release API: " + (checkCall && checkCall.url));
const upNow = upSheet.querySelector("#upNow");
ok(!!upNow && upNow.textContent === "立即更新", "有新 APK 时按钮应为立即更新: " + (upNow && upNow.textContent));
upNow.click();
const instCall = upCalls.find(c => c.type === "install");
ok(!!instCall && instCall.url === "https://github.com/zenith88huang/gym-planner/releases/download/v4.8.0/GymPlanner-v4.8.0.apk" && instCall.name === "GymPlanner-v4.8.0.apk" && instCall.ver === "4.8.0",
  "应调用原生下载安装: " + JSON.stringify(instCall));
// 29.1 v5.4：下载进度弹窗（准备 → 下载%/速度 → 校验 → 安装器；返回键在下载中不退出）
const upgSheet = lastEl(".update-progress-sheet");
ok(!!upgSheet && /正在更新/.test(upgSheet.textContent) && !!upgSheet.querySelector("#upgRail"), "v5.4 立即更新应弹出正在更新进度弹窗");
window.__atlasUpdateProgress({ phase: "downloading", bytes: 20000000, total: 73000000, speed: 3000000 });
ok(upgSheet.querySelector("#upgPct").textContent === "27" && upgSheet.querySelector(".upg-fill").style.width === "27%",
  "v5.4 进度弹窗应显示百分比与进度条: " + upgSheet.querySelector("#upgPct").textContent);
ok(/19\.1 MB/.test(upgSheet.querySelector("#upgBytes").textContent) && /69\.6 MB/.test(upgSheet.querySelector("#upgBytes").textContent),
  "v5.4 进度弹窗应显示已下载/总大小: " + upgSheet.querySelector("#upgBytes").textContent);
ok(/2\.9 MB\/s/.test(upgSheet.querySelector("#upgSpeed").textContent), "v5.4 进度弹窗应显示速度: " + upgSheet.querySelector("#upgSpeed").textContent);
ok(window.__androidBack() === true && document.querySelector(".update-progress-sheet") === upgSheet, "下载中按系统返回不应退出弹窗");
window.__atlasUpdateProgress({ phase: "verifying", bytes: 73000000, total: 73000000 });
ok(/正在校验安装包/.test(upgSheet.querySelector("#upgTitle").textContent), "v5.4 下载完应显示校验状态");
window.__atlasUpdateProgress({ phase: "installer", bytes: 73000000, total: 73000000 });
ok(/请完成安装/.test(upgSheet.querySelector("#upgTitle").textContent) && !!upgSheet.querySelector("#upgReinstall"), "v5.4 下载完应显示安装提示与重新打开安装器");
upgSheet.querySelector("#upgReinstall").click();
ok(upCalls.some(c => c.type === "reinstall" && c.name === "GymPlanner-v4.8.0.apk"), "v5.4 重新打开安装器应调用原生已下载包入口");
ok(window.__androidBack() === true && !upgSheet.classList.contains("show") && updateProgress === null, "安装完成态按返回应关闭进度弹窗");
document.querySelectorAll(".update-progress-sheet, .update-progress-mask").forEach(n => n.remove());

// 29.2 v5.4：权限 → 继续；下载中取消 → 已取消 → 重试 → 失败
{
  const before = upCalls.filter(c => c.type === "install").length;
  openUpdateProgress({ version: "4.8.0", apkUrl: "https://github.com/zenith88huang/gym-planner/releases/download/v4.8.0/GymPlanner-v4.8.0.apk", apkName: "GymPlanner-v4.8.0.apk", apkSize: 73000000, notes: "", htmlUrl: "" });
  const s = lastEl(".update-progress-sheet");
  window.__atlasUpdateProgress({ phase: "permission", message: "请允许" });
  ok(/需要安装权限/.test(s.querySelector("#upgTitle").textContent) && !!s.querySelector("#upgContinue"), "v5.4 缺少安装权限应显示说明与继续更新");
  s.querySelector("#upgContinue").click();
  ok(upCalls.filter(c => c.type === "install").length === before + 2, "继续更新应重新调用原生下载入口");
  window.__atlasUpdateProgress({ phase: "downloading", bytes: 1000000, total: 73000000, speed: 2000000 });
  s.querySelector("#upgCancel").click();
  ok(upCalls.some(c => c.type === "cancel"), "v5.4 取消下载应调用原生取消");
  window.__atlasUpdateProgress({ phase: "cancelled" });
  ok(/已取消更新/.test(s.querySelector("#upgTitle").textContent) && !!s.querySelector("#upgRetry"), "v5.4 取消后应显示已取消与重新下载");
  window.__atlasUpdateProgress({ phase: "error", message: "HTTP 403" });
  ok(/更新失败/.test(s.querySelector("#upgTitle").textContent) && /HTTP 403/.test(s.querySelector("#upgSub").textContent) && /服务器拒绝/.test(s.querySelector("#upgSub").textContent), "v5.4 下载失败应显示可读原因: " + s.querySelector("#upgSub").textContent);
  s.querySelector("#upgClose").click();
  document.querySelectorAll(".update-progress-sheet, .update-progress-mask").forEach(n => n.remove());
}

// 已是最新 → toast
window.AndroidBridge.latestReleaseJson = function () { return JSON.stringify({ tag_name: "v4.7.1-alpha", assets: [] }); };
cur("#settingsCheckUpdate").click();
ok(/已是最新版本 v4\.7\.1/.test(document.getElementById("toast").textContent), "同版本应提示已是最新: " + document.getElementById("toast").textContent);

// 检查失败 → toast
window.AndroidBridge.latestReleaseJson = function () { return ""; };
cur("#settingsCheckUpdate").click();
ok(/检查更新失败/.test(document.getElementById("toast").textContent), "检查失败应提示: " + document.getElementById("toast").textContent);

// 网页预览：无原生桥时按钮为「打开发布页」；fetch 分支会发起请求
window.AndroidBridge = undefined;
openUpdateSheet({ version: "9.9.9", apkUrl: "", apkName: "", apkSize: 204800, notes: "web", htmlUrl: "https://example.com/r" });
const webSheet = lastEl(".sheet");
ok(webSheet.querySelector("#upNow").textContent === "打开发布页", "无原生桥时按钮应为打开发布页: " + webSheet.querySelector("#upNow").textContent);
webSheet.querySelector("#upLater").click();
let webFetchUrl = "";
window.fetch = function (u) { webFetchUrl = u; return new Promise(function () {}); };
checkAppUpdate();
ok(webFetchUrl === releaseApiUrl(), "网页预览应走 fetch 请求 latest release: " + webFetchUrl);
ok(updateChecking === true, "fetch 检查中应置忙，避免重复请求");
updateChecking = false;
window.fetch = undefined;

// 从原版首页进入当天补选，再训练记录并返回动作详情查看同机历史。
{
  const original = state;
  const equipmentId = EQUIPMENT.machineLateralRaiseGrip.id;
  const priorDate = calView.date; calView.date = "2026-12-23";
  const exercise = { id: "raise", name: "器械侧平举", part: "肩", order: 1, unit: "片" };
  const oldEntry = { id: "old-raise", exerciseId: exercise.id, name: exercise.name, part: exercise.part, unit: "片",
    sets: [{ setNo: 1, weight: 2, reps: 11, rir: 0, done: true }] };
  state = normalizeState({ exercises: [exercise], logs: [
    { id: "old-session", date: "2026-12-23", startAt: 1, parts: ["肩"], entries: [oldEntry] }
  ] });
  navigate("records", null, { replace: true, resetStack: true });
  cur(".lc-open").click();
  ok(cur(".record-equipment").classList.contains("equipment-pick") &&
    !!cur(".record-equipment .equipment-empty-frame") && !cur(".record-equipment .equipment-art"),
    "旧动作器械初始应为中性空框");
  cur(".record-equipment").click();
  const eqChoice = document.querySelector('.equipment-choice[data-eq="' + equipmentId + '"]');
  ok(!!eqChoice && !!eqChoice.querySelector(".equipment-art"), "器械选择应以纯图呈现");
  eqChoice.click();
  ok(state.logs[0].entries[0].equipmentId === equipmentId && state.logs[0].entries[0].sets[0].rir === 0,
    "当天详情应保存历史器械并保留组数据");
  state.draft = createDraft(["肩"], "2026-12-24");
  navigate("session", null, { replace: true });
  activateRow(0);
  ok(cur(".draft-equipment").classList.contains("has-art") && !!cur(".draft-equipment .equipment-art") &&
    /2 片 × 11/.test(cur(".equipment-history-hint").textContent), "训练中应显示同机上次数据");
  cur(".set-row").click();
  cur('.rep-chip[data-rep="10"]').click();
  finishSession(currentScreen());
  ok(state.logs.find(log => log.date === "2026-12-24").entries[0].equipmentId === equipmentId, "从训练页保存器械记录");
  navigate("exDetail", { id: exercise.id }, { replace: true });
  ok(curAll(".equipment-history .hist-day").length === 2 && /10/.test(cur(".equipment-history").textContent), "同机历史显示新记录和补选的旧记录");
  calView.date = priorDate;
  const shoulder = reviewWeekStats("2026-12-24").muscles;
  ok(shoulder["deltoid-side"].direct === 2 && shoulder.deltoid.direct === 0,
    "同周原始组只计中束，父级不再重复累加: " + shoulder["deltoid-side"].direct + "/" + shoulder.deltoid.direct);
  const coverHtml = reviewWeekCoverage(reviewWeekStats("2026-12-24"));
  ok(/atlas-cover/.test(coverHtml) && /relief-full-front\.png/.test(coverHtml) &&
    /front-deltoid-side\.png/.test(coverHtml) && !/review-region/.test(coverHtml),
    "周覆盖应改用全身浮雕+叶级蒙版，不再用平涂简笔图");
  navigate("review", { week: "2026-12-24" }, { replace: true });
  ok(curAll('[data-review-muscle="deltoid-side"]').length > 0, "复盘应能打开肩中束");
  cur('[data-review-muscle="deltoid-side"]').click();
  ok(!!cur(".review-relief img") && /relief-deltoid-side\.png/.test(cur(".review-relief img").getAttribute("src")) &&
    curAll("[data-review-date]").length === 2, "细分肌群应显示新局部浮雕与组数来源");
ok(!!cur(".review-relief .review-relief-tint") && /local-deltoid-side\.png/.test(cur(".review-relief-tint").getAttribute("style")),
  "局部浮雕高亮应由独立蒙版叠主题色");
ok(!!cur(".review-relief .review-relief-tint-soft"), "v5.3 局部浮雕高亮应有 color + normal 两层叠色");
  navigate("settings", null, { replace: true });
  cur('[data-mode="light"]').click();
  cur('[data-palette="clay"]').click();
  ok(atlasSettings().palette === "clay" && document.documentElement.style.getPropertyValue("--muscle-accent") === "#934835", "主题应同步换肌肉高亮色");
  state = original;
  saveState();
}

// 26. W2-05 肌群归属：主练/协同分区、下拉添加、互斥、改角色、移除、保存/校验
{
  const savedState = state;
  state = defaultState();
  const ex = addExercise("肩", "器械侧平举").ex;
  state.ui.reviewMappings = {};
  state.ui.reviewMappings[exerciseNameKey(ex.name)] = { primary: ["deltoid", "deltoid-side"], secondary: ["deltoid-rear", "deltoid-side"] };
  const cleanedLegacy = reviewExerciseMapping(ex);
  ok(cleanedLegacy.primary.join(",") === "deltoid-side" && cleanedLegacy.secondary.join(",") === "deltoid-rear",
    "旧映射里父子同选时应只保留更细的叶级: " + JSON.stringify(cleanedLegacy));
  state.ui.reviewMappings = {};
  navigate("muscleMapping", { id: ex.id }, { replace: true });
  ok(!!cur("#reviewMapping"), "未进入肌群归属页");
  ok(curAll(".mapping-block").length === 2 &&
    curAll(".mapping-head h2").map(x => x.textContent).join(",") === "主练肌群,协同肌群", "归属页应有明确主练/协同两区块");
  ok(curAll("[data-review-assignment]").length === 0, "不应再平铺全部肌肉列表");
  ok(curAll(".mapping-item").length === 1 && cur(".mapping-item strong").textContent === "肩中束", "初始预设应为主练肩中束");
  ok(!Array.from(cur("#mapPrimaryAdd").options).some(o => o.value === "deltoid"), "已选叶级后不应还能选父级三角肌");
  change(cur("#mapSecondaryAdd"), "triceps");
  cur('[data-add-role="secondary"]').click();
  ok(curAll('[data-mapping-list="secondary"] .mapping-item strong').map(x => x.textContent).join(",") === "肱三头肌",
    "协同肌群下拉添加失败");
  ok(!Array.from(cur("#mapPrimaryAdd").options).some(o => o.value === "triceps"), "已选肌群不应重复出现在添加选项");
  cur('[data-mapping-list="secondary"] [data-move-to="primary"]').click();
  ok(curAll('[data-mapping-list="primary"] .mapping-item strong').map(x => x.textContent).join(",") === "肩中束,肱三头肌",
    "改为主练失败");
  cur('[data-mapping-list="primary"] [data-remove-muscle="deltoid-side"]').click();
  ok(curAll('[data-mapping-list="primary"] .mapping-item strong').map(x => x.textContent).join(",") === "肱三头肌",
    "移除主练失败");
  cur("#reviewMappingSave").click();
  const saved = state.ui.reviewMappings[exerciseNameKey(ex.name)];
  ok(saved && saved.primary.join(",") === "triceps" && saved.secondary.length === 0, "保存归属失败: " + JSON.stringify(saved));
  ok(reviewExerciseMapping(ex).source === "自定义" && reviewExerciseMapping(ex).primary.join(",") === "triceps",
    "保存后读取归属失败");

  // 空主练必须拦住；恢复预设要真的删掉自定义映射
  navigate("muscleMapping", { id: ex.id }, { replace: true });
  cur('[data-remove-muscle="triceps"]').click();
  cur("#reviewMappingSave").click();
  ok(!!cur("#reviewMapping") && /至少选择一个主练肌群/.test(cur("#mappingError").textContent),
    "空主练不应保存");
  cur("#reviewMappingReset").click();
  ok(!Object.prototype.hasOwnProperty.call(state.ui.reviewMappings, exerciseNameKey(ex.name)),
    "恢复预设应删除自定义映射");
  state = savedState;
}

// 27. W1-D14 训练页逐次写失败：次数/完成、重量、加组都要回到上次落盘并重绘
{
  const savedState = state;
  state = defaultState();
  const ex = addExercise("胸", "杠铃卧推").ex;
  const today = fmtDateFull(Date.now());
  state.draft = createDraft(["胸"], today);
  activateDraftEntry(state.draft, state.draft.entries.find(e => e.exerciseId === ex.id).id);
  saveState();
  navigate("session", null, { replace: true });
  ok(curAll(".set-row").length === 3, "D-14 训练页初始应有 3 组");
  window.AndroidBridge = { loadData: () => "", saveData: () => false };
  curAll(".set-row")[0].click();
  cur('.rep-chip[data-rep="10"]').click();
  ok(state.draft.entries[0].sets[0].reps === 0 && state.draft.entries[0].sets[0].done === false,
    "D-14 写失败后次数/完成应回滚: " + JSON.stringify(state.draft.entries[0].sets[0]));
  ok(!curAll(".set-row")[0].classList.contains("done") && /0 \/ 3/.test(cur("#sProgText").textContent),
    "D-14 写失败后 UI 不应显示已完成");
  const wt = cur("#stWt");
  wt.value = "40";
  wt.dispatchEvent(new window.Event("input", { bubbles: true }));
  ok(state.draft.entries[0].sets[0].weight === 0, "D-14 重量 input 写失败应回滚");
  cur(".sc-add").click();
  ok(state.draft.entries[0].sets.length === 3 && curAll(".set-row").length === 3, "D-14 加组写失败应回滚");
  delete window.AndroidBridge;
  curAll(".set-row")[0].click();
  cur('.rep-chip[data-rep="10"]').click();
  ok(state.draft.entries[0].sets[0].reps === 10 && state.draft.entries[0].sets[0].done === true &&
    curAll(".set-row")[0].classList.contains("done"), "D-14 恢复写入后应能正常确认该组");
  state = savedState;
  saveState();
}

// 27.1 v5.3 训练页「放弃本次训练」：取消保留草稿；确认后不保存草稿、不进入记录
{
  const savedState = state;
  state = defaultState();
  const ex = addExercise("胸", "杠铃卧推").ex;
  state.draft = createDraft(["胸"], fmtDateFull(Date.now()));
  activateDraftEntry(state.draft, state.draft.entries.find(e => e.exerciseId === ex.id).id);
  saveState();
  navigate("session", null, { replace: true });
  ok(!!cur("#sDiscard"), "v5.3 训练页应有放弃本次按钮");
  const logsBefore = state.logs.length;
  cur("#sDiscard").click();
  ok(!!document.querySelector("#cfOk"), "放弃本次训练应先确认");
  const realSetTimeout = window.setTimeout;
  window.setTimeout = (fn, ms) => (ms <= 500 ? (fn(), 0) : realSetTimeout(fn, ms));
  document.querySelector("#cfCancel").click();
  window.setTimeout = realSetTimeout;
  ok(!!state.draft && !!cur("#sessList"), "点取消不应放弃草稿");
  cur("#sDiscard").click();
  window.setTimeout = (fn, ms) => (ms <= 500 ? (fn(), 0) : realSetTimeout(fn, ms));
  document.querySelector("#cfOk").click();
  window.setTimeout = realSetTimeout;
  ok(state.draft === null && state.logs.length === logsBefore, "确认放弃应清掉草稿且不新增记录");
  ok(!cur("#sessList") && !!cur("#recList"), "放弃后应回到记录页");
  state = savedState;
  saveState();
  navigate("records", null, { replace: true, resetStack: true });
}

// 27.2 v5.3 周目标页：年鉴版式；默认只读、整理模式才露出排序/停止追踪；添加自定义目标
{
  const savedState = state;
  state = defaultState();
  state.ui.reviewGoals = {};
  navigate("reviewGoals", { week: "2026-12-24" });
  ok(currentScreen().id === "reviewGoals" && curAll(".goal-management-row").length === 12,
    "v5.5 周目标页应有 12 条预设目标（含胸上束/胸中束/背阔肌/菱形肌）: " + curAll(".goal-management-row").length);
  const goalIdsNow = curAll(".goal-management-row").map(r => r.dataset.goal);
  ok(["chest-upper", "chest-mid", "back-lats", "back-rhomboids"].every(id => goalIdsNow.includes(id)),
    "v5.5 细分目标缺失: " + goalIdsNow.join(","));
  ok(curAll("#reviewGoals .tools").every(t => t.hidden), "默认浏览态不应露出排序/停止追踪");
  ok(curAll(".goal-management-row .rail i").length === 12, "目标行应显示区间刻度");
  const idsBefore = curAll(".goal-management-row").map(r => r.dataset.goal);
  cur("#organize").click();
  ok(curAll("#reviewGoals .tools").every(t => !t.hidden), "点整理应显示整理操作");
  curAll(".goal-management-row")[0].querySelector('[data-move="1"]').click();
  const idsAfter = curAll(".goal-management-row").map(r => r.dataset.goal);
  ok(idsAfter[0] === idsBefore[1] && idsAfter[1] === idsBefore[0], "整理模式下移应正确换序");
  const addForm = cur("#reviewAddGoal");
  addForm.elements.name.value = "测试新肌群";
  addForm.elements.lower.value = "5";
  addForm.elements.upper.value = "7";
  addForm.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  ok(curAll(".goal-management-row").length === 13 && curAll(".goal-management-row strong").some(x => x.textContent === "测试新肌群"),
    "v5.3 周目标页应能添加自定义肌群");
  state = savedState;
  saveState();
  navigate("records", null, { replace: true, resetStack: true });
}

// 28. W3-04 月度素描：12 个月各自不同，随当前月份切换
{
  const savedState = state, savedView = { ...calView }, savedJournal = journalDate;
  state = defaultState(); calView.view = "month"; calView.date = "2026-11-15"; journalDate = null;
  navigate("records", null, { replace: true, resetStack: true });
  ok(cur(".journal-shoulder").dataset.art === journalSketchForMonth(11) &&
    /sketch-11-forearms\.png$/.test(cur(".journal-shoulder").dataset.art), "11 月应使用 11 月素描: " + cur(".journal-shoulder").dataset.art);
  calView.date = "2026-12-24";
  renderCalendarBody(currentScreen());
  ok(/sketch-12-shoulder-back\.png$/.test(cur(".journal-shoulder").dataset.art),
    "12 月应使用已认可的肩背素描: " + cur(".journal-shoulder").dataset.art);
  ok(new Set(Array.from({ length: 12 }, (_, i) => journalSketchForMonth(i + 1))).size === 12 &&
    Array.from({ length: 12 }, (_, i) => journalSketchForMonth(i + 1)).every(Boolean), "12 个月应有 12 张不同素描");
  calView.view = "week"; renderCalendarBody(currentScreen());
  ok(currentScreen().dataset.calendarView === "week", "周视图应隐藏月题图（仅月视图使用）");
  calView.view = savedView.view; calView.date = savedView.date; journalDate = savedJournal;
  state = savedState;
  navigate("records", null, { replace: true, resetStack: true });
}

// 29. v5.5 细节更新：精细肌群/协同预设、卡片与日详情高亮、去重排版、周视图默认、管理目标图标
{
  const savedState = state;
  state = defaultState();
  state.logs = [];

  ok(REVIEW_MUSCLES["chest-upper"] && REVIEW_MUSCLES["chest-upper"].name === "胸上束" &&
    REVIEW_MUSCLES["chest-upper"].parent === "chest" && REVIEW_MUSCLES["chest-mid"].name === "胸中束",
    "v5.5 胸肌应细分为胸上束/胸中束");
  ok(REVIEW_MUSCLES["back-lats"] && REVIEW_MUSCLES["back-lats"].name === "背阔肌" &&
    REVIEW_MUSCLES["back-rhomboids"] && REVIEW_MUSCLES["back-rhomboids"].name === "菱形肌" &&
    REVIEW_MUSCLES["back-traps"] && REVIEW_MUSCLES["back-erectors"],
    "v5.5 背肌应细分为背阔肌/菱形肌/斜方肌/竖脊肌");

  const mIncline = reviewExerciseMapping({ part: "胸", name: "哑铃上斜卧推" });
  ok(mIncline.source === "预设" && mIncline.primary.join(",") === "chest-upper" &&
    mIncline.secondary.join(",") === "deltoid-front,triceps",
    "上斜哑铃卧推预设应=胸上束主练 + 肩前束/肱三头肌协同: " + JSON.stringify(mIncline));
  const mFlat = reviewExerciseMapping({ part: "胸", name: "杠铃平板卧推" });
  ok(mFlat.primary.join(",") === "chest-mid" && mFlat.secondary.includes("deltoid-front") &&
    mFlat.secondary.includes("triceps"), "平板卧推预设应=胸中束 + 肩前束/肱三头肌协同: " + JSON.stringify(mFlat));
  const mRow = reviewExerciseMapping({ part: "背", name: "开肘器械划船" });
  ok(mRow.source === "预设" && mRow.primary.join(",") === "back-rhomboids" &&
    mRow.secondary.includes("deltoid-rear") && mRow.secondary.includes("back-traps") &&
    !mRow.primary.includes("back-lats") && !mRow.secondary.includes("back-lats"),
    "开肘器械划船预设应以菱形肌为主练、不再归背阔肌: " + JSON.stringify(mRow));
  const mPulldown = reviewExerciseMapping({ part: "背", name: "对握高位下拉" });
  ok(mPulldown.primary.join(",") === "back-lats" && mPulldown.secondary.includes("biceps"),
    "高位下拉预设应为背阔肌 + 肱二头肌协同: " + JSON.stringify(mPulldown));
  const mCurl = reviewExerciseMapping({ part: "肱二", name: "锤式弯举" });
  ok(mCurl.primary.join(",") === "biceps" && mCurl.secondary.length === 0,
    "弯举类应归到可计周目标的肱二头肌: " + JSON.stringify(mCurl));
  const mY = reviewExerciseMapping({ part: "肩", name: "单臂龙门架Y举" });
  ok(mY.primary.join(",") === "deltoid-side" && mY.secondary.join(",") === "back-traps",
    "Y举预设应带斜方肌协同: " + JSON.stringify(mY));

  const exInclineRow = addExercise("胸", "哑铃上斜卧推").ex;
  const exFlatRow = addExercise("胸", "杠铃平板卧推").ex;
  const exRow = addExercise("背", "开肘器械划船").ex;
  const mkSets = n => Array.from({ length: n }, (_, i) => ({ setNo: i + 1, weight: 18, reps: 10, rir: 1, done: true }));
  const v55Log = {
    id: "v55l1", date: TODAY, startAt: Date.now(), openedAt: Date.now(), durationMin: 30, parts: ["胸", "背"],
    entries: [
      { id: "v55e1", exerciseId: exInclineRow.id, name: "哑铃上斜卧推", part: "胸", unit: "kg", sets: mkSets(4) },
      { id: "v55e2", exerciseId: exFlatRow.id, name: "杠铃平板卧推", part: "胸", unit: "kg", sets: mkSets(2) },
      { id: "v55e3", exerciseId: exRow.id, name: "开肘器械划船", part: "背", unit: "kg", sets: mkSets(3) }
    ]
  };
  state.logs = [v55Log];
  const v55Summary = reviewWeekStats(TODAY);
  ok(v55Summary.muscles["chest-upper"].direct === 4 && v55Summary.muscles["chest-mid"].direct === 2 &&
    v55Summary.muscles.chest.direct === 0, "v5.5 胸上束/胸中束应分别计数且不重复计到父级");
  ok(v55Summary.muscles["back-rhomboids"].direct === 3 && v55Summary.muscles["back-lats"].direct === 0,
    "v5.5 开肘划船应只计菱形肌直接组");
  ok(v55Summary.muscles["deltoid-front"].assisted === 6 && v55Summary.muscles.triceps.assisted === 6 &&
    v55Summary.muscles.biceps.assisted === 3 && v55Summary.muscles["back-traps"].assisted === 3,
    "v5.5 推胸/划船协同组数应归到肩前束/肱三头肌/肱二头肌/斜方肌");
  ok(v55Summary.noGoal === 0 && v55Summary.unattributed === 0,
    "v5.5 精细预设的主练都应有周目标: " + JSON.stringify({ noGoal: v55Summary.noGoal, unattributed: v55Summary.unattributed }));

  // 动作库卡片：胸上束/胸中束缩略图各自高亮；开肘划船亮菱形肌。
  state.ui.part = "胸";
  navigate("main", null, { replace: true, resetStack: true });
  const libIncline = Array.from(curAll(".ex-card-wrap")).find(w => w.querySelector(".ex-name").textContent === "哑铃上斜卧推");
  ok(!!libIncline && /胸上束/.test(libIncline.querySelector(".ex-part").textContent) &&
    libIncline.querySelectorAll(".ex-thumb .atlas-tint").length === 2 &&
    /local-chest-upper\.png/.test(libIncline.querySelector(".ex-thumb .atlas-tint").style.getPropertyValue("--atlas-mask")),
    "v5.5 动作库卡片缩略图应叠胸上束高亮蒙版");
  const libFlat = Array.from(curAll(".ex-card-wrap")).find(w => w.querySelector(".ex-name").textContent === "杠铃平板卧推");
  ok(!!libFlat && /local-chest-mid\.png/.test(libFlat.querySelector(".ex-thumb .atlas-tint").style.getPropertyValue("--atlas-mask")),
    "v5.5 平板卧推卡片应亮胸中束");
  state.ui.part = "背";
  navigate("main", null, { replace: true, resetStack: true });
  const libRow = Array.from(curAll(".ex-card-wrap")).find(w => w.querySelector(".ex-name").textContent === "开肘器械划船");
  ok(!!libRow && /菱形肌/.test(libRow.querySelector(".ex-part").textContent) &&
    /local-back-rhomboids\.png/.test(libRow.querySelector(".ex-thumb .atlas-tint").style.getPropertyValue("--atlas-mask")),
    "v5.5 开肘划船卡片应亮菱形肌并标出细分名称");

  // 动作详情肌群归属格也应使用新的细分蒙版。
  navigate("exDetail", { id: exInclineRow.id }, { replace: true });
  const mapMasks = curAll(".ex-map-tint").map(n => n.style.getPropertyValue("--ex-map-mask"));
  ok(mapMasks.length === 2 && mapMasks.every(m => /local-chest-upper\.png/.test(m)) &&
    /胸上束/.test(cur(".ex-mapping-card").textContent), "v5.5 动作详情应亮胸上束局部蒙版");

  // 训练记录详情：去重复文字、组数在动作名旁、图注和 meta 行移除；肌图/器械带高亮。
  navigate("day", { date: TODAY }, { replace: true });
  const dayActs = curAll(".day-action");
  ok(dayActs.length === 3 && curAll(".day-action .day-action-meta").length === 0 &&
    curAll(".day-action figcaption").length === 0,
    "v5.5 记录详情应去掉部位组数行与肌图下方重复图注");
  const dayFirst = dayActs[0];
  ok(dayFirst.querySelector(".day-action-title .la-name").textContent === "哑铃上斜卧推" &&
    /4\s*组/.test(dayFirst.querySelector(".day-action-title .day-action-sets").textContent) &&
    dayFirst.querySelector(".day-action-head").textContent.indexOf("哑铃上斜卧推") <
      dayFirst.querySelector(".day-action-head").textContent.indexOf("4 组"),
    "v5.5 组数应紧跟动作名并保留重量容量");
  ok(dayFirst.querySelectorAll(".day-muscle-stage .atlas-tint").length === 2 &&
    /local-chest-upper\.png/.test(dayFirst.querySelector(".day-muscle-stage .atlas-tint").style.getPropertyValue("--atlas-mask")) &&
    /胸上束/.test(dayFirst.querySelector(".day-muscle-stage img").alt),
    "v5.5 记录详情哑铃上斜卧推应亮胸上束");
  const dayRow = dayActs[2];
  ok(/local-back-rhomboids\.png/.test(dayRow.querySelector(".day-muscle-stage .atlas-tint").style.getPropertyValue("--atlas-mask")) &&
    /菱形肌/.test(dayRow.querySelector(".day-muscle-stage img").alt),
    "v5.5 记录详情开肘划船应亮菱形肌");
  ok(dayFirst.querySelectorAll(".day-figures > *").length === 2 && !!dayFirst.querySelector(".day-equipment-fig"),
    "v5.5 记录详情仍保留肌图 + 器械图两栏");

  // 复盘：管理目标改为训练目标旁的主题色小扳手图标，点击仍进入目标管理。
  navigate("review", { week: TODAY }, { replace: true });
  const manage = cur("#manageReviewGoals");
  ok(!!manage && manage.closest("h2.review-goal-heading") && manage.getAttribute("aria-label") === "管理周目标" &&
    !!manage.querySelector("svg") && manage.textContent.trim() === "",
    "v5.5 管理目标应为训练目标旁的无文字图标按钮");
  ok(!/管理目标/.test(cur(".review-section").textContent), "v5.5 训练目标旁不应再出现文字方框按钮");
  manage.click();
  ok(currentScreen().id === "reviewGoals", "v5.5 点小扳手应进入周目标管理页");

  state = savedState;
  saveState();
  navigate("records", null, { replace: true, resetStack: true });
}

// D-17：从动作详情和记录页复制入口验证同日来源。
{
  const savedState = state;
  const savedCalendar = { ...calView }, savedDate = journalDate, savedSelection = recSel;
  const machine = EQUIPMENT.machineLateralRaiseGrip;
  const exercise = { id: "d17-detail", name: machine.exercise, part: machine.part, unit: "kg" };
  const log = (id, openedAt, equipmentId, unit, weight, reps, rir) => ({
    id, date: TODAY, startAt: 1, openedAt, parts: [exercise.part],
    entries: [{ ...exercise, id: id + "-entry", exerciseId: exercise.id, equipmentId, unit,
      sets: [{ setNo: 1, weight, reps, rir, done: true }] }]
  });
  state = normalizeState({ exercises: [exercise], logs: [
    log("d17-last", 40, machine.id, "lbs", 20, 10, 0),
    log("d17-return", 37, "d17-no-art", "片", 2, 8, 0),
    log("d17-second", 35, "d17-second-no-art", "片", 2, 10, null),
    log("d17-no-art", 30, "d17-no-art", "片", 3, 9, 1),
    log("d17-known", 20, machine.id, "kg", 10, 8, null),
    log("d17-legacy", 10, undefined, "kg", 8, 12, 2)
  ] });
  const shareInput = JSON.parse(JSON.stringify(state.logs));
  shareInput[0].note = "private-sentinel";
  const beforeShare = JSON.stringify(shareInput);
  const model = buildRecordShareModel(shareInput);
  const groups = model.entries[0].groups;
  ok(model.sessions === 6 && model.entries.length === 1 && model.setCount === 6 &&
    groups.map(g => g.unit).join("/") === "kg/kg/片/片/片/lbs", "图片保留同日跨器械的全部组与单位");
  ok(groups.map(g => g.rows[0].number).join(",") === "1,2,3,4,5,6" &&
    groups[4].equipment === groups[2].equipment && groups[3].equipment !== groups[2].equipment &&
    groups[1].rows[0].rir === null && groups[5].rows[0].rir === 0, "分享图保留组号、器械归属及 RIR 空值和 0");
  ok(Math.round(model.kg) === 267 && groups.reduce((sum,g) => sum+g.plateReps,0) === 63 &&
    groups[5].rows[0].weight === 20, "原始磅数保留，片次不混入公斤容量");
  ok(!/private-sentinel|d17-/.test(JSON.stringify(model)) && JSON.stringify(shareInput) === beforeShare,
    "分享模型不读取备注或私有 ID，也不改原记录");
  const bw = log("example",1,null,"kg",0,17,0);
  ok(buildRecordShareModel([bw]).bodyweightReps === 17 && !buildRecordShareModel([]), "自重保留次数，空记录不出图");
  let rejected = false;
  try { buildRecordShareModel([bw,{...bw,date:"2001-01-01"}]); } catch (_) { rejected = true; }
  ok(rejected, "禁止跨日期泄露其他训练卡片");
  openRecordShare([]);
  ok(document.querySelector("#recordShareSave").disabled && document.querySelector("#recordShareStatus").textContent &&
    window.__androidBack() && !document.querySelector("#recordShareDialog"), "空记录禁止导出且系统返回只关闭预览");
  navigate("exDetail", { id: exercise.id }, { replace: true, resetStack: true });
  const days = curAll(".hist-card .hist-day");
  const sources = curAll(".hist-card .hist-source");
  ok(days.length === 1 && days[0].querySelector(".la-vol").textContent === "267 kg + 63 片次（片次合计）" && sources.length === 6,
    "D-17 动作历史一天一块，混合容量及跨机片次合计分列，显示六段来源");
  ok(sources.map(source => source.dataset.equipmentId).join(",") === "," + machine.id + ",d17-no-art,d17-second-no-art,d17-no-art," + machine.id &&
    sources[0].querySelector(".hist-count").textContent === "未记录" &&
    !!sources[1].querySelector("svg.equipment-art") && !!sources[2].querySelector(".equipment-empty-frame") &&
    !days[0].textContent.includes(machine.name) && !days[0].textContent.includes("d17-no-art"),
    "D-17 器械按真实顺序纯图或空框显示，未标器械单独显示状态");
  ok(sources.map(source => source.querySelector(".la-u").textContent).join(",") === "kg,kg,片,片,片,lbs" &&
    sources.map(source => source.querySelector(".la-no th:last-child").textContent).join(",") === "1,2,3,4,5,6" &&
    sources[5].querySelector(".la-rir td").textContent === "0",
    "D-17 每段显示自己的单位、当天连续组号与 RIR 0");
  ok(curAll(".equipment-history .hist-day").length === 2 &&
    curAll(".equipment-history .la-u").map(unit => unit.textContent).join(",") === "lbs,kg",
    "D-17 同机历史只包括两次该机器的记录，分别显示原始单位");
  ok(curAll(".hist-volume-group").length === 3 &&
    !!cur('.hist-volume-group[data-volume-kind="weight"] .vol-chart') &&
    cur('.hist-volume-group[data-equipment-id="d17-no-art"] .sd-value').textContent === "27 片次",
    "D-17 kg 与 lbs 合并比较重量容量，片次有独立容量组");
  const sourceLabels = [2, 3, 4].map(i => sources[i].querySelector('[role="img"]').getAttribute("aria-label"));
  ok(curAll(".hist-card .hist-source-number").map(number => number.textContent).join(",") === "1,2,1" &&
    sourceLabels[0] === sourceLabels[2] && sourceLabels[0] !== sourceLabels[1] &&
    curAll(".hist-card .equipment-empty-frame").every(frame => !frame.textContent) &&
    cur('.hist-volume-group[data-equipment-id="d17-no-art"] .hist-source-number').textContent === "1" &&
    cur('.hist-volume-group[data-equipment-id="d17-second-no-art"] .hist-source-number').textContent === "2",
    "D-17 多台无图器械由空框旁序号区分，重复出现与片次趋势沿用同一序号");

  calView = { view: "week", date: null };
  journalDate = null;
  recSel = {};
  navigate("records", null, { replace: true, resetStack: true });
  const previousBridge = window.AndroidBridge;
  let copied = "";
  window.AndroidBridge = { ...previousBridge, copyText: text => { copied = text; } };
  cur(".lc-check").click();
  cur("#copyDo").click();
  ok((copied.match(new RegExp(TODAY, "g")) || []).length === 1 && copied.includes("（未记录）") &&
    copied.includes("（" + machine.name + "）") && /（d17-no-art）\s+1\s+3 片\s+9/.test(copied) &&
    /20 lbs\s+10\s+0/.test(copied), "D-17 按天复制实际传给剪贴板的文本保留来源、单位和 RIR");
  window.AndroidBridge = previousBridge;
  state = savedState;
  calView = savedCalendar;
  journalDate = savedDate;
  recSel = savedSelection;
  navigate("records", null, { replace: true, resetStack: true });
}

{
  const received = [];
  let enabled = false;
  window.AndroidBridge = {
    trainingSyncStatus: () => JSON.stringify({ supported: true, enabled }),
    setTrainingSyncEnabled: value => { enabled = value; return true; },
    writeTrainingSync: json => { received.push(JSON.parse(json)); return true; }
  };
  navigate("settings", null, { resetStack: true });
  ok(!cur("#settingsTrainingSync").checked && cur("#settingsTrainingSyncNow").disabled && !received.length,
    "电脑同步不应默认开启或自动授权");
  cur("#settingsTrainingSync").click();
  ok(enabled && received.length === 1 && received[0].format === "form-atlas-training/2" &&
    Object.values(received[0].grants).every(v => v === false), "明确开启时立即输出，日常授权默认关闭");
  cur("#settingsTrainingSyncNow").click();
  ok(received.length === 2, "可以主动重试");
  cur("#settingsTrainingSync").click();
  ok(!enabled && !syncTrainingHistory() && received.length === 2,"关闭后停止输出");
}
{
  const savedState = state;
  const savedBridge = window.AndroidBridge;
  const calls = [];
  let writable = false;
  const photo = index => ({ sha256: String(index).repeat(64), bytes: 128, width: 1, height: 1, quality: "original" });
  const [oldPhoto, first, removed, last] = [0, 1, 2, 3].map(photo);
  const earlier = {
    id: "past-front", kind: "progress", pose: "frontLatSpread", at: "2026-01-12T08:15",
    photos: [oldPhoto], note: "保留原备注"
  };
  state = { ...defaultState(), health: [earlier] };
  window.AndroidBridge = {
    loadData: () => "",
    saveData: payload => { calls.push(["save", JSON.parse(payload).health]); return writable; },
    trainingSyncStatus: () => JSON.stringify({ enabled: true }),
    healthSyncFlags: () => JSON.stringify({ progressPhotos: true }),
    writeTrainingSync: payload => { calls.push(["sync", JSON.parse(payload).health]); return true; },
    checkArchive: () => {},
    archiveEnabled: () => true,
    pickHealthMedia: (...args) => calls.push(["pick", ...args]),
    confirmHealthMediaMoves: (tokens, record) => calls.push(["archive", JSON.parse(tokens), record])
  };
  navigate("records", null, { resetStack: true });
  cur("#openHealth").click();
  cur('[data-kind="progress"]').click();
  cur(".health-add").click();
  cur('[name="at"]').value = "2026-01-12T13:45";
  const gallery = '[data-photo-source="gallery"]';
  const submit = '.health-form [type="submit"]';
  cur(gallery).click();
  cur(gallery).click();
  ok(calls.length === 1 && calls[0].join() === "pick,gallery,original,8,true" && cur(submit).disabled,
    "体型入口的原画质相册一次可选八张，忙时阻止重复请求与保存");
  const finish = window.__atlasHealthMedia;
  finish({ status: "ok", photos: [first, removed, last], moves: {
    [first.sha256]: "first-token", [removed.sha256]: "removed-token", [last.sha256]: "last-token"
  } });
  finish({ status: "ok", photos: [photo(9)] });
  const pose = "[data-photo-pose]";
  ok(curAll(pose).length === 3 && curAll(pose).every(select => !select.value && select.options.length === 9 &&
    !select.querySelector('[value="side"]')), "待分配照片只提供八种明确体位且重复回调无效");
  cur(submit).click();
  ok(!cur(".health-error").hidden && cur(".health-error").textContent.includes("每张") && calls.length === 1,
    "遗漏分配时留在表单且没有写入");
  change(curAll(pose)[0], "frontLatSpread");
  change(curAll(pose)[1], "sideLeft");
  ok(curAll(pose)[2].querySelector('[value="frontLatSpread"]').disabled, "本批已分配体位从其他照片的选项中禁用");
  cur(gallery).click();
  window.__atlasHealthMedia({ status: "limit", photos: [] });
  const limitRequest = calls.pop();
  ok(limitRequest.join() === "pick,gallery,original,5,true" && !cur(submit).disabled &&
    !cur(".health-error").hidden && cur(".health-error").textContent === "还能添加 5 张照片，请重新选择" &&
    curAll(pose).map(select => select.value).join() === "frontLatSpread,sideLeft," && calls.length === 1,
    "系统相册超额时提示剩余额度，保留已选照片及其分配并允许重试");
  curAll(".health-photo-remove")[1].click();
  ok(curAll(pose)[0].value === "frontLatSpread" && !curAll(pose)[1].querySelector('[value="sideLeft"]').disabled,
    "移除照片释放其体位，其他照片的分配保留");
  change(curAll(pose)[1], "backFlex");
  change(curAll(pose)[1], "backLatSpread");
  const previous = state.health;
  cur(submit).click();
  ok(state.health === previous && curAll(pose)[1].value === "backLatSpread" && calls.map(call => call[0]).join() === "pick,save",
    "整批写失败完整回滚，保留时间与分配可重试，未同步也未加入归档");
  writable = true;
  cur(submit).click();
  const [nowFront, nowBack, past] = state.health;
  ok(calls.map(call => call[0]).join() === "pick,save,save,sync,archive,archive" && past.id === earlier.id &&
    nowFront.at === nowBack.at && nowFront.at === "2026-01-12T13:45" &&
    nowFront.pose === "frontLatSpread" && nowBack.pose === "backLatSpread" &&
    nowFront.photos.length === 1 && nowBack.photos.length === 1 && calls[3][1].length === 3,
    "仅保存已有体位，一次重试写入整批并上传，保留同日旧记录及原先的单照片结构");
  ok(calls[4][2] === `progress/${nowFront.id}` && calls[5][2] === `progress/${nowBack.id}` &&
    calls[4][1][first.sha256] === "first-token" && calls[5][1][last.sha256] === "last-token" &&
    !JSON.stringify(calls.slice(1)).includes("removed-token"), "归档只绑定保存后的具体记录与各自原图摘要");
  curAll(".health-record-row")[0].click();
  cur(".health-photo-thumb").click();
  ok(cur(".health-photo-caption time").dateTime === nowFront.at &&
    cur(".health-photo-stage img:not([hidden])").src.endsWith(first.sha256 + ".jpg") &&
    cur(".health-photo-stage img[hidden]").src.endsWith(oldPhoto.sha256 + ".jpg") && !cur(".health-photo-compare").hidden,
    "对比准备本次与较早同体位原画质文件，默认显示本次日期和照片");
  cur(".health-photo-compare").click();
  ok(cur(".health-photo-compare").getAttribute("aria-pressed") === "false", "单击对比按钮不切换照片");
  back();
  curAll(".health-record-row")[2].click();
  cur(".health-photo-thumb").click();
  ok(cur(".health-photo-compare").hidden && !cur(".health-photo-no-history").hidden, "首次同体位预览显示暂无旧照");
  change(cur('select[name="pose"]'), "frontFlex");
  cur(submit).click();
  const corrected = state.health.find(item => item.id === earlier.id);
  ok(corrected.pose === "frontFlex" && corrected.note === earlier.note && corrected.photos[0].sha256 === oldPhoto.sha256,
    "既有体型记录可直接改体位，保留原 ID、原图和备注");
  const legacy = { ...earlier, id: "legacy-side", pose: "side", at: "2026-01-11T08:15" };
  state.health.push(legacy);
  navigate("health", {kind: "progress", id: legacy.id, edit: true});
  const legacyPose = cur('select[name="pose"]');
  ok(legacyPose.value === "side" && legacyPose.selectedOptions[0].textContent.includes("未区分左右"), "旧侧面编辑时保留未区分左右");
  change(legacyPose, "sideRight");
  cur(submit).click();
  const correctedSide = state.health.find(item => item.id === legacy.id);
  ok(correctedSide?.pose === "sideRight" && correctedSide.at === legacy.at && correctedSide.note === legacy.note &&
    correctedSide.photos[0].sha256 === oldPhoto.sha256,
    "旧侧面手动更正时保留原图、时间、ID 和备注");

  state = savedState;
  window.AndroidBridge = savedBridge;
  navigate("records", null, { resetStack: true });
}
console.log("\nUI 测试结果: " + pass + " 通过, " + fail + " 失败");
if (fail) throw new Error("ui tests failed");
