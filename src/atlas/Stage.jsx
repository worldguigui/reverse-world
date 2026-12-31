import './sceneRain.css';
import { shotFor, resolvedShot, ease } from '../core/scenery.js';
import { useEffect, useRef, useState } from 'react';
import { chapterTitle, siteChapters, sceneRoute, sceneWindow } from './catalog.js';
import { WindowRain } from './WindowRain.jsx';
import { Desk } from './Desk.jsx';
import { loadingCase, reopenCase } from './case.js';
import { Button, IconButton } from 'archive-ui-react';
import * as T from 'three';
import { createGlobe, onSphere } from './globe.js';

const clamp = T.MathUtils.clamp,
  rad = Math.PI / 180;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function dispose(group) {
  group.traverse((o) => {
    o.geometry?.dispose();
    o.material?.map?.dispose();
    o.material?.dispose();
  });
}

const globeLoading = '正在装配地球仪…';
const cityLoading = '正在展开区域…';

export function stage(host, setStatus, raster, raw, preview = false) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  const canvas = renderer.domElement;
  host.prepend(canvas);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.z = 12;
  camera.far = 40;
  const room = host.parentElement;
  const frameBox = room.querySelector('.desk-frame') ?? host;
  let home, view, actorLeft;
  // Render the live globe from the case camera, anchored at the brass foot.
  const introCamera=new T.Camera();
  introCamera.matrixAutoUpdate=false;
  let openingView=null;
  function changeCamera({detail}) {
    openingView=detail;
    if(frame) cancelAnimationFrame(frame);
    render();
  }
  host.addEventListener('case-camera',changeCamera);
  const sun = new T.DirectionalLight(0xffebc6, 2.75);
  sun.position.set(1.9, 3.4, 2.88);
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, bottom: -1.6, top: 1.6, near: 1, far: 9 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.002;
  sun.shadow.bias = -0.0003;
  renderer.shadowMap.type = T.PCFShadowMap;
  const edge = new T.DirectionalLight(0xbddde7, 1.35);
  edge.position.set(-1, 0.45, -0.22);
  scene.add(new T.HemisphereLight(0xfff9e8, 0xa09b9b, 1.04), sun, edge);
  let globe,
    city,
    focus = null,
    region = null,
    closed = false,
    frame = 0,
    drag;
  let globeFailed = false;
  let width,
    height,
    scale,
    pins = [],
    lastTime = 0,
    entrance = 0,
    duration = 0;
  const angles = { lat: 32 * rad, lng: -16 * rad, zoom: 1 };
  const target = { ...angles };
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let cityRequest = 0, collapsing = false;
  let flip = 0, destination = 0, turnTime = 0;
  const loader = preview ? () => {} : loadingCase();
  loader(18, globeLoading);
  let idleAt = performance.now() + 7500;
  const idleTimer = setInterval(() => {
    if (!motion.matches && !document.hidden && !region && !drag && performance.now() > idleAt && globe)
      wake();
  }, 65);
  const paint = () => new Promise((resolve) => setTimeout(resolve, 32));
  let percent = 18;
  const progress = async (n) => {
    percent = n;
    if (!closed && !region) loader(n, globeLoading);
    await paint();
  };
  // Orthographic projection makes the printed index an affine surface. Place
  // real buttons in page coordinates so focus, hit testing and zoom stay in sync.
  function projectIndex() {
    const index = host.querySelector('.region-nav');
    const tab = host.querySelector('.turn-page');
    if (!index || !tab) {
      host.dataset.page='map';
      return;
    }
    const point = (x, z) => new T.Vector3(x, .2, z).applyMatrix4(city.matrixWorld);
    const corner = point(destination ? -3.95 : 3.95, 2.1);
    const tabX = width / 2 + corner.x * scale;
    const tabY = height / 2 - corner.y * scale + (width < 520 ? 18 : 0);
    tab.style.left = clamp(tabX, 42, width - 42) + 'px';
    tab.style.top = clamp(tabY, 24, height - 24) + 'px';
    host.dataset.page = flip !== destination ? 'turning' : flip ? 'index' : 'map';
    tab.setAttribute('aria-disabled', String(flip !== destination));
    tab.style.visibility = collapsing ? 'hidden' : 'visible';
    const label = destination ? 'Back' : 'Next';
    if (tab.textContent !== label) tab.textContent = label;
    tab.classList.toggle('back', !!destination);
    index.style.visibility = flip === 1 && !collapsing ? 'visible' : 'hidden';
    if (flip !== 1) return;
    const origin = point(.39, -1.18);
    const right = point(3.58, -1.18).sub(origin);
    const down = point(.39, 1.77).sub(origin);
    const w = right.length() * scale * 1.04;
    const h = down.length() * scale;
    const x = width / 2 + origin.x * scale;
    const y = height / 2 - origin.y * scale;
    index.style.width = w + 'px';
    index.style.height = h + 'px';
    index.style.transform = 'matrix(' + [right.x * scale / w, -right.y * scale / w,
      down.x * scale / h, -down.y * scale / h, x, y].join(',') + ')';
  }
  let cameraPose={yaw:0,pitch:0,light:1}, fromPose, instant;
  let config, takeSettings = {}, layoutKey, startTime, startPan, startZoom, milliseconds;
  let layoutSources = [];
  let framing = 0, aim = 0, frameZoom = 1, lens = 1;
  let clips = [], selected, generation = 0;
  async function refreshScenes() {
    const book = city;
    if (!book) return;
    const ticket = ++generation;
    const take = !!takeSettings.labels;
    const images = take ? [] : await Promise.all(clips.map(async item => {
      const source=item.sceneImage||item.image;
      if (!source?.startsWith('data:image/') && !source?.startsWith('blob:') && !source?.startsWith('./atlas/prints/') && !source?.startsWith('./books/') && !source?.startsWith('./world-assets/')) return null;
      const image = new Image();
      image.src = source;
      try { await image.decode(); return image; } catch { return null; }
    }));
    if (closed || book !== city || ticket !== generation) return;
    book.userData.display(clips, selected, images, take);
    host.classList.toggle("river-scene",take);
    wake();
  }
  function projectScenes() {
    const thread = host.querySelector('.story-thread');
    if (thread) {
      thread.hidden = !!(flip || destination || collapsing);
      const edge = new T.Vector3(0,.2,2.16).applyMatrix4(city.matrixWorld);
      thread.style.top = clamp(height/2-edge.y*scale+9, height*.65,height-23)+'px';
    }
    const visible = !flip && !destination && !collapsing && Math.abs(city.rotation.y)<1.32 && city.rotation.x<1.35;
    const slots = city.userData.scenes;
    for (const el of host.querySelectorAll('.scene-hit')) {
      const slot = slots.find(s => s.id === el.dataset.event);
      el.hidden = !visible || !slot || slot.hinge.scale.y < .4;
      if (el.hidden) continue;
      const {matrixWorld} = slot.print;
      const river=host.classList.contains('river-scene');
      const center = new T.Vector3(0, river?-.625:0,0).applyMatrix4(matrixWorld);
      const horizontal = new T.Vector3(river?2.18:2.58, river?-.625:0, 0).applyMatrix4(matrixWorld).sub(center);
      const vertical = new T.Vector3(0, river?-.97:-1.58, 0).applyMatrix4(matrixWorld).sub(center);
      const x = width / 2 + (center.x - (horizontal.x + vertical.x) / 2) * scale;
      const y = height / 2 - (center.y - (horizontal.y + vertical.y) / 2) * scale;
      el.style.transform = 'matrix(' + [horizontal.x*scale/100, -horizontal.y*scale/100,
        vertical.x*scale/60, -vertical.y*scale/60, x, y].join(',') + ')';
    }
  }
  function render() {
    frame = 0;
    const now = performance.now();
    const delta = Math.min(55, now - lastTime);
    lastTime = now;
    let again = false;
    for (const key of ['lat', 'lng', 'zoom']) {
      const diff = target[key] - angles[key];
      if (motion.matches || Math.abs(diff) < 0.00035) angles[key] = target[key];
      else {
        angles[key] += diff * (1 - Math.exp(-delta / (drag ? 22 : 104)));
        again = true;
      }
    }
    host.dataset.zoom = angles.zoom.toFixed(3);
    if (globe) globe.root.visible = !region;
    if (globe && !region && home) {
      const z = angles.zoom;
      const push = T.MathUtils.smoothstep(z, 1.08, 2.45);
      const mix = T.MathUtils.lerp;
      const small = width <= 760 && height >= width;
      const cx = mix(home.left + home.width / 2, small ? width * 0.43 : home.left + home.width * 0.54, push);
      const cy = mix(
        home.bottom - home.height * 0.04 - 1.44 * home.radius * Math.min(z, 1.2),
        view.top + view.height * 0.53,
        push,
      );
      const cover = Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy)) * 1.05;
      const radius = z <= 1.45 ? home.radius * z : mix(home.radius * 1.45, cover, (z - 1.45) / 3.55);
      globe.root.scale.setScalar(radius / scale);
      globe.root.position.set((cx - width / 2) / scale, (height / 2 - cy) / scale, 0);
      const idle = motion.matches || drag ? 0 : Math.max(0, now - idleAt);
      const drift = 0.115 * Math.sin(idle / 2600) * Math.min(1, idle / 1800) * (1 - push);
      globe.earth.rotation.set(
        angles.lat + push * 9 * rad,
        -angles.lng + drift - push * 14 * rad,
        -0.16,
        'ZXY',
      );
      const fade = T.MathUtils.smoothstep(z, 1.12, 1.84);
      room.style.setProperty('--map-fade', fade);
      room.classList.toggle('close-up', z > 1.24);
      host.dataset.radius = radius.toFixed(1);
    }
    if (city && !collapsing) {
      const t = motion.matches ? 1 : Math.min(1, (now - entrance) / duration);
      const remaining = (1 - t) ** 3;
      if (flip !== destination) {
        const step = motion.matches ? 1 : Math.min(1, (now - turnTime) / 1040);
        flip = destination ? step : 1 - step;
        if (flip !== destination) again = true;
      }
      const reading = T.MathUtils.smoothstep(flip, .06, .77);
      const arch = Math.sin(Math.PI * T.MathUtils.smoothstep(flip, .34, 1));
      const mix = (from, to) => T.MathUtils.lerp(from, to, reading);
      const elapsed = instant ? Infinity : now-startTime;
      const progress = milliseconds ? ease(elapsed/milliseconds,takeSettings.ease) : 1;
      for (const k of ['yaw','pitch','light'])
        cameraPose[k]=T.MathUtils.lerp(fromPose[k],takeSettings[k] ?? (k==='light'?1:0),progress);
      sun.intensity=2.75*cameraPose.light;
      if (progress < 1) again = true;
      if (city.userData.pose(config,takeSettings,elapsed,milliseconds)) again=true;
      if (config?.shots[selected] || (preview && !milliseconds)) {
        framing = T.MathUtils.lerp(startPan,aim,progress);
        lens = T.MathUtils.lerp(startZoom,frameZoom,progress);
      } else {
        framing += (aim-framing) * (motion.matches ? 1 : 1-Math.exp(-delta/190));
        lens += (frameZoom-lens)*(motion.matches ? 1 : 1-Math.exp(-delta/190));
      }
      if (Math.abs(aim-framing)>.001 || Math.abs(lens-frameZoom)>.001) again = true;
      const pan = framing * (1-reading) * (1-T.MathUtils.smoothstep(Math.abs(wrap(angles.lng)),.25,1));
      const yaw = wrap(angles.lng)+cameraPose.yaw + .115*pan;
      city.rotation.set(mix(angles.lat+cameraPose.pitch, 1.27), mix(yaw, 0), 0, 'XYZ');
      host.dataset.pitch = angles.lat.toFixed(3);
      host.dataset.yaw = yaw.toFixed(3);
      // At high elevation the long edge sweeps across the vertical axis.
      // Fit the rotated cover and the lifted cutouts without changing the initial framing.
      const across = Math.abs(Math.sin(yaw)), along = Math.abs(Math.cos(yaw));
      const depth = (4.15 * across + 2.48 * along) * Math.sin(angles.lat);
      const top = Math.max(depth, 4.05 * Math.cos(angles.lat) +
        (3.65 * across + 1.06 * along) * Math.sin(angles.lat));
      const bottom = depth + .29 * Math.cos(angles.lat);
      const fit = Math.min(width / mix(Math.max(9.35, 8.6 * along + 5.3 * across), 8.8),
        height / (mix(Math.max(6, top + bottom + .48), 5.8) + 1.55 * arch)) / scale;
      const zoom = T.MathUtils.lerp(angles.zoom * lens, 1, T.MathUtils.smoothstep(flip, 0, .34));
      city.scale.setScalar(fit * zoom * (1 - 0.16 * remaining));
      const base = (-1.37 - remaining * 1.6) * fit * zoom - Math.max(0, height * .45 / scale - 2.7 * fit);
      const orbit = T.MathUtils.smoothstep(Math.max(across, Math.abs(angles.lat - .42), 1 - Math.cos(yaw)), .1, .48);
      const center = T.MathUtils.lerp(base, (bottom - top) * .5 * fit * zoom, orbit);
      city.position.set(-.29 * pan * fit, mix(center, -.12 * fit) - .74 * fit * arch, 0);
      if (city.userData.open(t, flip, motion.matches ? 1 : 1 - Math.exp(-delta / 115))) again = true;
      if (t < 1) again = true;
    }
    if(openingView && globe && !region && home){
      const {view,projection,unit,pitch,level,surfaceZ}=openingView;
      const {position,scale:radius}=globe.root;
      const base=position.y-1.44*radius.x;
      const z=surfaceZ(height/2-base*scale);
      const k=unit*scale;
      const model=new T.Matrix4().makeTranslation(position.x*k,level,z)
        .multiply(new T.Matrix4().makeRotationX(-pitch))
        .multiply(new T.Matrix4().makeScale(k,k,k))
        .multiply(new T.Matrix4().makeTranslation(-position.x,-base,0));
      introCamera.matrix.copy(view).multiply(model).invert();
      introCamera.matrixWorldNeedsUpdate=true;
      // THREE.Camera removes uniform scale from its view matrix. Preserve
      // the conversion from globe units to case units in the projection.
      const conversion=1/introCamera.matrix.getMaxScaleOnAxis();
      introCamera.projectionMatrix.copy(projection).scale(new T.Vector3(conversion,conversion,conversion));
      introCamera.projectionMatrixInverse.copy(introCamera.projectionMatrix).invert();
      renderer.render(scene,introCamera);
    } else renderer.render(scene, camera);
    if (city) {
      projectIndex();
      projectScenes();
    }
    if (globe && !region) {
      const used = [];
      for (const { el, point, active } of pins) {
        const v = point.clone().applyMatrix4(globe.earth.matrixWorld);
        const x = width / 2 + v.x * scale,
          y = height / 2 - v.y * scale;
        const show =
          y > view.top + 26 &&
          y < view.top + view.height * 0.83 &&
          (active || x + 68 < actorLeft + (width <= 760 ? 0 : 30)) &&
          v.z > 0.14 &&
          x > 32 &&
          x < width - (active ? 56 : 115) &&
          y > (active ? 102 : 38) &&
          y < height - 22 &&
          !used.some(
            (p) => p.active
              ? (x > p.x - 216 && x < p.x + 65 && y > p.y - 126 && y < p.y - 8) ||
                (Math.abs(x - p.x) < 48 && Math.abs(y - p.y) < 55)
              : Math.abs(x - p.x) < 109 && Math.abs(y - p.y) < 36,
          );
        el.hidden = !show;
        if (show) {
          used.push({ x, y, active });
          if (active) el.classList.toggle('inset-print', x < (width <= 760 ? 115 : 142));
          el.style.transform = 'translate(' + x + 'px,' + y + 'px)';
        }
      }
    }
    if (again) wake();
  }
  function wake() {
    if (!closed && !frame) frame = requestAnimationFrame(render);
  }
  const resize = new ResizeObserver(() => {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    view = room.getBoundingClientRect();
    actorLeft = room.querySelector('.timekeeper')?.getBoundingClientRect().left ?? width;
    home = frameBox.getBoundingClientRect();
    home.radius = Math.min(home.width * 0.43, home.height * 0.364) / 1.24;
    scale = Math.min(width * 0.413, height * 0.416);
    camera.right = width / (2 * scale);
    camera.left = -camera.right;
    camera.top = height / (2 * scale);
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    wake();
  });
  resize.observe(host);
  resize.observe(frameBox);
  const contacts = new Map();
  const span = () => {
    const [a, b] = contacts.values();
    return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
  };
  // Dragging over a paper clipping rotates the diorama just like the page beneath it.
  let paperDrag = false;
  host.onpointerdown = (e) => {
    if (!e.target.matches('canvas, .scene-hit')) return;
    paperDrag = false;
    if (flip || destination) return;
    if (e.pointerType === 'touch' && contacts.size < 2) {
      contacts.set(e.pointerId, e);
      e.target.setPointerCapture(e.pointerId);
      if (contacts.size === 2) {
        drag = null;
        return;
      }
    }
    if (e.button !== 0 || !e.isPrimary) return;
    target.lng = angles.lng;
    idleAt = performance.now() + 9000;
    e.target.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, ...angles };
  };
  host.onpointermove = (e) => {
    if (contacts.has(e.pointerId)) {
      const previous = contacts.size === 2 ? span() : 0;
      contacts.set(e.pointerId, e);
      if (previous) return zoom(span() / previous);
    }
    if (!drag || !e.isPrimary) return;
    if (region && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) paperDrag = true;
    const radius = region || !globe ? scale * angles.zoom : globe.root.scale.x * scale;
    target.lng = drag.lng + ((e.clientX - drag.x) * (region ? 1 : -1)) / radius;
    const pitch = drag.lat + (e.clientY - drag.y) / radius;
    target.lat = region ? clamp(pitch, .13, Math.PI / 2) : clamp(pitch, -1.57, 1.57);
    wake();
  };
  host.onlostpointercapture = (e) => {
    contacts.delete(e.pointerId);
    drag = null;
  };
  function zoom(factor) {
    if (flip || destination) return;
    idleAt = performance.now() + 8000;
    target.zoom = clamp(target.zoom * factor, 0.78, region ? 1.75 : 5);
    wake();
  }
  host.onwheel = (e) => {
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    zoom(Math.exp(-e.deltaY * 0.001));
  };
  function reset(keepZoom = false) {
    drag = null;
    contacts.clear();
    idleAt = performance.now() + 8000;
    if (!keepZoom) target.zoom = 1;
    const lat = region ? 0.42 : clamp((focus?.lat ?? 42) - 9, -80, 80) * rad;
    const lng = region ? -0.08 : ((focus?.lng ?? 0) - 14) * rad;
    target.lng = region ? lng : angles.lng + wrap(lng - angles.lng);
    target.lat = lat;
    wake();
  }
  if (!preview) createGlobe(raster, raw, progress)
    .then((result) => {
      if (closed) return dispose(result.root);
      globe = result;
      scene.add(globe.root);
      if (!region) {
        loader(100, '装配完成');
        setStatus('');
      }
      wake();
    })
    .catch((err) => {
      console.error(err);
      globeFailed = true;
      if (!closed && !region) {
        loader(100, '载入失败');
        setStatus('地球仪载入失败，可继续阅读档案');
      }
    });
  return {
    update(next, event, marks, neighbourhood, shot, route=[]) {
      aim = shot;
      config = event?.scenery;
      const lastLabels = takeSettings.labels;
      takeSettings = resolvedShot(event,route);
      fromPose={...cameraPose};
      if (!next) sun.intensity=2.75;
      frameZoom = takeSettings.zoom ?? 1;
      startPan = framing;
      startZoom = lens;
      startTime = performance.now();
      instant = motion.matches || next !== region || selected === event.id;
      milliseconds = instant ? 0 : takeSettings.duration ?? 760;
      // Compare the actual sources without serializing large data URLs on every drag.
      const sources = [config?.background, ...(config?.layers ?? []).map(l=>l.asset)]
        .map(id=>event.assets?.[id]?.src);
      const replaced = sources.some((src,i)=>src!==layoutSources[i]);
      layoutSources = sources;
      const key = JSON.stringify([event.site?.name,event.site?.en,event.site?.plate,
        config?.background,config?.layers.map(l=>[l.id,l.cut,l.asset])]);
      if (next !== region || motion.matches) framing = aim;
      const changed = lastLabels !== takeSettings.labels || selected !== event.id || clips.length !== neighbourhood.length ||
        clips.some((item,i) => {
          const other = neighbourhood[i];
          return item.id !== other.id || item.sceneImage !== other.sceneImage ||
            item.image !== other.image || item.title !== other.title || item.place?.slot !== other.place?.slot;
        });
      clips = neighbourhood;
      selected = event.id;
      const location = event.site;
      pins = marks;
      const moved = focus?.id !== location?.id;
      focus = location;
      if (next !== region || (next && (replaced || key !== layoutKey))) {
        layoutKey = key;
        host.classList.remove("river-scene");
        destination = flip = 0;
        const tab = host.querySelector('.turn-page');
        if (tab) tab.style.visibility = 'hidden';
        collapsing = false;
        const request = ++cityRequest;
        delete host.dataset.folio;
        delete host.dataset.page;
        const index = host.querySelector('.region-nav');
        if (index) index.style.visibility = 'hidden';
        duration = region ? 460 : 1050;

        region = next;
        room.style.removeProperty('--map-fade');
        room.classList.remove('close-up');
        renderer.shadowMap.enabled = sun.castShadow = !!next;
        if (city) {
          scene.remove(city);
          dispose(city);
          city = null;
        }
        if (region) {
          setStatus(cityLoading);
          // The suitcase already opened on startup. Keep the folding paper visible.
          if (!globe) loader(10, cityLoading);

          import('./city.js')
            .then(async ({ createCity, loadScenery }) => {
              if (closed || request !== cityRequest || next !== region) return;
              if (!globe) loader(65, cityLoading);
              const {plate,layers,images} = await loadScenery(location,config,event.assets);
              if (request !== cityRequest) return;
              if (closed || next !== region || city) return;
              city = createCity(location, plate, layers, images);
              refreshScenes();
              host.dataset.folio = next;
              entrance = performance.now() - (preview ? duration : 0);
              scene.add(city);
              loader(100, '区域就绪');
              setStatus('');
              wake();
            })
            .catch((err) => {
              console.error(err);
              if (!closed && request === cityRequest && region === next) {
                loader(100, '载入失败');
                setStatus('场景不可用，请返回地球仪');
              }
            });
        } else {
          loader(globe || globeFailed ? 100 : percent, globeLoading);
          setStatus(globe ? '' : globeFailed ? '地球仪载入失败，可继续阅读档案' : globeLoading);
        }
        reset();
        Object.assign(angles, target);
        canvas.animate(
          [
            { opacity: 0, transform: 'scale(.93)' },
            { opacity: 1, transform: 'scale(1)' },
          ],
          { duration: motion.matches ? 0 : 550 },
        );
      } else if (moved) reset(!region && target.zoom > 1.2);
      else if (changed && city) refreshScenes();
      wake();
    },
    pick(x,y) {
      const box=canvas.getBoundingClientRect();
      const ray=new T.Raycaster();
      ray.setFromCamera({x:2*(x-box.left)/box.width-1,y:1-2*(y-box.top)/box.height},camera);
      return city?.userData.pick(ray);
    },
    dragScale: () => (city?.scale.x || 1) * scale,
    didDrag: () => paperDrag,
    turn() {
      if (!city || collapsing || flip !== destination) return;
      destination = 1 - destination;
      turnTime = performance.now();
      wake();
    },
    fold() {
      if (!city || motion.matches) return;
      const start = performance.now();
      collapsing = true;
      projectScenes();
      const book = city;
      const progress = Math.min(1, (start - entrance) / duration);
      const size = book.scale.x, y = book.position.y;
      return new Promise(resolve => {
        function close(now) {
          if (closed || city !== book) return resolve(false);
          const t = Math.min(1, (now - start) / 440);
          book.userData.open(progress * (1 - t), flip);
          book.scale.setScalar(size * (1 - .4 * t*t));
          book.position.y = y - t*t*1.8;
          renderer.render(scene, camera);
          projectIndex();
          if (t < 1) requestAnimationFrame(close);
          else resolve(true);
        }
        requestAnimationFrame(close);
      });
    },
    reset,

    zoom,
    destroy() {
      host.removeEventListener('case-camera',changeCamera);
      closed = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      dispose(scene);
      sun.shadow.dispose();
      renderer.dispose();
      clearInterval(idleTimer);
      host.onpointerdown = host.onpointermove = host.onlostpointercapture = host.onwheel = null;
      canvas.remove();
    },
  };
}

