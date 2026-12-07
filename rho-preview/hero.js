/* A dedicated decorative player, isolated from V3's research/video controls. */
const stage = document.querySelector('#top .hero-stage');
if (stage) {
  const plane = stage.querySelector('.hero-plane');
  const toggle = stage.querySelector('.hero-motion-toggle');
  const text = toggle.querySelector('span');
  const poster = stage.querySelector('.hero-still');
  const desktop = matchMedia('(min-width: 821px)');
  const touchOnly = matchMedia('(pointer: coarse) and (hover: none)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const network = navigator.connection;
  let exposure = 0;
  let chosenPause = false;
  let scheduled = false;
  let running = false;
  let failed = false;
  let video = null;
  let epoch = 0;

  const allowed = () => desktop.matches && !touchOnly.matches && !reduce.matches && !network?.saveData &&
    !['slow-2g', '2g'].includes(network?.effectiveType) && !failed;
  const inside = () => !document.hidden && exposure >= .21;
  const playback = () => allowed() && inside() && !chosenPause &&
    !Array.from(document.querySelectorAll('video')).some(v => v !== video && !v.paused);

  function stop() {
    if (video && !video.paused) video.pause();
  }

  function discard() {
    if (!video) return;
    stop();
    video.removeAttribute('src');
    video.load();
    video.remove();
    video = null;
    running = false;
    epoch += 1;
    stage.removeAttribute('data-motion-ready');
    toggle.hidden = true;
  }

  function attach() {
    const v = document.createElement('video');
    v.muted = true;
    v.defaultMuted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = 'none';
    v.setAttribute('muted', '');
    v.setAttribute('aria-hidden', 'true');
    v.disablePictureInPicture = true;
    v.disableRemotePlayback = true;
    v.tabIndex = -1;
    v.src = stage.dataset.mosaicSource;
    v.addEventListener('playing', () => {
      if (v !== video) return;
      if (!playback()) {
        stop();
        return;
      }
      stage.dataset.motionReady = 'true';
      toggle.hidden = false;
    });
    v.addEventListener('error', () => {
      if (v !== video) return;
      failed = true;
      discard();
    });
    video = v;
    plane.append(v);
  }

  function attempt() {
    scheduled = false;
    if (!playback()) return;
    if (!video) attach();
    if (running || !video.paused) return;
    const instance = video;
    const serial = epoch;
    running = true;
    instance.play().catch(err => {
      if (instance !== video || serial !== epoch || err.name === 'AbortError') return;
      failed = true;
      discard();
    }).finally(() => {
      if (instance === video && serial === epoch) {
        running = false;
        if (!playback()) stop();
      }
    });
  }

  function sync() {
    if (!allowed()) {
      discard();
      return;
    }
    if (!playback()) {
      stop();
      return;
    }
    if (video) {
      attempt();
      return;
    }
    if (scheduled || !poster.complete) return;
    scheduled = true;
    if ('requestIdleCallback' in window) requestIdleCallback(attempt, {timeout: 700});
    else setTimeout(attempt, 70);
  }

  const observer = new IntersectionObserver(entries => {
    exposure = entries.at(-1).intersectionRatio;
    sync();
  }, {threshold: [0, .21, .42, .8]});
  observer.observe(stage);

  poster.addEventListener('load', sync);
  poster.addEventListener('error', sync);
  document.addEventListener('visibilitychange', sync);
  // Read-only listener. Other videos keep their original controls and behavior.
  document.addEventListener('play', e => {
    if (e.target !== video && e.target instanceof HTMLVideoElement) stop();
  }, true);
  document.addEventListener('pause', e => {
    if (e.target !== video && e.target instanceof HTMLVideoElement && inside()) sync();
  }, true);
  desktop.addEventListener('change', sync);
  touchOnly.addEventListener('change', sync);
  reduce.addEventListener('change', sync);
  network?.addEventListener?.('change', sync);
  toggle.addEventListener('click', () => {
    chosenPause = !chosenPause;
    toggle.dataset.paused = String(chosenPause);
    text.textContent = chosenPause ? 'Resume motion' : 'Pause motion';
    sync();
  });
}
