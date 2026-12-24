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
  if (p.message) st.message = String(p.message);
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




