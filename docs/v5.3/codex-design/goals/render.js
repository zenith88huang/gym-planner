function renderReviewGoals(root, params = {}) {
  const ids=reviewGoalIds(), remaining=reviewMuscleKeys().filter(id=>!reviewGoal(id))
  const limit=Math.ceil(Math.max(16,...ids.map(id=>reviewGoal(id)[1]))/4)*4
  const scr=el(`<div id="reviewGoals" class="screen review-screen">
    <header><button id="reviewBack" aria-label="返回">${ICONS.back}复盘</button><button id="organize" aria-pressed="${!!params.organize}">${params.organize?'完成':'整理'}</button></header>
    <div class="card-list folio">
    <div class="mast"><h1>管理周目标</h1><button id="jumpAdd">＋ 添加目标</button></div>
    <div class="key ${limit>=100?'large':''}"><span>肌群 · ${ids.length}</span><div class="scale">${[0,1,2,3,4].map(n=>'<span>'+n*limit/4+'</span>').join('')}</div><span>每周组数</span></div>
    ${ids.map((id,i)=>{
      const [a,b]=reviewGoal(id)
      return `<div class="goal-management-row" data-goal="${esc(id)}">
      <button type="button" data-edit><strong>${reviewMuscleLabel(id)}</strong>
      <span class="rail" aria-hidden="true"><i style="left:${100*a/limit}%;width:${100*(b-a)/limit}%"></i></span>
      <span class="interval ${b>99?'wide':''}">${a}–${b}<small>组</small></span></button>
      <div class="tools" ${params.organize?'':'hidden'}><button data-move="-1" aria-label="上移" ${i?'':'disabled'}>↑</button>
      <button data-move="1" aria-label="下移" ${i<ids.length-1?'':'disabled'}>↓</button><button data-remove>停止追踪</button></div></div>`
    }).join('')||'<p>暂无追踪肌群</p>'}
    <form id="reviewAddGoal"><h2>添加目标</h2>
    <label>肌群<select name="muscle"><option value="">自定义肌群</option>${remaining.map(id=>'<option value="'+esc(id)+'">'+reviewMuscleLabel(id)+'</option>').join('')}</select></label>
    <label>自定义名称<input name="name" maxlength="24" placeholder="输入肌群名称"></label>
    <div class="bounds">${atlasBounds()}</div>
    <output role="status"></output><button type="submit">添加</button></form>
    <button id="resetGoalList">恢复预设</button></div></div>`)
  const paper=scr.querySelector('.folio')
  scr.querySelector('#organize').onclick=e=>{
    params={...params,organize:!params.organize}
    e.currentTarget.textContent=params.organize?'完成':'整理'
    e.currentTarget.setAttribute('aria-pressed',String(params.organize))
    scr.querySelectorAll('.tools').forEach(t=>t.hidden=!params.organize)
  }
  const add=scr.querySelector('#reviewAddGoal')
  scr.querySelector('#jumpAdd').onclick=()=>{add.scrollIntoView({block:'start'});add.elements.muscle.focus({preventScroll:true})}
  add.elements.muscle.onchange=()=>add.elements.name.parentElement.hidden=!!add.elements.muscle.value
  requestAnimationFrame(()=>paper.scrollTop=params.pos||0)


  const repaint = () => {
    saveState();
    navigate("reviewGoals", {...params,pos:paper.scrollTop}, { replace: true });
  };
  scr.querySelector("#reviewBack").addEventListener("click", back);
  scr.querySelectorAll("[data-goal]").forEach(row => {
    const id = row.dataset.goal;
    row.querySelector("[data-edit]").addEventListener("click", () => navigate("muscle", { id, week: params.week }));
    row.querySelector("[data-remove]").addEventListener("click", () => {
      state.ui.reviewGoals = { ...state.ui.reviewGoals, [id]: null };
      repaint();
    });
    row.querySelectorAll("[data-move]").forEach(button => button.addEventListener("click", () => {
      const index = ids.indexOf(id);
      const position = index + Number(button.dataset.move);
      [ids[index], ids[position]] = [ids[position], ids[index]];
      state.ui.reviewGoalOrder = ids;
      repaint();
    }));
  });
  scr.querySelector("#reviewAddGoal").addEventListener("submit", event => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = form.elements.name.value.trim();
    const lower = Number(form.elements.lower.value);
    const upper = Number(form.elements.upper.value);
    let id = form.elements.muscle.value;
    if (lower > upper || (!id && (!name || reviewMuscleKeys().some(key => reviewMuscle(key).name === name)))) {
      form.querySelector("output").textContent = "请填写有效的组数区间和不重复的肌群名称。";
      return;
    }
    if (!id) {
      id = "custom-" + uid();
      state.ui.reviewCustomMuscles = { ...state.ui.reviewCustomMuscles, [id]: name };
    }
    state.ui.reviewGoals = { ...state.ui.reviewGoals, [id]: [lower, upper] };
    state.ui.reviewGoalOrder = [...ids, id];
    repaint();
  });
  scr.querySelector("#resetGoalList").addEventListener("click", () => openConfirmSheet({
    title: "恢复预设周目标",
    desc: "恢复预设区间与顺序；自定义肌群与历史归属保留。",
    okText: "恢复预设",
    onOk: () => {
      state.ui.reviewGoals = {};
      state.ui.reviewGoalOrder = [];
      repaint();
    }
  }));
  root.appendChild(scr);
  return scr;
}


function atlasBounds(){
 return ['lower','upper'].map((key,i)=>'<label>'+(i?'最多':'最少')+'组数<input type="number" required inputmode="numeric" min="1" max="999" name="'+key+'"></label>').join('')
}
