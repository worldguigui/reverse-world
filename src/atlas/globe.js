import * as T from 'three';
import { gunzipSync } from 'fflate';
import { classify, engrave } from './coast.js';

const rad = Math.PI / 180;
export function onSphere(lat, lng, r = 1) {
  const a = lng * rad,
    b = lat * rad;
  return new T.Vector3(r * Math.cos(b) * Math.sin(a), r * Math.sin(b), r * Math.cos(b) * Math.cos(a));
}

// The little-endian mesh stores longitude, latitude and layer in 6 bytes per vertex.
// Side faces have separate vertices so the paper edges catch a different light.
export function decodeRelief(bytes) {
  // Some static servers already advertise .gz as Content-Encoding: gzip.
  const data = bytes[0] === 31 && bytes[1] === 139 ? gunzipSync(bytes) : bytes;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const n = view.getUint32(0, true),
    m = view.getUint32(4, true);
  if (8 + 2 * n + 4 * m !== data.length || n % 3 || m % 3) throw Error('地形数据无效');
  const pos = new Float32Array(n),
    uv = new Float32Array((n / 3) * 2),
    tint = new Float32Array(n);
  const r = [0.9996, 1.006, 1.01, 1.014, 1.019, 1.024];
  const p = new T.Vector3();
  for (let i = 0; i < n; i += 3) {
    const u = view.getUint16(8 + i * 2, true) / 65535,
      v = view.getUint16(10 + i * 2, true) / 65535;
    const band = view.getUint16(12 + i * 2, true),
      level = band % 16;
    const a = (u - 0.5) * Math.PI * 2,
      b = (0.5 - v) * Math.PI;
    p.set(Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a))
      .multiplyScalar(r[level])
      .toArray(pos, i);
    uv[(i / 3) * 2] = u;
    uv[(i / 3) * 2 + 1] = 1 - v;
    if (band >= 16) tint.set([0.44, 0.3, 0.19], i);
    else tint.set([1, 1, 1], i);
  }
  const g = new T.BufferGeometry();
  g.setIndex(
    new T.BufferAttribute(
      new Uint32Array(data.buffer.slice(data.byteOffset + 8 + 2 * n, data.byteOffset + data.length)),
      1,
    ),
  );
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setAttribute('color', new T.BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
}

function meridian() {
  const holder = new T.Group();
  // A tilted semi-annulus with engraved degree divisions.
  const cv = document.createElement('canvas');
  cv.width = 2048;
  cv.height = 2048;
  const ctx = cv.getContext('2d');
  ctx.translate(1024, 1024);
  const gold = ctx.createLinearGradient(-850, -900, 950, 650);
  ['#442c19', '#91653d', '#ffeeaf', '#b47d39', '#ffdda0', '#674428', '#efd399'].forEach((c, i) =>
    gold.addColorStop(i / 6, c),
  );
  ctx.fillStyle = gold;
  ctx.fillRect(-1024, -1024, 2048, 2048);
  const family = getComputedStyle(document.documentElement)
    .getPropertyValue('--au-font-family-numeric')
    .trim();
  ctx.font = 'bold 19px ' + (family || 'system-ui');
  ctx.fillStyle = '#322111';
  ctx.textAlign = 'center';
  for (let i = 0; i < 360; i++) {
    ctx.fillRect(-1, -982, i % 5 === 0 ? 3 : 1.4, i % 5 === 0 ? 17 : 9);
    if (i % 10 === 0) ctx.fillText(Math.abs(90 - i) + '°', 0, -941);
    ctx.rotate(rad);
  }
  const texture = new T.CanvasTexture(cv);
  texture.colorSpace = T.SRGBColorSpace;
  const scale = new T.Mesh(
    new T.RingGeometry(1.026, 1.097, 256, 1, -Math.PI / 2, Math.PI),
    new T.MeshBasicMaterial({ map: texture, side: T.DoubleSide }),
  );
  holder.add(scale);
  const brass = new T.MeshPhongMaterial({ color: 0xc19759, specular: 0xffedbe, shininess: 18 });
  for (const radius of [1.026, 1.097]) {
    const edge = new T.Mesh(new T.TorusGeometry(radius, 0.005, 8, 180, Math.PI), brass);
    edge.rotation.z = -Math.PI / 2;
    holder.add(edge);
  }
  for (const sign of [-1, 1]) {
    const pin = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.14, 20), brass);
    pin.position.y = sign * 1.06;
    holder.add(pin);
    const ball = new T.Mesh(new T.SphereGeometry(0.038, 24, 16), brass);
    ball.position.y = sign * 1.125;
    holder.add(ball);
  }
  holder.rotation.z = -0.24;
  const stand = new T.Group();
  stand.add(holder);
  const walnut = new T.MeshPhongMaterial({ color: 0x482313, specular: 0xb37644, shininess: 24 });
  // Turned profiles share a vertical axis under the lowest point of the meridian.
  function turn(material, profile) {
    const points = profile.map(([r, h]) => new T.Vector2(r, h));
    const part = new T.Mesh(new T.LatheGeometry(points, 96), material);
    part.rotation.x = 0.16;
    part.position.y = -1.44;
    stand.add(part);
  }
  turn(walnut, [
    [0, 0],
    [0.41, 0],
    [0.44, 0.015],
    [0.44, 0.042],
    [0.416, 0.058],
    [0.39, 0.06],
    [0.375, 0.082],
    [0.34, 0.1],
    [0.19, 0.116],
    [0.16, 0.135],
    [0.12, 0.15],
    [0, 0.15],
  ]);
  turn(brass, [
    [0.44, 0.018],
    [0.447, 0.024],
    [0.447, 0.032],
    [0.44, 0.038],
    [0.44, 0.018],
  ]);
  turn(brass, [
    [0.37, 0.08],
    [0.38, 0.087],
    [0.37, 0.094],
    [0.34, 0.096],
  ]);
  turn(brass, [
    [0, 0.14],
    [0.17, 0.14],
    [0.17, 0.16],
    [0.12, 0.18],
    [0.085, 0.19],
    [0.08, 0.21],
    [0.105, 0.23],
    [0.105, 0.25],
    [0.07, 0.27],
    [0.054, 0.33],
    [0.085, 0.35],
    [0.085, 0.375],
    [0, 0.38],
  ]);
  const shade = document.createElement('canvas');
  shade.width = shade.height = 128;
  const pen = shade.getContext('2d');
  const falloff = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  falloff.addColorStop(0, '#100701');
  falloff.addColorStop(0.6, '#100701db');
  falloff.addColorStop(1, '#10070100');
  pen.fillStyle = falloff;
  pen.fillRect(0, 0, 128, 128);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.23, 0.21),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(shade),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.position.set(0.025, -1.456, -0.5);
  stand.add(shadow);
  return stand;
}

