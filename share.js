// 分享图只读取选中日期的训练数据。预览留在网页内，用户选保存或分享后才交给系统。
function buildRecordShareModel(logs) {
  if (!Array.isArray(logs) || !logs.length) return null;
  const date = logDate(logs[0]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || logs.some(log => logDate(log) !== date)) {
    throw new Error("训练日期不一致");
  }
  const aliases = new Map();
  const knownEquipment = new Map(Object.values(EQUIPMENT).map(item => [item.id, item.name]));
  const model = { date, sessions: logs.length, setCount: 0, kg: 0, bodyweightReps: 0, entries: [] };
  model.entries = mergeDayEntries(logs).map(entry => {
    const sources = dayEntrySetGroups(entry);
    const hasEquipment = sources.some(({ equipmentId }) => equipmentId);
    let groupNo = 0;
    const groups = sources.map(({ equipmentId, unit, sets }) => {
      let equipment = knownEquipment.get(equipmentId) || "";
      if (equipmentId && !equipment) {
        if (!aliases.has(equipmentId)) aliases.set(equipmentId, aliases.size + 1);
        equipment = "器械 " + aliases.get(equipmentId);
      }
      if (!equipment && (hasEquipment || isPlateUnit(unit))) equipment = "未记录器械";
      const group = { equipment, unit, kg: 0, plateReps: 0, bodyweightReps: 0, rows: [] };
      group.rows = sets.map(set => {
        const weight = setWeight(set);
        const reps = setTotalReps(set);
        const rir = typeof set.rir === "number" || (typeof set.rir === "string" && set.rir.trim())
          ? Number(set.rir) : null;
        if (!Number.isFinite(weight) || !Number.isFinite(reps)) throw new Error("训练组数值无效");
        if (weight === 0 && !isPlateUnit(unit)) group.bodyweightReps += reps;
        if (isPlateUnit(unit)) group.plateReps += setVolumeRaw(entry, set);
        else group.kg += setVolumeKg(entry, set);
        return { number: ++groupNo, weight, reps, ...(set.seconds?{seconds:set.seconds}:{}), rir: Number.isFinite(rir) ? rir : null };
      });
      if (!Number.isFinite(group.kg) || !Number.isFinite(group.plateReps)) throw new Error("容量数值无效");
      model.setCount += group.rows.length;
      model.kg += group.kg;
      model.bodyweightReps += group.bodyweightReps;
      return group;
    });
    const primary = reviewExerciseMapping(entry).primary || [];
    const relief = reliefSrcForMuscle(primary[0]);
    const masks = [...new Set(primary.filter(id => reliefSrcForMuscle(id) === relief)
      .map(reliefMaskForMuscle).filter(Boolean))];
    return { name: exerciseNameKey(entry.name).replace(/\s+/gu, " ") || "未命名动作", groups, relief, masks };
  });
  if (!Number.isFinite(model.kg) || !Number.isFinite(model.bodyweightReps)) throw new Error("容量数值无效");
  return model.setCount ? model : null;
}

const RECORD_SHARE_WIDTH = 400;
const RECORD_SHARE_SCALE = 2;
// Keep this pixel ceiling aligned with RecordShareExport.MAX_PNG_HEIGHT.
const RECORD_SHARE_MAX_PNG_HEIGHT = 8192;
const RECORD_SHARE_LIMIT = RECORD_SHARE_MAX_PNG_HEIGHT / RECORD_SHARE_SCALE;
const RECORD_SHARE_FALLBACK_LIMIT = 1750;
// Same per-PNG and total limits as the Android sharing bridge.
const RECORD_SHARE_PAGE_BYTES = 4 * 1024 * 1024;
const RECORD_SHARE_BATCH_BYTES = 32 * 1024 * 1024;
const RECORD_SHARE_THUMB = 23;
const RECORD_SHARE_MAX_PAGES = 24;
const RECORD_SHARE_MARGIN = 29;
const RECORD_SHARE_FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
const RECORD_SHARE_SERIF = '"Songti SC", SimSun, "Noto Serif CJK SC", serif';
let activeRecordShare = null;

