// ============================================================
// store.js - 状态管理、持久化、拼音索引
// ============================================================

const LS_KEY = "gymPlanner.v1";
const RESTORE_POINT_KEY = LS_KEY + ".beforeRestore";

// ---------- 数据模型（v4：重量完全由每次训练决定，动作只留库信息） ----------
// state = {
//   exercises: [ { id, part, name, py, order, unit } ],
//   logs: [ Log ], draft: Draft | null,
//   ui: { part: "胸" }
// }
// Log = { id, date:"2026-11-25", startAt, parts:[部位], entries:[Entry], summary }
// Entry = { exerciseId, name, part, unit, sets:[Set] }
// Set = { setNo, weight, reps, rir:Number|null, done, skipped, pr? }
//
// v3 及更早的 patterns（预设重量 + 次数区间）已废弃：
// 重量每次训练都可能不同，预设一个固定重量没有意义，预填值改为「上次该动作的表现」。

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function defaultState() {
  return { version: 4, exercises: [], logs: [], templates: [], plans: [], draft: null, ui: { part: PARTS[0] } };
}

// ---------- 单位换算（只在显示/输入层用，存储保持原单位） ----------
const LB_TO_KG = 0.45359237;

function toKg(w, unit) {
  return unit === "lbs" ? w * LB_TO_KG : w;
}
function roundHalf(v) {
  return Math.round(v * 2) / 2;
}
function convertWeight(w, from, to) {
  if (from === to) return w;
  const kg = toKg(w, from);
  return roundHalf(to === "lbs" ? kg / LB_TO_KG : kg);
}
function unitLabel(unit) { return unit === "lbs" ? "lbs" : (unit === "片" ? "片" : "kg"); }
function approxKg(w, unit) {
  return unit === "lbs" ? (w * LB_TO_KG).toFixed(1) : "";
}
// 「片」= 器械片数，不知道每片多重（动滑轮等），只在同器械内可比，无法折算 kg
const UNITS = ["kg", "lbs", "片"];
function isPlateUnit(unit) { return unit === "片"; }

// 安卓原生存储优先（WebView 中 file:// localStorage 可能被禁用）
function hasNativeStore() {
  try {
    return !!(window.AndroidBridge && typeof AndroidBridge.loadData === "function" && typeof AndroidBridge.saveData === "function");
  } catch (e) { return false; }
}

function rawRead() {
  if (hasNativeStore()) {
    const s = AndroidBridge.loadData();
    if (s) return s;
    // 原生为空时尝试迁移浏览器 localStorage 中的数据
    try { return localStorage.getItem(LS_KEY); } catch (e) { return null; }
  }
  return localStorage.getItem(LS_KEY);
}

function rawWrite(json, preserveOriginal = false) {
  try {
    if (hasNativeStore()) {
      let original = "";
      if (preserveOriginal) {
        try { original = rawRead() || ""; } catch (_) { /* Native restore preserves the original file. */ }
      }
      const ok = preserveOriginal
        ? AndroidBridge.replaceData(json, original) === true
        : AndroidBridge.saveData(json) !== false;
      if (ok) {
        // D-15：native 成功落盘后同步旧 localStorage 镜像；写不了就删掉旧镜像，
        // 避免 native 偶发读空时回退到过期的 localStorage 让旧数据复活。
        try {
          const mirror = JSON.parse(json);
          delete mirror.health;
          localStorage.setItem(LS_KEY, JSON.stringify(mirror));
        }
        catch (e) { try { localStorage.removeItem(LS_KEY); } catch (e2) {} }
      }
      return ok;
    }
    if (preserveOriginal) {
      const original = localStorage.getItem(LS_KEY);
      if (original !== null) localStorage.setItem(RESTORE_POINT_KEY, original);
    }
    localStorage.setItem(LS_KEY, json);
    return true;
  } catch (e) {
    return false;
  }
}

// 旧部位名 → 新部位名：「臂」按动作名拆到肱二/肱三，「核心」改名「腹」
const TRI_KEY = /臂屈伸|下压|碎颅|窄距|过顶|后踢/;
const BIS_KEY = /弯举|腕|握|农夫/;
function migratePart(part, name) {
  if (part === "臂" || part === "手臂") {
    if (TRI_KEY.test(name)) return "肱三";
    if (BIS_KEY.test(name)) return "肱二";
    return "肱二";                       // 兜底：拿不准的先归肱二
  }
  if (part === "核心") return "腹";
  return part;
}

// 统一规范：补齐旧数据缺失的字段（版本迁移入口）
function normalizeState(s) {
  if (!s || !Array.isArray(s.exercises)) return null;
  if (s.health !== undefined) s.health = normalizeHealth(s.health);
  if (!s.ui) s.ui = { part: PARTS[0] };
  delete s.sortMode;                       // 首字母排序已移除，只保留自定义顺序
  if (PARTS.indexOf(s.ui.part) < 0) s.ui.part = PARTS[0];
  s.exercises.forEach(e => {
    if (UNITS.indexOf(e.unit) < 0) e.unit = "kg";
    e.part = migratePart(e.part, e.name);
    if (PARTS.indexOf(e.part) < 0) e.part = PARTS[0];
    delete e.patterns;                   // v3 的预设重量已废弃
    delete e.activePattern;
  });
  if (!Array.isArray(s.logs)) s.logs = [];
  s.logs.forEach(l => {
    if (!l.date) l.date = fmtDateFull(l.startAt);
    if (l.durationMin === undefined) l.durationMin = null;   // 旧记录没有时长，显示时不画
    (l.entries || []).forEach(en => {
      if (!en.id) en.id = uid();
      if (UNITS.indexOf(en.unit) < 0) en.unit = "kg";
      en.part = migratePart(en.part, en.name);
      (en.sets || []).forEach(st => {
        if (st.rir === undefined) st.rir = null;
      });
    });
  });
  if (s.draft) {
    (s.draft.entries || []).forEach(en => {
      if (!en.id) en.id = uid();
      en.part = migratePart(en.part, en.name);
    });
    if (Array.isArray(s.draft.parts)) s.draft.parts = s.draft.parts.map(p => migratePart(p));
    // 旧草稿没有 activeIds：当时所有动作都是直接展开的，视为全部已激活
    if (!Array.isArray(s.draft.activeIds)) s.draft.activeIds = (s.draft.entries || []).map(en => en.id);
    if (s.draft.openedAt === undefined) s.draft.openedAt = s.draft.startedAt || Date.now();
  }
  s.version = 4;
  return s;
}

function readBackup(text) {
  const data = JSON.parse(text);
  const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const isObjectList = value => Array.isArray(value) && value.every(isObject);
  const isEntry = entry => isObjectList(entry.sets) ||
    (!("sets" in entry) && data.version !== 4);
  const hasEntries = item => {
    if (!("entries" in item)) return data.version !== 4;
    return isObjectList(item.entries) && item.entries.every(isEntry);
  };
  if (!isObject(data) || data.format === "form-atlas-training/1" || "_atlasReceiver" in data || !isObjectList(data.exercises) ||
      ("logs" in data && (!isObjectList(data.logs) || !data.logs.every(hasEntries))) ||
      (data.version === 4 && !("logs" in data)) ||
      (data.draft != null && (!isObject(data.draft) || !hasEntries(data.draft))) ||
      (data.ui != null && !isObject(data.ui))) {
    throw new Error("备份结构不正确");
  }
  // v4 深层校验：坏 draft/log/exercise/set 不得先替换当前数据再等界面抛错（D-13）。
  if (data.version === 4) {
    const isDateOrStart = log => (typeof log.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(log.date)) ||
      Number.isFinite(log.startAt);
    const validSet = st => isObject(st) && Number.isFinite(st.weight) && Number.isFinite(st.reps);
    const validEntry = en => isObject(en) && typeof en.name === "string" && en.name.trim() &&
      Array.isArray(en.sets) && en.sets.every(validSet);
    const validExercise = ex => isObject(ex) && typeof ex.id === "string" && ex.id &&
      typeof ex.name === "string" && ex.name.trim() && typeof ex.part === "string" && ex.part;
    const validLog = log => isObject(log) && Array.isArray(log.entries) && log.entries.every(validEntry) &&
      (log.startAt === undefined || Number.isFinite(log.startAt)) && isDateOrStart(log);
    const validDraft = draft => isObject(draft) && Array.isArray(draft.parts) &&
      draft.parts.every(p => typeof p === "string") && typeof draft.date === "string" && draft.date &&
      Array.isArray(draft.entries) && draft.entries.every(validEntry) &&
      (draft.activeIds === undefined || (Array.isArray(draft.activeIds) && draft.activeIds.every(id => typeof id === "string")));
    if (!data.exercises.every(validExercise) || !data.logs.every(validLog) ||
        (data.draft != null && !validDraft(data.draft))) {
      throw new Error("备份结构不正确");
    }
  }
  data.templates ??= [];
  data.plans ??= [];
  if (!isObjectList(data.templates) || !isObjectList(data.plans)) throw Error("模板备份格式错误");
  if (data.templates.length || data.plans.length || data.draft?.plan || data.logs?.some(l=>l.planSession)) validatePlanBackup(data);
  if (data.deliveryReceipts !== undefined) validateDeliveryReceipts(data);
  return normalizeState(data);
}

