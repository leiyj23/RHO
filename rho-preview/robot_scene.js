/* Three.js rig. Coordinates come only from the audited forecast bundle and URDF FK. */
import * as T from './vendor/three.module.min.js';

const vector=p=>new T.Vector3(...p);
const palette={human:0xa56b35, warm:0xcd9b62, wrist:0xad6553, robot:0x7b62a7, old:0x78868d};
const metal={
  wheel:[0x343e46,.98],base:[0x727d83,.71],shell:[0x7e888d,.65],mast:[0x4a565d,.74],
  light:[0xaab5ba,.52],medium:[0x7c8c94,.62],joint:[0x4f5f68,.62],finger:[0x343f48,.58]
};
const Y=new T.Vector3(0,1,0);
let assets;
function matrix(a){
  return new T.Matrix4().set(a[0],a[1],a[2],a[3],a[4],a[5],a[6],a[7],a[8],a[9],a[10],a[11],0,0,0,1);
}
function json(u){return fetch(u).then(r=>{if(!r.ok)throw new Error(u+' '+r.status);return r.json();});}
export function fetchStage(url){
  if(!assets)assets=(async()=>{
    const a=await json(url),r=await fetch(a.meshes);
    if(!r.ok)throw new Error('AgileX display geometry missing');
    const b=await r.arrayBuffer(),buf={};
    for(const part of a.parts) for(const [v,n,f,k] of part.meshes) {
      if(buf[v])continue;
      const mesh=new T.BufferGeometry();
      mesh.setAttribute('position',new T.BufferAttribute(new Float32Array(b,v,n),3));
      mesh.setIndex(new T.BufferAttribute(new Uint32Array(b,f,k),1));
      mesh.computeVertexNormals();mesh.computeBoundingSphere();buf[v]=mesh;
    }
    return {a, buf};
  })();
  return assets;
}
function makeStageLimits(camera, aspect, aim, dir, mode, far, compare){
  const base= mode==='human' ? 1.20 : mode==='robot' ? 1.62 : far ? 1.85 : compare ? 1.23 : 1.68;
  const ht=Math.max(base,(mode==='human'?1.26:1.49)/aspect);
  camera.top=ht/2;camera.bottom=-ht/2;camera.left=-ht/2*aspect;camera.right=ht/2*aspect;
  camera.position.copy(aim).addScaledVector(dir,3.32);
  camera.lookAt(aim);camera.updateMatrixWorld(true);camera.updateProjectionMatrix();
}
function softPatch(x,y,z,rx,ry){
  const seg=48,g=new T.BufferGeometry(),p=[],c=[],ind=[];
  for(let j=0;j<=5;j++){
    const r=j/5;
    for(let i=0;i<seg;i++){
      const a=i/seg*Math.PI*2;
      p.push(x+rx*r*Math.cos(a),y+ry*r*Math.sin(a),z);
      c.push(.12*(1-r)*(1-r));
      if(j<5){const u=j*seg+i,v=j*seg+(i+1)%seg;
        ind.push(u,v,u+seg,v,v+seg,u+seg);}
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('feather',new T.Float32BufferAttribute(c,1));g.setIndex(ind);
  const m=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:'attribute float feather; varying float a; void main(){a=feather;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying float a; void main(){gl_FragColor=vec4(.32,.39,.43,a);}'});
  return new T.Mesh(g,m);
}
function grid(){
  const p=[],f=[];
  for(let i=-11;i<=11;i++){
    const x=i*.20;
    for(let j=-9;j<11;j++){
      const y=j*.20;
      p.push(x+.50,y,.002,x+.50,y+.20,.002,y+.50,x,.002,y+.20+.50,x,.002);
      f.push(x,y,x,y+.2,y,x,y+.2,x);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('fadepoint',new T.Float32BufferAttribute(f,2));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:'attribute vec2 fadepoint; varying vec2 gp; void main(){gp=fadepoint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 gp;void main(){float a=.29*(1.-smoothstep(.36,1.94,length(gp)));gl_FragColor=vec4(.62,.68,.71,a);}'});
  return new T.LineSegments(g,m);
}
function linkMesh(geom,mat){const m=new T.Mesh(geom,mat);m.matrixAutoUpdate=false;return m;}
function updateBone(m,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],d=Math.hypot(dx,dy,dz);
  m.visible=d>.00001;if(!m.visible)return;
  m.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
  m.quaternion.setFromUnitVectors(Y,new T.Vector3(dx/d,dy/d,dz/d));
  m.scale.y=d;
}
function joinShape(spec,alpha=1,quiet=false){
  const group=new T.Group(),tube=new T.CylinderGeometry(1,1,1,14,1),ball=new T.SphereGeometry(1,20,13);
  const tones=quiet?[0xc99563,0xc99563,0xcb9b71]:[0x9a6131,0xc99a68,palette.wrist];
  function mat(c){return new T.MeshStandardMaterial({color:c,roughness:.63,metalness:.035,opacity:alpha,transparent:alpha<1,depthWrite:alpha===1});}
  const cols=tones.map(mat);
  const nodes=spec.vertices.map((_,i)=>{
    const m=new T.Mesh(ball,cols[(i===7||i===10)?2:(i>=5?0:1)]);
    m.scale.setScalar(i===4?.046:i===7||i===10?.029:i===0?.027:i<5?.030:.023);
    group.add(m);return m;
  });
  const edges=spec.edges.map(([a,b])=>{
    const m=new T.Mesh(tube,cols[b===7||b===10?2:b>=5?0:1]);
    const r=a===1||a===2||a===0&&b===3?.018:b===7||b===10?.012:.015;
    m.scale.set(r,1,r);group.add(m);return m;
  });
  function set(p){
    if(!p){group.visible=false;return;}group.visible=true;
    nodes.forEach((m,i)=>m.position.fromArray(p[i]));
    edges.forEach((m,i)=>updateBone(m,p[spec.edges[i][0]],p[spec.edges[i][1]]));
  }
  return {group,set};
}
/* Interpolating linear segments only. No path smoothing or invented endpoints. */
function pathGeometry(rows,radius=.006,marked=true){
  const pts=[],colors=[],idx=[],K=7;
  const s=new T.Vector3(),e=new T.Vector3(),n=new T.Vector3(),tmp=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),Z=new T.Vector3(0,0,1),X=new T.Vector3(1,0,0);
  for(const {path,color,alpha=1,skip=0} of rows){
    const end=new T.Color(color);
    const start= marked ? new T.Color(0xffffff).lerp(end,.36) : end;
    for(let j=1;j<path.length;j++){
      if(skip&&j%skip===0)continue;
      s.fromArray(path[j-1]);e.fromArray(path[j]);n.subVectors(e,s);if(n.lengthSq()<1e-10)continue;
      n.normalize();u.crossVectors(n,Math.abs(n.z)>.91?X:Z).normalize();v.crossVectors(n,u);
      const i0=pts.length/3;
      for(let i=0;i<2;i++){
        const a=i?e:s;const c=start.clone().lerp(end,(j-1+i)/Math.max(1,path.length-1));
        for(let k=0;k<K;k++){
          const a0=k/K*Math.PI*2;tmp.copy(a).addScaledVector(u,radius*Math.cos(a0)).addScaledVector(v,radius*Math.sin(a0));
          pts.push(tmp.x,tmp.y,tmp.z);colors.push(c.r,c.g,c.b);
        }
      }
      for(let k=0;k<K;k++){const q=(k+1)%K;idx.push(i0+k,i0+q,i0+K+k,i0+q,i0+K+q,i0+K+k);}
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx);
  return g;
}
function dist(p,q){return Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);}