function recordShareTheme() {
  const styles = getComputedStyle(document.documentElement);
  const color = role => styles.getPropertyValue(role).trim();
  return {
    paper: color("--bg"), panel: color("--bg-2"), ink: color("--text"),
    note: color("--text-dim"), accent: color("--accent"), line: color("--glass-border")
  };
}

function recordShareText(ctx, text, x, y, style) {
  ctx.font = style.font;
  ctx.fillStyle = style.color;
  ctx.textAlign = style.align || "left";
  ctx.textBaseline = "middle";
  if (style.width) ctx.fillText(text, x, y, style.width);
  else ctx.fillText(text, x, y);
}

function recordShareWrap(ctx, text, font, maxWidth) {
  ctx.font = font;
  if (ctx.measureText(text).width <= maxWidth) return [text];
  const graphemes = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("zh-CN", { granularity: "grapheme" }).segment(text)
    : text;
  const lines = [];
  let line = "";
  for (const item of graphemes) {
    const char = typeof item === "string" ? item : item.segment;
    if (line && ctx.measureText(line + char).width > maxWidth) {
      lines.push(line.trimEnd());
      line = char.trimStart();
    } else line += char;
  }
  if (line) lines.push(line.trimEnd());
  return lines;
}

function recordShareLayout(ctx, model, theme, limit = RECORD_SHARE_LIMIT) {
  const left = RECORD_SHARE_MARGIN;
  const right = RECORD_SHARE_WIDTH - left;
  const title = { font: "650 19px " + RECORD_SHARE_FONT, color: theme.ink };
  const detail = { font: "500 12px " + RECORD_SHARE_FONT, color: theme.note };
  const sourceStyle = { ...detail, color: theme.accent };
  const number = { font: "600 15px " + RECORD_SHARE_FONT, color: theme.ink };
  const columns = [left + 7, left + 57, left + 235, right - 8];
  const header = (text, x, y, emphasis = false) => recordShareText(ctx, text, x, y, emphasis ? sourceStyle : detail);
  const rule = (y, color = theme.line) => {
    ctx.fillStyle = color;
    ctx.fillRect(left, y, right - left, 0.5);
  };
  const pages = [];
  let page;
  function startPage() {
    if (pages.length >= RECORD_SHARE_MAX_PAGES) throw new RangeError("记录超过 24 张图片的导出上限");
    page = { height: pages.length ? 96 : 174, draw: [] };
    pages.push(page);
  }
  function add(height, draw) {
    page.draw.push({ y: page.height, draw });
    page.height += height;
  }
  function room(height) {
    return page.height + height + 56 <= limit;
  }
  function tableHeader() {
    add(25, y => {
      ctx.fillStyle = theme.panel;
      ctx.fillRect(left, y, right - left, 25);
      ["组", "重量", "实做", "RIR"].forEach((name, index) => {
        recordShareText(ctx, name, columns[index], y + 12.5, { ...detail, align: index >= 2 ? "right" : "left" });
      });
    });
  }
  function continuation(action, equipment) {
    startPage();
    add(28, y => header(["动作 " + action + " · 续", equipment].filter(Boolean).join("  /  "), left, y + 9, true));
  }
  startPage();
  model.entries.forEach((entry, index) => {
    const action = String(index + 1).padStart(2, "0");
    const lines = recordShareWrap(ctx, entry.name, title.font, right - left - 35 -
      (entry.thumbnail ? RECORD_SHARE_THUMB + 7 : 0));
    if (!room(112)) startPage();
    add(10, y => rule(y));
    lines.forEach((line, lineIndex) => {
      const final = lineIndex === lines.length - 1;
      if (!room(final ? 111 : 25)) continuation(action, "");
      add(25, y => {
        if (!lineIndex) header(action, left, y + 13, true);
        recordShareText(ctx, line, left + 35, y + 13, title);
        if (!lineIndex && entry.thumbnail) {
          ctx.drawImage(entry.thumbnail, right - RECORD_SHARE_THUMB, y + 1, RECORD_SHARE_THUMB, RECORD_SHARE_THUMB);
        }
      });
    });
    entry.groups.forEach(group => {
      const capacity = [];
      if (isPlateUnit(group.unit)) capacity.push(fmtWeight(group.plateReps) + " 片次");
      if (group.kg) capacity.push(fmtWeight(group.kg) + " kg");
      if (group.bodyweightReps) capacity.push("自重 " + fmtWeight(group.bodyweightReps) + " 次");
      const summary = [group.equipment, group.rows.length + " 组", ...capacity].filter(Boolean).join("  ·  ");
      if (!room(90)) continuation(action, group.equipment);
      add(29, y => recordShareText(ctx, summary, left, y + 12, { ...sourceStyle, width: right - left }));
      tableHeader();
      group.rows.forEach(row => {
        if (!room(29)) {
          continuation(action, group.equipment);
          tableHeader();
        }
        add(29, y => {
          const weight = row.seconds?"计时":row.weight === 0 && !isPlateUnit(group.unit)
            ? "自重" : fmtWeight(row.weight) + " " + group.unit;
          recordShareText(ctx, String(row.number).padStart(2, "0"), columns[0], y + 14, { ...detail, width: 42 });
          recordShareText(ctx, weight, columns[1], y + 14, { ...number, width: 115 });
          recordShareText(ctx, row.seconds?row.seconds+"秒":fmtWeight(row.reps), columns[2], y + 14, { ...number, align: "right", width: 63 });
          recordShareText(ctx, row.rir === null ? "—" : fmtWeight(row.rir), columns[3], y + 14, {
            ...number, color: row.rir === null ? theme.note : theme.ink, align: "right", width: 90
          });
          rule(y + 28.5);
        });
      });
      add(5, () => {});
    });
    add(6, () => {});
  });
  return pages;
}

