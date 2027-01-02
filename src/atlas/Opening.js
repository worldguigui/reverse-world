import * as T from "three";
import { caseLake } from "./CaseLake.js";
import { createGlobe } from "./globe.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// Film gate shared by the desktop miniature and the return shot.
export function caseGate(w, h) {
  const width =
    (12.8 * h) / (2 * Math.max(19, (40 * h) / w) * Math.tan(Math.PI / 10));
  return { width, height: (width * 272) / 420 };
}

export function opening(host, replay = false) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  host.prepend(renderer.domElement);
  const scene = new T.Scene();
  // Keep the desk outside WebGL lighting, perspective and the case snapshot.
  // The live room supplies the resolved background, including custom artwork.
  let deskReady = replay;
  function syncDesk() {
    const desk = document.querySelector("#atlas .walnut");
    if (!desk) return;
    const surface = getComputedStyle(desk);
    const style = renderer.domElement.style;
    style.backgroundImage = surface.backgroundImage;
    style.backgroundPosition = surface.backgroundPosition;
    style.backgroundSize = surface.backgroundSize;
    style.backgroundRepeat = surface.backgroundRepeat;
    style.filter = getComputedStyle(desk.closest(".room")).filter;
    deskReady = true;
  }
  const camera = new T.PerspectiveCamera(36, 1, 0.1, 140);
  const loader = new T.TextureLoader();
  const assets = [];
  function paper(file) {
    let map;
    assets.push(
      new Promise((resolve) => {
        map = loader.load("./atlas/" + file, resolve, undefined, () =>
          resolve(),
        );
      }),
    );
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }
  function surface(name, bumpScale) {
    const map = paper(name + ".webp");
    const roughnessMap = paper(name + "-rough.webp");
    map.wrapS = map.wrapT = roughnessMap.wrapS = roughnessMap.wrapT = T.RepeatWrapping;
    roughnessMap.colorSpace = T.NoColorSpace;
    return { map, roughnessMap, bumpMap: map, bumpScale };
  }
  const grain = surface("leather", 0.012);
  const sandstone = surface("sandstone", 0.008);
  const timber = surface("timber", 0.016);
  const leather = paper("case-patina.webp");
  const lid = new T.Group(),
    room = new T.Group();
  scene.add(lid, room);
  lid.position.set(0, 1.2, -3.1);
  const brass = 0xe9b971,
    hide = 0x492921,
    dark = 0x241411;
  // Narrow reflected window lights and a dark horizon reveal the brass curvature.
  const lightbox = document.createElement("canvas");
  lightbox.width = 512;
  lightbox.height = 256;
  const studio = lightbox.getContext("2d");
  const bands = studio.createLinearGradient(0, 0, 0, 256);
  for (const [at, color] of [
    [0, "#251911"],
    [0.16, "#957360"],
    [0.25, "#fff4ce"],
    [0.28, "#4a3427"],
    [0.48, "#140d09"],
    [0.54, "#cf9d6d"],
    [0.59, "#fff8de"],
    [0.62, "#3b281e"],
    [0.78, "#130e09"],
    [1, "#cfa069"],
  ])
    bands.addColorStop(at, color);
  studio.fillStyle = bands;
  studio.fillRect(0, 0, 512, 256);
  studio.fillStyle = "#fffcea";
  for (const x of [14, 42, 194, 323, 414]) studio.fillRect(x, 43, 15, 145);
  const reflections = new T.CanvasTexture(lightbox);
  reflections.mapping = T.EquirectangularReflectionMapping;
  reflections.colorSpace = T.SRGBColorSpace;
  function mesh(parent, geometry, color, x, y, z, map) {
    const material = new T.MeshStandardMaterial({
      color,
      map: map || null,
      ...(map === leather && { ...grain, map }),
      ...(!map && color === hide && { ...grain, color: 0xd2a693 }),
      ...(!map && color === dark && { ...timber, color: 0x755345 }),
      roughness: color === brass ? 0.235 : 0.87,
      ...(color === brass && {
        metalness: 0.92,
        envMap: reflections,
        envMapIntensity: 2.15,
      }),
    });
    const obj = new T.Mesh(geometry, material);
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  }
  function box(parent, x, y, z, w, h, d, color, r = 0) {
    return mesh(
      parent,
      r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
      color,
      x,
      y,
      z,
    );
  }
  function print(parent, x, y, z, w, h, map, angle = 0) {
    const obj = mesh(parent, new T.PlaneGeometry(w, h), 0xffffff, x, y, z, map);
    obj.rotation.x = angle;
    obj.material.alphaTest = 0.35;
    return obj;
  }
  const flat = -Math.PI / 2;
  const atlas = paper("room-engraving.webp");
  const atlasLoaded = assets.at(-1);
  function panel(x, y) {
    const map = atlas.clone();
    map.repeat.set(0.494, 0.492);
    map.offset.set(x * 0.5 + 0.003, y * 0.5 + 0.004);
    atlasLoaded.then(() => {
      map.needsUpdate = true;
    });
    return map;
  }
  const floor = panel(0, 0);
  // Neighbouring objects on the outer desk, in the same order as the live desk.
  const outer = new T.Group();
  scene.add(outer);
  if (!replay) {
    assets.push(
      createGlobe(null,undefined,true)
        .then(({ root, earth }) => {
          root.position.set(8.25, 3.2, 1);
          root.scale.setScalar(2.22);
          earth.rotation.set(-0.35, 0.26, -0.16, "ZXY");
          outer.add(root);
        })
        .catch((error) => console.warn("外桌地球仪不可用", error)),
    );
    const player = new T.Group();
    outer.add(player);
    player.position.set(-8.2, 0, 0);
    box(player, 0, 0.34, 0, 4.8, 0.78, 4.2, hide, 0.14).material.map = floor;
    box(player, 0, 0.72, 0, 4.7, 0.05, 4.1, brass, 0.025);
    box(player, 0, 0.78, 0, 4.66, 0.13, 4.06, hide, 0.05).material.map = floor;
    function disc(x, y, z, radius, height, color) {
      return mesh(
        player,
        new T.CylinderGeometry(radius, radius, height, 96),
        color,
        x,
        y,
        z,
      );
    }
    disc(-0.38, 0.91, 0, 1.83, 0.18, brass);
    disc(-0.38, 1.025, 0, 1.79, 0.08, 0x161011);
    for (let r = 0.63; r < 1.76; r += 0.052) {
      mesh(
        player,
        new T.TorusGeometry(r, 0.007, 4, 96),
        0x403636,
        -0.38,
        1.065,
        0,
      ).rotation.x = flat;
    }
    disc(-0.38, 1.07, 0, 0.55, 0.018, 0x7b2118);
    disc(-0.38, 1.15, 0, 0.045, 0.16, brass);
    disc(1.87, 1.06, -1.39, 0.26, 0.43, brass);
    disc(1.87, 1.32, -1.39, 0.2, 0.12, dark);
    const arm = new T.CatmullRomCurve3(
      [
        [1.87, -1.39],
        [1.84, -0.32],
        [1.57, 0.53],
        [0.98, 1.02],
      ].map(([x, z]) => new T.Vector3(x, 1.34, z)),
    );
    mesh(player, new T.TubeGeometry(arm, 32, 0.067, 12, false), brass, 0, 0, 0);
    box(player, 0.96, 1.26, 1.04, 0.26, 0.19, 0.44, brass, 0.04).rotation.y =
      -0.86;
    for (const z of [0.68, 1.4]) disc(1.96, 0.98, z, 0.14, 0.28, brass);
  }
  // Soft contact shadow below the leather, without a shadow-map pass.
  const shade = document.createElement("canvas");
  shade.width = 512;
  shade.height = 320;
  const ctx = shade.getContext("2d");
  ctx.filter = "blur(17px)";
  ctx.fillRect(44, 36, 424, 248);
  const shadow = print(
    scene,
    0.21,
    -0.04,
    0.21,
    12.8,
    8.6,
    new T.CanvasTexture(shade),
    flat,
  );
  shadow.material.transparent = true;
  shadow.material.alphaTest = 0;
  shadow.material.opacity = 0.93;
  // The outer trunk is hollow. Its lid carries only the worn lining.
  box(scene, 0, 0.13, 0, 10, 0.26, 6.2, hide, 0.08);
  for (const side of [-1, 1]) {
    const panel = box(scene, 0, 0.67, side * 3, 10, 1.05, 0.2, hide, 0.065);
    panel.material.map = leather;
    box(scene, 0, 1.19, side * 3, 9.94, 0.04, 0.18, brass);
    box(scene, side * 4.88, 0.66, 0, 0.24, 1.06, 5.88, hide, 0.055);
    box(scene, side * 4.88, 1.19, 0, 0.22, 0.04, 5.86, brass);
  }
  box(lid, 0, 0.28, 3.1, 10, 0.56, 6.2, hide, 0.13);
  print(lid, 0, 0.565, 3.1, 9.98, 6.18, leather, flat);
  const quilt = print(lid, 0, -0.01, 3.1, 9.65, 5.98, leather, -flat);
  quilt.material.color.setHex(0x60493c);
  const lining = print(scene, 0, 0.27, 0, 9.55, 5.94, leather, flat);
  lining.material.color.setHex(0x958275);
  if (replay) {
    shadow.visible = false;
  }
  const locks = [];
  for (const side of [-1, 1]) {
    const x = side * 3.22;
    box(scene, x, 0.88, 3.11, 0.72, 0.61, 0.09, brass, 0.05);
    box(scene, x, 0.88, 3.17, 0.56, 0.44, 0.06, dark, 0.03);
    box(lid, x, 0.21, 6.2, 0.72, 0.32, 0.1, brass, 0.04);
    const lock = new T.Group();
    lock.position.set(x, 0.68, 3.21);
    scene.add(lock);
    locks.push(lock);
    box(lock, 0, 0.34, 0, 0.38, 0.73, 0.09, brass, 0.04);
    box(lock, 0, 0.3, 0.05, 0.13, 0.19, 0.02, dark);
    box(scene, side * 1.36, 0.68, 3.2, 0.52, 0.42, 0.25, brass, 0.08);
    box(scene, side * 4.76, 0.61, 3.06, 0.35, 1.12, 0.12, brass, 0.05);
  }
  const grip = new T.CatmullRomCurve3(
    [
      [-1.36, 0],
      [-1.16, 0.53],
      [-0.52, 0.46],
      [0, 0.46],
      [0.52, 0.46],
      [1.16, 0.53],
      [1.36, 0],
    ].map(([x, z]) => new T.Vector3(x, 0.65, 3.32 + z)),
  );
  mesh(scene, new T.TubeGeometry(grip, 72, 0.105, 24, false), brass, 0, 0, 0);
  for (const side of [-1, 1]) {
    const socket = mesh(
      scene,
      new T.SphereGeometry(0.21, 24, 12),
      brass,
      side * 1.36,
      0.65,
      3.31,
    );
    socket.scale.z = 0.65;
    for (const offset of [0.46, 0.55, 0.96]) {
      const collar = mesh(
        scene,
        new T.TorusGeometry(0.112, 0.027, 10, 24),
        brass,
        side * offset,
        0.65,
        offset > 0.9 ? 3.84 : 3.78,
      );
      collar.rotation.y = Math.PI / 2;
    }
  }
  // Recess the study in one compartment. The other bays retain the quilted lining.
  const insert = new T.Group();
  scene.add(insert);
  insert.add(room);
  const roomScale = 0.68;
  const studyX = -1.15;
  const bayEdge = studyX + 3.36;
  insert.position.set(studyX, 0.1, 0);
  const { lake, update: animateLake } = caseLake({ sandstone, timber });
  lake.position.set((bayEdge + 4.76) / 2, 0.42, 0);
  scene.add(lake);
  insert.scale.setScalar(roomScale);
  // The right divider stops at the landing. No solid panel crosses the door.
  for (const [x, z, d] of [
    [studyX - 3.36, 0, 5.8],
    [bayEdge, 1.31, 3.18],
  ]) {
    box(scene, x, 0.84, z, 0.12, 1.09, d, hide, 0.04);
    box(scene, x, 1.39, z, 0.13, 0.032, d, brass);
  }
  const door = new T.Group();
  scene.add(door);
  door.position.set(bayEdge - 0.49, 0.32, -1.09);
  door.rotation.y = -0.92;
  for (const side of [-1, 1]) {
    box(door, side * 0.84, 1.03, 0, 0.135, 2.06, 0.19, hide);
    box(door, side * 0.765, 1.03, 0.107, 0.032, 2.04, 0.025, brass);
  }
  box(door, 0, 2.09, 0, 1.92, 0.18, 0.24, hide);
  box(door, 0, 2.16, 0, 2, 0.036, 0.26, brass);
  box(door, 0, 0.085, 0, 1.7, 0.085, 0.26, hide);
  // The last corner of the floor is cut on the same diagonal as the door.
  const jambs = new T.Group();
  scene.add(jambs);
  box(jambs, 0.81, 1.32, -1.83, 0.86, 2.02, 0.13, dark);
  box(jambs, 0.81, 2.32, -1.83, 0.87, 0.04, 0.17, hide);
  box(jambs, bayEdge, 1.28, -0.34, 0.15, 1.95, 0.23, hide);
  const leaf = new T.Group();
  door.add(leaf);
  leaf.position.set(-0.79, 0.11, 0);
  leaf.rotation.y = -1.02;
  box(leaf, 0.71, 0.91, 0, 1.42, 1.82, 0.08, hide);
  for (const y of [0.48, 1.35]) {
    box(leaf, 0.71, y, 0.045, 1.21, 0.75, 0.04, dark);
    box(leaf, 0.71, y, 0.075, 1.1, 0.64, 0.038, hide);
    box(leaf, 0.71, y, -0.046, 1.2, 0.75, 0.035, 0x895b36);
    box(leaf, 0.71, y, -0.071, 1.11, 0.66, 0.025, dark);
  }
  mesh(leaf, new T.SphereGeometry(0.071, 12, 8), brass, 1.25, 0.89, 0.17);
  for (const [x, z, width] of [
    [studyX, 2.02, 6.72],
    [studyX - 0.51, -2.02, 5.7],
  ]) {
    box(scene, x, 0.77, z, width, 0.94, 0.1, hide, 0.03);
    box(scene, x, 1.25, z, width, 0.025, 0.1, brass);
  }
  mesh(leaf, new T.SphereGeometry(0.065, 12, 8), brass, 1.25, 0.89, -0.14);
  room.position.set(0, 0.31, 0);
  print(room, 0, 0, 0, 10.14, 6.18, floor, flat).material.color.setHex(
    0xbba38c,
  );
  for (const side of [-1, 1]) {
    if (side < 0) box(room, -3.99, 1.52, -2.99, 2.15, 3.04, 0.16, dark);
    if (side < 0) box(room, -5, 1.3, -0.5, 0.07, 2.6, 5, dark);
    box(room, side * 2.78, 0.5, 1.3, 0.5, 1, 1.3, hide);
  }
  const contact = print(
    room,
    0,
    0.02,
    1.12,
    9.1,
    3.51,
    shadow.material.map,
    flat,
  );
  contact.material.transparent = true;
  contact.material.alphaTest = 0;
  contact.material.opacity = 0.78;
  scene.add(new T.HemisphereLight(0xfff0d6, 0x9b7263, 1.65));
  const light = new T.DirectionalLight(0xffe3b6, 2.1);
  light.position.set(-4, 8, 4);
  scene.add(light);
  // The live reader is the set. A screen pixel at rest maps to one fixed
  // position on its plane. Project those planes through the suitcase camera.
  const layers = [];
  const canvas = renderer.domElement;
  let reader;
  function mount() {
    reader = document.querySelector("#atlas");
    const stage = reader?.querySelector(".stage");
    if (!stage) return;
    for (const selector of [
      ".study-back",
      ".rain-window",
      ".desk-case",
      ".timekeeper",
      ".walnut",
      ".viewport",
      ".gramophone",
    ]) {
      const node = stage.querySelector(selector);
      if (node) layers.push({ node, selector });
    }
    canvas.className = "case-world";
    stage.prepend(canvas);
    host.classList.add("live-room");
    reader.classList.add("inside-case");
  }
  // Calibrate once against the final orthographic reader. The back edge of the
  // desk is z=0 and its front edge is z=depth, independent of camera travel.
  const depth = 2.15;
  function layout(w, h) {
    const desk = reader.querySelector(".walnut");
    const top = reader.querySelector("main").getBoundingClientRect().top;
    const unit = Math.min(7.4 / w, 5.15 / h);
    const pitch = Math.asin(Math.min(0.65, (desk.offsetHeight * unit) / depth));
    const back = top + desk.offsetTop;
    const level = 2.04 - ((back - h / 2) * unit) / Math.cos(pitch);
    return { unit, pitch, level, back, top };
  }
  function project(w, h, geometry, open, travel) {
    const { unit, pitch, level, back, top } = geometry;
    const sin = Math.sin(pitch),
      cos = Math.cos(pitch);
    const reveal = T.MathUtils.smoothstep(open, 0.55, 0.98);
    const view = new T.Matrix4().multiplyMatrices(
      camera.matrixWorldInverse,
      insert.matrixWorld,
    );
    const screen = new T.Matrix4().set(
      w / 2,
      0,
      0,
      w / 2,
      0,
      -h / 2,
      0,
      h / 2,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      1,
    );
    const projection = screen.multiply(camera.projectionMatrix).multiply(view);
    const surfaceZ = (y) => ((y - back) * unit) / sin;
    for (const { node, selector } of layers) {
      node.style.opacity = reveal;
      const x = node.offsetLeft,
        y = node.offsetTop + top;
      if (selector === ".viewport") {
        node.dispatchEvent(
          new CustomEvent("case-camera", {
            detail: {
              view,
              projection: camera.projectionMatrix,
              unit,
              pitch,
              level,
              surfaceZ,
            },
          }),
        );
        continue;
      }
      // Each layer has a fixed slope. The illustrated fronts of the player
      // and suitcase stand above the table, with their feet on the same plane.
      let z = 0,
        dz = 0;
      const glass = selector === ".rain-window";
      const wall = selector === ".study-back";
      const seam =
        Number.parseFloat(node.style.getPropertyValue("--glass-width")) ||
        w * 0.14;
      if (glass || wall) z = -2.83;
      if (selector === ".walnut") dz = unit / sin;
      if (selector === ".gramophone" || selector === ".desk-case") {
        const foot = node.offsetHeight * 0.88;
        dz = unit * (selector === ".gramophone" ? 1.75 : 1.28);
        z = surfaceZ(y + foot) - foot * dz;
      }
      const plane = new T.Matrix4().set(
        unit,
        0,
        0,
        (x - w / 2) * unit,
        0,
        (dz * sin - unit) / cos,
        0,
        level + ((back - y) * unit + z * sin) / cos,
        0,
        dz,
        1,
        z,
        0,
        0,
        0,
        1,
      );
      if (glass) {
        // Fold the left pane around its vertical seam. Retain the reader's
        // final crop while giving the window its own depth and parallax.
        const reach = 4.45;
        plane.elements[2] = -reach / seam;
        plane.elements[14] += reach;
        plane.elements[1] = (-reach * sin) / (cos * seam);
        plane.elements[13] += (reach * sin) / cos;
      }
      const m = new T.Matrix4()
        .makeTranslation(-x, -y, 0)
        .multiply(projection)
        .multiply(plane);
      m.multiplyScalar(1 / m.elements[15]);
      m.elements[10] = 1;
      node.style.transformOrigin = "0 0";
      node.style.transform = "matrix3d(" + m.elements.join(",") + ")";
      if (glass || wall) {
        const cut = 1 - travel;
        const left = glass ? 0 : seam - 0.6;
        const right = glass
          ? node.offsetWidth - seam
          : node.offsetWidth * 0.12 * cut;
        node.style.clipPath =
          "inset(" +
          12 * cut +
          "% " +
          right +
          "px " +
          18 * cut +
          "% " +
          left +
          "px)";
      }
    }
  }
  room.scale.setScalar(0.944);
  // Hide the interior behind the leading edge without deforming the models.
  renderer.localClippingEnabled = true;
  const reveal = new T.Plane();
  const left = new T.Vector3(), right = new T.Vector3();
  for (const group of [lake, room, door, jambs]) {
    group.traverse((obj) => {
      if (obj.isMesh && !obj.material.isShaderMaterial)
        obj.material.clippingPlanes = [reveal];
    });
  }
  let captured = false;
  function draw(open, travel, unlock, snapshot = false, unfold = open, clock = performance.now()/1000) {
    const w = innerWidth,
      h = innerHeight;
    if (renderer.domElement.width !== w || renderer.domElement.height !== h)
      renderer.setSize(w, h, false);
    if (!deskReady) {
      syncDesk();
      if (!deskReady) return false;
    }
    camera.aspect = w / h;
    camera.fov = 36;
    camera.updateProjectionMatrix();
    lid.rotation.x = -open * 1.98;
    for (const lock of locks) lock.rotation.x = unlock * 1.65;
    animateLake(clock);
    if ((replay || open === 1) && !reader) mount();
    const geometry = layers.length ? layout(w, h) : null;
    // Only the post-load dolly changes the camera. The lid has its own hinge.
    const angle = T.MathUtils.lerp(1.01, geometry?.pitch ?? 1.01, travel);
    const distance = T.MathUtils.lerp(
      Math.max(19, 40 / camera.aspect),
      10.5 * roomScale,
      travel,
    );
    const y = T.MathUtils.lerp(1, insert.position.y + 2.04 * roomScale, travel);
    const x = insert.position.x * travel;
    camera.position.set(
      x,
      y + distance * Math.sin(angle),
      distance * Math.cos(angle),
    );
    camera.lookAt(x, y, 0);
    insert.updateMatrixWorld();
    camera.updateMatrixWorld();
    if (open < 0.58) {
      lid.localToWorld(left.set(-5, 0, 6.2));
      lid.localToWorld(right.set(5, 0, 6.2));
      reveal.setFromCoplanarPoints(camera.position, left, right);
      if (reveal.normal.y > 0) reveal.negate();
    } else {
      reveal.normal.set(0, 1, 0);
      reveal.constant = 50;
    }
    canvas.style.opacity = 1 - T.MathUtils.smoothstep(travel, 0.71, 0.95);
    if (geometry) {
      // Match the reader's orthographic lens continuously. Normalize both
      // projection matrices at the focal point before blending the lenses.
      const lens = camera.projectionMatrix;
      const ortho = new T.Matrix4().makeOrthographic(
        -1,
        1,
        1,
        -1,
        camera.near,
        camera.far,
      );
      const span = geometry.unit * roomScale * h;
      ortho.elements[0] = 2 / (span * camera.aspect);
      ortho.elements[5] = 2 / span;
      lens.multiplyScalar(1 / distance);
      for (let i = 0; i < 16; i++)
        lens.elements[i] = T.MathUtils.lerp(
          lens.elements[i],
          ortho.elements[i],
          travel,
        );
      camera.projectionMatrixInverse.copy(lens).invert();
      project(w, h, geometry, unfold, travel);
    }
    // Render the exact same closed model onto transparent film once per load.
    if (snapshot && !captured && !open) {
      captured = true;
      outer.visible = shadow.visible = false;
      renderer.render(scene, camera);
      const miniature = document.createElement("canvas");
      miniature.width = 420;
      miniature.height = 272;
      const { width, height } = caseGate(w, h);
      miniature
        .getContext("2d")
        .drawImage(
          canvas,
          (w - width) / 2,
          (h - height) / 2,
          width,
          height,
          0,
          0,
          420,
          272,
        );
      document
        .querySelector("#atlas")
        ?.style.setProperty(
          "--closed-case",
          "url(" + miniature.toDataURL() + ")",
        );
      outer.visible = shadow.visible = true;
    }
    renderer.render(scene, camera);
    return true;
  }
  return {
    ready: Promise.all(assets),
    draw,
    dispose() {
      reader?.classList.remove("inside-case");
      for (const { node } of layers) {
        if (node.classList.contains("viewport"))
          node.dispatchEvent(new CustomEvent("case-camera"));
        for (const key of [
          "transform",
          "transformOrigin",
          "opacity",
          "clipPath",
        ])
          node.style[key] = "";
      }
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.roughnessMap?.dispose();
        o.material?.bumpMap?.dispose();
        o.material?.dispose();
      });
      reflections.dispose();
      atlas.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
