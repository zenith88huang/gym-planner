'use strict'
// 同一读取模型供 stdio 和离线分享页使用。只把白名单字段带入结果。
const Atlas = (() => {
  const T = typeof module !== 'undefined' ? require('./tables.js') : atlasTables
  const own = (o,k) => Object.hasOwn(o,k) ? o[k] : undefined
  const object = x => !!x && typeof x==='object' && !Array.isArray(x)
  const check = ok => { if(!ok) throw Error('invalid') }
  const units = ['kg','lbs','片']
  function day(x) {
    check(typeof x==='string' && /^\d{4}-\d\d-\d\d$/.test(x) && Number.isFinite(Date.parse(x)) &&
      new Date(x).toISOString().slice(0,10)===x)
    return x
  }
  function localDay(t) {
    check(Number.isFinite(t))
    const d=new Date(t)
    return day([d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-'))
  }
  function label(s) {
    check(typeof s==='string' && s.trim() && s.length<=512 && !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(s))
    return s.trim()
  }
  function plannedLabel(s) {
    check(typeof s==='string' && s.trim() && s.length<=512 && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(s))
    return s.trim()
  }
  function part(e){
    if(e.part==='臂'||e.part==='手臂') return /臂屈伸|下压|碎颅|窄距|过顶|后踢/.test(e.name)?'肱三':'肱二'
    return e.part==='核心'?'腹':e.part
  }
  function mapper(ui) {
    const custom=ui.reviewMappings??{}, extra=ui.reviewCustomMuscles??{}
    check(object(custom)&&object(extra))
    const name=id=>own(T.muscles,id)?.name || own(extra,id)
    function parent(a,b) {
      for(let p=own(T.muscles,b)?.parent;p;p=own(T.muscles,p)?.parent) if(p===a)return true
      return false
    }
    function clean(ids=[]) {
      check(Array.isArray(ids)&&ids.length<=128)
      const keys=[...new Set(ids.filter(id=>typeof id==='string' && typeof name(id)==='string' && name(id)))]
      return keys.filter(k=>!keys.some(x=>parent(k,x)))
    }
    return e=>{
      const preset=own(T.preset,part(e)+'/'+e.name)
      const legacy=e.exerciseId||e.id
      const chosen=own(custom,e.name.trim()) || (typeof legacy==='string' && own(custom,legacy))
      const m=chosen || (typeof preset==='string'?{primary:[preset]}:preset) || {primary:[own(T.broad,part(e))]}
      check(object(m))
      const p=clean(m.primary)
      const s=clean(m.secondary).filter(id=>!p.some(other=>id===other||parent(id,other)||parent(other,id)))
      const item=id=>({key:id,name:label(name(id))})
      return {direct:p.map(item),assisted:s.map(item)}
    }
  }
  const round=n=>Math.round(n*1e6)/1e6
  function totals(rows) {
    let kg=0, bodyweightReps=0
    const plateReps=new Map()
    for(const r of rows){
      if(r.mode==='time'||(!r.reps&&r.seconds!=null))continue
      const raw=r.weight*r.reps
      if(r.unit==='片'){
        const k=JSON.stringify([r.exercise,r.equipment,r.basis,r.variant,r.mode])
        if(!plateReps.has(k))plateReps.set(k,{exercise:r.exercise,equipment:r.equipment,
          ...(r.basis==null?{}:{basis:r.basis}),...(r.variant==null?{}:{variant:r.variant}),
          ...(r.mode==null?{}:{mode:r.mode}),plateReps:0})
        plateReps.get(k).plateReps+=raw
      }else if(!r.weight)bodyweightReps+=r.reps
      else kg+=raw*(r.unit==='lbs'?0.45359237:1)
    }
    return {sets:rows.length,kg:round(kg),bodyweightReps,plates:[...plateReps.values()].map(p=>({...p,plateReps:round(p.plateReps)}))}
  }
  function parse(data,scope) {
    check(object(data)&&data.version===4&&Array.isArray(data.logs)&&Array.isArray(data.exercises))
    check(data.exercises.every(e=>object(e)&&typeof e.id==='string'&&e.id&&label(e.name)&&label(e.part)))
    check(data.ui==null||object(data.ui))
    const mapping=mapper(data.ui||{}),aliases=new Map(),rows=[],sessionCounts=new Map()
    if(scope)check(day(scope.from)<=day(scope.to))
    const sessions=data.logs.map(l=>{
      check(object(l)&&Array.isArray(l.entries))
      const date=l.date?day(l.date):localDay(l.startAt)
      const time=l.openedAt||l.startAt||0
      check(Number.isFinite(time))
      const durationMin = Number.isInteger(l.durationMin) && l.durationMin > 0 && l.durationMin <= 300
        ? l.durationMin : null
      return {date,time,entries:l.entries,durationMin,durationCapped:durationMin === 300 && l.durationCapped === true}
    }).filter(l=>!scope||(l.date>=scope.from&&l.date<=scope.to))
    sessions.sort((a,b)=>a.date.localeCompare(b.date)||a.time-b.time)
    const dayCounts=new Map(), numbering=new Map()
    for(const item of sessions) {
      const {entries,date} = item
      const session=(sessionCounts.get(date)||0)+1
      item.session = session
      sessionCounts.set(date,session)
      for(const e of entries) {
        check(object(e)&&Array.isArray(e.sets))
        const exercise=(e.mode ? plannedLabel : label)(e.name),unit=e.unit??'kg',id=e.equipmentId||null
        check(units.includes(unit)&&(!id||typeof id==='string'))
        const measure=Object.fromEntries(['basis','variant','mode'].filter(k=>e[k]!=null&&e[k]!=='')
          .map(k=>[k,plannedLabel(e[k])]))
        if(id&&!own(T.equipment,id)&&!aliases.has(id))aliases.set(id,'器械 '+(aliases.size+1))
        const equipment=id?(own(T.equipment,id)?.name||aliases.get(id)):'未标注'
        const muscle=mapping(e)
        const key=date+'|'+exercise
        for(const s of e.sets) {
          check(object(s)&&Number.isFinite(s.weight)&&s.weight>=0&&s.weight<=1e6&&Number.isInteger(s.reps)&&s.reps>=0&&s.reps<=1e5)
          check(s.done===undefined||typeof s.done==='boolean')
          if(s.done!==true)continue
          const afterRestReps=Number(s.afterRestReps||s.actual?.afterRestReps||0)
          check(Number.isInteger(afterRestReps)&&afterRestReps>=0&&afterRestReps<=1e5)
          const reps=s.reps+(s.afterRestIncluded===true?0:afterRestReps)
          const seconds=s.seconds==null||s.seconds===0?null:s.seconds
          check(seconds===null||(Number.isFinite(seconds)&&seconds>0&&seconds<=1e6))
          const rir=s.rir==null||s.rir===''?null:Number(s.rir)
          check(rir===null||Number.isFinite(rir))
          const set=(numbering.get(key)||0)+1
          numbering.set(key,set)
          dayCounts.set(date,(dayCounts.get(date)||0)+1)
          rows.push({date,session,exercise,set,equipment,unit,weight:s.weight,reps,afterRestReps,rir,
            ...measure,...(seconds===null?{}:{seconds}),muscle,eligible:!s.skipped&&(reps>0||seconds!==null)})
          check(rows.length<=100000)
        }
      }
    }
    const visible=({muscle,eligible,...row})=>row
    function muscles(selected) {
      const byId=new Map()
      let unattributed=0
      for(const row of selected){
        if(!row.eligible)continue
        if(!row.muscle.direct.length)unattributed++
        for(const role of ['direct','assisted'])for(const {key,name} of row.muscle[role]){
          if(!byId.has(key))byId.set(key,{muscle:name,direct:0,assisted:0})
          byId.get(key)[role]++
        }
      }
      return {unattributed,muscles:[...byId.values()]}
    }
    const dates=[...new Set(rows.map(r=>r.date))].reverse()
    function query(tool,a) {
      const from=day(a.date??a.from),to=day(a.date??a.to)
      check(from<=to && (Date.parse(to)-Date.parse(from))/86400000<92)
      check(!scope||(from>=scope.from&&to<=scope.to))
      const match=a.exercise===undefined?null:plannedLabel(a.exercise)
      const selected=rows.filter(r=>r.date>=from&&r.date<=to&&(!match||r.exercise===match)&&
        (!a.unit||r.unit===a.unit)&&(!a.equipment||r.equipment===a.equipment)&&(!a.basis||r.basis===a.basis))
      const meta={from,to,days:new Set(selected.map(r=>r.date)).size}
      if(tool==='muscle_sets')return {...meta,...muscles(selected)}
      const summary={...meta,...totals(selected)}
      if (tool==='training_day' || (tool==='volume' && !a.exercise && !a.equipment && !a.unit && !a.basis)) {
        const recorded = sessions.filter(s => s.date >= from && s.date <= to &&
          s.entries.some(e => e.sets.some(set => set.done === true)))
        const known = recorded.filter(s => s.durationMin !== null)
        const minutes = known.reduce((sum,s) => sum+s.durationMin,0)
        summary.durationMin = known.length && known.length === recorded.length ? minutes : null
        summary.knownDurationMin = known.length ? minutes : null
        summary.missingDurationCount = recorded.length-known.length
        summary.durationCapped = recorded.some(s => s.durationCapped)
        if (from===to) summary.sessionDurations = recorded.map(({session,durationMin,durationCapped}) =>
          ({session,durationMin,durationCapped}))
      }
      if(tool==='volume')return summary
      if(tool==='exercise_history')selected.sort((a,b)=>b.date.localeCompare(a.date))
      const start=a.offset??0,end=start+(a.limit??12)
      return {...summary,rows:selected.slice(start,end).map(visible),nextOffset:end<selected.length?end:null}
    }
    function share(which) {
      check(Array.isArray(which)&&which.length>0&&which.length<=7&&which.every(d=>dates.includes(d)))
      const selected=rows.filter(r=>which.includes(r.date))
      check(selected.length<=500)
      return {format:'form-atlas-selection/1',days:[...new Set(which)].sort().map(date=>{
        const dayRows=selected.filter(r=>r.date===date)
        return {date,...totals(dayRows),...muscles(dayRows),rows:dayRows.map(visible)}
      })}
    }
    return {dates,count:date=>dayCounts.get(date)||0,query,share}
  }
  function text(selection) {
    return ['修身策 · 训练摘录（次数含休后次数）',
      ...selection.days.flatMap(d=>[
        '',d.date+'　/　'+d.sets+' 组',
        '负重容量 '+Number(d.kg.toFixed(2))+' kg　·　自重 '+d.bodyweightReps+' 次',
        ...(d.plates.length?['片次仅同机可比']:[]),
        ...d.plates.map(p=>p.exercise+' · '+p.equipment+' '+p.plateReps+' 片次'),
        ...d.muscles.map(m=>m.muscle+' 主练 '+m.direct+' / 协同 '+m.assisted),
        '',
        ...d.rows.map(r=>'场'+r.session+' '+r.exercise+' · '+r.equipment+' #'+r.set+' '+
          (r.seconds==null?(r.weight===0&&r.unit!=='片'?'自重':r.weight+' '+r.unit)+' × '+r.reps:r.seconds+' 秒')+
          (r.afterRestReps?'（含休后 '+r.afterRestReps+'）':'')+(r.rir==null?'':' RIR '+r.rir))
      ])].join('\n')
  }
  return {parse,day,localDay,text}
})()
if(typeof module!=='undefined')module.exports=Atlas