function paintRecordSharePage(canvas, ctx, model, theme, page, index, count) {
  const left = RECORD_SHARE_MARGIN;
  const right = RECORD_SHARE_WIDTH - left;
  const height = page.height + 40;
  canvas.width = RECORD_SHARE_WIDTH * RECORD_SHARE_SCALE;
  canvas.height = height * RECORD_SHARE_SCALE;
  ctx.setTransform(RECORD_SHARE_SCALE, 0, 0, RECORD_SHARE_SCALE, 0, 0);
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, RECORD_SHARE_WIDTH, height);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(left, 27, 21, 2);
  recordShareText(ctx, "修身策  /  FORM ATLAS", left, 48, { font: "600 12px " + RECORD_SHARE_FONT, color: theme.accent });
  recordShareText(ctx, model.date, right, 48, {
    font: "600 12px " + RECORD_SHARE_FONT, color: theme.accent, align: "right"
  });
  recordShareText(ctx, index ? "训练记录 · 续" : "训练记录", left, index ? 76 : 94, {
    font: `700 ${index ? 22 : 35}px ` + RECORD_SHARE_SERIF, color: theme.ink
  });
  if (!index) {
    const caption = [model.entries.length + " 个动作", model.setCount + " 组", model.sessions + " 场"].join("  /  ");
    recordShareText(ctx, caption, left, 130, { font: "600 15px " + RECORD_SHARE_FONT, color: theme.ink });
    const totals = [];
    if (model.kg) totals.push("负重容量 " + fmtWeight(model.kg) + " kg");
    if (model.bodyweightReps) totals.push("自重 " + fmtWeight(model.bodyweightReps) + " 次");
    if (totals.length) recordShareText(ctx, totals.join("  ·  "), left, 154, {
      font: "500 12px " + RECORD_SHARE_FONT, color: theme.note, width: right - left
    });
  }
  page.draw.forEach(({ y, draw }) => draw(y));
  ctx.fillStyle = theme.line;
  ctx.fillRect(left, height - 36, right - left, 0.5);
  recordShareText(ctx, "FORM ATLAS", left, height - 19, { font: "600 11px " + RECORD_SHARE_FONT, color: theme.note });
  recordShareText(ctx, `${index + 1} / ${count}`, right, height - 19, {
    font: "600 11px " + RECORD_SHARE_FONT, color: theme.note, align: "right"
  });
}

