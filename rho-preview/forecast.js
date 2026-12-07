import {$,$$,esc} from './ui.js';

const root='./media/wam/';
const playIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l12 7-12 7z"/></svg>';
const pauseIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zm6 0h4v14h-4z"/></svg>';
const resetIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10a8 8 0 1 1 .9 7.1M4 4v6h6"/></svg>';
const angles='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" aria-hidden="true"><path d="m14 7-5 5 5 5"/></svg>';
const cameraIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="14" height="12" rx="2"/><path d="m17 10 4-2v8l-4-2"/></svg>';
const sceneIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" aria-hidden="true"><path d="m12 3 8.5 4.8v8.4L12 21l-8.5-4.8V7.8L12 3Zm0 9v9m0-9 8.5-4.2M12 12 3.5 7.8"/></svg>';
const f=n=>Number(n).toFixed(1);
const cache=new Map();
async function read(u){
  if(!cache.has(u))cache.set(u,fetch(u).then(r=>{if(!r.ok)throw new Error('Could not load '+u);return r.json();}));
  try{return await cache.get(u);}catch(e){cache.delete(u);throw e;}
}
const png=(id)=>root+id+'-pose.webp';
function hostMarkup(label){
  return `<div class="wam-stage" aria-label="${esc(label)}" role="group">
      <div class="wam-fallback"><img hidden alt="Still of a synchronized three-dimensional forecast"><small>Loading robot-frame geometry…</small></div>
      <span class="wam-frame-face" data-face>Right-base frame</span>
      <span class="wam-origin" data-origin>O</span>
      <span class="wam-observation-label">Measured robot pose · human forecast begins at +0.0 s</span>
      <div class="wam-view-controls" aria-label="Camera angle" role="group">
        <button type="button" title="Rotate view left" aria-label="Rotate view left" data-rotate="left">${angles}</button>
        <button type="button" title="Rotate view right" aria-label="Rotate view right" data-rotate="right">${angles}</button>
        <button type="button" title="Reset view" aria-label="Reset view" data-rotate="reset">${resetIcon}</button>
      </div>
    </div>`;
}
function contextMarkup(includeHistory){
  return `<div class="wam-context">
    <div class="wam-context-title"><span>${cameraIcon} Observed context</span><b>Robot-centric RGB</b></div>
    <div class="wam-camera-frame">
      <img width="1280" height="720" decoding="async" alt="Actual ego camera observation">
      <span class="wam-camera-time"></span>
    </div>
    ${includeHistory?'<div class="wam-hist" role="group" aria-label="Four observed model input frames"></div><p class="wam-input-note">Four Ego RGB frames, measured joints, and a fixed cup-handover instruction. The forecast starts at the latest observation.</p>':''}
  </div>`;
}
function stageHeader(comp){
  return `<div class="wam-stage-head">
    <div><span class="wam-stage-name">${sceneIcon} ${comp?'Forecast trajectories':'Robot-frame forecast'}</span></div>
    ${comp?'<label class="wam-check"><input type="checkbox" data-previous checked> Previous forecast</label>':`<div class="wam-view-tabs" aria-label="Forecast view" role="group">
      <button type="button" aria-pressed="true" data-view="joint">Joint</button>
      <button type="button" aria-pressed="false" data-view="human">Human</button>
      <button type="button" aria-pressed="false" data-view="robot">Robot</button>
    </div>`}
  </div>`;
}
function markContext(scope, rec, idx=3, withHist=false){
  const cam=$('.wam-camera-frame img',scope);
  if(cam.getAttribute('src')!==rec.history[idx].src)cam.src=rec.history[idx].src;
  cam.alt=idx===3?'Latest observed Ego ZED left frame at the prediction anchor':'Earlier observed Ego frame, '+f(rec.history[idx].time)+' seconds before prediction';
  $('.wam-camera-time',scope).textContent=idx===3?'Query observation':f(rec.history[idx].time)+' s from query';
  if(withHist){
    const el=$('.wam-hist',scope);
    if(el.dataset.case!==rec.id){
      el.dataset.case=rec.id;
      el.innerHTML=rec.history.map((x,j)=>`<button class="wam-hist-btn" type="button" data-hist="${j}" title="${esc(x.time===0?'Latest observation':f(x.time)+' s from query')}" aria-label="${esc(x.time===0?'Latest observation':f(x.time)+' s from query')}"><img src="${x.src}" alt="" width="320" height="180"><span>${x.time===0?'0.0':f(x.time)}</span></button>`).join('');
    }
    $$('[data-hist]',el).forEach((b,j)=>b.setAttribute('aria-pressed',j===idx));
  }
}
function setupScene(rootEl, catalog, opts={}){
  const host=$('.wam-stage',rootEl),fallback=$('.wam-fallback',host), status=$('small',fallback);
  let current=null, ready=null, view='joint', k=12, prior=null, overlap=0, stage=null;
  function repaint(reset){
    if(!current)return;
    if(stage){
      if(reset){
        stage.load(current.data,prior,overlap,k);host.dataset.motion=current.id;
        host.dataset.overlap=String(prior?overlap:0);
      } else stage.setFrame(k);
      host.dataset.renderedStep=String(k);
    } else if(host.classList.contains('scene-unavailable')) {
      const still=$('img',fallback);
      still.src=png(current.id);
      still.hidden=false;
    }
  }
  host.addEventListener('click',e=>{
    const b=e.target.closest('[data-rotate]');
    if(!b||!stage)return;
    if(b.dataset.rotate==='reset')stage.reset();
    else stage.spin(b.dataset.rotate==='left'?-.18/.008:.18/.008,0);
  });
  $$('[data-rotate]',host).forEach(x=>x.disabled=true);
  ready=import('./robot_scene.js').then(m=>m.makeStage(host,catalog.scene,opts)).then(m=>{
    stage=m;host.classList.add('scene-ready');$$('[data-rotate]',host).forEach(x=>x.disabled=false);
    repaint(true);
    return true;
  }).catch(e=>{
    status.textContent='WebGL unavailable in this browser. Showing the forecast at +1.2 s.';
    host.classList.add('scene-unavailable');host.dataset.sceneIssue=e.message;repaint(false);
    return false;
  });
  return {
    ready,
    update(id,data,index,past=null,delta=0){current={id,data};k=index;prior=past;overlap=delta;repaint(true);},
    frame(i){k=i;if(stage){stage.setFrame(i);host.dataset.renderedStep=String(i);}},
    mode(m){view=m;host.dataset.mode=m;if(stage)stage.setMode(m);}
  };
}
function playControl(rootEl, onStep, initial=12){
  const range=$('[data-step]',rootEl),button=$('[data-play-forecast]',rootEl),replay=$('[data-replay]',rootEl);
  let k=initial, f0=0, start=0, tick=0, playing=false, prev=-2;
  const name=(j)=>j<0?'Observation':`+${f(j/10)} s · Step ${j+1} / 32`;
  function set(j){
    k=Math.max(-1,Math.min(31,j));range.value=k;
    range.setAttribute('aria-valuetext',name(k));$('[data-step-label]',rootEl).textContent=name(k);
    rootEl.dataset.step=String(k);rootEl.dataset.phase=k<0?'observation':'prediction';
    const phase=$('[data-obs-jump]',rootEl);
    if(phase)phase.setAttribute('aria-pressed',k<0);
    if(k!==prev){prev=k;onStep(k);}
  }
  function go(now){
    if(!playing)return;
    if(!start)start=now;
    const idx=f0+Math.floor((now-start)/100);
    if(idx>=32){set(31);pause();return;}
    set(idx);tick=requestAnimationFrame(go);
  }
  function pause(){
    if(!playing)return;
    cancelAnimationFrame(tick);playing=false;
    button.innerHTML=playIcon+' Play';button.setAttribute('aria-pressed','false');
  }
  function play(restart=false){
    pause();playing=true;button.innerHTML=pauseIcon+' Pause';button.setAttribute('aria-pressed','true');
    f0=restart||k>=31?0:k;start=0;tick=requestAnimationFrame(go);
  }
  button?.addEventListener('click',()=>playing?pause():play());
  replay?.addEventListener('click',()=>play(true));
  range.addEventListener('input',()=>{pause();set(+range.value);});
  $('[data-obs-jump]',rootEl)?.addEventListener('click',()=>{pause();set(-1);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  new IntersectionObserver(es=>{if(!es.at(-1).isIntersecting)pause();},{threshold:.10}).observe(rootEl.querySelector('.wam-stage-grid'));
  return {set,pause,get k(){return k;}};
}
function player(includeObs=true){
 return `<div class="wam-player">
   <div class="wam-player-start"><button class="button wam-play-btn" type="button" data-play-forecast aria-pressed="false">${playIcon} Play</button>
        <button class="wam-replay" type="button" data-replay>${resetIcon} Replay</button></div>
   <div class="wam-scrub">
     <div class="wam-scale"><span>${includeObs?'<button type="button" data-obs-jump aria-pressed="false">Observation</button>':'Query'}</span><span>Forecast · 10 Hz</span><b>+3.1 s</b></div>
     <input data-step type="range" min="-1" value="12" max="31" step="1" aria-label="Forecast time">
   </div>
   <output data-step-label></output>
 </div>`;
}
function legend(compare){
 const styled='<span><i class="wam-key wam-h"></i>Human wrist paths</span><span><i class="wam-key wam-r"></i>Robot gripper paths</span>';
 return '<div class="wam-legend">'+styled+(compare?'<span><i class="wam-key wam-alt"></i>Previous forecast · overlap</span>':'')+'</div>';
}
function labelSelect(label,kind,items){
  return `<label class="wam-label-select">${esc(label)}<select aria-label="${esc(label)}" data-${kind}>`+items.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.title||x.name)+'</option>').join('')+'</select></label>';
}

