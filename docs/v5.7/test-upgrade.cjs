// Synthetic fixtures only. Run from the repository root as described in README.md.
const {chromium}=require('playwright-core'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url')
;(async()=>{
const b=await chromium.launch({executablePath:process.env.EDGE_BIN})
try{
const old=await b.newPage({offline:true})
const errors=[]
old.on('pageerror',e=>errors.push(e.message))
await old.goto(pathToFileURL(path.resolve(process.env.OLD_INDEX || 'build/old/assets/index.html')).href)
const fixture=await old.evaluate(()=>{
state=defaultState()
state.ui.formAtlasSettings={mode:'dark',palette:'clay',updateNotices:false}
state.exercises=['杠铃卧推','侧平举'].map((name,i)=>({name,unit:i?'片':'kg',part:i?'肩':'胸',py:'',order:i,id:'fixture'+i}))
for(let j=0;j<2;j++){
const d=createDraft(PARTS,'2026-12-25')
for(const e of d.entries){
activateDraftEntry(d,e.id);e.equipmentId=j?'fixture-machine':null
e.sets=[{setNo:1,reps:11,weight:e.unit==='片'?4:32.5,rir:j===1?null:0,done:true,skipped:false}]
}
d.openedAt=Date.now()-10000+j*1000
state.logs.unshift(finalizeDraft(d))
}
state.draft=createDraft(PARTS,'2026-12-26')
activateDraftEntry(state.draft,state.draft.entries[0].id)
recalcPRs();saveState()
return {v:APP_VERSION,raw:rawRead(),text:buildLogsText(state.logs)}
})
assert.equal(fixture.v,'5.6.0')
const url=pathToFileURL(path.resolve(process.env.APP_INDEX||'index.html')).href
for(const legacy of [false,true]){
const p=await b.newPage({offline:true,viewport:{width:320,height:710}})
p.on('pageerror',e=>errors.push(e.message))
await p.addInitScript(({raw,legacy})=>{
window.saved=raw
window.writes=0
window.AndroidBridge={loadData:()=>saved,saveData:x=>{writes++;saved=x;return true},appVersion:()=>'5.7.0'}
if(legacy){delete window.ResizeObserver;Element.prototype.animate=undefined;window.matchMedia=undefined}
},{raw:fixture.raw,legacy})
await p.goto(url)
const actual=await p.evaluate(async()=>{
const raw=saved, loaded=JSON.stringify(state), n=writes, text=buildLogsText(state.logs)
switchTab('settings');switchTab('plan');switchTab('records')
openRecordShare(state.logs);for(let i=0;i<80&&!activeRecordShare.files.length;i++)await new Promise(r=>setTimeout(r,100))
const ready=!!activeRecordShare.files.length
if(!ready)throw Error(activeRecordShare.status.textContent+' '+state.logs.map(l=>[l.date,l.entries.length,l.entries[0]?.sets?.length]))
closeRecordShare()
const untouched=saved===raw
const corrupt=applyImportedJSON('{"version":4,"exercises":[],"logs":{}}')
const kept=saved===raw
const wrote=saveState()
return {raw,loaded,n,text,ready,untouched,corrupt,kept,wrote,version:APP_VERSION,out:saved}
})
const orig=JSON.parse(fixture.raw)
assert.equal(actual.version,'5.7.0')
assert.deepEqual(JSON.parse(actual.loaded),orig)
assert.equal(actual.text,fixture.text)
assert(actual.ready&&actual.untouched&&!actual.corrupt&&actual.kept&&actual.wrote)
assert.deepEqual(JSON.parse(actual.out).logs,orig.logs)
assert.deepEqual(JSON.parse(actual.out).draft,orig.draft)
assert.equal(actual.n,0)
console.log('5.6.0 -> 5.7.0',legacy?'limited APIs':'standard','cold start, exact logs+draft, export, reject corrupt restore, re-save OK')
await p.close()
}
assert.deepEqual(errors,[])
}finally{await b.close()}
})().catch(e=>{console.error(e.message?.slice(0,520),e.stack?.split('\n').slice(-2));process.exitCode=1})
