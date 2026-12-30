// 外观、备份和更新偏好。主题通过 CSS 色彩角色应用于当前界面与插画。
const ATLAS_PALETTES = {
  graphite: { name: "石墨", light: ["#f4f2ee", "#fcfaf6", "#404d59"], dark: ["#141a22", "#1c2530", "#abc0d2"] },
  teal:     { name: "孔雀绿", light: ["#faf8f4", "#fffcf7", "#075548"], dark: ["#151e1b", "#202b27", "#8ed0ba"] },
  indigo:   { name: "靛蓝", light: ["#eeeff7", "#f9f9fd", "#414c8e"], dark: ["#141a2d", "#202a42", "#b1bdf6"] },
  clay:     { name: "赤陶", light: ["#f3eae2", "#fcf7f1", "#934835"], dark: ["#231a1a", "#322421", "#edb09a"] },
  olive:    { name: "橄榄绿", light: ["#edf0e3", "#f8f9ef", "#4c612c"], dark: ["#1a2118", "#252e21", "#c0d59c"] },
  slate:    { name: "蓝灰", light: ["#eaf0f4", "#f6fafb", "#335b73"], dark: ["#14202b", "#1d2d3a", "#a0cce0"] }
};

const ATLAS_THEME_MODES = { system: "跟随系统", light: "浅色", dark: "深色" };
const atlasSystemTheme = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : null;

function atlasSettings() {
  const stored = (state.ui && state.ui.formAtlasSettings) || {};
  return {
    mode: Object.keys(ATLAS_THEME_MODES).includes(stored.mode) ? stored.mode : "system",
    palette: Object.keys(ATLAS_PALETTES).includes(stored.palette) ? stored.palette : "teal",
    updateNotices: stored.updateNotices !== false,
    dismissedVersion: typeof stored.dismissedVersion === "string" ? stored.dismissedVersion : ""
  };
}

function saveAtlasSettings(changes) {
  state.ui = state.ui || {};
  state.ui.formAtlasSettings = { ...atlasSettings(), ...changes };
  saveState();
}

function applyAppTheme() {
  const settings = atlasSettings();
  const dark = settings.mode === "dark" || (settings.mode === "system" && (!atlasSystemTheme || atlasSystemTheme.matches));
  const [background, surface, accent] = ATLAS_PALETTES[settings.palette][dark ? "dark" : "light"];
  const onAccent = dark ? "#14201e" : "#fffdf9";
  const accentRGB = accent.slice(1).match(/../g).map(pair => parseInt(pair, 16)).join(",");
  const root = document.documentElement;
  const colors = {
    "--bg": background, "--bg-2": surface, "--surface": surface, "--accent": accent, "--on-accent": onAccent,
    "--accent-soft": "rgba(" + accentRGB + ", .13)", "--accent-glow": "rgba(" + accentRGB + ", .24)",
    "--glass": surface, "--glass-strong": dark ? "#2a3641" : "#e7ebe8",
    "--glass-border": dark ? "#55636d" : "#a3afab", "--glass-hi": dark ? "#36424c" : "#ffffff",
    "--text": dark ? "#f0f4f2" : "#172322", "--text-dim": dark ? "#bdcbd0" : "#414e4e",
    "--text-faint": dark ? "#a5b6bd" : "#4e5d5b", "--danger": dark ? "#ff9990" : "#982e35",
    "--equipment-outline": dark ? "#d0e1e5" : "#263945", "--equipment-base": dark ? "#324e5d" : "#9db7bd",
    "--equipment-face": dark ? "#526e7b" : "#d6e0df", "--equipment-accent": accent, "--muscle-accent": accent,
    "--lens-core": ATLAS_PALETTES[settings.palette].light[2]
  };
  Object.entries(colors).forEach(([role, color]) => root.style.setProperty(role, color));
  root.dataset.atlasMode = dark ? "dark" : "light";
  root.style.colorScheme = dark ? "dark" : "light";
  const statusBar = document.querySelector('meta[name="theme-color"]');
  if (statusBar) statusBar.content = background;
  const bridge = window.AndroidBridge;
  if (bridge && typeof bridge.setThemeColor === "function") bridge.setThemeColor(background, !dark);
  // v5.4：Canvas 高亮覆盖层用当前 accent 重画（CSS 回退由主题变量自动换色）。
  if (typeof repaintHighlightSurfaces === "function") repaintHighlightSurfaces();
}

