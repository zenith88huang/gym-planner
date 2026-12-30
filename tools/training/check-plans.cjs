'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync,spawnSync} = require('node:child_process');

const app = path.resolve(__dirname,'../..');
const root = fs.mkdtempSync(path.join(os.tmpdir(),'atlas-plans-synthetic-'));
const inbox = path.join(root,'Inbox');
const out = path.join(root,'Private');
const statusFile = path.join(out,'status.json');
const currentFile = path.join(out,'current.json');
const now = new Date();
const settled = new Date(now.valueOf()-90000);
const pad = value => String(value).padStart(2,'0');
const localDate = time => [time.getFullYear(),pad(time.getMonth()+1),pad(time.getDate())].join('-');
const date = localDate(now);
fs.mkdirSync(inbox);
fs.mkdirSync(out);

function snapshotFile(index) {
  const time = new Date(settled.valueOf()+index*1000);
  const clock = [time.getHours(),time.getMinutes(),time.getSeconds()].map(pad).join('');
  return path.join(inbox,`健身计划自动备份_${localDate(time).replaceAll('-','')}_${clock}.json`);
}
function save(index,data) {
  const file = snapshotFile(index);
  fs.writeFileSync(file,JSON.stringify(data),'utf8');
  fs.utimesSync(file,settled,settled);
}
function tick(exitCode=0) {
  const result=spawnSync(process.execPath,[path.join(__dirname,'receive.cjs'),'--inbox',inbox,'--out',out,
    '--training','--once'],{windowsHide:true,timeout:10000,encoding:'utf8'});
  assert.equal(result.status,exitCode,result.stderr||result.stdout||result.error?.message);
  return JSON.parse(fs.readFileSync(statusFile,'utf8'));
}
function rpc(sequence) {
  const requests = [{method:'initialize',id:1,params:{protocolVersion:'2025-06-18'}},
    {method:'notifications/initialized'},...sequence.map((request,i)=>({...request,id:i+2}))];
  const input = requests.map(request=>JSON.stringify({jsonrpc:'2.0',...request})).join('\n')+'\n';
  const output = execFileSync(process.execPath,[path.join(__dirname,'live.cjs'),'--out',out,'--days','92','--training'],
    {input,encoding:'utf8',windowsHide:true,timeout:10000});
  return output.trim().split('\n').slice(1).map(message=>JSON.parse(message).result);
}
const range = {from:date,to:date};
const call = (name,args) => ({method:'tools/call',params:{name,arguments:args}});
const query = (name,args) => rpc([call(name,args)])[0];
const plans = () => query('training_plans',range);

