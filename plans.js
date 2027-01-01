// One editable draft, immutable template snapshots, and a projection into ordinary logs.
const planRoles = {work:"正式",warmup:"热身",posture:"体态"};
const planModes = {load:"负重",body:"自重",time:"计时"};
const planStates = {done:"完成",partial:"部分完成",skipped:"跳过",unselected:"未选 / 条件不适用",untouched:"未做",replaced:"已替换",cancelled:"已减",revoked:"已撤销",open:"待做"};
const planCopy = value => JSON.parse(JSON.stringify(value));
const planConfirmed = s => ["done","partial"].includes(s.status);
const planOpen = s => ["open","revoked"].includes(s.status);
const planSpec = i => Object.fromEntries(["name","exerciseId","part","equipment","variant","unit","basis","mode","role"].map(k=>[k,i[k] || ""]));
const planSlot = (index=null) => ({id:uid(),index,status:"open",input:{}});
const planBlock = (p,i) => p.template.blocks.find(b=>b.id===i.blockId);
const planOriginal = (p,i) => planBlock(p,i).items.find(a=>a.id===i.planId);
const planGoal = (p,i,s) => s?.index==null ? {} : planOriginal(p,i)?.sets?.[s.index] || {};
const planCount = i => i.sets.filter(planConfirmed).length;
const planPending = i => i.status==="open" && (!i.sets.length || i.sets.some(planOpen));
const planDirty = s => Object.values(s.input || {}).some(x=>x!=="" && x!=null);
function makePlanItem(a,b,extra=false) {
  const ex = state.exercises.find(e=>e.id===a.exerciseId);
  return {...planSpec(a),id:uid(),blockId:b.id,planId:extra?null:a.id,
    status:a.optional || a.alternativeTo || a.condition || b.optional || b.condition ? "unselected":"open",
    name:ex?.name || a.name, exerciseId:ex?.id || "",part:ex?.part || a.part || "",
    unit:a.mode==="load"?(a.unit || ex?.unit || "kg"):"kg",sets:(a.sets||[]).map((_,n)=>planSlot(extra?null:n))};
}
function makePlanDraft(template) {
  validateTemplate(template);
  const openedAt=Date.now(),date=fmtDateFull(openedAt),id=uid();
  const items=template.blocks.flatMap(b=>b.items.filter(a=>a.enabled!==false).map(a=>makePlanItem(a,b)));
  if (!items.length) throw Error("请先启用动作");
  const received = state.deliveryReceipts?.some(r => r.id === template.id && r.version === template.version);
  if (received) {
    // The batch preview explicitly accepts unresolved names without load history.
    for (const item of items) {
      if (!item.exerciseId && !template.blocks.find(b => b.id === item.blockId)
          .items.find(a => a.id === item.planId).exerciseId) item.local = true;
    }
  }
  return {id,date,openedAt,startedAt:openedAt,parts:[template.name],entries:[],activeIds:[],
    plan:{id,date,openedAt,template:planCopy(template),items,sequence:0,current:(items.find(planPending)||items[0]).id}};
}
function startPlan(t) {
  const prev=state.draft;
  const begin=()=>{
    if(state.draft!==prev) return;
    try { state.draft=makePlanDraft(t); } catch(e){toast(e.message);return;}
    if(!saveState()){state.draft=prev;return;}
    navigate("session",{}, {resetStack:true,motion:"train"});
  };
  if(!prev) return begin();
  if(document.querySelector("#cfOk")) return;
  openConfirmSheet({title:"已有训练草稿",desc:"取消后可继续原草稿。另开会丢弃原草稿及其中的确认组。",okText:"丢弃并另开",danger:true,onOk:begin});
}
function planHistorySet(i) {
  if(!i.equipment || !i.exerciseId || i.role!=="work") return;
  for(const log of state.logs.slice().sort(logSortNewestFirst)){
    if(!historyLogAllowed(log,state.draft?.date || fmtDateFull(Date.now()))) continue;
    for(const en of log.entries.slice().reverse()){
      if(en.exerciseId!==i.exerciseId || en.equipmentId!==i.equipment || en.unit!==i.unit ||
        (en.mode||"load")!==i.mode || (en.variant||"")!==i.variant || (en.basis||"")!==i.basis) continue;
      const s=en.sets.slice().reverse().find(setDone);
      if(s) return {...s,reps:setTotalReps(s)};
    }
  }
}
function planSwitch(i,change) {
  Object.assign(i,change);
  if(i.mode!=="load") i.unit="kg";
  for(const s of i.sets.filter(planOpen)) s.input={};
}
function planSelect(p,i) {
  const a=planOriginal(p,i);
  const group=a?.alternativeTo || i.planId;
  if(group) for(const other of p.items){
    if(other===i || other.blockId!==i.blockId) continue;
    if((other.planId===group || planOriginal(p,other)?.alternativeTo===group) && other.status!=="unselected"){
      other.status="replaced";other.replacedBy=i.id;
    }
  }
  delete i.replacedBy;
  i.status="open";
}
function planConfirm(p,i,s,partial=false) {
  if(!planOpen(s) || i.status!=="open" || !i.sets.includes(s)) return;
  if(!i.exerciseId && !i.local) throw Error("请匹配动作或明确使用原名");
  const fields={};
  for(const key of ["weight","reps","seconds","rir","rest"]){
    if((key==="weight" && i.mode!=="load") || (key==="seconds" && i.mode!=="time") || (key==="reps" && i.mode==="time")) continue;
    const raw=s.input[key];
    if(raw==="" || raw==null) continue;
    const n=Number(raw);
    if(!Number.isFinite(n) || n<0 || n>100000 || (["reps","seconds"].includes(key) && (!Number.isInteger(n)||!n)) ||
        (key==="rir" && n>10)) throw Error("请检查实际数值，余力范围 0–10");
    fields[key]=n;
  }
  if(i.role==="work" && (partial || (i.mode==="time" ? !fields.seconds : !fields.reps || (i.mode==="load" && fields.weight==null))))
    throw Error(i.mode==="time"?"请填写实际秒数":i.mode==="body"?"请填写次数":"请填写负荷和次数");
  if(fields.rest!=null) fields.restSource="manual";
  const confirmed={id:s.id,index:s.index,status:partial?"partial":"done",order:s.previousOrder || ++p.sequence,
    ...planSpec(i),...fields};
  i.sets[i.sets.indexOf(s)]=confirmed;
}
function planRevoke(i,s) {
  if(!planConfirmed(s)) return;
  const input=Object.fromEntries(["weight","reps","seconds","rir","rest"].filter(k=>s[k]!=null).map(k=>[k,s[k]]));
  i.sets[i.sets.indexOf(s)]={id:s.id,index:s.index,status:"revoked",previousOrder:s.order,input:
    JSON.stringify(planSpec(s))===JSON.stringify(planSpec(i))?input:{}};
  // A correction must not silently reactivate a replaced or skipped item.
}
function planResult(p) {
  const result=planCopy(p);
  delete result.current;delete result.timer;delete result.sequence;
  const rows=[];
  const plannedOrder=p.template.blocks.flatMap(b=>b.items.filter(a=>a.enabled!==false).map(a=>a.id));
  const instanceOrder=p.items.map(i=>i.planId).filter(Boolean);
  for(const i of result.items){
    for(const s of i.sets){
      if(planOpen(s)){delete s.input;if(s.status==="open") s.status="untouched";}
      if(planConfirmed(s) && s.role==="work") rows.push({i,s});
    }
    const count=planCount(i);
    const a=planOriginal(result,i);
    i.changes=[
      ...(a && plannedOrder.indexOf(a.id)!==instanceOrder.indexOf(a.id)?["reordered"]:[]),
      ...(!a?["added"]:[]),...(i.replacedBy?["replaced"]:[]),
      ...(a?.alternativeTo && i.status!=="unselected"?["alternative"]:[]),
      ...(i.sets.some(s=>s.index===null)?["addedSet"]:[]),
      ...(i.sets.some(s=>s.status==="cancelled")?["reduced"]:[]),
      ...(i.sets.some(s=>s.status==="revoked")?["revoked"]:[]),
      ...(a && i.sets.some(s=>planConfirmed(s) && (s.name!==a.name || (a.exerciseId && s.exerciseId!==a.exerciseId)))?["exercise"]:[]),
      ...(a && i.sets.some(s=>planConfirmed(s) && ["unit","equipment","variant","basis","mode"].some(k=>(s[k]||"")!==(a[k]||(k==="unit"?s.unit:""))))?["measurement"]:[])
    ].join(",");
    i.completion=count ? (i.sets.some(s=>s.status!=="done")?"partial":"done"):"untouched";
    if(i.status==="open") i.status=i.completion;
  }
  const entries=[];
  for(const {i,s} of rows.sort((a,b)=>a.s.order-b.s.order)){
    let en=entries.at(-1);
    if(!en || en.planItemId!==i.id || en.exerciseId!==s.exerciseId || en.name!==s.name ||
      en.equipmentId!==s.equipment || en.variant!==s.variant || en.mode!==s.mode || en.basis!==s.basis || en.unit!==s.unit){
      en={id:s.id,planItemId:i.id,exerciseId:s.exerciseId,name:s.name,part:s.part,unit:s.unit,
        equipmentId:s.equipment,variant:s.variant,basis:s.basis,mode:s.mode,sets:[]};
      entries.push(en);
    }
    en.sets.push({id:s.id,setNo:en.sets.length+1,weight:s.weight??0,reps:s.reps??0,
      ...(s.seconds!=null?{seconds:s.seconds}:{}),rir:s.rir??null,done:true,skipped:false});
  }
  const log=finalizeDraft({entries,parts:[],date:p.date,startedAt:p.openedAt,openedAt:p.openedAt});
  if(log){log.id=p.id;log.planSession=true;}
  const endAt=log?.endAt??Date.now(),mins=Math.max(1,Math.round((endAt-p.openedAt)/60000));
  Object.assign(result,{formal:!!log,endAt,durationMin:Math.min(mins,DURATION_CAP_MIN),durationCapped:mins>DURATION_CAP_MIN});
  return {result,log};
}
function finishPlan(p) {
  if(state.draft?.plan!==p || state.plans.some(x=>x.id===p.id)) return false;
  const {result,log}=planResult(p);
  if(!result.items.some(planCount)) return false;
  const before=state.draft;
  state.plans.unshift(result);state.draft=null;
  if(log){state.logs.unshift(log);recalcPRs();}
  if(!saveState()){
    state.draft=before;state.plans.shift();
    if(log){state.logs.shift();recalcPRs();}
    return false;
  }
  autoBackup();return true;
}
function validatePlanBackup(data) {
  const fail=()=>{throw Error("训练方案备份损坏");};
  const only=(obj,keys,nested=[])=>{
    for(const [k,v] of Object.entries(obj)){
      if(!keys.split(" ").includes(k) || (!nested.includes(k) && v!==null && !["number","boolean","string"].includes(typeof v))) fail();
    }
  };
  const spec="name exerciseId part equipment variant unit basis mode role";
  const ids=new Set();
  for(const t of data.templates){
    validateTemplate(t);
    const key=JSON.stringify([t.id,t.version]);
    if(ids.has(key)) fail();ids.add(key);
  }
  ids.clear();
  for(const p of data.plans.concat(data.draft?.plan?[data.draft.plan]:[])){
    validateTemplate(p.template);
    const draft=p===data.draft?.plan;
    only(p,"id date openedAt template items reason note smooth crowd "+(draft?"sequence current timer":"formal endAt durationMin durationCapped"),["template","items","timer"]);
    if(p.timer) only(p.timer,"seconds setId end");
    if(typeof p.id!=="string" || !p.id || ids.has(p.id) || !Number.isFinite(p.openedAt) ||
      !Array.isArray(p.items) || !p.items.length || !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) fail();
    ids.add(p.id);
    if(draft ? (data.draft.id!==p.id || !Number.isInteger(p.sequence) || !p.items.some(i=>i.id===p.current)) :
      (p.formal!==data.logs.some(l=>l.id===p.id && l.planSession))) fail();
    const seen=new Set(),orders=new Set(),work=[];
    const originalIds=new Set(p.template.blocks.flatMap(b=>b.items.filter(a=>a.enabled!==false).map(a=>a.id)));
    for(const i of p.items){
      only(i,"id planId blockId status local replacedBy completion changes reason note sets "+spec,["sets"]);
      if(i.planId!==null && !originalIds.delete(i.planId)) fail();
      if(!["open","done","partial","skipped","unselected","untouched","replaced"].includes(i.status) || !planBlock(p,i) || (i.planId!==null && !planOriginal(p,i)) || !Array.isArray(i.sets) ||
        !Object.hasOwn(planRoles,i.role) || !Object.hasOwn(planModes,i.mode) || !Object.hasOwn(planStates,i.status) ||
        !i.id || seen.has(i.id) || typeof i.name!=="string") fail();
      seen.add(i.id);
      for(const s of i.sets){
        only(s,"id index status previousOrder order weight reps seconds rir rest restSource "+spec+(draft?" input":""),["input"]);
        if(s.input) only(s.input,"weight reps seconds rir rest");
        if(s.index!==null && (!Number.isInteger(s.index) || s.index<0 || !planOriginal(p,i)?.sets?.[s.index])) fail();
        for(const k of ["weight","reps","seconds","rir","rest"]){
          if(s[k]!=null && (!Number.isFinite(s[k]) || s[k]<0 || s[k]>100000)) fail();
        }
        if(planConfirmed(s)){
          if(orders.has(s.order) || s.order<1 || (draft && s.order>p.sequence) || s.role!==i.role ||
             !Object.hasOwn(planModes,s.mode) || typeof s.name!=="string" || !UNITS.includes(s.unit)) fail();
          orders.add(s.order);
          if(s.role==="work"){
            if(s.mode==="time" ? !(s.seconds>0) : !(s.reps>0) || (s.mode==="load" && !(s.weight>=0))) fail();
            work.push({i,s});
          }
        }else if(!(draft?["open","cancelled","revoked"]:["untouched","cancelled","revoked"]).includes(s.status)) fail();
        if(!s.id || seen.has(s.id) || !Object.hasOwn(planStates,s.status) ||
          (draft && planOpen(s) && (!s.input || typeof s.input!=="object")) ||
          (planConfirmed(s) && (!Number.isInteger(s.order) || !Object.hasOwn(planRoles,s.role)))) fail();
        seen.add(s.id);
      }
    }
    if(originalIds.size) fail();
    if(draft) continue;
    if(p.formal!==(work.length>0) || !orders.size || !Number.isFinite(p.endAt) || !Number.isInteger(p.durationMin) || p.durationMin<1 || p.durationMin>300) fail();
    if(!p.formal) continue;
    const logs=data.logs.filter(l=>l.id===p.id);
    if(logs.length!==1) fail();
    const [log]=logs;
    if(["date","openedAt","endAt","durationMin","durationCapped"].some(k=>p[k]!==log[k])) fail();
    const actual=log.entries.flatMap(e=>e.sets.map(x=>({e,x})));
    if(actual.length!==work.length) fail();
    work.sort((a,b)=>a.s.order-b.s.order).forEach(({i,s},n)=>{
      const {e,x}=actual[n];
      if(e.part!==migratePart(s.part,s.name) && e.part!==s.part) fail();
      if(e.planItemId!==i.id || e.equipmentId!==s.equipment || !x.done || x.skipped ||
          ["name","exerciseId","variant","mode","basis","unit"].some(k=>e[k]!==s[k]) ||
          x.id!==s.id || x.weight!==(s.weight??0) || x.reps!==(s.reps??0) || x.seconds!==s.seconds ||
          x.rir!==(s.rir??null) || x.afterRestReps || x.actual) fail();
    });
  }
  if((data.logs||[]).some(l=>l.planSession && !data.plans.some(p=>p.formal && p.id===l.id))) fail();
}


