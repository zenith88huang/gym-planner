// The SHA-256 protects file integrity. Trust comes from the user-selected
// read-only folder and the paired sender, not from a self-declared sender ID.
const DELIVERY_LIMIT = 1048576;
const DELIVERY_FORMAT = "form-atlas-delivery/1";
const deliverySources = new WeakMap();

function deliveryCanonical(value) {
  if (Array.isArray(value)) return value.map(deliveryCanonical);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, deliveryCanonical(value[key])]));
}

async function deliveryDigest(text) {
  const bytes = new TextEncoder().encode(text);
  const result = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(result), byte => byte.toString(16).padStart(2, "0")).join("");
}

function checkDeliveryTemplates(templates) {
  if (!Array.isArray(templates) || !templates.length || templates.length > 16) {
    throw Error("每批需要 1–16 份模板");
  }
  const ids = new Set();
  for (const template of templates) {
    validateTemplate(template);
    if (ids.has(template.id)) throw Error("同一批次出现重复模板标识");
    ids.add(template.id);
  }
}

async function createDelivery(templates) {
  checkDeliveryTemplates(templates);
  const payload = JSON.stringify(deliveryCanonical(templates));
  const digest = await deliveryDigest(payload);
  const text = JSON.stringify({format: DELIVERY_FORMAT, digest, templates: JSON.parse(payload)});
  if (new Blob([text]).size > DELIVERY_LIMIT) throw Error("批次超过 1 MiB");
  return text;
}

function deliveryMatch(item) {
  const exact = templateImportExercise(item);
  if (exact) return exact.id;
  const candidates = state.exercises.filter(ex =>
    ex.name.trim() === item.name.trim() && (!item.part || item.part === ex.part));
  return candidates.length === 1 ? candidates[0].id : "";
}

function deliveryKind(template, sourceHash, localText) {
  const previous = templateVersions(template.id)[0];
  if (!previous) return "new";
  if (previous.version < template.version) return "update";
  if (previous.version > template.version) return "older";
  const receipt = state.deliveryReceipts?.find(r => r.id === template.id && r.version === template.version);
  if (receipt) return receipt.hash === sourceHash ? "same" : "conflict";
  const existing = JSON.stringify(deliveryCanonical(previous));
  return [JSON.stringify(deliveryCanonical(template)), localText].includes(existing) ? "same" : "conflict";
}

function mappedDeliveryTemplate(template, matches) {
  const copy = templateCopy(template);
  let n = 0;
  for (const block of copy.blocks) {
    for (const item of block.items) {
      const selected = matches[n++].exerciseId;
      if (!selected) {
        delete item.exerciseId;
        continue;
      }
      const ex = state.exercises.find(exercise => exercise.id === selected);
      if (!ex) throw Error("动作库已改变，请重新检查");
      item.exerciseId = ex.id;
      item.part = ex.part;
    }
  }
  return validateTemplate(copy);
}

async function inspectDelivery(text) {
  if (typeof text !== "string" || text.length > DELIVERY_LIMIT || new Blob([text]).size > DELIVERY_LIMIT) {
    throw Error("批次为空或超过 1 MiB");
  }
  let file;
  try { file = JSON.parse(text); } catch { throw Error("文件尚未传完或格式错误"); }
  if (file?.format !== DELIVERY_FORMAT) throw Error("无法识别的批次版本");
  // Exact canonical encoding rejects duplicate keys, trailing data and unknown fields.
  if (await createDelivery(file.templates) !== text) throw Error("批次校验失败，请等待同步完成");
  const hashes = await Promise.all(file.templates.map(t => deliveryDigest(JSON.stringify(t))));
  const rows = file.templates.map((template, index) => {
    const matches = template.blocks.flatMap(b => b.items.map(item => ({item, exerciseId: deliveryMatch(item)})));
    const local = mappedDeliveryTemplate(template, matches);
    const kind = deliveryKind(template, hashes[index], JSON.stringify(deliveryCanonical(local)));
    return {template, kind, matches};
  });
  const batch = {digest: file.digest, rows};
  deliverySources.set(batch, {text, hashes, state, exercises: JSON.stringify(state.exercises)});
  return batch;
}

async function acceptDelivery(batch) {
  const source = deliverySources.get(batch);
  if (!source || state !== source.state || JSON.stringify(state.exercises) !== source.exercises) {
    throw Error("本机存档已改变，请重新检查");
  }
  const incoming = JSON.parse(source.text).templates;
  const additions = [];
  const receipts = [];
  incoming.forEach((template, index) => {
    const row = batch.rows[index];
    const mapped = mappedDeliveryTemplate(template, row.matches);
    const hash = source.hashes[index];
    const kind = deliveryKind(template, hash, JSON.stringify(deliveryCanonical(mapped)));
    if (kind === "same") return;
    if (kind !== row.kind || !["new", "update"].includes(kind)) throw Error("模板版本冲突，请重新检查");
    additions.push(mapped);
    receipts.push({id:template.id, version:template.version, hash});
  });
  if (!additions.length) return 0;
  const before = state.templates;
  const previous = state.deliveryReceipts;
  const changed = new Set(receipts.map(r => r.id));
  state.templates = [...additions, ...before];
  state.deliveryReceipts = [...receipts, ...(previous || []).filter(r => !changed.has(r.id))];
  if (!saveState()) {
    state.templates = before;
    if (previous === undefined) delete state.deliveryReceipts;
    else state.deliveryReceipts = previous;
    throw Error("整批保存失败，请重试");
  }
  return additions.length;
}

function validateDeliveryReceipts(data) {
  if (data.deliveryReceipts === undefined) return;
  const seen = new Set();
  if (!Array.isArray(data.deliveryReceipts)) throw Error("接收记录格式错误");
  for (const receipt of data.deliveryReceipts) {
    if (!receipt || Object.keys(receipt).length !== 3 || seen.has(receipt.id) ||
        !/^[0-9a-f]{64}$/.test(receipt.hash) ||
        !data.templates.some(t => t.id === receipt.id && t.version === receipt.version)) {
      throw Error("接收记录与模板不一致");
    }
    seen.add(receipt.id);
  }
}
