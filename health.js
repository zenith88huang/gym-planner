// 日常记录是训练年鉴的独立页。编辑只在保存成功后进入正式记录。
const HEALTH_LABELS = { weight: "晨重", meal: "饮食", measure: "围度", progress: "体型照片" };
const HEALTH_MEAL_LABELS = { meal: "正餐", snack: "加餐", drink: "饮料", supplement: "补剂" };
const HEALTH_POSE_LABELS = {
  front: "正面自然", side: "侧面自然", back: "背面自然",
  frontFlex: "正面屈肘展肌", backFlex: "背面屈肘展肌"
};
const HEALTH_MEASURE_LABELS = {
  chest: "胸围", waist: "腰围", armL: "左上臂", armR: "右上臂",
  thighL: "左大腿", thighR: "右大腿", calfL: "左小腿", calfR: "右小腿"
};

function healthLocalNow() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function healthTimeLabel(at) {
  return at.slice(0, 10).replace(/-/g, ".") + " " + at.slice(11, 16);
}

function encodeHealthPhoto(file) {
  const maxBytes = 180 * 1024;
  if (!file || file.size > 24 * 1024 * 1024 || (file.type && !file.type.startsWith("image/"))) {
    return Promise.reject(new Error("请选择 24 MB 以内的图片"));
  }
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("照片无法读取，请重试或选择其他照片"));
    };
    image.onload = () => {
      URL.revokeObjectURL(url);
      const { naturalWidth: width, naturalHeight: height } = image;
      if (!width || !height || width * height > 64 * 1024 * 1024) {
        reject(new Error("照片像素超出范围，请选择尺寸较小的照片"));
        return;
      }
      const canvas = document.createElement("canvas");
      try {
        const context = canvas.getContext("2d");
        const longest = Math.max(width, height);
        // 只写画布像素并重新编码，原照片的名称、定位和拍摄元数据不进入记录。
        for (const edge of [1280, 1024, 800, 640]) {
          const scale = Math.min(1, edge / longest);
          canvas.width = Math.max(1, Math.round(width * scale));
          canvas.height = Math.max(1, Math.round(height * scale));
          context.fillStyle = "#fff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          for (const quality of [.83, .7, .57]) {
            const data = canvas.toDataURL("image/jpeg", quality);
            const payload = data.slice(data.indexOf(",") + 1);
            const bytes = payload.length * 3 / 4 - (payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0);
            if (data.startsWith("data:image/jpeg;base64,/9j/") && bytes <= maxBytes) {
              resolve(data);
              return;
            }
          }
        }
        reject(new Error("照片压缩后仍然过大，请选择其他照片"));
      } catch (_) {
        reject(new Error("照片处理失败，请重试"));
      } finally {
        canvas.width = canvas.height = 1;
      }
    };
    image.src = url;
  });
}

function renderHealth(root, params = {}) {
  const kind = Object.prototype.hasOwnProperty.call(HEALTH_LABELS, params.kind) ? params.kind : "weight";
  const record = params.id && (state.health || []).find(item => item.id === params.id && item.kind === kind);
  const editing = Boolean(params.edit);
  const title = editing ? `${record ? "编辑" : "记录"}${HEALTH_LABELS[kind]}` : "日常记录";
  const scr = el(`<section class="screen health-screen">
    <header class="topbar">
      <button class="icon-btn health-back" type="button" aria-label="返回">${ICONS.back}</button>
      <h1 class="title">${esc(title)}</h1><div class="health-top-spacer"></div>
    </header>
  </section>`);
  scr.querySelector(".health-back").onclick = () => { haptic("tap"); back(); };
  if (editing) buildHealthEditor(scr, kind, record);
  else buildHealthIndex(scr, kind, params);
  root.appendChild(scr);
  return scr;
}

