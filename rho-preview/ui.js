export const $=(s,r=document)=>r.querySelector(s);
export const $$=(s,r=document)=>[...r.querySelectorAll(s)];
export const esc=(s)=>String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const fmt=(n)=>new Intl.NumberFormat('en-US').format(n);
export const motion=matchMedia('(prefers-reduced-motion: reduce)');
export const time=(n)=>{
  const frame=Math.max(0,Math.round((Number.isFinite(+n)?+n:0)*100));
  const p=(n)=>String(n).padStart(2,'0');
  return p(Math.floor(frame/6000))+':'+p(Math.floor(frame/100)%60)+'.'+p(frame%100);
};
export const shortTime=(n)=> n===0?'00:00':n.toFixed(2)+' s';
export const date=(t,opts={month:'short',day:'numeric'})=>new Intl.DateTimeFormat('en-US',{timeZone:'UTC',...opts}).format(new Date(t+'T00:00:00Z'));
export function iconPlay(){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4l13 8-13 8z"/></svg>'}
export function jump(id){
  const node=document.getElementById(id);
  if(!node)return;
  node.scrollIntoView({behavior:motion.matches?'instant':'smooth'});
  if(location.hash!=='#'+id) history.pushState(null,'','#'+id);
  const h=node.querySelector('h2');
  if(h){h.tabIndex=-1;h.focus({preventScroll:true});}
}
export function guarded(fn,scope){
  try{return fn()}catch(error){console.error(error);scope.innerHTML='<p class="inline-status" role="status">This preview component could not be loaded. The other chapters are still available.</p>';}
}
