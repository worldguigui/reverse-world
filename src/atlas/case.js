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
  el.innerHTML =
    '<div class="case-interior"></div><div class="case-rim"></div>' +
    '<div class="case-front"><svg viewBox="0 0 665 205" aria-hidden="true">' +
    '<defs><clipPath id="handle-cut"><path d="M54 190 Q96 180 54 118 C12 68 57 -2 142 35 Q226 90 278 40 L283 60 Q303 43 312 61 Q333 24 361 60 Q381 43 392 60 L396 41 Q451 104 519 54 C595 12 672 90 600 146 Q579 164 578 201 L545 201 Q559 178 541 151 Q527 123 560 124 Q575 66 481 109 L435 122 Q393 91 336 101 Q293 92 231 113 C176 87 116 44 107 106 Q145 118 116 164 L125 197Z"/></clipPath></defs>' +
    '<image href="./atlas/vertin-case.png" x="-930" y="-65" width="2622" height="1911" clip-path="url(#handle-cut)"/></svg></div>' +
    '<div class="case-lid"><div class="case-face"><img alt="" src="./atlas/vertin-case.png"/></div><div class="case-upper-edge"></div><div class="case-lining"></div></div>' +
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
