import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Local origin at the middle of the water. Keep the sight line from the door
// to the submerged wheel clear of reeds.
export function caseLake() {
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
    part.deleteAttribute("uv");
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
  function batch(parent) {
    const geo = mergeGeometries(parts);
    parent.add(
      new T.Mesh(
        geo,
        new T.MeshStandardMaterial({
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
      vec3 c=mix(vec3(.011,.031,.027),vec3(.054,.105,.083),p.y*.69+shore*.24);
      c+=vec3(.26,.245,.15)*(glint*.33+.055*(a+b))*shore;
      c*=1.-.58*exp(-length((p-vec2(.55,.32))*vec2(5.,17.)));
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
  // Broken stone arcade. The openings are empty all the way through.
  const stone = 0x847e69,
    trim = 0xb6a884;
  for (const x of [-0.84, 0, 0.84]) {
    box(stone, x, 0.57, 0, 0.17, 1.17, 0.27);
    box(trim, x, 1.06, 0, 0.25, 0.13, 0.33);
    box(stone, x, 0.1, 0, 0.3, 0.21, 0.38);
  }
  for (const x of [-0.42, 0.42]) {
    for (let i = 0; i < 11; i++) {
      const a = ((i + 0.5) * Math.PI) / 11;
      box(
        i % 3 ? stone : trim,
        x + 0.42 * Math.cos(a),
        1.11 + 0.42 * Math.sin(a),
        0.0,
        0.19,
        0.123,
        0.285,
        a,
      );
    }
  }
  box(stone, 0, 1.63, 0, 1.92, 0.15, 0.31);
  box(trim, 0, 1.74, 0, 2.03, 0.072, 0.36);
  for (let i = 0; i < 10; i++) {
    const h = 0.08 + 0.5 * Math.exp(-((i - 2) ** 2) / 3) + random() * 0.13;
    box(stone, -0.86 + i * 0.187, 1.77 + h / 2, 0, 0.19, h, 0.26);
  }
  for (const x of [-0.84, 0.84]) {
    box(stone, x, 0.46, -0.69, 0.21, 0.95, 0.21);
    box(trim, x, 0.96, -0.69, 0.26, 0.1, 0.29);
    box(stone, x, 1.55, -0.32, 0.18, 0.18, 0.82);
  }
  batch(ruins);
  ruins.position.set(0.05, 0, -1.61);
  ruins.rotation.y = -0.25;
  lake.add(ruins);
  // A rusted wheel, its bottom rim hidden by the opaque lake surface.
  const wheel = new T.Group();
  for (const [r, t, c] of [
    [0.72, 0.064, 0x94391e],
    [0.66, 0.022, 0xbb7039],
    [0.777, 0.014, 0xd19650],
  ]) {
    paint(new T.TorusGeometry(r, t, 8, 56), c, 0, 0, 0);
  }
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    const length = i === 4 ? 0.41 : 0.69;
    box(
      i % 2 ? 0x79341d : 0xa55427,
      (Math.cos(angle) * length) / 2,
      (Math.sin(angle) * length) / 2,
      0,
      length,
      0.034,
      0.04,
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
  box(0x794127, -0.37, -0.29, 0.18, 1.09, 0.09, 0.09, 0.69);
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
        [0xa77037, 0xbe8a4b, 0x72492a, 0x947044][i % 4],
        x,
        h * 0.43,
        z,
        -0.32 + random() * 0.64,
      );
    }
  }
  for (let i = 0; i < 9; i++)
    box(
      i % 2 ? 0x775038 : 0x65432d,
      -1.71 + i * 0.134,
      0.075,
      -0.95,
      0.125,
      0.072,
      0.67,
    );
  for (const z of [-1.21, -0.43])
    box(0x493422, -0.63, 0.1, z, 0.073, 0.42, 0.074);
  batch(lake);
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
    fragmentShader: `varying vec2 p;void main(){float f=max(0.,1.-length((p-.5)*2.));gl_FragColor=vec4(.82,.79,.63,.52*f);}`,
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
    update(open, t) {
      const rise = T.MathUtils.smoothstep(open, 0.63, 0.98);
      ruins.scale.y = 0.22 + 0.78 * rise;
      wheel.scale.y = 0.46 + 0.54 * rise;
      water.material.uniforms.time.value = t;
      mist.position.x = 0.1 * Math.sin(t * 0.78);
    },
  };
}