let stateReadFailed = false;
function loadState() {
  try {
    const raw = rawRead();
    stateReadFailed = false;
    return raw === null || raw === "" ? defaultState() : readBackup(raw);
  } catch (e) {
    stateReadFailed = true;
    return defaultState();
  }
}

let state = loadState();
let lastTrainingProjection = null;
let validatedHealth = state.health;

function saveState() {
  let saved = false;
  try {
    if (state.health !== undefined && state.health !== validatedHealth) {
      state.health = normalizeHealth(state.health);
      validatedHealth = state.health;
    }
    saved = !stateReadFailed && rawWrite(JSON.stringify(state));
  } catch (error) {
    if (typeof toast === "function") toast(error.message);
    return false;
  }
  if (saved) syncTrainingHistory(false);
  if (!saved && typeof toast === "function") {
    toast(stateReadFailed ? "原存档无法读取。请在设置中恢复备份" : "写入失败，请重试");
  }
  return saved;
}

// ---------- 拼音首字母 ----------
// 由预设词库构建 字->首字母 映射（initials 串尾部可能带消歧数字，先剔除）
const CHAR_PY = {};
(function buildCharMap() {
  Object.values(PRESETS).forEach(list => {
    list.forEach(([name, py]) => {
      const clean = py.replace(/[^a-z]/g, "");
      if (clean.length !== name.length) return;
      for (let i = 0; i < name.length; i++) {
        if (!CHAR_PY[name[i]]) CHAR_PY[name[i]] = clean[i];
      }
    });
  });
})();

function nameToPy(name) {
  let out = "";
  for (const ch of name) {
    if (/[a-z]/i.test(ch)) out += ch.toLowerCase();
    else if (CHAR_PY[ch]) out += CHAR_PY[ch];
    else out += "{"; // 未知字排在最后
  }
  return out;
}

// ---------- 部位内操作 ----------
function exercisesOfPart(part) {
  const list = state.exercises.filter(e => e.part === part);
  list.sort((a, b) => a.order - b.order);
  return list;
}

function nextOrder(part) {
  const list = state.exercises.filter(e => e.part === part);
  return list.length ? Math.max(...list.map(e => e.order)) + 1 : 0;
}

function findExercise(id) {
  return state.exercises.find(e => e.id === id);
}

function addExercise(part, name) {
  name = name.trim();
  if (!name) return { err: "名称不能为空" };
  if (state.exercises.some(e => exerciseNameKey(e.name) === name)) {
    return { err: "该动作已存在" };
  }
  const ex = {
    id: uid(), part, name, py: nameToPy(name),
    order: nextOrder(part),
    unit: "kg"
  };
  const previous = state.exercises.slice();
  state.exercises.push(ex);
  if (!saveState()) {
    state.exercises = previous;
    return { err: "保存失败，请重试" };
  }
  return { ex };
}

function deleteExercise(id) {
  const original = state.exercises;
  state.exercises = state.exercises.filter(e => e.id !== id);
  if (saveState()) return true;
  state.exercises = original;
  return false;
}

// ---------- 显示文本 ----------

// ---------- 显示文本 ----------
// 组的显示: "12" 或 "12 / 11 / 9"
function setsRepsText(sets) {
  return (sets || []).filter(setDone).map(s => setTotalReps(s)).join(" / ");
}

// ---------- 记录里的单组读取（兼容 v2 旧记录的 actual 结构） ----------
function setReps(s) {
  if (s.reps !== undefined && s.reps !== null) return Number(s.reps) || 0;
  if (s.actual && s.actual.reps !== undefined) return Number(s.actual.reps) || 0;
  return 0;
}
function setWeight(s) {
  if (s.weight !== undefined && s.weight !== null) return Number(s.weight) || 0;
  if (s.actual && s.actual.weight !== undefined) return Number(s.actual.weight) || 0;
  return 0;
}
// 含「休后次数」的总次数（旧记录的休息暂停组 10+5）
function setTotalReps(s) {
  if (s.afterRestIncluded === true) return setReps(s);
  let extra = 0;
  if (s.afterRestReps) extra = Number(s.afterRestReps) || 0;
  else if (s.actual && s.actual.afterRestReps) extra = Number(s.actual.afterRestReps) || 0;
  return setReps(s) + extra;
}
function setDone(s) { return s.done === true; }

function fmtWeight(w) {
  if (w === null || w === undefined || isNaN(w)) return "--";
  return Number.isInteger(w) ? String(w) : String(Number(w.toFixed(2)));
}

// ---------- 中文数字（组一/组二……） ----------
const CN_NUM = ["一","二","三","四","五","六","七","八","九","十"];
function groupName(i) {
  if (i < 10) return "组" + CN_NUM[i];
  if (i < 19) return "组十" + (i > 9 ? CN_NUM[i - 10] : "");
  return "组" + (i + 1);
}

// ---------- 导出 / 导入 ----------
function backupFileName() {
  const d = new Date();
  const pad = n => String(n).padStart(2, "0");
  return "健身计划备份_" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + ".json";
}

// ---------- 自动备份（v4.7） ----------
// 结束训练后静默写一份到 手机存储/Download/GymPlanner备份/，安卓端只保留最近 7 份
const AUTO_BACKUP_KEEP = 7;

function autoBackupName() {
  const d = new Date();
  const pad = n => String(n).padStart(2, "0");
  return "健身计划自动备份_" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) +
    "_" + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + ".json";
}

// 返回是否真的写了一份；浏览器 / 无原生桥时静默跳过
function autoBackup() {
  try {
    if (!window.AndroidBridge || typeof window.AndroidBridge.autoBackup !== "function") return false;
    const {health, ...training} = state;
    window.AndroidBridge.autoBackup(JSON.stringify(training), autoBackupName(), AUTO_BACKUP_KEEP);
    return true;
  } catch (e) { return false; }
}

// 上一次自动备份的时间（原生端记的，备份弹层里显示）
function lastAutoBackupText() {
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.lastAutoBackup === "function") {
      return String(window.AndroidBridge.lastAutoBackup() || "");
    }
  } catch (e) {}
  return "";
}

// Keep the transfer contract aligned with the read-only Atlas receiver.
function projectTrainingSync(data, flags) {
  const fields = (record, names) => Object.fromEntries(names
    .filter(name => Object.prototype.hasOwnProperty.call(record, name) &&
      (record[name] === null || ["string", "number", "boolean"].includes(typeof record[name])))
    .map(name => [name, record[name]]));
  const used = new Set(data.logs.flatMap(log => log.entries.flatMap(e =>
    [e.name.trim(), e.exerciseId || e.id])));
  const mappings = Object.entries(data.ui.reviewMappings || {}).flatMap(([name, mapping]) => {
    if (!used.has(name)) return [];
    if (!mapping || typeof mapping !== "object" || Array.isArray(mapping)) return [];
    return [[name, Object.fromEntries(["primary", "secondary"].filter(role => Array.isArray(mapping[role]))
      .map(role => [role, mapping[role].filter(id => typeof id === "string")]))]];
  });
  const muscles = new Set(mappings.flatMap(([, roles]) => Object.values(roles).flat()));
  const snapshot = {
    format: "form-atlas-training/2",
    grants: Object.fromEntries(["weight","measure","meal","mealPhotos","progressPhotos",...(flags?.plans===true?["plans"]:[])]
      .map(key => [key, flags?.[key] === true])),
    ...(flags?.plans === true ? {plans: data.plans || []} : {}),
    logs: data.logs.map(log => ({
      ...(flags?.plans === true && log.planSession ? {id:log.id} : {}),
      ...fields(log, ["date", "startAt", "openedAt"]),
      durationMin: Number.isInteger(log.durationMin) && log.durationMin > 0 &&
        log.durationMin <= DURATION_CAP_MIN ? log.durationMin : null,
      durationCapped: log.durationCapped === true,
      entries: log.entries.map(entry => ({
        ...fields(entry, ["basis","variant","mode","name", "part", "unit", "equipmentId", "exerciseId", ...(log.planSession?[]:["id"])]),
        sets: entry.sets.map(set => ({
          ...fields(set, ["seconds","afterRestIncluded","skipped", "rir", "afterRestReps"]),
          done: setDone(set),
          weight: setWeight(set),
          reps: setReps(set),
          ...(set.actual?.afterRestReps == null ? {} : {
            actual: fields(set.actual, ["afterRestReps"])
          })
        }))
      }))
    })),
    ui: {
      reviewMappings: Object.fromEntries(mappings),
      reviewCustomMuscles: Object.fromEntries(Object.entries(data.ui.reviewCustomMuscles || {})
        .filter(([id, name]) => muscles.has(id) && typeof name === "string"))
    }
  };
  if (flags && ["weight","measure","meal","mealPhotos","progressPhotos"].some(key => flags[key] === true)) {
    snapshot.health = (data.health || []).filter(record =>
      record.kind === "meal" ? flags.meal === true || flags.mealPhotos === true :
      record.kind === "progress" ? flags.progressPhotos === true : flags[record.kind] === true)
      .map(record => {
        if (record.kind === "progress") {
          const {note, ...photo} = record;
          return photo;
        }
        if (record.kind !== "meal") return record;
        const {note,photos,...entry} = record;
        return {...entry, ...(flags.meal && note ? {note} : {}), photos:flags.mealPhotos ? photos : []};
      });
  }
  return snapshot;
}

