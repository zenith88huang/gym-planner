// Synthetic fixtures only. Run from the repository root as described in README.md.
const {chromium}=require("playwright-core");
const path=require("path");
const fs=require("fs");
const {pathToFileURL}=require("url");
const {strict:assert}=require("assert");
const version=process.argv[2]||"after";
const out=path.resolve(process.env.QA_OUT||"build/render-check");
fs.mkdirSync(out,{recursive:true});
const url=pathToFileURL(path.resolve(version==="before"?process.env.OLD_INDEX||"build/old/assets/index.html":process.env.APP_INDEX||"index.html")).href;
const views=["records","month","year","review","stats","reviewGoals","muscle","main","add","exDetail","muscleMapping","day","settings","startPicker","summary","session"];
async function inspect(browser,width,mode) {
  const page=await browser.newPage({viewport:{width,height:width===320?700:844},colorScheme:mode,reducedMotion:width===320?"reduce":"no-preference",hasTouch:true,isMobile:true});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route(/^https?:/,route=>route.abort());
  await page.clock.setFixedTime(new Date("2026-12-26T10:00:00+08:00"));
  await page.goto(url);
  const appVersion=await page.evaluate(mode=>{
    state=defaultState();
    state.ui.formAtlasSettings={mode,palette:mode==="dark"?"clay":"teal",updateNotices:false};
    state.exercises=["杠铃平板卧推","哑铃上斜卧推","器械夹胸","哑铃飞鸟","器械侧平举","开肘器械划船","高位下拉"].map((name,i)=>({
      name,id:"x"+i,part:i<4?"胸":i===4?"肩":"背",order:i,unit:"kg",py:""
    }));
    for(const [day,indices] of [[16,[0,1]],[21,[5,6]],[23,[0,1,2]],[25,[4,1]],[25,[4]]]){
      const draft=createDraft(PARTS,"2026-12-"+day);
      for(const i of indices){
        const entry=draft.entries.find(e=>e.exerciseId==="x"+i);
        activateDraftEntry(draft,entry.id);
        if(i===4)entry.equipmentId=indices.length===1?null:"machineLateralRaiseGrip";
        entry.sets=[10,9,8].map((reps,n)=>({setNo:n+1,reps,weight:[45,15,20,10,12,25,35][i],rir:2-n,done:true,skipped:false}));
      }
      draft.openedAt=Date.now()-(60-state.logs.length*4)*60000;
      const log=finalizeDraft(draft);
      state.logs.unshift(log);
    }
    recalcPRs();
    applyAppTheme();
    return APP_VERSION;
  },mode);
  const results=[];
  if(version==="after")assert.equal(appVersion,"5.7.0");
  for(const view of views){
    await page.evaluate(view=>{
      const key=["month","year"].includes(view)?"records":view;
      calView={view:key===view?"week":view,date:null};
      state.ui.part="胸";
      const params={date:"2026-12-25",id:view==="summary"?state.logs[0].id:view==="muscle"?"chest-mid":"x4"};
      if(view==="session"){
        state.draft=createDraft(["胸"],"2026-12-26");
        activateDraftEntry(state.draft,state.draft.entries[0].id);
      }
      navigate(key,params,{replace:true,resetStack:true,tab:true});
      if(view==="session")currentScreen().querySelector(".set-row").click();
    },view);
    await page.waitForTimeout(610);
    await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));
    const info=await page.evaluate(()=>{
      const s=currentScreen();
      const find=sel=>[...s.querySelectorAll(sel)];
      const sizes=sel=>find(sel).map(el=>Math.round(el.getBoundingClientRect().height));
      const rect=s.getBoundingClientRect();
      const tabs=find(".tab-item").map(el=>el.dataset.tab);
      const clipped=find(".tab-item span,.rep-chip,.rir-chip").filter(el=>el.scrollWidth>el.clientWidth+2&&el.clientWidth).map(el=>el.textContent);
      return {overflow:Math.max(s.scrollWidth-s.clientWidth,document.documentElement.scrollWidth-innerWidth,...find(".card-list").map(el=>el.scrollWidth-el.clientWidth)),width:rect.width,tabs,clipped,
        missing:find("img").filter(i=>!i.naturalWidth).length,canvases:find(".stage-canvas-ready").length,
        reps:sizes(".rep-chip"),rir:sizes(".rir-chip"),tabHeight:sizes(".tab-item"),content:s.textContent.trim().length};
    });
    results.push({view,...info});
    if(width===390&&mode==="light"||width===320&&["session","records","exDetail"].includes(view)||mode==="dark"&&width===390&&["session","main","records"].includes(view)){
      await page.screenshot({path:path.join(out,view+"-"+width+"-"+mode+".png")});
      if(view==="exDetail"){
        await page.evaluate(()=>{const list=currentScreen().querySelector(".card-list");list.scrollTop=list.scrollHeight});
        await page.waitForTimeout(300);
        await page.screenshot({path:path.join(out,"history-"+width+"-"+mode+".png")});
      }
    }
  }
  await page.locator('.rep-chip[data-rep="12"]').tap({timeout:2500});
  await page.locator('.rir-chip[data-r="0"]').tap({timeout:2500});
  const set=await page.evaluate(()=>state.draft.entries[0].sets[0]);
  assert(set.done&&set.reps===12&&set.rir===0);
  if(version==="after"){
    const mixed=await page.evaluate(async()=>{
      const trial=structuredClone(state.logs[0]);
      trial.entries[0].unit="片";
      trial.entries[0].equipmentId="fixture-only";
      trial.id="mixed";
      trial.openedAt+=1;
      for(const [i,id] of ["fixture-only","other","fixture-only"].entries()){
        const sample=structuredClone(trial);
        sample.openedAt+=i;
        sample.id+=i;
        sample.entries[0].equipmentId=id;
        state.logs.unshift(sample);
      }
      navigate("exDetail",{id:"x4"},{replace:true,resetStack:true});
      await new Promise(r=>setTimeout(r,320));
      const detail=currentScreen();
      const entries=[...detail.querySelectorAll(".hist-card .hist-source")];
      const result={
        groups:entries.map(e=>e.dataset.equipmentId),total:detail.querySelector(".hist-card .la-vol").textContent,
        charts:detail.querySelectorAll(".hist-volume-group").length,
        overflow:detail.querySelector(".card-list").scrollWidth-detail.querySelector(".card-list").clientWidth,
        svg:detail.querySelector(".vol-chart").innerHTML.includes("NaN")
      };
      result.numbers=[...detail.querySelectorAll(".hist-card .hist-source-number")].map(el=>el.textContent);
      detail.querySelector(".hist-card").scrollIntoView({block:"start"});
      state.logs.splice(0,3);
      return result;
    });
    assert.deepEqual(mixed,{groups:["machineLateralRaiseGrip","","fixture-only","other","fixture-only"],total:"648 kg + 972 片次（片次合计）",charts:3,overflow:0,svg:false,numbers:["1","2","1"]});
    await page.screenshot({path:path.join(out,"mixed-"+width+"-"+mode+".png")});
    await page.evaluate(()=>{
      sessOpen=null;
      state.draft=createDraft(["胸"],"2026-12-26");
      state.draft.entries.slice(0,2).forEach(e=>activateDraftEntry(state.draft,e.id));
      navigate("session",null,{replace:true,resetStack:true});
    });
    await page.waitForTimeout(300);
    const old=await page.evaluate(()=>state.draft.activeIds.slice());
    const area=await page.locator(".set-row").first().boundingBox();
    const second=await page.locator(".sess-wrap").nth(1).boundingBox();
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,x,y)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y}]});
    await touch("touchStart",160,area.y+16);
    await page.waitForTimeout(420);
    await touch("touchMove",160,second.y+second.height*0.65);
    await touch("touchEnd");
    await page.waitForTimeout(250);
    assert.deepEqual(await page.evaluate(()=>state.draft.activeIds),old.reverse());
    await touch("touchStart",220,area.y+16);
    for(const x of [200,180,160,140,135]){
      await page.waitForTimeout(45);
      await touch("touchMove",x,area.y+16);
    }
    await page.waitForTimeout(140);
    await touch("touchEnd");
    await page.waitForTimeout(750);
    assert.equal(await page.locator(".swipe-revealed .ex-delete").count(),1);
    await page.locator(".swipe-revealed .ex-delete").tap({timeout:2500});
    await page.waitForTimeout(250);
    await page.locator("#cfOk").tap({timeout:2500});
    await page.waitForTimeout(450);
    assert.equal(await page.evaluate(()=>state.draft.activeIds.length),1);
    assert.equal(await page.evaluate(()=>state.draft.entries.flatMap(e=>e.sets).filter(setDone).length),0);
  }
  await page.evaluate(()=>navigate("records",null,{replace:true,resetStack:true}));
  for(const tab of ["review","plan","settings","records","training"]){
    await page.locator('.tab-item[data-tab="'+tab+'"]').last().tap({timeout:3000});
    await page.waitForTimeout(330);
    const selected=await page.evaluate(()=>currentScreen().querySelector(".tab-item.on")?.dataset.tab||(currentScreen().querySelector("#sessList")?"training":""));
    assert.equal(selected,tab);
  }
  await page.close();
  return {width,mode,appVersion,results,errors};
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EDGE_BIN});
  try {
    const reports=await Promise.all([320,360,390].flatMap(w=>["light","dark"].map(m=>inspect(browser,w,m))));
    fs.writeFileSync(path.join(out,"checks.json"),JSON.stringify(reports,null,2));
    for(const r of reports){
      const issues=r.results.filter(t=>t.overflow>1||t.clipped.length||t.missing||!t.content||t.tabs.length&&t.tabs.join()!=="records,review,training,plan,settings");
      console.log(r.appVersion,r.width,r.mode,r.results.length,JSON.stringify(issues),r.errors,"reps",r.results.at(-1).reps,"rir",r.results.at(-1).rir);
      if(issues.length||r.errors.length)process.exitCode=1;
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
