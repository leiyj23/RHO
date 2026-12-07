import {createMarquee,ROW_PERIOD} from './hero-marquee.js';

// Retain the original title text run. CSS Custom Highlights are paint-only.
const titleName=document.querySelector('#paper-title .paper-context .hero-compound');
if (titleName?.textContent==='Robot–Human–Object') {
  const initials=[['r',0],['h',6],['o',12]], node=titleName.firstChild;
  if (globalThis.CSS?.highlights&&typeof Highlight==='function') {
    for(const [key,index] of initials) {
      const mark=new Range();
      mark.setStart(node,index);mark.setEnd(node,index+1);
      CSS.highlights.set('hero-title-'+key,new Highlight(mark));
    }
  } else {
    // The same single-letter color in older browsers without Custom Highlights.
    const text=node.data, pieces=[];
    let from=0;
    for(const [key,index] of initials) {
      pieces.push(document.createTextNode(text.slice(from,index)));
      const color=document.createElement('span');
      color.className='hero-name-'+key;color.textContent=text[index];
      pieces.push(color);from=index+1;
    }
    pieces.push(document.createTextNode(text.slice(from)));
    titleName.replaceChildren(...pieces);
  }
}

/* This controller owns only the Hero. The research players are observed,
   never edited. Image decoding and world-space motion share one pause state. */
