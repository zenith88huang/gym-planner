// Full app, isolated DOM. No training service or real device connection.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {JSDOM}=require("jsdom");
const read=f=>fs.readFileSync(path.join(__dirname,f),"utf8");
const html=read("index.html"),source=Array.from(html.matchAll(/<script src="([^"]+)"/g),m=>read(m[1])).join("\n;\n");
const errors=[],sent=[];
const contexts=[];
let saved="",grant=false,dom;
function boot(){
  if(dom) contexts.push(dom);
  dom=new JSDOM(html,{url:"http://localhost/",runScripts:"outside-only",pretendToBeVisual:true});
  const w=dom.window;
  w.addEventListener("error",e=>errors.push(String(e.error)));
  w.AndroidBridge={loadData:()=>saved,saveData:s=>{saved=s;return true},
    trainingSyncStatus:()=>JSON.stringify({supported:true,enabled:true,phase:"saved"}),
    healthSyncFlags:()=>JSON.stringify({plans:grant}),setHealthSyncFlag:(k,v)=>{assert.equal(k,"plans");grant=v;return true},
    writeTrainingSync:s=>{sent.push(JSON.parse(s));return true},pickTemplate:()=>{}};
  w.eval(source);
}
const app=()=>JSON.parse(saved),plan=()=>app().draft.plan;
const get=s=>{const el=dom.window.document.querySelector(s);assert(el,s);return el};
const click=s=>get(s).click(),act=(a,n=0)=>{const b=dom.window.document.querySelectorAll('[data-act="'+a+'"]')[n];assert(b,a);b.click()};
const template=k=>click('[data-tpl="'+k+'"]');
const input=(field,v,kind="field")=>{
  const el=get('[data-'+kind+'="'+field+'"]');el.value=String(v);
  el.dispatchEvent(new dom.window.Event(kind==="field"?"input":"change",{bubbles:true}));
};
const wait=()=>new Promise(done=>setTimeout(done,350));
const confirm=async()=>{await wait();click("#cfOk");await wait()};
const open=()=>{click("#startBtn");click("#openTemplates")};
const ex={id:"syn",name:"合成甲",part:"肩",unit:"kg",py:"a",order:0};
const work={id:"p",name:ex.name,role:"work",mode:"load",exerciseId:ex.id,equipment:"台甲",unit:"kg",basis:"单件",sets:[{weight:6,rest:1},{},{}]};
const t={format:"form-atlas-template/1",id:"syn",version:1,name:"合成训练",blocks:[{id:"b",name:"合成区块",items:[
 {...work,id:"zero",sets:[]},{...work,id:"off",enabled:false},work,
 {...work,id:"alt",role:"posture",mode:"time",alternativeTo:"p",condition:"模拟台被占",sets:[{}]}]}]};
saved=JSON.stringify({version:4,logs:[],draft:null,ui:{part:"肩"},exercises:[ex,{...ex,name:"合成乙",id:"syn2"}]});
(async()=>{
  boot();open();template("import");dom.window.__importTemplateJson(JSON.stringify(t));template("confirm-import");
  const btn=get('[data-tpl="start"]');btn.click();const id=plan().id;btn.click();assert.equal(plan().id,id);
  act("add");boot();click("#startBtn");assert.equal(plan().items.length,3);assert.equal(plan().items[0].sets.length,1);
  act("restart");click("#openTemplates");template("preview");template("start");await wait();click("#cfCancel");await wait();
  assert.equal(plan().id,id);boot();click("#startBtn");act("discard");await confirm();assert.equal(app().logs.length,0);assert(!app().draft);
  open();template("preview");template("start");act("skip");
  input("weight",8);act("confirm");assert.equal(plan().sequence,0);input("reps",6);act("confirm");act("rest");await new Promise(r=>setTimeout(r,1100));
  assert.equal(plan().sequence,1);act("dismiss");input("weight",99);input("spec.equipment","台乙");assert.equal(get('[data-field=weight]').value,"");
  input("weight",88);input("unit","片","choice");assert.equal(get('[data-field=weight]').value,"");
  input("weight",7);input("spec.basis","配重栈");assert.equal(get('[data-field=weight]').value,"");
  input("weight",4);input("reps",9);act("confirm");act("undo",1);await confirm();input("reps",7);input("rir",0);act("confirm");
  input("exerciseId","syn2","choice");input("weight",3);input("reps",6);act("confirm");
  act("extra");input("newName","临时合成动作");input("newMode","body","choice");act("insert");input("reps",5);act("confirm");
  act("end");input("session.note","仅授权反馈");act("save");boot();
  assert.equal(app().logs[0].summary.sets,4);assert.equal(app().logs[0].summary.plateVolume,28);
  assert.equal(app().plans[0].items[1].sets[1].rir,0);assert.equal(app().plans[0].items[2].planId,null);
  assert(!JSON.stringify(sent).includes("仅授权反馈"));
  open();template("preview");template("start");act("skip");act("copy");assert.equal(get('[data-field=weight]').value,"8");
  act("slot",1);input("weight",9);input("reps",2);act("confirm");act("go",2);act("select");input("seconds",16);act("partial");
  act("end");act("save");boot();assert.equal(app().logs[0].summary.sets,1);assert.equal(app().plans[0].items[1].status,"replaced");
  assert.equal(app().plans[0].items[1].completion,"partial");assert.equal(app().plans[0].items[1].sets[0].status,"untouched");
  open();template("preview");template("start");act("go",2);act("select");act("confirm");act("end");act("save");boot();
  assert.equal(app().logs.length,2);assert.equal(app().plans.length,3);assert(!app().plans[0].formal);
  click("#rGear");click('[data-health-sync=plans]');assert.equal(sent.at(-1).plans.length,3);
  click('[data-health-sync=plans]');assert(!sent.at(-1).plans);assert(!JSON.stringify(sent.at(-1)).includes("仅授权反馈"));
  assert.deepEqual(errors,[]);console.log("PASS: app DOM start/resume/restart/discard, time, changes, feedback-only and authorization");
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{contexts.concat(dom).forEach(c=>c.window.close());process.exit(process.exitCode||0)});
