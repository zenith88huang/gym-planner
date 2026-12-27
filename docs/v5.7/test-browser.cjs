// Offline browser regression. Run from project root with Node + playwright-core and EDGE_BIN.
const {chromium}=require("playwright-core"),fs=require("node:fs"),path=require("node:path")
const {pathToFileURL}=require("node:url"),assert=require("node:assert/strict")
const out=path.resolve(process.env.QA_OUT||"build/share-check")
fs.mkdirSync(out,{recursive:true})
const url=pathToFileURL(path.resolve(process.env.APP_INDEX||"index.html")).href
async function run(b,width,mode) {
  const p=await b.newPage({hasTouch:true,isMobile:true,viewport:{width,height:width===320?700:844},colorScheme:mode,offline:true,acceptDownloads:true})
  p.setDefaultTimeout(4500)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network '+r.url().split('/')[2])})
  await p.clock.setFixedTime(new Date(2026,11,26,10))
  await p.goto(url)
  const snap=name=>p.screenshot({path:path.join(out,name+'-'+width+'-'+mode+'.png')})
  await p.evaluate(mode=>{
    state=defaultState()
    state.ui.formAtlasSettings={mode,palette:mode==='dark'?'clay':'teal',updateNotices:false}
    state.exercises=['器械侧平举','杠铃平板卧推','俯卧撑','高位下拉'].map((name,i)=>({id:'fixture'+i,name,part:['肩','胸','胸','背'][i],unit:['kg','kg','kg','片'][i],order:i,py:''}))
    for(const [day,picks] of [[21,[3]],[23,[2,1]],[25,[0,1]],[25,[0,2,3]]]){
      const d=createDraft(PARTS,'2026-12-'+day)
      for(const i of picks){
        const e=d.entries.find(x=>x.exerciseId==='fixture'+i)
        activateDraftEntry(d,e.id)
        if(i===0)e.equipmentId=picks.length===2?'machineLateralRaiseGrip':'unpublished-device'
        e.sets=[10,9,8].map((reps,j)=>({setNo:j+1,reps,weight:[12,45,0,4][i],rir:[2,null,0][j],done:true,skipped:false}))
      }
      d.openedAt=Date.now()-(50-state.logs.length*5)*60000
      const l=finalizeDraft(d)
      l.note='private-sentinel'
      if(day===23)l.entries[0].name='unrelated-exercise'
      state.logs.unshift(l)
    }
    applyAppTheme()
    calView={view:'week',date:null}
    navigate('records',null,{replace:true,resetStack:true})
    const draw=CanvasRenderingContext2D.prototype.fillText
    window.paint=[]
    CanvasRenderingContext2D.prototype.fillText=function(s,...args){if(this.canvas.width===800)paint.push(String(s));return draw.call(this,s,...args)}
    window.baseline=JSON.stringify(state.logs)
  },mode)
  const wait=ms=>p.waitForTimeout(ms)
  const row=p.locator('.log-wrap[data-id="2026-12-25"]')
  const cdp=await p.context().newCDPSession(p)
  const send=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y}]})
  async function swipe(right=false,cancel=false){
    await row.evaluate(e=>e.scrollIntoView({block:'center'}))
    await wait(280)
    const rect=await row.boundingBox()
    const x=rect.x+(right?43:rect.width-92),y=rect.y+24
    await send('touchStart',x,y)
    for(const d of [14,35,55,85]){await wait(23);await send('touchMove',x+(right?d:-d),y)}
    await send(cancel?'touchCancel':'touchEnd')
    await wait(330)
    assert.equal(await row.evaluate(e=>!!e.__open),!(right||cancel))
  }
  const tap=sel=>p.locator(sel).tap()
  await wait(640)
  await swipe(false,true)
  await swipe()
  const a=await row.locator('.log-export').boundingBox(),d=await row.locator('.ex-delete').boundingBox()
  assert(a.height>=44&&a.x===d.x&&a.y+a.height+4<=d.y&&d.height>=44)
  await snap('swipe')
  await swipe(true)
  await swipe()
  await row.locator('.ex-delete').tap()
  await wait(450)
  assert.equal(await p.locator('#recordShareDialog').count(),0)
  await tap('#cfCancel');await wait(350)
  assert(await p.evaluate(()=>JSON.stringify(state.logs)===baseline))
  await tap('.log-wrap[data-id="2026-12-23"] .lc-check')
  await swipe()
  await row.locator('.log-export').tap()
  await p.waitForSelector('#recordShareSave:enabled')
  await p.locator('#recordSharePreview').evaluate(i=>i.decode())
  await wait(440)
  await snap('preview')
  const initial=await p.evaluate(()=>({
    text:paint.join(' '),height:recordSharePreview.naturalHeight,
    width:recordSharePreview.naturalWidth,date:activeRecordShare.date,selected:Object.keys(recSel),
    clip:recordShareDialog.scrollWidth-recordShareDialog.clientWidth,
    saveBottom:recordShareSave.getBoundingClientRect().bottom-innerHeight,deleteVisible:!!document.querySelector('#cfOk')
  }))
  assert.equal(initial.width,800)
  assert.deepEqual(initial.selected,['2026-12-23'])
  assert.equal(initial.date,'2026-12-25')
  assert(!initial.deleteVisible&&initial.clip<=1&&initial.saveBottom<=0)
  assert(!/private-sentinel|unrelated-exercise|unpublished-device/.test(initial.text))
  for(const t of ['15 组','2 场','45 kg','片次','自重','器械侧平举','杠铃平板卧推','108'])assert(initial.text.includes(t),t+initial.text)
  const [download]=await Promise.all([p.waitForEvent('download'),tap('#recordShareSave')])
  const file=path.join(out,'export-'+width+'-'+mode+'.png')
  await download.saveAs(file)
  const png=fs.readFileSync(file)
  assert.equal(png.readUInt32BE(0),0x89504e47)
  assert.equal(png.readUInt32BE(20),initial.height)
  await p.evaluate(()=>window.__androidBack())
  assert(await p.evaluate(()=>!activeRecordShare&&JSON.stringify(state.logs)===baseline&&selectedLogs().length===1))
  await tap('#copyCancel')
  await p.evaluate(()=>{
    window.calls=[];window.pieces=[]
    window.AndroidBridge={
      beginRecordShare(day,n){calls.push([day,n]);pieces=[];return 'mock-token'},
      appendRecordShare(token,i,s,last){if(token!=='mock-token')return false;pieces[i]=(pieces[i]||'')+s;return !window.simulateFailure},
      openRecordShareTarget(token,save){calls.push(save?'save':'send');return true},
      discardRecordShare(){calls.push('discard')}
    }
    openRecordShare(state.logs.slice(0,2))
  })
  await p.waitForSelector('#recordShareSave:enabled')
  await wait(400)
  await snap('bridge')
  assert.deepEqual(await p.evaluate(()=>calls),[])
  await tap('#recordShareSend')
  await p.waitForFunction(()=>calls.includes('send'))
  assert.equal(await p.evaluate(()=>pieces[0]),png.toString('base64'))
  await p.evaluate(()=>__recordShareResult('mock-token','cancelled'))
  assert(await p.evaluate(()=>!recordShareSend.disabled&&!/成功|已发送/.test(recordShareStatus.innerText)))
  await tap('#recordShareSave')
  await p.waitForFunction(()=>calls.includes('save'))
  await p.evaluate(()=>{__recordShareResult('mock-token','saved');simulateFailure=true})
  await tap('#recordShareSend')
  await p.waitForFunction(()=>calls.includes('discard'))
  assert(await p.evaluate(()=>!recordShareSend.disabled&&calls.filter(x=>x==='send').length===1))
  await p.evaluate(()=>{
    closeRecordShare()
    simulateFailure=false
    const log=structuredClone(state.logs[0]),e=log.entries[0]
    log.entries=[e]
    e.name='超长名称用于模拟分行'.repeat(9)
    window.shareLongLog=log
    e.sets=Array.from({length:100},(_,i)=>({setNo:i+1,reps:i+1,weight:12,rir:0,done:true}))
    paint=[]
    openRecordShare([log])
  })
  await p.waitForSelector('#recordShareSave:enabled',{timeout:12000})
  const singleLong=await p.evaluate(async()=>{
    const [file]=activeRecordShare.files
    const bitmap=await createImageBitmap(file)
    const height=bitmap.height
    bitmap.close()
    const model=buildRecordShareModel([shareLongLog])
    await recordShareThumbnails(model.entries,recordShareTheme().accent)
    const entry=model.entries[0]
    return {height,count:activeRecordShare.files.length,thumb:entry.thumbnail?.width,mask:entry.masks.length,last:paint.includes('100')}
  })
  assert(singleLong.height>3500&&singleLong.height<=8192&&singleLong.count===1&&singleLong.thumb===46&&singleLong.mask&&singleLong.last)
  await p.evaluate(()=>{
    closeRecordShare()
    shareLongLog.entries[0].sets.push(...Array.from({length:85},(_,i)=>({setNo:i+101,reps:i+101,weight:12,rir:0,done:true})))
    openRecordShare([shareLongLog])
  })
  await p.waitForSelector('#recordShareSave:enabled',{timeout:12000})
  const long=await p.evaluate(async()=>{
    const images=await Promise.all(activeRecordShare.files.map(async file=>{const bitmap=await createImageBitmap(file);const h=bitmap.height;bitmap.close();return h}))
    return {images,last:paint.includes('185'),length:paint.join('').split('超长名称').length}
  })
  assert(long.images.length===2&&long.images.every(n=>n<=8192)&&long.last)
  assert.match(await p.locator('#recordShareStatus').innerText(),/已分为 2 张/)
  await tap('#recordShareNext')
  assert.equal(await p.evaluate(()=>activeRecordShare.index),1)
  await tap('#recordShareSend')
  await p.waitForFunction(()=>calls.filter(x=>x==='send').length===2)
  assert.equal(await p.evaluate(()=>pieces.filter(s=>s.startsWith('iVBOR')).length),long.images.length)
  await p.evaluate(()=>{__recordShareResult('mock-token','cancelled');closeRecordShare();openRecordShare([])})
  assert(await p.evaluate(()=>recordShareSave.disabled&&recordShareStatus.innerText.includes('暂无')))
  await p.evaluate(()=>{closeRecordShare();openRecordShare([null])})
  assert(await p.evaluate(()=>recordShareSave.disabled&&!!recordShareStatus.innerText))
  await p.evaluate(()=>{closeRecordShare();window.AndroidBridge=undefined;const old=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=cb=>cb(null);openRecordShare(state.logs.slice(0,2));window.restoreBlob=()=>HTMLCanvasElement.prototype.toBlob=old})
  await p.waitForFunction(()=>recordShareStatus.innerText.includes('失败'))
  await p.evaluate(()=>{restoreBlob();closeRecordShare()})
  assert(await p.evaluate(()=>baseline===JSON.stringify(state.logs)))
  const nav=await p.evaluate(async()=>{
    const sleep=t=>new Promise(r=>setTimeout(r,t)),find=s=>currentScreen().querySelector(s)
    const points=[],scales=[]
    let running=true
    const sample=()=>{if(!running)return;const n=find('.nav-lens');if(n){let box=n.getBoundingClientRect();points.push(Math.round(box.x));scales.push(box.width/n.offsetWidth)}requestAnimationFrame(sample)}
    sample()
    for(const tab of ['plan','review','settings','records','training','review','plan','records','settings']){
      find('[data-tab="'+tab+'"]').click();await sleep(85)
    }
    await sleep(980);running=false
    const lens=find('.nav-lens').getBoundingClientRect(),selected=find('.tab-item.on')
    const box=selected.getBoundingClientRect()
    const buttons=currentScreen().querySelectorAll('.tabbar button').length
    const offset=Math.abs(lens.x+lens.width/2-box.x-box.width/2)
    find('#settingsReduceMotion').click()
    find('#settingsReduceTransparency').click()
    find('[data-tab="records"]').click()
    await sleep(80)
    return {offset,buttons,selected:selected.dataset.tab,points:new Set(points).size,stretch:Math.max(...scales),motion:document.documentElement.dataset.motion,opacity:document.documentElement.dataset.opacity,active:document.getAnimations().map(x=>x.animationName)}
  })
  assert(nav.points>20&&nav.stretch>1.1&&nav.selected==='settings'&&nav.offset<1.2&&nav.buttons===5,JSON.stringify(nav))
  assert.equal(nav.active.length,0)
  assert.equal(nav.motion,'reduce');assert.equal(nav.opacity,'solid')
  await p.reload()
  assert(await p.evaluate(()=>document.documentElement.dataset.motion==='reduce'&&document.documentElement.dataset.opacity==='solid'))
  // Re-enable the current day fixture after the reload, then confirm deletion on just one card.
  await p.evaluate(()=>{
    const make=(date,id)=>({date,id,parts:['胸'],entries:[{name:'测试卧推',unit:'kg',sets:[{reps:8,weight:25,done:true}]}]})
    state.logs=[make("2026-12-25","a"),make("2026-12-25","b"),make("2026-12-23","c")]
    calView={view:'week',date:null}
    navigate("records",null,{replace:true,resetStack:true})
  })
  await swipe()
  await row.locator('.ex-delete').tap()
  await tap('#cfOk')
  await wait(300)
  assert.deepEqual(await p.evaluate(()=>state.logs.map(l=>l.id)),['c'])
  assert.deepEqual(errors,[])
  await p.close()
  return {width,mode,pngHeight:initial.height,actionsGap:d.y-a.y-a.height,long,nav}
}
;(async()=>{
  const b=await chromium.launch({executablePath:process.env.EDGE_BIN,headless:true})
  try{
    const reports=await Promise.all([[320,'dark'],[390,'light']].map(([w,m])=>run(b,w,m)))
    console.log(JSON.stringify(reports))
    fs.writeFileSync(path.join(out,'share.json'),JSON.stringify(reports,null,2))
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
