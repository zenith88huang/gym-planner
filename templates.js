// Training templates are immutable after a version has been saved.
const TEMPLATE_FORMAT = "form-atlas-template/1";
const TEMPLATE_FILE_LIMIT = 256 * 1024;
const TEMPLATE_ROLES = { work: "正式", warmup: "热身", posture: "体态" };
const TEMPLATE_MODES = { load: "负重计次", body: "自重计次", time: "计时" };
const TEMPLATE_TARGETS = {
  reps: ["次数", 10000, true], seconds: ["用时（秒）", 86400, true],
  rest: ["休息（秒）", 86400, true], weight: ["负荷", 100000, false], rir: ["余力 RIR", 100, false]
};
const TEMPLATE_TEXT = {
  exerciseId: ["动作引用", 80], part: ["部位", 32], equipment: ["设备", 100],
  variant: ["变式", 100], basis: ["重量口径", 100], scope: ["次数 / 用时口径", 100],
  cue: ["现场提示", 180], purpose: ["目的", 500], tips: ["动作要点", 500], exit: ["调整或退出条件", 500]
};

function validateTemplate(template) {
  function invalid(path, reason) { throw new Error(path + " · " + reason); }
  function object(value, path, keys) {
    if (!value || Object.getPrototypeOf(value) !== Object.prototype) invalid(path, "需要 JSON 对象");
    if (Object.keys(value).some(key => !keys.includes(key))) invalid(path, "包含未知字段");
  }
  function array(value, path, max) {
    if (!Array.isArray(value) || value.length > max) invalid(path, "需要数组，上限 " + max);
  }
  function text(value, path, max) {
    if (typeof value !== "string" || !value.trim() || value.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) {
      invalid(path, "需要有效文字，上限 " + max + " 字符");
    }
  }
  function id(value, path) {
    if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(value)) invalid(path, "标识格式无效");
  }
  function number(value, path, max, integer, min = 0) {
    if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      invalid(path, "数值无效");
    }
  }
  function boolean(value, path) {
    if (value !== undefined && typeof value !== "boolean") invalid(path, "需要布尔值");
  }
  function optionalText(value, path, max) { if (value !== undefined) text(value, path, max); }
  function target(value, path, max, integer) {
    if (!Array.isArray(value)) return number(value, path, max, integer);
    if (value.length !== 2 || value[0] > value[1]) invalid(path, "需要从小到大的两个区间端点");
    number(value[0], path, max, integer);
    number(value[1], path, max, integer);
  }

  object(template, "模板", ["format", "id", "version", "name", "purpose", "cue", "blocks"]);
  if (template.format !== TEMPLATE_FORMAT) invalid("模板", "不支持这个模板格式");
  id(template.id, "模板标识");
  number(template.version, "模板版本", Number.MAX_SAFE_INTEGER, true, 1);
  text(template.name, "模板名称", 100);
  optionalText(template.purpose, "模板目的", 500);
  optionalText(template.cue, "总提示", 180);
  array(template.blocks, "区块", 48);
  const blockIds = new Set();
  const itemIds = new Set();
  let groupCount = 0;
  template.blocks.forEach((block, blockIndex) => {
    const path = "区块 " + (blockIndex + 1);
    object(block, path, ["id", "name", "optional", "budgetSec", "condition", "items"]);
    id(block.id, path + " 标识");
    if (blockIds.has(block.id)) invalid(path, "区块标识重复");
    blockIds.add(block.id);
    text(block.name, path + " 名称", 100);
    boolean(block.optional, path + " 可选");
    optionalText(block.condition, path + " 条件", 500);
    if (block.budgetSec !== undefined) number(block.budgetSec, path + " 合计限时", 86400, true, 1);
    array(block.items, path + " 项目", 240);
    block.items.forEach((item, itemIndex) => {
      const at = path + " / 项目 " + (itemIndex + 1);
      object(item, at, ["id", "name", "enabled", "optional", "alternativeTo", "condition", "role", "mode", "unit", "sets", ...Object.keys(TEMPLATE_TEXT)]);
      id(item.id, at + " 标识");
      if (itemIds.has(item.id)) invalid(at, "计划项标识重复");
      itemIds.add(item.id);
      text(item.name, at + " 名称", 100);
      boolean(item.enabled, at + " 启用");
      boolean(item.optional, at + " 可选");
      optionalText(item.condition, at + " 条件", 500);
      if (typeof item.role !== "string" || !Object.hasOwn(TEMPLATE_ROLES, item.role)) invalid(at, "用途无效");
      if (typeof item.mode !== "string" || !Object.hasOwn(TEMPLATE_MODES, item.mode)) invalid(at, "计量类型无效");
      if (item.unit !== undefined && !["kg", "lbs", "片"].includes(item.unit)) invalid(at, "负荷单位无效");
      Object.entries(TEMPLATE_TEXT).forEach(([key, [label, max]]) => optionalText(item[key], at + " " + label, max));
      if (item.alternativeTo !== undefined) id(item.alternativeTo, at + " 替代项引用");
      if (item.sets === undefined) return;
      array(item.sets, at + " 组", 64);
      groupCount += item.sets.length;
      item.sets.forEach((set, index) => {
        const group = at + " / 第 " + (index + 1) + " 组";
        object(set, group, Object.keys(TEMPLATE_TARGETS));
        Object.entries(set).forEach(([key, value]) => {
          const [label, max, integer] = TEMPLATE_TARGETS[key];
          target(value, group + " " + label, max, integer);
        });
      });
    });
    const originals = new Set(block.items.filter(item => item.alternativeTo === undefined).map(item => item.id));
    block.items.forEach((item, index) => {
      if (item.alternativeTo !== undefined && !originals.has(item.alternativeTo)) {
        invalid(path + " / 项目 " + (index + 1), "替代必须指向同区块内的原项");
      }
    });
  });
  if (itemIds.size > 240 || groupCount > 1200) invalid("模板", "项目或组数超出上限");
  if (new Blob([JSON.stringify(template)]).size > TEMPLATE_FILE_LIMIT) invalid("模板", "超过 256 KiB");
  return template;
}

