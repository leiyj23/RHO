import {$,$$,esc,fmt,jump,iconPlay,motion} from './ui.js';
import {register,release} from './video.js';
const patterns={
  possession_transfer:{definition:'An object passes from one partner to the other.',verb:'Transfer one object'},
  joint_manipulation:{definition:'Both partners act on the same object together.',verb:'Move a shared object'},
  supportive_manipulation:{definition:'One partner stabilizes the task while the other manipulates.',verb:'Support and manipulate'},
  parallel_manipulation:{definition:'The partners act on separate objects or task parts in a shared workspace.',verb:'Act in a shared space'}
};
const rel=(group)=>{
  const motifs={
    possession_transfer:'<path d="M35 27H53M75 27H94m-5-4 5 4-5 4M40 23l-5 4 5 4"/><rect x="55" y="19" width="18" height="16" rx="3" class="relation-object"/>',
    joint_manipulation:'<path d="M35 27L55 18M94 27L73 18M55 33L35 27M73 33l21-6"/><rect x="54" y="16" width="21" height="21" rx="3" class="relation-object"/>',
    supportive_manipulation:'<path d="M35 27H52M75 27H94M53 43h24M58 39l6-4 7 4"/><rect x="55" y="18" width="18" height="17" rx="3" class="relation-object"/>',
    parallel_manipulation:'<path d="M34 27h13m33 0h14m-30-12v24" stroke-dasharray="3 4"/><rect x="45" y="21" width="13" height="13" rx="2" class="relation-object"/><rect x="70" y="21" width="13" height="13" rx="2" class="relation-object"/>'
  };
  return '<svg class="relation" viewBox="0 0 130 55" aria-hidden="true">'+motifs[group]+
  '<circle cx="22" cy="27" r="13"/><circle cx="22" cy="23" r="2.6" class="relation-icon"/><path d="M17 32c1-5 9-5 10 0" class="relation-icon"/>'+
  '<rect x="95" y="15" width="25" height="24" rx="5"/><path d="M102 32v-3l5-7 4 3 2-2m-12 9h13" class="relation-icon"/></svg>';
};
export function createAtlas(root,data){
  const groups=data.topologies, all=data.demos, factors=data.factors;
  const allTasks=groups.flatMap(g=>g.tasks);
  const byId=Object.fromEntries(all.map(d=>[d.id,d]));
  const groupFor=(key)=>groups.find(g=>g.tasks.some(t=>t.id===key));
  const state={group:groups[0].id,task:'T001',sub:'',mode:'',id:'T001_mode_001',filters:{},factor:'',index:false};
  root.innerHTML='<div class="topology-row" aria-label="Interaction topologies"></div>'+
    '<div class="atlas-taskbar"></div><div class="atlas-display">'+
    '<div class="atlas-stage"></div><aside class="atlas-controls"></aside></div>'+
    '<div class="atlas-filmstrip" aria-label="Demo clips"></div><section class="atlas-factors" aria-labelledby="factor-label"></section>'+
    '<p class="atlas-footnote">Ego ZED left RGB</p>';
  const G=$('.topology-row',root),T=$('.atlas-taskbar',root),V=$('.atlas-stage',root),C=$('.atlas-controls',root),F=$('.atlas-filmstrip',root),B=$('.atlas-factors',root);
  // Keep the same interactive nodes across state changes so deselection can
  // settle in place and selection never restarts the strip or its scroll position.
  G.innerHTML=groups.map(g=>'<button class="topology-choice" type="button" data-group="'+g.id+'" aria-pressed="false" style="--topology:'+g.color+'">'+rel(g.id)+
    '<span><strong>'+esc(g.name)+'</strong><small>'+esc(patterns[g.id].verb)+'</small></span></button>').join('');
  let filmKey, previousHighlight;
  function filtersMatch(d){return Object.entries(state.filters).every(([k,v])=>d.factors[k]===v);}
  const getTask=(key)=>allTasks.find(t=>t.id===key);
  function render(options={}){
    const {focus}=options;
    root.dataset.ready='true';
    const group=groups.find(g=>g.id===state.group),task=getTask(state.task);
    const scope=all.filter(d=>d.task===state.task), condition=scope.filter(filtersMatch);
    const shown=condition.filter(d=>(!state.sub||d.subtask===state.sub)&&(!state.mode||d.mode===state.mode));
    if(!shown.some(d=>d.id===state.id)) state.id=shown[0]?.id||'';
    const selected=byId[state.id], curSub=task.subtasks.find(s=>s.id===state.sub),curMode=curSub?.modes.find(v=>v.id===state.mode);
    root.style.setProperty('--atlas-accent',group.color);
    root.dataset.currentDemo=state.id;
    $$('[data-group]',G).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.group===group.id)));
    T.innerHTML='<div class="task-tabs" aria-label="Tasks in '+esc(group.name)+'">'+group.tasks.map(t=>'<button class="task-tab" type="button" data-task="'+t.id+
      '" aria-pressed="'+(t===task)+'"><span>'+t.id+'</span><strong>'+esc(t.name)+'</strong></button>').join('')+
      '</div><button type="button" class="utility index-switch" data-index aria-expanded="'+state.index+'">'+(state.index?'Close clip index':'All 28 clips')+'</button>';
    const note=curSub?.note||'';
    if(V.dataset.key!==(state.id||'empty')){
      release($('video',V));V.dataset.key=state.id||'empty';
      V.innerHTML=selected?'<div class="media-frame atlas-media" style="--poster:url('+"\'"+esc(selected.poster)+"\'"+')"><video id="atlas-video" controls playsinline preload="none" poster="'+esc(selected.poster)+'" data-src="'+esc(selected.video)+'" aria-label="'+esc(task.name+' — '+selected.name)+'"></video>'+
        '<button type="button" class="video-trigger" data-play="atlas-video">'+iconPlay()+'<span>Play Ego demo</span></button></div>':
        '<div class="atlas-empty"><svg viewBox="0 0 50 38" aria-hidden="true"><rect x="1" y="1" width="48" height="36" rx="5"/><path d="M1 10h48M1 28h48M12 1v36M38 1v36"/></svg><strong>No preview clip for this selection</strong><span class="empty-copy"></span></div>';
      register($('video',V));
    }
    const empty=$('.empty-copy',V);
    if(empty)empty.textContent=note||((Object.keys(state.filters).length)?'Try another factor value or clear the active filters.':'This condition is documented but has no video in the current preview selection.');
    const modeList=curSub?.modes || task.subtasks.flatMap(s=>s.modes);
    const actualSub=task.subtasks.find(s=>s.id===selected?.subtask);
    const videoDetails=selected?'<div class="clip-description" aria-live="polite"><span class="metadata">'+task.id+' / '+esc(actualSub?.name || '')+'</span><strong>'+esc(selected.name)+'</strong><p>'+esc(selected.description)+'</p><span class="metadata">Teleoperated demonstration · Ego view</span></div>':
      '<div class="clip-description" aria-live="polite"><span class="metadata">No clip available</span><p>'+esc(note||curMode?.description||'No video in the current selection.')+'</p></div>';
    C.innerHTML='<div class="atlas-task-title"><span class="metadata" style="--accent:'+group.color+'">'+esc(group.name)+'</span><h3>'+esc(task.name)+'</h3>'+
      '<p>'+esc(task.role || patterns[group.id].definition)+'</p></div>'+
      '<div class="atlas-selectors"><label>Subtask<select data-select="sub"><option value=""'+(!state.sub?' selected':'')+'>All subtasks</option>'+
      task.subtasks.map(s=>'<option value="'+s.id+'" '+(s.id===state.sub?'selected':'')+'>'+esc(s.name)+(s.modes.length?'':' (no clip)')+'</option>').join('')+
      '</select></label><label>Behavioral mode<select data-select="mode"'+(modeList.length?'':' disabled')+'><option value="">'+(modeList.length?'All modes':'No mode in this preview')+'</option>'+
      modeList.map(m=>'<option value="'+m.id+'" '+(m.id===state.mode?'selected':'')+'>'+esc(m.name)+(!m.demos.length?' (no clip)':m.demos.some(id=>filtersMatch(byId[id]))?'':' (filtered)')+'</option>').join('')+
      '</select></label></div>'+videoDetails;
    const strip=state.index?all.filter(filtersMatch):shown;
    const nextFilmKey=JSON.stringify([state.index,state.index?'':task.id,strip.map(d=>d.id),!strip.length&&Boolean(Object.keys(state.filters).length)]);
    const rebuildFilm=nextFilmKey!==filmKey;
    if(rebuildFilm){
      filmKey=nextFilmKey;
      F.innerHTML='<div class="filmstrip-label"><strong>'+ (state.index?'Collection index':'Matching clips for '+task.id)+'</strong><span>'+strip.length+' '+(strip.length===1?'clip':'clips')+
        (state.index?' / 28':'')+'</span></div>'+
        (strip.length?'<div class="filmstrip-track" tabindex="0" aria-label="Scrollable list of '+strip.length+' available demo clips">'+
          strip.map(d=>'<button class="clip-thumb" type="button" data-demo="'+d.id+'" aria-pressed="'+(d.id===state.id)+'" title="'+esc(d.task+' · '+d.name)+'">'+
          '<img width="144" height="81" src="'+esc(d.poster)+'" decoding="async" loading="lazy" alt=""><span>'+d.task+'</span><b>'+esc(d.name)+'</b></button>').join('')+'</div>':
          '<p class="no-film">No matching preview clips'+(Object.keys(state.filters).length?' for these filter values.':'.')+'</p>');
    }else{
      $$('[data-demo]',F).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.demo===state.id)));
    }
    if(state.id&&(rebuildFilm||state.id!==previousHighlight)){
      const picked=$('[data-demo="'+state.id+'"]',F),rail=$('.filmstrip-track',F);
      if(picked&&rail){
        const left=picked.offsetLeft-8, right=picked.offsetLeft+picked.offsetWidth+8;
        if(left<rail.scrollLeft)rail.scrollLeft=left;
        else if(right>rail.scrollLeft+rail.clientWidth)rail.scrollLeft=right-rail.clientWidth;
      }
    }
    previousHighlight=state.id;
    const active=factors.find(f=>f.id===state.factor), filterScope=state.index?all:scope;
    B.innerHTML='<div class="factor-head"><div><h4 id="factor-label">Controlled factors</h4><p>'+(state.index?'Filter all 28 curated clips.':'Filter the actual clips in this task.')+'</p></div>'+
      '<button class="utility" type="button" data-clear '+(Object.keys(state.filters).length?'':'hidden')+'>Clear filters</button></div>'+
      '<div class="factor-options">'+factors.map(f=>{
        const value=f.values.find(v=>v.id===state.filters[f.id]);
        return '<button class="factor-button" type="button" data-factor="'+f.id+'" aria-expanded="'+(f.id===state.factor)+'" aria-pressed="'+Boolean(value)+'"><img width="18" height="18" alt="" src="'+esc(f.icon)+'"><span>'+esc(f.name)+(value?'<small>'+esc(value.name)+'</small>':'')+'</span></button>';
      }).join('')+'</div>'+
      (active?'<div class="factor-detail" aria-live="polite"><p>'+esc(active.description)+'</p><div class="factor-values">'+
       '<button type="button" data-value="" aria-pressed="'+(!state.filters[active.id])+'">Any value</button>'+active.values.map(v=>{
         const amount=filterScope.filter(d=>d.factors[active.id]===v.id&&Object.entries(state.filters).every(([k,w])=>k===active.id||d.factors[k]===w)).length;
         return '<button type="button" title="'+esc(v.description)+'" data-value="'+esc(v.id)+'" aria-pressed="'+(state.filters[active.id]===v.id)+'">'+esc(v.name)+' <small>'+amount+'</small></button>';
       }).join('')+'</div></div>':'');
    if(focus)$(focus,root)?.focus({preventScroll:true});
  }
  function openTask(task,sub='',id='',focus=false){
    const g=groupFor(task);
    if(!g)return false;
    state.group=g.id; state.task=task;state.sub=sub;state.mode='';state.filters={};state.factor='';state.id=id;
    render(focus?{focus:'[data-task="'+task+'"]'}:{});
    return true;
  }
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.group){
      const newG=groups.find(g=>g.id===b.dataset.group);
      if(state.group!==newG.id)openTask(newG.tasks[0].id);
      $('[data-group="'+newG.id+'"]',root)?.focus({preventScroll:true});return;
    }
    if(b.dataset.task){
      openTask(b.dataset.task,'','',true);return;
    }
    if(b.dataset.demo){
      const d=byId[b.dataset.demo];
      if(!d)return;
      if(state.index){
        state.task=d.task;state.group=groupFor(d.task).id;state.sub=d.subtask;state.mode=d.mode;
        // Index scope remains all clips; retain only factor values matching the explicitly selected clip.
        state.filters=Object.fromEntries(Object.entries(state.filters).filter(([k,v])=>d.factors[k]===v));
      }
      state.id=d.id;render({focus:'[data-demo="'+d.id+'"]'});return;
    }
    if(b.hasAttribute('data-index')){
      state.index=!state.index;render({focus:'[data-index]'});return;
    }
    if(b.dataset.factor){state.factor=state.factor===b.dataset.factor?'':b.dataset.factor;render({focus:'[data-factor="'+b.dataset.factor+'"]'});return;}
    if(b.hasAttribute('data-value')&&state.factor){
      if(b.dataset.value)state.filters[state.factor]=b.dataset.value;else delete state.filters[state.factor];
      state.sub='';state.mode='';render({focus:'[data-value="'+b.dataset.value+'"]'});return;
    }
    if(b.hasAttribute('data-clear')){state.filters={};render({focus:state.factor?'[data-factor="'+state.factor+'"]':'[data-index]'});}
  });
  root.addEventListener('change',e=>{
    const select=e.target.dataset.select;
    if(select==='sub'){
      state.sub=e.target.value;state.mode='';render({focus:'[data-select="sub"]'});
    }
    if(select==='mode'){
      state.mode=e.target.value;
      if(state.mode)state.sub=getTask(state.task).subtasks.find(s=>s.modes.some(m=>m.id===state.mode)).id;
      render({focus:'[data-select="mode"]'});
    }
  });
  render();
  return {openTask(task,sub='',clip='',scroll=false,group){
    if(!task&&group)task=groups.find(g=>g.id===group)?.tasks[0]?.id;
    if(openTask(task,sub,clip)&&scroll)jump('atlas');
  },data};
}