function readHealthSyncFlags() {
  try { return JSON.parse(window.AndroidBridge?.healthSyncFlags?.() || "{}"); }
  catch (error) { return {}; }
}

function trainingSyncStatus() {
  try {
    return JSON.parse(window.AndroidBridge?.trainingSyncStatus?.() || "null");
  } catch (e) { return null; }
}

function syncTrainingHistory(force = true) {
  try {
    if (stateReadFailed) return false;
    const status = trainingSyncStatus();
    if (!status?.enabled) { lastTrainingProjection = null; return false; }
    const snapshot = projectTrainingSync(state, readHealthSyncFlags());
    const json = JSON.stringify(snapshot);
    if (!force && !["error","cleanup"].includes(status.phase) && json === lastTrainingProjection) return true;
    if (window.AndroidBridge.writeTrainingSync(json, force) !== true) return false;
    lastTrainingProjection = json;
    return true;
  } catch (e) { return false; }
}

function exportData(text = JSON.stringify(state, null, 2), name = backupFileName()) {
  const blob = new Blob([text], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function readRestorePoint() {
  try {
    if (hasNativeStore()) return AndroidBridge.loadRestorePoint?.() || "";
    return localStorage.getItem(RESTORE_POINT_KEY) || "";
  } catch (e) {
    return "";
  }
}

function applyImportedJSON(text) {
  try {
    const imported = readBackup(text);
    if (imported.health === undefined && state.health !== undefined) imported.health = state.health;
    recalcPRs(imported);
    if (!rawWrite(JSON.stringify(imported), true)) return false;
    state = imported;
    validatedHealth = state.health;
    stateReadFailed = false;
    autoBackup();
    syncTrainingHistory(false);
    return true;
  } catch (e) {
    return false;
  }
}

// ============================================================
// 训练记录
// ============================================================
function pad2(n) { return String(n).padStart(2, "0"); }

function fmtDateCN(ts) {
  const d = new Date(ts);
  return (d.getMonth() + 1) + "月" + d.getDate() + "日";
}
// "2026-11-25" → "11月25日"（不经过时区，避免跨时区偏移一天）
function fmtDateShort(dateStr) {
  if (!dateStr) return "";
  const p = String(dateStr).split("-");
  if (p.length < 3) return String(dateStr);
  return (parseInt(p[1], 10)) + "月" + (parseInt(p[2], 10)) + "日";
}
function fmtDateFull(ts) {
  const d = new Date(ts);
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}
function fmtClock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h > 0 ? pad2(h) + ":" : "") + pad2(m) + ":" + pad2(sec);
}
// 单组容量（重量 × 次数，原始值，未换算单位）
function setVolumeRaw(entry, set) {
  return setTotalReps(set) * setWeight(set);
}
// 单组容量折算 kg；「片」无法折算，返回 0（单独走 entryPlateVolume）
const DAY_SET_SOURCE = Symbol("daySetSource");
function setVolumeKg(entry, set) {
  const unit = (set[DAY_SET_SOURCE] || entry).unit;
  if (isPlateUnit(unit)) return 0;
  return toKg(setVolumeRaw(entry, set), unit);
}
// 一个动作的原始容量（该动作自己单位下的 重量×次数 之和）
function entryVolumeRaw(entry) {
  const done = (entry.sets || []).filter(setDone);
  return done.reduce((n, s) => n + setVolumeRaw(entry, s), 0);
}
function entryVolumeKg(entry) {
  return (entry.sets || []).filter(setDone).reduce((n, set) => n + setVolumeKg(entry, set), 0);
}
function entryPlateVolume(entry) {
  return (entry.sets || []).filter(set => setDone(set) && isPlateUnit((set[DAY_SET_SOURCE] || entry).unit))
    .reduce((n, set) => n + setVolumeRaw(entry, set), 0);
}
function logVolumeKg(log) {
  return log.entries.reduce((n, e) => n + entryVolumeKg(e), 0);
}
function logPlateVolume(log) {
  return log.entries.reduce((n, e) => n + entryPlateVolume(e), 0);
}
// 一个动作的总容量在界面上怎么显示：{ value, text }
function entryVolumeDisplay(entry) {
  if (entry.sets?.length && entry.sets.every(s=>s.seconds>0)) return {value:0,text:entry.sets.reduce((n,s)=>n+s.seconds,0)+" 秒"};
  const kg = entryVolumeKg(entry);
  const plate = entryPlateVolume(entry);
  const hasPlate = isPlateUnit(entry.unit) || (entry.sets || []).some(set => setDone(set) && isPlateUnit(set[DAY_SET_SOURCE]?.unit));
  if (hasPlate) {
    const text = Math.round(plate) + " 片次";
    return kg ? { value: null, text: fmtVolume(kg) + " + " + text } : { value: plate, text };
  }
  // 自重动作重量为 0，容量恒为 0，别显示「0 kg」
  if (!kg) return { value: 0, text: "自重" };
  return { value: kg, text: fmtVolume(kg) };
}
function logSetCount(log) {
  return log.entries.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0);
}
function logExerciseCount(log) {
  return log.entries.filter(e => e.sets.some(s => s.done)).length;
}
function fmtVolume(kg) {
  return kg >= 1000 ? (kg / 1000).toFixed(1) + " t" : Math.round(kg) + " kg";
}

// A38：trim 后同名 = 同一动作；exerciseId 只作为额外命中（改名/旧档）。
function exerciseNameKey(name) {
  return String(name == null ? "" : name).trim();
}
function historyLogTime(log) {
  return (log && (log.openedAt || log.startAt)) || 0;
}
// 只读当前训练日期之前，或同日已经发生的记录（不读同日未来）。
function historyLogAllowed(log, date) {
  if (!date) return true;
  const d = logDate(log);
  if (d < date) return true;
  if (d > date) return false;
  return historyLogTime(log) <= Date.now();
}
function logSortNewestFirst(a, b) {
  const da = logDate(a), db = logDate(b);
  if (da !== db) return da < db ? 1 : -1;
  return historyLogTime(b) - historyLogTime(a);
}

function matchesExercise(entry, exerciseId, name, part) {
  if (!entry) return false;
  const exercise = exerciseId ? findExercise(exerciseId) : null;
  if (entry.exerciseId && exerciseId && entry.exerciseId === exerciseId) return true;
  const targetName = exerciseNameKey(name || (exercise && exercise.name));
  return !!targetName && exerciseNameKey(entry.name) === targetName;
}

// 最近一次含该动作的有效记录条目（同单位；按训练日期/openedAt 新→旧读）。
// 用于「上次 12/11/9」、动作级回退与默认次数。
function lastEntryFor(exerciseId, name, part, date, unit) {
  const ex = exerciseId ? findExercise(exerciseId) : null;
  const targetUnit = unit || (ex && ex.unit) || null;
  const logs = (state.logs || []).slice().sort(logSortNewestFirst);
  for (const log of logs) {
    if (!historyLogAllowed(log, date)) continue;
    for (const e of log.entries || []) {
      if (!(e.sets || []).some(setDone)) continue;
      if (e.planItemId) continue;
      if (targetUnit && unitLabel(e.unit) !== unitLabel(targetUnit)) continue;
      if (matchesExercise(e, exerciseId, name, part)) return e;
    }
  }
  return null;
}

