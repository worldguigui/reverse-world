import { defaultLayers, poseFor, ease } from '../core/scenery.js';
import { library } from '../core/prints.js';
import * as T from 'three';

// Atlas cells are arranged in two columns, three rows per sheet.
export const plates = ['london', 'chicago', 'vienna', 'paris', 'island', 'don',
  'wales', 'mons', 'paulo', 'ushuaia', 'south', 'archive'];

export function plateIndex(site) {
  const i = plates.indexOf(site);
  return i < 0 ? plates.length - 1 : i;
}

export async function loadPlate(site,thumbnail=false) {
  const index = plateIndex(site);
  const image = new Image();
  image.src = './atlas/folio-' + Math.floor(index / 6) + (thumbnail?'.webp':'.png');
  await image.decode();
  const w = Math.floor(image.width / 2), h = Math.floor(image.height / 3);
  const ctx = surface(w, h);
  ctx.drawImage(image, index % 2 * w, Math.floor(index % 6 / 2) * h, w, h, 0, 0, w, h);
  // Remove the printer's registration colour before mipmapping the cut edges.
  const pixels = ctx.getImageData(0, 0, w, h);
  const rgba = pixels.data;
  for (let i = 0; i < rgba.length; i += 4) {
    const spill = Math.min(rgba[i], rgba[i + 2]) - rgba[i + 1];
    if (spill > 90) rgba[i + 3] = 0;
    else if (spill > 28) rgba[i + 2] = rgba[i + 1];
  }
  ctx.putImageData(pixels, 0, 0);
  return ctx.canvas;
}

function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d');
}

// The irregular tear is shared by both sides of each cut.
function cutLayers(image, seed, london) {
  const { width: w, height: h } = image;
  const seams = [0.61, 0.82].map((level, j) =>
    Array.from({ length: w }, (_, x) => Math.floor(h * level +
      (london && j === 1 ? -44 * Math.exp(-(((x - 250) / 68) ** 2)) : 0) +
      21 * Math.sin(x / 90 + j) + 3 * Math.sin(x / 12) + 2 * Math.sin(x * 24.7 + seed))));
  return [0, 1, 2].map((layer) => {
    const ctx = surface(w, h);
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, w, h);
    for (let x = 0; x < w; x++) {
      const top = seams[layer - 1]?.[x] ?? 0;
      const bottom = seams[layer]?.[x] ?? h;
      for (let y = 0; y < h; y++) {
        const i = 4 * (y * w + x);
        if (y < top || y >= bottom + 30) pixels.data[i + 3] = 0;
        else if (layer && y < top + 1) pixels.data.set([255, 233, 190], i);
      }
    }
    ctx.putImageData(pixels, 0, 0);
    return ctx.canvas;
  });
}

// A pair of bookplates, printed on the reverse of the city spread.
function frontispiece(ctx, site, plate) {
  const gold = '#906234', ink = '#39281c', red = '#773829';
  ctx.textAlign = 'center';
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2;
  for (const x of [384, 1152]) {
    ctx.strokeRect(x - 342, 40, 684, 816);
    ctx.strokeRect(x - 334, 48, 668, 800);
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
      ctx.save();
      ctx.translate(x + dx * 334, 448 + dy * 400);
      ctx.scale(-dx, -dy);
      ctx.fillStyle = gold;
      for (let axis = 0; axis < 2; axis++) {
        ctx.beginPath();
        ctx.moveTo(0, 104);
        ctx.bezierCurveTo(4, 52, 56, 69, 38, 32);
        ctx.bezierCurveTo(21, 3, 1, 47, 26, 42);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(35, 5, 62, 2);
        ctx.quadraticCurveTo(29, 24, 0, 0);
        ctx.fill();
        ctx.transform(0, 1, 1, 0, 0, 0);
      }
      ctx.restore();
    }
  }
  function ornament(x, y, length) {
    for (const mirror of [-1, 1]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(mirror, 1);
      ctx.strokeStyle = gold;
      ctx.fillStyle = red;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(7, 0);
      ctx.lineTo(0, 10);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.bezierCurveTo(75, -46, 68, 22, 34, 7);
      ctx.bezierCurveTo(21, -2, 54, -9, 89, 0);
      ctx.lineTo(length, 0);
      ctx.stroke();
      ctx.restore();
    }
  }
  // Fine rays and a sepia impression of this location's own silhouette.
  ctx.save();
  ctx.translate(384, 394);
  ctx.strokeStyle = '#a17b4855';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 144; i++) {
    ctx.rotate(Math.PI / 72);
    ctx.beginPath();
    ctx.moveTo(80, 0);
    ctx.lineTo(i % 2 ? 210 : 222, 0);
    ctx.stroke();
  }
  ctx.strokeStyle = gold;
  ctx.beginPath();
  ctx.arc(0, 0, 192, 0, Math.PI * 2);
  ctx.stroke();
  ctx.filter = 'grayscale(1) sepia(.82) contrast(1.18)';
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(plate, -290, -184, 580, 388);
  ctx.restore();
  ctx.fillStyle = red;
  ctx.font = '30px Georgia, serif';
  ctx.fillText('A T L A S    ·    1 9 9 9', 384, 138);
  ctx.fillStyle = ink;
  ctx.font = '76px Georgia, serif';
  ctx.fillText(site.en || site.name, 384, 658, 555);
  ornament(384, 706, 205);
  ctx.font = '40px SimSun, serif';
  ctx.fillText([site.country, site.name].filter(Boolean).join('  ·  '), 384, 784, 520);
  ctx.fillStyle = red;
  ctx.font = 'italic 96px Georgia, serif';
  ctx.fillText('Contents', 1152, 166);
  ornament(1152, 206, 226);
  ornament(1152, 808, 138);
}

