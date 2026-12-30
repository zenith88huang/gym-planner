// Run in memory only. Return the actual application projection for isolated receiver tests.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const src=["data","health-data","templates","plans","store","atlas","review","share"].map(f=>fs.readFileSync(path.join(__dirname,f+".js"),"utf8")).join("\n;\n");
const localStorage={data:new Map(),getItem(k){return this.data.get(k)||null},setItem(k,v){this.data.set(k,v)}};
const window={}, document={querySelector(){return null}};
function toast(){}
module.exports=eval(src+"\n;("+run.toString()+")()");
function run(){
  const ex=addExercise("肩","模拟甲").ex,other=addExercise("腿","模拟乙").ex;
  const item=(id,options={})=>({id,name:ex.name,exerciseId:ex.id,part:"肩",role:"work",mode:"load",equipment:"合成台甲",basis:"单件",unit:"kg",sets:[{weight:10,reps:[5,8],rest:45}],...options});
  const tpl=(...items)=>({format:"form-atlas-template/1",id:uid(),name:"测试",version:1,blocks:[{id:"block",name:"区块",budgetSec:420,items}]});
  const begin=t=>{state.draft=makePlanDraft(t);return state.draft.plan};
  const reopen=()=>{assert(saveState());state=loadState();assert(!stateReadFailed);return state.draft?.plan};
  const done=(p,i,n,input={},partial=false)=>{i.sets[n].input=input;planConfirm(p,i,i.sets[n],partial)};
  const end=p=>{assert(finishPlan(p));assert(!finishPlan(p));reopen();return state.plans[0]};
  let p=begin(tpl(item("a",{sets:[]}),item("b",{enabled:false})));
  p=reopen();assert.equal(p.items.length,1);assert.equal(p.items[0].sets.length,0);
  p.items[0].sets.push(planSlot());state.draft=null;reopen();assert.equal(state.logs.length,0);
  console.log("A empty slots and discard");
  const mixed=tpl(item("w",{role:"warmup",sets:[{},{}]}),item("m",{cue:"合成观察"}),item("p",{role:"posture"}));
  state.templates.push(mixed);p=begin(mixed);done(p,p.items[0],0);done(p,p.items[0],1,{weight:4,reps:6});
  done(p,p.items[1],0,{weight:9,reps:8});done(p,p.items[2],0,{weight:5,reps:10});
  assert.deepEqual(end(p).items.map(i=>i.role),["warmup","work","posture"]);
  assert.equal(state.logs[0].summary.volumeKg,72);assert.equal(state.logs[0].summary.sets,1);
  assert.equal(state.plans[0].items[0].sets[0].weight,undefined);
  console.log("B interleaved roles and observations");
  p=begin(tpl(item("a",{role:"warmup",mode:"body",scope:"每侧每轮"}),item("b",{role:"posture",mode:"time"})));
  done(p,p.items[0],0,{reps:3});done(p,p.items[1],0,{seconds:17},true);
  const prep=end(p);assert(!prep.formal);assert.equal(prep.durationMin,1);assert.equal(prep.items[0].sets[0].reps,3);assert.equal(state.logs.length,1);
  console.log("C preparation only");
  const alt=tpl(item("a"),item("b",{alternativeTo:"a",condition:"甲占用",role:"posture"}));
  p=begin(alt);done(p,p.items[0],0,{weight:10,reps:4});assert.equal(end(p).items[1].status,"unselected");
  p=begin(alt);planSelect(p,p.items[1]);done(p,p.items[1],0);assert.equal(end(p).items[0].status,"replaced");assert(!state.plans[0].formal);
  console.log("D conditional replacement");
  p=begin(tpl(item("a",{sets:[{},{}]})));let i=p.items[0];const h=planHistorySet(i);
  assert.equal(h.weight,10);i.sets[0].input={weight:h.weight,reps:h.reps};p=reopen();i=p.items[0];
  done(p,i,1,{weight:11,reps:3});assert.equal(end(p).items[0].sets[0].input,undefined);
  assert.equal(state.logs[0].entries[0].sets[0].rir,null);assert.equal(state.logs[0].summary.sets,1);
  assert.equal(setTotalReps({reps:8,afterRestReps:2,afterRestIncluded:true}),8);
  console.log("E unconfirmed history and unknown RIR");
  p=begin(tpl(item("a",{sets:[{weight:50},{weight:70}]})));i=p.items[0];done(p,i,0,{weight:18,reps:6,rir:0,rest:0});
  for(const change of [{equipment:"模拟台乙"},{unit:"lbs"},{basis:"合计"},{variant:"模拟变式"},{name:other.name,exerciseId:other.id,part:other.part}]){
    i.sets[1].input.weight=5;planSwitch(i,change);assert(!planDirty(i.sets[1]));assert.equal(i.sets[0].weight,18);assert(!planHistorySet(i));
  }
  done(p,i,1,{weight:6,reps:7});i.sets.push(planSlot());done(p,i,2,{weight:6,reps:5});
  const f=end(p);assert.equal(state.logs[0].summary.sets,3);assert.equal(state.logs[0].entries.length,2);
  assert.equal(f.items[0].sets[0].rir,0);assert.equal(f.items[0].sets[0].restSource,"manual");
  assert.equal(planCandidate(f).blocks[0].items[0].sets[0].weight,undefined);
  assert.equal(f.items[0].sets[2].index,null);
  console.log("F switch machine/unit/basis/exercise and add set");
  p=begin(mixed);p.items.reverse();p.items[0].status="skipped";done(p,p.items[1],0,{weight:9,reps:5});
  p.items[2].sets[0].status="cancelled";delete p.items[2].sets[0].input;
  const g=end(p);assert.deepEqual(g.items.map(x=>x.status),["skipped","done","untouched"]);
  assert.equal(makePlanDraft(mixed).plan.items[0].planId,"w");const v2=persistTemplate(planCandidate(g),"update");
  assert.equal(v2.version,2);assert.equal(g.template.version,1);assert.equal(makePlanDraft(v2).plan.items[0].planId,"m");
  console.log("G order, cancelled slots, version isolation");
  p=begin(tpl(item("t",{mode:"time",unit:"片",sets:[{},{}]})));i=p.items[0];p.note="合成专用反馈";
  done(p,i,0,{seconds:30});done(p,i,1,{seconds:20});planRevoke(i,i.sets[0]);planRevoke(i,i.sets[1]);done(p,i,1,{seconds:33,rir:0});
  p=reopen();const goodWrite=localStorage.setItem;localStorage.setItem=()=>{throw Error()};assert(!finishPlan(p));assert(state.draft);localStorage.setItem=goodWrite;
  const timed=end(p);assert.equal(timed.items[0].sets[0].status,"revoked");assert.equal(state.logs[0].summary.plateSets,0);
  assert.equal(state.logs[0].summary.sets,1);assert.equal(exerciseVolumeGroups(ex.id,ex.name).find(g=>g.kind==="seconds").best.value,33);
  assert(buildLogsText(state.logs).includes("33秒"));assert.equal(buildRecordShareModel([state.logs[0]]).entries[0].groups[0].rows[0].seconds,33);
  const backup=JSON.stringify(state);assert(applyImportedJSON(backup));assert.equal(JSON.stringify(state),backup);
  for(const mutate of [d=>d.plans[0].items[0].sets[1].status="revoked",d=>d.plans[0].privateExtra="x",d=>d.plans.shift(),d=>d.logs[0].durationMin++]) {
    const bad=JSON.parse(backup);mutate(bad);assert(!applyImportedJSON(JSON.stringify(bad)));assert.equal(JSON.stringify(state),backup);
  }
  const off=JSON.stringify(projectTrainingSync(state,{}));
  assert(!off.includes("合成专用反馈"));assert(!off.includes(timed.id));assert(!off.includes(timed.items[0].sets[1].id));
  assert.equal(projectTrainingSync(state,{plans:true}).plans[0].note,"合成专用反馈");
  console.log("H rollback, revocation, corrected time, restore and grants");
  const old=readBackup(JSON.stringify({version:4,exercises:[ex],draft:null,logs:[{date:timed.date,id:"legacy",entries:[{id:"old",name:ex.name,exerciseId:ex.id,part:ex.part,unit:"kg",sets:[{weight:3,reps:6,done:true}]}]}]}));
  assert(!old.plans.length);assert(!old.logs[0].planSession);
  assert.equal(lastEntryFor(ex.id,ex.name),null);
  const free=createDraft([ex.part],timed.date);activateDraftEntry(free,free.entries[0].id);Object.assign(free.entries[0].sets[0],{weight:3,reps:6,done:true});
  state.logs.push(finalizeDraft(free),old.logs[0]);setExerciseUnit(ex.id,"lbs",ex.name);reopen();
  assert.equal(state.logs.at(-1).entries[0].unit,"lbs");assert.equal(state.logs[0].entries[0].unit,"kg");
  assert(!state.logs.at(-2).planSession);assert.equal(state.plans.length,8);
  assert.equal(compareVersions("5.15.0","5.14.0"),1);
  const stats=reviewWeekStats(timed.date);
  assert(Object.values(stats.muscles).some(m=>m.sources.some(s=>s.logId===timed.id && s.sets===1 && !s.assisted)));
  console.log("I free training, old log edit, timing and statistics");
  return projectTrainingSync(state,{plans:true});
}
