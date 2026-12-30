// Height zero is rounded to +/- 4/65535 by the project's 16-bit PNG codec.
// Keep the intermediate labels entirely local to the reader.
export function classify({ w, h, height, color, mask }) {
  const labels = new Uint8Array(w * h); // 0 hidden, 1 water, 2 land, 3 unresolved coast
  for (let i = 0; i < labels.length; i++) {
    if (mask && !mask[i]) continue;
    const z = height[i],
      c = color[i],
      r = ((c >> 11) * 255) / 31,
      g = (((c >> 5) & 63) * 255) / 63,
      b = ((c & 31) * 255) / 31;
    // A blue lowland can be a lake. Tall terrain and deep basins take precedence.
    if (z > 0.02) labels[i] = 2;
    else if (z < -0.02) labels[i] = 1;
    else if (b - r > 24 && b - g > 10 && g >= r) labels[i] = 1;
    else if (r > b + 10 || g > b + 12) labels[i] = 2;
    else if (Math.abs(z) > 0.0001) labels[i] = z > 0 ? 2 : 1;
    else labels[i] = 3;
  }
  const result = labels.slice();
  for (let i = 0; i < labels.length; i++)
    if (labels[i] === 3) {
      let vote = 0;
      const x = i % w,
        y = Math.floor(i / w);
      for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++)
        for (let k = -1; k <= 1; k++) {
          const v = labels[j * w + ((x + w + k) % w)];
          vote += v === 2 ? 1 : v === 1 ? -1 : 0;
        }
      result[i] = vote > 0 ? 2 : 1;
    }
  return result;
}

export function engrave(grid, labels) {
  const { w, h, colorCtx: ctx, height } = grid;
  const img = ctx.getImageData(0, 0, w, h),
    p = img.data;
  for (let i = 0; i < labels.length; i++) {
    if (!labels[i]) continue;
    const j = i * 4,
      x = i % w,
      z = height[i];
    const coast =
      labels[i] === 2 &&
      (labels[i + (x === 0 ? w - 1 : -1)] === 1 ||
        labels[i + (x === w - 1 ? 1 - w : 1)] === 1 ||
        labels[i - w] === 1 ||
        labels[i + w] === 1);
    const grain = (((i * 16807) ^ (i >>> 6)) & 15) - 7;
    const shade = (p[j] + p[j + 1] + p[j + 2]) / 3;
    if (labels[i] === 2) {
      const t = grain + (shade - 130) * 0.42 - Math.min(35, Math.max(0, z) * 44) + (coast ? 26 : 0);
      p[j] = 207 + t;
      p[j + 1] = 176 + t;
      p[j + 2] = 121 + t;
    } else {
      const t = grain * 0.35 + Math.max(-17, z * 50) + (shade - 75) * 0.15;
      p[j] = 30 + t;
      p[j + 1] = 69 + t;
      p[j + 2] = 72 + t;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.strokeStyle = '#f9df9b44';
  ctx.lineWidth = w / 3800;
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    ctx.moveTo((i * w) / 24, 0);
    ctx.lineTo((i * w) / 24, h);
  }
  for (let i = 0; i < 12; i++) {
    ctx.moveTo(0, (i * h) / 12);
    ctx.lineTo(w, (i * h) / 12);
  }
  ctx.stroke();
  ctx.restore();
}