try {
  const project = eval(['data.js','health-data.js','store.js'].map(f=>fs.readFileSync(path.join(app,f),'utf8'))
    .join('\n')+'\n;projectTrainingSync');
  const template = {format:'form-atlas-template/1',id:'synthetic-template',version:7,name:'合成训练',
    blocks:[{id:'synthetic-block',name:'合成区块',budgetSec:450,items:[
      {id:'synthetic-origin',name:'合成动作',role:'work',mode:'time',sets:[{seconds:[25,30]}]},
      {id:'synthetic-load',name:'合成负重动作',role:'work',mode:'load',sets:[{reps:5}]},
      {id:'synthetic-off',name:'停用的合成项',enabled:false,role:'warmup',mode:'body'}
    ]}]};
  const execution = {id:'synthetic-execution',date,openedAt:now.valueOf()-17*60000,endAt:now.valueOf(),
    durationMin:17,durationCapped:false,formal:true,template,feedback:{note:'合成敏感反馈'},items:[
      {id:'synthetic-actual',blockId:'synthetic-block',planId:'synthetic-origin',name:'合成动作',role:'work',
        mode:'time',status:'partial',sets:[
          {id:'synthetic-timed',status:'done',order:1,seconds:31,rir:0,basis:'按侧',rest:0,restSource:'manual'},
          {id:'synthetic-revoked',status:'revoked'}
        ]},
      {id:'synthetic-actual-load',blockId:'synthetic-block',planId:'synthetic-load',name:'合成负重动作',
        role:'work',mode:'load',status:'done',sets:[{id:'synthetic-weighted',status:'done',order:2,
          reps:4,afterRestReps:1,weight:10,unit:'lbs',basis:'单边',equipment:'synthetic-equipment'}]}
    ]};
  const preparation = {...execution,id:'synthetic-preparation',formal:false,durationMin:4,openedAt:now.valueOf()-2000,
    items:[{...execution.items[0],role:'posture',sets:[{id:'synthetic-warmup',status:'partial',order:1}]}]};
  const legacy = {date,openedAt:now.valueOf()-60*60000,durationMin:22,entries:[
    {name:'合成旧动作',part:'腹',sets:[{weight:0,reps:5,done:true},{weight:0,reps:5,done:false}]}]};
  const formal = {id:execution.id,planSession:true,date,openedAt:execution.openedAt,durationMin:17,entries:[
    {id:'synthetic-timed',name:'合成动作',part:'腹',basis:'按侧',variant:'',mode:'time',unit:'kg',
      sets:[{weight:0,reps:0,seconds:31,rir:0,done:true}]},
    {id:'synthetic-weighted',name:'合成负重动作',part:'腹',mode:'load',equipmentId:'synthetic-equipment',unit:'lbs',basis:'单边',
      sets:[{weight:10,reps:4,afterRestReps:1,rir:null,done:true}]}
  ]};
  const data = {logs:[formal,legacy],ui:{},plans:[execution,preparation],
    templates:[{...template,name:'仅本地未执行模板'}],draft:{plan:{note:'仅本地草稿'}}};
  const old = project({...data,logs:[legacy]},{});
  delete old.grants.plans;
  save(1,old);
  assert.equal(tick().reason,'accepted');
  assert.equal(plans().structuredContent.authorized,false);

  const shared = project(data,{plans:true});
  const off = project(data,{});
  assert.deepEqual(shared.plans,[execution,preparation]);
  assert.equal(Object.hasOwn(off.grants,'plans'),false);
  for (const token of ['合成敏感反馈','synthetic-execution','synthetic-timed','synthetic-weighted','仅本地未执行模板','仅本地草稿']) {
    assert(!JSON.stringify(off).includes(token));
  }
  assert(!JSON.stringify(shared).includes('仅本地未执行模板'));
  assert(!JSON.stringify(shared).includes('仅本地草稿'));
  save(2,shared);
  assert.equal(tick().reason,'accepted');
  assert.equal(tick().reason,'duplicate');
  assert(!fs.readFileSync(currentFile,'utf8').includes('合成敏感反馈'));
  const [list,first,second,summary,templateRows,planned,actual,sets,training,muscles,basis] = rpc([
    {method:'tools/list'},
    call('training_plans',{...range,limit:1}),call('training_plans',{...range,offset:1,limit:1}),
    call('training_plan',{id:execution.id,section:'summary'}),
    call('training_plan',{id:execution.id,section:'blocks'}),
    call('training_plan',{id:execution.id,section:'planned_sets',itemId:'synthetic-origin'}),
    call('training_plan',{id:execution.id,section:'actual'}),
    call('training_plan',{id:execution.id,section:'sets',itemId:'synthetic-actual'}),
    call('training_day',{date}),call('muscle_sets',range),call('volume',{...range,basis:'单边'})
  ]);
  assert.deepEqual(list.tools.filter(tool=>tool.name.startsWith('training_plan')&&tool.annotations.readOnlyHint)
    .map(tool=>tool.name),['training_plans','training_plan']);
  assert.deepEqual(first.structuredContent.rows.map(row=>[row.id,row.formal,row.session]),[[preparation.id,false,null]]);
  assert.equal(first.structuredContent.nextOffset,1);
  assert.deepEqual(second.structuredContent.rows.map(row=>[row.id,row.template.version,row.session]),[[execution.id,7,2]]);
  assert.equal(summary.structuredContent.rows[0].feedback.note,'合成敏感反馈');
  assert.equal(templateRows.structuredContent.rows[0].budgetSec,450);
  assert.deepEqual(planned.structuredContent.rows[0].seconds,[25,30]);
  assert.equal(actual.structuredContent.rows[0].planId,'synthetic-origin');
  assert.equal(sets.structuredContent.rows[0].rest,0);
  assert.equal(sets.structuredContent.rows[0].rir,0);
  assert.equal(sets.structuredContent.rows[1].status,'revoked');
  assert.equal(training.structuredContent.rows[1].seconds,31);
  assert.equal(training.structuredContent.rows[2].rir,null);
  assert.equal(training.structuredContent.sets,3);
  assert.equal(training.structuredContent.bodyweightReps,5);
  assert.deepEqual(training.structuredContent.sessionDurations.map(row=>row.durationMin),[22,17]);
  assert.equal(muscles.structuredContent.muscles[0].direct,3);
  assert.equal(basis.structuredContent.kg,22.679619);

  save(3,off);
  assert(plans().isError);
  assert.equal(tick().reason,'accepted');
  assert.equal(plans().structuredContent.authorized,false);
  assert.deepEqual(query('training_plan',{id:execution.id,section:'summary'}).structuredContent.rows,[]);
  assert.equal(query('training_day',{date}).structuredContent.sets,3);

  save(4,{...off,plans:shared.plans});
  assert.equal(tick(1).state,'invalid');
  assert(plans().isError);
  save(5,{...shared,logs:off.logs});
  assert.equal(tick(1).state,'invalid');
  save(6,shared);
  assert.equal(tick().state,'ready');
  fs.unlinkSync(snapshotFile(6));
  assert(plans().isError);
  tick();
  assert(!fs.readFileSync(currentFile,'utf8').includes('plansAuthorized'));
  save(6,shared);
  assert.equal(tick().reason,'duplicate');
  assert.equal(plans().structuredContent.authorized,false);
  save(7,shared);
  assert.equal(tick().reason,'accepted');
  assert.equal(plans().structuredContent.rows.length,2);
  // Exercise the actual app model, restore and projection, including mixed same-day sessions.
  const generated=require('../../test-plans.js');
  save(8,generated);
  assert.equal(tick().reason,'accepted');
  assert.equal(tick().reason,'duplicate');
  const executions=plans().structuredContent.rows;
  assert.equal(executions.length,generated.plans.length);
  const requests=generated.plans.flatMap(({id})=>['summary','actual','sets','planned'].map(section=>call('training_plan',{id,section,limit:12})));
  const results=rpc(requests);
  for(const p of generated.plans){
    const [s,a,g,t]=results.splice(0,4).map(r=>r.structuredContent.rows);
    assert.equal(s[0].id,p.id);
    assert.equal(s[0].durationMin,p.durationMin);
    assert.equal(s[0].note,p.note);
    assert.equal(s[0].session!==null,p.formal);
    assert.deepEqual(a.map(i=>i.status),p.items.map(i=>i.status));
    assert.deepEqual(g,p.items.flatMap(i=>i.sets.map(x=>({...x,itemId:i.id}))));
    assert.deepEqual(t.map(i=>i.id),p.template.blocks.flatMap(b=>b.items.map(i=>i.id)));
  }
  assert.equal(query('training_day',{date}).structuredContent.sets,
    generated.logs.flatMap(l=>l.entries.flatMap(e=>e.sets)).length);
  console.log('PASS: app projection → isolated receiver CLI → MCP stdio; legacy, mixed sessions, paging, timing, authorization, revocation and replay');
} finally {
  fs.rmSync(root,{recursive:true,force:true});
}
