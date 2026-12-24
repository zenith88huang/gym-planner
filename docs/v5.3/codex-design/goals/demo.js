const SVG_HEAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">';
const ICONS={
  journal: SVG_HEAD + '<path d="M5 6.5h14M5 12h14M5 17.5h9"/></svg>',
  review: SVG_HEAD + '<path d="M19.2 10.7A7.6 7.6 0 1 0 19.4 13"/><path d="M19.5 5.2v5.3h-5.3"/></svg>',
  train: SVG_HEAD + '<path d="M3 9.5v5M6.2 7.5v9M17.8 7.5v9M21 9.5v5M6.2 12h11.6"/></svg>',
  library: SVG_HEAD + '<rect x="4" y="4" width="6.4" height="6.4" rx="2"/><rect x="13.6" y="4" width="6.4" height="6.4" rx="2"/><rect x="4" y="13.6" width="6.4" height="6.4" rx="2"/><rect x="13.6" y="13.6" width="6.4" height="6.4" rx="2"/></svg>',
  sliders: SVG_HEAD + '<path d="M4 7h5M13 7h7M4 12h11M19 12h1M4 17h2M10 17h10"/><circle cx="11" cy="7" r="1.9"/><circle cx="17" cy="12" r="1.9"/><circle cx="8" cy="17" r="1.9"/></svg>',
  back:      SVG_HEAD + '<path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
};
// 复盘：按原始训练场次读取，主目标与协同组数分别归集。
const REVIEW_MUSCLES = {
  chest:             { name: "胸", goal: [12, 14] },
  back:              { name: "背阔／背", goal: [12, 14] },
  deltoid:           { name: "三角肌" },
  "deltoid-front":   { name: "肩前束", parent: "deltoid" },
  "deltoid-side":    { name: "肩中束", parent: "deltoid", goal: [12, 16] },
  "deltoid-rear":    { name: "肩后束", parent: "deltoid", goal: [10, 12] },
  biceps:            { name: "肱二头肌", goal: [8, 10] },
  "biceps-long":     { name: "肱二头肌长头", parent: "biceps" },
  "biceps-short":    { name: "肱二头肌短头", parent: "biceps" },
  triceps:           { name: "肱三头肌", goal: [6, 8] },
  "triceps-long":    { name: "肱三头肌长头", parent: "triceps" },
  "triceps-lateral": { name: "肱三头肌外侧头", parent: "triceps" },
  "triceps-medial":  { name: "肱三头肌内侧头", parent: "triceps" },
  core:              { name: "腹部" },
  abs:               { name: "腹直肌", parent: "core", goal: [10, 12] },
  legs:              { name: "腿部" },
  quads:             { name: "股四头肌", parent: "legs", goal: [6, 8] },
  hamstrings:        { name: "腘绳肌", parent: "legs", goal: [6, 8] },
  calves:            { name: "小腿", parent: "legs", goal: [4, 6] }
};

function reviewMuscle(id) {
  if (Object.prototype.hasOwnProperty.call(REVIEW_MUSCLES, id)) return REVIEW_MUSCLES[id];
  const name = (state.ui.reviewCustomMuscles || {})[id];
  return typeof name === "string" && name ? { name } : null;
}

function reviewMuscleKeys() {
  return [...new Set([...Object.keys(REVIEW_MUSCLES), ...Object.keys(state.ui.reviewCustomMuscles || {})])]
    .filter(reviewHasMuscle);
}

function reviewHasMuscle(id) {
  return !!reviewMuscle(id);
}

function reviewGoalIds() {
  const order = Array.isArray(state.ui.reviewGoalOrder) ? state.ui.reviewGoalOrder : [];
  return [...new Set([...order, ...reviewMuscleKeys()])].filter(reviewGoal);
}
function reviewGoal(id) {
  if (!reviewHasMuscle(id)) return null;
  const custom = (state.ui.reviewGoals || {})[id];
  if (custom === null) return null;
  return Array.isArray(custom) && custom.length === 2 && custom.every(n => Number.isInteger(n) && n > 0 && n <= 999) && custom[0] <= custom[1]
    ? custom : reviewMuscle(id).goal || null;
}
// 独立预览适配层。接入 App 时保留原来的状态、详情路由和确认面板。
const state={ui:{reviewCustomMuscles:{},reviewGoals:{}}}
const el=html=>{const t=document.createElement('template');t.innerHTML=html;return t.content.firstChild}
function esc(text){const s=document.createElement('span');s.textContent=text;return s.innerHTML.replaceAll('"','&quot;')}
const reviewMuscleLabel=id=>esc(reviewMuscle(id).name)
const uid=()=>Date.now(), saveState=()=>{}
let current={}
function back(){
 if(current.organize)return navigate('reviewGoals',{})
 document.body.innerHTML='<div id="reviewGoals"><div class="folio"><h2>复盘</h2><button id="manageReviewGoals">管理目标 →</button></div></div>'
 document.querySelector('button').onclick=()=>navigate('reviewGoals',{})
}
function sheet(html){
 const d=el('<dialog>'+html+'<button id="dismiss">取消</button></dialog>')
 document.querySelector('#reviewGoals').append(d)
 d.querySelector('#dismiss').onclick=()=>d.close()
 d.onclose=()=>d.remove()
 d.showModal()
 return d
}
function openConfirmSheet({title,desc,okText,onOk}){
 const d=sheet('<h2>'+title+'</h2><p>'+desc+'</p><button type="submit">'+okText+'</button>')
 d.querySelector('button').onclick=onOk
}
function navigate(route,params){
 if(route==='reviewGoals'){
 current=params
 document.body.replaceChildren()
 renderReviewGoals(document.body,params)
 return
 }
 const {id}=params
 const d=sheet('<form id="reviewGoalForm"><h2>'+reviewMuscleLabel(id)+'</h2><p>目标区间适用于各周，已记录的组数保持原值。</p><div class="bounds">'+atlasBounds()+'</div><output id="reviewGoalError" role="status"></output><button type="submit">保存</button></form>')
 const f=d.querySelector('form'),{lower,upper}=f.elements
 ;[lower.value,upper.value]=reviewGoal(id)
 f.onsubmit=e=>{
  e.preventDefault()
  if(+lower.value>+upper.value){f.querySelector('output').textContent='请输入有效的组数区间。';return}
  state.ui.reviewGoals[id]=[+lower.value,+upper.value]
  navigate('reviewGoals',{pos:document.querySelector('.folio').scrollTop,organize:document.querySelector('#organize').ariaPressed==='true'})
 }
}
navigate('reviewGoals',{})