async function createPrediction(el,catalog){
  const first=catalog.examples[0];
  el.innerHTML=`<div class="wam-exhibit-top">
      ${labelSelect('Example','example',catalog.examples)}
      <span class="wam-source"></span>
    </div>
    <div class="wam-stage-grid">
      ${contextMarkup(true)}
      <div class="wam-forecast-pane">
        ${stageHeader(false)}
        ${hostMarkup('Synchronized forecast of articulated human joints and both robot arms, in the measured robot frame')}
        ${legend(false)}
      </div>
    </div>
    ${player()}
    <div class="wam-forecast-caption"><p data-case-summary></p><p>Raw-motion ρ-WAM. Human upper-body landmarks and planned dual-arm joint actions; no future RGB is shown.</p></div>`;
  const visual=setupScene(el,catalog), play=playControl(el,k=>visual.frame(k)), preview=$('.wam-context',el);
  let caseDef=null,req=0;
  async function update(id){
    const choice=catalog.examples.find(x=>x.id===id);if(!choice)return;const run=++req;
    caseDef=catalog.cases[id];play.pause();
    const context=caseDef;
    el.dataset.case=id;$('.wam-source',el).textContent=context.source;$('[data-case-summary]',el).textContent=choice.detail;
    markContext(preview,context,3,true);
    const d=await read(context.motion);
    if(run!==req)return;
    const k=12;
    visual.update(id,d,k);play.set(k);
  }
  $('[data-example]',el).addEventListener('change',e=>update(e.target.value).catch(()=>{$('.wam-source',el).textContent='That case could not be loaded.';}));
  $('.wam-context',el).addEventListener('click',e=>{
    const b=e.target.closest('[data-hist]');
    if(b&&caseDef)markContext(preview,caseDef,+b.dataset.hist,true);
  });
  $('.wam-view-tabs',el).addEventListener('click',e=>{
    const b=e.target.closest('[data-view]');if(!b)return;
    $$('[data-view]',el).forEach(x=>x.setAttribute('aria-pressed',x===b));visual.mode(b.dataset.view);
  });
  await update(first.id);el.dataset.ready='true';
}

