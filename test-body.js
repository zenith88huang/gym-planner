// 测试主体（与 data.js / store.js 拼接在同一作用域中 eval）

let pass = 0, fail = 0;
function ok(cond, msg){ if(cond){pass++} else {fail++; console.log("FAIL:", msg)} }

// 测试用：生成草稿并把全部动作激活（真实流程里是逐个双击）
function draftActivated(parts, date) {
  const d = createDraft(parts, date);
  d.entries.forEach(e => activateDraftEntry(d, e.id));
  return d;
}

// 1. 部位与预设词库
ok(PARTS.length === 7, "部位数量应为 7: " + PARTS.length);
ok(PARTS.join(",") === "胸,背,肩,肱二,肱三,腿,腹", "部位顺序/命名错误: " + PARTS.join(","));
let total = 0;
for (const p of PARTS) {
  ok(Array.isArray(PRESETS[p]) && PRESETS[p].length >= 12, p + " 预设数量不足: " + (PRESETS[p]||[]).length);
  total += PRESETS[p].length;
}
ok(total >= 230, "预设总数不足: " + total);
console.log("预设总数:", total);

// 2. 拼音首字母长度校验（剔除消歧数字后应与名称等长）
let pyBad = [];
for (const p of PARTS) for (const [n, py] of PRESETS[p]) {
  const clean = py.replace(/[^a-z]/g,"");
  if (clean.length !== n.length) pyBad.push(n + "=" + py);
}
ok(pyBad.length === 0, "拼音长度不匹配: " + pyBad.slice(0,5).join(","));

// 3. 训练日预设
ok(DAY_PRESETS.length === 4 && DAY_PRESETS[3].key === "support", "训练日预设应含补强");
ok(DAY_PRESETS[0].parts.join(",") === "胸,肩,肱三,腹", "推日部位错误: " + DAY_PRESETS[0].parts.join(","));
ok(DAY_PRESETS[1].parts.join(",") === "背,肱二,腹", "拉日部位错误");
ok(DAY_PRESETS[2].parts.join(",") === "腿,腹", "腿日部位错误");
ok(CUSTOM_DEFAULT_PARTS.join(",") === "肩,肱二,肱三,腹", "自定义默认勾选错误");

// 4. 新增/删除动作
let r = addExercise("胸", "哑铃上斜卧推");
ok(!r.err, "添加预设动作失败");
ok(addExercise("胸", "哑铃上斜卧推").err === "该动作已存在", "重复添加未拦截");
ok(addExercise("胸", "  ").err === "名称不能为空", "空名称未拦截");
ok(r.ex.patterns === undefined, "动作不应再有 patterns 字段");

// 5. 旧数据迁移：臂 → 肱二/肱三、核心 → 腹、patterns 丢弃
const migrated = normalizeState({
  exercises: [
    { id: "a", part: "臂", name: "杠铃弯举", patterns: [{ id: "p", sets: [{ reps: 10, weight: 20 }] }] },
    { id: "b", part: "臂", name: "绳索下压" },
    { id: "c", part: "核心", name: "卷腹" }
  ],
  logs: []
});
ok(migrated.version === 4, "版本号未升到 4: " + migrated.version);
ok(migrated.exercises[0].part === "肱二", "弯举应归肱二: " + migrated.exercises[0].part);
ok(migrated.exercises[1].part === "肱三", "下压应归肱三: " + migrated.exercises[1].part);
ok(migrated.exercises[2].part === "腹", "核心应改名腹: " + migrated.exercises[2].part);
ok(migrated.exercises[0].patterns === undefined, "旧 patterns 未清除");

// 6. 排序：首字母排序已移除，只按添加（自定义）顺序
addExercise("胸", "杠铃卧推");
addExercise("胸", "俯卧撑");
ok(state.sortMode === undefined, "sortMode 应已移除: " + state.sortMode);
ok(exercisesOfPart("胸")[0].name === "哑铃上斜卧推", "应按添加顺序: " + exercisesOfPart("胸").map(e=>e.name).join(","));

// 7. 中文组名与日期格式
ok(groupName(0)==="组一" && groupName(2)==="组三" && groupName(9)==="组十", "组名错误");
ok(fmtDateShort("2026-11-05") === "11月5日", "日期格式错误: " + fmtDateShort("2026-11-05"));

// 8. 空历史生成草稿：3 组空白
const d1 = createDraft(["胸"], "2026-11-20");
ok(d1.date === "2026-11-20", "草稿日期未采用传入值");
ok(d1.entries.length === 3, "草稿条目数应等于该部位动作数: " + d1.entries.length);
ok(d1.entries[0].sets.length === 3, "无历史时应生成 3 组");
ok(d1.entries[0].sets[0].reps === 0 && d1.entries[0].sets[0].weight === 0, "无历史时应为空白组");

// 9. 有历史时按上次预填
const lg = {
  id: "lg1", date: "2026-11-20", startAt: new Date("2026-11-20T12:00:00").getTime(),
  parts: ["胸"],
  entries: [{ exerciseId: d1.entries[0].exerciseId, name: d1.entries[0].name, part: "胸", unit: "kg",
    sets: [
      { setNo: 1, weight: 40, reps: 12, rir: 2, done: true },
      { setNo: 2, weight: 40, reps: 11, rir: null, done: true }
    ] }]
};
lg.summary = { sets: 2, exercises: 1, volumeKg: Math.round(40 * 23), pr: 0 };
state.logs = [lg];
const d2 = createDraft(["胸"], "2026-11-25");
const e2 = d2.entries.find(en => en.exerciseId === d1.entries[0].exerciseId);
ok(e2.sets.length === 2, "应沿用上次组数: " + e2.sets.length);
ok(e2.sets[0].reps === 12 && e2.sets[0].weight === 40, "应沿用上次次数与重量");
ok(e2.sets[0].rir === 2 && e2.sets[1].rir === null, "RIR 未沿用");

// 9.1 组数可现场增删（上次 2 组，这次练 4 组）
const addA = addSetToEntry(e2);
ok(e2.sets.length === 3 && addA.setNo === 3, "加一组后组数应为 3: " + e2.sets.length);
ok(addA.weight === 40, "新增组应沿用上一组重量: " + addA.weight);
ok(addA.reps === 11, "超出历史组数时，次数应沿用最后一组: " + addA.reps);
ok(addA.done === false && addA.skipped === false, "新增组应为未完成状态");
e2.sets[2].reps = 9; e2.sets[2].done = true;
const addB = addSetToEntry(e2);
ok(addB.reps === 9 && addB.weight === 40, "再加一组应沿用本次最后一组");
ok(e2.sets.length === 4, "应能加到 4 组: " + e2.sets.length);

// 9.2 删组后组号重排，且至少保留一组
ok(removeSetFromEntry(e2, 1) === true, "删除第 2 组失败");
ok(e2.sets.length === 3, "删组后应剩 3 组: " + e2.sets.length);
ok(e2.sets.map(s => s.setNo).join(",") === "1,2,3", "组号未重排: " + e2.sets.map(s => s.setNo).join(","));
ok(e2.sets[1].reps === 9, "删组后剩余数据错位");
ok(removeSetFromEntry(e2, 0) && removeSetFromEntry(e2, 0), "连续删组失败");
ok(removeSetFromEntry(e2, 0) === false, "只剩一组时不应允许删除");
ok(e2.sets.length === 1, "至少保留一组");
// 9.3 D-12 撤销：按原索引插回、组号重排、值/完成态保留、越界夹到末尾
const undoEntry = { sets: [
  { setNo: 1, weight: 40, reps: 12, rir: 2, done: true },
  { setNo: 2, weight: 40, reps: 11, rir: null, done: true }
] };
removeSetFromEntry(undoEntry, 0);
ok(restoreSetToEntry(undoEntry, 0, { setNo: 1, weight: 40, reps: 12, rir: 2, done: true }) === true,
  "撤销应能把删除的组插回");
ok(undoEntry.sets.length === 2 && undoEntry.sets[0].reps === 12 && undoEntry.sets[0].done === true,
  "撤销后应保留原组的次数/完成态: " + JSON.stringify(undoEntry.sets));
ok(undoEntry.sets.map(s => s.setNo).join(",") === "1,2", "撤销后组号应重排");
ok(restoreSetToEntry(undoEntry, 99, { setNo: 0, weight: 0, reps: 5, rir: null, done: false }) === true &&
  undoEntry.sets[undoEntry.sets.length - 1].setNo === 3, "越界索引应夹到末尾并重排");

// 10. 历史最大容量 + 趋势序列
const best = exerciseMaxVolume(e2.exerciseId, e2.name);
ok(best && best.volumeKg === 920, "最大容量计算错误: " + (best && best.volumeKg));
ok(best.date === "2026-11-20", "最大容量日期错误");
ok(/40kg×12/.test(best.setsText), "组数分配文本错误: " + best.setsText);
const series = exerciseVolumeSeries(e2.exerciseId, e2.name, 8);
ok(series.length === 1 && series[0].volumeKg === 920, "趋势序列错误");

