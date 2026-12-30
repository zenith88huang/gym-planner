const HEALTH_KINDS = ["weight","measure","meal","progress"];
const HEALTH_POSE_LABELS = {
  front: "正面自然", sideLeft: "左侧自然", sideRight: "右侧自然", back: "背面自然",
  frontFlex: "正面屈肘展肌", backFlex: "背面屈肘展肌",
  frontLatSpread: "正面展背", backLatSpread: "背面展背"
};
const HEALTH_LEGACY_SIDE_LABEL = "侧面自然（未区分左右）";
const HEALTH_PHOTO_PREFIX = "data:image/jpeg;base64,";
const HEALTH_MEASURE_KEYS = ["chest","waist","armL","armR","thighL","thighR","calfL","calfR"];

function validHealthPose(pose, allowLegacy = true) {
  return (allowLegacy && pose === "side") ||
    (typeof pose === "string" && Object.prototype.hasOwnProperty.call(HEALTH_POSE_LABELS, pose));
}

function cleanHealthPhoto(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const {sha256,bytes,width,height,quality}=value;
    if (typeof sha256!=="string" || !/^[a-f0-9]{64}$/.test(sha256) ||
        ![bytes,width,height].every(n=>Number.isSafeInteger(n)&&n>0) ||
        bytes>32*1024*1024 || width*height>64000000 || Math.max(width,height)>65535 ||
        !["original","compact","legacy"].includes(quality) || Object.keys(value).length!==5) {
      throw new Error("照片索引无效");
    }
    return {sha256,bytes,width,height,quality};
  }
  if (typeof value !== "string" || !value.startsWith(HEALTH_PHOTO_PREFIX) || value.length > 246000) {
    throw new Error("照片格式无效");
  }
  const raw = atob(value.slice(HEALTH_PHOTO_PREFIX.length));
  const b = i => raw.charCodeAt(i);
  if (raw.length > 180 * 1024 || b(0) !== 255 || b(1) !== 216 ||
      b(raw.length-2) !== 255 || b(raw.length-1) !== 217) throw new Error("照片格式无效");
  const parts = [raw.slice(0,2)];
  let dimensions = false;
  for (let i=2; i+4<=raw.length;) {
    const marker=b(i+1), length=b(i+2)*256+b(i+3), end=i+2+length;
    if (b(i)!==255 || length<2 || end>=raw.length) break;
    if (marker===192 && length>=8) {
      const height=b(i+5)*256+b(i+6), width=b(i+7)*256+b(i+8);
      if (!height || !width || Math.max(height,width)>1280) break;
      dimensions=true;
    }
    if (marker===218 && dimensions) {
      for (let j=end;j<raw.length-2;j++) {
        if (b(j)===255 && b(++j)!==0 && !(b(j)>=208 && b(j)<=215)) throw new Error("照片含额外分段");
      }
      parts.push(raw.slice(i));
      return HEALTH_PHOTO_PREFIX+btoa(parts.join(""));
    }
    if (marker!==254 && !(marker>=224 && marker<=239)) parts.push(raw.slice(i,end));
    i=end;
  }
  throw new Error("照片格式无效");
}

function normalizeHealth(records, transfer = false) {
  if (!Array.isArray(records) || records.length>10000) throw new Error("日常记录结构无效");
  const ids=new Set();
  let bytes=0;
  const validNumber = value => typeof value==="number" && value>0 && value<=999.9;
  const result=records.map(record=>{
    const {id,kind,at}=record||{};
    const time=typeof at==="string"&&at.length===16?Date.parse(at+":00Z"):NaN;
    if (typeof id!=="string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(id) || ids.has(id) ||
        !HEALTH_KINDS.includes(kind) || !Number.isFinite(time) || new Date(time).toISOString().slice(0,16)!==at) {
      throw new Error("日常记录结构无效");
    }
    ids.add(id);
    const entry={id,kind,at};
    if (typeof record.note==="string" && record.note.trim()) {
      if (record.note.length>240) throw new Error("说明超过 240 字");
      entry.note=record.note;
    }
    if (kind==="weight") {
      if (!validNumber(record.weight)) throw new Error("晨重无效");
      entry.weight=record.weight;
    }
    if (kind==="measure") {
      entry.measurements=Object.fromEntries(HEALTH_MEASURE_KEYS.filter(key=>validNumber(record.measurements?.[key]))
        .map(key=>[key,record.measurements[key]]));
      if (!Object.keys(entry.measurements).length) throw new Error("请至少填写一项围度");
    }
    if (kind==="meal" || kind==="progress") {
      if (kind==="meal") {
        if (!["meal","snack","drink","supplement"].includes(record.mealType)) throw new Error("餐食分类无效");
        entry.mealType=record.mealType;
      } else {
        if (!validHealthPose(record.pose)) throw new Error("照片分类无效");
        entry.pose=record.pose;
      }
      const photos=record.photos??[];
      if (!Array.isArray(photos) || photos.length>(kind==="meal"?6:1)) throw new Error("照片数量无效");
      entry.photos=photos.map(photo=>{
        const clean=cleanHealthPhoto(photo);
        if (typeof clean==="string") bytes+=clean.length;
        return clean;
      });
      if (!entry.photos.length && !transfer && (kind==="progress" || !entry.note)) throw new Error("请添加照片或说明");
    }
    return entry;
  });
  if (bytes>8*1024*1024) throw new Error("照片超过 8 MiB，可先导出完整备份再清理");
  return result;
}

function previousProgressPhoto(records, current) {
  if (current.pose === "side") return undefined;
  let previous;
  for (const candidate of records) {
    if (candidate.kind !== "progress" || candidate.pose !== current.pose || candidate.id === current.id ||
        candidate.at >= current.at || !candidate.photos?.length) continue;
    // Several backfilled records can share one minute. Use the ID to break ties consistently.
    if (!previous || candidate.at > previous.at || (candidate.at === previous.at && candidate.id < previous.id)) {
      previous = candidate;
    }
  }
  return previous;
}

if (typeof module!=="undefined") module.exports={HEALTH_KINDS,HEALTH_PHOTO_PREFIX,normalizeHealth};