// 「上次 12 / 11 / 9」；没有历史返回空串
function lastRepsText(exerciseId, name) {
  const e = lastEntryFor(exerciseId, name);
  if (!e || !e.sets) return "";
  const done = e.sets.filter(setDone);
  if (!done.length) return "";
  return "上次 " + done.map(s => setTotalReps(s)).join(" / ");
}

function equipmentOptions(entry) {
  return Object.values(EQUIPMENT).filter(item => item.part === entry.part && item.exercise === entry.name);
}

function setRecordedEquipment(logId, entryId, equipmentId) {
  const log = findLog(logId);
  const entry = log && (log.entries || []).find(item => item.id === entryId);
  if (!entry || entry.planItemId || (equipmentId !== null && !equipmentOptions(entry).some(item => item.id === equipmentId))) return false;
  const previous = entry.equipmentId || null;
  entry.equipmentId = equipmentId;
  recalcPRs();                       // D1：改归属后 PR 按新的同机同单位口径重算
  if (!saveState()) {
    entry.equipmentId = previous;
    recalcPRs();
    return false;
  }
  return true;
}

// 按原始训练场次读取，避免把同日其他器械或未标记器械的组混进来。
function equipmentHistory(entry, equipmentId) {
  if (!equipmentId) return [];
  return (state.logs || []).flatMap(log => (log.entries || [])
    .filter(item => item.equipmentId === equipmentId &&
      matchesExercise(item, entry.exerciseId || entry.id, entry.name, entry.part) &&
      (item.sets || []).some(setDone))
    .map(item => ({ log, entry: item })))
    .sort((a, b) => logDate(b.log).localeCompare(logDate(a.log)) ||
      (b.log.openedAt || b.log.startAt || 0) - (a.log.openedAt || a.log.startAt || 0));
}

function lastEquipmentEntry(entry, equipmentId, date) {
  const match = equipmentHistory(entry, equipmentId).find(item =>
    (!item.entry.planItemId || (!item.entry.basis && !item.entry.variant && item.entry.mode === "load")) && unitLabel(item.entry.unit) === unitLabel(entry.unit) && historyLogAllowed(item.log, date));
  return match ? match.entry : null;
}

// X01：当前有指定器械时先读同机同单位；没同机记录则回退到动作级同单位（不冒充同机）。
function referenceHistoryFor(entry, date, equipmentId) {
  const eq = equipmentId === undefined ? entry.equipmentId : equipmentId;
  if (eq) {
    const same = lastEquipmentEntry(entry, eq, date);
    if (same) return { entry: same, sameMachine: true };
  }
  const any = lastEntryFor(entry.exerciseId || entry.id, entry.name, entry.part, date, entry.unit);
  return { entry: any || null, sameMachine: false };
}

function referenceSet(set, index) {
  return {
    setNo: index + 1,
    weight: set ? setWeight(set) : 0,
    reps: set ? setReps(set) : 0,
    rir: set?.rir == null ? null : Number(set.rir),
    done: false,
    skipped: false
  };
}

// 由历史生成一次训练的动作条目：组数与每组的重量/次数都取「上次」，没历史则 3 组空白
function entryFromHistory(ex, date) {
  const equipment = equipmentOptions(ex);
  const equipmentId = equipment.length === 1 ? equipment[0].id : null;
  const prev = referenceHistoryFor({ ...ex, equipmentId }, date, equipmentId).entry;
  const sets = [];
  if (prev && prev.sets && prev.sets.length) {
    prev.sets.filter(setDone).forEach((ps, i) => { sets.push(referenceSet(ps, i)); });
  } else {
    for (let i = 0; i < DEFAULT_SET_COUNT; i++) {
      sets.push({ setNo: i + 1, weight: 0, reps: 0, rir: null, done: false, skipped: false });
    }
  }
  const entry = { id: uid(), exerciseId: ex.id, name: ex.name, part: ex.part, unit: ex.unit || "kg", sets };
  if (equipment.length) entry.equipmentId = equipmentId;
  return entry;
}

function appendEquipmentDraftEntry(draft, entry, equipmentId) {
  const index = draft.activeIds.indexOf(entry.id);
  if (index < 0 || !equipmentOptions(entry).some(machine => machine.id === equipmentId)) return null;
  const newEntry = {
    ...entry,
    id: uid(),
    equipmentId,
    sets: []
  };
  const previous = referenceHistoryFor(newEntry, draft.date, equipmentId).entry;
  newEntry.sets = [referenceSet((previous?.sets || []).filter(setDone)[0], 0)];
  let after = index + 1;
  while (after < draft.activeIds.length && draft.entries.some(item =>
    item.id === draft.activeIds[after] && matchesExercise(item, entry.exerciseId, entry.name, entry.part))) after++;
  draft.entries.push(newEntry);
  draft.activeIds.splice(after, 0, newEntry.id);
  return newEntry;
}

// ---------- 组数增删（组数由每次训练现场决定，不固定） ----------
const DEFAULT_SET_COUNT = 3;      // 仅用于「完全没历史」时的初始空白组数

// 在条目末尾加一组：重量取本次最后一个填过的重量，次数优先取上次同位置，否则沿用本次最后一组
function addSetToEntry(entry) {
  if (!entry || !Array.isArray(entry.sets)) return null;
  const sets = entry.sets;
  const last = sets[sets.length - 1];
  const idx = sets.length;

  // 重量：从后往前找第一个填过的重量（只做过第 1 组时也拿得到 40，不会是 0）
  let weight = 0;
  for (let i = sets.length - 1; i >= 0; i--) {
    const w = setWeight(sets[i]);
    if (w > 0) { weight = w; break; }
  }

  // 次数：优先「上次同位置」，其次本次最后一个已完成的组，最后退到最后一组
  const date = state.draft && state.draft.date;
  const prev = referenceHistoryFor(entry, date, entry.equipmentId || null).entry;
  const prevDone = prev ? (prev.sets || []).filter(setDone) : [];
  const prevSet = prevDone[idx] || null;
  let reps = 0;
  if (prevSet && setDone(prevSet)) {
    reps = setTotalReps(prevSet);
  } else {
    for (let i = sets.length - 1; i >= 0; i--) {
      if (setDone(sets[i])) { reps = setTotalReps(sets[i]); break; }
    }
    if (!reps && last) reps = setTotalReps(last);
  }

  const rir = (prevSet && setDone(prevSet) && prevSet.rir !== null && prevSet.rir !== undefined)
    ? Number(prevSet.rir) : null;
  const set = { setNo: idx + 1, weight: weight, reps: reps, rir: rir, done: false, skipped: false };
  sets.push(set);
  return set;
}

// 删除某一组，至少保留一组；删完重排 setNo
function removeSetFromEntry(entry, si) {
  if (!entry || !Array.isArray(entry.sets)) return false;
  if (entry.sets.length <= 1) return false;
  if (si < 0 || si >= entry.sets.length) return false;
  entry.sets.splice(si, 1);
  entry.sets.forEach((s, i) => { s.setNo = i + 1; });
  return true;
}

// D-12：把刚删掉的一组按原索引插回（深拷贝，避免和旧引用共享）；组号重排。
function restoreSetToEntry(entry, si, set) {
  if (!entry || !Array.isArray(entry.sets) || !set || typeof set !== "object") return false;
  let idx = Number.isFinite(si) ? Math.trunc(si) : entry.sets.length;
  idx = Math.max(0, Math.min(entry.sets.length, idx));
  entry.sets.splice(idx, 0, JSON.parse(JSON.stringify(set)));
  entry.sets.forEach((s, i) => { s.setNo = i + 1; });
  return true;
}

// ---------- 本次训练：激活 / 取消 / 排序（只动草稿，不动动作库） ----------
// activeIds 记录「已激活」的动作，顺序就是双击激活的顺序，也是训练顺序
function draftCompletedSets(draft) {
  if (draft.plan) return draft.plan.items.flatMap(i=>i.sets).filter(planConfirmed).length;
  const active = activeIdSet(draft);
  return draft.entries.reduce((total, entry) =>
    total + ((!draft.activeIds || active[entry.id]) ? entry.sets.filter(setDone).length : 0), 0);
}

