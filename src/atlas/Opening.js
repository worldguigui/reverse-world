import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// Film gate shared by the desktop miniature and the return shot.
export function caseGate(w, h) {
  const width =
    (12.8 * h) / (2 * Math.max(16, (28 * h) / w) * Math.tan(Math.PI / 10));
  return { width, height: (width * 272) / 420 };
}

export function opening(host) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  host.prepend(renderer.domElement);
  const scene = new T.Scene();
  scene.background = new T.Color(0x21140e);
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
  const leather = paper("case-patina.png"),
    wood = paper("bureau.png");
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
  const atlas = paper("room-engraving.png");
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
  const blotter = panel(1, 0),
    floor = panel(0, 0);
  const table = print(scene, 0, -0.05, 0, 21, 19, blotter, flat);
  table.material.color.setHex(0xdacbc1);
  const ground = print(scene, 0, -0.06, 0, 100, 80, wood, flat);
  ground.material.color.setHex(0x493525);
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
  // The lower tray is the room. Wall returns meet the leather edges.
  room.position.set(0, 0.31, 0);
  print(room, 0, 0, 0, 10.14, 6.18, floor, flat).material.color.setHex(
    0xbba38c,
  );
  for (const side of [-1, 1]) {
    box(room, side * 5, 1.3, -0.5, 0.07, 2.6, 5, dark);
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
    for (const [selector, z] of [
      [".rain-window", -2.83],
      [".desk-case", 1.15],
      [".timekeeper", 0.04],
      [".walnut", 0.04],
      [".viewport", 0.91],
      [".gramophone", 1.15],
    ]) {
      const node = stage.querySelector(selector);
      if (node) layers.push({ node, z, selector });
    }
    canvas.className = "case-world";
    stage.prepend(canvas);
    host.classList.add("live-room");
    reader.classList.add("inside-case");
  }
  function project(w, h, units, open, travel) {
    const reveal = T.MathUtils.smoothstep(open, 0.55, 0.98);
    const view = new T.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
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
    const projection = screen.multiply(view);
    const roomTop = reader.querySelector(".room").getBoundingClientRect().top;
    for (const { node, z, selector } of layers) {
      const x = node.offsetLeft,
        y = node.offsetTop + roomTop;
      const scale = units * (10.5 - z);
      const plane = new T.Matrix4().set(
        scale,
        0,
        0,
        (x - w / 2) * scale,
        0,
        -scale,
        0,
        2.04 - (y - h / 2) * scale,
        0,
        0,
        1,
        z,
        0,
        0,
        0,
        1,
      );
      if (selector === ".walnut") {
        // Tilt the tabletop into depth, keeping the far edge behind the chair.
        plane.elements[6] = (2.22 * (1 - travel)) / node.offsetHeight;
      }
      if (
        selector === ".viewport" ||
        selector === ".gramophone" ||
        selector === ".desk-case"
      ) {
        // The globe already has its own camera. Keep its circular silhouette.
        const pivot =
          selector === ".viewport" ? h * 0.43 - y : node.offsetHeight / 2;
        const slope = Math.sin(camera.rotation.x);
        plane.elements[5] = -scale * Math.cos(camera.rotation.x);
        plane.elements[6] = -scale * slope;
        plane.elements[13] -= pivot * (plane.elements[5] + scale);
        plane.elements[14] -= pivot * plane.elements[6];
      }
      const m = new T.Matrix4()
        .makeTranslation(-x, -y, 0)
        .multiply(projection)
        .multiply(plane);
      // CSS flattens each layer independently. Normalize homogeneous coordinates.
      m.multiplyScalar(1 / m.elements[15]);
      m.elements[10] = 1;
      node.style.transformOrigin = "0 0";
      node.style.transform = "matrix3d(" + m.elements.join(",") + ")";
      node.style.opacity = reveal;
      if (selector === ".rain-window")
        node.style.clipPath =
          "inset(" + 12 * (1 - travel) + "% 0 " + 18 * (1 - travel) + "% 0)";
    }
  }
  let captured = false;
  function draw(open, travel, unlock, snapshot = false) {
    const w = innerWidth,
      h = innerHeight;
    if (renderer.domElement.width !== w || renderer.domElement.height !== h)
      renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const units = Math.min(9.47 / w, 6.2 / h) / 13.33;
    const finalFov = T.MathUtils.radToDeg(2 * Math.atan((units * h) / 2));
    camera.fov = T.MathUtils.lerp(36, finalFov, travel);
    camera.updateProjectionMatrix();
    lid.rotation.x = -open * 1.98;
    for (const lock of locks) lock.rotation.x = unlock * 1.65;
    const size = 0.944;
    // Keep the back wall below the moving cover until it clears the hinge.
    const clearance = 0.85 + 3.4 * T.MathUtils.smoothstep(open, 0.43, 0.99);
    room.scale.set(size, Math.min(size, clearance / 4.44), size);
    if (open > 0.55 && !reader) mount();
    const angle = (1.01 - 0.31 * open) * (1 - travel);
    const distance = T.MathUtils.lerp(
      Math.max(16 - open, (28 - 4 * open) / camera.aspect),
      10.5,
      travel,
    );
    const y = T.MathUtils.lerp(1 + open * 0.67, 2.04, travel);
    camera.position.set(
      0,
      y + distance * Math.sin(angle),
      distance * Math.cos(angle),
    );
    camera.lookAt(0, y, 0);
    camera.updateMatrixWorld();
    if (layers.length) project(w, h, units, open, travel);
    // Render the exact same closed model onto transparent film once per load.
    if (snapshot && !captured && !open) {
      captured = true;
      const bg = scene.background;
      scene.background = null;
      table.visible = ground.visible = shadow.visible = false;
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
      table.visible = ground.visible = shadow.visible = true;
      scene.background = bg;
    }
    renderer.render(scene, camera);
  }
  return {
    ready: Promise.all(assets),
    draw,
    dispose() {
      reader?.classList.remove("inside-case");
      for (const { node } of layers) {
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
