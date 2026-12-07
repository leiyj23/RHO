import {$,$$,esc,jump,guarded} from './ui.js';
import {bindTimeline,initVideo,autoplayScene} from './video.js';
import {createAtlas} from './atlas.js';
import {createCharts} from './charts.js';
import {createDynamics} from './concepts.js';
import {mountWam} from './forecast.js';
import {policy,fancy,teaser,dynamics} from './scenes.js';

const bar=$('#sitebar'), nav=$('#chapter-nav'), toggle=$('.nav-toggle');
function closeNav(){nav.classList.remove('open');toggle.setAttribute('aria-expanded','false');}
toggle.addEventListener('click',()=>{
  if(nav.classList.toggle('open'))toggle.setAttribute('aria-expanded','true'); else closeNav();
});
nav.addEventListener('click',e=>{if(e.target.closest('a'))closeNav();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeNav();});
const sections=$$('main > section, main > .dataset-boundary');
let running=false;
function readScroll(){
  running=false;
  const p=Math.max(0,Math.min(1, scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight)));
  bar.classList.toggle('compact',scrollY>110);bar.style.setProperty('--read',p);
  const where=sections.findLast(s=>s.getBoundingClientRect().top<Math.min(265,innerHeight*.38))?.id||'top';
  const chapter=({evolution:'prediction',method:'prediction',perspectives:'interact'})[where]||where;
  $$('a',nav).forEach(a=>{
    if(a.hash==='#'+chapter)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
  });
}
const scrollWork=()=>{if(!running){running=true;requestAnimationFrame(readScroll);}};
addEventListener('scroll',scrollWork,{passive:true});addEventListener('resize',scrollWork);
new ResizeObserver(scrollWork).observe($('main'));readScroll();
initVideo();
const policyVideo=$('#policy-video');
let unbindPolicy;
function selectPolicy(clip){
  const unchanged=policyVideo.dataset.src===clip.video;
  unbindPolicy?.();
  if(!unchanged){
    policyVideo.pause();policyVideo.removeAttribute('src');policyVideo.controls=false;policyVideo.load();
    policyVideo.dataset.src=clip.video;policyVideo.poster=clip.poster;
    const frame=policyVideo.closest('.media-frame');frame.classList.remove('started');
    frame.querySelector('.video-trigger').removeAttribute('hidden');frame.querySelector('.media-error')?.remove();
  }
  $('#policy-caption').textContent=clip.caption||'Real-world autonomous policy rollout';
  $('#policy-kind').textContent=clip.task+' · Preliminary qualitative evidence';
  unbindPolicy=bindTimeline($('[data-timeline="policy"]'),policyVideo,clip,(e,i,t)=>{
    const out=$('#policy-event-copy');
    const copy=t<clip.events[0].time-.031?'Select an event to inspect the recorded handover.':e.description;
    if(out.textContent!==copy)out.textContent=copy;
  });
}
get('policy_rollouts').then(m=>{
  const all=m.rollouts;selectPolicy(all.find(x=>x.id===m.default)||all[0]);
  if(all.length>1){
    const p=$('#policy-picker');p.hidden=false;
    p.innerHTML='<label>Autonomous rollout <select aria-label="Autonomous rollout">'+all.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('')+'</select></label>';
    const el=$('select',p);el.value=m.default;el.addEventListener('change',()=>selectPolicy(all.find(x=>x.id===el.value)));
  }
}).catch(()=>selectPolicy({...policy[0],task:'Cup handover',caption:'Representative autonomous rollout of ρ-WAM.'}));
const film=$('#fancy-video');
bindTimeline($('[data-timeline="fancy"]'),film,fancy,e=>{
  const out=$('#film-chapter-copy');if(out.textContent!==e.description)out.textContent=e.description;
});
autoplayScene(film);

const figure=$('.overview-study');
function inspectFigure(k){
  const z=teaser[k];if(!z)return;
  $('#teaser-art').dataset.active=k;
  $$('[data-teaser]',figure).forEach(b=>b.setAttribute('aria-pressed',b.dataset.teaser===k));
  const dest={model:['#prediction','See the actual forecasts'],question:['#adaptation','See the real-world rollout'],data:['#atlas','Open the Interaction Atlas']}[k];
  $('#teaser-explain').innerHTML='<h3>'+esc(z.title)+'</h3><p>'+esc(z.copy)+'</p><a href="'+dest[0]+'">'+esc(dest[1])+'</a>';
}
figure.addEventListener('click',e=>{const key=e.target.closest('[data-teaser]')?.dataset.teaser;if(key)inspectFigure(key);});
inspectFigure('question');
const drawer=$('#teaser');
$$('[data-open-figure]').forEach(a=>a.addEventListener('click',e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();drawer.open=true;drawer.scrollIntoView();
  if(location.hash!=='#teaser')history.pushState(null,'','#teaser');
  $('summary',drawer).focus({preventScroll:true});
}));
if(location.hash==='#teaser')drawer.open=true;
mountWam($('#prediction-app'),$('#evolution-app'));
async function get(path){const r=await fetch('./data/'+path+'.json');if(!r.ok)throw new Error('Missing local data: '+path);return r.json();}
const atlasP=get('atlas');const dataP=Promise.all([get('dataset_summary'),get('dataset_growth')]);
let atlas;
function toAtlas(s={}){if(atlas) return atlas.openTask(s.task,s.subtask,s.clip,s.jump,s.topology);}
atlasP.then(dataset=>{
  atlas=guarded(()=>createAtlas($('#atlas-app'),dataset),$('#atlas-app'));
  guarded(()=>createDynamics($('#dynamics-app'),dynamics,dataset.demos,(task,subtask,clip)=>toAtlas({task,subtask,clip,jump:true})),$('#dynamics-app'));
}).catch(e=>{console.error(e);$('#atlas-app').textContent='The local clip catalog is unavailable.';});
dataP.then(([summary,growth])=>guarded(()=>createCharts($('#stats-app'),summary,growth,toAtlas),$('#stats-app')))
  .catch(e=>{console.error(e);$('#stats-app').textContent='The audited history could not be loaded.';});