const stage = document.querySelector('#top .hero-stage[data-row-marquee]');
if (stage) {
  const SCREEN_PX_PER_S=12;
  const plane=stage.querySelector('.hero-plane'),poster=stage.querySelector('.hero-still');
  const toggle=stage.querySelector('.hero-motion-toggle'),label=toggle.querySelector('span');
  const mobile=matchMedia('(max-width: 820px)');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const network=navigator.connection;
  let geometry=null, screenPerWorld=1, exposure=0, phase=0, last=null;
  let media=null,canvas=null,surface=null,drawn=false,failed=false,contextLost=false;
  let userPaused=false,work=0,frameWatch=0,mediaChanged=true,lastMediaFrame=-1;
  let scheduled=false,trying=false;

  const allowed=()=>!failed && !contextLost && !reduce.matches && !network?.saveData &&
    !['slow-2g','2g'].includes(network?.effectiveType);
  const onScreen=()=>!document.hidden && exposure>=.21;
  const shouldPlay=()=>allowed() && onScreen() && !userPaused &&
    !Array.from(document.querySelectorAll('video')).some(v=>v!==media && !v.paused);

  function present() {
    const show=drawn && allowed();
    if (show) stage.dataset.motionReady='true';
    else delete stage.dataset.motionReady;
    toggle.hidden=!show;
  }
  function geometryUpdate(){
    const next=stage.dataset.geometry;
    if (!next) return;
    geometry=JSON.parse(next);
    const h=geometry.heading*Math.PI/180,t=geometry.tilt*Math.PI/180;
    // Norm of the projected +X vector. This converts desired screen speed to
    // world units without introducing any movement along browser screen X.
    screenPerWorld=geometry.scale*Math.hypot(Math.cos(h),Math.sin(h)*Math.cos(t));
    if (drawn&&!work&&surface&&media) paint();
  }
  new MutationObserver(geometryUpdate).observe(stage,{attributes:true,attributeFilter:['data-geometry']});
  geometryUpdate();

  function advance(ts){
    if (last!==null) phase=(phase+Math.max(0,ts-last)*.001*SCREEN_PX_PER_S/screenPerWorld)%ROW_PERIOD;
    last=ts;
  }
  function paint(){
    if (!media || !surface) return;
    try {
      const decoded=Math.floor(media.currentTime*20+1e-5);
      if (surface.draw(media,geometry,phase,mediaChanged||
        (!media.requestVideoFrameCallback&&decoded!==lastMediaFrame))) {
        mediaChanged=false;lastMediaFrame=decoded;
        if (!drawn) {drawn=true;present();}
      }
    } catch (_) { fallback(); }
  }
  function frame(ts){
    work=0;
    if (!media||media.paused||!onScreen()||userPaused||!allowed()) {
      // Preferences may change between frames, before the media-query event.
      // Stop the decoder as well as the world-space animation in that case.
      freeze();present();return;
    }
    advance(ts);
    paint();
    if (!failed) work=requestAnimationFrame(frame);
  }
  function observeVideo(){
    if (!media?.requestVideoFrameCallback || frameWatch || media.paused) return;
    frameWatch=media.requestVideoFrameCallback(()=>{
      frameWatch=0;mediaChanged=true;
      observeVideo();
    });
  }
  function freeze(){
    if (work) cancelAnimationFrame(work);
    work=0;
    last=null; // retain the phase of the last displayed frame
    if (frameWatch) media?.cancelVideoFrameCallback?.(frameWatch);
    frameWatch=0;
    if (media && !media.paused) media.pause();
  }
  function fallback(){
    failed=true;
    freeze();
    drawn=false;
    present();
    if (media) {
      media.removeAttribute('src');media.load();media.remove();
    }
    canvas?.remove();media=null;surface=null;
  }
  function attach(){
    canvas=document.createElement('canvas');
    canvas.className='hero-marquee-surface';
    canvas.setAttribute('aria-hidden','true');
    surface=createMarquee(canvas);
    if (!surface) {fallback();return;}
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault();
      contextLost=true;
      freeze();
      drawn=false;present();
    });
    canvas.addEventListener('webglcontextrestored',()=>{
      contextLost=false;
      surface=createMarquee(canvas);mediaChanged=true;
      if (surface) sync(); else fallback();
    });
    plane.append(canvas);
    const v=document.createElement('video');
    v.className='hero-marquee-media';
    v.defaultMuted=true;v.muted=true;v.loop=true;v.playsInline=true;v.preload='none';
    v.setAttribute('muted','');v.setAttribute('aria-hidden','true');
    v.disablePictureInPicture=true;v.disableRemotePlayback=true;v.tabIndex=-1;
    v.src=mobile.matches?stage.dataset.mosaicMobileSource:stage.dataset.mosaicSource;
    v.addEventListener('playing',()=>{
      if (!shouldPlay()) {freeze();return;}
      if (!work) {last=null;mediaChanged=true;work=requestAnimationFrame(frame);}
      observeVideo();
    });
    v.addEventListener('error',()=>{if (v===media && v.getAttribute('src')) fallback();});
    media=v;plane.append(v);
  }
  function start(){
    scheduled=false;
    if (!shouldPlay()) return;
    if (!media) attach();
    if (!media||trying||!media.paused) return;
    const active=media;
    trying=true;
    active.play().catch(err=>{
      if (media===active && err.name!=='AbortError') fallback();
    }).finally(()=>{
      trying=false;
      if (!shouldPlay()) freeze();
      else if (media===active && active.paused) sync();
    });
  }
  function sync(){
    if (!shouldPlay()) {freeze();present();return;}
    present();
    if (media) {start();return;}
    if (scheduled||!poster.complete) return;
    scheduled=true;
    if ('requestIdleCallback' in window) requestIdleCallback(start,{timeout:720});
    else setTimeout(start,80);
  }
  const visibility=new IntersectionObserver(entries=>{
    exposure=entries.at(-1).intersectionRatio;
    sync();
  },{threshold:[0,.21,.42,.8]});
  visibility.observe(stage);
  poster.addEventListener('load',sync);
  poster.addEventListener('error',sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pagehide',freeze);
  window.addEventListener('pageshow',sync);
  document.addEventListener('play',e=>{
    if (e.target!==media && e.target instanceof HTMLVideoElement) freeze();
  },true);
  document.addEventListener('pause',e=>{
    if (e.target!==media && e.target instanceof HTMLVideoElement && onScreen()) sync();
  },true);
  reduce.addEventListener('change',sync);
  network?.addEventListener?.('change',sync);
  toggle.addEventListener('click',()=>{
    userPaused=!userPaused;
    toggle.dataset.paused=String(userPaused);
    label.textContent=userPaused?'Resume motion':'Pause motion';
    sync();
  });
}