export async function createGlobe(raster, progress = () => {}, miniature = false) {
  const root = new T.Group(),
    earth = new T.Group();
  if (raster) {
    const { TerrainGrid } = await import('../core/raster.js');
    await progress(28);
    const grid = await TerrainGrid.fromPNG(raster.dataUrl);
    if (raster.maskDataUrl) {
      grid.applyMaskPNG(raster.maskDataUrl);
      grid.renderColor();
    }
    await progress(48);
    const geometry = new T.SphereGeometry(
      1,
      Math.min(768, Math.max(96, grid.w)),
      Math.min(384, Math.max(48, grid.h)),
    );
    const labels = classify(grid);
    await progress(64);
    engrave(grid, labels);
    await progress(82);
    const { position, uv } = geometry.attributes;
    const v = new T.Vector3();
    for (let j = 0; j < position.count; j++) {
      const y = Math.min(grid.h - 1, Math.floor((1 - uv.getY(j)) * grid.h));
      const x = y === 0 || y === grid.h - 1 ? 0 : Math.floor(uv.getX(j) * grid.w) % grid.w;
      const i = y * grid.w + x;
      if (labels[i] === 2) {
        const level = Math.min(5, Math.floor(Math.sqrt(Math.max(0, grid.height[i])) * 6));
        v.fromBufferAttribute(position, j).multiplyScalar(1.006 + level * 0.004);
        position.setXYZ(j, v.x, v.y, v.z);
      }
    }
    geometry.computeVertexNormals();
    const map = new T.CanvasTexture(grid.colorCanvas);
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = T.RepeatWrapping;
    const surface = new T.Mesh(geometry, new T.MeshLambertMaterial({ map, alphaTest: 0.5 }));
    surface.rotation.y = -Math.PI / 2;
    earth.add(surface);
    root.add(earth, meridian());
    return { root, earth };
  }
  const loader = new T.TextureLoader();
  const portions = new Map();
  let last = 19;
  function report(name, fraction) {
    portions.set(name,fraction);
    const n=Math.floor(20+[...portions.values()].reduce((a,b)=>a+b,0)*24);
    if (n<=last) return;
    last=n;
    progress(n,n===92?'正在组装地球仪':'正在加载地球仪');
  }
  async function download(name) {
    const response=await fetch('./atlas/'+name);
    if (!response.ok) throw Error('下载失败 · '+name);
    const length=Number(response.headers.get('content-length'));
    if (!response.body || !length || response.headers.has('content-encoding')) return response.blob();
    const reader=response.body.getReader(), chunks=[];
    let size=0;
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      chunks.push(value);
      size+=value.length;
      report(name,.95*size/length);
    }
    return new Blob(chunks,{type:response.headers.get('content-type')||''});
  }
  async function plate(name) {
    const file=name+'.webp';
    const url=miniature?'./atlas/'+file:URL.createObjectURL(await download(file));
    let map;
    try { map=await loader.loadAsync(url); }
    finally { if (!miniature) URL.revokeObjectURL(url); }
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    map.wrapS = T.RepeatWrapping;
    if (!miniature) report(file,1);
    return map;
  }
  if (miniature) {
    const ball = new T.Mesh(new T.SphereGeometry(1,96,64),
      new T.MeshPhongMaterial({map:await plate('mini-globe'),specular:0x172220}));
    ball.rotation.y=-Math.PI/2;
    earth.add(ball);
    root.add(earth,meridian());
    return {root,earth};
  }
  const [sea, land, geometry] = await Promise.all([
    plate('ocean'),
    plate('land'),
    download('relief.gz').then(async (r) => {
      const relief = decodeRelief(new Uint8Array(await r.arrayBuffer()));
      report('relief.gz',1);
      return relief;
    }),
  ]);
  const globe = new T.Mesh(
    new T.SphereGeometry(1, 192, 96),
    new T.MeshPhongMaterial({ map: sea, specular: 0x172220, shininess: 18 }),
  );
  globe.rotation.y = -Math.PI / 2;
  earth.add(
    globe,
    new T.Mesh(geometry, new T.MeshLambertMaterial({ map: land, vertexColors: true, side: T.DoubleSide })),
  );
  root.add(earth, meridian());
  return { root, earth };
}