export async function makeStage(host, url, opts={}){
  const {a,buf}=await fetchStage(url);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:true});
  renderer.setClearColor(0xffffff,0);renderer.setPixelRatio(Math.min(1.55,window.devicePixelRatio||1));
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.16;
  host.prepend(renderer.domElement);
  const can=renderer.domElement;
  can.className='prediction-canvas';can.setAttribute('aria-hidden','true');
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.04,20);
  camera.up.set(0,0,1);
  const key=new T.DirectionalLight(0xfff9ee,2.62);key.position.set(2,-3.9,5);
  const fill=new T.DirectionalLight(0xe5f0fc,1.10);fill.position.set(-1,1.9,3);
  const light=new T.HemisphereLight(0xffffff,0xbac3c8,1.72);scene.add(key,fill,light);
  const support=new T.Group();scene.add(support);
  support.add(grid(),softPatch(.0,.0,.004,.69,.53));
  const origin=vector(a.basisOrigin); const axis=new T.Group();axis.position.copy(origin);
  for(const [i,c] of [[0,0xb57068],[1,0x699686],[2,0x698bb0]]){
    const u=new T.Vector3();u.setComponent(i,1);
    axis.add(new T.ArrowHelper(u,new T.Vector3(),.14,c,.025,.016));
  }
  const node=new T.Mesh(new T.SphereGeometry(.013,16,10),new T.MeshBasicMaterial({color:0x556972}));
  axis.add(node);support.add(axis);
  const robot=new T.Group();scene.add(robot);
  const mats={};
  for(const [name,[color,roughness]] of Object.entries(metal)){
    mats[name]=new T.MeshStandardMaterial({color,roughness,metalness:.12,side:T.DoubleSide});
  }
  const parts=a.parts.map((p,i)=>{
    const g=new T.Group();g.matrixAutoUpdate=false;g.matrix.copy(matrix(p.matrix));
    p.meshes.forEach(([v])=>g.add(linkMesh(buf[v],mats[p.style])));
    robot.add(g);return g;
  });
  const human=joinShape(a),ghosts=[joinShape(a,.13,true),joinShape(a,.25,true)];
  const overlay=new T.Group();scene.add(...ghosts.map(g=>g.group),human.group,overlay);
  const cursors=new T.Group(),markers=[];
  for(const [c,r] of [[palette.wrist,.019],[palette.wrist,.019],[palette.robot,.017],[palette.robot,.017]]){
    const m=new T.Mesh(new T.SphereGeometry(r,15,10),new T.MeshBasicMaterial({color:c}));
    markers.push(m);cursors.add(m);
  }
  overlay.add(cursors);
  const trajMat=new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide, toneMapped:false, transparent:true,opacity:.86});
  const prevMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false,transparent:true,opacity:.82});
  const paths=[new T.Mesh(new T.BufferGeometry(),trajMat),new T.Mesh(new T.BufferGeometry(),trajMat)];
  const previous=[new T.Mesh(new T.BufferGeometry(),prevMat),new T.Mesh(new T.BufferGeometry(),prevMat)];
  for(const m of [...previous,...paths])overlay.add(m);
  const tags=host.querySelector('[data-origin]');
  const north=host.querySelector('[data-face]');
  const aPt=new T.Vector3(),d=new T.Vector3();
  let h=0,w=0,visible=false,current=null,k=0,view='joint',yaw=-1.03,pitch=.40,invalid=false,dirty=true;
  function changePaths(now,old,overlap){
    const bits=(m,i)=>i===0?[m.human.map(p=>p[7]),m.human.map(p=>p[10])]:[m.tool.map(p=>p[0]),m.tool.map(p=>p[1])];
    for(let i=0;i<2;i++){
      const replace=(mesh,g)=>{mesh.geometry.dispose();mesh.geometry=g;};
      const color=i===0?palette.human:palette.robot;
      replace(paths[i],pathGeometry(bits(now,i).map(path=>({path,color})),i===0?.0051:.0057));
      replace(previous[i],pathGeometry(old&&overlap<32?bits(old,i).map(path=>({path:path.slice(overlap),color:palette.old,skip:3})):[],.0047,false));
    }
  }
  function orient(){
    const aim=new T.Vector3(view==='human'?1.00:view==='robot'?.35:opts.compare?.75:.57,.015,view==='human'?1.273:view==='robot'?.77:opts.compare?1.11:.88);
    d.set(Math.cos(yaw)*Math.cos(pitch),Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch));
    makeStageLimits(camera,w/Math.max(1,h),aim,d,view,!!opts.wide,!!opts.compare);
    if(north)north.textContent=view==='joint'?'Right-base frame':view==='human'?'Articulated upper body':'Dual-arm joint actions';
  }
  function draw(){
    dirty=true;if(!visible||!w||!h||invalid)return;
    orient();
    if(tags){
      aPt.copy(origin).project(camera);
      tags.style.left=(.5+.5*aPt.x)*100+'%';tags.style.top=(.5-.5*aPt.y)*100+'%';
    }
    renderer.render(scene,camera);dirty=false;
  }
  function setMode(m){
    view=m;robot.visible=(m!=='human');axis.visible=(m==='joint');
    if(tags)tags.hidden=m!=='joint';
    setFrame(k);
  }
  function setFrame(n){
    k=n;if(!current)return;
    const observed=k<0,joint=view!=='robot',bot=view!=='human';
    const rows=observed?current.observedArms:current.arms[k];
    a.dynamic.forEach((i,j)=>{parts[i].matrix.copy(matrix(rows[j]));parts[i].matrixWorldNeedsUpdate=true;});
    human.set(!observed&&joint?current.human[k]:null);
    for(let j=0;j<ghosts.length;j++){
      const idx=k-6*(j+1);
      ghosts[j].set(!opts.compare&&!observed&&joint&&idx>=0?current.human[idx]:null);
    }
    overlay.visible=!observed;
    paths[0].visible=previous[0].visible=joint;paths[1].visible=previous[1].visible=bot;
    if(!observed){
      for(let i=0;i<4;i++){
        markers[i].visible=i<2?joint:bot;
        markers[i].position.fromArray(i<2?current.human[k][i===0?7:10]:current.tool[k][i-2]);
      }
    }
    draw();
  }
  function load(now,past=null,overlap=0,next=0){
    current=now;changePaths(now,past,overlap);setFrame(next);
  }
  const rz=new ResizeObserver(entries=>{
    const {width,height}=entries[0].contentRect;
    w=Math.floor(width);h=Math.floor(height);
    if(w&&h){renderer.setSize(w,h,false);draw();}
  });rz.observe(host);
  new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting;
    if(visible&&dirty)draw();
  },{rootMargin:'110px 0px'}).observe(host);
  const evt={active:null,px:0,py:0};
  const spin=(dx,dy)=>{
    yaw=Math.max(-1.68,Math.min(-.41,yaw+dx*.008));
    pitch=Math.max(.15,Math.min(.69,pitch+dy*.008));draw();
  };
  can.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||e.button!==0)return;
    evt.active=e.pointerId;evt.px=e.clientX;evt.py=e.clientY;
    can.setPointerCapture(e.pointerId);can.classList.add('dragging');});
  can.addEventListener('pointermove',e=>{if(e.pointerId!==evt.active)return;
    spin(e.clientX-evt.px,e.clientY-evt.py);evt.px=e.clientX;evt.py=e.clientY;});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])can.addEventListener(type,()=>{evt.active=null;can.classList.remove('dragging');});
  can.addEventListener('webglcontextlost',e=>{
    e.preventDefault();invalid=true;host.classList.add('scene-context-lost');
  });
  can.addEventListener('webglcontextrestored',()=>{invalid=false;host.classList.remove('scene-context-lost');draw();});
  function reset(){yaw=-1.03;pitch=.40;draw();}
  return {load,setMode,setFrame,spin,reset};
}