function paper(site, seed, plate) {
  const ctx = surface(1536, 896);
  const wash = ctx.createLinearGradient(0, 0, 1536, 0);
  for (const [x, c] of [[0,'#a77c4f'], [.05,'#dec59b'], [.42,'#f3e2bf'],
    [.5,'#8a603f'], [.56,'#ead6af'], [.94,'#e6cba2'], [1,'#ac845b']]) wash.addColorStop(x,c);
  ctx.fillStyle = wash;
  ctx.fillRect(0,0,1536,896);
  // Etched street blocks and contour lines on the endpaper.
  ctx.save();
  ctx.translate(768, 350);
  ctx.rotate(-0.34);
  ctx.strokeStyle = '#59422d4a';
  for (let y = -800; y < 1000; y += 42) {
    for (let x = -1000; x < 1000; x += 86) {
      ctx.strokeRect(x + 29 * Math.sin(y / 180), y, 78, 35);
      ctx.strokeRect(x + 29 * Math.sin(y / 180) + 4, y + 4, 70, 27);
    }
  }
  ctx.restore();
  for (let n = 0; n < 35; n++) {
    ctx.beginPath();
    for (let x = 0; x <= 1536; x += 8)
      ctx.lineTo(x, 470 + n * 4 + 95 * Math.sin(x / 200 + seed + n / 90));
    ctx.stroke();
  }
  if (plate) {
    ctx.globalAlpha = .96;
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, 1536, 896);
    ctx.globalAlpha = 1;
    frontispiece(ctx, site, plate);
    return ctx.canvas;
  }
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#664f35';
  for (const x of [28, 795]) {
    ctx.strokeRect(x, 26, 712, 844);
    ctx.strokeRect(x + 7, 33, 698, 830);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#382818';
  ctx.font = 'bold 76px Georgia, serif';
  ctx.fillText(site.en || site.name, 384, 799, 614);
  ctx.fillStyle = '#7b2820';
  ctx.font = 'bold 65px SimSun, serif';
  const place = site.country ? site.country + '  ·  ' + site.name : site.name;
  ctx.fillText(place, 1152, 797, 600);
  return ctx.canvas;
}

// The exposed left and right pages stay on the book. One flexible leaf
// carries the right half of the map on its face and the left index on its back.
function bindPages(root, mesh, site, seed, plate) {
  const map = paper(site, seed);
  const index = paper(site, seed, plate);
  const width = 3.965, depth = 4.59, strips = 48, rows = 8;
  function half(image, side, moving = false) {
    const ctx = surface(768, 896);
    ctx.drawImage(image, side > 0 ? 768 : 0, 0, 768, 896, 0, 0, 768, 896);
    const geometry = new T.PlaneGeometry(width, depth, strips, rows);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(side * width / 2, 0, 0);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      position.setY(i, .105 * Math.sin(Math.abs(position.getX(i)) * .792));
      if (moving && side < 0) uv.setX(i, 1 - uv.getX(i));
    }
    geometry.computeVertexNormals();
    const page = mesh(root, geometry, 0xffffff, 0, moving ? .14 : .12, 0, ctx.canvas);
    if (moving) {
      page.material.side = side > 0 ? T.FrontSide : T.BackSide;
      page.frustumCulled = false;
    }
    return page;
  }
  half(map, -1);
  half(index, 1);
  const front = half(map, 1, true);
  const back = half(index, -1, true);
  const pos = front.geometry.attributes.position;
  back.geometry.setAttribute('position', pos);
  back.geometry.setAttribute('normal', front.geometry.attributes.normal);
  let last;
  return (progress) => {
    if (last === progress) return;
    last = progress;
    const angle = progress * Math.PI;
    for (let row = 0; row <= rows; row++) {
      let x = 0, y = 0;
      for (let i = 0; i <= strips; i++) {
        const u = i / strips;
        // Integrate the tangent along each strip to bend without stretching.
        const bend = Math.sin(angle) * (.95 * (.5 - u) + .22 * (row / rows - .5));
        if (i) {
          x += Math.cos(angle + bend) * width / strips;
          y += Math.sin(angle + bend) * width / strips;
        }
        pos.setXY(row * (strips + 1) + i, x, y + .105 * Math.sin(u * Math.PI));
      }
    }
    pos.needsUpdate = true;
    front.geometry.computeVertexNormals();
  };
}