// Plan views share one live screen. Only deliberate confirmations produce results.
const planBtn=(action,label,arg="",cls="")=>'<button class="'+cls+'" data-act="'+action+'" data-arg="'+esc(arg)+'">'+esc(label)+'</button>';
const planJoin=xs=>xs.filter(v=>v!==undefined && v!==null && v!=="").map(esc).join(" · ");
function planTarget(g,unit) {
  return planJoin([["weight"," "+(unit||"单位未定")],["reps"," 次"],["seconds"," 秒"],["rir"," RIR"],["rest"," 秒休息"]]
    .map(([k,suffix])=>g[k]==null?"":[g[k]].flat().join("–")+suffix)) || "目标留空";
}
function planActual(s) {
  return planJoin([s.weight!=null?s.weight+" "+s.unit:"",s.reps!=null?s.reps+" 次":"",s.seconds!=null?s.seconds+" 秒":"",
    s.rir!=null?"RIR "+s.rir:"",s.rest!=null?"实休 "+s.rest+" 秒（手记）":""]);
}
function planInput(field,label,value="",type="text") {
  return '<label>'+esc(label)+'<input data-field="'+field+'" '+(type==="number"?'type="number" min="0" step="any" inputmode="decimal"':'maxlength="100"')+' value="'+esc(value??"")+'"></label>';
}
function planChoice(key,label,value,options) {
  return '<label>'+label+'<select data-choice="'+key+'">'+Object.entries(options).map(([k,v])=>
    '<option value="'+esc(k)+'" '+(value===k?'selected':'')+'>'+esc(v)+'</option>').join("")+'</select></label>';
}
function planFeedback(obj,prefix) {
  return '<div class="pn-fields">'+planChoice(prefix+"reason","原因",obj.reason||"",{"":"未填","时间不足":"时间不足","设备占用":"设备占用","主动调整":"主动调整"})+
    planInput(prefix+"note","短备注",obj.note)+'</div>';
}
function planOverview(p) {
  return '<div class="pn-index">'+p.items.map((i,n)=>{
    const b=planBlock(p,i),a=planOriginal(p,i);
    return (p.items[n-1]?.blockId!==i.blockId?'<p>'+planJoin([b.name,b.optional?"可选":"",b.budgetSec?"合计限时 "+b.budgetSec+" 秒":"",b.condition])+'</p>':"")+
      planBtn("go",pad2(n+1)+"　"+i.name+" · "+planRoles[i.role]+"　"+(i.status==="open" && !planPending(i)?planCount(i)+" 组":planStates[i.status])+(a?.alternativeTo?" · 替代":"")+(a?.condition?" · "+a.condition:""),i.id,i.id===p.current?"active":"");
  }).join("")+planBtn("extra","＋ 临时动作")+'</div>';
}
function planReport(p) {
  return '<p>'+planJoin([p.date,new Date(p.openedAt).toTimeString().slice(0,5),p.template.name,"v"+p.template.version,
    p.formal?"正式训练":"仅执行反馈",p.durationMin+" 分钟"+(p.durationCapped?"（封顶）":""),p.reason,p.note,p.smooth,p.crowd])+'</p>'+
    p.items.map(i=>{
      const a=planOriginal(p,i);
      return '<section><strong>'+planJoin([planBlock(p,i).name,a?.name||"临时加入",i.name!==a?.name?"→ "+i.name:"",planRoles[i.role],planStates[i.status],i.completion!==i.status && planCount(i)?planStates[i.completion]:"",i.reason,i.note])+'</strong>'+
        i.sets.map(s=>'<p>'+(s.index==null?"加组":"第 "+(s.index+1)+" 组")+" · "+planStates[s.status]+
          (planConfirmed(s)?"　"+planJoin(["#"+s.order,s.name,s.equipment||"设备未知",s.variant,s.basis,planModes[s.mode]])+" "+planActual(s):"")+'</p>').join("")+'</section>';
    }).join("")+'<details><summary>原计划 · '+esc(p.template.name)+' v'+p.template.version+'</summary><p>'+planJoin([p.template.purpose,p.template.cue])+'</p>'+
    p.template.blocks.map(b=>'<h3>'+planJoin([b.name,b.optional?"可选":"",b.budgetSec?"合计限时 "+b.budgetSec+" 秒":"",b.condition])+'</h3>'+
      b.items.map(a=>'<p>'+planJoin([a.enabled===false?"未启用":"",a.name,planRoles[a.role],planModes[a.mode],a.unit,a.equipment,a.variant,a.basis,a.scope,a.optional?"可选":"",a.alternativeTo?"替代 "+b.items.find(x=>x.id===a.alternativeTo)?.name:"",a.condition,a.cue,a.purpose,a.tips,a.exit])+'<br>'+(a.sets||[]).map(g=>planTarget(g,a.unit)).join(" / ")+'</p>').join("")).join("")+'</details>';
}
function planCandidate(p) {
  const t=planCopy(p.template);
  for(const b of t.blocks){
    const changed=p.items.filter(i=>i.blockId===b.id).map(i=>{
      const a={...planOriginal(p,i),id:i.planId||i.id,...planSpec(i)};
      if(i.mode!=="load" || (!planOriginal(p,i)?.unit && !planOriginal(p,i)?.sets?.some(g=>g.weight!=null) && i.unit==="kg")) delete a.unit;
      for(const k of Object.keys(a)) if(a[k]==="") delete a[k];
      const original=planOriginal(p,i);
      const changedLoad=original && ["name","exerciseId","equipment","unit","basis","variant","mode"].some(k=>(original[k]||(k==="unit"?i.unit:""))!==(i[k]||""));
      const goals=i.sets.filter(s=>s.status!=="cancelled" && (i.status!=="skipped" || !planCount(i) || planConfirmed(s))).map(s=>{
        const g=planCopy(planGoal(p,i,s));
        if(changedLoad) delete g.weight;
        if(original && original.mode!==i.mode) {delete g.reps;delete g.seconds;}
        return g;
      });
      if(goals.length) a.sets=goals;else delete a.sets;
      if(i.status==="skipped" && !planCount(i)) a.enabled=false;
      return a;
    });
    b.items.forEach((a,n)=>{if(a.enabled===false) changed.splice(n,0,a);});
    b.items=changed;
  }
  return validateTemplate(t);
}
function renderPlanHistory(root,params={}) {
  const scr=el('<div class="screen pn"></div>');
  const list=state.plans.filter(p=>!params.date || p.date===params.date);
  scr.innerHTML='<div class="topbar"><button class="icon-btn" data-act="back">'+ICONS.back+'</button><div class="title">执行回顾</div><div></div></div><div class="card-list">'+
    (list.map(p=>'<details '+(params.id===p.id?"open":"")+'><summary>'+planJoin([p.date,p.template.name,"v"+p.template.version,p.formal?"正式":"仅反馈"])+'</summary>'+
      planReport(p)+planBtn("candidate","预览变更并另存或更新模板",p.id)+(!p.formal?planBtn("remove","删除反馈",p.id):"")+'</details>').join("")||'<p>暂无执行记录</p>')+'</div>';
  root.appendChild(scr);
  scr.onclick=e=>{
    const b=e.target.closest("[data-act]");if(!b)return;
    if(b.dataset.act==="back") return params.finished?switchTab("records"):back();
    const p=list.find(x=>x.id===b.dataset.arg);
    if(b.dataset.act==="candidate"){
      try {navigate("templates",{candidate:planCandidate(p)});}catch(err){toast(err.message);}
    }else openConfirmSheet({title:"删除这条执行反馈？",danger:true,onOk:()=>{
      const prev=state.plans;state.plans=prev.filter(x=>x!==p);
      if(!saveState()) state.plans=prev;else navigate("planHistory",params,{replace:true});
    }});
  };
  return scr;
}
function planEditor(p,i,s) {
  const a=planOriginal(p,i),b=planBlock(p,i),g=planGoal(p,i,s),hist=planHistorySet(i);
  const mapping=planChoice("exerciseId","匹配或更换动作",i.exerciseId,{"":"请选择",...Object.fromEntries(state.exercises.map(e=>[e.id,e.name+" · "+e.part]))});
  const unresolved=!i.exerciseId && !i.local;
  const slots=i.sets.filter(planOpen);
  const reference='<div class="pn-ref">'+(hist?'<div class="pn-history">同机上次　'+planActual({...hist,unit:i.unit})+planBtn("copy","采用")+'</div>':'<small>暂无可比历史</small>')+'</div>';
  const body=i.status!=="open" ? planBtn("select",a?.alternativeTo?"条件成立，替换原项":"选用此项","","primary") :
    unresolved?'<p>未匹配 · '+esc(a?.name||i.name)+'。不引用历史负荷。</p>'+mapping+planBtn("local","按原名记录，不匹配历史") :
    !s?'<p>'+(planCount(i)?"已确认 "+planCount(i)+" 组":"本项未定组数")+'</p>'+planBtn("add","＋ 添加一组","","primary"):
    '<div class="pn-target"><small>'+(s.index==null?"临时加组":"计划 · 第 "+(s.index+1)+" / "+(a?.sets?.length||i.sets.length)+" 组")+'</small><strong>'+planTarget(g,a?.unit||"单位未定")+'</strong>'+

      '<p>'+planJoin([a?.scope,i.equipment||"设备未知，无法确认同机",i.variant,i.basis,planModes[i.mode],i.mode==="load"?i.unit:""])+'</p></div>'+
    (slots.length>1?'<div class="pn-slots">'+slots.map(x=>planBtn("slot",(x.index===null?"加":"组")+(i.sets.indexOf(x)+1)+(planDirty(x)?" · 已填":""),x.id,x===s?"active":"")).join("")+'</div>':"")+
    reference+
    '<div class="pn-fields">'+(i.mode==="load"?planInput("weight","实做 "+i.unit,s.input.weight,"number"):"")+
    (i.mode==="time"?planInput("seconds","实际秒数",s.input.seconds,"number"):planInput("reps","实际次数",s.input.reps,"number"))+
    planInput("rir","余力 RIR",s.input.rir,"number")+'</div>'+
    '<details><summary>实际休息（选填）</summary>'+planInput("rest","本组前实休秒数 · 手记",s.input.rest,"number")+'</details>'+
    '<div class="pn-row">'+planBtn("confirm",i.role==="work"?"确认本组":"做过了","","primary")+
    (i.role==="work"?"":planBtn("partial","部分完成"))+planBtn("reduce","减此组")+'</div>';
  return '<p class="pn-kicker">'+planJoin([b.name,b.budgetSec?"合计限时 "+b.budgetSec+" 秒":"",b.condition,b.optional?"可选":"",planRoles[i.role],a?.condition])+'</p>'+
    '<h2>'+esc(i.name)+'</h2><p>'+planJoin([a?.cue,a?.alternativeTo?"替代 "+b.items.find(x=>x.id===a.alternativeTo)?.name:""])+'</p>'+
    (a?.purpose||a?.tips||a?.exit?'<details><summary>目的、要点与退出条件</summary><p>'+planJoin([a.purpose,a.tips,a.exit])+'</p></details>':"")+
    body+
    '<div class="pn-row">'+(s && i.status==="open" && !unresolved?planBtn("add","＋ 加组"):"")+planBtn("next","下一项 ›")+
    (planPending(i)?planBtn("skip","跳过剩余"):"")+'</div>'+
    i.sets.map(x=>planConfirmed(x)?'<div class="pn-history">#'+x.order+" "+planJoin([x.name,x.equipment,x.variant,x.basis,planStates[x.status]])+" "+planActual(x)+planBtn("undo","撤销重记",x.id)+'</div>':"").join("")+
    '<details class="pn-change"><summary>换动作、设备或口径</summary><p>只改剩余组，清空未确认输入。已确认组保留原值。</p>'+mapping+
    '<div class="pn-fields">'+planInput("spec.equipment","设备",i.equipment)+planInput("spec.variant","变式",i.variant)+planInput("spec.basis","口径",i.basis)+'</div>'+
    '<div class="pn-fields">'+planChoice("mode","计量",i.mode,planModes)+(i.mode==="load"?planChoice("unit","单位",i.unit,{"kg":"kg","lbs":"lbs","片":"片"}):"")+planChoice("part","部位",i.part,{"":"未标",...Object.fromEntries(PARTS.map(x=>[x,x]))})+'</div></details>'+
    '<details><summary>调序、结束区块与反馈</summary>'+planBtn("up","提前")+planBtn("down","推后")+planBtn("block","结束此区块")+planFeedback(i,"item.")+'</details>';
}