// Some catalogue dates order the story, while the prose gives the era on the page.
function storyYear(event) {
  const year = event.description?.match(/^([〇零一二三四五六七八九]{4})年/)?.[1];
  return year?.replace(/./g, c => '〇一二三四五六七八九'.indexOf(c === '零' ? '〇' : c))
    ?? event.date?.match(/\d{4}/)?.[0];
}

const thumbnails=new Map();
function cityThumbnail(key) {
  if (!thumbnails.has(key)) {
    thumbnails.set(key,import('./city.js').then(async ({loadPlate})=>{
      const plate=await loadPlate(key);
      const canvas=document.createElement('canvas');
      canvas.width=240;
      canvas.height=Math.round(240*plate.height/plate.width);
      canvas.getContext('2d').drawImage(plate,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/webp');
    }).catch(()=>null));
  }
  return thumbnails.get(key);
}

function PlacePrint({entry}) {
  const {site,placeArt,assets,scenery}=entry;
  const source=assets?.[scenery?.illustration || scenery?.background]?.src || placeArt;
  const plate=site.plate??site.id;
  const key=plate.includes(',')||plate.startsWith('place:')?'archive':plate;
  const [preview,setPreview]=useState(null);
  useEffect(()=>{
    if (source) return;
    let current=true;
    cityThumbnail(key).then(src=>{if(current)setPreview(src);});
    return ()=>{current=false;};
  },[key,source]);
  return <em className="globe-print">
    {(source||preview) && <img alt="" src={source||preview}/>}
  </em>;
}

export function Stage({ scenery, event, region, all, chapters, events, groupId, choose, enter, places, openChapter, leave, raster, quiet, reading }) {
  const {main,assets}=scenery;
  const roomImage=assets[main.room]?.src;
  const [useMap, setUseMap] = useState(false);
  const host = useRef(null),
    api = useRef(null);
  const folding = useRef(false);
  const [status, setStatus] = useState(globeLoading);
  useEffect(() => {
    try {
      setStatus(globeLoading);
      api.current = stage(host.current, setStatus, raster, useMap);
    } catch (err) {
      console.error(err);
      loadingCase()(100, '场景不可用');
      setStatus('浏览器无法显示 3D 场景，可继续阅读档案');
    }
    return () => api.current?.destroy();
  }, [useMap, raster]);
  const city = region ? event.site.id : null;
  const pages = city ? siteChapters(all, chapters, city) : [];
  const route = city ? sceneRoute(events,event,groupId) : [];
  const step = route.indexOf(event);
  const take = city ? shotFor(event) : null;
  useSceneSound(assets[take?.sound]?.src,event.id,main.volume);
  // Filters narrow navigation and clippings, never the authored motion track.
  const motionRoute = city ? sceneRoute(all,event,groupId) : [];
  const shot = scenePan(motionRoute,event);
  const neighbours = city ? sceneWindow(events, event, groupId) : [];
  useEffect(() => {
    const marks = city ? []
      : Array.from(host.current.querySelectorAll('.pin'), (el) => {
          const p = places.get(el.dataset.site).site;
          return { el, point: onSphere(p.lat, p.lng, 1.014), active: p.id === event.site?.id };
        }).sort((a, b) => Number(b.active) - Number(a.active));
    api.current?.update(city, event, marks, neighbours, shot, motionRoute);
  }, [city, event, places, useMap, raster, events, all, groupId]);
  async function closeFolio() {
    if (folding.current) return;
    folding.current = true;
    const done = await api.current?.fold();
    folding.current = false;
    if (done !== false) leave();
  }
  useEffect(() => {
    if (!city || quiet) return;
    function key(e) {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        closeFolio();
      }
    }
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [city, quiet, leave]);
  return (
    <section className="stage" aria-label={region ? '区域模型' : '世界地球仪'}>
      <div className="room" data-rain={main.rain} style={{
        '--room-image':roomImage ? 'url("'+roomImage+'")' : undefined,
        filter:main.brightness===1?undefined:'brightness('+main.brightness+')'
      }}>
        <WindowRain />
        <div className="desk-frame" aria-hidden="true" />
        <div className="viewport" ref={host}>
          {pages.length > 0 && (
            <button type="button" className="turn-page"
              onClick={() => api.current?.turn()} />
          )}
          {pages.length > 0 && (
            <div className="region-nav"  role="group" aria-label={event.site.name + '相关章节'}>
              {pages.map(({ group, start }) => (
                <button
                  key={group.id}
                  aria-pressed={event.groups.includes(group)}
                  onClick={() => openChapter(group, start)}
                >
                  {chapterTitle(group.name)}
                </button>
              ))}
            </div>
          )}
          <SceneRain weather={take?.weather}/>
          {city && <Thread key={city+':'+route[0]?.id} route={route} step={step} choose={choose} />}
          {neighbours.map(item => (
            <button key={item.id} className="scene-hit" hidden data-event={item.id}
              aria-label={'查看场景 · ' + item.title} aria-pressed={item === event}
              title={item.title + ' · ' + item.date}
              onClick={e => {
                if (!e.detail || !api.current?.didDrag()) choose(item);
              }} />
          ))}
          {!region &&
            Array.from(places.values(), (e) => (
              <button
                key={e.site.id}
                hidden
                className="pin"
                data-site={e.site.id}
                aria-pressed={event.site?.id === e.site.id}
                aria-label={'进入区域 · ' + e.site.name}
                onClick={() => enter(e)}
              >
                <span>
                  <PlacePrint entry={e}/>
                  {e.site.name}
                  {event.site?.id === e.site.id && <small>{e.site.en}</small>}
                </span>
              </button>
            ))}
        </div>
        <Desk main={main} assets={assets}
          region={region}
          site={event.site}
          context={{ quiet: !!region || quiet, reading, eventId: event.id, year: storyYear(event) }}
        />
        {!region && main.intro && <button type="button" className="desk-case" title="进入箱中书房"
          aria-label="进入箱中书房" onClick={reopenCase} />}
      </div>
      {status && status !== globeLoading && status !== cityLoading && (
        <div className="stage-status" role="status">
          {status}
        </div>
      )}
      {region && (
        <Button variant="outline" startIcon="←" className="leave" onClick={closeFolio}>
          返回地球仪
        </Button>
      )}
      {raster && !region && (
        <Button variant="outline" size="sm" className="leave" onClick={() => setUseMap((v) => !v)}>
          {useMap ? '图志底图' : '项目底图'}
        </Button>
      )}
      <div className="zoom">
        <IconButton variant="ghost" aria-label="放大" onClick={() => api.current?.zoom(1.2)}>
          ＋
        </IconButton>
        <IconButton
          variant="ghost"
          aria-label="复位视角"
          title="复位视角"
          onClick={() => api.current?.reset()}
        >
          ◎
        </IconButton>
        <IconButton variant="ghost" aria-label="缩小" onClick={() => api.current?.zoom(0.83)}>
          −
        </IconButton>
      </div>
    </section>
  );
}


function Thread({route,step,choose}) {
  const start=Math.max(0,Math.min(step-3,route.length-7));
  const visible=route.slice(start,start+7);
  const x=i=>visible.length===1?50:100*i/(visible.length-1);
  return <div className="story-thread" role="group" aria-label="本章在此地的事件"
    style={{'--progress':x(step-start)+'%'}}>
    {visible.length>1 && <div className="filament"><i/></div>}
    {visible.map((item,i)=><button key={item.id} type="button"
      style={{left:x(i)+'%'}} data-past={i+start<step}
      aria-current={i+start===step?'step':undefined}
      aria-label={(i+start+1)+' / '+route.length+' · '+item.title}
      title={item.title} onClick={()=>choose(item)}>
      {String(i+start+1).padStart(2,'0')}
    </button>)}
  </div>
}

export function SceneRain({weather}) {
  return weather && (<div className={'up-rain '+weather} aria-hidden="true">
            {Array.from({length:56},(_,i)=><i key={i} style={{left:(i*37)%100+'%',animationDelay:-i*.27+'s',animationDuration:1.2+(i%9)*.14+'s'}}/>)}
          </div>);
}

export function scenePan(route,event) {
  return shotFor(event).pan ?? (route.length < 2 ? 0 :
    -Math.cos(Math.PI * route.indexOf(event) / Math.min(5,route.length-1)));
}

export function useSceneSound(src,eventId,volume) {
  useEffect(()=>{
    if (!src) return;
    const clip=new Audio(src);
    clip.volume=volume;
    clip.play().catch(()=>{});
    return ()=>{clip.pause();clip.removeAttribute('src');};
  },[src,eventId,volume]);
}