function activeIdSet(draft) {
  const set = {};
  (draft && draft.activeIds || []).forEach(id => { set[id] = true; });
  return set;
}
function isDraftActive(draft, id) {
  return !!(draft && Array.isArray(draft.activeIds) && draft.activeIds.indexOf(id) >= 0);
}

// 双击激活：追加到已激活末尾；首次激活时开始计时
function activateDraftEntry(draft, id) {
  if (!draft || !draft.entries) return false;
  if (!draft.entries.some(e => e.id === id)) return false;
  if (!Array.isArray(draft.activeIds)) draft.activeIds = [];
  if (draft.activeIds.indexOf(id) >= 0) return false;
  draft.activeIds.push(id);
  if (!draft.openedAt) draft.openedAt = Date.now();
  return true;
}

// 取消激活（左滑移除 / 激活错了退回）：动作回到下面的候选池，顺序不变
function deactivateDraftEntry(draft, id) {
  if (!draft || !Array.isArray(draft.activeIds)) return false;
  const i = draft.activeIds.indexOf(id);
  if (i < 0) return false;
  draft.activeIds.splice(i, 1);
  // X03：全部退回且尚没有任何已确认组 → 回到未开始，计时清零。
  const anyConfirmed = (draft.entries || []).some(en => (en.sets || []).some(setDone));
  if (!draft.activeIds.length && !anyConfirmed) draft.openedAt = null;
  return true;
}

// 按 id 数组重排已激活动作（拖拽组件回调用的是 data-id 顺序）
function reorderActiveEntries(draft, orderedIds) {
  if (!draft || !Array.isArray(draft.activeIds)) return false;
  const known = activeIdSet(draft);
  const next = [];
  orderedIds.forEach(id => { if (known[id] && next.indexOf(id) < 0) next.push(id); });
  draft.activeIds.forEach(id => { if (next.indexOf(id) < 0) next.push(id); });
  if (next.length !== draft.activeIds.length) return false;
  draft.activeIds = next;
  return true;
}

// ---------- 单位（改动全局生效：动作库 + 全部历史记录 + 进行中的草稿） ----------
// 只换标签、不换算数值（与 v1.3 起的约定一致）；返回受影响的记录条数
function entriesOfExercise(exerciseId, name) {
  const out = [];
  (state.logs || []).forEach(log => {
    (log.entries || []).forEach(en => {
      if (matchesExercise(en, exerciseId, name)) out.push(en);
    });
  });
  return out;
}
function countEntriesOfExercise(exerciseId, name) {
  return entriesOfExercise(exerciseId, name).filter(e=>!e.planItemId).length;
}
function setExerciseUnit(exerciseId, unit, name) {
  if (UNITS.indexOf(unit) < 0) return 0;
  const snapshot = JSON.stringify(state);
  const ex = findExercise(exerciseId);
  if (ex) ex.unit = unit;
  let touched = 0;
  const affectedLogs = [];
  (state.logs || []).forEach(log => {
    let hit = false;
    (log.entries || []).forEach(en => {
      const same = matchesExercise(en, exerciseId, name);
      if (same && !en.planItemId) { en.unit = unit; touched++; hit = true; }
    });
    if (hit) affectedLogs.push(log);
  });
  // 单位变了，容量口径也跟着变，summary 里的容量必须重算（否则片/ kg 会错位）
  affectedLogs.forEach(log => {
    log.summary = log.summary || {};
    log.summary.volumeKg = Math.round(logVolumeKg(log));
    log.summary.plateVolume = Math.round(logPlateVolume(log));
    log.summary.plateSets = (log.entries || []).reduce((n, e) =>
      n + (isPlateUnit(e.unit) ? (e.sets || []).filter(setDone).length : 0), 0);
  });
  if (state.draft) {
    (state.draft.entries || []).forEach(en => {
      const same = matchesExercise(en, exerciseId, name);
      if (same) en.unit = unit;
    });
  }
  recalcPRs();                         // 比较口径是 kg，单位变了 PR 标记跟着重算
  if (!saveState()) {
    state = JSON.parse(snapshot);      // 写失败回滚内存，不显示“已改为”
    return -1;
  }
  return touched;
}

// ---------- 时长 ----------
function fmtDuration(min) {
  const m = Math.max(0, Math.round(min || 0));
  if (!m) return "—";
  if (m < 60) return m + " 分钟";
  const h = Math.floor(m / 60), r = m % 60;
  return h + " 小时" + (r ? " " + r + " 分" : "");
}
// 复制文本里的短格式：52min / 1h12m
function fmtDurationShort(min) {
  const m = Math.max(0, Math.round(min || 0));
  if (!m) return "";
  if (m < 60) return m + "min";
  return Math.floor(m / 60) + "h" + (m % 60 ? pad2(m % 60) + "m" : "");
}

// 由「训练日的部位集合」生成草稿；date 可指定补录日期（默认今天）
// openedAt 是「真的开始练」的时刻（算时长用），与 date 无关——补录时日期可以是过去
function createDraft(parts, date) {
  const entries = [];
  const d = date || fmtDateFull(Date.now());
  parts.forEach(part => {
    exercisesOfPart(part).forEach(ex => {
      entries.push(entryFromHistory(ex, d));
    });
  });
  return {
    id: uid(),
    date: d,
    startedAt: new Date(d + "T12:00:00").getTime(),
    openedAt: null,          // 首次双击激活才开始计时
    parts: parts.slice(),
    entries,
    activeIds: []            // 已激活的动作（顺序 = 双击激活的顺序）
  };
}

// 训练时长的上限：草稿可能跨天挂着，未封顶会算出几十小时
const DURATION_CAP_MIN = 300;

// 草稿 → 正式记录（丢弃完全没做的动作）
function finalizeDraft(draft) {
  // 记录里的动作顺序 = 激活顺序（双击顺序 / 拖拽重排后的顺序），不是动作库顺序
  const picked = Array.isArray(draft.activeIds)
    ? draft.activeIds.map(id => draft.entries.find(e => e.id === id)).filter(Boolean)
    : draft.entries.slice();                        // 旧草稿没有 activeIds：全部按库顺序
  const entries = picked
    .map(e => Object.assign({}, e, { sets: e.sets.filter(s => s.done || s.skipped) }))
    .filter(e => e.sets.some(s => s.done));
  if (!entries.length) return null;
  // 部位自检：标题只保留「实际有记录」的部位，练前选了但没练的不显示
  const usedParts = [];
  entries.forEach(e => {
    let p = e.part;
    if (!p) { const ex = findExercise(e.exerciseId); p = ex ? ex.part : ""; }
    if (p && usedParts.indexOf(p) < 0) usedParts.push(p);
  });
  const parts = (draft.parts || []).filter(p => usedParts.indexOf(p) >= 0);
  usedParts.forEach(p => { if (parts.indexOf(p) < 0) parts.push(p); });
  const endAt = Date.now();
  const opened = draft.openedAt || draft.startedAt;
  let durationMin = draft.backfill ? draft.durationMin ?? null :
    Math.max(1, Math.round((endAt - opened) / 60000));
  const capped = durationMin !== null && durationMin > DURATION_CAP_MIN;
  if (capped) durationMin = DURATION_CAP_MIN;
  const log = {
    id: uid(),
    date: draft.date || fmtDateFull(draft.startedAt),
    startAt: draft.startedAt,
    openedAt: opened,
    endAt: endAt,
    durationMin: durationMin,
    durationCapped: capped,
    parts: parts,
    entries
  };
  log.summary = {
    sets: logSetCount(log),
    exercises: entries.length,
    volumeKg: Math.round(logVolumeKg(log)),
    plateVolume: Math.round(logPlateVolume(log)),
    plateSets: entries.reduce((n, e) => n + (isPlateUnit(e.unit) ? e.sets.filter(setDone).length : 0), 0)
  };
  return log;
}

// 本周统计（周一为一周起点）
function weekStartTs() {
  const d = new Date();
  const day = (d.getDay() + 6) % 7;
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - day);
  return d.getTime();
}
function weekStats() {
  const ws = weekStartTs();
  const list = (state.logs || []).filter(l => l.startAt >= ws);
  let sets = 0, kg = 0, plate = 0, plateSets = 0;
  list.forEach(l => {
    const logEntries = l.entries || [];
    if (l.summary && typeof l.summary.plateVolume === "number") {
      sets += l.summary.sets || 0;
      kg += l.summary.volumeKg || 0;
      plate += l.summary.plateVolume;
      plateSets += l.summary.plateSets || 0;
      return;
    }
    logEntries.forEach(en => {
      const done = (en.sets || []).filter(setDone);
      sets += done.length;
      if (isPlateUnit(en.unit)) { plate += entryPlateVolume(en); plateSets += done.length; }
      else kg += entryVolumeKg(en);
    });
  });
  return { count: list.length, sets: sets, volumeKg: kg, plateVolume: plate, plateSets: plateSets };
}