// Traced profiles of the launch, embankment and street corner in the opening
// chapter. Other locations use a torn newsprint edge in the same print stock.
const profiles = {
  ev_jurk20bt: [[0,138],[40,110],[46,60],[74,30],[126,12],[201,26],[239,85],[253,125],[305,147],[385,159],[434,120],[494,107],[540,113]],
  ev_jurkirrd: [[0,43],[70,32],[122,8],[190,16],[266,41],[312,81],[379,134],[417,122],[427,34],[436,18],[447,102],[505,58],[540,36]],
  ev_66rblaz: [[0,36],[95,15],[129,24],[143,8],[248,18],[264,35],[316,67],[324,97],[405,132],[419,102],[455,78],[466,34],[540,21]],
};
profiles.ev_66raee9 = profiles.ev_66rblaz;

function printScene(ctx, item, image, active, fallback) {
  const profile = image && !item.sceneImage && profiles[item.id];
  const rand = x => Math.abs(Math.sin(x * 931.14) % 1);
  const seed = item.index + 1;
  const edge = new Path2D();
  let section = 1;
  for (let x = 7; x < 534; x += 3) {
    let y = 35 + 12*Math.sin(x*.032 + seed) + 16*Math.cos(x*.012);
    if (profile) {
      while (profile[section][0] < x) section++;
      const [a, b] = profile[section-1], [c, d] = profile[section];
      y = b + (d-b)*(x-a)/(c-a);
    }
    edge.lineTo(x, y + rand(seed+x)*10);
  }
  edge.lineTo(530, 279);
  edge.lineTo(12, 279);
  edge.closePath();
  ctx.clearRect(0,0,540,330);
  ctx.save();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#f3dfb9';
  ctx.stroke(edge);
  ctx.fillStyle = '#dfcba7';
  ctx.fill(edge);
  ctx.clip(edge);
  ctx.filter = active ? 'sepia(20%) saturate(118%) brightness(125%)' :
    'grayscale(90%) sepia(60%) contrast(110%) brightness(116%)';
  ctx.drawImage(image || fallback, 0, 0, 540, 280);
  ctx.restore();
  ctx.fillStyle = active ? '#792d22' : '#efe0be';
  ctx.fillRect(12, 265, 518, 60);
  ctx.fillStyle = active ? '#ffe6ba' : '#392719';
  ctx.textAlign = 'center';
  ctx.font = 'bold 40px KaiTi, SimSun, serif';
  ctx.fillText(item.title, 271, 309, 464);
}

export async function loadScenery(site, config, assets) {
  async function bitmap(id) {
    if (!assets?.[id]?.src) return null;
    const image = new Image();
    image.src = assets[id].src;
    try { await image.decode(); return image; } catch { return null; }
  }
  const layers = config?.layers ?? defaultLayers;
  const images = new Map(await Promise.all([...new Set(layers.map(l=>l.asset).filter(Boolean))]
    .map(async id=>[id,await bitmap(id)])));
  let plate = await bitmap(config?.background);
  if (plate) {
    // Keep the original pixel coordinates of extracted atlas cells for the tear seams.
    const native = assets[config.background].atlasCell && Math.max(plate.width,plate.height)<=1200;
    const ctx = native ? surface(plate.width,plate.height) : surface(1200,720);
    ctx.drawImage(plate,0,0,ctx.canvas.width,ctx.canvas.height);
    plate = ctx.canvas;
  } else plate = await loadPlate(site.plate ?? site.id);
  return {plate, layers, images};
}