function buildHealthIndex(scr, initialKind, params) {
  scr.insertAdjacentHTML("beforeend", `<div class="health-index-bar">
    <div class="health-categories" role="group" aria-label="记录类别">
      ${Object.entries(HEALTH_LABELS).map(([kind, label]) => `<button type="button" data-kind="${kind}">${label}</button>`).join("")}
    </div>
    <button type="button" class="health-add ok-btn">${ICONS.plus}<span></span></button>
  </div><div class="card-list health-entries"></div>`);
  const categories = scr.querySelectorAll(".health-categories button");
  const add = scr.querySelector(".health-add");
  const list = scr.querySelector(".health-entries");
  function show(kind) {
    params.kind = kind;
    categories.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.kind === kind)));
    add.querySelector("span").textContent = "记录" + HEALTH_LABELS[kind];
    add.onclick = () => { haptic("tap"); navigate("health", { kind, edit: true }); };
    const records = (state.health || []).filter(item => item.kind === kind)
      .sort((a, b) => b.at.localeCompare(a.at));
    list.replaceChildren();
    if (!records.length) list.appendChild(el('<p class="empty-hint">还没有记录</p>'));
    for (const item of records) {
      const photoCount = item.photos?.length || 0;
      const measures = Object.entries(HEALTH_MEASURE_LABELS)
        .filter(([name]) => item.measurements?.[name] != null)
        .map(([name, label]) => `${label} ${item.measurements[name]}`).join(" · ");
      const summary = kind === "weight" ? `${item.weight} kg` : kind === "measure" ? `${measures} cm`
        : kind === "meal" ? HEALTH_MEAL_LABELS[item.mealType] : HEALTH_POSE_LABELS[item.pose];
      const notes = [photoCount && `${photoCount} 张照片`, item.note].filter(Boolean).join(" · ");
      const button = el(`<button type="button" class="health-record-row" aria-label="${esc(healthTimeLabel(item.at) + " " + summary + "，查看或编辑")}">
        <time datetime="${esc(item.at)}">${esc(healthTimeLabel(item.at))}</time>
        <span class="health-entry-details"><strong>${esc(summary)}</strong>${notes ? `<small>${esc(notes)}</small>` : ""}</span>
        ${ICONS.chevR}
      </button>`);
      button.onclick = () => { haptic("tap"); navigate("health", { kind, id: item.id, edit: true }, { motion: "detail" }); };
      list.appendChild(button);
    }
    list.scrollTop = 0;
  }
  categories.forEach(button => button.onclick = () => {
    if (button.dataset.kind !== params.kind) { haptic("select"); show(button.dataset.kind); }
  });
  show(initialKind);
}

function healthSelectHTML(name, title, labels, selected) {
  return `<label class="health-field"><span>${title}</span><select name="${name}">
    ${Object.entries(labels).map(([id, label]) => `<option value="${id}"${id === selected ? " selected" : ""}>${label}</option>`).join("")}
  </select></label>`;
}

function healthNumberHTML(name, label, value, required = false) {
  return `<label class="health-field"><span>${label}</span><input type="number" inputmode="decimal" min="0.01"
    max="999.9" step="any" name="${name}" value="${esc(value ?? "")}"${required ? " required" : ""}></label>`;
}

function nativeHealthMedia() {
  return typeof window.AndroidBridge?.pickHealthMedia === "function";
}

function healthImageUrl(photo, thumb = false) {
  if (typeof photo === "string") return photo;
  return "https://appassets.androidplatform.net/health-media/" + cleanHealthPhoto(photo).sha256 +
    ".jpg" + (thumb ? "?thumb=1" : "");
}

window.__atlasHealthReceiptDirectory = result => {
  toast(result.status === "ok" ? "已授权回执目录" : "未授权回执目录，原图保留");
};

window.__atlasHealthMediaMove = result => {
  const messages = {moved:"已移入系统回收站", cancelled:"已取消，原图保留",
    waiting:"尚未确认电脑收齐，请稍后重试。原图保留", unchanged:"原图保留，请检查来源和回执"};
  toast(messages[result.status] || "暂不支持移动这张照片，原图保留");
};

