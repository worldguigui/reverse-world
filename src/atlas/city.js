import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Local coordinates are deliberately architectural, independent of globe scale.
export function createCity(id) {
  const london = id === 'london',
    model = new T.Group(),
    parts = [];
  let seed = 63;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stone = 0xd8bb88,
    gold = 0xbf904f,
    ink = 0x393735,
    water = 0x356668,
    light = 0xffdc88;
  function add(g, x, y, z, c, angle = 0) {
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    const color = new T.Color(c),
      rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    g.rotateY(angle);
    g.translate(x, y, z);
    parts.push(g);
  }
  const box = (x, y, z, w, h, d, c, angle) => add(new T.BoxGeometry(w, h, d), x, y, z, c, angle);
  const spire = (x, y, z, r, h, c) => add(new T.ConeGeometry(r, h, 4), x, y + h / 2, z, c, Math.PI / 4);
  const post = (x, y, z, r, h, c) => add(new T.CylinderGeometry(r, r, h, 10), x, y + h / 2, z, c);
  // Stepped plinth, river, embankments and streets.
  for (const [y, w, d, c] of [
    [-0.28, 8.12, 5.76, ink],
    [-0.21, 8.2, 5.83, gold],
    [-0.14, 8.08, 5.7, 0x583a25],
    [-0.07, 8, 5.6, water],
  ])
    box(0, y, 0, w, 0.075, d, c);
  for (let i = 0; i < 180; i++)
    box(
      rand() * 7.7 - 3.85,
      -0.028,
      rand() * 1.45 - 0.56,
      0.04 + rand() * 0.18,
      0.005,
      0.012,
      rand() > 0.5 ? 0x73988b : 0xb8af83,
    );
  for (const [z, d] of [
    [-1.7, 2.2],
    [1.9, 1.8],
  ]) {
    box(0, 0.03, z, 8, 0.16, d, 0x9b8666);
    box(0, 0.12, z, 8, 0.04, d, 0x79756a);
    box(0, 0.165, z + (z < 0 ? 1 : -1) * (d / 2 - 0.055), 8, 0.06, 0.11, stone);
    for (let j = 0; j < 20; j++) {
      const x = j * 0.4 - 3.8;
      post(x, 0.16, z < 0 ? -0.72 : 1.12, 0.012, 0.2, ink);
      box(x, 0.38, z < 0 ? -0.72 : 1.12, 0.05, 0.06, 0.05, light);
    }
  }
  const walls = [0xa48368, 0xb38c65, 0x98715c, 0x855a41, 0xd5b992, 0xb9ad8e];
  function block(x, z, w, d, h, c) {
    box(x, 0.14 + h / 2, z, w, h, d, c);
    box(x, h + 0.15, z, w + 0.04, 0.06, d + 0.04, stone);
    const floors = Math.max(2, Math.floor(h / 0.2)),
      cols = Math.max(2, Math.floor(w / 0.13));
    for (let j = 0; j < floors; j++)
      for (let i = 0; i < cols; i++)
        box(
          x + w * ((i + 0.5) / cols - 0.5),
          0.14 + ((j + 0.5) * h) / floors,
          z + d / 2,
          (w / cols) * 0.53,
          (h / floors) * 0.57,
          0.016,
          rand() > 0.82 ? light : ink,
        );
    for (let j = 0; j < floors; j++)
      for (let i = 0; i < 3; i++)
        box(
          x - w / 2,
          0.14 + ((j + 0.5) * h) / floors,
          z + d * (i - 1) * 0.3,
          0.014,
          (h / floors) * 0.6,
          d * 0.14,
          ink,
        );
    if (london) {
      const roof = new T.CylinderGeometry(0.35, 0.71, 0.21, 4).rotateY(Math.PI / 4).scale(w, 1, d);
      box(x, h + 0.235, z, 0.84 * w, 0.15, d * 0.75, 0x465356);
      add(roof, x, h + 0.26, z, 0x455154);
      box(x + w * 0.32, h + 0.4, z, 0.07, 0.24, 0.08, 0x754533);
    } else {
      box(x, h + 0.24, z, w * 0.76, 0.14, d * 0.8, 0x766358);
      box(x, h + 0.36, z, w * 0.5, 0.12, d * 0.5, stone);
    }
  }
  for (let i = 0; i < 10; i++) {
    const x = i * 0.78 - 3.51;
    block(x, -2.32, 0.68, 0.72, london ? 0.44 + rand() * 0.59 : 0.7 + rand() * 1.7, walls[i % 6]);
    if (!london || Math.abs(x) > 1.96)
      block(x, -1.32, 0.64, 0.61, 0.36 + rand() * (london ? 0.55 : 1.22), walls[(i + 1) % 6]);
    if ((i < 3 || i > 6) && i !== 8) block(x, 2.28, 0.67, 0.75, 0.33 + rand() * 0.4, walls[(i + 3) % 6]);
  }
  if (london) {
    // Palace, pinnacles, four clock dials, belfry, gilt finial.
    box(0.25, 0.59, -1.32, 2.7, 0.9, 0.51, 0xb89058);
    box(0.25, 1.08, -1.32, 2.78, 0.09, 0.6, stone);
    for (let j = 0; j <= 20; j++) {
      const x = -1.1 + 0.135 * j;
      box(x, 0.62, -1.054, 0.064, 0.66, 0.03, ink);
      box(x, 0.6, -1.036, 0.016, 0.68, 0.019, stone);
      if (j % 4 === 0) {
        box(x, 0.72, -1.04, 0.067, 1.17, 0.094, stone);
        spire(x, 1.31, -1.04, 0.065, 0.2, ink);
      }
    }
    const x = -1.42,
      z = -1.13;
    box(x, 1.34, z, 0.5, 2.4, 0.5, 0xba955b);
    for (const k of [-1, 1])
      for (const v of [-1, 1]) {
        box(x + k * 0.235, 1.34, z + v * 0.235, 0.064, 2.4, 0.064, stone);
        spire(x + k * 0.235, 2.54, z + v * 0.235, 0.055, 0.29, gold);
      }
    for (const y of [0.35, 0.94, 1.55, 1.91, 2.48, 2.57]) box(x, y, z, 0.59, 0.06, 0.59, stone);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      for (const [r, offset, c] of [
        [0.216, 0.257, ink],
        [0.177, 0.264, 0xffedba],
      ]) {
        add(new T.CircleGeometry(r, 32), x + Math.sin(a) * offset, 2.2, z + Math.cos(a) * offset, c, a);
      }
      for (const angle of [0.96, -1.12]) {
        const hand = new T.BoxGeometry(0.017, 0.15, 0.018).translate(0, 0.068, 0).rotateZ(angle);
        add(hand, x + Math.sin(a) * 0.273, 2.2, z + Math.cos(a) * 0.273, ink, a);
      }
    }
    spire(x, 2.59, z, 0.435, 0.49, ink);
    box(x, 3.02, z, 0.21, 0.28, 0.21, gold);
    spire(x, 3.17, z, 0.21, 0.59, ink);
    post(x, 3.67, z, 0.017, 0.23, gold);
  } else {
    block(-0.35, -1.22, 0.72, 0.64, 2.8, stone);
    block(1.4, -1.22, 0.67, 0.6, 2.24, 0x807562);
    for (const x of [-0.42, -0.27]) post(x, 3.28, -1.22, 0.014, 0.44, ink);
  }
  // Bridge deck with arches or a red steel truss.
  const bx = 0.82;
  box(bx, 0.224, 0.18, 0.75, 0.12, 2.3, 0x716754);
  for (const s of [-1, 1]) {
    const x = bx + s * 0.36,
      c = london ? 0x6a9482 : 0x963e26;
    box(x, 0.32, 0.18, 0.04, 0.08, 2.31, c);
    for (let i = 0; i < 4; i++) {
      const z = -0.54 + i * 0.49;
      box(x, 0.07, z, 0.12, 0.32, 0.09, stone);
      if (london)
        add(
          new T.TorusGeometry(0.233, 0.029, 6, 18, Math.PI).scale(1, 0.67, 1),
          x,
          0.027,
          z + 0.245,
          c,
          Math.PI / 2,
        );
      else {
        box(x, 0.6, 0.18, 0.04, 0.04, 1.99, c);
        add(new T.BoxGeometry(0.04, 0.04, 0.58).rotateX((i % 2 ? 1 : -1) * 0.6), x, 0.46, z + 0.23, c);
      }
    }
  }
  box(bx, 0.41, 0.54, 0.23, 0.26, 0.46, 0x9c3421);
  for (const y of [0.4, 0.49]) box(bx, y, 0.54, 0.24, 0.052, 0.468, 0x352f28);
  for (let i = 0; i < 26; i++) {
    const x = rand() * 7.65 - 3.8,
      z = i % 2 ? 1.59 : 2.37;
    if (Math.abs(x - 0.8) < 0.45 || (z > 2 && Math.abs(x) > 1.55)) continue;
    post(x, 0.12, z, 0.025, 0.29, 0x5b4931);
    add(
      new T.IcosahedronGeometry(0.16 + rand() * 0.09, 0).scale(0.76, 1.14, 0.76),
      x,
      0.49,
      z,
      rand() > 0.4 ? 0x5f7047 : 0x9b7939,
    );
  }
  for (const x of [-2.65, -0.36, 2.64]) {
    const z = x < 0 ? 0.07 : 0.51;
    box(x, 0.02, z, 0.62, 0.11, 0.19, ink);
    box(x, 0.12, z, 0.36, 0.09, 0.17, stone);
    post(x + 0.1, 0.17, z, 0.03, 0.15, ink);
  }
  const joined = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  const mesh = new T.Mesh(joined, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.position.y = -0.84;
  model.add(mesh);
  model.scale.setScalar(0.233);
  return model;
}