function findLog(id) {
  return (state.logs || []).find(l => l.id === id);
}

function deleteLogs(matches) {
  const original = state.logs;
  const oldPlans = state.plans;
  const remaining = original.filter(log => !matches(log));
  if (remaining.length === original.length) return 0;
  state.plans = (oldPlans || []).filter(p => !p.formal || remaining.some(l => l.id === p.id));
  state.logs = JSON.parse(JSON.stringify(remaining));
  recalcPRs();
  if (!saveState()) {
    state.plans = oldPlans;
    state.logs = original;
    return 0;
  }
  return original.length - remaining.length;
}

function deleteLog(id) {
  return deleteLogs(log => log.id === id);
}
// 删除某一天的全部记录（记录页按天归并后，删除也以天为单位）
function deleteLogsByDate(date) {
  return deleteLogs(log => logDate(log) === date);
}

// ---------- 按天归并：记录页、复制文本、动作历史都以「一天」为单位 ----------
function logDate(l) { return l.date || fmtDateFull(l.startAt); }

// logs → [{ date, logs:[该日全部记录] }]，日期新→旧
function groupLogsByDate(logs) {
  const map = {}, order = [];
  (logs || []).forEach(l => {
    const d = logDate(l);
    if (!map[d]) { map[d] = []; order.push(d); }
    map[d].push(l);
  });
  order.sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  return order.map(d => ({ date: d, logs: map[d] }));
}

// 一天里多次训练的同名动作合并成一个条目，组按训练先后拼接
function mergeDayEntries(dayLogs) {
  const map = new Map();
  // 先按时间正序，保证「先做的组在前」
  // 用 openedAt（真实开始时刻）：startAt 对补录固定在当天 12:00，同日多次会撞时间
  (dayLogs || []).slice().sort((a, b) =>
    (a.openedAt || a.startAt || 0) - (b.openedAt || b.startAt || 0)
  ).forEach(log => {
    (log.entries || []).forEach(en => {
      const done = (en.sets || []).filter(setDone);
      if (!done.length) return;
      const key = exerciseNameKey(en.name) || en.exerciseId || "";
      const source = { equipmentId: en.equipmentId || null, unit: unitLabel(en.unit), basis:en.basis,variant:en.variant,mode:en.mode };
      if (!map.has(key)) {
        map.set(key, {
          id: key, exerciseId: en.exerciseId, name: en.name, part: en.part,
          unit: source.unit, sets: []
        });
      }
      // 派生快照，保留原始组和 PR 标记，且不改变场次的持久化结构。
      const merged = map.get(key);
      done.forEach(set => merged.sets.push({ ...set, [DAY_SET_SOURCE]: source }));
    });
  });
  return [...map.values()];
}

// 只归并相邻的同机同单位组，保留同日换机再回到原机的先后顺序。
function dayEntrySetGroups(entry) {
  const groups = [];
  entry.sets.forEach(set => {
    const { equipmentId, unit, basis, variant, mode } = set[DAY_SET_SOURCE];
    let group = groups[groups.length - 1];
    if (!group || group.equipmentId !== equipmentId || group.unit !== unit || group.basis!==basis || group.variant!==variant || group.mode!==mode) {
      group = { equipmentId, unit, ...(mode?{basis,variant,mode}:{}), sets: [] };
      groups.push(group);
    }
    group.sets.push(set);
  });
  return groups;
}

// 一天的整体统计
function dayStats(dayLogs) {
  const exercises = new Set();
  let sets = 0, dur = 0, hasDur = false;
  (dayLogs || []).forEach(l => {
    (l.entries || []).forEach(en => {
      const done = (en.sets || []).filter(setDone);
      if (done.length) { sets += done.length; exercises.add(exerciseNameKey(en.name) || en.exerciseId || ""); }
    });
    if (l.durationMin) { dur += l.durationMin; hasDur = true; }
  });
  return {
    times: (dayLogs || []).length,
    sets: sets,
    exercises: exercises.size,
    durationMin: hasDur ? dur : 0
  };
}

function dayParts(dayLogs) {
  const out = [];
  (dayLogs || []).forEach(l => (l.parts || []).forEach(p => { if (out.indexOf(p) < 0) out.push(p); }));
  return out;
}

// 某动作按天归并的历史（新→旧）：[{ date, entry }]
function exerciseHistoryDays(exerciseId, name) {
  const out = [];
  groupLogsByDate(state.logs || []).forEach(g => {
    const merged = mergeDayEntries(g.logs).find(e => matchesExercise(e, exerciseId, name));
    if (merged) out.push({ date: g.date, entry: merged });
  });
  return out;
}

// ---------- 动作容量统计 ----------
// 历史最大值与趋势共用可比口径：重量折 kg，片次按器械分开，自重单列次数。
function exerciseVolumeGroups(exerciseId, name, limit = 8) {
  const groups = new Map();
  (state.logs || []).slice().sort(logSortNewestFirst).forEach(log => {
    (log.entries || []).slice().reverse().forEach(entry => {
      if (!matchesExercise(entry, exerciseId, name)) return;
      const done = (entry.sets || []).filter(setDone);
      if (!done.length) return;
      const volume = entryVolumeDisplay(entry);
      const kind = entry.mode==="time" ? "seconds" : !volume.value ? "reps" : (isPlateUnit(entry.unit) ? "plates" : "weight");
      const equipmentId = kind === "plates" || entry.planItemId ? entry.equipmentId || null : null;
      const key = JSON.stringify([kind, equipmentId,entry.basis||"",entry.variant||"",entry.planItemId?entry.unit:""]);
      if (!groups.has(key)) groups.set(key, { kind, equipmentId, best: null, series: [] });
      const group = groups.get(key);
      const value = kind==="seconds" ? done.reduce((sum,s)=>sum+s.seconds,0) : kind === "reps" ? done.reduce((sum, set) => sum + setTotalReps(set), 0) : volume.value;
      const maxWeight = done.reduce((max, set) => Math.max(max, setWeight(set)), 0);
      const point = {
        value, volumeText: kind === "reps" ? value + " 次" : volume.text,
        weightText: kind==="seconds"?"计时":maxWeight > 0 ? fmtWeight(maxWeight) + unitLabel(entry.unit) : "自重",
        date: logDate(log)
      };
      if (group.series.length < limit) group.series.unshift(point);
      if (!group.best || (kind !== "reps" && value > group.best.value + 0.001)) {
        group.best = { ...point, entry, logId: log.id, setsText: done.map(set => {
          if(set.seconds) return set.seconds+" 秒";
          const weight = setWeight(set);
          return (weight > 0 ? fmtWeight(weight) + unitLabel(entry.unit) + "×" : "") + setTotalReps(set);
        }).join(" / ") };
      }
    });
  });
  return [...groups.values()];
}

// 旧调用返回单个可比组，动作详情通过 exerciseVolumeGroups 查看全部组。
function preferredExerciseVolumeGroup(exerciseId, groups) {
  const kind = isPlateUnit(findExercise(exerciseId)?.unit) ? "plates" : "weight";
  return groups.find(group => group.kind === kind) || groups.find(group => group.kind !== "reps") || groups[0];
}

function exerciseMaxVolume(exerciseId, name) {
  const group = preferredExerciseVolumeGroup(exerciseId, exerciseVolumeGroups(exerciseId, name));
  if (!group) return null;
  const isBodyweight = group.kind === "reps";
  return { ...group.best, isBodyweight, volumeKg: isBodyweight || group.kind==="seconds" ? 0 : group.best.value,
    volumeText: isBodyweight ? "自重" : group.best.volumeText,
    volumeUnit: group.kind==="seconds"?"秒":isBodyweight ? "自重" : (group.kind === "plates" ? "片次" : "kg") };
}

function exerciseVolumeSeries(exerciseId, name, limit) {
  const group = preferredExerciseVolumeGroup(exerciseId, exerciseVolumeGroups(exerciseId, name, limit || 8));
  if (!group) return [];
  const volumeUnit = group.kind==="seconds"?"秒":group.kind === "plates" ? "片次" : "kg";
  return group.series.map(point => ({ ...point, volumeKg: group.kind==="seconds"?0:point.value, volumeUnit }));
}