function renderPlanSession(root) {
  const scr=el('<div class="screen pn"></div>'),p=state.draft.plan;
  root.appendChild(scr);
  let saved=JSON.stringify(p),ending=false,slotId="";
  const current=()=>p.items.find(i=>i.id===p.current);
  const active=i=>i.sets.find(x=>x.id===slotId && planOpen(x)) || i.sets.find(planOpen);
  function commit(redraw=true){
    if(state.draft?.plan!==p) return;
    if(!saveState()){const previous=JSON.parse(saved);for(const k of Object.keys(p)) if(!(k in previous)) delete p[k];Object.assign(p,previous);redraw=true;}
    else saved=JSON.stringify(p);
    if(redraw) draw();
  }
  function advance(i){
    slotId="";
    const n=p.items.indexOf(i);
    const next=p.items.slice(n+1).concat(p.items.slice(0,n)).find(planPending);
    if(next) p.current=next.id;
    else if(!planPending(i)) toast("已到末项，可结束或选做其他内容");
  }
  function timerText(){
    const label=scr.querySelector("#pnTime");
    if(label && p.timer) label.textContent=p.timer.end ? "休息 "+fmtClock(p.timer.end-Date.now()) : "休息 "+p.timer.seconds+" 秒";
  }
  function draw(){
    const i=current(),s=active(i),t=p.template;
    const dirty=p.items.flatMap(a=>a.sets.filter(planDirty).map(x=>esc(a.name)+" 第 "+(a.sets.indexOf(x)+1)+" 组 · "+planActual({...x.input,unit:a.unit})));
    const review=ending?planResult(p):null;
    const rest=p.timer?'<div class="pn-history"><span id="pnTime"></span>'+(!p.timer.end?planBtn("rest","开始"):"")+planBtn("less","−15")+planBtn("more","＋15")+planBtn("dismiss","跳过")+'</div>':"";
    scr.innerHTML='<div class="topbar"><button class="icon-btn" data-act="back">'+ICONS.back+'</button><div class="title">'+(ending?"结束前核对":esc(t.name))+'</div>'+
      planBtn(ending?"return":"end",ending?"补记":"结束")+'</div><div class="card-list">'+
      (ending?'<h2>已确认 '+(review.log?.summary.sets||0)+' 个正式组</h2>'+
        (dirty.length?'<p class="pn-alert">以下输入未确认，保存时舍弃</p>'+dirty.join("<br>"):"")+
        planFeedback(p,"session.")+'<div class="pn-fields">'+planChoice("session.smooth","练习感受",p.smooth,{"":"未填","更顺":"更顺","没变化":"没变化","不顺":"不顺"})+
        planChoice("session.crowd","影响正课",p.crowd,{"":"未填","挤占正课":"挤占正课","未挤占":"未挤占"})+'</div>'+
        (p.items.some(planCount)?planBtn("save",(dirty.length?"舍弃未确认输入并":"")+(review.log?"保存训练":"仅保留执行反馈"),"","primary"):"<p>尚未确认任何内容，可返回补记或丢弃。</p>")+
        planBtn("return","返回补记")+planReport(review.result):
        '<details class="pn-all"><summary>全程 · v'+t.version+'　'+(p.items.indexOf(i)+1)+' / '+p.items.length+' 项</summary><p>'+planJoin([t.purpose,t.cue])+'</p>'+planOverview(p)+'</details>'+
        rest+planEditor(p,i,s)+planBtn("extra","＋ 临时动作")+planBtn("restart","另开训练"))+
      planBtn("discard","丢弃草稿","","pn-danger")+'</div>';
    timerText();
  }
  scr.oninput=e=>{
    const key=e.target.dataset.field;if(!key || key.startsWith("new")) return;
    const i=current(),s=active(i),v=e.target.value;
    if(key.startsWith("spec.")){
      planSwitch(i,{[key.slice(5)]:v.trim()});
      const ref=scr.querySelector(".pn-ref");if(ref) ref.textContent="计量已改，重新核对同机记录";
      scr.querySelectorAll('input[type=number]').forEach(x=>x.value="");
    }else if(key==="session.note") p.note=v;
    else if(key==="item.note") i.note=v;
    else if(s) s.input[key]=v;
    commit(false);
  };
  scr.onchange=e=>{
    const key=e.target.dataset.choice,i=current(),v=e.target.value;
    if(e.target.dataset.field?.startsWith("spec.")){
      // Refresh the reference and goal without swallowing the next tap.
      const h=scr.querySelector(".pn-target p");
      if(h) h.textContent=[planOriginal(p,i)?.scope,i.equipment||"设备未知，无法确认同机",i.variant,i.basis,planModes[i.mode],i.unit].filter(Boolean).join(" · ");
      const ref=scr.querySelector(".pn-ref");
      if(ref) ref.replaceWith(el('<div>'+planEditor(p,i,active(i))+'</div>').querySelector(".pn-ref"));
    }
    if(!key || key.startsWith("new")) return;
    if(key.startsWith("session.")) p[key.slice(8)]=v;
    else if(key==="item.reason") i.reason=v;
    else if(key==="exerciseId"){
      const ex=findExercise(v);if(!ex){e.target.value=i.exerciseId;return;}
      planSwitch(i,{name:ex.name,exerciseId:ex.id,part:ex.part,unit:ex.unit||"kg",equipment:"",variant:"",basis:"",local:false});
    }else planSwitch(i,{[key]:v});
    const spec=e.target.closest(".pn-change");
    commit(!key.includes("."));
    if(spec) scr.querySelector(".pn-change").open=true;
  };
  scr.onclick=e=>{
    const btn=e.target.closest("[data-act]");
    if(!btn || !scr.isConnected || state.draft?.plan!==p) return;
    const {act,arg}=btn.dataset,i=current(),s=active(i);
    const ask=(title,fn)=>openConfirmSheet({title,danger:true,onOk:()=>{
      if(state.draft?.plan!==p) return;
      fn();commit();
    }});
    try {
      switch(act){
        case "back": if(!ending) return switchTab("records"); // fall through
        case "return": ending=false;break;
        case "restart": return navigate("startPicker",{restart:true});
        case "go": p.current=arg;slotId="";break;
        case "next": advance(i);if(p.current===i.id){scr.querySelector(".pn-all").open=true;return;}break;
        case "select": planSelect(p,i);break;
        case "slot":slotId=arg;break;
        case "local": i.local=true;break;
        case "add": {const x=planSlot();i.sets.push(x);slotId=x.id;break;}
        case "reduce": return ask("减去此组并舍弃该组输入？",()=>{s.status="cancelled";delete s.input;});
        case "copy": {
          const h=planHistorySet(i);if(!h)return;
          for(const k of i.mode==="time"?["seconds"]:i.mode==="body"?["reps"]:["weight","reps"]) s.input[k]=String(h[k]);
          break;
        }
        case "confirm":case "partial":{
          const rest=planGoal(p,i,s).rest;
          planConfirm(p,i,s,act==="partial");slotId="";
          if(rest!=null) p.timer={seconds:[rest].flat()[0],setId:s.id};else if(!p.timer?.end || p.timer.end<=Date.now()) delete p.timer;
          if(!planPending(i)) advance(i);
          haptic("save");break;
        }
        case "undo": return ask("撤销此组？重新确认后才计入。",()=>{
          planRevoke(i,i.sets.find(x=>x.id===arg));slotId=arg;
          if(p.timer?.setId===arg) delete p.timer;
        });
        case "rest":p.timer.end=Date.now()+p.timer.seconds*1000;break;
        case "less":case "more":{
          const d=act==="more"?15:-15;
          if(p.timer.end)p.timer.end=Math.max(Date.now(),p.timer.end+d*1000);
          else p.timer.seconds=Math.max(0,p.timer.seconds+d);
          break;
        }
        case "dismiss":delete p.timer;break;
        case "up":case "down":{
          const n=p.items.indexOf(i),m=n+(act==="up"?-1:1);
          if(!p.items[m])return toast("已到边界");
          [p.items[n],p.items[m]]=[p.items[m],i];commit();scr.querySelector(".pn-all").open=true;return;
        }
        case "skip":if(planPending(i)){i.status="skipped";advance(i);}break;
        case "block":return ask("跳过本区块剩余项目？",()=>{
          for(const x of p.items) if(x.blockId===i.blockId && planPending(x)) x.status="skipped";
          advance(i);
        });
        case "extra":{
          const form=el('<div class="pn-extra"><h3>临时加入</h3>'+planInput("newName","动作名称")+planChoice("newRole","用途","work",planRoles)+
            planChoice("newMode","计量","load",planModes)+planBtn("insert","加入本次","","primary")+planBtn("cancelExtra","取消")+'</div>');
          scr.querySelector(".card-list").replaceChildren(form);
          form.querySelector("input").focus();return;
        }
        case "insert":{
          const [name,role,mode]=Array.from(scr.querySelectorAll(".pn-extra input,.pn-extra select"),x=>x.value.trim());
          if(!name || name.length>100) return toast("请填写 100 字以内的名称");
          const x=makePlanItem({name,role,mode,sets:[{}]},planBlock(p,i),true);
          x.local=true;x.status="open";p.items.splice(p.items.indexOf(i)+1,0,x);p.current=x.id;break;
        }
        case "cancelExtra":break;
        case "end":ending=true;break;
        case "save":if(finishPlan(p)) navigate("planHistory",{id:p.id,finished:true},{resetStack:true});return;
        case "discard":return openConfirmSheet({title:"丢弃本次草稿？",desc:"已确认和未确认内容均不会保存。",danger:true,onOk:()=>{
          const before=state.draft;if(before?.plan!==p)return;
          state.draft=null;if(!saveState())state.draft=before;else switchTab("records");
        }});
      }
      commit();
    } catch(err){toast(err.message);}
  };
  scr.__planBack=()=>{if(ending || scr.querySelector(".pn-extra")){ending=false;draw();return true;} return false;};
  draw();startScreenTimer(timerText,500);return scr;
}

