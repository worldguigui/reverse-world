import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Local origin at the middle of the water. Keep the sight line from the door
// to the submerged wheel clear of reeds.
export function caseLake({ sandstone, timber } = {}) {
  const lake = new T.Group(),
    ruins = new T.Group(),
    parts = [];
  let seed = 598;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function paint(g, color, x, y, z, rz = 0, ry = 0) {
    const part = g.index ? g.toNonIndexed() : g;
    part.rotateZ(rz).rotateY(ry).translate(x, y, z);
    const rgb = new T.Color(color),
      data = new Float32Array(part.attributes.position.count * 3);
    for (let i = 0; i < data.length; i += 3) rgb.toArray(data, i);
    part.setAttribute("color", new T.BufferAttribute(data, 3));
    parts.push(part);
  }
  function box(color, x, y, z, w, h, d, rz = 0, ry = 0) {
    paint(new T.BoxGeometry(w, h, d), color, x, y, z, rz, ry);
  }
  function batch(parent, surface) {
    const geo = mergeGeometries(parts);
    // Project a continuous grain across adjoining pieces at model scale.
    if (surface) {
      const { position, normal, uv } = geo.attributes;
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
        const side = Math.abs(normal.getX(i)) > 0.707;
        const top = Math.abs(normal.getY(i)) > 0.707;
        uv.setXY(i, (side ? z : x) / 3 + 0.72, (top ? z : y) / 3 + 0.16);
      }
    }
    if (parent === ruins) {
      // Damp stone at the waterline, shaded undersides and sunlit edges.
      const { position, normal, color } = geo.attributes;
      for (let i = 0; i < position.count; i++) {
        const dry = T.MathUtils.smoothstep(position.getY(i), 0, 0.95);
        const light = 0.86 - 0.13 * normal.getX(i) + 0.14 * normal.getY(i);
        color.setXYZ(i, color.getX(i) * light * (0.42 + 0.58 * dry),
          color.getY(i) * light * (0.54 + 0.46 * dry),
          color.getZ(i) * light * (0.39 + 0.61 * dry));
      }
    }
    parent.add(
      new T.Mesh(
        geo,
        new T.MeshStandardMaterial({
          ...surface,
          vertexColors: true,
          roughness: 0.95,
          flatShading: true,
        }),
      ),
    );
    for (const p of parts) p.dispose();
    parts.length = 0;
  }
  // One shoreline in lake space. After rotation the second axis is -Z.
  // Keep the main basin's wavelength and phase across the landing and cove.
  const outline = new T.Shape();
  outline.moveTo(-1.295, -2.88);
  outline.lineTo(1.295, -2.88);
  outline.lineTo(1.295, 2.88);
  outline.lineTo(-2.30, 2.88);
  outline.lineTo(-2.30, 1.86);
  outline.lineTo(-1.295, 0.38);
  outline.closePath();
  const water = new T.Mesh(
    new T.ShapeGeometry(outline),
    new T.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: `varying vec2 p;void main(){
        p=position.xy/vec2(2.59,5.76)+.5;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `varying vec2 p;uniform float time;
    void main(){
      float a=sin(p.y*295.+sin(p.x*22.+time)+time*1.4);
      float b=sin(p.y*157.-p.x*7.+sin(p.x*37.-time)*.6-time);
      float glint=pow(max(0.,.5*(a+b)),5.);
      float leftBank=-1.005/2.59*clamp(((p.y-.5)*5.76-.38)/1.48,0.,1.);
      float shore=smoothstep(0.,.24,min(p.x-leftBank,1.-p.x));
      vec3 c=mix(vec3(.009,.014,.012),vec3(.095,.108,.069),p.y*.69+shore*.24);
      c+=vec3(.26,.245,.15)*(glint*.17+.026*(a+b))*shore;
      c*=1.-.58*exp(-length((p-vec2(.55,.32))*vec2(5.,17.)));
      vec2 q=p+vec2(.012*a,.009*b);
      float reflection=length((q-vec2(.51,.35))*vec2(3.5,10.));
      c=mix(c,vec3(.105,.044,.018),.46*exp(-35.*abs(reflection-1.)));
      c*=1.-.5*exp(-length((q-vec2(.52,.78))*vec2(3.,13.)));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  lake.add(water);
  for (let i = 0; i < 135; i++) {
    const h = 0.18 + 0.19 * random();
    paint(
      new T.ConeGeometry(0.025, h, 3),
      0x9e723d,
      -2.26 + random(),
      h * 0.46,
      -2.82 + random() * 0.28,
      0.4 * random(),
    );
  }
  batch(lake);
  // Three bays facing the lake and a return at the left corner.
  const stone = 0xdcd9c6, trim = 0xfff6dc;
  function pier(x, z) {
    box(stone, x, 0.08, z, 0.22, 0.2, 0.24);
    box(stone, x, 0.55, z, 0.134, 0.76, 0.16);
    for (const dx of [-0.064, 0.064])
      box(trim, x + dx, 0.55, z + 0.072, 0.035, 0.76, 0.038);
    box(stone, x, 0.93, z, 0.17, 0.09, 0.2);
    box(trim, x, 0.99, z, 0.209, 0.052, 0.23);
  }
  function arch(x, z, yaw) {
    for (let i = 0; i < 13; i++) {
      const a = (i + 0.5) * Math.PI / 13;
      const dx = 0.29 * Math.cos(a);
      const slope = Math.atan2(0.29 * Math.sin(a), 0.43 * Math.cos(a));
      box(i === 6 ? trim : stone,
        x + dx * Math.cos(yaw), 1 + 0.43 * Math.sin(a),
        z - dx * Math.sin(yaw), i === 6 ? 0.19 : 0.145, 0.123, 0.17, slope, yaw);
    }
  }
  for (const x of [-0.87, -0.29, 0.29, 0.87]) pier(x, 0);
  for (const x of [-0.58, 0, 0.58]) arch(x, 0, 0);
  pier(-0.87, -0.58);
  arch(-0.87, -0.29, Math.PI / 2);
  for (const [y, height, depth, color] of [
    [1.505, 0.104, 0.21, stone], [1.574, 0.034, 0.26, trim],
  ]) {
    box(color, 0, y, 0, 1.74 + depth, height, depth);
    box(color, -0.87, y, -0.395, depth, height, 0.58);
  }
  // Separate broken masonry courses with an irregular skyline.
  const skyline = [
    [-0.93,0.17],[-0.84,0.07],[-0.73,0.09],[-0.65,0.27],[-0.55,0.32],
    [-0.46,0.48],[-0.42,0.62],[-0.35,0.64],[-0.32,0.33],[-0.18,0.2],
    [-0.06,0.16],[0.08,0.21],[0.19,0.37],[0.25,0.4],[0.36,0.17],
    [0.5,0.13],[0.61,0.16],[0.7,0.09],[0.91,0.01],
  ];
  for (let i = 1; i < skyline.length; i++) {
    const [x, h] = skyline[i - 1], [end, top] = skyline[i];
    const face = new T.Shape();
    face.moveTo(x, 0);
    face.lineTo(x, h);
    face.lineTo(end, top);
    face.lineTo(end, 0);
    paint(new T.ExtrudeGeometry(face, { depth: 0.16, bevelEnabled: false }),
      i % 4 ? stone : 0xcac5b0, 0, 1.59, -0.09 + 0.012 * Math.sin(i));
  }
  box(stone, 0.69, 0.44, -0.69, 0.17, 0.9, 0.19);
  box(stone, 0.66, 0.96, -0.69, 0.13, 0.17, 0.17, 0.19);
  batch(ruins, sandstone);
  ruins.position.set(-0.04, 0, -1.46);
  ruins.rotation.y = 0.28;
  lake.add(ruins);
  // A rusted wheel, its bottom rim hidden by the opaque lake surface.
  const wheel = new T.Group();
  for (const [r, t, c] of [
    [0.72, 0.064, 0x78331f],
    [0.66, 0.022, 0xbb7039],
    [0.777, 0.014, 0xa26b38],
  ]) {
    paint(new T.TorusGeometry(r, t, 8, 56), c, 0, 0, 0);
  }
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    // Broken spoke on the wreck, with a stub attached to the rim.
    const length = i === 4 ? 0.13 : 0.69;
    if (i === 4) box(0x79341d, Math.cos(angle) * 0.51, Math.sin(angle) * 0.51,
      0, 0.34, 0.034, 0.04, angle);
    paint(
      new T.CylinderGeometry(0.014, 0.025, length, 8).rotateZ(-Math.PI / 2),
      i % 2 ? 0x79341d : 0xa55427,
      (Math.cos(angle) * length) / 2,
      (Math.sin(angle) * length) / 2,
      0,
      angle,
    );
  }
  paint(
    new T.CylinderGeometry(0.12, 0.12, 0.25, 16).rotateX(Math.PI / 2),
    0xab753c,
    0,
    0,
    0.06,
  );
  paint(new T.CylinderGeometry(0.048, 0.032, 1.09, 12),
    0x794127, -0.37, -0.29, 0.18, -0.88);
  batch(wheel);
  wheel.position.set(0.04, 0.38, 0.87);
  wheel.rotation.set(-0.38, -0.28, 0.03);
  lake.add(wheel);
  // Reed banks, low masonry and landing planks.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 820; i++) {
      const z = random() * 5.5 - 2.75;
      if (side < 0 && z > -1.6 && z < -0.04) continue;
      const x =
        side * (1.22 - random() * (0.23 + 0.2 * Math.sin(3 * z + side) + 0.12));
      const h = 0.14 + 0.32 * random();
      paint(
        new T.ConeGeometry(0.022, h, 3),
        [0x91663e, 0xb28857, 0x594120, 0x806744][i % 4],
        x,
        h * 0.43,
        z,
        -0.32 + random() * 0.64,
      );
    }
  }
  batch(lake);
  for (let i = 0; i < 9; i++)
    box(
      i % 2 ? 0xffd4a6 : 0xe5b38a,
      -1.71 + i * 0.134,
      0.075,
      -0.95,
      0.125,
      0.072,
      0.67,
    );
  for (const z of [-1.21, -0.43])
    box(0x493422, -0.63, 0.1, z, 0.073, 0.42, 0.074);
  batch(lake, timber);
  const mist = new T.Group();
  lake.add(mist);
  const cloud = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `varying vec2 p;void main(){
        p=position.xy/vec2(2.59,5.76)+.5;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `varying vec2 p;void main(){float f=max(0.,1.-length((p-.5)*2.));
      float haze=.84+.09*sin(19.*p.x+5.*p.y)+.07*sin(35.*p.y-9.*p.x);
      gl_FragColor=vec4(.66,.65,.51,.47*f*haze);}`,
  });
  for (const [x, y, z] of [
    [-0.26, 0.39, -1.12],
    [0.32, 0.23, -0.94],
    [0.05, 0.19, 1.36],
  ]) {
    const veil = new T.Mesh(new T.PlaneGeometry(3.1, 1.22), cloud);
    veil.position.set(x, y, z);
    veil.rotation.x = -0.95;
    mist.add(veil);
  }
  return {
    lake,
    update(t) {
      water.material.uniforms.time.value = t;
      mist.position.x = 0.1 * Math.sin(t * 0.78);
    },
  };
}