function sharePreviewPage(session, index) {
  session.index = index;
  if (session.url) URL.revokeObjectURL(session.url);
  session.url = URL.createObjectURL(session.files[index]);
  session.preview.src = session.url;
  session.preview.alt = `${session.date} 训练记录图片，第 ${index + 1} 张，共 ${session.files.length} 张`;
  session.preview.hidden = false;
  session.scroll.scrollTop = 0;
  session.pages.hidden = session.files.length < 2;
  session.pageLabel.textContent = `${index + 1} / ${session.files.length}`;
  session.prev.disabled = index === 0;
  session.next.disabled = index === session.files.length - 1;
}

function shareCanSend(files) {
  try {
    return typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files });
  } catch (error) { return false; }
}

async function recordShareThumbnails(entries, accent) {
  if (typeof RECORD_SHARE_MUSCLE_ASSETS === "undefined") return;
  const cache = new Map();
  const size = RECORD_SHARE_THUMB * RECORD_SHARE_SCALE;
  for (const entry of entries) {
    if (!entry.relief) continue;
    const key = [entry.relief, ...entry.masks].join("|");
    if (!cache.has(key)) {
      const src = name => RECORD_SHARE_MUSCLE_ASSETS[name];
      const base = await __hlLoadMask(src(entry.relief));
      const canvas = document.createElement("canvas");
      const layer = document.createElement("canvas");
      canvas.width = canvas.height = layer.width = layer.height = size;
      const ctx = canvas.getContext("2d");
      const tint = layer.getContext("2d");
      const ratio = Math.min(size / base.naturalWidth, size / base.naturalHeight);
      const w = base.naturalWidth * ratio, h = base.naturalHeight * ratio;
      const x = (size - w) / 2, y = (size - h) / 2;
      ctx.drawImage(base, x, y, w, h);
      for (const name of entry.masks) {
        const mask = await __hlLoadMask(src(name));
        tint.globalCompositeOperation = "source-over";
        tint.clearRect(0, 0, size, size);
        tint.fillStyle = accent;
        tint.fillRect(x, y, w, h);
        tint.globalCompositeOperation = "destination-in";
        tint.drawImage(mask, x, y, w, h);
        ctx.globalAlpha = 0.73;
        ctx.drawImage(layer, 0, 0);
      }
      cache.set(key, canvas);
    }
    entry.thumbnail = cache.get(key);
  }
}

async function prepareRecordShare(session, model) {
  if (activeRecordShare !== session) return;
  const canvas = document.createElement("canvas");
  try {
    const ctx = typeof CanvasRenderingContext2D === "function" && canvas.getContext("2d", { alpha: false });
    if (!ctx || typeof canvas.toBlob !== "function" || typeof URL.createObjectURL !== "function") {
      throw new Error("无法生成图片");
    }
    const theme = recordShareTheme();
    await recordShareThumbnails(model.entries, theme.accent);
    if (activeRecordShare !== session) return;
    async function encodePages(limit) {
      const pages = recordShareLayout(ctx, model, theme, limit);
      const files = [];
      let total = 0;
      for (let index = 0; index < pages.length; index++) {
        paintRecordSharePage(canvas, ctx, model, theme, pages[index], index, pages.length);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
        if (activeRecordShare !== session || !blob?.size || blob.size > RECORD_SHARE_PAGE_BYTES) return null;
        total += blob.size;
        if (total > RECORD_SHARE_BATCH_BYTES) return null;
        const suffix = pages.length > 1 ? "-" + String(index + 1).padStart(3, "0") : "";
        files.push(new File([blob], `FormAtlas-${model.date}${suffix}.png`, { type: "image/png" }));
      }
      return files;
    }
    let files = await encodePages(RECORD_SHARE_LIMIT);
    if (!files && activeRecordShare === session) files = await encodePages(RECORD_SHARE_FALLBACK_LIMIT);
    if (activeRecordShare !== session) return;
    if (!files) throw new Error("无法生成图片");
    session.files = files;
    session.status.textContent = files.length > 1 ? `记录较长，已分为 ${files.length} 张图片。` : "";
    sharePreviewPage(session, 0);
    session.save.textContent = session.bridge || files.length === 1 ? "保存图片" : "保存当前页";
    session.save.disabled = false;
    session.send.hidden = !session.bridge && !shareCanSend(files);
    session.send.disabled = false;
  } catch (error) {
    if (activeRecordShare === session) session.status.textContent = error instanceof RangeError
      ? "记录超过 24 张图片的导出上限。" : "图片生成失败，请关闭后重试。";
  } finally {
    canvas.width = 1;
    canvas.height = 1;
  }
}

