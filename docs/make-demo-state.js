// ============================================================
// 生成演示数据（给录屏/做视频用）
// 用法：node docs/make-demo-state.js
// 输出：docs/video-demo-state.json
// 日期以「运行当天」为今天往前推（今天一条 + 前 3 周若干条），
// 保证日历、统计、记录页、动作详情都有内容。
// 只用 Node 自带模块 + 项目自己的 data.js / store.js，不依赖浏览器。
// ============================================================
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");

// 模拟浏览器最小环境（与 test.js 一致）
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] || null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.document = {
  createElement() { return { click() {} }; },
  getElementById() { return null; },
  body: { appendChild() {} }
};

const src = fs.readFileSync(path.join(ROOT, "data.js"), "utf8") + "\n" +
  fs.readFileSync(path.join(ROOT, "store.js"), "utf8") + "\n" +
  ";({ defaultState, addExercise, createDraft, activateDraftEntry, finalizeDraft, recalcPRs, setExerciseUnit, statsOverview, getState: () => state })";
const api = eval(src);

// ---------- 动作库（7 个部位 17 个动作，含片单位与自重动作） ----------
const EXS = [
  ["胸", "杠铃卧推", "kg"], ["胸", "上斜哑铃卧推", "kg"], ["胸", "器械夹胸", "片"],
  ["背", "引体向上", "kg"], ["背", "高位下拉", "kg"], ["背", "杠铃划船", "kg"],
  ["肩", "坐姿哑铃推举", "kg"], ["肩", "哑铃侧平举", "片"],
  ["肱二", "杠铃弯举", "kg"], ["肱二", "哑铃弯举", "kg"],
  ["肱三", "绳索下压", "kg"], ["肱三", "仰卧杠铃臂屈伸", "kg"],
  ["腿", "杠铃深蹲", "kg"], ["腿", "腿举", "kg"], ["腿", "坐姿腿屈伸", "片"],
  ["腹", "悬垂举腿", "kg"], ["腹", "卷腹", "kg"]
];
EXS.forEach(([part, name, unit]) => {
  const r = api.addExercise(part, name);
  if (r.err) throw new Error(name + " 添加失败: " + r.err);
  if (unit !== "kg") api.setExerciseUnit(r.ex.id, unit, name);
});

