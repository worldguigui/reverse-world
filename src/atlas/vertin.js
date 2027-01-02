import { Application, BaseTexture } from 'pixi.js';
import { TextureAtlas } from '@pixi-spine/base';
import { AtlasAttachmentLoader, SkeletonBinary, Spine } from '@pixi-spine/runtime-3.8';

export async function mountVertin(canvas, signal, report=()=>{}) {
  let count=0;
  const track=promise=>promise.then(value=>{
    if (!signal.aborted) report(.3+.2*++count);
    return value;
  });
  const base = './atlas/vertin/504301_banshen';
  async function read(ext) {
    const response = await fetch(base + ext, { signal });
    if (!response.ok) throw Error('Vertin ' + response.status);
    return response;
  }
  const image = new Image();
  image.src = base + '.png';
  const [text, bytes] = await Promise.all([
    read('.atlas').then((r) => r.text()),
    read('.skel').then((r) => r.arrayBuffer()),
    image.decode(),
  ].map(track));
  signal.throwIfAborted();
  const texture = BaseTexture.from(image);
  signal.addEventListener('abort', () => texture.destroy(), { once: true });
  const atlas = new TextureAtlas(text, (_, done) => done(texture));
  const data = new SkeletonBinary(new AtlasAttachmentLoader(atlas)).readSkeletonData(new Uint8Array(bytes));

  const actor = new Spine(data);
  actor.autoUpdate = false;
  actor.state.setAnimation(0, 'b_idle', true);
  actor.state.setAnimation(1, 'e_idle', true);
  actor.state.setAnimation(2, 't_bizui', false);
  actor.update(0);
  const bounds = actor.getLocalBounds();

  const app = new Application({
    view: canvas,
    width: 640,
    height: 900,
    backgroundAlpha: 0,
    autoStart: false,
  });
  signal.addEventListener('abort', () => app.destroy(false, { children: true }), { once: true });
  const scale = Math.min(620 / bounds.width, 880 / bounds.height);
  actor.scale.set(scale);
  actor.position.set(320 - (bounds.x + bounds.width / 2) * scale, 900 - (bounds.y + bounds.height) * scale);
  app.stage.addChild(actor);
  app.ticker.maxFPS = 30;
  // Keep facial tracks independent from the body. Advance only while visible.
  const pupils = actor.skeleton.slots.flatMap((slot, i) =>
    /yanzhu/.test(slot.attachment?.name || slot.data.name) ? [actor.slotContainers[i]] : []);
  let looking = false;
  let responding = false;
  let smileTimer, smileStart;
  // The talking animation ends on an open mouth. Ease just that mesh
  // toward a smaller smile. Spine supplies fresh world vertices each tick.
  const lips = actor.skeleton.findSlot('zui');
  function softenSmile() {
    if (!canvas.dataset.smile) return;
    const elapsed = performance.now() - smileStart;
    const ease = Math.min(1, elapsed / 480);
    const amount = ease * ease * (3 - 2 * ease);
    const release = Math.min(1, Math.max(0, (elapsed - 3000) / 900));
    const relax = release * release * (3 - 2 * release);
    const vertices = lips?.currentMesh?.vertices;
    if (!vertices) return;
    let low = Infinity, high = -Infinity, left = Infinity, right = -Infinity;
    for (let i = 0; i < vertices.length; i += 2) {
      low = Math.min(low, vertices[i + 1]);
      high = Math.max(high, vertices[i + 1]);
      left = Math.min(left, vertices[i]);
      right = Math.max(right, vertices[i]);
    }
    const center = (low + high) / 2;
    for (let i = 0; i < vertices.length; i += 2) {
      const x = (2 * vertices[i] - left - right) / Math.max(1, right - left);
      const lift = (high - low) * (.18 - .24 * relax) * x * x;
      vertices[i + 1] += ((center - vertices[i + 1]) * (.76 + relax * .1) - lift) * amount;
    }
  }
  function cancelSmile() {
    clearTimeout(smileTimer);
    delete canvas.dataset.smile;
  }
  signal.addEventListener('abort', cancelSmile, { once: true });
  let blink = 3,
    glance = 16;
  actor.stateData.setMix('b_idle', 'b_ditou', 0.45);
  actor.stateData.setMix('b_ditou', 'b_idle', 0.55);
  app.ticker.add(() => {
    const dt = Math.min(app.ticker.deltaMS / 1000, 0.06);
    for (const pupil of pupils) {
      // Offset the rendered iris independently of the face track.
      const sprite = pupil.children.find(child => child.visible);
      if (sprite) sprite.pivot.x += ((looking ? 4 : 0) - sprite.pivot.x) * Math.min(1, dt * 4);
    }
    blink -= dt;
    glance -= dt;
    if (responding) {
      actor.update(dt);
      softenSmile();
      return;
    }
    if (glance <= 0) {
      actor.state.setAnimation(0, 'b_ditou', false);
      actor.state.addAnimation(0, 'b_idle', true, 0);
      glance = 23 + Math.random() * 16;
      blink = 4;
    } else if (blink <= 0) {
      actor.state.setAnimation(3, 'h_biyan', false);
      actor.state.addAnimation(3, 'h_zhengyan', false, 0);
      actor.state.addEmptyAnimation(3, 0.1, 0);
      blink = 3 + Math.random() * 5;
    }
    actor.update(dt);
  });
  app.render();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function playback() {
    if (document.hidden || reduce.matches || !canvas.getClientRects().length) app.stop();
    else app.start();
  }
  const observer = new ResizeObserver(playback);
  observer.observe(canvas);
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  document.addEventListener('visibilitychange', playback, { signal });
  reduce.addEventListener('change', playback, { signal });
  playback();
  // Body, expression and mouth are separate tracks in the 504301 rig.
  function play(track, name, loop = false) {
    const entry = actor.state.setAnimation(track, name, loop);
    entry.mixDuration = track === 0 ? 0.25 : 0.1;
  }
  return {
    react({ body, expression, mouth, action }) {
      if (signal.aborted || reduce.matches) return;
      cancelSmile();
      responding = true;
      actor.state.setEmptyAnimation(3, 0.1);
      looking = action === 'window';
      if (action === 'listen') {
        play(3, 'h_biyan');
        actor.state.addAnimation(3, 'h_zhengyan', false, 1.25);
        actor.state.addEmptyAnimation(3, .1, 0);
      }
      play(0, body);
      actor.state.addAnimation(0, 'b_idle', true, 0).mixDuration = 0.35;
      play(1, expression);
      play(2, mouth, true);
    },
    linger() {
      if (!responding || signal.aborted || canvas.dataset.smile) return;
      // Finish the last mouth cycle while the happy eye track stays in place.
      const mouth = actor.state.getCurrent(2);
      if (mouth) mouth.loop = false;
      smileStart = performance.now();
      canvas.dataset.smile = 'hold';
      smileTimer = setTimeout(() => {
        canvas.dataset.smile = 'fade';
        actor.state.setAnimation(1, 'e_idle', true).mixDuration = .95;
        smileTimer = setTimeout(() => {
          responding = false;
          actor.state.setAnimation(2, 't_bizui', false).mixDuration = .2;
          blink = 2;
          glance = 16;
          cancelSmile();
        }, 950);
      }, 3000);
    },
    rest() {
      cancelSmile();
      if (!responding || signal.aborted) return;
      responding = looking = false;
      actor.state.setEmptyAnimation(3, .1);
      play(0, 'b_idle', true);
      actor.state.setEmptyAnimation(1, 0.18);
      actor.state.addAnimation(1, 'e_idle', false, 0.18);
      play(2, 't_bizui');
      blink = 2;
      glance = 13;
    },
  };
}