function readRecordShareChunk(blob) {
  return new Promise((resolve, reject) => {
    const read = new FileReader();
    read.onerror = reject;
    read.onload = () => resolve(String(read.result).split(",", 2)[1]);
    read.readAsDataURL(blob);
  });
}

function recordShareBusy(session, busy) {
  session.busy = busy;
  session.save.disabled = busy;
  session.send.disabled = busy;
}

window.__recordShareResult = (token, result) => {
  const session = activeRecordShare;
  if (!session || token !== session.token) return false;
  session.token = "";
  recordShareBusy(session, false);
  session.status.textContent = result === "saved" ? "图片已保存。" : result === "error" ? "操作失败，请重试。" : "";
  return true;
};

async function launchRecordShare(session, save) {
  if (activeRecordShare !== session || session.busy || !session.files.length) return;
  session.status.textContent = "";
  const bridge = session.bridge;
  if (bridge) {
    recordShareBusy(session, true);
    session.status.textContent = "正在准备图片…";
    let token = "";
    try {
      token = bridge.beginRecordShare(session.date, session.files.length);
      if (!token) throw new Error("无法暂存图片");
      session.token = token;
      const chunkSize = 24 * 1024;
      for (const [index, file] of session.files.entries()) {
        for (let offset = 0; offset < file.size; offset += chunkSize) {
          const end = Math.min(offset + chunkSize, file.size);
          const chunk = await readRecordShareChunk(file.slice(offset, end));
          if (activeRecordShare !== session) return;
          if (!bridge.appendRecordShare(token, index, chunk, end === file.size)) throw new Error("无法写入图片");
        }
      }
      if (!bridge.openRecordShareTarget(token, save)) throw new Error("无法打开系统操作");
    } catch (error) {
      if (token) discardRecordShareUpload(session);
      if (activeRecordShare === session) {
        session.token = "";
        session.status.textContent = "无法完成系统操作，请重试。";
        recordShareBusy(session, false);
      }
    }
  } else if (save) {
    const file = session.files[session.index];
    const target = document.createElement("a");
    try {
      const url = URL.createObjectURL(file);
      target.href = url;
      target.download = file.name;
      document.body.appendChild(target);
      target.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) {
      session.status.textContent = "无法下载图片，请重试。";
    } finally { target.remove(); }
  } else {
    recordShareBusy(session, true);
    try {
      await navigator.share({ files: session.files });
    } catch (error) {
      if (activeRecordShare === session && error.name !== "AbortError") {
        session.status.textContent = "系统分享无法打开，请重试。";
      }
    } finally {
      if (activeRecordShare === session) recordShareBusy(session, false);
    }
  }
}

function discardRecordShareUpload(session) {
  try { session.bridge.discardRecordShare(session.token); }
  catch (error) {} // 关闭预览不依赖原生桥仍可用，遗留的缓存会到期清理。
}