// 11. 复制文本
const txt = buildLogsText([lg]);
ok(/动作/.test(txt) && /组数/.test(txt) && /重量/.test(txt) && /次数/.test(txt), "复制文本缺列头:\n" + txt);
ok(/哑铃上斜卧推|杠铃卧推/.test(txt), "复制文本缺动作名:\n" + txt);
ok(/40 kg/.test(txt) && /12 \/ 11/.test(txt), "复制文本重量/次数错误:\n" + txt);
ok(buildLogsText([]) === "", "空记录应返回空文本");

// 12. 持久化
saveState();
const raw = JSON.parse(localStorage.getItem("gymPlanner.v1"));
ok(raw.exercises.length === 3, "持久化数量错误: " + raw.exercises.length);
ok(raw.version === 4, "持久化版本错误");

// 13. 训练时长：首次激活才开始计时，异常跨天要封顶
{
  const fresh = createDraft(["胸"], "2026-11-25");
  ok(fresh.openedAt === null, "新草稿不应提前开始计时: " + fresh.openedAt);
  ok(Array.isArray(fresh.activeIds) && fresh.activeIds.length === 0, "新草稿不应有已激活动作");
  const en0 = fresh.entries[0];
  en0.sets[0].weight = 40; en0.sets[0].reps = 10; en0.sets[0].done = true;
  ok(finalizeDraft(fresh) === null, "没激活的动作不应进记录");
}
{
  const dTrip = draftActivated(["胸"], "2026-11-25");
  const en = dTrip.entries[0];
  en.sets[0].weight = 40; en.sets[0].reps = 10; en.sets[0].done = true;
  ok(typeof dTrip.openedAt === "number" && dTrip.openedAt > 0, "首次激活后应设置 openedAt");
  ok(dTrip.openedAt !== dTrip.startedAt, "openedAt 应是真实开始时间，与训练日期分开");
  const lgTrip = finalizeDraft(dTrip);
  ok(lgTrip.durationMin >= 1 && lgTrip.durationMin <= 2, "刚开就结束的时长应约 1 分钟: " + lgTrip.durationMin);
  ok(typeof lgTrip.endAt === "number", "记录缺少 endAt");
}
{
  const dOld = draftActivated(["胸"], "2026-11-24");
  dOld.openedAt = Date.now() - 47 * 3600 * 1000;     // 47 小时前开的草稿
  const en = dOld.entries[0];
  en.sets[0].weight = 40; en.sets[0].reps = 8; en.sets[0].done = true;
  const lgOld = finalizeDraft(dOld);
  ok(lgOld.durationMin === 300, "跨天长草稿的时长应封顶 300: " + lgOld.durationMin);
  ok(lgOld.durationCapped === true, "应标记为已封顶");
}

// 14. 激活 / 取消激活 / 排序（顺序 = 双击顺序）
{
  const d = createDraft(["胸", "肱二"], "2026-11-25");
  const n0 = d.entries.length;
  ok(n0 >= 2, "两个部位至少应有两条动作: " + n0);
  const ids = d.entries.map(e => e.id);
  ok(ids.every(Boolean) && new Set(ids).size === ids.length, "动作条目 id 不稳定或重复");

  // 激活顺序决定训练顺序
  ok(activateDraftEntry(d, ids[1]) === true, "激活失败");
  ok(d.activeIds.join(",") === ids[1], "激活后顺序错误");
  ok(activateDraftEntry(d, ids[0]) === true, "再激活一个失败");
  ok(d.activeIds.join(",") === ids[1] + "," + ids[0], "激活顺序应为双击顺序: " + d.activeIds.join(","));
  ok(activateDraftEntry(d, ids[1]) === false, "重复激活应返回 false");
  ok(typeof d.openedAt === "number", "首次激活应开始计时");

  // 拖动重排只动 activeIds
  ok(reorderActiveEntries(d, [ids[0], ids[1]]) === true, "重排返回失败");
  ok(d.activeIds.join(",") === ids[0] + "," + ids[1], "重排结果错误");
  ok(d.entries.map(e => e.id).join(",") === ids.join(","), "重排不应改动候选池顺序");

  // 取消激活：退回候选池，entry 仍在
  ok(deactivateDraftEntry(d, ids[0]) === true, "取消激活失败");
  ok(d.activeIds.join(",") === ids[1], "取消后 activeIds 错误");
  ok(d.entries.length === n0, "取消激活不应删掉条目");
  ok(deactivateDraftEntry(d, "不存在") === false, "取消不存在的动作应返回 false");

  // 未激活的动作不进记录
  d.entries.forEach(e => { e.sets[0].weight = 30; e.sets[0].reps = 10; e.sets[0].done = true; });
  const lgA = finalizeDraft(d);
  ok(lgA && lgA.entries.length === 1 && lgA.entries[0].id === ids[1], "只应记录已激活的动作");
}

// 15. 片单位：容量按片次，不与 kg 相加
{
  const exP = addExercise("胸", "器械侧平举").ex;
  exP.unit = "片";
  const d = draftActivated(["胸"], "2026-11-25");
  const en = d.entries.find(e => e.exerciseId === exP.id);
  ok(en && en.unit === "片", "草稿条目应沿用动作单位");
  en.sets = [
    { setNo: 1, weight: 4, reps: 15, rir: null, done: true },
    { setNo: 2, weight: 4, reps: 13, rir: null, done: true }
  ];
  const lgP = finalizeDraft(d);
  const eP = lgP.entries.find(e => e.exerciseId === exP.id);
  ok(entryVolumeRaw(eP) === 112, "片数×次数应为 112: " + entryVolumeRaw(eP));
  ok(entryVolumeKg(eP) === 0, "片单位不应折算成 kg");
  ok(/片次/.test(entryVolumeDisplay(eP).text), "片单位容量文本应为片次");
  ok(lgP.summary.plateVolume === 112 && lgP.summary.plateSets === 2, "总结未单独统计片");
  ok(unitLabel("片") === "片" && unitLabel("lbs") === "lbs" && unitLabel("kg") === "kg", "单位标签错误");
}

// 16. 改单位全局生效：动作库 + 历史记录 + summary 容量重算
{
  state.logs = [];
  const ex = state.exercises[0];
  ex.unit = "kg";
  const d = draftActivated(["胸"], "2026-11-25");
  const en = d.entries.find(e => e.exerciseId === ex.id);
  en.sets = [{ setNo: 1, weight: 40, reps: 10, rir: 1, done: true }];
  const lgU = finalizeDraft(d);
  state.logs.unshift(lgU);
  ok(lgU.summary.volumeKg === 400, "改单位前容量应为 400: " + lgU.summary.volumeKg);
  ok(setExerciseUnit(ex.id, "片") === 1, "改单位应同步 1 条历史");
  ok(ex.unit === "片", "动作单位未改");
  ok(state.logs[0].entries.find(e => e.exerciseId === ex.id).unit === "片", "历史记录单位未同步");
  ok(state.logs[0].summary.volumeKg === 0, "改片后不应再有 kg 容量: " + state.logs[0].summary.volumeKg);
  ok(state.logs[0].summary.plateVolume === 400, "改片后容量应转为片次: " + state.logs[0].summary.plateVolume);
  ok(setExerciseUnit(ex.id, "kg") === 1, "改回 kg 失败");
  ok(state.logs[0].summary.volumeKg === 400 && state.logs[0].summary.plateVolume === 0, "改回 kg 后容量未还原");
}

// 17. 复制文本：RIR 列 + 本次时长
{
  const lg2 = {
    id: "lg2", date: "2026-11-26", startAt: Date.now(), durationMin: 62,
    parts: ["胸"],
    entries: [{ id: "e1", exerciseId: "x", name: "杠铃卧推", part: "胸", unit: "kg",
      sets: [
        { setNo: 1, weight: 40, reps: 12, rir: 2, done: true },
        { setNo: 2, weight: 40, reps: 11, rir: null, done: true }
      ] }]
  };
  const t2 = buildLogsText([lg2]);
  ok(/RIR/.test(t2), "复制文本缺 RIR 列:\n" + t2);
  ok(/1h02m/.test(t2), "复制文本缺时长（1h02m）:\n" + t2);
  ok(/2 \/ -/.test(t2), "RIR 未记录的那组应写 -:\n" + t2);
  const t3 = buildLogsText([{ id: "lg3", date: "2026-11-26", startAt: Date.now(), parts: ["胸"],
    entries: [{ id: "e2", exerciseId: "y", name: "深蹲", part: "腿", unit: "kg",
      sets: [{ setNo: 1, weight: 60, reps: 5, rir: null, done: true }] }] }]);
  ok(!/min|h\d\d/.test(t3), "没有时长时不应硬塞时间");
  ok(/\n深蹲\s+1\s+60 kg\s+5\s*$/.test(t3), "无 RIR 时行尾不应留空列:\n" + t3);
}