if (atlasSystemTheme) {
  const syncSystemTheme = () => { if (atlasSettings().mode === "system") applyAppTheme(); };
  if (typeof atlasSystemTheme.addEventListener === "function") atlasSystemTheme.addEventListener("change", syncSystemTheme);
  else if (typeof atlasSystemTheme.addListener === "function") atlasSystemTheme.addListener(syncSystemTheme);
}

function exportSettingsBackup() {
  if (state.health?.length) {
    openConfirmSheet({
      title:"导出完整备份？",
      desc:"备份包含已保存的日常记录和照片，会保存到本机。请保管好这份文件。",
      okText:"导出",
      onOk:writeSettingsBackup
    });
    return;
  }
  writeSettingsBackup();
}

function writeSettingsBackup() {
  const bridge = window.AndroidBridge;
  if (bridge && typeof bridge.saveBackup === "function") {
    bridge.saveBackup(JSON.stringify(state), backupFileName());
    return;
  }
  exportData();
  haptic("save");
  toast("已导出备份文件");
}

function restoreSettingsBackup() {
  const bridge = window.AndroidBridge;
  if (bridge && typeof bridge.pickBackup === "function") {
    bridge.pickBackup();
    return;
  }
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "application/json,.json";
  input.onchange = () => {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => window.__importBackupJson(reader.result);
    reader.onerror = () => toast("无法读取备份文件");
    reader.readAsText(file);
  };
  input.click();
}

let atlasLatestRelease = null;
let atlasCheckedForRelease = false;
let atlasReleaseTimer = null;
let atlasUpdateContainer = null;
let atlasReleasePending = false;
let atlasReleaseCallback = null;

function requestAtlasRelease(callback) {
  if (callback) atlasReleaseCallback = callback;
  if (atlasReleasePending) return;
  atlasReleasePending = true;
  try { AndroidBridge.requestLatestReleaseJson(); }
  catch (error) {
    atlasReleasePending = false;
    atlasReleaseCallback = null;
    throw error;
  }
}

function dismissHomeUpdateNotice(version) {
  if (typeof version !== "string" || !version) return;
  if (atlasSettings().dismissedVersion !== version) saveAtlasSettings({ dismissedVersion: version });
  paintHomeUpdateNotice();
}

function paintHomeUpdateNotice() {
  if (!atlasUpdateContainer || !atlasUpdateContainer.isConnected) return;
  const info = atlasLatestRelease;
  const prefs = atlasSettings();
  atlasUpdateContainer.replaceChildren();
  atlasUpdateContainer.hidden = !info || !prefs.updateNotices || prefs.dismissedVersion === info.version;
  if (atlasUpdateContainer.hidden) return;
  const card = el('<div class="atlas-update-notice"><div class="atlas-update-label"><strong>可更新至 v' +
    esc(info.version) + '</strong></div><button type="button" class="atlas-update-review">查看</button>' +
    '<button type="button" class="atlas-update-dismiss" aria-label="稍后更新">稍后</button></div>');
  card.querySelector(".atlas-update-review").addEventListener("click", () => {
    haptic("tap");
    dismissHomeUpdateNotice(info.version);
    openUpdateSheet(info);
  });
  card.querySelector(".atlas-update-dismiss").addEventListener("click", () => {
    haptic("tap"); dismissHomeUpdateNotice(info.version);
  });
  atlasUpdateContainer.appendChild(card);
}

window.__atlasLatestReleaseJson = function (json) {
  atlasReleasePending = false;
  const callback = atlasReleaseCallback;
  atlasReleaseCallback = null;
  let release = null;
  let info = null;
  try {
    release = JSON.parse(json);
    info = updateInfoFromRelease(release, currentAppVersion());
  } catch (e) {}
  atlasLatestRelease = info && info.newer && info.apkUrl ? info : null;
  paintHomeUpdateNotice();
  if (callback) callback(release);
};