function parseTemplateFile(text) {
  if (typeof text !== "string" || text.length > TEMPLATE_FILE_LIMIT || new Blob([text]).size > TEMPLATE_FILE_LIMIT) {
    throw new Error("模板文件超过 256 KiB 或无法读取");
  }
  const json = text.replace(/^\uFEFF/, "");
  let template;
  try { template = JSON.parse(json); }
  catch (error) { throw new Error("文件不是有效的 JSON"); }
  // JSON.parse silently keeps the last value for a duplicate object key.
  // Having validated the syntax, scan strings and brackets to reject such files.
  const containers = [];
  const tokens = /"(?:[^"\\]|\\[\s\S])*"|[{}\[\]]/g;
  const colon = /\s*:/y;
  let match;
  while ((match = tokens.exec(json))) {
    const token = match[0];
    if (token === "{") containers.push(new Set());
    else if (token === "[") containers.push(null);
    else if (token === "}" || token === "]") containers.pop();
    else {
      colon.lastIndex = tokens.lastIndex;
      if (!colon.test(json)) continue;
      const keys = containers[containers.length - 1];
      const key = JSON.parse(token);
      if (keys.has(key)) throw new Error("模板文件含有重复字段");
      keys.add(key);
    }
  }
  return validateTemplate(template);
}

function templateCopy(template) { return JSON.parse(JSON.stringify(template)); }

function templateVersions(id) {
  return (state.templates || []).filter(template => template.id === id).sort((a, b) => b.version - a.version);
}

function persistTemplate(template, action) {
  const saved = templateCopy(template);
  const latest = templateVersions(saved.id)[0];
  if (action === "copy" || (action === "import" && latest)) {
    saved.id = uid();
    saved.version = 1;
  } else if (action === "update" && latest) {
    saved.version = latest.version + 1;
  }
  validateTemplate(saved);
  const previous = state.templates;
  state.templates = [saved, ...(previous || [])];
  if (!saveState()) {
    state.templates = previous;
    return null;
  }
  return saved;
}

function templateJSONExport(template) {
  const text = JSON.stringify(validateTemplate(template));
  const name = "修身策模板-" + template.id.replaceAll(":", "-") + "-v" + template.version + ".json";
  if (typeof window.AndroidBridge?.saveBackup === "function") AndroidBridge.saveBackup(text, name);
  else exportData(text, name);
}

function templateAction(key, label, attrs = "") {
  return '<button type="button" class="tpl-btn" data-tpl="' + key + '" ' + attrs + '>' + label + '</button>';
}

function templateField(key, label, value, attrs = "") {
  return '<label class="tpl-field"><span>' + esc(label) + '</span><input type="text" data-field="' + key +
    '" value="' + esc(value ?? "") + '" ' + attrs + '></label>';
}

function templateNote(key, label, value, max) {
  return '<label class="tpl-field tpl-span"><span>' + esc(label) + '</span><textarea rows="2" data-field="' + key +
    '" maxlength="' + max + '">' + esc(value ?? "") + '</textarea></label>';
}

function templateSelect(key, label, value, options) {
  return '<label class="tpl-field"><span>' + esc(label) + '</span><select data-field="' + key + '">' +
    options.map(([id, name]) => '<option value="' + esc(id) + '"' + (id === (value ?? "") ? ' selected' : '') +
      '>' + esc(name) + '</option>').join("") + '</select></label>';
}

function templateCheck(key, label, checked) {
  return '<label class="tpl-check"><input type="checkbox" data-field="' + key + '" ' + (checked ? 'checked' : '') +
    '><span>' + esc(label) + '</span></label>';
}

function templateExerciseOptions(emptyLabel) {
  return [["", emptyLabel], ...(state.exercises || []).map(ex => [ex.id, ex.name + " · " + ex.part])];
}

function templateTargetText(value) { return Array.isArray(value) ? value.join("–") : value ?? ""; }

function templateItemMeta(item, block) {
  const original = block.items.find(candidate => candidate.id === item.alternativeTo);
  return [TEMPLATE_ROLES[item.role], TEMPLATE_MODES[item.mode], item.unit, item.optional ? "可选" : "",
    item.enabled === false ? "未启用" : "", original ? "替代「" + original.name + "」" : "",
    item.sets?.length ? item.sets.length + " 组 / 轮" : "组数未定"].filter(Boolean).join(" · ");
}

function templatePlanText(value) {
  const text = Object.entries(value).filter(([, v]) => v !== undefined && v !== "").map(([name, v]) =>
    '<div><dt>' + esc(name) + '</dt><dd>' + esc(v) + '</dd></div>').join("");
  return text ? '<dl class="tpl-notes">' + text + '</dl>' : "";
}

function templateKnownExercise(item) {
  return item.exerciseId ? (state.exercises || []).find(ex => ex.id === item.exerciseId) : null;
}

function templateImportExercise(item) {
  const local = templateKnownExercise(item);
  return local && local.name.trim() === item.name.trim() && (!item.part || item.part === local.part) ? local : null;
}