async function createEvolution(el,catalog){
  el.innerHTML=`<div class="wam-exhibit-top">
    ${labelSelect('Observation sequence','sequence',catalog.sequences)}<span class="wam-source"></span>
    </div>
    <div class="wam-evo-anchors">
      <div class="wam-anchor-head"><span>Recorded query time</span><b data-anchor-time></b></div>
      <div class="wam-anchor-track">
        <input type="range" min="0" value="0" max="4" step="1" aria-label="Observation anchor" data-anchor>
      </div>
      <div class="wam-anchor-picks" role="group" aria-label="Recorded observation anchors"></div>
    </div>
    <div class="wam-stage-grid wam-evolve-grid">
      <div class="wam-evo-context">${contextMarkup(false)}
        <div class="wam-anchor-note"><h3 data-anchor-title></h3><p data-anchor-copy></p></div>
      </div>
      <div class="wam-forecast-pane">
        ${stageHeader(true)}
        ${hostMarkup('Current and previous recorded future trajectories, drawn over their shared time interval')}
        ${legend(true)}
      </div>
    </div>
    ${player(false)}
    <div class="wam-forecast-caption"><p data-seq-copy></p><p data-comparison></p></div>`;
  const v=setupScene(el,catalog,{compare:true}), slider=$('[data-anchor]',el), check=$('[data-previous]',el);
  const play=playControl(el,k=>v.frame(k));
  const context=$('.wam-context',el);let idx=0,sequence=catalog.sequences[0],request=0,nowCache,oldCache,offset=0;
  function flag(){
    const overlap=Math.max(0,32-offset);
    $('[data-comparison]',el).textContent=idx>0&&check.checked&&overlap
      ? 'Previous forecast is clipped to the '+f((overlap-1)/10)+' s of overlapping future time. Paths are predictions, not executed motion.'
      : 'Solid paths show the current forecast.';
  }
  async function anchor(at,reset=true){
    const selected=++request;play.pause();
    idx=Math.max(0,Math.min(sequence.anchors.length-1,at));slider.value=idx;check.disabled=idx===0;
    const item=sequence.anchors[idx], now=catalog.cases[item.id];
    const prev=idx?catalog.cases[sequence.anchors[idx-1].id]:null;
    slider.setAttribute('aria-valuetext',f(now.observationTime)+' s: '+item.title);
    $('.wam-anchor-track',el).style.setProperty('--anchor',(100*idx/(sequence.anchors.length-1))+'%');
    el.dataset.anchor=String(idx);
    $$('[data-anchor-pick]',el).forEach((b,i)=>b.setAttribute('aria-pressed',i===idx));
    $('[data-anchor-time]',el).textContent=f(now.observationTime)+' s';
    $('[data-anchor-title]',el).textContent=item.title;$('[data-anchor-copy]',el).textContent=item.body;
    markContext(context,now);
    const [d,p]=await Promise.all([read(now.motion),prev?read(prev.motion):null]);
    if(selected!==request)return;
    nowCache={id:now.id, data:d};oldCache=p;
    offset=prev?Math.round((now.observationTime-prev.observationTime)*catalog.cadenceHz):0;
    const k=reset?12:play.k;
    v.update(now.id,d,k,check.checked?p:null,offset);play.set(k);flag();
  }
  function setSequence(id){
    sequence=catalog.sequences.find(s=>s.id===id)||catalog.sequences[0];
    el.dataset.sequence=sequence.id;
    $('.wam-source',el).textContent=sequence.source;
    // Presentation-only edit for the documented deployment caption; the catalog remains intact.
    $('[data-seq-copy]',el).textContent=sequence.detail.replace(/, not (?:the )?executed robot feedback(?=\.$)/,'');
    slider.max=sequence.anchors.length-1;
    $('.wam-anchor-picks',el).innerHTML=sequence.anchors.map((a,j)=>`<button type="button" data-anchor-pick="${j}" aria-pressed="false">
      <span>${f(catalog.cases[a.id].observationTime)} s</span><b>${esc(a.title)}</b></button>`).join('');
    return anchor(0);
  }
  $('[data-sequence]',el).addEventListener('change',e=>setSequence(e.target.value));
  slider.addEventListener('input',()=>anchor(+slider.value));
  $('.wam-anchor-picks',el).addEventListener('click',e=>{
    const b=e.target.closest('[data-anchor-pick]');if(b)anchor(+b.dataset.anchorPick);
  });
  check.addEventListener('change',()=>{
    if(!nowCache)return;v.update(nowCache.id,nowCache.data,play.k,check.checked?oldCache:null,offset);flag();
  });
  await setSequence(catalog.sequences[0].id);el.dataset.ready='true';
}
export function mountWam(joint,evolve){
  const mount=(el,fn)=>{
    const o=new IntersectionObserver(async es=>{
      if(!es.some(e=>e.isIntersecting))return;
      o.disconnect();
      try{
        const cat=await read('./data/prediction_cases.json');
        if(cat.schema!==1||cat.cadenceHz!==10||cat.stepCount!==32)throw new Error('Unexpected forecast contract');
        await fn(el,cat);
      }catch(error){
        console.error(error);el.innerHTML='<p class="wam-loading" role="status">This local forecast could not be loaded. The rollout and dataset sections are still available.</p>';
      }
    },{rootMargin:'360px 0px'});
    o.observe(el);
  };
  mount(joint,createPrediction);mount(evolve,createEvolution);
}
