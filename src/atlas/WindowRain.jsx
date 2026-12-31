import { useEffect, useRef } from 'react';

// Coordinates are in study.webp pixels. Each pane stops at the inner edge of its sash.
const panes = [
  [0, 73], [96, 201], [217, 238],
];
const rows = [
  [() => 0, x => 84 + x * .34],
  [x => 109 + x * .33, x => 424 + x * .118],
  [x => 447 + x * .104, x => 749 - x * .08],
  [x => 770 - x * .09, x => 862 - x * .16],
];

function glassMask() {
  const path = new Path2D();
  for (const [left, right] of panes) {
    for (const [top, bottom] of rows) {
      path.moveTo(left, top(left));
      path.lineTo(right, top(right));
      path.lineTo(right, bottom(right));
      path.lineTo(left, bottom(left));
      path.closePath();
    }
  }
  return path;
}

function drop(near, initial) {
  const radius = near ? 1.3 + Math.random() * 2.25 : .35 + Math.random() * .7;
  return {
    near, radius, x: Math.random() * 238,
    y: initial ? Math.random() * 970 : 891 + Math.random() * 90,
    speed: near ? 20 + radius * 19 : 135 + Math.random() * 175,
    phase: Math.random() * 6.28,
    fade: near ? .65 + Math.random() * .35 : .23 + Math.random() * .37,
  };
}

function draw(ctx, d, dt) {
  d.phase += dt * 2.1;
  const speed = d.near ? d.speed * (.12 + Math.pow(1 + Math.sin(d.phase), 2) * .45) : d.speed;
  d.y -= speed * dt;
  if (d.y < -95) Object.assign(d, drop(d.near, false));
  const r = d.radius;
  const x = d.x + (d.near ? Math.sin(d.y / 21 + d.x) * 1.3 : 0);
  const y = d.y;
  const length = d.near ? 8 + speed * .45 : speed * .085;
  const tail = ctx.createLinearGradient(x, y, x, y + length);
  tail.addColorStop(0, '#effaff');
  tail.addColorStop(1, '#c5e7ff00');
  ctx.globalAlpha = d.fade;
  ctx.strokeStyle = tail;
  ctx.lineWidth = d.near ? r * .68 : r;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - .9, y + length * .35, x + (d.near ? 1.6 : -1), y + length);
  ctx.stroke();
  if (!d.near) return;

  // A cool reflection above a dark refracted rim, with the wake below the bead.
  const h = r * (1.35 + speed / 130);
  const light = ctx.createLinearGradient(x, y - h, x, y + h);
  light.addColorStop(0, '#f6fcff');
  light.addColorStop(.27, '#d9f0ffc4');
  light.addColorStop(.6, '#1d344b88');
  light.addColorStop(1, '#e1f5ffcf');
  ctx.beginPath();
  ctx.ellipse(x, y, r, h, 0, 0, 2 * Math.PI);
  ctx.fillStyle = light;
  ctx.fill();
  ctx.strokeStyle = '#0e243eaa';
  ctx.lineWidth = .85;
  ctx.stroke();
}

export function WindowRain() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const wall = canvas.parentElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const mask = glassMask();
    const drops = Array.from({length: 112}, (_, i) => drop(i < 37, true));
    let frame, last = 0;

    function render(now) {
      frame = requestAnimationFrame(render);
      if (now - last < 32) return;
      const dt = Math.min(.08, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, 240, 941);
      ctx.save();
      ctx.clip(mask);
      for (const d of drops) draw(ctx, d, dt);
      ctx.restore();
    }
    function playback() {
      cancelAnimationFrame(frame);
      ctx.clearRect(0, 0, 240, 941);
      if (!document.hidden && !reduce.matches) {
        last = performance.now();
        frame = requestAnimationFrame(render);
      }
    }
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const scale = Math.max(width / 1672, height / 941);
      // Match the cover crop, retaining a sliver of the glass on narrow screens.
      const left = Math.max((width - 1672 * scale) / 2, width * .135 - 238 * scale);
      const seam=left+238*scale;
      for(const layer of [wall,wall.previousElementSibling]){
        layer.style.setProperty('--study-x',left+'px');
        layer.style.setProperty('--glass-width',seam+'px');
      }
      canvas.style.width = 240 * scale + 'px';
      canvas.style.height = 941 * scale + 'px';
      canvas.style.top = (height - 941 * scale) / 2 + 'px';
      const density = Math.min(2, scale * window.devicePixelRatio);
      canvas.width = Math.ceil(240 * density);
      canvas.height = Math.ceil(941 * density);
      ctx.setTransform(density, 0, 0, density, 0, 0);
      playback();
    });
    observer.observe(wall);
    reduce.addEventListener('change', playback);
    document.addEventListener('visibilitychange', playback);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      reduce.removeEventListener('change', playback);
      document.removeEventListener('visibilitychange', playback);
    };
  }, []);
  return <>
    <div className="study-back" aria-hidden="true" />
    <div className="rain-window" aria-hidden="true"><canvas ref={ref} /></div>
  </>;
}
