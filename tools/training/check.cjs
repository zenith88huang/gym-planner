const fs=require('node:fs'), os=require('node:os'), path=require('node:path'), assert=require('node:assert/strict')
const {scan}=require('./receive.cjs'), {execFileSync}=require('node:child_process')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-integration-'))
const inbox=path.join(root,'Inbox'),out=path.join(root,'Private')
for(const d of [inbox,out])fs.mkdirSync(d)
const now=Date.now(), day=new Date(now-60000)
const pad=x=>String(x).padStart(2,'0')
const date=[day.getFullYear(),pad(day.getMonth()+1),pad(day.getDate())].join('-')
const app=path.resolve(__dirname,'../..')
const projection=eval(['data.js','store.js'].map(f=>fs.readFileSync(path.join(app,f),'utf8')).join('\n')+'\n;projectTrainingSync')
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
  const status=path.join(out,'status.json'),s=JSON.parse(fs.readFileSync(status))
  fs.writeFileSync(status,JSON.stringify({...s,expiresAt:day.toISOString(),freshness:'stale'}))
  assert.equal(query().structuredContent.snapshot.freshness,'historical')
  fs.writeFileSync(status,JSON.stringify({...s,checkedAt:day.toISOString()}))
  assert(query().isError)
  console.log('PASS: app projection -> isolated receiver -> MCP; consent format, edit, offline deletion, old replay, missing newest, invalid, recovery, stale, heartbeat')
} finally { fs.rmSync(root,{recursive:true,force:true}) }
