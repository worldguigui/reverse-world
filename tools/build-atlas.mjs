// Rebuild the reading view from the editor's geographic inputs. No runtime polygon processing.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createCanvas } from '@napi-rs/canvas';
import { PNG } from 'pngjs';

const read = (name) => PNG.sync.read(readFileSync('public/textures/earth-' + name + '.png'));
const { width: w, height: h, data } = read('relief');
const mask = read('water').data;
const field = new Float32Array(w * h);
for (let i = 0; i < field.length; i++) field[i] = (data.readUInt16BE(4 * i) - 32768) / 8192;
const index = (x, y) => Math.max(0, Math.min(h - 1, y)) * w + ((x + w) % w);
const elevation = (x, y) => field[index(x, y)];
const land = (x, y) => mask[4 * index(x, y)] / 255;
let seed = 1999;
const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;

// March the threshold at each cell. Cut geometry at the interpolated crossings,
// extrude the cut sides, merge flat interiors into small spherical patches.
const vertices = [],
  faces = [];
const levels = [0, 0.085, 0.19, 0.32, 0.5];
const N = 1024,
  M = N / 2;
const values = new Float32Array((N + 1) * (M + 1));
for (let level = 1; level <= levels.length; level++) {
  const cache = new Map();
  function vertex(x, y, z, wall = false) {
    const u = Math.round((x / N) * 65535),
      v = Math.round((y / M) * 65535);
    const band = z + (wall ? 16 : 0);
    const key = (u * 65536 + v) * 32 + band;
    if (!cache.has(key)) {
      cache.set(key, vertices.length / 3);
      vertices.push(u, v, band);
    }
    return cache.get(key);
  }
  for (let y = 0; y <= M; y++)
    for (let x = 0; x <= N; x++) {
      let value = 0;
      for (let j = -1; j <= 0; j++)
        for (let i = -1; i <= 0; i++) {
          const a = x * 2 + i,
            b = y * 2 + j;
          value +=
            level === 1 ? land(a, b) - 0.48 : Math.min(land(a, b) - 0.5, elevation(a, b) - levels[level - 1]);
        }
      values[y * (N + 1) + x] = value;
    }
  function cell(x, y, size) {
    const d = N + 1,
      k = y * d + x;
    if (size > 1) {
      let pos = false,
        neg = false;
      for (let j = 0; j <= size; j++)
        for (let i = 0; i <= size; i++) {
          if (values[k + j * d + i] > 0) pos = true;
          else neg = true;
        }
      if (!pos) return;
      if (neg) {
        const s = size / 2;
        cell(x, y, s);
        cell(x + s, y, s);
        cell(x, y + s, s);
        cell(x + s, y + s, s);
        return;
      }
    }
    const a = [values[k], values[k + size], values[k + size * (d + 1)], values[k + size * d]];
    const corners = [
      [x, y],
      [x + size, y],
      [x + size, y + size],
      [x, y + size],
    ];
    const poly = [],
      cuts = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4,
        p = corners[i],
        q = corners[j];
      if (a[i] > 0) poly.push(vertex(...p, level));
      if (a[i] > 0 === a[j] > 0) continue;
      const t = a[i] / (a[i] - a[j]);
      const pt = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
      poly.push(vertex(...pt, level));
      cuts.push(pt);
    }
    for (let i = 2; i < poly.length; i++) faces.push(poly[0], poly[i], poly[i - 1]);
    if (cuts.length === 4 && a[0] <= 0) cuts.push(cuts.shift());
    for (let i = 0; i < cuts.length; i += 2) {
      const p = cuts[i],
        q = cuts[i + 1];
      const a = vertex(...p, level, true),
        b = vertex(...q, level, true);
      const c = vertex(...q, level - 1, true),
        d = vertex(...p, level - 1, true);
      faces.push(a, b, c, c, d, a);
    }
  }
  for (let y = 0; y < M; y += 4) for (let x = 0; x < N; x += 4) cell(x, y, 4);
}
const binary = Buffer.concat([
  Buffer.from(new Uint32Array([vertices.length, faces.length]).buffer),
  Buffer.from(new Uint16Array(vertices).buffer),
  Buffer.from(new Uint32Array(faces).buffer),
]);
writeFileSync('public/atlas/relief.gz', gzipSync(binary));
console.log(vertices.length / 3, 'vertices', faces.length / 3, 'faces');

// Plate engraving. Geographic coordinates and coast contours stay independent of the ink.
const scale = 2;
const sheet = createCanvas(w * scale, h * scale),
  ctx = sheet.getContext('2d');
