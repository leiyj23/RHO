import {$,$$,esc,shortTime,motion,iconPlay} from './ui.js';
import {register,release,seek} from './video.js';

export function createDynamics(root,types,demos,selectClip){
  const demoBy=Object.fromEntries(demos.map(d=>[d.id,d]));
  let p=0, raf=0, playing=false,last=0,autoPlayed=false;
  function row(type){
    const one=(i)=>{
      const events=type.concept.filter(e=>e.lane===i);
      return '<div class="timing-lane '+(i?'robot':'human')+'"><span>'+ (i?'Robot':'Human')+'</span>'+
       '<div class="timing-rail" style="--onset:'+(events[0]?.t||0)+'"><i class="timing-base"></i><i class="timing-color"></i>'+
       events.map(e=>'<span class="timing-event" data-t="'+e.t+'" style="--t:'+e.t+'"><i></i><b>'+esc(e.label)+'</b></span>').join('')+'</div></div>';
    };
    return '<article class="timing-row" data-pattern="'+type.id+'"><div class="timing-text"><button type="button" data-dynamics="'+type.id+'" aria-pressed="false">'+esc(type.title)+'</button><p>'+esc(type.definition)+'</p></div>'+
     '<div class="timing-plot">'+one(0)+one(1)+'<div class="timing-cursor" aria-hidden="true"><i></i></div></div></article>';
  }
  root.innerHTML='<div class="dynamics-grid"><div class="timing-compare"><div class="timing-marks"><span>Interaction pattern</span><span>Shared conceptual time</span></div>'+
    types.map(row).join('')+'<div class="timing-controls"><button class="button" type="button" id="concept-play">Replay timing</button>'+
    '<label class="sr-only" for="concept-range">Scrub conceptual interaction time</label><input id="concept-range" type="range" min="0" max="1" step=".002" value="0"></div></div>'+
    '<figure class="dynamics-example" id="dyn-example"></figure></div>';
  const chart=$('.timing-compare',root),slider=$('#concept-range',root), b=$('#concept-play',root), example=$('#dyn-example',root);
  const marks=$$('.timing-event',chart);
  let selected;
  function pick(id){
    const type=types.find(s=>s.id===id);if(!type||selected===type)return;
    release($('video',example));selected=type;
    $$('[data-dynamics]',root).forEach(n=>n.setAttribute('aria-pressed',n.dataset.dynamics===id));
    $$('[data-pattern]',root).forEach(n=>n.classList.toggle('selected',n.dataset.pattern===id));
    const d=demoBy[type.demo];
    if(!d){example.textContent='No reviewed recording is available for this comparison.';return;}
    example.innerHTML='<h3>'+esc(type.example)+'</h3><p class="example-kind">Recorded dataset demonstration</p>'+
      '<div class="media-frame"><video id="dynamics-video" playsinline preload="none" poster="'+esc(d.poster)+'" data-src="'+esc(d.video)+'" aria-label="'+esc(type.example)+'"></video>'+
      '<button type="button" class="video-trigger" data-play="dynamics-video">'+iconPlay()+'<span>Play example</span></button></div>'+
      '<div class="example-seeks" aria-label="Observed events in the clip">'+type.events.map((event,i)=>
        '<button type="button" data-dyn-event="'+i+'" aria-pressed="false"><time>'+esc(shortTime(event.time))+'</time><b>'+esc(event.title)+'</b></button>').join('')+'</div>'+
      '<figcaption>'+esc(type.evidence)+' <button type="button" class="text-button" id="example-atlas">Open in Atlas</button></figcaption>';
    const v=$('video',example);register(v);
    const picks=$$('[data-dyn-event]',example);
    function state(t){const i=type.events.findLastIndex(e=>e.time<=t+.04);picks.forEach((el,j)=>el.setAttribute('aria-pressed',j===i));}
    picks.forEach((el,i)=>el.addEventListener('click',()=>{const t=type.events[i].time;seek(v,t);state(t);}));
    v.addEventListener('timeupdate',()=>state(v.currentTime));
    $('#example-atlas',example).addEventListener('click',()=>selectClip(d.task,d.subtask,d.id));
  }
  function draw(value){
    p=value;slider.value=p;chart.style.setProperty('--point',p.toFixed(4));
    const nearest=marks.filter(m=>Number(m.dataset.t)<=p);
    slider.setAttribute('aria-valuetext',nearest.length+' of '+marks.length+' illustrated events revealed');
    marks.forEach(m=>m.classList.toggle('past',Number(m.dataset.t)<=p+.0002));
    chart.dataset.time=p.toFixed(3);
  }
  function stop(){
    cancelAnimationFrame(raf);playing=false;b.textContent=p===1?'Replay timing':'Play timing';
  }
  function tick(now){
    if(!playing)return;
    draw(Math.min(1,p+(last?(now-last)/4700:0)));last=now;
    if(p>=1)stop();else raf=requestAnimationFrame(tick);
  }
  function play(replay=false){
    if(motion.matches){draw(1);stop();return;}
    if(p===1||replay)draw(0);
    last=0;playing=true;b.textContent='Pause timing';raf=requestAnimationFrame(tick);
  }
  chart.addEventListener('click',e=>{
    const id=e.target.closest('[data-dynamics]')?.dataset.dynamics;if(id)pick(id);
  });
  b.addEventListener('click',()=>{autoPlayed=true;if(playing)stop();else play(p===1);});
  slider.addEventListener('input',()=>{const value=Number(slider.value);autoPlayed=true;stop();draw(value);});
  const io=new IntersectionObserver(entries=>{
    if(entries[0].intersectionRatio>.27&&!autoPlayed){autoPlayed=true;play();}
  },{threshold:[.28]});
  io.observe(chart);
  motion.addEventListener('change',()=>{if(motion.matches){stop();draw(1);}});
  pick(types[0].id);draw(motion.matches?1:0);
}