function templatePreview(template, source, mappings) {
  const deliveryOptions = source === "delivery" ? templateExerciseOptions("暂不匹配 · 保留原名") : null;
  const heading = deliveryOptions || source === "delivery-reference" ? "" :
    '<header class="tpl-head"><h1>' + esc(template.name) + '</h1><span class="tpl-version">v' + template.version + '</span></header>';
  return heading + templatePlanText({ "目的": template.purpose, "现场提示": template.cue }) +
    template.blocks.map(block => '<section class="tpl-block"><h2>' + esc(block.name) + '</h2>' +
      templatePlanText({ "区块": block.optional ? "可选" : undefined, "合计限时": block.budgetSec ? block.budgetSec + " 秒" : undefined,
        "条件": block.condition }) + block.items.map(item => {
        const sections = { "设备": item.equipment, "变式": item.variant, "重量口径": item.basis, "执行口径": item.scope,
          "条件": item.condition, "现场提示": item.cue, "目的": item.purpose, "动作要点": item.tips, "调整或退出": item.exit };
        const targets = (item.sets || []).map((set, index) => {
          const goals = Object.entries(TEMPLATE_TARGETS).filter(([key]) => set[key] !== undefined).map(([key, [label]]) =>
            label + " " + templateTargetText(set[key]) + (key === "weight" && item.unit ? " " + item.unit : ""));
          return '<li><span>第 ' + (index + 1) + ' 组 / 轮</span><span>' + esc(goals.join(" · ") || "目标未定") + '</span></li>';
        }).join("");
        const ex = source === "import" ? templateImportExercise(item) : templateKnownExercise(item);
        const mapping = source === "delivery-reference" ? "" :
          deliveryOptions ? '<div class="tpl-map" data-delivery-item="' + esc(item.id) + '">' +
          templateSelect("delivery-map", "关联本机动作", mappings.get(item.id), deliveryOptions) + '</div>' :
          source === "import" && !ex ? '<div class="tpl-map" data-import-id="' + esc(item.id) + '">' +
          templateSelect("map", "动作库未匹配 · 保留原名", mappings.get(item.id), templateExerciseOptions("跳过映射 · 现场再处理")) + '</div>' :
          (ex ? (ex.name !== item.name ? templatePlanText({ "本机动作": ex.name }) : "") : '<p class="tpl-muted">动作库未匹配，可在训练中映射或跳过。</p>');
        return '<div class="tpl-preview-item"><h3>' + esc(item.name) + '</h3><p class="tpl-muted">' +
          esc(templateItemMeta(item, block)) + '</p>' + templatePlanText(sections) +
          (targets ? '<ol class="tpl-target-list">' + targets + '</ol>' : "") + mapping + '</div>';
      }).join("") + '</section>').join("");
}

const DELIVERY_LABELS = { new: "新建", update: "更新", same: "内容相同", conflict: "版本冲突", older: "版本较旧" };
let deliveryScanSequence = 0;

function deliveryWritable(row) { return row.kind === "new" || row.kind === "update"; }

function deliveryRowStatus(row, selected) {
  const previous = templateVersions(row.template.id)[0];
  const base = "v" + row.template.version + " · " + DELIVERY_LABELS[row.kind] +
    (row.kind === "update" ? "（本机 v" + previous?.version + "）" : "");
  if (!deliveryWritable(row)) return base;
  const unmatched = row.matches.filter(match => !selected.get(match.item.id)).length;
  return base + (unmatched ? " · " + unmatched + " 项待匹配" : row.matches.length ? " · 动作已匹配" : "");
}

function templateDiff(base, candidate) {
  if (!base) return '<p class="tpl-muted">保存为一份新模板。</p>';
  function canonical(value) {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
    return value;
  }
  function changed(a, b) { return JSON.stringify(canonical(a)) !== JSON.stringify(canonical(b)); }
  function display(value) { return value == null || value === "" ? "未指定" : value; }
  const labels = { name: "名称", purpose: "目的", cue: "提示", optional: "可选", condition: "条件",
    budgetSec: "限时（秒）", alternativeTo: "替代引用", enabled: "启用", role: "用途", mode: "计量", unit: "单位",
    ...Object.fromEntries(Object.entries(TEMPLATE_TEXT).map(([key, [label]]) => [key, label])) };
  function fields(before, after, keys) {
    return keys.filter(key => changed(before[key], after[key])).map(key => {
      const format = value => typeof value === "boolean" ? (value ? "是" : "否") :
        key === "role" ? TEMPLATE_ROLES[value] : key === "mode" ? TEMPLATE_MODES[value] : display(value);
      return labels[key] + "「" + format(before[key]) + " → " + format(after[key]) + "」";
    });
  }
  function rows(previous, next, describe, changes) {
    const prior = new Map(previous.map((row, idx) => [row.id, [row, idx]]));
    const ids = new Set(next.map(row => row.id));
    return [
      ...previous.filter(row => !ids.has(row.id)).map(row => "移除" + describe + "「" + row.name + "」"),
      ...next.flatMap((row, idx) => {
        const found = prior.get(row.id);
        if (!found) return ["新增" + describe + "「" + row.name + "」"];
        const [old, oldIndex] = found;
        const delta = changes(old, row);
        if (oldIndex !== idx) delta.unshift("顺序 " + (oldIndex + 1) + " → " + (idx + 1));
        return delta.length ? [describe + "「" + row.name + "」 · " + delta.join(" · ")] : [];
      })
    ];
  }
  const changes = fields(base, candidate, ["name", "purpose", "cue"]);
  changes.push(...rows(base.blocks, candidate.blocks, "区块", (before, after) => {
    const meta = fields(before, after, ["name", "optional", "condition", "budgetSec"]);
    return [...meta, ...rows(before.items, after.items, "动作", (old, item) => {
      const delta = fields(old, item, ["name", "enabled", "optional", "alternativeTo", "condition", "role", "mode", "unit", ...Object.keys(TEMPLATE_TEXT)]);
      if (changed(old.sets || [], item.sets || [])) {
        delta.push("组目标 " + (old.sets?.length || 0) + " → " + (item.sets?.length || 0) + " 组 / 轮");
        for (const [index, prior] of (old.sets || []).entries()) {
          const next = item.sets?.[index];
          if (changed(prior, next)) {
            const goal = set => set ? Object.entries(TEMPLATE_TARGETS).filter(([key]) => set[key] !== undefined)
              .map(([key, [label]]) => label + " " + templateTargetText(set[key])).join(" / ") || "空目标" : "移除";
            delta.push("第 " + (index + 1) + " 组「" + goal(prior) + " → " + goal(next) + "」");
          }
        }
      }
      return delta;
    })];
  }));
  return '<section class="tpl-diff"><h2>相对 v' + base.version + ' 的变化</h2>' +
    (changes.length ? '<ul>' + changes.map(change => '<li>' + esc(change) + '</li>').join("") + '</ul>' : '<p class="tpl-muted">没有内容变化。</p>') + '</section>';
}