ctx.scale(scale, scale);
function printPlate(ocean) {
  const base = createCanvas(w, h),
    b = base.getContext('2d'),
    pixels = b.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        z = Math.max(0, field[i]);
      const grain = random() * 15 - 7;
      const shade = Math.max(-65, Math.min(40, (elevation(x - 1, y - 1) - elevation(x + 1, y + 1)) * 360));
      const noise = grain + 3 * Math.sin(x * 0.072 + y * 0.03) + 3 * Math.cos(x * 0.04 - y * 0.06);
      const c = ocean ? [37, 74, 75] : [222 - 50 * z, 201 - 76 * z, 152 - 70 * z];
      const l = ocean ? noise + Math.max(-10, field[i] * 17) : noise + shade;
      pixels.data.set([c[0] + l, c[1] + l, c[2] + l, 255], i * 4);
    }
  b.putImageData(pixels, 0, 0);
  ctx.drawImage(base, 0, 0);
  if (ocean) {
    ctx.strokeStyle = 'rgba(207,191,143,.42)';
    ctx.lineWidth = 0.39;
    for (let i = 0; i < 320; i++) {
      const x = random() * w,
        y = random() * h,
        t = random() * 6.28;
      for (let j = 0; j < 5; j++) {
        ctx.beginPath();
        ctx.moveTo(x, y + j * 1.6);
        ctx.bezierCurveTo(
          x + 32,
          y + 45 * Math.sin(t) + j * 3,
          x + 50,
          y + 42 * Math.cos(t) + j * 3,
          x + 92,
          y + j * 1.6,
        );
        ctx.stroke();
      }
    }
  } else {
    ctx.lineWidth = 0.32;
    for (let y = 1; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!land(x, y) || elevation(x, y) < 0.045) continue;
        const dx = elevation(x + 1, y) - elevation(x - 1, y),
          dy = elevation(x, y + 1) - elevation(x, y - 1);
        const slope = Math.hypot(dx, dy);
        if (slope < 0.012) continue;
        const f = Math.min(3, slope * 24) / slope,
          a = x + random(),
          b = y + random();
        ctx.strokeStyle = dx + dy > 0 ? '#412819ab' : '#fff4cac9';
        ctx.beginPath();
        ctx.moveTo(a, b);
        ctx.lineTo(a - dx * f, b - dy * f);
        ctx.stroke();
      }
    const rivers = JSON.parse(readFileSync('public/data/ne_50m_rivers.geojson')).features;
    ctx.strokeStyle = '#30575b99';
    for (const { geometry: g, properties: p } of rivers) {
      if (p.scalerank > 5) continue;
      ctx.lineWidth = p.scalerank < 3 ? 0.68 : 0.4;
      for (const line of g.type === 'LineString' ? [g.coordinates] : g.coordinates) {
        ctx.beginPath();
        for (const [lng, lat] of line) ctx.lineTo(((lng + 180) * w) / 360, ((90 - lat) * h) / 180);
        ctx.stroke();
      }
    }
  }
  ctx.lineWidth = 0.45;
  ctx.strokeStyle = ocean ? '#e4cea75c' : '#66442460';
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    ctx.moveTo((i * w) / 24, 0);
    ctx.lineTo((i * w) / 24, h);
  }
  for (let i = 1; i < 12; i++) {
    ctx.moveTo(0, (i * h) / 12);
    ctx.lineTo(w, (i * h) / 12);
  }
  ctx.stroke();
  const labels = ocean
    ? [
        ['N O R T H', -40, 34],
        ['A T L A N T I C', -40, 30],
        ['O C E A N', -40, 26],
        ['P A C I F I C', -148, 13],
        ['I N D I A N', 80, -21],
        ['O C E A N', 80, -25],
        ['S O U T H   A T L A N T I C', -13, -24],
      ]
    : [
        ['A F R I C A', 18, 12],
        ['E U R O P E', 26, 53],
        ['A S I A', 98, 57],
        ['A U S T R A L I A', 135, -25],
        ['N O R T H', -107, 53],
        ['A M E R I C A', -107, 49],
        ['S O U T H', -57, -9],
        ['A M E R I C A', -57, -13],
      ];
  ctx.textAlign = 'center';
  ctx.fillStyle = ocean ? '#f2dfb9de' : '#4d301cdf';
  ctx.font = 'italic 12px Georgia, serif';
  for (const [t, lng, lat] of labels) ctx.fillText(t, ((lng + 180) * w) / 360, ((90 - lat) * h) / 180);
  writeFileSync('public/atlas/' + (ocean ? 'ocean' : 'land') + '.webp', sheet.toBuffer('image/webp', 89));
}
printPlate(false);
printPlate(true);