// 18. 部位自检：标题只保留实际有记录的部位
{
  const base = { startAt: Date.now(), openedAt: Date.now() - 40 * 60000 };
  const d1m = Object.assign({ id: "dm1", date: "2026-11-27", parts: ["胸", "腹", "肱二"], entries: [
    { id: "em1", exerciseId: "q", name: "杠铃卧推", part: "胸", unit: "kg",
      sets: [{ setNo: 1, weight: 40, reps: 10, rir: null, done: true }] }
  ] }, base);
  const lgM = finalizeDraft(d1m);
  ok(lgM.parts.join(",") === "胸", "没练的部位应从标题移除: " + lgM.parts.join(","));

  // 反向：草稿里的部位列表漏了实际练的部位 → 补上，别丢信息
  const d2m = Object.assign({ id: "dm2", date: "2026-11-27", parts: ["腹"], entries: [
    { id: "em2", exerciseId: "q", name: "杠铃卧推", part: "胸", unit: "kg",
      sets: [{ setNo: 1, weight: 40, reps: 10, rir: null, done: true }] }
  ] }, base);
  const lgM2 = finalizeDraft(d2m);
  ok(lgM2.parts.join(",") === "胸", "实际练的部位应被补进标题: " + lgM2.parts.join(","));

  // 顺序保持原选中顺序
  const d3m = Object.assign({ id: "dm3", date: "2026-11-27", parts: ["背", "胸"], entries: [
    { id: "em3", exerciseId: "q1", name: "杠铃卧推", part: "胸", unit: "kg", sets: [{ setNo: 1, weight: 40, reps: 10, rir: null, done: true }] },
    { id: "em4", exerciseId: "q2", name: "引体向上", part: "背", unit: "kg", sets: [{ setNo: 1, weight: 0, reps: 8, rir: null, done: true }] }
  ] }, base);
  const lgM3 = finalizeDraft(d3m);
  ok(lgM3.parts.join(",") === "背,胸", "部位顺序应按选中的顺序: " + lgM3.parts.join(","));
}

// 19. 自重动作：重量 0 也要能记，容量显示「自重」，趋势退回次数
{
  const exB = addExercise("腹", "悬垂举腿").ex;
  const dB = draftActivated(["腹"], "2026-11-27");
  const enB = dB.entries.find(e => e.exerciseId === exB.id);
  ok(!!enB, "草稿里没有新建的腹动作");
  enB.sets = [
    { setNo: 1, weight: 0, reps: 15, rir: null, done: true },
    { setNo: 2, weight: 0, reps: 12, rir: null, done: true }
  ];
  const lgB = finalizeDraft(dB);
  ok(lgB.summary.sets === 2, "自重动作的组数应照算: " + lgB.summary.sets);
  ok(entryVolumeDisplay(enB).text === "自重", "自重动作容量应显示「自重」: " + entryVolumeDisplay(enB).text);
  state.logs.unshift(lgB);
  const bestB = exerciseMaxVolume(exB.id, exB.name);
  ok(!!bestB && bestB.isBodyweight === true, "自重动作应退化成「最近一次」");
  ok(bestB.volumeText === "自重", "自重动作最大容量文本错误: " + bestB.volumeText);
  ok(bestB.setsText === "15 / 12", "自重动作应只列次数: " + bestB.setsText);
  const serB = exerciseVolumeSeries(exB.id, exB.name, 8);
  ok(serB.length === 1 && serB[0].volumeText === "27 次", "自重趋势应用总次数: " + (serB[0] && serB[0].volumeText));
}

// 20. 同日期归并（记录页一卡一天）
{
  state.logs = [];
  const mk = (date, entries, dur, openedAgoH) => ({
    id: "L" + date + entries.length, date: date, startAt: new Date(date + "T12:00:00").getTime(),
    openedAt: Date.now() - openedAgoH * 3600 * 1000,
    durationMin: dur, parts: entries.map(e => e.part),
    entries: entries.map((e, i) => ({
      id: "en" + date + i, exerciseId: "q", name: "杠铃卧推", part: e.part, unit: "kg",
      sets: e.reps.map((r, k) => ({ setNo: k + 1, weight: r[0], reps: r[1], rir: null, done: true }))
    }))
  });
  state.logs = [
    mk("2026-11-28", [{ part: "胸", reps: [[45, 9], [45, 8]] }], 30, 2),          // 当天第 2 次（更新）
    mk("2026-11-28", [{ part: "胸", reps: [[40, 12], [40, 11], [40, 9]] }], 50, 10),// 当天第 1 次
    mk("2026-11-26", [{ part: "背", reps: [[60, 10]] }], 40, 48)
  ].sort((a, b) => b.startAt - a.startAt);

  const days = groupLogsByDate(state.logs);
  ok(days.length === 2, "同一天应归并成一组: " + days.length);
  ok(days[0].date === "2026-11-28" && days[1].date === "2026-11-26", "归并后日期应新→旧: " + days.map(d => d.date).join(","));
  ok(days[0].logs.length === 2, "11-28 应有两条记录");

  const merged = mergeDayEntries(days[0].logs);
  ok(merged.length === 1, "同名动作应合并成一个条目: " + merged.length);
  ok(merged[0].sets.length === 5, "合并后组数应为 5: " + merged[0].sets.length);
  ok(merged[0].sets[0].reps === 12 && merged[0].sets[4].reps === 8, "组顺序应按训练先后（先做的在前）");
  ok(entryVolumeDisplay(merged[0]).value === 40 * 32 + 45 * 17, "合并容量错误: " + entryVolumeDisplay(merged[0]).value);

  const st = dayStats(days[0].logs);
  ok(st.times === 2, "当天次数错误: " + st.times);
  ok(st.sets === 5, "当天组数错误: " + st.sets);
  ok(st.exercises === 1, "当天动作数应去重: " + st.exercises);
  ok(st.durationMin === 80, "当天时长应相加: " + st.durationMin);
  ok(dayParts(days[0].logs).join(",") === "胸", "当天部位应去重");

  const txt = buildLogsText(state.logs);
  ok((txt.match(/2026-11-28/g) || []).length === 1, "同一天在复制文本里只应出现一次日期:\n" + txt);
  ok(/杠铃卧推\s+5\s/.test(txt), "复制文本应合并成 5 组:\n" + txt);

  // 动作历史：按天倒序，一天一块
  const hist = exerciseHistoryDays("q", "杠铃卧推");
  ok(hist.length === 2, "动作历史应有 2 天: " + hist.length);
  ok(hist[0].date === "2026-11-28" && hist[0].entry.sets.length === 5, "动作历史应新的在上且当天合并");
  ok(hist[1].entry.sets.length === 1, "11-26 那次应为 1 组: " + hist[1].entry.sets.length);

  // 按天删除
  ok(deleteLogsByDate("2026-11-28") === 2, "按天删除应删掉当天两条");
  ok(state.logs.length === 1 && state.logs[0].date === "2026-11-26", "删除后剩下的记录不对");
}

// 21. 候选池排序：上一次练过的动作排前面
{
  state = defaultState();
  const a = addExercise("胸", "杠铃卧推").ex;
  const b = addExercise("胸", "器械夹胸").ex;
  const c = addExercise("胸", "哑铃飞鸟").ex;
  const mkLog = (id, date, exs, ago) => ({
    id: id, date: date, startAt: new Date(date + "T12:00:00").getTime(),
    openedAt: Date.now() - ago * 3600 * 1000, parts: ["胸"],
    entries: exs.map(e => ({
      id: "e" + id + e.id, exerciseId: e.id, name: e.name, part: "胸", unit: "kg",
      sets: [{ setNo: 1, weight: 40, reps: 10, rir: null, done: true }]
    }))
  });
  state.logs = [
    mkLog("L1", "2026-11-20", [a], 100),
    mkLog("L2", "2026-11-28", [c], 2)
  ];
  const d = createDraft(["胸"], "2026-11-30");
  const items = poolItemsOf(d);
  ok(items.length === 3, "候选池应有 3 个: " + items.length);
  ok(items[0].entry.exerciseId === c.id, "最近练过的应排第一: " + items[0].entry.name);
  ok(items[1].entry.exerciseId === a.id, "次近的排第二: " + items[1].entry.name);
  ok(items[2].entry.exerciseId === b.id && items[2].trained === false, "没练过的排最后: " + items[2].entry.name);

  // 同一次训练里的动作按当时的训练顺序（记录里靠前的在前）
  state.logs = [mkLog("L3", "2026-11-29", [b, a], 1)];
  const d2 = createDraft(["胸"], "2026-11-30");
  const it2 = poolItemsOf(d2);
  ok(it2[0].entry.exerciseId === b.id && it2[1].entry.exerciseId === a.id, "同一次训练应按训练顺序: " + it2.map(x => x.entry.name).join(","));
  ok(it2[2].entry.exerciseId === c.id, "没练过的还是排最后");
  ok(d2.entries.map(e => e.exerciseId).join(",") === [a, b, c].map(x => x.id).join(","), "候选池排序不应改动草稿 entries 顺序");

  d2.entries.forEach(e => activateDraftEntry(d2, e.id));
  ok(poolItemsOf(d2).length === 0, "全部激活后候选池应为空");
}