function closeRecordShare() {
  const session = activeRecordShare;
  if (!session) return false;
  activeRecordShare = null;
  if (session.token) discardRecordShareUpload(session);
  if (session.url) URL.revokeObjectURL(session.url);
  session.overlay.remove();
  if (session.app) session.app.inert = session.wasInert;
  if (session.returnFocus?.isConnected) session.returnFocus.focus({ preventScroll: true });
  return true;
}

function openRecordShare(logs) {
  if (activeRecordShare) return false;
  const overlay = el(`<div class="record-share-overlay">
    <section class="record-share-dialog" id="recordShareDialog" role="dialog" aria-modal="true" aria-labelledby="recordShareTitle">
      <header class="record-share-header">
        <h2 id="recordShareTitle">训练分享图</h2>
        <button type="button" id="recordShareClose" aria-label="关闭预览">${ICONS.x}</button>
      </header>
      <div class="record-share-scroll" tabindex="0" aria-label="图片预览">
        <img id="recordSharePreview" alt="" hidden>
      </div>
      <nav class="record-share-pages" aria-label="图片页码" hidden>
        <button type="button" id="recordSharePrev" aria-label="上一张">${ICONS.chevL}</button>
        <span id="recordSharePage" aria-live="polite"></span>
        <button type="button" id="recordShareNext" aria-label="下一张">${ICONS.chevR}</button>
      </nav>
      <p id="recordShareStatus" role="status">正在生成图片…</p>
      <footer class="record-share-actions">
        <button type="button" id="recordShareSave" disabled>保存图片</button>
        <button type="button" id="recordShareSend" hidden disabled>系统分享</button>
      </footer>
    </section>
  </div>`);
  const bridge = window.AndroidBridge;
  const canBridge = bridge && ["beginRecordShare", "appendRecordShare", "openRecordShareTarget", "discardRecordShare"]
    .every(method => typeof bridge[method] === "function");
  const query = selector => overlay.querySelector(selector);
  const app = document.getElementById("app");
  const session = {
    overlay, app, wasInert: Boolean(app?.inert), returnFocus: document.activeElement,
    bridge: canBridge ? bridge : null, files: [], index: 0, busy: false, token: "",
    preview: query("#recordSharePreview"), scroll: query(".record-share-scroll"), pages: query(".record-share-pages"),
    pageLabel: query("#recordSharePage"), prev: query("#recordSharePrev"), next: query("#recordShareNext"),
    status: query("#recordShareStatus"), save: query("#recordShareSave"), send: query("#recordShareSend")
  };
  activeRecordShare = session;
  document.body.appendChild(overlay);
  if (app) app.inert = true;
  const close = query("#recordShareClose");
  close.addEventListener("click", closeRecordShare);
  close.focus({ preventScroll: true });
  overlay.addEventListener("click", event => { if (event.target === overlay) closeRecordShare(); });
  overlay.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeRecordShare();
    }
    if (event.key === "Tab") {
      const items = Array.from(overlay.querySelectorAll("button:not(:disabled), [tabindex='0']"))
        .filter(element => !element.closest("[hidden]"));
      const edge = event.shiftKey ? items[0] : items[items.length - 1];
      if (document.activeElement === edge) {
        event.preventDefault();
        (event.shiftKey ? items[items.length - 1] : items[0]).focus();
      }
    }
  });
  session.prev.addEventListener("click", () => sharePreviewPage(session, session.index - 1));
  session.next.addEventListener("click", () => sharePreviewPage(session, session.index + 1));
  session.save.addEventListener("click", () => launchRecordShare(session, true));
  session.send.addEventListener("click", () => launchRecordShare(session, false));
  try {
    const model = buildRecordShareModel(logs);
    if (model) {
      session.date = model.date;
      requestAnimationFrame(() => prepareRecordShare(session, model));
    } else session.status.textContent = "暂无可导出的训练组。";
  } catch (error) {
    session.status.textContent = "无法读取这条训练记录。";
  }
  return true;
}