// ---------- 候选池排序：上一次练过的动作排前面（v4.6） ----------
// 依据该动作最近一次出现在记录里的那天：越近越靠前；
// 同一天/同一次训练里的动作按当时的动作库顺序（双击顺序由用户自己定，这里只排「顺序」）
function poolItemsOf(draft) {
  const active = activeIdSet(draft);
  const last = {};
  (state.logs || []).slice()
    .sort((a, b) => {
      const da = logDate(a), db = logDate(b);
      if (da !== db) return da < db ? 1 : -1;
      return (b.openedAt || b.startAt || 0) - (a.openedAt || a.startAt || 0);
    })
    .forEach(log => {
      const ts = parseDateStr(logDate(log)).getTime();
      (log.entries || []).forEach((en, idx) => {
        if (!(en.sets || []).some(setDone)) return;
        const key = exerciseNameKey(en.name) || en.exerciseId || "";
        if (!last[key]) last[key] = { ts: ts, idx: idx };
      });
    });

  const items = [];
  (draft.entries || []).forEach((entry, ei) => {
    if (active[entry.id]) return;
    const info = last[exerciseNameKey(entry.name) || entry.exerciseId || ""];
    items.push({ entry: entry, ei: ei, trained: !!info, ts: info ? info.ts : 0, idx: info ? info.idx : 0 });
  });
  items.sort((a, b) => {
    if (a.trained !== b.trained) return a.trained ? -1 : 1;
    if (a.ts !== b.ts) return b.ts - a.ts;
    if (a.trained && a.idx !== b.idx) return a.idx - b.idx;   // 同一次训练里按当时的训练顺序（记录里靠前的在前）
    return a.ei - b.ei;                 // 没练过的按动作库顺序
  });
  return items;
}

// ---------- 训练中的本次汇总（只算已激活的动作） ----------
function draftTotals(draft) {
  let sets = 0, kg = 0, plate = 0, plateSets = 0;
  const active = activeIdSet(draft);
  ((draft && draft.entries) || []).forEach(en => {
    if (draft.activeIds && !active[en.id]) return;
    const done = (en.sets || []).filter(setDone);
    if (!done.length) return;
    sets += done.length;
    if (isPlateUnit(en.unit)) { plate += entryPlateVolume(en); plateSets += done.length; }
    else kg += entryVolumeKg(en);
  });
  return { sets: sets, volumeKg: kg, plateVolume: plate, plateSets: plateSets };
}

// 训练页顶部一行：「已记 4 组 · 1.2 t」
function draftSummaryText(draft) {
  const t = draftTotals(draft);
  if (!t.sets) return "";
  let vol = "";
  if (t.volumeKg > 0.001) vol = fmtVolume(t.volumeKg);
  if (t.plateSets > 0) vol += (vol ? " + " : "") + Math.round(t.plateVolume) + " 片次";
  return "已记 " + t.sets + " 组" + (vol ? " · " + vol : "");
}

// ---------- 日期工具（日历 / 统计用） ----------
function parseDateStr(s) {
  const p = String(s || "").split("-").map(Number);
  if (p.length < 3 || !p[0]) return new Date();
  return new Date(p[0], (p[1] || 1) - 1, p[2] || 1, 12, 0, 0);
}
function dateStrOf(d) {
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}
function dayGap(a, b) {                    // b - a 的整天数（中午取点，避开夏令时）
  return Math.round((parseDateStr(b).getTime() - parseDateStr(a).getTime()) / 86400000);
}
function weekMondayOf(d) {                 // 该日期所在周的周一（周一为一周起点）
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

// 某月的日历网格（周日起始，长度是 7 的倍数，null 为占位）：「YYYY-MM-DD」数组
function monthCells(year, month, mondayFirst = false) {         // month: 1-12
  const first = new Date(year, month - 1, 1, 12);
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells = [];
  const leading = mondayFirst ? (first.getDay() + 6) % 7 : first.getDay();
  for (let i = 0; i < leading; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(dateStrOf(new Date(year, month - 1, d, 12)));
  while (cells.length % 7) cells.push(null);
  return cells;
}

// ---------- 统计视图（纯事实，不给建议） ----------
function statsOverview() {
  const logs = state.logs || [];
  const days = groupLogsByDate(logs);

  let totalSets = 0, kg = 0, plate = 0, plateSets = 0;
  const partMap = {}, exMap = {};
  logs.forEach(l => {
    const date = logDate(l);
    (l.entries || []).forEach(en => {
      const done = (en.sets || []).filter(setDone);
      if (!done.length) return;
      totalSets += done.length;
      const isPlate = isPlateUnit(en.unit);
      const kv = isPlate ? 0 : entryVolumeKg(en);
      const pv = isPlate ? entryPlateVolume(en) : 0;
      kg += kv; plate += pv;
      if (isPlate) plateSets += done.length;
      const part = en.part || "其他";
      if (!partMap[part]) partMap[part] = { part: part, sets: 0, kg: 0, plate: 0 };
      partMap[part].sets += done.length; partMap[part].kg += kv; partMap[part].plate += pv;
      const key = exerciseNameKey(en.name) || en.exerciseId || "";
      if (!exMap[key]) exMap[key] = { name: en.name, part: part, sets: 0, dayMap: {} };
      exMap[key].sets += done.length;
      exMap[key].dayMap[date] = 1;
    });
  });

  const byPart = Object.keys(partMap).map(k => partMap[k]).sort((a, b) => b.sets - a.sets);
  const topExercises = Object.keys(exMap).map(k => {
    const e = exMap[k];
    return { name: e.name, part: e.part, sets: e.sets, days: Object.keys(e.dayMap).length };
  }).sort((a, b) => b.days - a.days || b.sets - a.sets).slice(0, 6);

  // 近 8 周（含本周）：每周训练次数 / 组数 / 容量
  const today = new Date();
  const thisMon = weekMondayOf(today);
  const weekly = [];
  for (let w = 7; w >= 0; w--) {
    const s = new Date(thisMon.getFullYear(), thisMon.getMonth(), thisMon.getDate() - w * 7, 12);
    const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7, 12);
    const sKey = dateStrOf(s), eKey = dateStrOf(e);
    let count = 0, sets = 0;
    logs.forEach(l => {
      const d = logDate(l);
      if (d < sKey || d >= eKey) return;
      count++;
      (l.entries || []).forEach(en => { sets += (en.sets || []).filter(setDone).length; });
    });
    weekly.push({ label: (s.getMonth() + 1) + "/" + s.getDate(), count: count, sets: sets, isThis: w === 0 });
  }

  // 近 6 个月（含本月）：训练天数 / 组数
  const monthly = [];
  for (let m = 5; m >= 0; m--) {
    const d = new Date(today.getFullYear(), today.getMonth() - m, 1, 12);
    const ym = d.getFullYear() + "-" + pad2(d.getMonth() + 1);
    let dayCount = 0, sets = 0;
    days.forEach(g => {
      if (g.date.slice(0, 7) !== ym) return;
      dayCount++;
      g.logs.forEach(l => (l.entries || []).forEach(en => { sets += (en.sets || []).filter(setDone).length; }));
    });
    monthly.push({ ym: ym, label: (d.getMonth() + 1) + "月", days: dayCount, sets: sets });
  }

  // 单日最高容量
  let bestDay = null;
  days.forEach(g => {
    let v = 0;
    g.logs.forEach(l => (l.entries || []).forEach(en => { v += entryVolumeKg(en); }));
    if (v > 0 && (!bestDay || v > bestDay.volumeKg + 0.001)) bestDay = { date: g.date, volumeKg: v };
  });

  // 连续训练：最长纪录 + 当前（截至今天，或截至昨天连续）
  const dateKeys = days.map(g => g.date).sort();
  let bestStreak = 0, run = 0;
  for (let i = 0; i < dateKeys.length; i++) {
    if (i > 0 && dayGap(dateKeys[i - 1], dateKeys[i]) === 1) run++;
    else run = 1;
    if (run > bestStreak) bestStreak = run;
  }
  let streak = 0;
  if (dateKeys.length) {
    const todayKey = dateStrOf(today);
    const lastKey = dateKeys[dateKeys.length - 1];
    if (dayGap(lastKey, todayKey) <= 1) {
      streak = 1;
      for (let i = dateKeys.length - 1; i > 0; i--) {
        if (dayGap(dateKeys[i - 1], dateKeys[i]) === 1) streak++;
        else break;
      }
    }
  }

  return {
    days: days.length, sessions: logs.length, totalSets: totalSets,
    volumeKg: kg, plateVolume: plate, plateSets: plateSets,
    byPart: byPart, topExercises: topExercises, weekly: weekly, monthly: monthly,
    bestDay: bestDay, bestStreak: bestStreak, streak: streak
  };
}

// ---------- 复制到剪贴板 ----------
// 中文按 2 个字符宽计算，保证文本里列能对齐
function displayWidth(s) {
  let w = 0;
  for (const ch of String(s)) w += /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 2 : 1;
  return w;
}
function padDisplay(s, width) {
  return String(s) + " ".repeat(Math.max(1, width - displayWidth(s)));
}

// 多条记录合成一段可读文本：按天归并，列宽按内容自动算（组多也不会错位）
function buildLogsText(logs) {
  if (!logs || !logs.length) return "";
  const header = ["动作", "组数", "重量", "次数", "RIR"];
  const machines = Object.values(EQUIPMENT);
  const sections = [];

  groupLogsByDate(logs).forEach(g => {
    const stats = dayStats(g.logs);
    const rows = mergeDayEntries(g.logs).flatMap(en => {
      const groups = dayEntrySetGroups(en);
      const hasEquipment = groups.some(group => group.equipmentId);
      return groups.map(({ equipmentId, unit, sets, basis, variant }) => {
        const machine = machines.find(item => item.id === equipmentId);
        const source = hasEquipment ? "（" + (machine?.name || equipmentId || "未记录") + "）" : "";
        const weights = sets.map(set => setWeight(set));
        const uniform = weights.every(weight => weight === weights[0]);
        const wTxt = sets.every(s=>s.seconds)?"计时":uniform && weights[0] === 0 ? "自重" :
          (uniform ? fmtWeight(weights[0]) : weights.map(fmtWeight).join("/")) + " " + unit;
        const hasRir = sets.some(set => set.rir != null);
        return [
          en.name + source + [variant,basis].filter(Boolean).map(v=>" · "+v).join(""),
          String(sets.length),
          wTxt,
          sets.map(set => set.seconds?set.seconds+"秒":setTotalReps(set)).join(" / "),
          hasRir ? sets.map(set => set.rir == null ? "-" : String(set.rir)).join(" / ") : ""
        ];
      });
    });
    sections.push({
      date: g.date,
      parts: dayParts(g.logs).join(" + ") || "—",
      durationMin: stats.durationMin,
      rows: rows
    });
  });

  // 每列取「表头 + 所有数据」的最大显示宽，最后一列不补空格
  const widths = header.map((h, i) => {
    let w = displayWidth(h);
    sections.forEach(sec => sec.rows.forEach(r => { w = Math.max(w, displayWidth(r[i])); }));
    return w;
  });
  const fmtRow = cells => cells.map((c, i) =>
    i === cells.length - 1 ? String(c) : padDisplay(c, widths[i] + 2)
  ).join("").replace(/[ \t]+$/, "");

  const lines = [fmtRow(header)];
  sections.forEach(sec => {
    lines.push("");
    const dur = sec.durationMin ? " · " + fmtDurationShort(sec.durationMin) : "";
    lines.push(sec.date + " · " + sec.parts + dur);
    sec.rows.forEach(r => lines.push(fmtRow(r)));
  });
  return lines.join("\n");
}

// 优先走原生剪贴板（WebView 里 navigator.clipboard 常被限制）
function copyTextToClipboard(text) {
  if (!text) return false;
  try {
    if (window.AndroidBridge && typeof AndroidBridge.copyText === "function") {
      AndroidBridge.copyText(text);
      return true;
    }
  } catch (e) {}
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {}
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    return true;
  } catch (e) { return false; }
}