// 21.1 记录里的动作顺序 = 激活顺序（双击顺序 / 拖拽重排），不是动作库顺序
{
  state = defaultState();
  const a = addExercise("胸", "杠铃卧推").ex;
  const b = addExercise("胸", "器械夹胸").ex;
  const c = addExercise("胸", "哑铃飞鸟").ex;
  const d = createDraft(["胸"], "2026-12-01");
  const idOf = ex => d.entries.find(e => e.exerciseId === ex.id).id;
  const fill = id => {
    const en = d.entries.find(e => e.id === id);
    en.sets[0].weight = 20; en.sets[0].reps = 10; en.sets[0].done = true;
  };
  [c, a, b].forEach(ex => { activateDraftEntry(d, idOf(ex)); fill(idOf(ex)); });
  const lg = finalizeDraft(d);
  ok(lg.entries.map(e => e.exerciseId).join(",") === [c, a, b].map(x => x.id).join(","),
    "记录动作顺序应等于双击顺序: " + lg.entries.map(e => e.name).join(","));
  // 拖拽重排（reorderActiveEntries）后的顺序也要保留
  reorderActiveEntries(d, [idOf(b), idOf(c), idOf(a)]);
  const lg2 = finalizeDraft(d);
  ok(lg2.entries.map(e => e.exerciseId).join(",") === [b, c, a].map(x => x.id).join(","),
    "重排后的顺序应保留到记录: " + lg2.entries.map(e => e.name).join(","));
  // 同日合并 / 复制文本沿用记录里的顺序
  const mg = mergeDayEntries([lg2]);
  ok(mg.map(e => e.exerciseId).join(",") === [b, c, a].map(x => x.id).join(","),
    "同日合并后顺序应保持: " + mg.map(e => e.name).join(","));
  const tx = buildLogsText([lg2]);
  ok(tx.indexOf(b.name) < tx.indexOf(c.name) && tx.indexOf(c.name) < tx.indexOf(a.name),
    "复制文本顺序应等于训练顺序");
}

// 22. 训练中的本次汇总（只算已激活的动作）
{
  state = defaultState();
  addExercise("胸", "杠铃卧推");
  addExercise("胸", "器械夹胸");
  const d = createDraft(["胸"], "2026-11-30");
  ok(draftSummaryText(d) === "", "还没记录时不应有汇总文字");
  activateDraftEntry(d, d.entries[0].id);
  d.entries[0].sets = [
    { setNo: 1, weight: 40, reps: 12, rir: null, done: true },
    { setNo: 2, weight: 40, reps: 10, rir: null, done: true }
  ];
  ok(draftTotals(d).sets === 2, "已记组数错误: " + draftTotals(d).sets);
  ok(draftTotals(d).volumeKg === 880, "已记容量错误: " + draftTotals(d).volumeKg);
  ok(draftSummaryText(d) === "已记 2 组 · 880 kg", "汇总文字错误: " + draftSummaryText(d));
  d.entries[1].sets = [{ setNo: 1, weight: 20, reps: 10, rir: null, done: true }];
  ok(draftTotals(d).sets === 2, "未激活的动作不应计入汇总");
}

// 23. 日历网格与统计总览（日期相对今天构造，不依赖运行日期）
{
  const cells = monthCells(2026, 12);
  ok(cells.length % 7 === 0, "月网格长度应是 7 的倍数");
  ok(cells.indexOf("2026-12-01") === 2, "2026-12-01 是周二，前面应有 2 个占位: " + cells.indexOf("2026-12-01"));
  ok(cells.filter(Boolean).length === 31, "12 月应有 31 天");
  ok(dateStrOf(parseDateStr("2026-12-18")) === "2026-12-18", "日期解析往返错误");
  ok(dayGap("2026-12-17", "2026-12-18") === 1 && dayGap("2026-12-18", "2026-12-18") === 0, "dayGap 错误");
  ok(dateStrOf(weekMondayOf(new Date(2026, 11, 18, 12))) === "2026-12-14", "2026-12-18 所在周的周一应为 12-14");

  state = defaultState();
  const a = addExercise("胸", "杠铃卧推").ex;
  addExercise("背", "引体向上");
  const t0 = new Date();
  const dd = back => dateStrOf(new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() - back, 12));
  const mk = (id, date, rows) => ({
    id: id, date: date, startAt: new Date(date + "T12:00:00").getTime(), openedAt: Date.now(),
    durationMin: 40, parts: ["胸"],
    entries: [{
      id: "e" + id, exerciseId: a.id, name: a.name, part: "胸", unit: "kg",
      sets: rows.map(([w, r], k) => ({ setNo: k + 1, weight: w, reps: r, rir: null, done: true }))
    }]
  });
  state.logs = [
    mk("s1", dd(2), [[40, 10]]),
    mk("s2", dd(1), [[45, 8]]),
    mk("s3", dd(0), [[45, 10], [45, 8]])
  ];
  const ov = statsOverview();
  ok(ov.days === 3 && ov.sessions === 3, "统计天数/次数错误: " + ov.days + "/" + ov.sessions);
  ok(ov.totalSets === 4, "统计组数错误: " + ov.totalSets);
  ok(Math.round(ov.volumeKg) === 400 + 360 + 810, "统计容量错误: " + ov.volumeKg);
  ok(ov.byPart[0].part === "胸" && ov.byPart[0].sets === 4, "部位分布错误: " + JSON.stringify(ov.byPart));
  ok(ov.topExercises[0].name === "杠铃卧推" && ov.topExercises[0].days === 3, "常练动作错误");
  ok(ov.bestDay && ov.bestDay.date === dd(0) && Math.round(ov.bestDay.volumeKg) === 810, "单日最高容量错误: " + JSON.stringify(ov.bestDay));
  ok(ov.bestStreak === 3, "最长连续天数错误: " + ov.bestStreak);
  ok(ov.streak === 3, "当前连续天数错误: " + ov.streak);
  ok(ov.weekly.length === 8 && ov.weekly[7].isThis === true, "近 8 周结构错误");
  ok(ov.weekly.reduce((n, w) => n + w.count, 0) === 3, "近 8 周内应合计 3 次: " + ov.weekly.map(w => w.count).join(","));
  ok(ov.monthly.length === 6 && ov.monthly[5].ym === dd(0).slice(0, 7), "近 6 个月结构错误");
  ok(ov.monthly.reduce((n, m) => n + m.days, 0) === 3, "近 6 个月应合计 3 天");
}

// 24. PR 整表重算：删除记录后不能残留旧徽章
{
  state = defaultState();
  const a = addExercise("胸", "杠铃卧推").ex;
  const mk = (id, date, w, r) => ({
    id: id, date: date, startAt: new Date(date + "T12:00:00").getTime(), openedAt: new Date(date + "T12:00:00").getTime(),
    parts: ["胸"],
    entries: [{ id: "e" + id, exerciseId: a.id, name: a.name, part: "胸", unit: "kg",
      sets: [{ setNo: 1, weight: w, reps: r, rir: null, done: true }] }],
    summary: { sets: 1, exercises: 1, volumeKg: w * r }
  });
  // 40×10（基线）→ 45×8（重量 PR）→ 42.5×8（都不是）
  state.logs = [mk("p3", "2026-12-15", 42.5, 8), mk("p2", "2026-12-10", 45, 8), mk("p1", "2026-12-01", 40, 10)];
  recalcPRs();
  const byId = id => state.logs.find(l => l.id === id);
  ok(byId("p1").summary.pr === 0 && byId("p1").entries[0].sets[0].pr === false, "首次记录只做基线，不应算 PR");
  ok(byId("p2").summary.pr === 1 && byId("p2").entries[0].sets[0].prWeight === true, "超过历史重量应算 PR");
  ok(byId("p3").summary.pr === 0, "低于历史最佳不应算 PR: " + byId("p3").summary.pr);

  // 删掉中间那条 PR 记录 → 后面的 42.5×8 相对更早的 40×10 应变成 PR
  ok(deleteLogsByDate("2026-12-10") === 1, "删除失败");
  ok(byId("p3").summary.pr === 1 && byId("p3").entries[0].sets[0].pr === true, "删除后应重算并标出新的 PR: " + byId("p3").summary.pr);
  // 再删最早一条 → p3 变成基线，徽章清掉
  ok(deleteLogsByDate("2026-12-01") === 1, "删除失败");
  ok(byId("p3").summary.pr === 0 && byId("p3").entries[0].sets[0].pr === false, "只剩基线时应清掉 PR 标记: " + byId("p3").summary.pr);

  // 补录：q1 是后补录的旧日期，q2 先录入；按训练日期排 q1 基线、q2 是 PR
  state.logs = [mk("q2", "2026-12-10", 45, 8), mk("q1", "2026-12-01", 40, 10)];
  state.logs[0].openedAt = Date.now() - 3600000;
  state.logs[1].openedAt = Date.now();
  recalcPRs();
  ok(byId("q1").summary.pr === 0 && byId("q2").summary.pr === 1, "补录记录应按训练日期排序而非录入时间: " + byId("q1").summary.pr + "/" + byId("q2").summary.pr);
}

