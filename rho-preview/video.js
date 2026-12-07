import {$,$$,esc,time,shortTime,motion} from './ui.js';
const offPause=new WeakSet();
function pause(v){if(!v||v.paused)return;offPause.add(v);v.pause();}
const watch=new IntersectionObserver(entries=>entries.forEach(({target,intersectionRatio})=>{
  if(intersectionRatio<.14)pause(target);
}),{threshold:[0,.14]});
export function register(video){
  if(!video || video.dataset.managed)return;
  video.dataset.managed='yes';
  if(!video.getAttribute('src'))video.controls=false;
  video.addEventListener('play',()=>{
    $$('video').forEach(other=>{if(other!==video)pause(other);});
    const frame=video.closest('.media-frame');
    if(frame){frame.classList.add('started');frame.querySelector('.video-trigger')?.setAttribute('hidden','');}
  });
  video.addEventListener('error',()=>{
    if(!video.getAttribute('src'))return;
    const frame=video.closest('.media-frame');
    if(frame&&!frame.querySelector('.media-error')){
      const label=document.createElement('p');label.className='media-error';label.role='status';
      label.textContent='This clip could not be played.';frame.append(label);
    }
  });
  watch.observe(video);
}
export function prime(video){
  if(video && !video.getAttribute('src') && video.dataset.src){
    video.preload='metadata';video.controls=true;video.src=video.dataset.src;video.load();
  }
}
export async function seek(video,where,play=false){
  if(!video)return;prime(video);
  const run=()=>{const to=Math.min(where,Math.max((video.duration||Infinity)-.045,0));
    if(Number.isFinite(to))video.currentTime=to;
    video.closest('.media-frame')?.querySelector('.video-trigger')?.setAttribute('hidden','');
  };
  if(video.readyState>0)run();else{
    if(video._pendingSeek)video.removeEventListener('loadedmetadata',video._pendingSeek);
    video._pendingSeek=run;video.addEventListener('loadedmetadata',run,{once:true});
  }
  if(play)await video.play().catch(()=>{});
}
export function release(video){
  if(!video)return;watch.unobserve(video);pause(video);
  if(video.getAttribute('src')){video.removeAttribute('src');video.load();}
}
export function initVideo(){
  $$('video').forEach(register);
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-play]');if(!b)return;
    const v=document.getElementById(b.dataset.play);prime(v);v?.play().catch(()=>{});
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)$$('video').forEach(pause);});
}
export function autoplayScene(video){
  let inView=false,held=false;
  let auto=false;
  function playIfAllowed(){
    if(inView&&!held&&!video.ended&&!document.hidden&&!motion.matches&&!navigator.connection?.saveData){
      if(!$$('video').some(v=>v!==video&&!v.paused)){
        auto=true;video.muted=true;prime(video);
        video.play().catch(()=>{auto=false;});
      }
    }
  }
  video.addEventListener('pause',()=>{
    if(offPause.delete(video))return;
    if(!video.ended)held=true;
  });
  const io=new IntersectionObserver(entries=>{
    const v=entries.at(-1).intersectionRatio;
    if(v<.16){inView=false;pause(video);}
    if(v>.43&&!inView){inView=true;playIfAllowed();}
  },{threshold:[0,.16,.44]});
  io.observe(video);
  motion.addEventListener('change',()=>{if(motion.matches&&auto)pause(video);});
}
export function bindTimeline(root,video,data,onUpdate){
  const lifecycle=new AbortController(), opts={signal:lifecycle.signal};
  const track=$('.timeline-track',root),chapters=$('.timeline-chapters',root),clock=$('.play-time',root);
  const description=data.events.map((event,i)=>'<button type="button" class="chapter" data-jump="'+i+'" aria-pressed="false" title="'+esc(event.description)+'"><span>'+esc(shortTime(event.time))+'</span><b>'+esc(event.title)+'</b></button>').join('');
  chapters.innerHTML=description;
  track.innerHTML='<div class="timeline-line"><i></i>'+data.events.map((event,i)=>'<span data-dot="'+i+'" style="--pos:'+100*event.time/data.duration+'%" aria-hidden="true"></span>').join('')+
    '</div><input type="range" min="0" max="'+data.duration+'" value="0" step="0.01" aria-label="Seek video time">';
  const range=$('input',track),dots=$$('[data-dot]',track), buttons=$$('[data-jump]',chapters);
  let last=-1;
  function update(t){
    const current=data.events.findLastIndex(e=>e.time<=t+.031);
    range.value=t;range.setAttribute('aria-valuetext',time(t));
    track.style.setProperty('--progress',Math.min(100,100*t/data.duration)+'%');
    if(clock)clock.value=time(t)+' / '+time(data.duration);
    if(last!==current){
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===current));
      dots.forEach((b,i)=>b.classList.toggle('active',i===current));
      last=current;
    }
    onUpdate?.(data.events[Math.max(0,current)],current,t);
  }
  chapters.addEventListener('click',e=>{
    const i=e.target.closest('[data-jump]')?.dataset.jump;
    if(i===undefined)return;
    const t=data.events[i].time;
    update(t);seek(video,t);
  },opts);
  range.addEventListener('input',()=>{const t=+range.value;update(t);seek(video,t);},opts);
  for(const ev of ['timeupdate','seeking','seeked','ended'])video.addEventListener(ev,()=>update(video.currentTime),opts);
  update(0);
  return ()=>lifecycle.abort();
}