function templateMoveControls(label, index, count) {
  return templateAction("up", "上移", 'aria-label="上移' + label + '" ' + (index === 0 ? 'disabled' : '')) +
    templateAction("down", "下移", 'aria-label="下移' + label + '" ' + (index + 1 === count ? 'disabled' : '')) +
    templateAction("remove", "移除", 'aria-label="移除' + label + '"');
}

function templateEditorMarkup(template, open) {
  const exerciseOptions = templateExerciseOptions("未关联 · 手填动作名");
  return '<div class="tpl-fields" data-owner="template">' + templateField("name", "模板名称", template.name, 'maxlength="100" required') +
    templateNote("purpose", "目的", template.purpose, 500) + templateNote("cue", "总提示", template.cue, 180) + '</div>' +
    template.blocks.map((block, b) => '<details class="tpl-block tpl-edit-block" data-block="' + b + '" data-fold="' + esc(block.id) + '"' +
      (open.has(block.id) ? ' open' : '') + '><summary>' + esc(block.name || "未命名区块") +
      '<span>' + block.items.length + ' 项</span></summary><div class="tpl-fields" data-owner="block">' +
      templateField("name", "区块名称", block.name, 'maxlength="100" required') +
      templateField("budgetSec", "合计限时（秒）", block.budgetSec, 'inputmode="numeric"') +
      templateNote("condition", "区块条件", block.condition, 500) + templateCheck("optional", "可选区块", block.optional) +
      '</div><div class="tpl-actions">' + templateMoveControls("区块", b, template.blocks.length) + '</div>' +
      block.items.map((item, i) => {
        const choices = exerciseOptions.slice();
        if (item.exerciseId && !templateKnownExercise(item)) choices.push([item.exerciseId, "未匹配的原引用"]);
        const originalItems = block.items.filter(other => other.id !== item.id && !other.alternativeTo);
        return '<details class="tpl-edit-item" data-item="' + i + '" data-fold="' + esc(item.id) + '"' +
          (open.has(item.id) ? ' open' : '') + '><summary>' + esc(item.name || "未命名动作") +
          '<span>' + TEMPLATE_ROLES[item.role] + '</span></summary><div class="tpl-fields" data-owner="item">' +
          templateField("name", "计划动作名", item.name, 'maxlength="100" required') +
          templateSelect("exerciseId", "关联动作库", item.exerciseId, choices) +
          templateSelect("role", "用途", item.role, Object.entries(TEMPLATE_ROLES)) +
          templateSelect("mode", "计量类型", item.mode, Object.entries(TEMPLATE_MODES)) +
          templateSelect("unit", "负荷单位", item.unit, [["", "未指定"], ["kg", "kg"], ["lbs", "lbs"], ["片", "片"]]) +
          templateField("equipment", "设备", item.equipment, 'maxlength="100"') +
          templateField("variant", "变式", item.variant, 'maxlength="100"') +
          templateField("basis", "重量口径", item.basis, 'maxlength="100" placeholder="例：单边"') +
          templateField("scope", "次数 / 用时口径", item.scope, 'maxlength="100" placeholder="例：每侧、每轮"') +
          templateSelect("alternativeTo", "可替代的原项", item.alternativeTo,
            [["", "独立项目"], ...originalItems.map(other => [other.id, "第 " + (block.items.indexOf(other) + 1) + " 项 · " + (other.name || "未命名")])]) +
          templateNote("condition", "适用条件", item.condition, 500) +
          templateNote("cue", "现场提示", item.cue, 180) +
          templateNote("purpose", "目的", item.purpose, 500) +
          templateNote("tips", "动作要点", item.tips, 500) +
          templateNote("exit", "调整或退出条件", item.exit, 500) +
          templateCheck("enabled", "启用动作", item.enabled !== false) + templateCheck("optional", "可选动作", item.optional) +
          '</div><div class="tpl-actions">' + templateMoveControls("动作", i, block.items.length) + '</div>' +
          (item.sets?.length ? '<p class="tpl-muted">每栏可填一个数字或区间，例如 8–12。</p>' : '') +
          (item.sets || []).map((set, s) => '<div class="tpl-edit-set" data-set="' + s + '"><div class="tpl-set-head"><h3>第 ' + (s + 1) +
            ' 组 / 轮</h3><div class="tpl-actions">' + templateMoveControls("组位", s, item.sets.length) + '</div></div>' +
            '<div class="tpl-fields" data-owner="set">' + Object.entries(TEMPLATE_TARGETS).map(([key, [label]]) =>
              templateField(key, label, templateTargetText(set[key]), 'maxlength="32"')).join("") + '</div></div>').join("") +
          templateAction("add-set", "+ 添加组位") + '</details>';
      }).join("") + templateAction("add-item", "+ 添加动作") + '</details>').join("") +
    templateAction("add-block", "+ 添加区块");
}

function templateReadTarget(text) {
  const value = text.trim();
  if (!value) return undefined;
  const parts = value.split(/\s*[-–~～—]\s*/);
  if (parts.length > 2 || !parts.every(part => /^(?:\d+\.?\d*|\.\d+)$/.test(part))) return value;
  return parts.length === 1 ? Number(parts[0]) : parts.map(Number);
}