// 25. 自动备份（JS 侧调用与参数；原生写入见 MainActivity.autoBackup）
{
  const calls = [];
  const bridge = {
    autoBackup: function (json, name, keep) { calls.push({ json: json, name: name, keep: keep }); },
    lastAutoBackup: function () { return "2026-12-18 14:35"; }
  };
  global.window = { AndroidBridge: bridge };
  global.AndroidBridge = bridge;
  state = defaultState();
  addExercise("胸", "杠铃卧推");
  ok(autoBackup() === true, "有原生桥时 autoBackup 应返回 true");
  ok(calls.length === 1, "应调用一次原生 autoBackup");
  ok(calls[0].keep === 7, "自动备份应保留 7 份: " + calls[0].keep);
  ok(/^健身计划自动备份_\d{8}_\d{6}\.json$/.test(calls[0].name), "自动备份文件名格式错误: " + calls[0].name);
  const parsed = JSON.parse(calls[0].json);
  ok(parsed.exercises.length === 1 && parsed.version === 4, "自动备份内容应为当前完整数据");
  ok(lastAutoBackupText() === "2026-12-18 14:35", "上次自动备份时间读取错误");
  delete global.window;
  delete global.AndroidBridge;
  ok(autoBackup() === false, "无原生桥时应静默返回 false");
  ok(lastAutoBackupText() === "", "无原生桥时时间应为空");
}

// 23. 应用更新：版本比较 / release 解析 / 当前版本读取
{
ok(APP_VERSION === "5.16.0" && APP_VERSION_CODE === 45, "版本常量不符: " + APP_VERSION + "/" + APP_VERSION_CODE);
  ok(APP_REPO === "zenith88huang/gym-planner", "仓库常量不符");
  ok(parseVersion("v4.8.0").join(",") === "4,8,0", "parseVersion 失败: " + parseVersion("v4.8.0"));
  ok(parseVersion("4.7.1-alpha").join(",") === "4,7,1", "带后缀版本解析失败");
  ok(compareVersions("4.8.0", "4.7.1") === 1, "4.8.0 应比 4.7.1 新");
  ok(compareVersions("v4.8.0", "4.8.0") === 0, "同版本应为 0");
  ok(compareVersions("4.7.1", "4.8.0") === -1, "旧版本应为 -1");
  ok(compareVersions("4.7.10", "4.7.9") === 1, "应按数字比而不是字符串");
  ok(compareVersions("5.0", "4.9.9") === 1, "缺段按 0 补");

  const rel = {
    tag_name: "v4.8.0", body: "更新说明\n第二行", html_url: "https://github.com/zenith88huang/gym-planner/releases/tag/v4.8.0",
    assets: [{ name: "GymPlanner-v4.8.0.apk", size: 73400320, browser_download_url: "https://github.com/x/releases/download/v4.8.0/GymPlanner-v4.8.0.apk" }]
  };
  const info = updateInfoFromRelease(rel, "4.7.1");
  ok(info && info.version === "4.8.0" && info.newer === true, "应识别到更新");
  ok(info.apkUrl.indexOf("GymPlanner-v4.8.0.apk") > 0 && info.apkName === "GymPlanner-v4.8.0.apk", "应取出 APK 地址");
  ok(info.apkSize === 73400320 && info.notes.length > 0, "应带大小与说明");
  const same = updateInfoFromRelease(rel, "4.8.0");
  ok(same.newer === false, "同版本不应算更新");
  const noApk = updateInfoFromRelease({ tag_name: "v4.9.0", assets: [] }, "4.8.0");
  ok(noApk.newer === true && noApk.apkUrl === "", "没有 APK 资源时 apkUrl 应为空");
  ok(updateInfoFromRelease(null, "4.8.0") === null && updateInfoFromRelease({}, "4.8.0") === null, "空数据应返回 null");
  ok(releaseApiUrl() === "https://api.github.com/repos/zenith88huang/gym-planner/releases/latest", "API 地址错误: " + releaseApiUrl());
  ok(fmtSizeText(73400320) === "70.0 MB" && fmtSizeText(70000) === "68 KB", "大小格式化错误: " + fmtSizeText(73400320) + "/" + fmtSizeText(70000));

  // 当前版本：无原生桥回退 data.js；有桥读安装包版本
  ok(currentAppVersion() === APP_VERSION, "无桥时应回退 APP_VERSION");
  const bridge = { appVersion: function () { return "4.7.1-alpha"; } };
  global.window = { AndroidBridge: bridge };
  global.AndroidBridge = bridge;
  ok(currentAppVersion() === "4.7.1-alpha", "有桥时应读原生版本: " + currentAppVersion());
  delete global.window;
  delete global.AndroidBridge;
}

// 器械补录只影响原始条目，训练预填只读同机同单位且不读取补录日期之后的组。
{
  const original = state;
  const equipmentId = EQUIPMENT.machineLateralRaiseGrip.id;
  const exercise = { id: "raise", name: "器械侧平举", part: "肩", unit: "片" };
  const legacy = { id: "legacy-entry", exerciseId: exercise.id, name: exercise.name, part: exercise.part, unit: "片",
    sets: [{ setNo: 1, weight: 2, reps: 11, rir: 0, done: true }] };
  const other = { ...legacy, id: "other-entry", sets: [{ setNo: 1, weight: 4, reps: 14, done: true }] };
  state = normalizeState({ exercises: [exercise], logs: [
    { id: "other-session", date: "2026-12-23", openedAt: 20, entries: [other] },
    { id: "legacy-session", date: "2026-12-23", openedAt: 10, entries: [legacy] }
  ] });
  ok(equipmentHistory(exercise, equipmentId).length === 0, "旧记录的器械不能自动推定");
  const setsCore = sets => JSON.stringify((sets || []).map(s => [s.weight, s.reps, s.rir, s.done, s.skipped]));
  const before = setsCore(legacy.sets);
  ok(!setRecordedEquipment("legacy-session", "other-entry", equipmentId) &&
    !setRecordedEquipment("legacy-session", legacy.id, "unknown"), "拒绝跨场次条目和未绑定器械");
  ok(setRecordedEquipment("legacy-session", legacy.id, equipmentId), "应能补选本场次器械");
  // PR 标记（s.pr / s.prWeight）按 D1 会在改归属后重算；这里只要求组值/完成态/单位不变。
  ok(setsCore(legacy.sets) === before && !other.equipmentId && legacy.unit === "片", "补选不得改组、单位或同日另一场");
  const draft = createDraft(["肩"], "2026-12-24");
  const entry = draft.entries[0];
  ok(entry.equipmentId === equipmentId && entry.sets[0].reps === 11 && entry.sets[0].weight === 2 && !entry.sets[0].done, "单台器械预选并使用同机组模板");
  ok(entryFromHistory(exercise, "2026-12-22").sets[0].reps === 0 &&
    entryFromHistory({ ...exercise, unit: "kg" }, "2026-12-24").sets[0].weight === 0, "不可预填未来记录或不同单位");
  activateDraftEntry(draft, entry.id);
  entry.sets[0].done = true;
  ok(finalizeDraft(draft).entries[0].equipmentId === equipmentId, "训练完成时保留器械标识");
  ok(normalizeState(JSON.parse(JSON.stringify(state))).logs[1].entries[0].equipmentId === equipmentId, "备份往返应保留器械绑定");
  ok(setRecordedEquipment("legacy-session", legacy.id, null) && !equipmentHistory(exercise, equipmentId).length, "清除关联后退出同机历史");
  state = original;
}

{
  const original = state;
  const raw = localStorage.getItem(LS_KEY);
  const legacy = JSON.stringify({ exercises: [{ id: "old-curl", part: "手臂", name: "弯举" }], logs: [] });
  localStorage.setItem(LS_KEY, legacy);
  ok(loadState().exercises[0].part === "肱二" && !stateReadFailed, "冷启动应迁移旧臂部数据");
  const broken = '{"exercises":[],"logs":"坏档"}';
  localStorage.setItem(LS_KEY, broken);
  ok(loadState().logs.length === 0 && stateReadFailed && !saveState(), "损坏存档应阻止默认库回写");
  ok(localStorage.getItem(LS_KEY) === broken && !applyImportedJSON(broken) && state === original, "拒绝坏备份并保留原状态");
  const setItem = localStorage.setItem;
  localStorage.setItem = function (key, text) {
    if (key === LS_KEY) throw new Error("模拟主存写入失败");
    setItem.call(this, key, text);
  };
  ok(!applyImportedJSON(legacy) && localStorage.getItem(LS_KEY) === broken && state === original,
    "恢复失败不切换内存和主存");
  localStorage.setItem = setItem;
  ok(applyImportedJSON(legacy) && !stateReadFailed && state.exercises[0].part === "肱二" &&
    localStorage.getItem(RESTORE_POINT_KEY) === broken, "成功恢复时保留原始存档作为恢复点");
  state = original;
  if (raw === null) localStorage.removeItem(LS_KEY);
  else localStorage.setItem(LS_KEY, raw);
}