function healthPhotoHTML(kind, limit) {
  return `<fieldset class="health-photo-field">
    <legend>照片</legend>
    ${kind === "progress" ? '<p class="health-help">可以在取景时避开脸部。</p>' : ""}
    ${nativeHealthMedia() ? `<div class="health-quality">
      ${healthSelectHTML("quality","新增照片", {original:"原画质",compact:"节省空间"}, "original")}
      <label><input name="move" type="checkbox"> 移动本次相册照片</label>
      <p class="health-help" hidden>保存后重新打开记录，点照片下方「确认移动」。需开启对应照片同步并配置电脑回执，最后由系统确认移入回收站。</p>
    </div>` : ""}
    <div class="health-photo-actions">
      <button type="button" class="health-action" data-photo-source="camera">拍照</button>
      <button type="button" class="health-action" data-photo-source="gallery">从相册选</button>
      <input type="file" name="camera" accept="image/*" capture="environment" hidden>
      <input type="file" name="gallery" accept="image/*"${limit > 1 ? " multiple" : ""} hidden>
    </div>
    <p class="health-photo-count health-help" aria-live="polite"></p>
    <div class="health-photos"></div>
    <div class="health-photo-preview" hidden><button type="button" class="health-action">收起照片</button><img alt="照片预览"></div>
  </fieldset>`;
}