function mountHomeUpdateNotice(container) {
  if (!container) return;
  atlasUpdateContainer = container;
  paintHomeUpdateNotice();
  const bridge = window.AndroidBridge;
  if (!bridge || typeof bridge.requestLatestReleaseJson !== "function" || atlasCheckedForRelease ||
      atlasReleaseTimer !== null || !atlasSettings().updateNotices) return;
  atlasReleaseTimer = setTimeout(() => {
    atlasReleaseTimer = null;
    if (!atlasUpdateContainer || !atlasUpdateContainer.isConnected || !atlasSettings().updateNotices) return;
    atlasCheckedForRelease = true;
    try { requestAtlasRelease(); } catch (e) {}
  }, 700);
}

function renderSettings(root) {
  const scr = el('<div class="screen atlas-settings"></div>');
  const lastAuto = lastAutoBackupText();
  const restorePoint = readRestorePoint();
  const modes = Object.entries(ATLAS_THEME_MODES).map(([id, name]) =>
    '<button type="button" data-mode="' + id + '" aria-pressed="false">' + name + '</button>').join("");
  const palettes = Object.entries(ATLAS_PALETTES).map(([id, palette]) =>
    '<button type="button" data-palette="' + id + '" aria-pressed="false"><span class="atlas-palette-sample" aria-hidden="true" style="--sample-light:' + palette.light[2] + ';--sample-dark:' + palette.dark[2] + '"></span>' + palette.name + '</button>').join("");
  scr.innerHTML = '<div class="topbar"><button type="button" class="icon-btn" id="settingsBack" aria-label="返回">' + ICONS.back + '</button>' +
    '<div class="title">设置</div><div class="atlas-settings-spacer"></div></div>' +
    '<div class="card-list atlas-settings-list">' +
      '<section class="atlas-settings-card"><h2>外观</h2><div class="atlas-theme-modes" aria-label="颜色模式">' + modes + '</div>' +
      '<div class="atlas-theme-palettes" aria-label="主题配色">' + palettes + '</div>' +
      '<div class="atlas-effect-settings">' +
        '<label class="atlas-settings-row atlas-update-toggle"><span>减少动态效果</span><input id="settingsReduceMotion" type="checkbox"></label>' +
        '<label class="atlas-settings-row atlas-update-toggle"><span>降低透明度</span><input id="settingsReduceTransparency" type="checkbox"></label>' +
        '<p>系统辅助功能中的相关设置也会生效。</p>' +
      '</div></section>' +
      '<section class="atlas-settings-card"><h2>训练</h2>' +
      '<label class="atlas-settings-row atlas-update-toggle"><span>动作定位振动</span><input id="settingsRailHaptic" type="checkbox"></label></section>' +
      '<section class="atlas-settings-card"><h2>备份与恢复</h2><p>训练结束后自动备份，保留最近 ' + AUTO_BACKUP_KEEP + ' 份' +
      (lastAuto ? '，上次为 ' + esc(lastAuto) : '') + '。日常记录和照片可通过完整备份导出。</p>' +
      '<button type="button" class="atlas-settings-row" id="settingsBackup">立即备份 <span aria-hidden="true">›</span></button>' +
      (restorePoint ? '<button type="button" class="atlas-settings-row" id="settingsRestorePoint">导出恢复前存档 <span aria-hidden="true">›</span></button>' : '') +
      '<button type="button" class="atlas-settings-row" id="settingsRestore">从备份恢复 <span aria-hidden="true">›</span></button></section>' +
      '<section class="atlas-settings-card"><h2>电脑同步</h2>' +
      '<label class="atlas-settings-row atlas-update-toggle"><span>自动生成训练快照</span><input id="settingsTrainingSync" type="checkbox"></label>' +
      '<p>保存、修改或删除后更新训练快照。最多保留七份索引，共用照片。删除或撤权时会清理相关旧索引。</p>' +
      '<p>配对 Syncthing 后同步 Download/AtlasTraining。快照不能用于恢复存档。本地训练备份含方案和反馈，电脑同步需另行开启。</p>' +
      '<p id="settingsTrainingSyncStatus" role="status"></p>' +
      '<button type="button" class="atlas-settings-row" id="settingsTrainingSyncNow">立即生成快照 <span aria-hidden="true">›</span></button>' +
      '<label class="atlas-settings-row atlas-update-toggle"><span>同步训练方案与执行反馈</span><input type="checkbox" data-health-sync="plans"></label>' +
      '<p>默认关闭。开启后，配对电脑可查看已保存场次的计划、执行差异和反馈。</p>' +
      '<details><summary>日常记录同步</summary>' +
      '<p>各项默认关闭。开启后配对电脑可读取。关闭后在下次同步撤回访问。请在 Syncthing 两端关闭此文件夹的版本控制。</p>' +
      [["weight","晨重"],["measure","围度"],["meal","饮食说明"],["mealPhotos","饮食照片"],["progressPhotos","体型照片"]]
        .map(([key,label])=>'<label class="atlas-settings-row atlas-update-toggle"><span>'+label+'</span><input type="checkbox" data-health-sync="'+key+'"></label>').join("") +
      (typeof window.AndroidBridge?.pickHealthReceipts === "function" ?
        '<button type="button" class="atlas-settings-row" id="healthReceipt">授权电脑回执目录 <span>›</span></button>' +
        '<p>选择配对电脑发来的 Download/AtlasReceipts 文件夹。</p>' : '') +
      '</details></section>' +
      (archiveAvailable() ? '<section class="atlas-settings-card"><h2>相册原图</h2>' +
        '<label class="atlas-settings-row atlas-update-toggle"><span>自动归档相册照片</span><input type="checkbox" id="autoArchive"></label>' +
        '<p>仅处理开启后从相册选入、已启用照片同步的原画质 JPEG。电脑收齐后，满 10 张或等满 7 天时在首页提示。需经系统确认才移入回收站。</p>' +
        '<p id="archiveStatus" role="status"></p>' +
        '<button type="button" class="atlas-settings-row" data-archive-clean hidden>清理相册原图</button>' +
        '<p>关闭会取消待清理任务，修身策内的照片保留。</p></section>' : '') +
      '<section class="atlas-settings-card"><h2>应用更新</h2>' +
      '<button type="button" class="atlas-settings-row" id="settingsCheckUpdate">检查更新 <span>v' + esc(currentAppVersion()) + '</span></button>' +
      '<label class="atlas-settings-row atlas-update-toggle"><span>在首页提示新版本</span><input id="settingsUpdateNotice" type="checkbox"></label></section>' +
    '</div>';

  scr.querySelector("#healthReceipt")?.addEventListener("click", () => window.AndroidBridge.pickHealthReceipts());
  scr.querySelector("#autoArchive")?.addEventListener("change", event => {
    if (!AndroidBridge.setArchiveEnabled(event.target.checked)) toast("设置未保存，请重试");
    refreshArchive();
  });
  const refreshSelected = () => {
    const settings = atlasSettings();
    scr.querySelectorAll("[data-mode]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.mode === settings.mode)));
    scr.querySelectorAll("[data-palette]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.palette === settings.palette)));
    scr.querySelector("#settingsUpdateNotice").checked = settings.updateNotices;
    scr.querySelector("#settingsRailHaptic").checked = state.ui.haptics !== false;
  };
  const setAppearance = key => {
    scr.querySelectorAll("[data-" + key + "]").forEach(button => button.addEventListener("click", () => {
      if (atlasSettings()[key] === button.dataset[key]) return;
      haptic("select");
      saveAtlasSettings({ [key]: button.dataset[key] });
      applyAppTheme();
      refreshSelected();
    }));
  };

  scr.querySelector("#settingsBack").addEventListener("click", back);
  scr.querySelector("#settingsBackup").addEventListener("click", exportSettingsBackup);
  scr.querySelector("#settingsRestorePoint")?.addEventListener("click", () => {
    const name = "恢复前_" + backupFileName();
    if (typeof window.AndroidBridge?.saveBackup === "function") AndroidBridge.saveBackup(restorePoint, name);
    else exportData(restorePoint, name);
  });
  scr.querySelector("#settingsRestore").addEventListener("click", restoreSettingsBackup);
  const syncToggle = scr.querySelector("#settingsTrainingSync");
  const syncNow = scr.querySelector("#settingsTrainingSyncNow");
  const syncStatus = scr.querySelector("#settingsTrainingSyncStatus");
  let syncPoll;
  const refreshSyncStatus = (message = "") => {
    clearTimeout(syncPoll);
    const status = trainingSyncStatus();
    syncToggle.disabled = !status?.supported;
    syncToggle.checked = status?.enabled === true;
    const retryCleanup = !syncToggle.checked && status?.phase === "cleanup" &&
      typeof window.AndroidBridge?.retryHealthCleanup === "function";
    syncNow.disabled = !syncToggle.checked && !retryCleanup;
    syncNow.textContent = retryCleanup ? "重试清理" : "立即生成快照 ›";
    const flags = readHealthSyncFlags();
    scr.querySelectorAll("[data-health-sync]").forEach(box => {
      box.disabled = !syncToggle.checked || typeof window.AndroidBridge?.setHealthSyncFlag !== "function";
      box.checked = flags?.[box.dataset.healthSync] === true;
    });
    let detail = "需要 Android 10 或更新版本的 App。";
    if (status?.supported) {
      detail = syncToggle.checked ? "等待生成快照。" : "已关闭。";
      if (syncToggle.checked && status.successAt) detail = "上次本机生成 " + status.successAt + "。";
      if (status.phase === "pending") detail = syncToggle.checked ? "正在生成快照…" : "正在清理同步副本…";
      if (syncToggle.checked && status.phase === "error") detail += " " + status.attemptAt + " 生成失败，可重试。";
      if (status.phase === "cleanup") detail += " 旧快照清理失败，可重试。";
    }
    syncStatus.textContent = message || detail;
    if (scr.isConnected) refreshArchive();
    if (status?.phase === "pending") {
      syncPoll = setTimeout(() => { if (scr.isConnected) refreshSyncStatus(); }, 500);
    }
  };
  const syncImmediately = () => refreshSyncStatus(syncTrainingHistory() ? "" : "无法生成快照，请检查本机存档后重试。");
  syncToggle.addEventListener("change", () => {
    let saved = false;
    try { saved = window.AndroidBridge?.setTrainingSyncEnabled?.(syncToggle.checked) === true; }
    catch (e) {}
    if (!saved) refreshSyncStatus("设置保存失败，请重试。");
    else if (syncToggle.checked) syncImmediately();
    else refreshSyncStatus();
  });
  syncNow.addEventListener("click", () => {
    if (!syncToggle.checked) {
      window.AndroidBridge?.retryHealthCleanup?.();
      refreshSyncStatus();
    } else syncImmediately();
  });
  scr.querySelectorAll("[data-health-sync]").forEach(box => box.addEventListener("change", () => {
    if (window.AndroidBridge?.setHealthSyncFlag?.(box.dataset.healthSync,box.checked) === true) syncImmediately();
    else refreshSyncStatus("同步设置保存失败，请重试。");
  }));
  refreshSyncStatus();
  scr.querySelector("#settingsCheckUpdate").addEventListener("click", checkAppUpdate);
  scr.querySelector("#settingsUpdateNotice").addEventListener("change", event => {
    saveAtlasSettings({ updateNotices: event.target.checked });
    paintHomeUpdateNotice();
  });
  scr.querySelector("#settingsRailHaptic").addEventListener("change", event => {
    state.ui.haptics = event.target.checked;
    saveState();
  });
  for (const [id, preference] of [
    ["settingsReduceMotion", "reduce-motion"],
    ["settingsReduceTransparency", "reduce-transparency"]
  ]) {
    const input = scr.querySelector("#" + id);
    input.checked = atlasEffects.get(preference);
    input.addEventListener("change", () => atlasEffects.set(preference, input.checked));
  }
  setAppearance("mode");
  setAppearance("palette");
  refreshSelected();
  scr.insertAdjacentHTML("beforeend", tabBarHTML("settings"));
  bindTabBar(scr);
  root.appendChild(scr);
  return scr;
}
