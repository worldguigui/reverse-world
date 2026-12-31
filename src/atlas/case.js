import './case.css';

let overlay;
const pictures = ['vertin-case', 'vertin/portrait', 'player', 'bureau'].map((name) => {
  const image = new Image();
  image.src = './atlas/' + name + '.png';
  return image.decode().catch(() => {});
});
const ready = Promise.allSettled(pictures);
export function loadingCase() {
  if (overlay) return overlay;
  const el = document.createElement('div');
  el.className = 'atlas-case';
  el.setAttribute('role', 'progressbar');
  el.setAttribute('aria-label', '装载图志');
  const pair = (part) =>
    ['left', 'right'].map((side) => '<div class="case-' + part + ' ' + side + '"><b></b></div>').join('');
  el.innerHTML =
    '<div class="case-interior"></div><div class="case-rim">' +
    pair('hinge') +
    '</div>' +
    '<div class="case-front">' +
    pair('catch') +
    '<svg viewBox="0 0 420 112" aria-hidden="true">' +
    '<defs><linearGradient id="sole" x2="0" y2="1"><stop stop-color="#1d0e0c"/><stop offset=".5" stop-color="#673e30"/><stop offset=".85" stop-color="#49251c"/><stop offset="1" stop-color="#251519"/></linearGradient>' +
    '<linearGradient id="link"><stop stop-color="#714327"/><stop offset=".27" stop-color="#f2d3a0"/><stop offset=".6" stop-color="#956339"/><stop offset=".9" stop-color="#e4ba7f"/><stop offset="1" stop-color="#55371f"/></linearGradient>' +
    '<g id="anchor"><rect x="12" y="5" width="70" height="27" rx="6" fill="url(#link)"/><rect x="15" y="8" width="64" height="21" rx="4" fill="#56372b"/><circle cx="23" cy="17" r="3" fill="#d7ae75"/><circle cx="71" cy="17" r="3" fill="#d7ae75"/><rect x="33" y="17" width="28" height="32" rx="8" fill="none" stroke="url(#link)" stroke-width="7"/></g>' +
    '<path id="grip" d="M47 42 C49 92 111 86 210 86 S371 92 373 42" fill="none"/></defs>' +
    '<use href="#anchor"/><use href="#anchor" transform="translate(326 0)"/>' +
    '<use href="#grip" stroke="#1e1010" stroke-width="41"/><use href="#grip" stroke="url(#sole)" stroke-width="36"/>' +
    '<path d="M36 43 C39 103 103 98 210 98 S381 103 384 43 M58 43 C62 80 114 74 210 74 S358 80 362 43" fill="none" stroke="#c29765" stroke-width="1.6" stroke-dasharray="5 4"/></svg></div>' +
    '<div class="case-lid"><div class="case-face"><img alt="" src="./atlas/vertin-case.png"/></div><div class="case-upper-edge">' +
    pair('latch') +
    '</div><div class="case-lining"></div></div>' +
    '<div class="case-progress"><span></span><em></em></div>';
  document.body.append(el);
  // Rectify the photographed lid corners (104,85), (728,94), (726,553), (81,551).
  // The original file stays intact. Only the projected face is visible.
  const face = el.querySelector('.case-face');
  const observer = new ResizeObserver(
    ([
      {
        contentRect: { width: w, height: h },
      },
    ]) => {
      if (!w || !h) return;
      const matrix = [
        1.3831168,
        (-0.0280352 * h) / w,
        0,
        -0.0222006 / w,
        (0.0497541 * w) / h,
        1.4166842,
        0,
        0.0452912 / h,
        0,
        0,
        1,
        0,
        -0.1712205 * w,
        -0.1857035 * h,
        0,
        1,
      ];
      face.firstElementChild.style.transform = 'matrix3d(' + matrix.join(',') + ')';
    },
  );
  observer.observe(face);
  // The hinge sits on the rear seam. Project the lid and its perpendicular
  // front wall from a 40° starting angle, with 13% of the frame per half.
  const startAngle = 40;
  const radians = (startAngle * Math.PI) / 180;
  el.style.setProperty('--lid-depth', 70 / Math.cos(radians) + '%');
  el.style.setProperty('--thickness', 13 / Math.sin(radians) + 'dvh');
  function pose(progress) {
    const phase = (from, to) => {
      const x = Math.max(0, Math.min(1, (progress - from) / (to - from)));
      return x * x * (3 - 2 * x);
    };
    el.style.setProperty('--unlock', phase(5, 16));
    const open = phase(16, 80);
    const enter = phase(79, 100);
    el.style.setProperty('--turn', startAngle + 70 * open + 'deg');
    el.style.setProperty('--hinge', 15 + 4 * phase(54, 82) - 32 * enter + '%');
    el.style.setProperty('--front', 85 + 2 * open + 20 * enter + '%');
    el.style.setProperty('--edge', 1.4 - 7 * enter + '%');
    el.style.setProperty('--veil', 1 - phase(33, 100));
    el.style.setProperty('--fog', 10 * (1 - phase(40, 100)) + 'px');
  }
  let frame,
    current = 0,
    goal = 0,
    last = performance.now(),
    generation = 0,
    finalLabel = '';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function draw(now) {
    frame = 0;
    current = reduce.matches ? goal : Math.min(goal, current + Math.min(64, now - last) * 0.048);
    last = now;
    el.querySelector('span').textContent = Math.floor(current) + '%';
    pose(current);
    el.setAttribute('aria-valuenow', String(Math.floor(current)));
    if (current < goal) frame = requestAnimationFrame(draw);
    if (current === 100) {
      el.querySelector('em').textContent = finalLabel;
      el.classList.add('complete');
    }
  }
  function aim(n) {
    goal = n;
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(draw);
    }
  }
  overlay = (n, label) => {
    const seq = ++generation;
    if (n < 100 && n < goal) {
      current = 0;
      el.setAttribute('aria-valuenow', '0');
      el.querySelector('span').textContent = '0%';
      pose(0);
      el.classList.remove('complete');
    }
    if (n < 100) {
      el.querySelector('em').textContent = label;
      return aim(n);
    }
    finalLabel = label;
    ready.then(() => {
      if (generation === seq) aim(100);
    });
  };
  return overlay;
}