function renderTemplates(root, params = {}) {
  const scr = el('<div class="screen tpl-screen"><div class="topbar"><button type="button" class="icon-btn" id="tplBack" aria-label="返回">' +
    ICONS.back + '</button><div class="title">训练模板</div><div class="tpl-back-spacer"></div></div>' +
    '<main class="tpl-scroll card-list"></main><div class="tpl-foot"></div>' +
    '<input id="tplFile" type="file" accept="application/json,.json" hidden>' +
    '<input id="tplDeliveryFile" type="file" accept="application/json,.json" hidden></div>');
  const page = scr.querySelector("main");
  const foot = scr.querySelector(".tpl-foot");
  const file = scr.querySelector("#tplFile");
  const deliveryFile = scr.querySelector("#tplDeliveryFile");
  const nativeDelivery = typeof window.AndroidBridge?.scanPlanFolder === "function";
  let panel = "list";
  let selected;
  let editor;
  let importDraft;
  let dirty = false;
  let fromEditor = false;
  let pendingImport = false;
  let starting = false;
  let open = new Set();
  const mappings = new Map();
  let deliveryStatus = nativeDelivery ? "idle" : "web";
  let deliveryFolderBound = false;
  let deliveryOperation = null;
  let deliveryBatch = null;
  let deliveryMappings = [];
  let deliverySaving = false;
  let deliveryNotice = "";

  function deliveryEntry() {
    const messages = {
      idle: "检查接收目录", web: "打开教练发来的批次文件", searching: "正在检查…",
      unbound: "选择手机上存放教练批次的目录", empty: "暂无待接收方案",
      denied: "无法读取目录，请重新授权", error: "读取失败，请重试",
      "file-error": "批次未能通过校验，文件可能未传完或已损坏",
      invalid: "无法使用所选目录", cancelled: "已取消选择",
      forgotten: "已取消目录授权", accepted: deliveryNotice
    };
    const openable = deliveryStatus === "ready";
    const canPick = ["unbound", "denied", "invalid", "cancelled", "forgotten"].includes(deliveryStatus) || !deliveryFolderBound;
    const pending = deliveryOperation || deliveryStatus === "searching" ? " disabled" : "";
    const scan = templateAction("delivery-scan", "重新检查", pending);
    const bind = templateAction("delivery-folder", "选择接收目录", pending);
    const controls = nativeDelivery ? (canPick && deliveryStatus !== "searching" && !openable ? bind : "") +
      (deliveryFolderBound || ["idle", "searching", "error"].includes(deliveryStatus) ? scan : "") +
      (deliveryFolderBound ? templateAction("delivery-forget", "取消授权", pending) : "") :
      templateAction("delivery-file", "选择批次文件", pending);
    let status = messages[deliveryStatus];
    if (openable) {
      const count = deliveryBatch.rows.filter(deliveryWritable).length;
      const blocked = deliveryBatch.rows.some(row => row.kind === "conflict" || row.kind === "older");
      status = blocked ? "有版本问题 · 查看批次" : count + " 份待接收 · 查看批次";
    }
    const title = '<span><strong>教练下发</strong><small role="status">' + esc(status || "") + '</small></span>';
    return '<section class="tpl-delivery-entry" aria-label="教练下发" aria-busy="' + Boolean(pending) + '">' +
      (openable ? '<button type="button" class="tpl-row" data-tpl="delivery-open">' + title +
        '<span class="tpl-row-end" aria-hidden="true">›</span></button>' : '<div class="tpl-row">' + title + '</div>') +
      '<div class="tpl-actions">' + controls + '</div></section>';
  }

  function paint(next = panel) {
    const scroll = next === panel ? page.scrollTop : 0;
    if (panel === "list" && next !== "list") clearDeliveryOperation();
    panel = next;
    const heading = scr.querySelector(".title");
    const primary = (key, label, disabled = false) => '<button type="button" class="ok-btn" data-tpl="' + key + '"' +
      (disabled ? ' disabled' : '') + '>' + label + '</button>';
    let body;
    let actions;
    if (panel === "list") {
      heading.textContent = "训练模板";
      const latest = new Map();
      (state.templates || []).forEach(template => {
        if (!latest.has(template.id) || latest.get(template.id).version < template.version) latest.set(template.id, template);
      });
      const rows = [...latest.values()].map(template => {
        const count = template.blocks.reduce((sum, block) => sum + block.items.filter(item => item.enabled !== false).length, 0);
        const summary = template.cue || template.purpose;
        return '<button type="button" class="tpl-row" data-tpl="preview" data-id="' + esc(template.id) + '">' +
          '<span><strong>' + esc(template.name) + '</strong><small>' + template.blocks.length + ' 区块 · ' + count +
          ' 项启用</small>' + (summary ? '<small class="tpl-row-cue">' + esc(summary) + '</small>' : '') + '</span>' +
          '<span class="tpl-row-end"><span class="tpl-version">v' + template.version + '</span><span aria-hidden="true">›</span></span></button>';
      }).join("");
      body = deliveryEntry() + '<div class="tpl-actions tpl-library-tools">' + templateAction("import", "导入文件") +
        templateAction("history", "执行回顾") + '</div>' + (rows || '<p class="tpl-empty">还没有模板</p>');
      actions = primary("new", "新建模板");
    } else if (panel === "editor") {
      heading.textContent = editor.from ? "编辑模板" : "新建模板";
      body = templateEditorMarkup(editor.data, open);
      actions = primary("review-save", "预览并保存");
    } else if (panel === "preview") {
      heading.textContent = "模板预览";
      const revisions = templateVersions(selected.id);
      const history = revisions.length > 1 ? '<details class="tpl-history"><summary>历史版本</summary>' +
        revisions.map(template => templateAction("revision", "v" + template.version,
          'data-version="' + template.version + '" ' + (selected.version === template.version ? 'aria-current="true"' : ''))).join("") + '</details>' : "";
      const latest = revisions[0]?.version === selected.version;
      body = templatePreview(selected, panel) + history;
      const empty = !selected.blocks.some(block => block.items.some(item => item.enabled !== false));
      if (empty) body += '<p class="tpl-muted">启用至少一个动作后可以开始训练。</p>';
      actions = '<div class="tpl-actions">' + templateAction("edit", latest ? "编辑模板" : "以此版本编辑") +
        templateAction("export", "导出文件") + '</div>' + primary("start", "开始训练", empty);
    } else if (panel === "delivery") {
      heading.textContent = "接收教练方案";
      const rows = deliveryBatch.rows;
      const count = rows.filter(deliveryWritable).length;
      const blocked = rows.some(row => row.kind === "conflict" || row.kind === "older");
      const hint = blocked ? "批次含版本冲突或较旧版本，请联系教练确认版本后重新下发。" :
        "展开核对目标和动作。未匹配项按原名记录，不引用历史负荷，训练时可再关联。";
      body = '<p class="tpl-callout">' + hint + '</p>' +
        rows.map((row, index) => '<details class="tpl-delivery-template" data-delivery-row="' + index +
          '"><summary><strong>' + esc(row.template.name) + '</strong><small>' +
          esc(deliveryRowStatus(row, deliveryMappings[index])) + '</small></summary><div class="tpl-delivery-detail"></div></details>').join("");
      actions = '<p class="tpl-muted tpl-delivery-notice" role="status" data-delivery-notice></p>' +
        templateAction("cancel", "取消") + primary("delivery-confirm", "接收 " + count + " 份模板", blocked || !count);
    } else if (panel === "import") {
      heading.textContent = "导入预览";
      const exists = templateVersions(importDraft.id).length > 0;
      body = '<p class="tpl-callout">' + (exists ? '本机已有同标识模板。这份文件将作为独立副本保存。' : '检查内容和动作引用后再导入。') +
        '</p>' + templatePreview(importDraft, panel, mappings);
      actions = templateAction("cancel", "取消") + primary("confirm-import", exists ? "导入为副本" : "确认导入");
    } else {
      heading.textContent = "保存预览";
      const newest = templateVersions(selected.id)[0];
      body = templateDiff(newest, selected) + templatePreview(selected, panel);
      actions = newest ? '<div class="tpl-actions">' + templateAction("cancel", "取消") + templateAction("save-copy", "另存为模板") +
        '</div>' + primary("save-update", "保存为 v" + (newest.version + 1)) : templateAction("cancel", "取消") + primary("save-new", "保存模板");
    }
    page.innerHTML = body;
    foot.innerHTML = actions;
    page.scrollTop = scroll;
  }

  function leavePanel() {
    if (deliverySaving) return;
    pendingImport = false;
    if (panel === "list") { clearDeliveryOperation(); back(); return; }
    if (panel === "editor" && dirty) {
      openConfirmSheet({ title: "离开模板编辑？", desc: "本次编辑尚未保存。", okText: "舍弃修改", onOk: () => {
        dirty = false;
        selected = editor.from;
        paint(selected ? "preview" : "list");
      } });
      return;
    }
    if (panel === "save" && fromEditor) { paint("editor"); return; }
    if (panel === "editor" && editor.from) {
      selected = editor.from;
      paint("preview");
      return;
    }
    if (panel === "save" && params.candidate) { back(); return; }
    deliveryMappings = [];
    paint("list");
  }

  function deliveryListActive() { return currentScreen() === scr && panel === "list"; }

  function clearDeliveryOperation() {
    window.clearTimeout(deliveryOperation?.timer);
    if (deliveryOperation && deliveryStatus === "searching") deliveryStatus = nativeDelivery ? "idle" : "web";
    deliveryOperation = null;
  }

  function finishDeliveryCheck(operation, status) {
    if (operation !== deliveryOperation || !deliveryListActive()) return;
    clearDeliveryOperation();
    deliveryStatus = status;
    paint();
  }

  function startDeliveryCheck(kind) {
    clearDeliveryOperation();
    deliveryBatch = null;
    pendingImport = false;
    deliveryStatus = "searching";
    const operation = { kind, token: kind === "scan" ? String(++deliveryScanSequence) : "" };
    deliveryOperation = operation;
    if (kind === "scan" || kind === "forget") {
      operation.timer = window.setTimeout(() => finishDeliveryCheck(operation, "error"), 15000);
    }
    paint();
    return operation;
  }

  function requestDeliveryFolder(kind) {
    const operation = startDeliveryCheck(kind);
    try {
      if (kind === "scan") window.AndroidBridge.scanPlanFolder(operation.token);
      if (kind === "pick") window.AndroidBridge.pickPlanFolder();
      if (kind === "forget") window.AndroidBridge.forgetPlanFolder();
    } catch (error) { finishDeliveryCheck(operation, "error"); }
  }

  async function receiveDeliveryText(operation, text) {
    try {
      const batch = await inspectDelivery(text);
      if (!deliveryListActive() || operation !== deliveryOperation) return;
      deliveryBatch = batch;
      finishDeliveryCheck(operation, batch.rows.every(row => row.kind === "same") ? "empty" : "ready");
    } catch (error) { finishDeliveryCheck(operation, "file-error"); }
  }

  scr.__planFolderResult = (token, status, text) => {
    const operation = deliveryOperation;
    if (!deliveryListActive() || !operation || token !== operation.token || operation.kind === "file") return;
    if ((status === "bound" && operation.kind !== "pick") || (status === "forgotten" && operation.kind !== "forget")) return;
    if (operation.kind === "scan") {
      if (status === "ok" || status === "empty" || status === "invalid") deliveryFolderBound = true;
      if (status === "unbound" || status === "denied") deliveryFolderBound = false;
      if (status === "ok") { void receiveDeliveryText(operation, text); return; }
      if (status === "invalid") { finishDeliveryCheck(operation, "file-error"); return; }
    }
    if (operation.kind === "pick" && status === "bound") {
      deliveryFolderBound = true;
      requestDeliveryFolder("scan");
      return;
    }
    if (status === "forgotten") deliveryFolderBound = false;
    const known = ["empty", "unbound", "denied", "invalid", "forgotten", "cancelled"];
    finishDeliveryCheck(operation, known.includes(status) ? status : "error");
  };

  function pickDeliveryFile() {
    startDeliveryCheck("file");
    deliveryFile.click();
  }

  deliveryFile.addEventListener("cancel", () => {
    if (deliveryOperation?.kind === "file") finishDeliveryCheck(deliveryOperation, "web");
  });
  deliveryFile.addEventListener("change", () => {
    const operation = deliveryOperation;
    const picked = deliveryFile.files?.[0];
    deliveryFile.value = "";
    if (!deliveryListActive() || operation?.kind !== "file") return;
    if (!picked || picked.size > DELIVERY_LIMIT) {
      finishDeliveryCheck(operation, picked ? "file-error" : "web");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { void receiveDeliveryText(operation, reader.result); };
    reader.onerror = () => finishDeliveryCheck(operation, "error");
    reader.readAsText(picked);
  });

  function openDeliveryPreview() {
    pendingImport = false;
    deliveryMappings = deliveryBatch.rows.map(row => new Map(row.matches.map(match => [match.item.id, match.exerciseId])));
    paint("delivery");
  }

  page.addEventListener("toggle", event => {
    const details = event.target;
    if (panel !== "delivery" || !details.open || !details.matches("[data-delivery-row]")) return;
    const content = details.querySelector(".tpl-delivery-detail");
    if (content.firstChild) return;
    const index = Number(details.dataset.deliveryRow);
    const row = deliveryBatch.rows[index];
    const diff = row.kind === "update" ? templateDiff(templateVersions(row.template.id)[0], row.template) : "";
    content.innerHTML = diff +
      templatePreview(row.template, deliveryWritable(row) ? "delivery" : "delivery-reference", deliveryMappings[index]);
  }, true);

  async function confirmDeliveryPreview() {
    if (deliverySaving) return;
    deliverySaving = true;
    const controls = [...scr.querySelectorAll("button:not(:disabled), select:not(:disabled)")];
    controls.forEach(node => { node.disabled = true; });
    const notice = foot.querySelector("[data-delivery-notice]");
    notice.textContent = "正在保存…";
    const matches = deliveryBatch.rows.flatMap((row, index) =>
      row.matches.map(match => [match, match.exerciseId, deliveryMappings[index].get(match.item.id)]));
    try {
      matches.forEach(([match, , selected]) => { match.exerciseId = selected; });
      const count = await acceptDelivery(deliveryBatch);
      deliveryMappings = [];
      deliveryBatch = null;
      deliveryNotice = "已接收 " + count + " 份模板";
      deliveryStatus = "accepted";
      if (currentScreen() === scr) { toast(deliveryNotice); paint("list"); }
    } catch (error) {
      notice.textContent = error.message || "保存失败，请重试。";
    } finally {
      controls.forEach(node => { node.disabled = false; });
      matches.forEach(([match, original]) => { match.exerciseId = original; });
      deliverySaving = false;
    }
  }

  function pickFile() {
    pendingImport = true;
    if (typeof window.AndroidBridge?.pickTemplate === "function") AndroidBridge.pickTemplate();
    else file.click();
  }

  scr.__readTemplate = text => {
    if (!pendingImport || panel !== "list") return;
    pendingImport = false;
    try {
      importDraft = parseTemplateFile(text);
      mappings.clear();
      paint("import");
    } catch (error) { toast(error.message); }
  };
  file.addEventListener("change", () => {
    const selectedFile = file.files?.[0];
    file.value = "";
    if (!selectedFile) return;
    if (selectedFile.size > TEMPLATE_FILE_LIMIT) {
      pendingImport = false;
      toast("模板文件超过 256 KiB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { if (scr.isConnected) scr.__readTemplate(reader.result); };
    reader.onerror = () => { pendingImport = false; toast("无法读取模板文件"); };
    reader.readAsText(selectedFile);
  });

  function context(node) {
    const blockIndex = Number(node.closest("[data-block]")?.dataset.block);
    const itemIndex = Number(node.closest("[data-item]")?.dataset.item);
    const setIndex = Number(node.closest("[data-set]")?.dataset.set);
    const block = editor.data.blocks[blockIndex];
    const item = block?.items[itemIndex];
    return { block, blockIndex, item, itemIndex, set: item?.sets?.[setIndex], setIndex };
  }

  function rememberFolds() { open = new Set([...page.querySelectorAll("details[open]")].map(node => node.dataset.fold)); }

  function editField(input) {
    const key = input.dataset.field;
    const { block, item, set } = context(input);
    const owner = input.closest("[data-owner]").dataset.owner;
    const object = { template: editor.data, block, item, set }[owner];
    let value = input.type === "checkbox" ? input.checked : input.value.trim();
    if (owner === "set" || key === "budgetSec") value = templateReadTarget(value);
    if (value === "" || value === undefined) delete object[key];
    else object[key] = value;
    dirty = true;
    if (key === "exerciseId") {
      const exercise = templateKnownExercise(item);
      if (exercise) {
        if (!item.name) item.name = exercise.name;
        item.part = exercise.part;
      }
      rememberFolds();
      paint();
    }
    if (key === "name" && (item || block)) {
      const title = input.closest("details").querySelector("summary").firstChild;
      title.textContent = value || (item ? "未命名动作" : "未命名区块");
    }
  }

  function editStructure(button, key) {
    const { block, blockIndex, item, itemIndex, set, setIndex } = context(button);
    rememberFolds();
    if (key === "add-block") {
      const added = { id: uid(), name: "", items: [] };
      editor.data.blocks.push(added);
      open.add(added.id);
    } else if (key === "add-item") {
      const added = { id: uid(), name: "", role: "work", mode: "load", sets: [] };
      block.items.push(added);
      open.add(added.id);
    } else if (key === "add-set") {
      if (!item.sets) item.sets = [];
      item.sets.push({});
    } else {
      const list = set ? item.sets : item ? block.items : editor.data.blocks;
      const index = set ? setIndex : item ? itemIndex : blockIndex;
      if (key === "remove") {
        list.splice(index, 1);
        if (item && !set) block.items.forEach(other => { if (other.alternativeTo === item.id) delete other.alternativeTo; });
      } else {
        const to = index + (key === "up" ? -1 : 1);
        if (to >= 0 && to < list.length) [list[index], list[to]] = [list[to], list[index]];
      }
    }
    dirty = true;
    paint();
  }

  function save(template, action) {
    try {
      const persisted = persistTemplate(template, action);
      if (!persisted) return;
      dirty = false;
      fromEditor = false;
      selected = persisted;
      toast(action === "import" ? "已导入模板" : "已保存模板");
      paint("preview");
    } catch (error) { toast(error.message); }
  }

  scr.addEventListener("input", event => {
    if (panel === "editor" && event.target.dataset.field && event.target.matches("input[type=text],textarea")) editField(event.target);
  });
  scr.addEventListener("change", event => {
    const field = event.target.dataset.field;
    if (panel === "editor" && field && event.target.matches("select,input[type=checkbox]")) editField(event.target);
    if (panel === "import" && field === "map") mappings.set(event.target.closest("[data-import-id]").dataset.importId, event.target.value);
    if (panel === "delivery" && field === "delivery-map" && !deliverySaving) {
      const details = event.target.closest("[data-delivery-row]");
      const index = Number(details.dataset.deliveryRow);
      const selected = deliveryMappings[index];
      selected.set(event.target.closest("[data-delivery-item]").dataset.deliveryItem, event.target.value);
      details.querySelector("summary small").textContent = deliveryRowStatus(deliveryBatch.rows[index], selected);
    }
  });
  scr.addEventListener("click", event => {
    const button = event.target.closest("button[data-tpl]");
    if (!button || button.disabled) return;
    const key = button.dataset.tpl;
    switch (key) {
      case "history": navigate("planHistory"); break;
      case "import": pickFile(); break;
      case "delivery-scan": requestDeliveryFolder("scan"); break;
      case "delivery-folder": requestDeliveryFolder("pick"); break;
      case "delivery-forget": requestDeliveryFolder("forget"); break;
      case "delivery-file": pickDeliveryFile(); break;
      case "delivery-open": openDeliveryPreview(); break;
      case "delivery-confirm": void confirmDeliveryPreview(); break;
      case "cancel": leavePanel(); break;
      case "preview": selected = templateVersions(button.dataset.id)[0]; paint("preview"); break;
      case "revision": selected = templateVersions(selected.id).find(t => t.version === Number(button.dataset.version)); paint(); break;
      case "export": templateJSONExport(selected); break;
      case "new":
      case "edit": {
        const from = key === "edit" ? selected : null;
        editor = { from, data: from ? templateCopy(from) : { format: TEMPLATE_FORMAT, id: uid(), version: 1, name: "", blocks: [] } };
        open = new Set(editor.data.blocks.slice(0, 1).map(block => block.id));
        dirty = false;
        paint("editor");
        break;
      }
      case "start":
        if (starting) return;
        starting = true;
        try { startPlan(selected); } finally { window.setTimeout(() => { starting = false; }, 500); }
        break;
      case "review-save":
        try {
          selected = validateTemplate(templateCopy(editor.data));
          rememberFolds();
          fromEditor = true;
          paint("save");
        } catch (error) { toast(error.message); }
        break;
      case "save-update": save(selected, "update"); break;
      case "save-new": save(selected, "new"); break;
      case "save-copy": save(selected, "copy"); break;
      case "confirm-import": {
        const draft = templateCopy(importDraft);
        draft.blocks.forEach(block => block.items.forEach(item => {
          if (templateImportExercise(item)) return;
          const exercise = (state.exercises || []).find(ex => ex.id === (mappings.get(item.id) || ""));
          if (exercise) { item.exerciseId = exercise.id; item.part = exercise.part; }
          else delete item.exerciseId;
        }));
        save(draft, "import");
        break;
      }
      default: editStructure(button, key);
    }
  });
  scr.querySelector("#tplBack").addEventListener("click", leavePanel);
  scr.__templateBack = () => {
    if (panel === "list") return false;
    leavePanel();
    return true;
  };
  if (params.candidate) {
    try { selected = validateTemplate(templateCopy(params.candidate)); paint("save"); }
    catch (error) { toast(error.message); paint("list"); }
  } else paint();
  root.appendChild(scr);
  if (nativeDelivery && panel === "list") window.queueMicrotask(() => {
    if (deliveryListActive() && !deliveryOperation) requestDeliveryFolder("scan");
  });
  return scr;
}

if (typeof window !== "undefined") {
  window.__importTemplateJson = text => document.querySelector(".tpl-screen:last-child")?.__readTemplate(text);
  window.__templateBack = () => document.querySelector(".tpl-screen:last-child")?.__templateBack() || false;
  window.__planFolderResult = (token, status, text) => document.querySelector(".tpl-screen:last-child")?.__planFolderResult(token, status, text);
}
