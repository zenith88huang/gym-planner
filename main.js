// ============================================================
// main.js - 路由与启动
// ============================================================

const appRoot = document.getElementById("app");

const RENDERERS = {
  templates: renderTemplates,
  planHistory: renderPlanHistory,
  main:        (root, params) => renderMain(root),
  add:         (root, params) => renderAdd(root),
  exDetail:    (root, params) => renderExDetail(root, params),
  records:     (root, params) => renderRecords(root),
  health:      (root, params) => renderHealth(root, params),
  startPicker: (root, params) => renderStartPicker(root, params),
  session:     (root, params) => state.draft?.plan ? renderPlanSession(root) : renderSession(root, params),
  summary:     (root, params) => renderSummary(root, params),
  day:         (root, params) => renderDay(root, params),
  review:      (root, params) => renderReview(root, params),
  reviewGoals: (root, params) => renderReviewGoals(root, params),
  muscle:      (root, params) => renderMuscle(root, params),
  muscleMapping: (root, params) => renderMuscleMapping(root, params),
  settings:    (root, params) => renderSettings(root, params),
  stats:       (root, params) => renderStats(root, params)
};

function currentScreen() {
  const list = appRoot.querySelectorAll(".screen");
  return list.length ? list[list.length - 1] : null;
}

function navigate(name, params, opts) {
  opts = opts || {};
  params = params || {};
  stopHealthPhotoCompare();
  stopArchiveCheck();
  stopScreenTimer();
  const old = currentScreen();
  const focusedTab = opts.tab && old?.contains(document.activeElement) &&
    document.activeElement.classList.contains("tab-item");
  const stack = appRoot.__stack || [];
  const previous = stack[stack.length - 1];
  if (previous && old) previous.scroll = old.querySelector(".card-list")?.scrollTop || 0;
  const scr = RENDERERS[name](appRoot, params);
  if (!scr) return;
  old?.remove();
  refreshArchive();
  scr.classList.add(opts.motion === "train" ? "train-enter" :
    opts.motion === "detail" ? "detail-enter" : opts.tab ? "tab-enter" : "enter");
  atlasEffects.mount(scr, opts.tab);
  if (focusedTab) scr.querySelector('.tab-item[aria-current="page"]')?.focus({ preventScroll: true });
  appRoot.__stack = appRoot.__stack || [];
  if (opts.resetStack) appRoot.__stack = [];
  else if (opts.replace) appRoot.__stack.pop();
  appRoot.__stack.push({ name, params });
}

function back() {
  stopHealthPhotoCompare();
  stopArchiveCheck();
  stopScreenTimer();
  const stack = appRoot.__stack || [];
  stack.pop();
  const prev = stack[stack.length - 1] || { name: "records", params: {} };
  const old = currentScreen();
  const scr = RENDERERS[prev.name](appRoot, prev.params || {});
  if (scr) {
    old?.remove();
    refreshArchive();
    scr.classList.add("back-enter");
    atlasEffects.mount(scr);
    const list = scr.querySelector(".card-list");
    if (list && prev.scroll) list.scrollTop = prev.scroll;
  }
}

// 禁用长按弹出的系统菜单（安卓 WebView / 移动端浏览器）
document.addEventListener("contextmenu", e => e.preventDefault());

// ---------- 安卓原生桥接回调 ----------
// 系统返回键：能返回上一界面就返回，否则由原生退出
window.__androidBack = function () {
  if (typeof closeRecordShare === "function" && closeRecordShare()) return true;
  // 更新进度弹窗：可关闭的阶段（权限/失败/完成/取消）按返回=关闭；下载中吞掉返回，避免误触退出。
  const progClose = document.querySelector(".update-progress-sheet #upgClose");
  if (progClose) { progClose.click(); return true; }
  if (document.querySelector(".update-progress-sheet")) return true;
  const confirm = document.querySelector('.sheet.show #cfCancel');
  if (confirm) { confirm.click(); return true; }
  const update = document.querySelector('.update-sheet[data-update-open="true"] #upLater');
  if (update) { update.click(); return true; }
  if (window.__templateBack?.()) return true;
  if (currentScreen()?.__planBack?.()) return true;
  const stack = appRoot.__stack || [];
  if (stack.length > 1) { back(); return true; }
  return false;
};

// 从文件导入备份（原生读文件后回传 JSON 文本）
window.__importBackupJson = function (text) {
  let imported;
  try {
    imported = readBackup(text);
  } catch (e) {
    haptic("error");
    toast("文件格式不正确");
    return;
  }
  const healthInfo = imported.health === undefined ? "当前日常记录会保留。" :
    "将替换当前日常记录，备份包含 " + imported.health.length + " 条日常记录及其附件。" +
    (Object.values(readHealthSyncFlags() || {}).some(Boolean) && trainingSyncStatus()?.enabled
      ? "恢复后，已开启电脑同步的类别会随下次快照更新。" : "");
  openConfirmSheet({
    title: "恢复这份备份？",
    desc: "将用备份中的 " + imported.logs.length + " 场训练和 " + imported.exercises.length +
      " 个动作替换当前数据与草稿。模板版本 " + imported.templates.length + " 份，执行记录 " + imported.plans.length + " 条。" + (imported.draft ? " 备份内有一份草稿。" : " 备份内没有草稿。") + healthInfo,
    okText: "恢复备份",
    onOk: () => {
      if (!applyImportedJSON(text)) {
        haptic("error");
        toast("恢复失败，保留原存档");
        return;
      }
      applyAppTheme();
      journalDate = null;
      haptic("save");
      toast("导入成功");
      navigate("records", null, { replace: true, resetStack: true });
    }
  });
};

// 启动：记录页是首页
// Retry an interrupted export from durable state, never from a failed or missing store.
try { if (!stateReadFailed && trainingSyncStatus()?.enabled && rawRead()) syncTrainingHistory(false); } catch (e) {}
applyAppTheme();
navigate("records", null, { resetStack: true });
if (stateReadFailed) {
  openConfirmSheet({
    title: "原存档无法读取",
    desc: "原存档已保留。请从设置选择备份恢复，再继续记录。",
    okText: "前往设置",
    onOk: () => navigate("settings")
  });
}
