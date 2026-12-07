/* Pure orthographic fit for the common RGB plate. Only the backdrop moves. */
const stage = document.querySelector('#top .hero-stage[data-projection="orthographic"]');
if (stage) {
  const camera = stage.querySelector('.hero-camera');
  const plane = camera.querySelector('.hero-plane');
  const elevation = 52;
  const heading = -34; // 34° from world +Y toward −X.
  const tilt = 90 - elevation;
  const radians = Math.PI / 180;
  const cosTilt = Math.cos(tilt * radians);
  const cosHeading = Math.cos(heading * radians), sinHeading = Math.sin(heading * radians);
  const boardWidth = 2412, boardHeight = 2128;
  const stagger = 112, pad = 12;
  const px = n => n.toFixed(5) + 'px';
  function fit(w, h) {
    if (!w || !h) return;
    // Orthographic inverse of Rx(tilt) · Rz(heading): first undo the depth
    // compression, then undo the heading in XY. Symmetric about the board.
    const halfU = (Math.abs(cosHeading) * w + Math.abs(sinHeading) * h / cosTilt) / 2;
    const halfV = (Math.abs(sinHeading) * w + Math.abs(cosHeading) * h / cosTilt) / 2;
    // Retain the reference desktop framing scale and keep phone tiles readable.
    const reference = Math.max(1.13*w+.31*h, .42*w+1.90*h) / 2142;
    const scale = Math.max(reference*(w>760 ? 1.01 : .82),
      2*halfU/(boardWidth-2*stagger-2*pad),
      2*halfV/(boardHeight-2*pad));
    plane.style.setProperty('--world-width', px(boardWidth*scale));
    plane.style.setProperty('--world-height', px(boardHeight*scale));
    plane.style.setProperty('--tilt', tilt+'deg');
    plane.style.setProperty('--heading', heading+'deg');
    stage.dataset.geometry = JSON.stringify({projection:'orthographic',scale,w,h,elevation,heading,tilt,roll:0,
      coverage:{uv:[-halfU,halfU,-halfV,halfV],safeMargin:Math.min((boardWidth/2-stagger)*scale-halfU,boardHeight*scale/2-halfV)}});
  }
  const update = () => fit(camera.clientWidth, camera.clientHeight);
  update();
  new ResizeObserver(update).observe(camera);
}
