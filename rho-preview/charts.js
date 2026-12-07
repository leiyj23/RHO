import {$,$$,esc,date,fmt,motion,iconPlay} from './ui.js';
const cx=340, cy=265, inner=77, outer=128, full=202;
const rad=(a)=>a*Math.PI/180;
const point=(r,a)=>[cx+Math.cos(rad(a))*r,cy+Math.sin(rad(a))*r];
const pair=(p)=>p.map(x=>x.toFixed(3)).join(' ');
const sector=(ri,ro,a,b)=>{
  if(ro-ri<.004)return '';
  const k=b-a>180?1:0;
  return 'M'+pair(point(ro,a))+'A'+ro.toFixed(3)+' '+ro.toFixed(3)+' 0 '+k+' 1 '+pair(point(ro,b))+
    'L'+pair(point(ri,b))+'A'+ri.toFixed(3)+' '+ri.toFixed(3)+' 0 '+k+' 0 '+pair(point(ri,a))+'Z';
};
const tint=(c,k)=>'#'+c.slice(1).match(/../g).map(v=>Math.round(parseInt(v,16)*(1-k)+255*k).toString(16).padStart(2,'0')).join('');
const ann={
  'Co-carry':['Co-','carry'],'Reposition':['Re-','position'],'Position shift':['Position','shift'],'Hand switch':['Hand','switch'],
  'Two hands':['Two','hands'],'One hand':['One','hand'],'Single cup':['Single','cup'],'Two cups':['Two','cups'],
  'Robot-led':['Robot','led'],'Human-led':['Human','led'],'Clear & place':['Clear &','place'],
  'Single contest':['Single','contest'],'Double contest':['Double','contest']
};
const readableDate=(d)=>d?date(d,{month:'long',day:'numeric',year:'numeric'}):'Not yet recorded';
const totalModes=(s)=>s.tasks.flatMap(t=>t.subtasks.flatMap(b=>b.modes)).length;
const en=(n)=>fmt(n)+' '+(n===1?'episode':'episodes');
const hour=(s)=>(s/3600).toFixed(4);
const decimal=(n,k=2)=>Number(n).toFixed(k);

function ringGeometry(tasks){
  const list=[];let old;
  for(const t of tasks){
    t.subtasks.forEach((s,i)=>{
      const gap=i>0?.56:old!==t.topology?3.5:1;
      list.push({t,s,gap});
    });
    old=t.topology;
  }
  const angle=(360-list.reduce((s,v)=>s+v.gap,0))/list.length;
  let cursor=-90+list[0].gap/2;
  const taskAngles=new Map();
  for(const [i,node] of list.entries()){
    node.a=cursor;node.b=cursor+angle;
    const group=taskAngles.get(node.t.id)||{t:node.t,a:node.a,b:node.b};
    group.b=node.b;taskAngles.set(node.t.id,group);
    cursor=node.b+list[(i+1)%list.length].gap;
  }
  return {list,taskAngles,angle};
}