// W1-A38：同名即同动作（跨 ID / 跨部位 / 首尾空格），同日统计算一个动作。
{
  const savedState = state;
  state = defaultState();
  const ex = addExercise("胸", "杠铃卧推").ex;
  ok(addExercise("背", "杠铃卧推").err === "该动作已存在", "A38 同名跨部位应视为同一动作");
  const opened = Date.now() - 5000;
  const mkLog = (id, exId, name, weight) => ({
    id: id, date: "2026-12-01", startAt: new Date("2026-12-01T12:00:00").getTime(), openedAt: opened,
    parts: ["胸"], entries: [{
      id: "en-" + id, exerciseId: exId, name: name, part: "胸", unit: "kg",
      sets: [{ setNo: 1, weight: weight, reps: 9, rir: 1, done: true }]
    }]
  });
  state.logs = [
    mkLog("a38-log1", "old-id-1", " 杠铃卧推 ", 42),
    mkLog("a38-log2", "old-id-2", "杠铃卧推", 43)
  ];
  ok(matchesExercise(state.logs[0].entries[0], ex.id, ex.name, "胸"), "A38 同名不同 ID/空格应匹配");
  const en = entryFromHistory(ex, "2026-12-24");
  ok(en.sets[0].weight === 42 && en.sets[0].reps === 9 && en.sets[0].rir === 1 && !en.sets[0].done, "A38 同名旧记录应作为预填");
  ok(dayStats(state.logs).exercises === 1, "A38 同日同名不同 ID 应算一个动作");
  ok(mergeDayEntries(state.logs).length === 1 && mergeDayEntries(state.logs)[0].sets.length === 2, "A38 同日同名不同 ID 应合并");
  const beforeUnit = state.logs.map(l => l.entries[0].unit);
  ok(setExerciseUnit(ex.id, "lbs") === 2 && beforeUnit.join(",") !== state.logs.map(l => l.entries[0].unit).join(","), "A38 改单位应覆盖同名异 ID 历史");
  ok(statsOverview().topExercises.length === 1 && statsOverview().topExercises[0].sets === 2, "A38 统计应按同名合并");
  state = savedState;
}

// W1-X01：无同机历史回退动作级同单位（不冒充同机）；有同机时优先。
{
  const savedState = state;
  state = defaultState();
  const ex = addExercise("肩", "器械侧平举").ex;
  ex.unit = "片";
  const eqId = EQUIPMENT.machineLateralRaiseGrip.id;
  const now = Date.now();
  const oldLog = (id, date, unit, sets) => ({
    id: id, date: date, startAt: new Date(date + "T12:00:00").getTime(), openedAt: now - 500000,
    parts: ["肩"], entries: [{ id: "en-" + id, exerciseId: "old-machine-id", name: "器械侧平举", part: "肩", unit: unit, sets: sets }]
  });
  state.logs = [
    oldLog("x01-legacy", "2026-12-20", "片", [
      { setNo: 1, weight: 2, reps: 11, rir: 0, done: true },
      { setNo: 2, weight: 2, reps: 10, rir: 1, done: true },
      { setNo: 3, weight: 2, reps: 9, rir: 2, done: true }
    ]),
    oldLog("x01-kg", "2026-12-19", "kg", [{ setNo: 1, weight: 999, reps: 99, rir: 4, done: true }])
  ];
  const draft = createDraft(["肩"], "2026-12-24");
  const en = draft.entries.find(e => e.exerciseId === ex.id);
  ok(en.equipmentId === eqId, "X01 单台器械应自动选中");
  ok(en.sets[0].reps === 11 && en.sets[0].weight === 2 && en.sets[0].rir === 0, "X01 无同机时应回退动作级同单位，而不是空白");
  ok(equipmentHistory(en, eqId).length === 0, "X01 动作级回退不得冒充同机历史");
  state.draft = draft;
  en.sets = en.sets.slice(0, 2);                 // 模拟前两组仍在、第三组被删后再加
  const added = addSetToEntry(en);
  ok(added && added.rir === 2, "A36 加组应继承上次同序 RIR: " + (added && added.rir));
  state.logs.unshift({
    id: "x01-machine", date: "2026-12-22", startAt: new Date("2026-12-22T12:00:00").getTime(), openedAt: now - 100000,
    parts: ["肩"], entries: [{ id: "en-x01-machine", exerciseId: ex.id, name: "器械侧平举", part: "肩", unit: "片", equipmentId: eqId,
      sets: [{ setNo: 1, weight: 3, reps: 8, rir: 2, done: true }] }]
  });
  const d2 = createDraft(["肩"], "2026-12-24");
  const e2 = d2.entries.find(e => e.exerciseId === ex.id);
  ok(e2.sets.length === 1 && e2.sets[0].weight === 3 && e2.sets[0].reps === 8 && e2.sets[0].rir === 2, "X01 有同机记录时应优先同机同单位");
  ok(equipmentHistory(e2, eqId).length === 1, "X01 同机历史应可读");
  state = savedState;
}

// W1-D1：PR 只比较同机 + 同单位；未标器械空组独立；改器械归属后重算。
{
  const savedState = state;
  state = defaultState();
  const ex = addExercise("胸", "杠铃卧推").ex;
  const mkPR = (id, date, unit, equipmentId, weight) => ({
    id: id, date: date, startAt: new Date(date + "T12:00:00").getTime(), openedAt: new Date(date + "T12:00:00").getTime(),
    parts: ["胸"], entries: [{ id: "en-" + id, exerciseId: ex.id, name: ex.name, part: "胸", unit: unit, equipmentId: equipmentId,
      sets: [{ setNo: 1, weight: weight, reps: 8, rir: null, done: true }] }]
  });
  state.logs = [
    mkPR("pr-a", "2026-12-01", "kg", null, 40),
    mkPR("pr-b", "2026-12-02", "lbs", null, 50),
    mkPR("pr-c", "2026-12-03", "kg", "m1", 45),
    mkPR("pr-d", "2026-12-04", "kg", null, 45),
    mkPR("pr-e", "2026-12-05", "kg", "m1", 46),
    mkPR("pr-f", "2026-12-06", "lbs", "m1", 50)
  ];
  recalcPRs();
  const pr = id => state.logs.find(l => l.id === id).summary.pr;
  ok(pr("pr-a") === 0 && pr("pr-b") === 0 && pr("pr-c") === 0, "D1 新器械/新单位只做基线: " + [pr("pr-a"), pr("pr-b"), pr("pr-c")].join("/"));
  ok(pr("pr-d") === 1, "D1 空器械同 kg 应算 PR: " + pr("pr-d"));
  ok(pr("pr-e") === 1, "D1 同机同 kg 应算 PR: " + pr("pr-e"));
  ok(pr("pr-f") === 0, "D1 同机但不同单位不应互比: " + pr("pr-f"));
  state = savedState;

  // setRecordedEquipment 后应重算 PR（D-05）
  state = defaultState();
  const ex2 = addExercise("肩", "器械侧平举").ex;
  ex2.unit = "片";
  const eid = EQUIPMENT.machineLateralRaiseGrip.id;
  const mkP = (id, weight) => ({
    id: id, date: "2026-12-20", startAt: Date.now() - 300000, openedAt: Date.now() - 300000, parts: ["肩"],
    entries: [{ id: "en-" + id, exerciseId: ex2.id, name: ex2.name, part: ex2.part, unit: "片",
      sets: [{ setNo: 1, weight: weight, reps: 10, rir: null, done: true }] }]
  });
  state.logs = [mkP("pr-unmarked-1", 4), mkP("pr-unmarked-2", 5)];
  recalcPRs();
  ok(state.logs.find(l => l.id === "pr-unmarked-2").summary.pr === 1, "D1 空器械组内同单位应正常比 PR");
  ok(setRecordedEquipment("pr-unmarked-2", "en-pr-unmarked-2", eid), "D-05 应能把旧记录补选到器械");
  ok(state.logs.find(l => l.id === "pr-unmarked-2").summary.pr === 0, "D-05 改器械归属后 PR 应整表重算为 0");
  state = savedState;
}