function buildHealthEditor(scr, kind, record) {
  const photoLimit = kind === "meal" ? 6 : kind === "progress" ? 1 : 0;
  let photos = record?.photos?.slice() || [];
  const moveTokens = new Map();
  let busy = false;
  const fields = kind === "weight" ? healthNumberHTML("weight", "体重（kg）", record?.weight, true)
    : kind === "meal" ? healthSelectHTML("mealType", "类别", HEALTH_MEAL_LABELS, record?.mealType)
      : kind === "progress" ? healthSelectHTML("pose", "体位", HEALTH_POSE_LABELS, record?.pose)
        : `<fieldset class="health-measure"><legend>围度（cm）</legend><div>
            ${Object.entries(HEALTH_MEASURE_LABELS).map(([name, label]) => healthNumberHTML(name, label, record?.measurements?.[name])).join("")}
          </div></fieldset>`;
  const form = el(`<form class="card-list health-form">
    <label class="health-field"><span>日期和时间</span><input type="datetime-local" name="at"
      min="1900-01-01T00:00" max="9999-12-31T23:59" value="${esc(record?.at?.slice(0, 16) || healthLocalNow())}" required></label>
    ${fields}
    ${photoLimit ? healthPhotoHTML(kind, photoLimit) : ""}
    ${kind !== "progress" ? `<label class="health-field"><span>${kind === "measure" ? "测量口径／备注（选填）" : "备注（选填）"}</span>
      <textarea name="note" rows="2" maxlength="240"${kind === "measure" ? ' placeholder="如测量位置、松紧程度"' : ""}>${esc(record?.note || "")}</textarea></label>` : ""}
    <p class="health-error" role="alert" hidden></p>
    <div class="health-form-actions">
      <button type="submit" class="ok-btn">保存</button>
      ${record ? `<button type="button" class="health-action health-delete">${ICONS.trash}删除这条记录</button>` : ""}
    </div>
  </form>`);
  scr.appendChild(form);
  const fieldsByName = form.elements;
  const save = form.querySelector('[type="submit"]');
  const remove = form.querySelector(".health-delete");
  const status = form.querySelector(".health-error");
  const setError = message => {
    status.textContent = message;
    status.hidden = !message;
  };
  if (photoLimit) {
    const gallery = form.querySelector(".health-photos");
    const preview = form.querySelector(".health-photo-preview");
    const photoStatus = form.querySelector(".health-photo-count");
    const sources = Array.from(form.querySelectorAll("[data-photo-source]"));
    const closePreview = () => { preview.hidden = true; preview.querySelector("img").removeAttribute("src"); };
    preview.querySelector("button").onclick = closePreview;

    function refreshPhotos() {
      closePreview();
      photoStatus.textContent = busy ? "正在处理照片…" : `${photos.length} / ${photoLimit} 张`;
      sources.forEach(button => { button.disabled = busy || photos.length >= photoLimit; });
      save.disabled = busy;
      if (remove) remove.disabled = busy;
      gallery.replaceChildren();
      photos.forEach((data, index) => {
        const tile = el(`<div class="health-photo-tile"><button type="button" class="health-photo-thumb" aria-label="查看第 ${index + 1} 张照片"><img alt=""></button>
          <button type="button" class="health-photo-remove" aria-label="移除第 ${index + 1} 张照片">${ICONS.x}</button></div>`);
        const image = tile.querySelector("img");
        image.src = healthImageUrl(data, true);
        image.onerror = () => { image.alt = "照片暂不可用"; };
        tile.firstElementChild.onclick = () => {
          preview.querySelector("img").src = healthImageUrl(data);
          preview.hidden = false;
          preview.scrollIntoView?.({ block: "nearest" });
        };
        tile.lastElementChild.disabled = busy;
        tile.lastElementChild.onclick = () => {
          photos.splice(index, 1);
          if (data.sha256 && !photos.some(p => p.sha256 === data.sha256)) moveTokens.delete(data.sha256);
          setError("");
          refreshPhotos();
        };
        if (data.quality === "original" && record?.photos?.some(p => p.sha256 === data.sha256) &&
            window.AndroidBridge?.healthMediaMovePending?.(data.sha256)) {
          const move = el('<button type="button" class="health-action health-confirm-move">确认移动</button>');
          move.disabled = busy;
          move.onclick = () => {
            if (!window.AndroidBridge.healthReceiptsConfigured()) {
              toast("请先在设置 → 日常记录同步中授权回执目录。原图保留");
              return;
            }
            window.AndroidBridge.moveHealthMedia(data.sha256);
          };
          const keep = el('<button type="button" class="health-action health-confirm-move">保留原图</button>');
          keep.disabled = busy;
          keep.onclick = () => {
            window.AndroidBridge.forgetHealthMediaMove(data.sha256);
            move.remove();
            keep.remove();
            toast("已取消移动，原图保留");
          };
          tile.append(move, keep);
        }
        gallery.appendChild(tile);
      });
    }

    if (nativeHealthMedia()) {
      const move = fieldsByName.move;
      const quality = fieldsByName.quality;
      const help = form.querySelector(".health-quality p");
      quality.onchange = () => {
        move.disabled = quality.value !== "original";
        if (move.disabled) move.checked = false;
        help.hidden = !move.checked;
      };
      move.onchange = () => { help.hidden = !move.checked; };
    }
    sources.forEach(button => {
      const input = fieldsByName[button.dataset.photoSource];
      button.onclick = () => {
        if (!nativeHealthMedia()) return input.click();
        if (busy || photos.length >= photoLimit) return;
        busy = true;
        setError("");
        refreshPhotos();
        const finish = result => {
          if (window.__atlasHealthMedia !== finish) return;
          window.__atlasHealthMedia = null;
          if (!scr.isConnected) return;
          busy = false;
          try {
            if (result.status === "cancelled") return;
            if (result.status !== "ok" || !result.photos?.length ||
                photos.length + result.photos.length > photoLimit) throw new Error();
            const added = result.photos.map(cleanHealthPhoto);
            if (added.some(p => typeof p === "string")) throw new Error();
            photos = photos.concat(added);
            if (fieldsByName.move.checked && input.name === "gallery") {
              for (const photo of added) {
                const token = result.moves?.[photo.sha256];
                if (photo.quality === "original" && token) moveTokens.set(photo.sha256, token);
              }
              toast(result.moveUnavailable ? "部分照片不支持移动，原图保留" :
                "相册原图保留。保存后可重新打开记录确认移动");
            }
          } catch (_) { setError("未能添加照片，请检查存储空间和格式（单张最多 32 MiB、6400 万像素）"); }
          finally { refreshPhotos(); }
        };
        window.__atlasHealthMedia = finish;
        try {
          window.AndroidBridge.pickHealthMedia(input.name, fieldsByName.quality.value, photoLimit - photos.length,
            input.name === "gallery" && fieldsByName.move.checked && fieldsByName.quality.value === "original");
        } catch (_) { finish({status:"error"}); }
      };
      input.onchange = async () => {
        const files = Array.from(input.files || []);
        input.value = "";
        let processing = false;
        const processed = [];
        try {
          if (busy || !files.length) return;
          if (files.length > photoLimit - photos.length) {
            setError(`本条记录还能添加 ${photoLimit - photos.length} 张照片，请重新选择`);
            return;
          }
          setError("");
          busy = processing = true;
          refreshPhotos();
          for (const file of files) {
            processed.push(await encodeHealthPhoto(file));
            if (!scr.isConnected) return;
          }
          photos = photos.concat(processed);
        } catch (error) {
          if (scr.isConnected) setError(error.message);
        } finally {
          if (input.name === "camera") for (const file of files) {
            try { window.AndroidBridge?.releaseHealthCapture?.(file.name); } catch (_) {}
          }
          if (processing) {
            busy = false;
            if (scr.isConnected) refreshPhotos();
          }
        }
      };
    });
    refreshPhotos();
  }

  function commit(next, message) {
    const previous = state.health;
    state.health = next;
    if (!saveState()) {
      state.health = previous;
      setError("记录未写入，请重试或检查本机存储空间");
      haptic("error");
      return;
    }
    if (moveTokens.size && next.some(row => row.photos === photos)) {
      try { window.AndroidBridge.confirmHealthMediaMoves(JSON.stringify(Object.fromEntries(moveTokens))); }
      catch (_) { message = "已保存，未能申请移动。相册原图保留"; }
    }
    haptic("save");
    toast(message);
    back();
  }

  form.onsubmit = event => {
    event.preventDefault();
    if (busy || !scr.isConnected || !form.reportValidity()) return;
    const item = { id: record?.id || uid(), kind, at: fieldsByName.at.value };
    const note = (fieldsByName.note?.value ?? record?.note ?? "").trim();
    if (note) item.note = note.slice(0, 240);
    if (kind === "weight") item.weight = Number(fieldsByName.weight.value);
    if (kind === "meal") item.mealType = fieldsByName.mealType.value;
    if (kind === "progress") item.pose = fieldsByName.pose.value;
    if (kind === "measure") {
      item.measurements = Object.fromEntries(Object.keys(HEALTH_MEASURE_LABELS)
        .filter(name => fieldsByName[name].value).map(name => [name, Number(fieldsByName[name].value)]));
      if (!Object.keys(item.measurements).length) { setError("请填写至少一项围度"); return; }
    }
    if (kind === "progress" && !photos.length) { setError("请添加照片"); return; }
    if (kind === "meal" && !photos.length && !note) { setError("请添加照片或填写备注"); return; }
    if (photos.length) item.photos = photos;
    const records = state.health || [];
    if (record && !records.some(current => current.id === record.id)) { setError("这条记录已删除"); return; }
    commit(record ? records.map(current => current.id === record.id ? item : current) : [item, ...records], "日常记录已保存");
  };
  if (remove) remove.onclick = () => openConfirmSheet({
    title: "删除这条记录？",
    desc: `${healthTimeLabel(record.at)} 的${HEALTH_LABELS[kind]}记录及附带照片将删除。`,
    okText: "删除记录",
    danger: true,
    onOk: () => { if (scr.isConnected) commit((state.health || []).filter(item => item.id !== record.id), "日常记录已删除"); }
  });
}
