/* One video decoder and one viewport-bounded texture draw. Each of the 14
   bands reuses its own original, ordered 10-tile texture period. All movement
   is sampled along world +X/-X before the unchanged CSS orthographic camera. */
const W = 2412, H = 2128, ROW = 152, TILE = 230;
export const ROW_PERIOD = 10 * TILE;
const STAGGER = [40,107,18,82,0,98,36,112,62,10,94,28,73,3];

const vert = `
  attribute vec2 aWorld;
  attribute vec3 aBand;
  uniform vec4 uCrop;
  varying vec2 vWorld;
  varying vec3 vBand;
  void main(){
    vec2 uv = (aWorld-uCrop.xy)/uCrop.zw;
    gl_Position = vec4(2.0*uv.x-1.0, 1.0-2.0*uv.y, 0.0, 1.0);
    vWorld = aWorld;
    vBand = aBand;
  }`;
const frag = `
  precision highp float;
  uniform sampler2D uMedia;
  uniform float uPhase;
  uniform vec2 uTexel;
  uniform float uFeather;
  varying vec2 vWorld;
  varying vec3 vBand;
  void main(){
    float x = mod(vWorld.x - vBand.x - vBand.z*uPhase, 2300.0);
    float y = clamp(vWorld.y - vBand.y, 0.0, 152.0);
    // Do not mix a neighbouring row's texels into a video tile. The four
    // world-pixel rails cover both kinds of boundary, including the wrap.
    vec2 src = vec2(vBand.x + clamp(x, uTexel.x, 2300.0-uTexel.x),
                    vBand.y + clamp(y, uTexel.y, 152.0-uTexel.y));
    vec3 rgb = texture2D(uMedia, src/vec2(2412.0,2128.0)).rgb;
    float edgeX = mod(x,230.0);
    float d = min(min(edgeX,230.0-edgeX), min(y,152.0-y));
    float line = 1.0-smoothstep(2.0-uFeather,2.0+uFeather,d);
    gl_FragColor = vec4(mix(rgb,vec3(1.0),line),1.0);
  }`;

export function createMarquee(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha:false, depth:false, stencil:false, antialias:false,
    preserveDrawingBuffer:false, powerPreference:'low-power'
  });
  if (!gl) return null;
  function compile(kind,source) {
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }
  const vs=compile(gl.VERTEX_SHADER,vert),fs=compile(gl.FRAGMENT_SHADER,frag);
  if (!vs || !fs) return null;
  const program=gl.createProgram();
  gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
  gl.deleteShader(vs);gl.deleteShader(fs);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const geometry=[];
  STAGGER.forEach((left,i)=>{
    const y=i*ROW,end=y+ROW,direction=i%2===0?1:-1;
    [[0,y],[W,y],[0,end],[0,end],[W,y],[W,end]].forEach(([x,ypos])=>
      geometry.push(x,ypos,left,y,direction));
  });
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(geometry),gl.STATIC_DRAW);
  for (const [name,size,offset] of [['aWorld',2,0],['aBand',3,8]]) {
    const location=gl.getAttribLocation(program,name);
    gl.vertexAttribPointer(location,size,gl.FLOAT,false,20,offset);
    gl.enableVertexAttribArray(location);
  }
  const locations=Object.fromEntries(['uCrop','uMedia','uPhase','uTexel','uFeather'].map(x=>[x,gl.getUniformLocation(program,x)]));
  const texture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.uniform1i(locations.uMedia,0);

  let rasterW=0,rasterH=0,mediaW=0,mediaH=0,shapeKey='',lastGeometry=null;
  function fit(g, videoWidth) {
    // Draw just the inverse footprint of the original camera, plus overscan.
    // The element's world-space left/top only change on resize, not on frames.
    const [l,r,t,b]=g.coverage.uv.map(x=>x/g.scale);
    const x0=Math.max(0,Math.floor(W/2+l)-8),x1=Math.min(W,Math.ceil(W/2+r)+8);
    const y0=Math.max(0,Math.floor(H/2+t)-8),y1=Math.min(H,Math.ceil(H/2+b)+8);
    const w=x1-x0,h=y1-y0;
    const ceiling=g.w<821?850000:2500000;
    const quality=Math.min(videoWidth/W,g.scale*Math.min(devicePixelRatio,1.32),Math.sqrt(ceiling/(w*h)));
    const nw=Math.max(2,Math.round(w*quality)),nh=Math.max(2,Math.round(h*quality));
    const key=[x0,y0,w,h,nw,nh].join();
    if (key===shapeKey) return;
    shapeKey=key;
    canvas.style.left=(100*x0/W)+'%';
    canvas.style.top=(100*y0/H)+'%';
    canvas.style.width=(100*w/W)+'%';
    canvas.style.height=(100*h/H)+'%';
    if (nw!==rasterW || nh!==rasterH) {
      canvas.width=rasterW=nw;canvas.height=rasterH=nh;
      gl.viewport(0,0,nw,nh);
    }
    gl.uniform4f(locations.uCrop,x0,y0,w,h);
    gl.uniform1f(locations.uFeather,.5*Math.max(w/nw,h/nh));
  }
  function draw(video,g,phase,videoChanged) {
    if (!g || !video.videoWidth || gl.isContextLost()) return false;
    if (lastGeometry!==g || mediaW!==video.videoWidth) {
      fit(g,video.videoWidth);
      lastGeometry=g;
    }
    if (video.readyState>=2) {
      if (mediaW!==video.videoWidth || mediaH!==video.videoHeight) {
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,video);
        if (gl.getError()!==gl.NO_ERROR) throw new Error('Hero video texture unavailable');
        mediaW=video.videoWidth;mediaH=video.videoHeight;
        gl.uniform2f(locations.uTexel,W/(2*mediaW),H/(2*mediaH));
      } else if (videoChanged) {
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,video);
      }
    }
    if (!mediaW) return false;
    gl.uniform1f(locations.uPhase,phase);
    gl.drawArrays(gl.TRIANGLES,0,geometry.length/5);
    return true;
  }
  return {draw};
}