// D-17：同日异机、异单位、未标旧档和换机再返回，来源随每个完成组保留。
{
  const savedState = state;
  const machine = EQUIPMENT.machineLateralRaiseGrip;
  const ex = { id: "d17", name: machine.exercise, part: machine.part, unit: "kg" };
  const entry = (id, unit, equipmentId, values) => ({
    ...ex, id, exerciseId: id === "legacy" ? "retired-id" : ex.id, unit,
    ...(equipmentId ? { equipmentId } : {}),
    sets: values.map(([weight, reps, rir, done], i) => ({ setNo: i + 1, weight, reps, rir, done: done ?? true }))
  });
  const log = (id, openedAt, entries) => ({
    id, date: "2026-12-20", startAt: 1, openedAt, durationMin: 10, parts: [ex.part], entries
  });
  const old = log("early", 10, [entry("legacy", "kg", null, [[7, 8, 0]])]);
  old.entries[0].sets[0].source = { equipmentId: "untrusted", unit: "片" };
  const first = log("first", 20, [entry("machine-first", "kg", machine.id, [[10, 5, null]])]);
  const other = log("other", 30, [entry("different-machine", "lbs", "d17-alt", [[30, 6, null]])]);
  const next = log("next", 40, [
    entry("mixed-units", "片", machine.id, [[4, 5, null]]),
    entry("return", "kg", machine.id, [[12, 7, 0], [10, 6, null], [12, 4, 2], [99, 12, null, false]]),
    entry("different-plates", "片", "d17-alt", [[3, 8, null]])
  ]);
  state = readBackup(JSON.stringify({ version: 4, exercises: [ex], logs: [next, other, old, first] }));
  ok(entryVolumeKg(state.logs[2].entries[0]) === 56 && entryPlateVolume(state.logs[2].entries[0]) === 0,
    "D-17 备份里同名的来源属性不能覆盖普通场次的单位");
  recalcPRs();
  const before = JSON.stringify(state);
  const merged = mergeDayEntries(state.logs);
  const groups = dayEntrySetGroups(merged[0]);
  ok(merged.length === 1 && merged[0].sets.length === 8 && dayStats(state.logs).exercises === 1,
    "D-17 同名和异 ID 旧档仍计作一个动作，未完成的 99 kg 组不进历史");
  ok(groups.map(g => [g.equipmentId, g.unit, g.sets.length].join(":")).join("|") ===
    ":kg:1|" + machine.id + ":kg:1|d17-alt:lbs:1|" + machine.id + ":片:1|" + machine.id + ":kg:3|d17-alt:片:1",
    "D-17 同日相邻来源按 openedAt 排序，换机返回和同机异单位不得串组");
  ok(merged[0].sets[0][DAY_SET_SOURCE].equipmentId === null && merged[0].sets[0].rir === 0 &&
    merged[0].sets[6][DAY_SET_SOURCE].equipmentId === machine.id && merged[0].sets[6].rir === 2,
    "D-17 完成组逐组携带原器械，RIR 的 0 和具体数值完整保留");
  const kg = 56 + 50 + 30 * 6 * LB_TO_KG + 192;
  const display = entryVolumeDisplay(merged[0]);
  ok(Math.abs(entryVolumeKg(merged[0]) - kg) < 0.001 && entryPlateVolume(merged[0]) === 44 &&
    display.value === null && display.text === "380 kg + 44 片次", "D-17 混合历史把磅折成 kg、片次单列");
  const copy = buildLogsText(state.logs);
  ok((copy.match(/2026-12-20/g) || []).length === 1 && copy.indexOf("（未记录）") < copy.indexOf("（" + machine.name + "）") &&
    /（d17-alt）\s+1\s+30 lbs\s+6/.test(copy) && /12\/10\/12 kg\s+7 \/ 6 \/ 4\s+0 \/ - \/ 2/.test(copy),
    "D-17 复制保留一天一段、来源、单位及各组重量次数对应关系");
  ok(groups.map(g => g.sets.filter(set => set.pr).length).join(",") === "0,0,0,0,3,0" &&
    groups[4].sets.map(set => set.prWeight).join(",") === "true,false,true", "D-17 PR 沿用原场次同机同单位基线");
  ok(equipmentHistory(ex, machine.id).length === 3 && equipmentHistory(ex, "d17-alt").length === 2,
    "D-17 同机历史独立匹配，未标旧档不分给任何已知器械");
  const volume = exerciseVolumeGroups(ex.id, ex.name);
  const byBasis = volume.map(({ kind, equipmentId, best, series }) => [kind, equipmentId, best.value, series.length].join(":"));
  ok(byBasis.includes("weight::192:4") && byBasis.includes("plates:" + machine.id + ":20:1") &&
    byBasis.includes("plates:d17-alt:24:1"), "D-17 历史最大及趋势仅对可比的容量组排序");
  const max = exerciseMaxVolume(ex.id, ex.name);
  ok(max.entry.id === "return" && max.logId === "next", "D-17 最大容量旧接口保留获胜条目和场次 ID");
  ok(JSON.stringify(state) === before && !("equipmentId" in state.logs[2].entries[0]),
    "D-17 历史与复制只派生数据，原始组和未标旧档序列化保持一致");
  state.logs.push({ ...log("different-day", 100, [entry("bodyweight", "kg", null, [[0, 100, null]])]), date: "2026-12-21" });
  const bodyweight = exerciseVolumeGroups(ex.id, ex.name).find(group => group.kind === "reps");
  ok(bodyweight.best.volumeText === "100 次" && bodyweight.series.length === 1,
    "D-17 混合历史单列自重次数，不串入负重容量趋势");
  state = savedState;
}

// W1-X03：同日多场按 openedAt（不是数组顺序/startAt），不读同日未来。
{
  const savedState = state;
  state = defaultState();
  const ex = addExercise("胸", "杠铃卧推").ex;
  const today = fmtDateFull(Date.now());
  const now = Date.now();
  const mkDay = (id, opened, weight) => ({
    id: id, date: today, startAt: new Date(today + "T12:00:00").getTime(), openedAt: opened, parts: ["胸"],
    entries: [{ id: "en-" + id, exerciseId: ex.id, name: ex.name, part: "胸", unit: "kg",
      sets: [{ setNo: 1, weight: weight, reps: 8, rir: null, done: true }] }]
  });
  state.logs = [mkDay("early", now - 20000, 50), mkDay("late", now - 10000, 55), mkDay("future", now + 60000, 99)];
  const ref = lastEntryFor(ex.id, ex.name, "胸", today);
  ok(ref && ref.sets[0].weight === 55, "X03 同日多场应按 openedAt 取更早，并忽略未来: " + (ref && ref.sets[0].weight));
  const draft = createDraft(["胸"], today);
  ok(draft.entries[0].sets[0].weight === 55, "X03 预填应读取同日更晚（真实）那场");
  const dOnly = createDraft(["胸"], today);
  activateDraftEntry(dOnly, dOnly.entries[0].id);
  const startedAt = dOnly.openedAt;
  deactivateDraftEntry(dOnly, dOnly.entries[0].id);
  ok(startedAt && dOnly.openedAt === null, "X03 全部退回且无确认组应回到未开始");
  state = savedState;
}

// W1-D13：v4 坏备份深层校验（缺 draft.parts / log.date / junk set / junk exercise）。
{
  const good = {
    version: 4,
    exercises: [{ id: "v4ex", part: "胸", name: "杠铃卧推", unit: "kg", order: 0 }],
    logs: [{
      id: "v4log", date: "2026-12-01", startAt: new Date("2026-12-01T12:00:00").getTime(), openedAt: Date.now() - 5000,
      parts: ["胸"], entries: [{ id: "v4en", exerciseId: "v4ex", name: "杠铃卧推", part: "胸", unit: "kg",
        sets: [{ setNo: 1, weight: 40, reps: 8, rir: null, done: true }] }]
    }]
  };
  let goodOK = false;
  try { goodOK = !!readBackup(JSON.stringify(good)); } catch (e) {}
  ok(goodOK, "D-13 合法 v4 备份应被接受");
  const rejects = [
    ["draft 缺 parts/date", { ...good, draft: { entries: [] } }],
    ["log 缺 date 且无 startAt", { ...good, logs: [{ entries: good.logs[0].entries }] }],
    ["junk exercise", { ...good, exercises: [{}] }],
    ["junk set", { ...good, logs: [{ ...good.logs[0], entries: [{ ...good.logs[0].entries[0], sets: [{}] }] }] }]
  ];
  const savedState = state;
  for (const [name, sample] of rejects) {
    let rejected = false;
    try { readBackup(JSON.stringify(sample)); } catch (e) { rejected = true; }
    ok(rejected, "D-13 应拒绝: " + name);
  }
  const before = JSON.stringify(state);
  ok(!applyImportedJSON(JSON.stringify(rejects[0][1])) && JSON.stringify(state) === before, "D-13 坏备份不得替换当前状态");
  state = savedState;
  const migratedDraft = normalizeState({
    exercises: [{ id: "old-arm", name: "哑铃弯举", part: "手臂", unit: "kg", order: 0 }], logs: [],
    draft: { date: "2026-12-24", startedAt: Date.now(), parts: ["手臂"], entries: [
      { id: "old-en", exerciseId: "old-arm", name: "哑铃弯举", part: "手臂", unit: "kg",
        sets: [{ setNo: 1, weight: 10, reps: 8, rir: null, done: false }] }
    ] }
  });
  ok(migratedDraft.draft.parts.join(",") === "肱二" && migratedDraft.draft.entries[0].part === "肱二", "D-16 旧臂/手臂草稿应随库迁移");
}

