// ============================================================
// main.js - 路由与启动
// ============================================================

const appRoot = document.getElementById("app");

const RENDERERS = {
  main:        (root, params) => renderMain(root),
  add:         (root, params) => renderAdd(root),
  exDetail:    (root, params) => renderExDetail(root, params),
  records:     (root, params) => renderRecords(root),
  startPicker: (root, params) => renderStartPicker(root),
  session:     (root, params) => renderSession(root, params),
  summary:     (root, params) => renderSummary(root, params),
  day:         (root, params) => renderDay(root, params),
  review:      (root, params) => renderReview(root, params),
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
  stopScreenTimer();
  const old = currentScreen();
  const scr = RENDERERS[name](appRoot, params || {});
  if (!scr) return;
  if (old) {
    if (opts.replace) {
      old.remove();
    } else {
      old.classList.add("exit");
      setTimeout(() => old.remove(), 320);
    }
  }
  scr.classList.add("enter");
  appRoot.__stack = appRoot.__stack || [];
  if (opts.resetStack) appRoot.__stack = [];
  else if (opts.replace) appRoot.__stack.pop();
  appRoot.__stack.push({ name, params: params || {} });
}

function back() {
  stopScreenTimer();
  const stack = appRoot.__stack || [];
  stack.pop();
  const prev = stack[stack.length - 1] || { name: "records", params: {} };
  const old = currentScreen();
  if (old) {
    old.classList.add("back-exit");
    setTimeout(() => old.remove(), 320);
  }
  const scr = RENDERERS[prev.name](appRoot, prev.params || {});
  if (scr) scr.classList.add("back-enter");
}

// 禁用长按弹出的系统菜单（安卓 WebView / 移动端浏览器）
document.addEventListener("contextmenu", e => e.preventDefault());

// ---------- 安卓原生桥接回调 ----------
// 系统返回键：能返回上一界面就返回，否则由原生退出
window.__androidBack = function () {
  const update = document.querySelector('.update-sheet[data-update-open="true"] #upLater');
  if (update) { update.click(); return true; }
  const stack = appRoot.__stack || [];
  if (stack.length > 1) { back(); return true; }
  return false;
};

// 从文件导入备份（原生读文件后回传 JSON 文本）
window.__importBackupJson = function (text) {
  const ok = applyImportedJSON(text);
  if (ok) {
    applyAppTheme();
    journalDate = null;
    haptic("save");
    toast("导入成功");
    navigate("records", null, { replace: true, resetStack: true });
  } else {
    haptic("error");
    toast("文件格式不正确");
  }
};

// 启动：记录页是首页
applyAppTheme();
navigate("records", null, { resetStack: true });
