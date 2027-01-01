const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const publish = require("./tools/training/send-plans.cjs");
const localStorage = {
  value:null,
  getItem(){ return this.value; },
  setItem(k,v){ if (this.fail) throw Error("full"); this.value=v; }
};
const window = {};
const source = ["data","health-data","templates","delivery","plans","store"].map(name =>
  fs.readFileSync(path.join(__dirname,name+".js"),"utf8")).join("\n;\n");
eval(source + "\n;(" + verify.toString() + ")()").catch(error => {
  console.error(error);
  process.exitCode=1;
});

async function verify() {
  const exercise=addExercise("肩","合成动作").ex;
  const templates=Array.from({length:4},(_,n)=>({
    format:"form-atlas-template/1",id:"s"+n,name:"合成 "+n,version:1,
    blocks:[{id:"b",name:"合成区块",items:[
      {id:"a",name:exercise.name,role:"work",mode:"load",part:"肩",sets:[{}]},
      {id:"b",name:"无对应动作",role:"posture",mode:"time"}
    ]}]
  }));
  const text=await createDelivery(templates);
  for(const bad of [text.slice(0,-1),text.replace("合成","损坏"),text.replace('{"format":','{"format":1,"format":'),
      text.replace('{"format":','{"extra":1,"format":')," ".repeat(1048577),"{}","null"]) {
    await assert.rejects(inspectDelivery(bad));
  }
  await assert.rejects(createDelivery([templates[0],templates[0]]));
  await assert.rejects(createDelivery([{...templates[0],note:"bad"}]));
  state.draft=makePlanDraft({...templates[0],id:"active"});
  const draft=JSON.stringify(state.draft);
  const batch=await inspectDelivery(text);
  assert.equal(batch.rows[0].matches[0].exerciseId,exercise.id);
  assert.equal(batch.rows[1].matches[1].exerciseId,"");
  batch.rows[3].matches[1].exerciseId="unknown";
  await assert.rejects(acceptDelivery(batch));
  assert.equal(state.templates.length,0);
  batch.rows[3].matches[1].exerciseId=exercise.id;
  localStorage.fail=true;
  await assert.rejects(acceptDelivery(batch));
  assert(!state.deliveryReceipts && !state.templates.length);
  localStorage.fail=false;
  assert.equal(await acceptDelivery(batch),4);
  assert.equal(await acceptDelivery(batch),0);
  state=loadState();
  assert.equal(JSON.stringify(state.draft),draft);
  assert.equal(state.templates.length,4);
  const unlinked = makePlanDraft(state.templates[0]).plan.items[1];
  assert(unlinked.local && !unlinked.exerciseId && !planHistorySet(unlinked));
  assert.equal(state.templates[3].blocks[0].items[1].exerciseId,exercise.id);
  assert.equal(await acceptDelivery(await inspectDelivery(text)),0);
  const updates=structuredClone(templates);
  updates[1].version++;
  updates[2].name="有冲突";
  await assert.rejects(acceptDelivery(await inspectDelivery(await createDelivery(updates))));
  assert.equal(state.templates.length,4);
  updates[2].version++;
  const next=await inspectDelivery(await createDelivery(updates));
  assert.equal(await acceptDelivery(next),2);
  assert.equal(templateVersions("s2").length,2);
  await assert.rejects(acceptDelivery(await inspectDelivery(text)));
  assert.equal(projectTrainingSync(state,{plans:true}).plans.length,0);
  assert(!JSON.stringify(projectTrainingSync(state,{})).includes("deliveryReceipts"));
  const restored=readBackup(JSON.stringify(state));
  assert.deepEqual(restored.deliveryReceipts,state.deliveryReceipts);
  assert.equal(JSON.stringify(restored.draft),draft);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"synthetic-plans-"));
  const out=path.join(tmp,"Plans");
  fs.mkdirSync(out);
  fs.writeFileSync(path.join(out,".stignore"),"/*/**\n!/atlas-plans-v1.json\n*\n");
  const inputs=templates.map((t,n)=>{
    const filename=path.join(tmp,n+".json");
    fs.writeFileSync(filename,JSON.stringify(t));
    return filename;
  });
  const product=path.join(out,"atlas-plans-v1.json");
  assert.equal(await publish(out,inputs),"published");
  assert.equal(await publish(out,inputs),"unchanged");
  assert.equal(fs.readFileSync(product,"utf8"),text);
  fs.writeFileSync(inputs[0],"{");
  await assert.rejects(publish(out,inputs));
  fs.writeFileSync(inputs[0],JSON.stringify({...templates[0],name:"冲突"}));
  await assert.rejects(publish(out,inputs));
  assert.equal(fs.readFileSync(product,"utf8"),text);
  fs.writeFileSync(inputs[0],JSON.stringify({...templates[0],version:2}));
  assert.equal(await publish(out,inputs),"published");
  fs.rmSync(tmp,{recursive:true});
  console.log("PASS: canonical batch, strict validation, idempotency, matching, rollback, version isolation, restore, atomic publishing");
}