export function createCity(site, plate, settings = defaultLayers, images = new Map()) {
  const root = new T.Group();
  const seed = Array.from(site.id).reduce((v, c) => v + c.codePointAt(0), 0);
  function mesh(parent, geometry, color, x, y, z, image) {
    const map = image ? new T.CanvasTexture(image) : null;
    if (map) {
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
    }
    const obj = new T.Mesh(geometry, new T.MeshStandardMaterial({
      color, map, side: T.DoubleSide, alphaTest: 0.45, roughness: 0.89,
    }));
    obj.position.set(x,y,z);
    obj.castShadow = obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }
  const cover = [0x27463e, 0x542729, 0x29384a][seed % 3];
  mesh(root, new T.BoxGeometry(8.2,.16,4.85), cover,0,-.22,0);
  for (const side of [-1,1]) {
    for (let i = 0; i < 6; i++)
      mesh(root,new T.BoxGeometry(3.97 - i*.01,.038,4.64 - i*.012),
        i % 2 ? 0xd4b586 : 0x95704c,side*2,-.132 + i*.038,0);
    for (const edge of [-1,1])
      mesh(root,new T.BoxGeometry(.38,.19,.4),0xba8d45,side*3.93,-.21,edge*2.23);
  }
  const turn = bindPages(root, mesh, site, seed, plate);
  mesh(root,new T.BoxGeometry(.22,.025,1.06),0x832429,0,.155,2.17);

  const cuts = cutLayers(plate, seed, (site.plate ?? site.id) === 'london');
  const layers = settings.map((layer, i) => {
    const image = layer.asset ? images.get(layer.asset) : cuts[layer.cut];
    const depth = Math.min(2,i);
    const hinge = new T.Group();
    root.add(hinge);
    hinge.position.set(0,.17, -1.06 + depth*.86);
    const h = layer.asset ? library[layer.asset]?.height ?? 2 : 4.58;
    // The front strips overlap in projection, with space between the paper leaves.
    const leaf = mesh(hinge,new T.PlaneGeometry(layer.asset && image ? h*image.width/image.height : 7.57,h),
      0xffffff,0,layer.asset ? h/2 : h/2-.72+layer.cut*.26,0,image);

    leaf.material.emissiveMap = leaf.material.map;
    leaf.material.emissive.setScalar(.38);
    return {hinge, leaf, depth, base:leaf.position.y, missing:!image};
  });
  root.userData.pick = ray => {
    for (const hit of ray.intersectObjects(layers.map(p=>p.leaf),false)) {
      const leaf=hit.object;
      if (!leaf.visible || !leaf.material.opacity) continue;
      const image=leaf.material.map.image;
      if (!leaf.userData.alpha) {
        const ctx=surface(image.width,image.height);
        ctx.drawImage(image,0,0);
        leaf.userData.alpha=ctx.getImageData(0,0,image.width,image.height).data;
      }
      const pixel=Math.floor((1-hit.uv.y)*image.height)*image.width+Math.floor(hit.uv.x*image.width);
      if (leaf.userData.alpha[4*pixel+3]>80) return leaf.userData.layer;
    }
  };
  root.userData.pose = (config, shot, elapsed, duration) => {
    let running=false;

    layers.forEach((part,i) => {
      const {leaf,base} = part;
      const to = {tilt:0,turn:0,opacity:1,tint:'#ffffff',...poseFor(config?.layers[i] ?? settings[i],shot)};
      to.z ??= -1.06+part.depth*.86;
      if (part.shot !== shot) {
        part.shot = shot;
        part.from = part.current ?? to;
        part.color = part.current ? leaf.material.color.clone() : new T.Color(to.tint);
        part.target = new T.Color(to.tint);
      }
      const ms=to.ms ?? duration;
      const progress=ms ? ease(elapsed/ms,shot.ease) : 1;
      if (progress<1) running=true;
      const mix = key => T.MathUtils.lerp(part.from[key],to[key],progress);
      part.current = {tilt:mix('tilt'),turn:mix('turn'),opacity:mix('opacity'),z:mix('z'),x:mix('x'),y:mix('y'),angle:mix('angle'),scale:mix('scale')};
      part.hinge.position.z = part.current.z;
      leaf.userData.layer = settings[i].id;
      leaf.position.set(part.current.x,base+part.current.y,0);
      const {tilt,turn,angle,opacity} = part.current;
      leaf.rotation.set(...[tilt,turn,angle].map(T.MathUtils.degToRad));
      leaf.material.color.lerpColors(part.color,part.target,progress);
      leaf.material.opacity=opacity;
      if (leaf.material.transparent !== (opacity<1)) {
        leaf.material.transparent=opacity<1;
        leaf.material.needsUpdate=true;
      }
      leaf.material.alphaTest=.45*opacity;
      leaf.material.depthWrite=opacity>=1;
      leaf.scale.setScalar(part.current.scale);
      leaf.visible = !part.missing && !to.hidden && opacity>0;
    });
    return running;
  };
  // Keep the city and its camera in place when leafing through a chapter.
  let labelsOnly = false;
  const scenes = Array.from({length: 3}, () => {
    const hinge = new T.Group();
    root.add(hinge);
    const ctx = surface(540, 330);
    const print = mesh(hinge, new T.PlaneGeometry(2.58, 1.58), 0xffffff, 0, .79, 0, ctx.canvas);
    print.material.emissiveMap = print.material.map;
    print.material.emissive.setScalar(.45);
    hinge.visible = false;
    return { hinge, print, ctx, lift: 0, target: 0 };
  });
  root.userData.scenes = scenes;
  root.userData.display = (items, selected, images, take) => {
    labelsOnly = take;
    const previous = new Map(scenes.filter(s => s.id).map(s =>
      [s.id, { x: s.hinge.position.x, lift: s.lift }]));
    // Reserve the requested slot for the current location first. Adjacent
    // clippings at the same place still need distinct, clickable positions.
    const layout = new Map();
    const free = [-1,0,1];
    const priority = [...items].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected));
    for(const entry of priority){
      const slot = ['left','middle','right'].indexOf(entry.place?.slot)-1;
      if(!free.includes(slot)) continue;
      layout.set(entry.id,slot);
      free.splice(free.indexOf(slot),1);
    }
    scenes.forEach((slot, i) => {
      const item = items[i];
      slot.id = item?.id;
      if (!item) return;
      const active = item.id === selected;
      const position = layout.size ? (layout.get(item.id) ?? free.shift()) : i - (items.length - 1) / 2;
      const before = previous.get(item.id);
      slot.x = position * 2.34;
      slot.lift = before?.lift ?? 0;
      slot.hinge.position.set(before?.x ?? slot.x, .23, 1.22 - Math.abs(position)*.22);
      slot.arrival = previous.size && !before ? 0 : 1;
      slot.hinge.rotation.y = -position * .18;
      slot.print.rotation.z = -position * .055;
      slot.target = active ? 1 : 0;
      if(labelsOnly){
        slot.ctx.clearRect(0,0,540,330);
        slot.hinge.position.setY(.39).setZ(1.5);
        slot.ctx.fillStyle=active?'#792d22':'#f1deb5';
        slot.ctx.fillRect(46,266,448,60);
        slot.ctx.fillStyle=active?'#ffebc2':'#392719';
        slot.ctx.font='bold 37px KaiTi, SimSun, serif';
        slot.ctx.textAlign='center';
        slot.ctx.fillText(item.title,270,309,420);
      }else printScene(slot.ctx, item, images[i], active, plate);
      slot.print.material.map.needsUpdate = true;
    });
  };
  root.userData.open = (t, flip = 0, speed = 1) => {
    turn(T.MathUtils.smoothstep(flip, .34, 1));
    const fold = T.MathUtils.smoothstep(flip, 0, .34);
    t *= 1 - fold;
    let moving = false;
    for (const slot of scenes) {
      const { hinge } = slot;
      hinge.visible = !!slot.id && fold < 1;
      if (!hinge.visible) continue;
      slot.lift += (slot.target - slot.lift) * speed;
      if (Math.abs(slot.target - slot.lift) > .002) moving = true;
      hinge.position.x += (slot.x - hinge.position.x) * speed;
      slot.arrival += (1 - slot.arrival) * speed;
      if (Math.abs(slot.x - hinge.position.x) > .002 || slot.arrival < .998) moving = true;
      const size = labelsOnly ? 1 : .84 + slot.lift * .25;
      const progress = T.MathUtils.smoothstep(t, .35, 1);
      hinge.rotation.x = (1-progress)*1.53 + .065;
      hinge.scale.set(size, size * progress * slot.arrival * (1 - fold), size);
    }
    layers.forEach(({hinge,depth:i}) => {
      const progress = T.MathUtils.smoothstep(t, .12*i, .7+.1*i);
      hinge.rotation.x = (1-progress)*1.53 + .045;
      hinge.scale.y = (.48 + .52*progress) * (1 - fold);
      hinge.visible = fold < 1;
    });
    return moving;
  };
  root.userData.open(0);
  return root;
}