function armStudy(){
  return '<svg viewBox="0 0 350 204" role="img" aria-label="Schematic of a reaching arm in the robot frame, with an earlier pose and a later pose">'+
    '<g class="motion-reference"><path d="M52 158h272M90 174l39-35h169l-26 35zM111 174l44-35M165 174l38-35M216 174l37-35M105 160h184"/>'+
    '<path d="M155 156h39m-39 0 22 13m-22-13v-35"/><text x="198" y="160">x</text><text x="182" y="178">y</text><text x="147" y="117">z</text></g>'+
    '<g class="pose pose-base"><circle cx="100" cy="37" r="15"/><path d="M100 53l-4 23-7 38m7-38 22-2"/><circle cx="90" cy="113" r="3"/></g>'+
    '<g class="pose pose-early"><path d="M118 74l20 35 32 6"/><circle cx="138" cy="109" r="4"/><circle cx="170" cy="115" r="4"/></g>'+
    '<g class="pose pose-mid"><path d="M118 74l32 24 40 1"/><circle cx="150" cy="98" r="4"/><circle cx="190" cy="99" r="4"/></g>'+
    '<g class="pose pose-reach"><path d="M118 74l45 14 56-10"/><circle cx="118" cy="74" r="4"/><circle cx="163" cy="88" r="4"/><circle cx="219" cy="78" r="4"/></g>'+
    '<path class="motion-trace" d="M170 115Q204 101 219 78"/>'+
    '<path class="robot-sketch" d="M286 157l10-52-18-26-28 11m0 0-9-7m9 7-5 11"/>'+
    '<circle cx="296" cy="105" r="4" class="robot-sketch"/><circle cx="278" cy="79" r="4" class="robot-sketch"/>'+
    '<text x="164" y="195">Robot frame</text></svg>';
}

export function createMethod(root){
  const steps=[
    {name:'Observe',copy:'Read the visual context and current robot state.'},
    {name:'Joint prediction',copy:'Predict human motion and robot actions over a longer horizon.'},
    {name:'Short action prefix',copy:'Execute only the first part of the robot action sequence.'},
    {name:'Observe again',copy:'Use the new observation to make a fresh joint prediction.'}
  ];
  root.innerHTML='<div class="method-display"><figure class="motion-study">'+armStudy()+
    '<figcaption>Articulated motion in the robot frame · Schematic</figcaption></figure>'+
    '<div class="prediction-work"><div class="phase-choices" role="group" aria-label="Model outputs">'+
    '<button type="button" data-phase="training">Training</button><button type="button" data-phase="deployment">Deployment</button></div>'+
    '<div class="method-modalities"><span class="method-out human"><i></i>Human motion</span><span class="method-out world" data-world><i></i>Visual dynamics</span><span class="method-out action"><i></i>Robot actions</span></div>'+
    '<div class="sequence-label"><h3>Receding-horizon prediction</h3><span>Conceptual diagram</span></div>'+
    '<div class="horizon-inner" id="horizon-graphic"></div>'+
    '<div class="horizon-steps" aria-label="Replanning stages">'+steps.map((s,i)=>
    '<button type="button" data-plan="'+i+'" aria-pressed="false">'+esc(s.name)+'</button>').join('')+'</div><p class="horizon-caption" aria-live="polite"></p></div></div>'+
    '<p class="method-end">Architecture details forthcoming.</p>';
  function phase(v){
    $$('[data-phase]',root).forEach(b=>b.setAttribute('aria-pressed',b.dataset.phase===v));
    $('[data-world]',root).hidden=v==='deployment';
  }
  function step(i){
    const s=steps[i],x=i===3?150:40,w=446;
    $$('[data-plan]',root).forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
    $('#horizon-graphic',root).innerHTML='<svg viewBox="0 0 632 111" role="img" aria-label="'+esc(s.copy)+'">'+
      '<path d="M42 83h553" class="horizon-axis"/>'+
      (i>0?'<path class="horizon-human" d="M'+x+' 28h'+w+'"/><path class="horizon-action" d="M'+x+' 56h'+w+'"/>'+
         '<text x="'+(i>2?384:295)+'" y="18" text-anchor="middle">'+(i===3?'Updated prediction':'Prediction horizon')+'</text>':'')+
      (i>1?'<path class="horizon-executed" d="M40 56h105"/><text x="92" y="73" text-anchor="middle">Executed</text>':'')+
      '<path d="M'+x+' 18v67" class="horizon-sample"/><circle cx="'+x+'" cy="83" r="4" class="horizon-point"/>'+
      '<text x="'+x+'" y="105" text-anchor="middle">'+(i===3?'New observation':'Observation')+'</text><text x="600" y="105" text-anchor="end">Time</text></svg>';
    $('.horizon-caption',root).textContent=s.copy;
  }
  root.addEventListener('click',e=>{
    const b=e.target.closest('[data-phase],[data-plan]');if(b)b.dataset.phase?phase(b.dataset.phase):step(+b.dataset.plan);
  });
  phase('deployment');step(2);
}