// ---------- PR（v4.7 起整表重算） ----------
// 规则：同一动作，比它更早的记录里的「最大重量」或「最佳单组容量(重量×次数)」被超过，
// 这一组算 PR；同一动作首次出现的记录只做基线、不算 PR；自重（重量恒 0）不标 PR。
// 删除记录 / 改单位 / 导入后都调它把标记整表重算，避免残留。
// 顺序按「训练日期」(date) 从旧到新，不是按录入时间——补录的旧记录要落回历史位置。
function recalcPRs(target = state) {
  const logs = (target.logs || []).slice().sort((a, b) => {
    const da = logDate(a), db = logDate(b);
    if (da !== db) return da < db ? -1 : 1;
    return (a.openedAt || a.startAt || 0) - (b.openedAt || b.startAt || 0);
  });
  const best = new Map();
  logs.forEach(log => {
    let count = 0;
    const sessionBest = new Map();
    (log.entries || []).forEach(en => {
      // D1：PR 只比较同机 + 同单位。未标器械是单独的“空器械”类，kg/lbs 不互比。
      const identity = exerciseNameKey(en.name) || en.exerciseId || [en.part, en.name];
      const key = JSON.stringify([identity, en.equipmentId || null, unitLabel(en.unit), en.basis || "", en.variant || "", en.mode || "load"]);
      const b = best.get(key);
      (en.sets || []).forEach(s => {
        s.pr = false;
        s.prWeight = false;
        if (!setDone(s) || (en.planItemId && !en.equipmentId) || !b || b.maxKg <= 0) return;
        const w = toKg(setWeight(s), en.unit);
        const reps = setTotalReps(s);
        const prWeight = w > b.maxKg + 0.001;
        const prSet = (w * reps) > b.bestSet + 0.001;
        s.pr = prWeight || prSet;
        s.prWeight = prWeight;
        if (s.pr) count++;
      });
      const done = (en.sets || []).filter(setDone);
      if (!done.length || (en.planItemId && !en.equipmentId)) return;
      const maxima = sessionBest.get(key) || { maxKg: b?.maxKg || 0, bestSet: b?.bestSet || 0 };
      done.forEach(s => {
        const w = toKg(setWeight(s), en.unit);
        const v = w * setTotalReps(s);
        maxima.maxKg = Math.max(maxima.maxKg, w);
        maxima.bestSet = Math.max(maxima.bestSet, v);
      });
      sessionBest.set(key, maxima);
    });
    sessionBest.forEach((value, key) => best.set(key, value));
    if (!log.summary) log.summary = {};
    log.summary.pr = count;
  });
}

// ============================================================
// v3：不再有「容量对比 → 自动写回计划」。
// 计划只是当前档位（重量 + 次数区间），由用户自己判断何时加重。
// ============================================================

// ---------- 应用更新（检查 GitHub Releases / 应用内安装） ----------
// 版本比较："v4.8.0" / "4.7.1-alpha" 都取前三段数字比大小
function parseVersion(v) {
  return String(v == null ? "" : v).trim().replace(/^v/i, "").split(/[.\-+\s]/).slice(0, 3)
    .map(function (x) { return parseInt(x, 10) || 0; });
}
// 远端比当前新 → 1；相同 → 0；更旧 → -1
function compareVersions(remote, current) {
  const x = parseVersion(remote), y = parseVersion(current);
  for (let i = 0; i < 3; i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}
// 当前版本：安卓端读安装包版本（原生桥），网页预览/测试回退到 data.js 常量
function currentAppVersion() {
  try {
    if (typeof AndroidBridge !== "undefined" && AndroidBridge && AndroidBridge.appVersion) {
      const v = String(AndroidBridge.appVersion() || "").replace(/^v/i, "");
      if (v) return v;
    }
  } catch (e) {}
  return APP_VERSION;
}
// GitHub release JSON → 更新信息；没有 .apk 资源时 apkUrl 为空（只能打开发布页）
function updateInfoFromRelease(rel, current) {
  if (!rel || !rel.tag_name) return null;
  const version = String(rel.tag_name).replace(/^v/i, "");
  const apks = (rel.assets || []).filter(function (a) { return /\.apk$/i.test(a.name || ""); });
  const apk = apks[0] || null;
  return {
    version: version,
    current: current,
    newer: compareVersions(version, current) > 0,
    notes: String(rel.body || ""),
    apkUrl: apk ? String(apk.browser_download_url || "") : "",
    apkName: apk ? String(apk.name || "") : "",
    apkSize: apk ? (Number(apk.size) || 0) : 0,
    htmlUrl: String(rel.html_url || "")
  };
}
function releaseApiUrl() {
  return "https://api.github.com/repos/" + APP_REPO + "/releases/latest";
}
function fmtSizeText(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1048576) return (n / 1048576).toFixed(1) + " MB";
  return Math.max(1, Math.round(n / 1024)) + " KB";
}
