const fs=require('node:fs'), os=require('node:os'), path=require('node:path'), assert=require('node:assert/strict')
const {scan}=require('./receive.cjs'), {execFileSync}=require('node:child_process')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-integration-'))
const inbox=path.join(root,'Inbox'),out=path.join(root,'Private')
for(const d of [inbox,out])fs.mkdirSync(d)
const now=Date.now(), day=new Date(now-60000)
const pad=x=>String(x).padStart(2,'0')
const date=[day.getFullYear(),pad(day.getMonth()+1),pad(day.getDate())].join('-')
const app=path.resolve(__dirname,'../..')
const projection=eval(['data.js','health-data.js','store.js'].map(f=>fs.readFileSync(path.join(app,f),'utf8')).join('\n')+'\n;projectTrainingSync')
const data={logs:[{date,entries:[{part:'胸',name:'卧推'.repeat(50),unit:'kg',sets:[{done:true,reps:8,weight:50}]}]}],ui:{},exercises:[],draft:{secret:'PRIVATE'}}
function file(i){
  const d=new Date(now-60000+i*1000)
  return path.join(inbox,'健身计划自动备份_'+[d.getFullYear(),d.getMonth()+1,d.getDate(),'_',d.getHours(),d.getMinutes(),d.getSeconds()].map(n=>n==='_'?n:pad(n)).join('')+'.json')
}
function save(i,value){
  fs.writeFileSync(file(i),JSON.stringify(value))
  fs.utimesSync(file(i),day,day)
}
const tick=()=>scan(inbox,out,Date.now(),true)
function query(name='latest_training',args={}){
  const input=[['initialize',{protocolVersion:'2025-06-18'}],['notifications/initialized',{}],
    ['tools/call',{name,arguments:args}]].map(([method,params],i)=>
      JSON.stringify({jsonrpc:'2.0',id:i===1?undefined:i+1,method,params})).join('\n')+'\n'
  const result=execFileSync(process.execPath,[path.resolve(__dirname,'./live.cjs'),'--out',out,'--days','92','--training'],{input,encoding:'utf8'})
  assert(!result.includes('PRIVATE'))
  return JSON.parse(result.trim().split('\n').at(-1)).result
}
try{
  assert.equal(tick().state,'waiting')
  assert(query().isError)
  const first=projection(data)
  save(0,{...first,format:undefined})
  assert.equal(tick().state,'invalid')
  save(1,first)
  assert.equal(tick().state,'ready')
  assert.equal(query().structuredContent.summary.kg,400)
  assert.equal(query().structuredContent.summary.durationMin,null)
  data.logs[0].entries[0].sets[0].weight=60
  const edit=projection(data)
  save(2,edit);tick()
  assert.equal(query().structuredContent.summary.kg,480)
  data.logs=[]
  const empty=projection(data)
  save(5,empty);tick()
  assert.equal(query().structuredContent.summary,null)
  save(3,first);save(4,edit);tick()
  assert.equal(query().structuredContent.summary,null)
  fs.unlinkSync(file(5));tick();assert(query().isError)
  save(6,empty);tick();assert.equal(query().structuredContent.summary,null)
  save(7,{});tick();assert(query().isError)
  save(8,first);tick();assert.equal(query().structuredContent.summary.kg,400)
  const session=first.logs[0]
  data.logs=[{...session,openedAt:3,durationMin:300,durationCapped:true},
    {...session,openedAt:1,durationMin:42},{...session,openedAt:2,durationMin:null}]
  save(9,projection(data));tick()
  const mixed=query().structuredContent.summary
  assert.deepEqual(mixed.sessionDurations,[
    {session:1,durationMin:42,durationCapped:false},
    {session:2,durationMin:null,durationCapped:false},
    {session:3,durationMin:300,durationCapped:true}])
  assert.equal(mixed.durationMin,null)
  assert.equal(mixed.knownDurationMin,342)
  assert.equal(mixed.missingDurationCount,1)
  assert.deepEqual(query('training_day',{date,limit:1}).structuredContent.sessionDurations,mixed.sessionDurations)
  data.logs[2].durationMin=18
  save(10,projection(data));tick()
  assert.equal(query('volume',{from:date,to:date}).structuredContent.durationMin,360)
  assert.equal(query().structuredContent.summary.durationCapped,true)
  assert.equal(query('volume',{from:date,to:date,unit:'kg'}).structuredContent.durationMin,undefined)
  console.log('PASS: per-session minutes, missing values, order, pagination, capped and filtered totals')
  // One synthetic, baseline JPEG pixel. The validator removes its JFIF wrapper.
  const photo='data:image/jpeg;base64,'+fs.readFileSync(path.join(__dirname,'synthetic-pixel.txt'),'utf8').trim()
  data.health=[
    {id:'w',kind:'weight',at:date+'T07:00',weight:70},
    {id:'m',kind:'measure',at:date+'T07:02',measurements:{waist:77,armR:32}},
    {id:'e',kind:'meal',at:date+'T08:00',mealType:'meal',note:'测试餐',photos:[photo,photo]},
    {id:'p',kind:'progress',at:date+'T08:05',pose:'side',photos:[photo]}]
  assert(!Object.hasOwn(projection(data,{}),'health'))
  const selective=projection(data,{meal:true,progressPhotos:true})
  assert.deepEqual(selective.health.map(x=>x.id),['e','p'])
  assert.deepEqual(selective.health[0].photos,[])
  function legacyProjection(flags) {
    const {grants, ...legacy} = projection(data, flags)
    return {...legacy, format:'form-atlas-training/1'}
  }
  save(11,legacyProjection({weight:true,measure:true,meal:true,mealPhotos:true,progressPhotos:true}));tick()
  function records(kind) {return query('health_records',{from:date,to:date,kind}).structuredContent}
  assert.equal(records('weight').rows[0].weight,70)
  assert.deepEqual(records('measure').rows[0].measurements,{waist:77,armR:32})
  assert.equal(records('meal').rows[0].photoCount,2)
  const photos=records('progress')
  const request={recordId:'p',index:1,source:photos.snapshot.source}
  const image=query('health_photo',request)
  assert.equal(image.content[1].mimeType,'image/jpeg')
  assert(!image.content[1].data.startsWith('/9j/4AAQSkZJRg'))
  assert(query('health_photo',{...request,recordId:'../Private'}).isError)
  save(12,projection(data,{meal:true}));tick()
  assert.equal(records('progress').rows.length,0)
  assert(query('health_photo',request).isError)
  fs.unlinkSync(file(12));tick()
  assert(query('health_records',{from:date,to:date,kind:'progress'}).isError)
  save(13,projection(data,{}));tick()
  assert.equal(records('meal').rows.length,0)
  save(14,legacyProjection({progressPhotos:true}));tick()
  assert.equal(records('progress').rows.length,1)
  fs.unlinkSync(file(14));tick()
  assert(!Object.hasOwn(JSON.parse(fs.readFileSync(path.join(out,'current.json'),'utf8')),'health'))
  save(14,legacyProjection({progressPhotos:true}));tick()
  assert.equal(records('progress').rows.length,0)
  console.log('PASS: category consent, compact image lookup, metadata stripping, revocation and stale reference')
  const status=path.join(out,'status.json'),s=JSON.parse(fs.readFileSync(status))
  fs.writeFileSync(status,JSON.stringify({...s,expiresAt:day.toISOString(),freshness:'stale'}))
  assert.equal(query().structuredContent.snapshot.freshness,'historical')
  fs.writeFileSync(status,JSON.stringify({...s,checkedAt:day.toISOString()}))
  assert(query().isError)
  console.log('PASS: app projection -> isolated receiver -> MCP; consent format, edit, offline deletion, old replay, missing newest, invalid, recovery, stale, heartbeat')
} finally { fs.rmSync(root,{recursive:true,force:true}) }
