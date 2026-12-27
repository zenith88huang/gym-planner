const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const fs=require('node:fs')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EDGE_BIN})
 try{
  const page=await browser.newPage({offline:true,viewport:{width:390,height:760}})
  await page.goto(pathToFileURL(path.resolve(process.env.APP_INDEX||'index.html')).href)
  const image=await page.evaluate(async()=>{
   const names=['杠铃平板卧推','高位下拉','深蹲','器械侧平举','哑铃弯举','绳索下压','腿弯举','卷腹']
   const parts=['胸','背','腿','肩','肱二','肱三','腿','腹']
   const entries=names.map((name,i)=>({name,part:parts[i],unit:'kg',sets:Array.from({length:i<3?4:3},()=>({done:true,weight:20,reps:10}))}))
   openRecordShare([{date:'2026-12-25',entries}])
   for(let i=0;i<150&&!activeRecordShare.files.length;i++)await new Promise(r=>setTimeout(r,40))
   if(activeRecordShare.files.length!==1)throw Error(activeRecordShare.status.textContent)
   const [file]=activeRecordShare.files
   return Array.from(new Uint8Array(await file.arrayBuffer()))
  })
  const png=Buffer.from(image)
  assert.equal(png.readUInt32BE(16),800)
  const height=png.readUInt32BE(20)
  assert(height>3500&&height<=8192)
  fs.writeFileSync(process.env.QA_PNG,png)
  console.log('8 actions / 27 sets', '800 x '+height, png.length, 'bytes')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