// W1-D14：写失败应回滚内存并返回失败，不得显示成功/保留半改状态。
{
  const savedState = state;
  const originalSetItem = localStorage.setItem;
  state = defaultState();
  const ex = addExercise("胸", "写失败测试").ex;
  state.logs = [{
    id: "d14-log", date: "2026-12-20", startAt: Date.now() - 9000, openedAt: Date.now() - 9000, parts: ["胸"],
    entries: [{ id: "d14-en", exerciseId: ex.id, name: ex.name, part: "胸", unit: "kg",
      sets: [{ setNo: 1, weight: 20, reps: 8, rir: null, done: true }] }]
  }];
  recalcPRs();
  const before = JSON.stringify(state);
  localStorage.setItem = function (key, value) {
    if (key === LS_KEY) throw new Error("模拟主存写入失败");
    return originalSetItem.call(this, key, value);
  };
  const addResult = addExercise("胸", "写入失败的新动作");
  ok(addResult.err === "保存失败，请重试" && !state.exercises.some(e => e.name === "写入失败的新动作"),
    "D-14 新增写失败应回滚并返回失败");
  ok(setExerciseUnit(ex.id, "lbs", ex.name) < 0 && state.exercises[0].unit === "kg" &&
    JSON.stringify(state) === before, "D-14 改单位写失败应回滚");

  localStorage.setItem = originalSetItem;
  state = defaultState();
  const ex2 = addExercise("肩", "器械侧平举").ex;
  ex2.unit = "片";
  state.logs = [{
    id: "d14-log2", date: "2026-12-20", startAt: Date.now() - 9000, openedAt: Date.now() - 9000, parts: ["肩"],
    entries: [{ id: "d14-en2", exerciseId: ex2.id, name: ex2.name, part: "肩", unit: "片",
      sets: [{ setNo: 1, weight: 2, reps: 10, rir: null, done: true }] }]
  }];
  localStorage.setItem = function (key, value) {
    if (key === LS_KEY) throw new Error("模拟主存写入失败");
    return originalSetItem.call(this, key, value);
  };
  ok(!setRecordedEquipment("d14-log2", "d14-en2", EQUIPMENT.machineLateralRaiseGrip.id) &&
    state.logs[0].entries[0].equipmentId == null, "D-14 补器械写失败应回滚");
  localStorage.setItem = originalSetItem;
  state = savedState;
}

// W1-D15：native 成功落盘后同步 localStorage 镜像；native 读空时不得回退到旧数据。
{
  const savedState = state;
  const savedLs = { ...localStorage._d };
  let native = "";
  const bridge = { loadData: () => native, saveData: json => { native = json; return true; } };
  global.window = { AndroidBridge: bridge };
  global.AndroidBridge = bridge;
  state = defaultState();
  localStorage.setItem(LS_KEY, JSON.stringify({ version: 4, exercises: [], logs: [], draft: null }));
  addExercise("胸", "D15 新数据");
  const mirrored = JSON.parse(localStorage.getItem(LS_KEY));
  ok(mirrored.exercises.some(e => e.name === "D15 新数据"), "D-15 native 写入后 localStorage 镜像应同步最新数据");
  native = "";                                        // 模拟 native 偶发读空
  const fb = JSON.parse(rawRead());
  ok(fb.exercises.some(e => e.name === "D15 新数据"), "D-15 native 读空时不得复活旧 localStorage 数据");
  localStorage.setItem(LS_KEY, JSON.stringify({ version: 4, exercises: [], logs: [], draft: null }));
  const oldSetItem = localStorage.setItem;
  localStorage.setItem = function (key, value) {
    if (key === LS_KEY) throw new Error("模拟 localStorage 镜像写入失败");
    return oldSetItem.call(this, key, value);
  };
  state = defaultState();
  addExercise("胸", "D15 镜像写失败");
  localStorage.setItem = oldSetItem;
  ok(localStorage.getItem(LS_KEY) === null, "D-15 镜像写失败时应删掉旧 localStorage，避免 stale 残留");
  delete global.window;
  delete global.AndroidBridge;
  state = savedState;
  localStorage._d = savedLs;
}

{
  const sent = [];
  let enabled = false, writable = true, phase = "saved";
  global.window = global;
  global.AndroidBridge = {
    saveData: () => writable, loadData: () => "", replaceData: () => writable,
    trainingSyncStatus: () => JSON.stringify({ enabled, phase }),
    writeTrainingSync: json => { sent.push(JSON.parse(json)); return true; }
  };
  stateReadFailed = false;
  state = defaultState();
  state.exercises = [{id:"unused",name:"PRIVATE",part:"胸"}];
  state.logs = [{ id:"a", date:"2026-12-27", notes:"PRIVATE", entries:[
    { name:"卧推", part:"胸", equipmentId:"bar", unit:"kg", sets:[
      { done:true,actual:{reps:8,weight:50,afterRestReps:1},memo:"PRIVATE" }] }] }];
  state.ui.reviewMappings = { PRIVATE:{primary:["PRIVATE"]} };
  state.draft = { notes:"PRIVATE" };
  ok(saveState() && !sent.length, "默认关闭");
  enabled = true;
  ok(saveState() && sent.length === 1 && !JSON.stringify(sent).includes("PRIVATE"), "只发已存训练及关联字段");
  const entry = sent[0].logs[0].entries[0];
  ok(!("exercises" in sent[0]) && !applyImportedJSON(JSON.stringify(sent[0])), "同步快照禁止用于覆盖恢复");
  ok(!applyImportedJSON(JSON.stringify({...defaultState(),_atlasReceiver:{}})), "拒绝恢复电脑查询副本");
  ok(entry.equipmentId === "bar" && entry.sets[0].weight === 50 && entry.sets[0].actual.afterRestReps === 1, "旧格式兼容");
  state.draft.notes = "changed";
  ok(saveState() && sent.length === 1, "草稿变化无需同步");
  state.logs[0].entries[0].sets[0].weight = 60;
  writable = false;
  ok(!saveState() && sent.length === 1, "落盘失败不发送");
  writable = true;
  ok(saveState() && sent[1].logs[0].entries[0].sets[0].weight === 60, "编辑触发");
  phase = "error";
  ok(saveState() && sent.length === 3, "写入出错可重试");
  phase = "saved";
  state.draft = null;
  ok(deleteLog("a") === 1 && sent[3].logs.length === 0, "删除最后记录生成空快照");
  ok(!applyImportedJSON("bad") && sent.length === 4, "失败恢复不发送");
  delete global.AndroidBridge;
  delete global.window;
}
{
  const { isDeepStrictEqual } = require("node:util");
  const photo = { sha256: "a".repeat(64), width: 1, height: 1, bytes: 128, quality: "original" };
  const date = "2026-01-12";
  const records = ["front", "side", "sideLeft", "sideRight", "back", "frontFlex", "backFlex", "frontLatSpread", "backLatSpread"].map((pose, i) => ({
    id: `progress-${i}`, kind: "progress", pose, at: date + "T11:30", photos: [photo]
  }));
  const restored = readBackup(JSON.stringify({ ...defaultState(), health: records }));
  ok(isDeepStrictEqual(restored.health, records), "八种体位及未区分左右的旧记录可随旧格式完整备份往返");
  const projection = projectTrainingSync(restored, { progressPhotos: true });
  ok(isDeepStrictEqual(normalizeHealth(projection.health, true), restored.health), "同步接收器可识别全部体位及各自的单张原画质索引");
  let rejected = 0;
  for (const change of [{ pose: "constructor" }, { pose: ["front"] }, { photos: [photo, photo] }]) {
    try { normalizeHealth([{ ...records[0], ...change }]); } catch (_) { rejected++; }
  }
  ok(rejected === 3, "拒绝未知体位、错误体位类型和同一体型记录内的多张照片");

  const current = records.find(record => record.pose === "frontLatSpread");
  const earlier = { ...current, id: "earlier", at: date + "T10:25" };
  const tied = { ...earlier, id: "aaa" };
  const newer = { ...current, id: "same-minute", at: current.at };
  const different = { ...earlier, id: "other-pose", at: date + "T11:20", pose: "backLatSpread" };
  const old = { ...earlier, id: "old", at: "2025-12-28T15:51" };
  const noPhoto = { ...earlier, id: "no-photo", at: date + "T11:00", photos: [] };
  const future = { ...earlier, id: "future", at: date + "T12:00" };
  const candidates = [earlier, current, newer, different, old, noPhoto, future, tied];
  ok(previousProgressPhoto(candidates, current) === tied && previousProgressPhoto(candidates.reverse(), current) === tied,
    "同体位对比取严格早于本次的最近照片，含同日较早记录，平手与输入顺序无关");
  ok(previousProgressPhoto([newer, different, noPhoto, future, current], current) === undefined,
    "本次、同分钟、无照片、其他体位和未来记录均不可作对比");
  const left = records.find(record => record.pose === "sideLeft");
  const right = records.find(record => record.pose === "sideRight");
  const legacy = records.find(record => record.pose === "side");
  const leftOld = { ...left, id: "left-old", at: date + "T08:00" };
  const rightOld = { ...right, id: "right-old", at: date + "T09:00" };
  const legacyOld = { ...legacy, id: "side-old", at: date + "T10:00" };
  ok(previousProgressPhoto([legacyOld, rightOld, leftOld], left) === leftOld &&
    previousProgressPhoto([legacyOld, rightOld, leftOld], right) === rightOld &&
    !previousProgressPhoto([leftOld, rightOld], { ...legacy, id: "another-legacy" }) &&
    !previousProgressPhoto([legacyOld], legacy), "左右侧严格匹配，旧侧面须补标后才能参与对比");
}
console.log("\n结果: " + pass + " 通过, " + fail + " 失败");
if (fail) throw new Error("tests failed");
