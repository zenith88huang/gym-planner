const assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
const fs=require("node:fs"),path=require("node:path");
const {pathToFileURL}=require("node:url");
const {createHash}=require("node:crypto");
const root=path.resolve(__dirname,"../..");
const pixel=Buffer.from(fs.readFileSync(path.join(root,"tools/training/synthetic-pixel.txt"),"utf8"),"base64");
const ref={sha256:createHash("sha256").update(pixel).digest("hex"),width:1,height:1,bytes:pixel.length,quality:"original"};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_BINARY});
 try{
 for(const [width,colorScheme] of [[320,"dark"],[390,"light"]]){
  const page=await browser.newPage({viewport:{width,height:740},colorScheme});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on("pageerror", e=>errors.push(e.message));
  await page.route("https://**/*",route=>{
    const url=new URL(route.request().url());
    assert.equal(url.hostname,"appassets.androidplatform.net");
    assert.equal(url.pathname,"/health-media/"+ref.sha256+".jpg");
    return route.fulfill({contentType:"image/jpeg",body:pixel});
  });
  await page.addInitScript(photo=>{
    let data="",pending=false;
    window.events=[];
    window.AndroidBridge={
     loadData:()=>data,saveData:v=>{data=v;return true;},
     healthSyncFlags:()=>JSON.stringify({mealPhotos:true}),
     trainingSyncStatus:()=>JSON.stringify({enabled:true,supported:true}),
     writeTrainingSync:j=>{events.push(JSON.parse(j));return true;},
     pickHealthMedia(source,quality,n,move){
      events.push([source,quality,n,move]);
      setTimeout(()=>window.__atlasHealthMedia({status:"ok",photos:[{...photo,quality}],moves:{[photo.sha256]:"TEMP"}}),100);
     },
     archiveEnabled:()=>!!window.enabled,healthReceiptsConfigured:()=>true,pickHealthReceipts:()=>{},
     setArchiveEnabled:on=>{window.enabled=on;return true;},
     confirmHealthMediaMoves:(json,record)=>{if(JSON.parse(json)[photo.sha256]&&record.startsWith("meal/"))events.push("committed");},
     checkArchive:()=>window.__atlasArchive({hint:!!window.due,ready:window.ready||0,total:window.ready||0,ticket:"test"}),
     startArchive:key=>events.push("batch-"+key),
     cancelArchivePreparation:()=>events.push("stop"),
     snoozeArchive:()=>{window.due=false;events.push("later");}
    };
  },ref);
  await page.goto(pathToFileURL(path.join(root,"index.html")).href);
  const click=s=>page.locator(s).first().click();
  const settings=()=>page.evaluate(()=>navigate("settings",null,{resetStack:true}));
  const home=()=>page.evaluate(()=>navigate("records",null,{resetStack:true}));
  await settings();
  assert.equal(await page.isChecked("#autoArchive"),false);
  await click("#autoArchive");
  await home();
  assert.equal(await page.isVisible("#archiveHint"),false);
  await click("#openHealth");await click('[data-kind="meal"]');await click(".health-add");
  assert.equal(await page.inputValue('[name="quality"]'),"original");
  assert.equal(await page.locator('[name="move"]').count(),0);
  await page.selectOption('[name="quality"]',"compact");
  await click('[data-photo-source="gallery"]');
  await page.waitForSelector(".health-photo-thumb img");
  assert.deepEqual(await page.evaluate(()=>events.pop()),["gallery","compact",6,false]);
  await click(".health-photo-remove");
  await page.selectOption('[name="quality"]',"original");
  await page.evaluate(()=>{const b=document.querySelector('[data-photo-source="gallery"]');b.click();b.click()});
  await page.waitForSelector(".health-photo-thumb img");
  assert.deepEqual(await page.evaluate(()=>events),[["gallery","original",6,true]]);
  await click(".health-photo-thumb");
  await page.locator(".health-photo-preview img").evaluate(img=>img.decode());
  await click(".health-form [type=submit]");
  const calls=await page.evaluate(()=>events);
  assert.equal(calls.at(-1),"committed");
  assert.deepEqual(calls[1].health[0].photos,[ref]);
  assert(!JSON.stringify(calls[1]).includes("TEMP"));
  await click(".health-record-row");
  await page.waitForTimeout(550);
  await page.evaluate(()=>hideToast());
  await page.waitForTimeout(300);
  assert(await page.locator(".health-form").evaluate(el=>el.scrollWidth<=el.clientWidth));
  if(process.env.HEALTH_QA_SCREENSHOTS) await page.screenshot({path:path.join(process.env.HEALTH_QA_SCREENSHOTS,"media-"+width+".png")});
  assert.equal(await page.locator(".health-confirm-move").count(),0);
  await page.evaluate(()=>{window.ready=2;window.due=false;});
  await home();
  assert.equal(await page.isVisible("#archiveHint"),false);
  await settings();
  assert(await page.isVisible("[data-archive-clean]"));
  await page.evaluate(()=>{window.ready=12;window.due=true;});
  await home();
  await page.waitForSelector("#archiveHint");
  await page.waitForTimeout(500);
  assert(await page.locator("#archiveHint").evaluate(el=>el.scrollWidth<=el.clientWidth));
  if(process.env.HEALTH_QA_SCREENSHOTS) await page.screenshot({path:path.join(process.env.HEALTH_QA_SCREENSHOTS,"hint-"+width+".png")});
  await click("[data-later]");
  assert.equal(await page.isVisible("#archiveHint"),false);
  await page.evaluate(()=>{window.due=true;refreshArchive();const b=document.querySelector("[data-archive-clean]");b.click();b.click();});
  assert.deepEqual(await page.evaluate(()=>events.slice(-2)),["later","batch-test"]);
  await page.evaluate(()=>{window.due=false;window.__atlasHealthMediaMove({status:"cancelled"});});
  assert.equal(await page.isVisible("#archiveHint"),false);
  await page.evaluate(()=>{window.due=true;state.draft={entries:[]};refreshArchive();});
  assert.equal(await page.isVisible("#archiveHint"),false);
  await page.evaluate(()=>{state.draft=null;});
  await settings();
  await click("#autoArchive");
  await home();
  assert.equal(await page.isVisible("#archiveHint"),false);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log("PASS",width,colorScheme,"original/compact, opt-in, repeated tap, preview, commit, privacy, pending and cancellation");
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
