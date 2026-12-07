/* Presentation only. All controls remain native and application handlers own
   selection, playback, range values, data and rendering. */
const drawer = document.querySelector('#teaser');
const explore = document.querySelector('#paper-figure figcaption [data-open-figure]');
if (drawer && explore) {
  let returnKeyboardFocus = false;
  drawer.querySelector('summary').addEventListener('click', e => {
    returnKeyboardFocus = drawer.open && e.detail === 0;
  });
  const reflect = () => {
    explore.setAttribute('aria-expanded', String(drawer.open));
    if (!drawer.open && returnKeyboardFocus) explore.focus({preventScroll:true});
    returnKeyboardFocus = false;
  };
  drawer.addEventListener('toggle', reflect);
  reflect();
}

// A mouse on a convertible should still get hover, but tapping must never
// leave the control in a faux-hover state. No animation runs from this hook.
const rootMode = document.documentElement.dataset;
let heldTouch;
function usePointer(event) {
  const modality = event.pointerType === 'mouse' || event.pointerType === 'pen' ? 'fine' : 'coarse';
  if (rootMode.rhoPointer !== modality) rootMode.rhoPointer = modality;
}
document.addEventListener('pointerover', usePointer, {passive:true});
document.addEventListener('pointerdown', event => {
  usePointer(event);
  if (event.pointerType === 'touch' && event.isPrimary) {
    heldTouch = event.pointerId;
    rootMode.rhoTouch = 'down';
  }
}, {passive:true});
function releaseTouch(event) {
  if (event.type !== 'blur' && event.pointerId !== heldTouch) return;
  heldTouch = undefined;
  delete rootMode.rhoTouch;
}
for (const type of ['pointerup','pointercancel']) {
  document.addEventListener(type, releaseTouch, {capture:true, passive:true});
}
window.addEventListener('blur', releaseTouch);
document.addEventListener('keydown', event => {
  if (['Tab','Enter',' '].includes(event.key)) rootMode.rhoPointer = 'keyboard';
});

function decorateRange(input) {
  let last;
  const reflect = () => {
    const min = input.min === '' ? 0 : Number(input.min);
    const max = input.max === '' ? 100 : Number(input.max);
    const value = input.valueAsNumber;
    if (!Number.isFinite(value)) return;
    const position = max > min ? Math.max(0, Math.min(1, (value-min)/(max-min))) : 0;
    const progress = position.toFixed(6);
    if (progress !== last) {
      last = progress;
      input.style.setProperty('--range-fraction', progress);
    }
  };
  input.addEventListener('input', reflect);
  input.addEventListener('change', reflect);
  // Existing module renders set aria-valuetext alongside programmatic values
  // (including playback). Observe only these five controls, not page scroll.
  new MutationObserver(reflect).observe(input, {
    attributes: true, attributeFilter: ['aria-valuetext', 'min', 'max', 'value']
  });
  reflect();
}

for (const [id, selectors] of [
  ['dynamics-app', ['#concept-range']],
  ['stats-app', ['#date-picker']],
  ['prediction-app', ['input[data-step]']],
  ['evolution-app', ['input[data-anchor]', 'input[data-step]']]
]) {
  const root = document.getElementById(id);
  if (!root) continue;
  const pending = new Set(selectors);
  const find = () => {
    for (const selector of pending) {
      const el = root.querySelector(selector);
      if (el) { decorateRange(el); pending.delete(selector); }
    }
    if (!pending.size) observer.disconnect();
  };
  const observer = new MutationObserver(find);
  observer.observe(root, { childList: true, subtree: true });
  find();
}