export function createCharts(root,summary,growth,openAtlas){
  const days=growth.days, tasks=summary.tasks, topology=summary.topologies;
  const maxBubble=Math.max(1,...days.at(-1).partners.flat());
  const state={i:days.length-1,scope:'',sub:'',mode:'',partner:'',tab:'cumulative',playing:false};
  const compact=matchMedia('(max-width: 620px)');
  const tMap=Object.fromEntries(tasks.map(t=>[t.id,t])), gMap=Object.fromEntries(topology.map(g=>[g.id,g]));
  const subCount=tasks.reduce((k,t)=>k+t.subtasks.length,0);
  let lastFrame=0, revealDone=false, clock=0;
  const ranges=ringGeometry(tasks),snapshot=()=>days[state.i],visible=(t)=>!state.scope||t.id===state.scope||t.topology===state.scope;
  const escKey=(key)=>esc(key);
  root.innerHTML='<div class="growth-header"><div><label for="date-picker">Recording date</label><output id="growth-date" for="date-picker"></output></div>'+
    '<div class="growth-actions"><button type="button" id="growth-play" class="button play-growth">'+iconPlay()+'<span>Play dataset growth</span></button>'+
    '<button type="button" id="growth-latest" class="text-button">Jump to latest</button></div></div>'+
    '<div class="growth-slider"><input type="range" min="0" max="'+(days.length-1)+'" step="1" value="'+state.i+'" id="date-picker"><div class="growth-domain"><span>'+esc(readableDate(days[0].date))+'</span><span>'+esc(readableDate(days.at(-1).date))+'</span></div></div>'+
    '<div class="stat-deck" aria-live="off"><div><output data-metric="recorded"></output><span>Formal recordings</span></div>'+
      '<div><output data-metric="motion"></output><span>Robot-frame human motion</span></div>'+
      '<div><output data-metric="hours"></output><span>Recorded hours</span></div>'+
      '<div><output>'+fmt(summary.planned)+'</output><span>Planned for ten tasks</span></div></div>'+
    '<p class="coverage-denominator" id="coverage-denominator"></p>'+
    '<div class="coverage-tools"><div class="swatch-row" role="group" aria-label="Highlight interaction topology">'+topology.map(g=>
      '<button type="button" data-scope="'+g.id+'" style="--swatch:'+g.color+'" aria-pressed="false"><i></i>'+esc(g.name)+'</button>').join('')+
      '</div><div class="scope-tools"><label>Task focus <select id="partners-task"><option value="">All tasks</option>'+tasks.map(t=>
      '<option value="'+t.id+'">'+t.id+' · '+esc(t.name)+'</option>').join('')+'</select></label><button type="button" class="text-button" id="clear-scope" hidden>Clear focus</button></div></div>'+
    '<div class="coverage-plates"><article id="coverage" class="coverage-plate"></article><article id="partners" class="partners-plate"></article></div>'+
    '<article id="history" class="history-plate"><div class="history-head"><div><h3>Collection history</h3></div>'+
      '<div class="history-tabs" role="group" aria-label="Chart metric"><button type="button" data-view="cumulative" aria-pressed="true">Cumulative</button><button type="button" data-view="daily" aria-pressed="false">Daily additions</button></div></div>'+
      '<div class="history-visual"><div class="history-summary"></div><div class="history-view"></div></div></article>';
  const r=$('#coverage',root), d=$('#partners',root), h=$('#history',root);
  const list= ranges.list;
  const nodeTable=Object.create(null);
  const cdata=(ty,key,label,t,s,m)=>{nodeTable[key]={ty,key,label,t,s,m};return ' data-hit="'+escKey(key)+'" role="button" tabindex="0" aria-label="'+esc(label)+'"';};
  const att=(t)=>' data-task-id="'+t.id+'"';
  const labelGroups=[];
  for(const group of ranges.taskAngles.values()){
    const mid=(group.a+group.b)*.5, t=group.t;
    let a=t.id==='T005'?Math.min(group.b-4,mid+12):mid;
    const l=point(full+3,a), kick=point(full+18,a);
    labelGroups.push({g:group,l,kick,left:l[0]<cx,y:kick[1],t});
  }
  for(const left of [true,false]){
    const side=labelGroups.filter(p=>p.left===left).sort((a,b)=>a.y-b.y);
    for(let i=0;i<side.length;i++)side[i].y=Math.max(37,side[i].y,(side[i-1]?.y||0)+44);
    if(side.at(-1)?.y>513){
      side.at(-1).y=513;
      for(let i=side.length-2;i>=0;i--)side[i].y=Math.min(side[i].y,side[i+1].y-44);
    }
  }
  const innerPaths=[...ranges.taskAngles.values()].map(s=>{
    const t=s.t,g=gMap[t.topology];
    return '<g class="task-sector"'+att(t)+' data-angle="'+decimal(s.b-s.a,9)+'">'+
      '<path class="planned-band" d="'+sector(inner,outer,s.a,s.b)+'"'+cdata('task',t.id,t.id+' '+t.name,t)+'/>'+
      '<path class="recorded-band" data-fill-task="'+t.id+'" fill="'+g.color+'" pointer-events="none"/>'+
      '</g>';
  }).join('');
  const subPaths=list.map(({t,s,a,b})=>{
    const mid=(a+b)/2,[x,y]=point(153,mid);
    let rot=(mid+90+540)%360-180;if(rot>90)rot-=180;if(rot<-90)rot+=180;
    const rows=ann[s.name]||[s.name],g=gMap[t.topology];
    const tiles=s.modes.length?s.modes:[null];
    const span=(b-a)/tiles.length;
    return '<g'+att(t)+' class="protocol-part">'+
      '<path class="subsector" fill="'+tint(g.color,.52)+'" d="'+sector(132,175,a,b)+'" data-span="'+decimal(b-a,9)+'"'+cdata('sub',s.key,t.id+' '+s.name,t,s)+'/>'+
      '<text class="ring-sub-label" transform="translate('+decimal(x)+' '+decimal(y)+') rotate('+decimal(rot)+')" text-anchor="middle" aria-hidden="true">'+
        rows.map((row,i)=>'<tspan x="0" y="'+decimal(4+(i-(rows.length-1)/2)*13)+'">'+esc(row)+'</tspan>').join('')+'</text>'+
      tiles.map((m,i)=>{
        const c=a+i*span,e=c+span;
        const inset=tiles.length===1?0:Math.min(.26,span*.065);
        const key=m?.key||s.key+'/open';
        return '<path class="mode-sector" data-mode="'+esc(key)+'" style="--mode-fill:'+tint(g.color,.22)+'" d="'+sector(179,full,c+inset,e-inset)+'"'+
         cdata(m?'mode':'unresolved',key,t.id+' '+(m?.name||s.name+' (mode coverage unresolved)'),t,s,m)+'/>';
      }).join('')+'</g>';
  }).join('');
  const leaders=labelGroups.map(p=>{
    const posX=p.left?102:578;
    const kinkX=Math.min(p.left?p.kick[0]:posX-7, p.left?cx-20:posX-7);
    const kx=p.left?Math.max(posX+9,kinkX):Math.min(posX-9,Math.max(p.kick[0],cx+19));
    const x=p.left?posX-6:posX+6;
    return '<g class="ring-caption" data-scope="'+p.t.id+'"'+att(p.t)+' role="button" tabindex="0" aria-label="'+esc(p.t.id+' '+p.t.name)+'">'+
      '<path d="M'+pair(p.l)+'L'+pair([kx,p.y])+'H'+posX+'"/>'+
      '<text x="'+x+'" y="'+(p.y-3)+'" text-anchor="'+(p.left?'end':'start')+'">'+p.t.id+'</text>'+
      '<text data-number="'+p.t.id+'" class="ring-value" x="'+x+'" y="'+(p.y+15)+'" text-anchor="'+(p.left?'end':'start')+'"></text></g>';
  }).join('');
  r.innerHTML='<header><h3>Interaction coverage</h3><p>One equal-angle sector per protocol subtask. Only radial thickness encodes progress toward the plan.</p></header>'+
    '<div class="ring-shell"><svg id="radial-chart" viewBox="0 0 680 539" role="group" aria-label="Task collection progress with 17 equal subtask sectors and recorded modes">'+
    '<g class="task-ring">'+innerPaths+'</g><g class="sub-ring">'+subPaths+'</g><g class="outer-labels">'+leaders+'</g>'+
    '<g class="ring-core" aria-hidden="true"><text class="ring-total" x="'+cx+'" y="'+(cy-9)+'" text-anchor="middle"></text>'+
    '<text x="'+cx+'" y="'+(cy+15)+'" text-anchor="middle">recorded</text><text class="ring-planned" x="'+cx+'" y="'+(cy+35)+'" text-anchor="middle">'+fmt(summary.planned)+' planned</text></g></svg></div>'+
    '<div class="mobile-task-totals">'+tasks.map(t=>'<button type="button" data-scope="'+t.id+'" style="--task-color:'+gMap[t.topology].color+'">'+t.id+' <span data-mobile-number="'+t.id+'"></span></button>').join('')+'</div>'+
    '<div class="ring-legend"><span><i class="recorded-key"></i>Recorded</span><span><i class="planned-key"></i>Plan</span><span><i class="missing-key"></i>No resolved mode by date</span></div>';
  const R=$('#radial-chart',r);
  function viewBox(){R.setAttribute('viewBox',compact.matches?'127 51 426 429':'0 0 680 539');}
  compact.addEventListener('change',viewBox);viewBox();

  const margin=64, step=Math.max(39, Math.floor(463/summary.partners.length));
  const matWidth=margin+summary.partners.length*step+16;
  const y=(i)=>46+i*27+(i>2?6:0)+(i>4?6:0)+(i>7?6:0);
  const X=(j)=>margin+j*step+step/2;
  const matrixRows=tasks.map((t,i)=>'<g class="matrix-row"'+att(t)+'><line x1="0" x2="'+(matWidth-12)+'" y1="'+(y(i)+14)+'" y2="'+(y(i)+14)+'"/>'+
    '<text x="3" y="'+(y(i)+4)+'" fill="'+gMap[t.topology].color+'" data-scope="'+t.id+'" role="button" tabindex="0">'+t.id+'</text>'+
    summary.partners.map((p,j)=>'<g class="partner-cell" data-partner="'+p+'" data-ti="'+i+'" data-pi="'+j+'"'+att(t)+' display="none" role="button" tabindex="-1">'+
      '<rect class="dot-hit" width="'+(step-1)+'" height="26" x="'+(X(j)-step/2+.5)+'" y="'+(y(i)-13)+'"/>'+
      '<circle class="partner-dot" cx="'+X(j)+'" cy="'+y(i)+'" r="0" fill="'+gMap[t.topology].color+'"/></g>').join('')+'</g>').join('');
  function rCount(n){return Math.sqrt(n/maxBubble)*11.6;}
  d.innerHTML='<header><h3>Human partner coverage</h3><p>Bubble area is proportional to each partner’s recorded episode count.</p></header>'+
    '<div class="matrix-scroll" tabindex="0" aria-label="Scrollable partner coverage by task"><svg id="partner-chart" viewBox="0 0 '+matWidth+' '+(y(tasks.length-1)+18)+
    '" role="group" aria-label="Audited episode counts by task and anonymous human partner">'+summary.partners.map((p,j)=>'<text class="participant-id" x="'+X(j)+
      '" y="16" text-anchor="middle">'+p+'</text>').join('')+matrixRows+
    '</svg></div><div class="matrix-legend"><span>Episodes</span>'+[25,75,150].filter(a=>a<=maxBubble||a===25).map(n=>
      '<span><i style="width:'+decimal(rCount(n)*2)+'px;height:'+decimal(rCount(n)*2)+'px"></i>'+n+'</span>').join('')+'</div>'+
    '<div class="chart-inspector" id="coverage-detail" aria-live="polite"></div>';
  const pCells=$$('.partner-cell',d), scopedNodes=$$('[data-task-id]',root);
  const bubbleMarks=pCells.map(node=>({node,dot:$('circle',node),i:+node.dataset.ti,j:+node.dataset.pi,actual:0,visual:0}));
  const radialMarks=[...ranges.taskAngles.values()].map(a=>({...a,mark:$('[data-fill-task="'+a.t.id+'"]',r),fraction:0}));
  const subNodes=$$('.subsector',r), modeNodes=$$('.mode-sector',r);
  const tip=document.createElement('div');tip.className='chart-tooltip';tip.hidden=true;tip.role='tooltip';document.body.append(tip);
  function contentFor(h){
    const snap=snapshot();
    if(h.ty==='task')return [h.label,en(snap.taskCounts[h.t.id])+' / '+fmt(h.t.planned)+' planned · '+fmt(snap.taskMotion[h.t.id])+' with robot-frame motion'];
    if(h.ty==='sub'){
      if(h.s.status==='zero_verified_legacy_protocol_matches')return [h.label,fmt(snap.subCounts[h.s.key])+' legacy-coded; 0 verified protocol matches in the audit'];
      if(h.s.status==='matching_count_not_established')return [h.label,fmt(snap.subCounts[h.s.key])+' legacy-coded; verified count not established'];
      return [h.label,en(snap.subCounts[h.s.key])+' under this protocol code by the selected date'];
    }
    if(h.ty==='unresolved')return [h.label,'No resolved fine-grained coverage for this protocol'];
    if(h.ty==='mode'){
      const n=snap.modes[h.m.key]||0;
      return [h.label,en(n)+(n?' · first captured '+readableDate(h.m.first):' · not yet recorded by this date')];
    }
    return [];
  }
  function hideTip(){tip.hidden=true;}
  function displayTip(content,x,y){
    if(!content?.length)return;
    tip.innerHTML='<strong>'+esc(content[0])+'</strong><span>'+esc(content[1])+'</span>';tip.hidden=false;
    tip.style.left=Math.min(innerWidth-tip.offsetWidth-12, Math.max(12,x+14))+'px';
    tip.style.top=(y+tip.offsetHeight+22>innerHeight?Math.max(10,y-tip.offsetHeight-12):y+13)+'px';
  }
  function setupTips(){
    const hit=(node)=>{
      const el=node.closest('[data-hit],.partner-cell,.ring-caption');
      if(!el)return null;
      if(el.dataset.hit)return contentFor(nodeTable[el.dataset.hit]);
      if(el.classList.contains('ring-caption'))return contentFor(nodeTable[el.dataset.scope]);
      return [el.dataset.partner+' · '+el.dataset.taskId,en(snapshot().partners[+el.dataset.ti][+el.dataset.pi])+' by '+readableDate(snapshot().date)];
    };
    for(const host of [r,d]){
      host.addEventListener('pointermove',e=>{const result=hit(e.target);result?displayTip(result,e.clientX,e.clientY):hideTip();});
      host.addEventListener('pointerleave',hideTip);
      host.addEventListener('focusin',e=>{const c=hit(e.target);if(c){const q=e.target.getBoundingClientRect();displayTip(c,q.left+q.width/2,q.top+q.height/2);}});
      host.addEventListener('focusout',hideTip);
    }
    addEventListener('scroll',hideTip,{passive:true});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')hideTip();});
  }
  setupTips();

  function paintInspector(){
    const box=$('#coverage-detail',d),snap=snapshot(),t=tMap[state.scope],g=gMap[state.scope];
    if(!t&&!g){
      box.innerHTML='<div class="detail-heading"><h4>Fine-grained behavior</h4><strong>'+snap.totals.modeCoverage+' / '+totalModes(summary)+'</strong></div>'+
        '<p>Recorded modes by '+esc(date(snap.date))+'. Select a task, protocol or partner to inspect counts and first capture dates.</p>';
      return;
    }
    if(g){
      const gt=tasks.filter(t=>t.topology===g.id),sums=gt.reduce((a,t)=>a+snap.taskCounts[t.id],0);
      box.innerHTML='<div class="detail-heading"><h4>'+esc(g.name)+'</h4><strong>'+fmt(sums)+'</strong></div><p>Recorded across '+gt.length+' tasks by '+esc(date(snap.date))+
        '.</p><div class="inspector-tasks">'+gt.map(t=>'<button type="button" data-scope="'+t.id+'">'+t.id+' · '+esc(t.name)+'</button>').join('')+'</div>'+
        '<button type="button" class="text-button atlas-crosslink" data-open-atlas>Explore this topology in the Atlas</button>';
      return;
    }
    const ss= t.subtasks.find(b=>b.key===state.sub);
    const n=snap.taskCounts[t.id], partnerIndex=summary.partners.indexOf(state.partner);
    const partnerCount=partnerIndex>=0?snap.partners[tasks.indexOf(t)][partnerIndex]:null;
    const safeFocus=box.contains(document.activeElement)?document.activeElement?.dataset?.detailSub:null;
    box.innerHTML='<div class="detail-heading"><h4>'+esc(t.id+' · '+t.name)+'</h4><strong>'+fmt(n)+' / '+fmt(t.planned)+'</strong></div>'+
      (partnerCount!==null?'<p><strong>'+esc(state.partner)+'</strong> · '+en(partnerCount)+' in this task by '+date(snap.date)+'.</p>':'')+
      '<div class="protocol-index" role="group" aria-label="Inspect a protocol">'+t.subtasks.map(s=>
        '<button type="button" data-detail-sub="'+esc(s.key)+'" aria-pressed="'+(s===ss)+'">'+esc(s.name)+' <span>'+fmt(snap.subCounts[s.key])+'</span></button>').join('')+'</div>'+
      (ss?paintModes(ss,snap):'<p>Counts show recorded protocol codes. Select a protocol for its observed conditions.</p>')+
      '<button type="button" class="text-button atlas-crosslink" data-open-atlas>Explore '+esc(t.id)+' in the Atlas</button>';
    if(safeFocus)$$('[data-detail-sub]',box).find(b=>b.dataset.detailSub===safeFocus)?.focus({preventScroll:true});
  }
  function paintModes(s,snap){
    if(s.status==='zero_verified_legacy_protocol_matches'||s.status==='matching_count_not_established'){
      const copy=s.status==='zero_verified_legacy_protocol_matches'?'No verified two-cup matches in this audit. Legacy B-coded episodes are kept in the task count.':
        'An observed double-contest example is available in the Atlas. The matching count among legacy B codes is not established.';
      return '<p>'+copy+'</p>';
    }
    const by=s.modes.reduce((n,m)=>n+(snap.modes[m.key]||0),0), unassigned=snap.subCounts[s.key]-by;
    return '<ul class="mode-list">'+s.modes.map(m=>{
      const n=snap.modes[m.key]||0;
      return '<li class="'+(m.key===state.mode?'current-mode':'')+'"><b>'+esc(m.name)+'</b><span>'+fmt(n)+'</span><small>'+
      (n?'First '+esc(date(m.first)):'Not yet recorded')+'</small></li>';
    }).join('')+'</ul>'+(unassigned>0?'<p>'+fmt(unassigned)+' coded recordings without a resolved mode.</p>':'');
  }
  const historyPlot=$('.history-view',h);
  function showHistory(){
    const selected=snapshot(), scopedTasks=state.scope?tasks.filter(visible):tasks;
    const xs=days.map(d=>Date.parse(d.date+'T00:00:00Z'));
    const base=xs[0], nDays=xs.at(-1)-base||1;
    const a=compact.matches?510:902, b=compact.matches?205:216, left=43, right=23,top=16,floor=b-53;
    const x=(i)=>left+((xs[i]-base)/nDays)*(a-left-right);
    const metric=(d)=>state.scope?
      scopedTasks.reduce((v,t)=>v+(state.tab==='daily'?d.addedByTask[t.id]:d.taskCounts[t.id]),0):
      state.tab==='daily'?d.added:d.totals.recorded;
    const values=days.map(metric), max=Math.max(4,...values);
    const powers=10**Math.floor(Math.log10(max));
    const gridTick=Math.ceil(max/(3*powers/5))*(powers/5);
    const cap=gridTick*3;
    const Y=(n)=>floor-Math.min(1,n/cap)*(floor-top);
    const sCol=tMap[state.scope]?gMap[tMap[state.scope].topology].color:gMap[state.scope]?.color||'#169fbe';
    let path='M'+x(0)+' '+Y(0)+'V'+Y(values[0]);
    for(let i=1;i<days.length;i++)path+='H'+x(i)+'V'+Y(values[i]);
    const view=state.tab==='daily'
      ?values.map((val,i)=>'<rect x="'+(x(i)-4)+'" y="'+Y(val)+'" width="8" height="'+(floor-Y(val))+'" fill="'+sCol+'" opacity="'+(i<=state.i?'.95':'.23')+'"/>').join('')
      :'<path class="history-future" d="'+path+'" fill="none" stroke="'+sCol+'"/>'+
      '<path d="'+path+'V'+floor+'H'+x(0)+'Z" fill="'+tint(sCol,.84)+'" clip-path="url(#history-past)"/>'+
      '<path d="'+path+'" fill="none" stroke="'+sCol+'" stroke-width="2.1" clip-path="url(#history-past)"/>';
    historyPlot.innerHTML='<svg viewBox="0 0 '+a+' '+b+'" role="group" aria-label="'+(state.tab==='daily'?'Daily counts':'Cumulative count')+
      ' at each audited recording date"><defs><clipPath id="history-past"><rect x="0" y="0" width="'+(x(state.i)+.12)+'" height="'+b+'"/></clipPath></defs>'+
      [0,1,2,3].map(i=>'<line class="history-gridline" x1="'+left+'" x2="'+(a-right)+'" y1="'+Y(i*gridTick)+'" y2="'+Y(i*gridTick)+'"/><text x="'+(left-7)+'" y="'+(Y(i*gridTick)+4)+
        '" class="history-axis" text-anchor="end">'+fmt(Math.round(i*gridTick))+'</text>').join('')+view+
      '<line class="history-current" x1="'+x(state.i)+'" x2="'+x(state.i)+'" y1="'+top+'" y2="'+floor+'"/>'+
      days.map((day,i)=>{
        const crowded=i>0&&x(i)-x(i-1)<52;
        const name=date(day.date);
        const tip=readableDate(day.date)+' · '+en(values[i])+(state.tab==='daily'?' added':' cumulative');
        return '<g class="history-dot" data-history-day="'+i+'" tabindex="0" role="button" aria-label="'+esc(tip)+'"><title>'+esc(tip)+'</title>'+
          '<circle cx="'+x(i)+'" cy="'+Y(values[i])+'" r="13" fill="transparent"/><circle cx="'+x(i)+'" cy="'+Y(values[i])+'" r="'+(i===state.i?5.8:3.5)+'" fill="'+sCol+
          '" opacity="'+(i<=state.i?'1':'.32')+'" class="history-mark"/><text x="'+x(i)+'" y="'+(b-(crowded?12:30))+'" class="history-axis" text-anchor="middle">'+esc(name)+'</text></g>';
      }).join('')+'</svg>';
    const add=state.scope?scopedTasks.reduce((n,t)=>n+selected.addedByTask[t.id],0):selected.added;
    const seconds=state.scope?scopedTasks.reduce((n,t)=>n+selected.taskSeconds[t.id],0):selected.totals.seconds;
    $('.history-summary',h).innerHTML='<span>'+esc(tMap[state.scope]?.name||gMap[state.scope]?.name||'All formal recordings')+'</span>'+
      '<strong>'+fmt(state.tab==='daily'?add:values[state.i])+'</strong><p>'+(state.tab==='daily'?'Added on this date':'Cumulative episodes')+
      '</p><p class="history-context">+'+fmt(add)+' on '+esc(date(selected.date))+'<br>'+hour(seconds)+' h cumulative</p>';
    historyPlot.dataset.width=a;
    historyPlot.dataset.xs=JSON.stringify(days.map((_,i)=>x(i)));
  }
  compact.addEventListener('change',showHistory);
  let dragging=false,downIndex=-1;
  function pointerDay(e){
    const plot=$('svg',historyPlot),rect=plot.getBoundingClientRect(),x=(e.clientX-rect.left)/Math.max(1,rect.width)*Number(historyPlot.dataset.width);
    return JSON.parse(historyPlot.dataset.xs).reduce((best,xi,i,arr)=>Math.abs(xi-x)<Math.abs(arr[best]-x)?i:best,0);
  }
  historyPlot.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    const i=pointerDay(e), hit=e.target.closest('[data-history-day]');
    if(hit){halt();selectDay(+hit.dataset.historyDay);return;}
    if(e.pointerType==='touch')return;
    dragging=true;downIndex=i;historyPlot.setPointerCapture(e.pointerId);halt();selectDay(i);
  });
  historyPlot.addEventListener('pointermove',e=>{
    const i=pointerDay(e);
    if(dragging){if(i!==downIndex){selectDay(i);downIndex=i;}}
    else{
      const g=e.target.closest('[data-history-day]');
      if(g)displayTip([readableDate(days[+g.dataset.historyDay].date),g.getAttribute('aria-label').split(' · ')[1]],e.clientX,e.clientY);else hideTip();
    }
  });
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])historyPlot.addEventListener(ev,()=>{dragging=false;});
  historyPlot.addEventListener('pointerleave',hideTip);

  const ease=(p)=>1-(1-p)**3;
  function animate(s,kind='normal'){
    cancelAnimationFrame(lastFrame);
    const reduced=motion.matches, intro=kind==='intro'&&!reduced, duration=reduced||kind==='instant'?0:intro?1280:440;
    const a=performance.now();
    const r0=radialMarks.map(m=>intro?0:m.fraction);
    const rn=radialMarks.map(m=>Math.min(1,s.taskCounts[m.t.id]/m.t.planned));
    const b0=bubbleMarks.map(m=>intro?0:m.visual);
    const bn=bubbleMarks.map(m=>s.partners[m.i][m.j]);
    for(let k=0;k<bubbleMarks.length;k++){
      const m=bubbleMarks[k],n=bn[k];m.actual=n;
      if(n||b0[k])m.node.removeAttribute('display');
      m.node.setAttribute('tabindex',n?'0':'-1');
      m.node.setAttribute('aria-label',m.node.dataset.partner+' '+m.node.dataset.taskId+', '+en(n));
    }
    function frame(now){
      const base=duration===0?1:Math.min(1,(now-a)/duration);
      radialMarks.forEach((m,i)=>{
        const p=intro?ease(Math.max(0,(base-.17)/.83)):ease(base);
        const n=r0[i]+(rn[i]-r0[i])*p;
        m.fraction=n;
        const rr=outer-(outer-inner)*(intro?rn[i]:n);
        const high=intro?rr+(outer-rr)*p:outer;
        m.mark.setAttribute('d',sector(rr,high,m.a,m.b));
        m.mark.dataset.ratio=decimal(n,7);
      });
      bubbleMarks.forEach((m,i)=>{
        const delay=intro?.54+.24*((m.i+m.j)%9)/9:0;
        const p=ease(Math.max(0,(base-delay)/(1-delay)));
        const n=b0[i]+(bn[i]-b0[i])*p;
        m.visual=n;
        m.dot.setAttribute('r',decimal(rCount(n),4));
        if(base===1&&!bn[i])m.node.setAttribute('display','none');
      });
      if(base<1)lastFrame=requestAnimationFrame(frame);
      else root.dataset.animating='false';
    }
    root.dataset.animating=String(Boolean(duration));
    frame(a);
  }
  function scopeFocus(){
    scopedNodes.forEach(el=>el.classList.toggle('deemphasized',!visible(tMap[el.dataset.taskId])));
    $$('[data-scope]',root).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scope===state.scope)));
    $('#partners-task',root).value=tMap[state.scope]?state.scope:'';
    $('#clear-scope',root).hidden=!state.scope;
    root.dataset.scope=state.scope;
  }
  function selectScope(id,opts={}){
    state.scope=id||'';state.sub=opts.sub||'';state.mode=opts.mode||'';state.partner=opts.partner||'';
    scopeFocus();paintInspector();showHistory();hideTip();
    if(state.scope)openAtlas({task:tMap[state.scope]?.id,topology:gMap[state.scope]?.id,subtask:state.sub?state.sub.split('/')[1]:undefined});
  }
  function selectDay(i,kind='normal'){
    if(!Number.isFinite(i))return;
    state.i=Math.min(days.length-1, Math.max(0,i));hideTip();
    const s=snapshot();
    root.dataset.date=s.date;
    root.dataset.recorded=s.totals.recorded;
    root.dataset.motion=s.totals.motion;
    root.dataset.modeCount=s.totals.modeCoverage;
    const o=$('#date-picker',root);o.value=state.i;o.setAttribute('aria-valuetext',readableDate(s.date));
    $('#growth-date',root).value=readableDate(s.date);
    $('[data-metric="recorded"]',root).value=fmt(s.totals.recorded);
    $('[data-metric="motion"]',root).value=fmt(s.totals.motion);
    $('[data-metric="hours"]',root).value=hour(s.totals.seconds);
    $('.ring-total',r).textContent=fmt(s.totals.recorded);
    const represented=tasks.filter(t=>s.taskCounts[t.id]>0).length;
    $('#coverage-denominator',root).textContent=fmt(s.totals.classified)+' classified · '+represented+' of '+tasks.length+' tasks represented · '+fmt(s.totals.pending)+' pending task assignment.';
    for(const t of tasks){
      const number=fmt(s.taskCounts[t.id])+' / '+fmt(t.planned);
      $('[data-number="'+t.id+'"]',r).textContent=number;
      $('[data-mobile-number="'+t.id+'"]',r).textContent=number;
      nodeTable[t.id]&&$('[data-hit="'+t.id+'"]',r).setAttribute('aria-label',contentFor(nodeTable[t.id]).join('. '));
    }
    subNodes.forEach(node=>{
      const m=nodeTable[node.dataset.hit];
      node.classList.toggle('not-recorded',!s.subCounts[m.s.key]);
      node.setAttribute('aria-label',contentFor(m).join('. '));
    });
    modeNodes.forEach(node=>{
      const m=nodeTable[node.dataset.hit];
      node.classList.toggle('has-mode',!!s.modes[node.dataset.mode]);
      node.setAttribute('aria-label',contentFor(m).join('. '));
    });
    animate(s,kind);scopeFocus();paintInspector();showHistory();
  }
  const play=$('#growth-play',root);
  function halt(){
    clearTimeout(clock);state.playing=false;
    $('span',play).textContent=state.i===days.length-1?'Replay dataset growth':'Play dataset growth';
    play.classList.remove('playing');
  }
  function run(){
    if(state.playing){halt();return;}
    if(state.i===days.length-1)selectDay(0);
    state.playing=true;play.classList.add('playing');$('span',play).textContent='Pause growth';
    const next=()=>{
      if(!state.playing)return;
      selectDay(state.i+1);
      if(state.i>=days.length-1)halt();
      else clock=setTimeout(next,1120);
    };
    clock=setTimeout(next,1120);
  }
  play.addEventListener('click',run);
  $('#growth-latest',root).addEventListener('click',()=>{halt();selectDay(days.length-1);halt();});
  $('#date-picker',root).addEventListener('input',e=>{halt();selectDay(+e.target.value);halt();});
  $('#partners-task',root).addEventListener('change',e=>selectScope(e.target.value));
  $('#clear-scope',root).addEventListener('click',()=>selectScope(''));
  root.addEventListener('click',e=>{
    const el=e.target.closest('[data-scope],[data-hit],[data-detail-sub],.partner-cell,[data-open-atlas],[data-view],[data-history-day]');
    if(!el)return;
    if(el.hasAttribute('data-open-atlas')){
      openAtlas({task:tMap[state.scope]?.id,topology:gMap[state.scope]?.id,subtask:state.sub?state.sub.split('/')[1]:undefined,jump:true});return;
    }
    if(el.dataset.scope){selectScope(el.dataset.scope===state.scope?'':el.dataset.scope);return;}
    if(el.dataset.hit){const n=nodeTable[el.dataset.hit];selectScope(n.t.id,{sub:n.s?.key,mode:n.m?.key});return;}
    if(el.dataset.detailSub){selectScope(state.scope,{sub:el.dataset.detailSub});return;}
    if(el.dataset.partner){selectScope(el.dataset.taskId,{partner:el.dataset.partner});return;}
    if(el.dataset.view){state.tab=el.dataset.view;$$('[data-view]',root).forEach(b=>b.setAttribute('aria-pressed',String(b===el)));showHistory();return;}
    if(el.dataset.historyDay){halt();selectDay(+el.dataset.historyDay);halt();}
  });
  root.addEventListener('keydown',e=>{
    if(!['Enter',' '].includes(e.key)||e.target.namespaceURI!=='http://www.w3.org/2000/svg'||e.target.getAttribute('role')!=='button')return;
    e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.playing)halt();});
  const reveal=new IntersectionObserver(entries=>{
    if(entries[0].intersectionRatio>.17&&!revealDone){
      revealDone=true;root.classList.add('revealed');if(state.i===days.length-1&&!state.playing)selectDay(state.i,'intro');
      reveal.disconnect();
    }
  },{threshold:[.18]});
  reveal.observe(r);
  selectDay(state.i,'instant');halt();
  // The first entrance uses the explicit "Play dataset growth" label; Replay is shown on completion.
  $('span',play).textContent='Play dataset growth';
  root.dataset.ready='true';
}
