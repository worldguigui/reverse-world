import * as T from 'three';

// Each print has its own fold along the page, in front of the London skyline.
export function thames(root, mesh) {
  const group = new T.Group();
  root.add(group);
  const ink = '#252526',
    paper = '#efd5a1',
    red = '#9a3426';
  function print(w, h, x, z, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * 220);
    canvas.height = Math.round(h * 220);
    const c = canvas.getContext('2d');
    let seed = 1966;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const rect = (x, y, w, h, color) => {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    };
    const path = (d, color, stroke = ink, size = 3) => {
      const p = new Path2D(d);
      if (color) {
        c.fillStyle = color;
        c.fill(p);
      }
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = size;
        c.stroke(p);
      }
    };
    draw(c, rect, path, random);
    c.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < (canvas.width * canvas.height) / 8; i++)
      rect(
        random() * canvas.width,
        random() * canvas.height,
        random() * 5,
        2,
        random() < 0.5 ? '#fff0ce33' : '#150d0a44',
      );
    const leaf = mesh(group, new T.PlaneGeometry(w, h), 0xffffff, x, h / 2, z, canvas);
    leaf.material.emissiveMap = leaf.material.map;
    leaf.material.emissive.setScalar(0.4);
    return leaf;
  }
  print(7.4, 0.55, 0, 0.96, (c, r, p, rand) => {
    let edge = 'M0 115';
    for (let x = 0; x < 1630; x += 5) edge += ' L' + x + ' ' + (20 + Math.sin(x / 43) * 7 + rand() * 8);
    p(edge + ' L1628 118 Z', '#41605c', paper, 6);
    for (let i = 0; i < 580; i++)
      r(rand() * 1600, 36 + rand() * 78, rand() * 47, 1 + rand() * 2, [paper, '#888765', '#192f32'][i % 3]);
  });
  const boat = print(2.52, 1.38, -1.94, 1.16, (c, r, p) => {
    p('M28 202 L374 205 L523 179 L480 263 L107 274 Q62 265 28 202Z', ink, paper, 8);
    p('M74 242 Q300 262 492 231 L479 260 L109 271Z', red);
    p('M42 218 Q300 240 510 193', null, paper, 4);
    r(124, 144, 270, 58, paper);
    r(114, 136, 290, 10, ink);
    for (let x = 134; x < 389; x += 33) {
      r(x, 153, 25, 32, ink);
      r(x + 3, 156, 17, 19, '#b58345');
    }
    r(264, 85, 89, 52, paper);
    r(252, 79, 111, 10, ink);
    for (let x = 273; x < 348; x += 26) r(x, 95, 18, 25, '#38433f');
    r(181, 55, 44, 81, ink);
    r(185, 72, 36, 40, red);
    r(185, 94, 36, 6, paper);
    p('M85 202V57 L165 137 M85 62L28 195 M335 81L389 27L462 187 M389 25V198', null, ink, 4);
    p('M389 24L318 12L342 32L313 42L389 52Z', red, paper, 3);
    for (const x of [86, 422]) {
      c.beginPath();
      c.arc(x, 200, 17, 0, Math.PI * 2);
      c.strokeStyle = paper;
      c.lineWidth = 9;
      c.stroke();
      c.setLineDash([12, 14]);
      c.strokeStyle = red;
      c.stroke();
      c.setLineDash([]);
    }
    for (let i = 0; i < 12; i++) r(40 + i * 31, 279 + (i % 3) * 5, 54, 3, '#36615a');
  });
  print(1.62, 1.82, 2.85, 1.38, (c, r, p) => {
    p('M131 358V90 Q201 28 287 90V358Z', red, paper, 8);
    r(144, 97, 130, 35, paper);
    c.fillStyle = ink;
    c.font = 'bold 21px Georgia';
    c.fillText('TELEPHONE', 147, 122, 124);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 7; j++) {
        r(148 + i * 42, 148 + j * 27, 34, 22, ink);
        r(151 + i * 42, 152 + j * 27, 27, 15, '#ba966b');
      }
    r(54, 103, 11, 253, ink);
    r(44, 268, 31, 101, ink);
    p('M36 104L24 42H95L82 104Z', '#ffd77c', ink, 8);
    p('M13 42L56 11L100 42Z', ink);
    r(56, 42, 5, 65, ink);
    r(8, 350, 338, 26, ink);
    r(8, 348, 338, 6, paper);
  });
  let x = boat.position.x;
  return (progress, goal, speed) => {
    group.visible = Number.isFinite(goal) && progress > 0;
    if (!group.visible) return false;
    group.position.y = 0.34;
    group.scale.y = progress;
    x += (goal - x) * speed;
    boat.position.x = x;
    return Math.abs(goal - x) > 0.002;
  };
}
