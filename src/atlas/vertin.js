import { Application, BaseTexture } from 'pixi.js';
import { TextureAtlas } from '@pixi-spine/base';
import { AtlasAttachmentLoader, SkeletonBinary, Spine } from '@pixi-spine/runtime-3.8';

export async function mountVertin(canvas, signal) {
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
  ]);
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
  let responding = false;
  let blink = 3,
    glance = 16;
  actor.stateData.setMix('b_idle', 'b_ditou', 0.45);
  actor.stateData.setMix('b_ditou', 'b_idle', 0.55);
  app.ticker.add(() => {
    const dt = Math.min(app.ticker.deltaMS / 1000, 0.06);
    blink -= dt;
    glance -= dt;
    if (responding) {
      actor.update(dt);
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
    react({ body, expression, mouth }) {
      if (signal.aborted || reduce.matches) return;
      responding = true;
      actor.state.setEmptyAnimation(3, 0.1);
      play(0, body);
      actor.state.addAnimation(0, 'b_idle', true, 0).mixDuration = 0.35;
      play(1, expression);
      play(2, mouth, true);
    },
    rest() {
      if (!responding || signal.aborted) return;
      responding = false;
      play(0, 'b_idle', true);
      actor.state.setEmptyAnimation(1, 0.18);
      actor.state.addAnimation(1, 'e_idle', false, 0.18);
      play(2, 't_bizui');
      blink = 2;
      glance = 13;
    },
  };
}