// ---------- 训练会话（ago = 距今几天；sets: [重量, 次数, RIR]） ----------
const PUSH = ["胸", "肩", "肱三", "腹"];
const PULL = ["背", "肱二", "腹"];
const LEGS = ["腿", "腹"];
const SESSIONS = [
  { ago: 24, parts: PUSH, dur: 58, ex: [
    { name: "杠铃卧推", sets: [[40, 12, 2], [40, 12, 1], [40, 10, null]] },
    { name: "上斜哑铃卧推", sets: [[24, 10, null], [24, 10, 1], [24, 9, null]] },
    { name: "坐姿哑铃推举", sets: [[16, 10, null], [16, 10, null], [16, 9, null]] },
    { name: "哑铃侧平举", sets: [[4, 15, null], [4, 15, null], [4, 13, null]] },
    { name: "绳索下压", sets: [[25, 12, null], [25, 12, null], [25, 10, null]] },
    { name: "悬垂举腿", sets: [[0, 15, null], [0, 15, null], [0, 12, null]] }
  ]},
  { ago: 21, parts: PULL, dur: 52, ex: [
    { name: "引体向上", sets: [[0, 10, null], [0, 8, null], [0, 7, null]] },
    { name: "高位下拉", sets: [[45, 12, null], [45, 12, null], [45, 10, null]] },
    { name: "杠铃划船", sets: [[50, 10, null], [50, 10, 1], [50, 9, null]] },
    { name: "杠铃弯举", sets: [[20, 10, null], [20, 10, null], [20, 9, null]] },
    { name: "卷腹", sets: [[0, 20, null], [0, 20, null], [0, 18, null]] }
  ]},
  { ago: 18, parts: LEGS, dur: 55, ex: [
    { name: "杠铃深蹲", sets: [[60, 10, 2], [60, 10, 1], [60, 8, null]] },
    { name: "腿举", sets: [[100, 12, null], [100, 12, null], [100, 12, null]] },
    { name: "坐姿腿屈伸", sets: [[5, 15, null], [5, 15, null], [5, 13, null]] },
    { name: "悬垂举腿", sets: [[0, 16, null], [0, 14, null], [0, 12, null]] }
  ]},
  { ago: 14, parts: PUSH, dur: 56, ex: [
    { name: "杠铃卧推", sets: [[42.5, 12, 2], [42.5, 11, 1], [42.5, 9, null]] },
    { name: "器械夹胸", sets: [[5, 12, null], [5, 12, null], [5, 11, null]] },
    { name: "坐姿哑铃推举", sets: [[18, 10, null], [18, 9, null], [18, 8, null]] },
    { name: "绳索下压", sets: [[27.5, 11, null], [27.5, 10, null], [27.5, 10, null]] },
    { name: "悬垂举腿", sets: [[0, 16, null], [0, 15, null], [0, 12, null]] }
  ]},
  { ago: 11, parts: PULL, dur: 50, ex: [
    { name: "引体向上", sets: [[0, 11, null], [0, 9, null], [0, 8, null]] },
    { name: "高位下拉", sets: [[47.5, 12, null], [47.5, 11, null], [47.5, 10, null]] },
    { name: "杠铃划船", sets: [[52.5, 10, null], [52.5, 10, null], [52.5, 10, null]] },
    { name: "哑铃弯举", sets: [[12, 12, null], [12, 11, null], [12, 10, null]] },
    { name: "卷腹", sets: [[0, 22, null], [0, 20, null], [0, 18, null]] }
  ]},
  { ago: 8, parts: LEGS, dur: 57, ex: [
    { name: "杠铃深蹲", sets: [[62.5, 10, null], [62.5, 10, 1], [62.5, 9, null]] },
    { name: "腿举", sets: [[110, 12, null], [110, 12, null], [110, 11, null]] },
    { name: "坐姿腿屈伸", sets: [[6, 14, null], [6, 13, null], [6, 12, null]] },
    { name: "悬垂举腿", sets: [[0, 18, null], [0, 15, null], [0, 14, null]] }
  ]},
  { ago: 5, parts: PUSH, dur: 60, ex: [
    { name: "杠铃卧推", sets: [[45, 10, 1], [45, 9, 0], [45, 8, null]] },
    { name: "上斜哑铃卧推", sets: [[26, 10, null], [26, 9, null], [26, 8, null]] },
    { name: "器械夹胸", sets: [[6, 13, null], [6, 12, null], [6, 11, null]] },
    { name: "绳索下压", sets: [[30, 10, null], [30, 10, null], [30, 9, null]] },
    { name: "悬垂举腿", sets: [[0, 18, null], [0, 16, null], [0, 14, null]] }
  ]},
  { ago: 2, parts: PULL, dur: 54, ex: [
    { name: "引体向上", sets: [[0, 12, null], [0, 10, null], [0, 9, null]] },
    { name: "高位下拉", sets: [[50, 11, null], [50, 10, null], [50, 10, null]] },
    { name: "杠铃划船", sets: [[55, 10, null], [55, 9, null], [55, 9, null]] },
    { name: "杠铃弯举", sets: [[22.5, 10, null], [22.5, 9, null], [22.5, 8, null]] },
    { name: "哑铃弯举", sets: [[13, 12, null], [13, 11, null], [13, 10, null]] },
    { name: "卷腹", sets: [[0, 24, null], [0, 22, null], [0, 20, null]] }
  ]},
  { ago: 0, parts: PUSH, dur: 57, ex: [
    { name: "杠铃卧推", sets: [[45, 12, 2], [45, 11, 1], [45, 9, null]] },
    { name: "上斜哑铃卧推", sets: [[26, 11, null], [26, 10, null], [26, 9, null]] },
    { name: "器械夹胸", sets: [[6, 14, null], [6, 13, null], [6, 12, null]] },
    { name: "绳索下压", sets: [[30, 12, null], [30, 11, null], [30, 10, null]] },
    { name: "悬垂举腿", sets: [[0, 20, null], [0, 18, null], [0, 15, null]] }
  ]}
];

const now = new Date();
function p2(n) { return String(n).padStart(2, "0"); }
function dstr(d) { return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }

const logs = [];
SESSIONS.forEach((s, si) => {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - s.ago, 12);
  const draft = api.createDraft(s.parts, dstr(day));
  s.ex.forEach(item => {
    const entry = draft.entries.find(e => e.name === item.name);
    if (!entry) throw new Error("找不到动作: " + item.name);
    api.activateDraftEntry(draft, entry.id);          // 激活顺序 = 训练顺序
    entry.sets = item.sets.map(([w, r, rir], k) => ({
      setNo: k + 1, weight: w, reps: r, rir: rir === undefined ? null : rir,
      done: true, skipped: false
    }));
  });
  const log = api.finalizeDraft(draft);
  if (!log) throw new Error("第 " + (si + 1) + " 次训练生成失败");
  const t0 = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 18, 0, 0).getTime();
  log.openedAt = t0;
  log.startAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12, 0, 0).getTime();
  log.endAt = t0 + s.dur * 60000;
  log.durationMin = s.dur;
  log.durationCapped = false;
  logs.push(log);
});

const st = api.getState();
st.logs = logs.sort((a, b) => b.startAt - a.startAt);
st.draft = null;
st.ui = { part: "胸" };
api.recalcPRs();

const out = api.getState();
const ov = api.statsOverview();
const outFile = path.join(__dirname, "video-demo-state.json");
fs.writeFileSync(outFile, JSON.stringify(out));
console.log("已生成:", outFile);
console.log("动作:", out.exercises.length, "| 训练:", ov.sessions, "次 /", ov.days, "天 | 组数:", ov.totalSets,
  "| 容量:", Math.round(ov.volumeKg), "kg | 片组:", ov.plateSets, "| PR:", out.logs.reduce((n, l) => n + (l.summary.pr || 0), 0));
console.log("最近一次:", out.logs[0].date, out.logs[0].parts.join(" + "), "|", out.logs[0].entries.map(e => e.name).join("、"));
