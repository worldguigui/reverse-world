import { useEffect, useRef, useState } from 'react';
import { Desk } from './Desk.jsx';
import { loadingCase } from './case.js';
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

function stage(host, setStatus, raster, raw) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  const canvas = renderer.domElement;
  host.prepend(canvas);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.z = 12;
  camera.far = 40;
  const room = host.parentElement;
  const frameBox = room.querySelector('.desk-frame');
  let home, view, actorLeft;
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
  let cityPin,
    cityPoint,
    globeFailed = false;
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
  let cityRequest = 0;
  const loader = loadingCase();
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
    if (city) {
      const t = motion.matches ? 1 : Math.min(1, (now - entrance) / duration);
      const remaining = (1 - t) ** 3;
      city.rotation.set(angles.lat + 0.45 * remaining, angles.lng - 0.22 * remaining, 0, 'XYZ');
      city.scale.setScalar(0.233 * angles.zoom * (1 - 0.42 * remaining));
      city.scale.y *= 1 - 0.84 * remaining;
      if (t < 1) again = true;
    }
    renderer.render(scene, camera);
    if (city && cityPin) {
      const p = cityPoint.clone().applyMatrix4(city.matrixWorld);
      const x = width / 2 + p.x * scale,
        y = height / 2 - p.y * scale;
      cityPin.hidden = x < 40 || x > width - 40 || y < 46 || y > height - 15;
      cityPin.style.transform = 'translate(' + x + 'px,' + y + 'px)';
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
          x < width - (active ? 56 : 80) &&
          y > (active ? 102 : 38) &&
          y < height - 22 &&
          !used.some(
            (p) => Math.abs(x - p.x) < (p.active ? 48 : 81) && Math.abs(y - p.y) < (p.active ? 55 : 36),
          );
        el.hidden = !show;
        if (show) {
          used.push({ x, y, active });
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
    actorLeft = room.querySelector('.timekeeper').getBoundingClientRect().left;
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
  canvas.onpointerdown = (e) => {
    if (e.pointerType === 'touch' && contacts.size < 2) {
      contacts.set(e.pointerId, e);
      canvas.setPointerCapture(e.pointerId);
      if (contacts.size === 2) {
        drag = null;
        return;
      }
    }
    if (e.button !== 0 || !e.isPrimary) return;
    target.lng = angles.lng;
    idleAt = performance.now() + 9000;
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, ...angles };
  };
  canvas.onpointermove = (e) => {
    if (contacts.has(e.pointerId)) {
      const previous = contacts.size === 2 ? span() : 0;
      contacts.set(e.pointerId, e);
      if (previous) return zoom(span() / previous);
    }
    if (!drag || !e.isPrimary) return;
    const radius = region || !globe ? scale * angles.zoom : globe.root.scale.x * scale;
    target.lng = drag.lng + ((e.clientX - drag.x) * (region ? 1 : -1)) / radius;
    target.lat = clamp(drag.lat + (e.clientY - drag.y) / radius, region ? 0.13 : -1.57, region ? 1.38 : 1.57);
    wake();
  };
  canvas.onlostpointercapture = (e) => {
    contacts.delete(e.pointerId);
    drag = null;
  };
  function zoom(factor) {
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
    const lat = region ? 0.52 : clamp((focus?.lat ?? 42) - 9, -80, 80) * rad;
    const lng = region ? -0.39 : ((focus?.lng ?? 0) - 14) * rad;
    target.lng = angles.lng + wrap(lng - angles.lng);
    target.lat = lat;
    wake();
  }
  createGlobe(raster, raw, progress)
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
    update(next, event, marks) {
      const location = event.site;
      if (next) {
        cityPin = host.querySelector('.local-pin');
        cityPoint = localPoint(event);
      }
      pins = marks;
      const moved = focus?.id !== location?.id;
      focus = location;
      if (next !== region) {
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
          loader(10, cityLoading);
          const request = ++cityRequest;
          import('./city.js')
            .then(async ({ createCity }) => {
              if (closed || request !== cityRequest || next !== region) return;
              loader(65, cityLoading);
              await paint();
              if (request !== cityRequest) return;
              if (closed || next !== region || city) return;
              city = createCity(region);
              entrance = performance.now();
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
      wake();
    },
    reset,

    zoom,
    destroy() {
      closed = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      dispose(scene);
      sun.shadow.dispose();
      renderer.dispose();
      clearInterval(idleTimer);
      host.onwheel = null;
      canvas.remove();
    },
  };
}

// Schematic positions on the two dioramas. Events sharing coordinates share a pin.
function localPoint({ site, lat, lng }) {
  if (site.id === 'london') {
    if (lng < -0.3) return new T.Vector3(-2.7, 0.4, -1.3);
    if (lat > 51.515) return new T.Vector3(2.2, 0.4, -1.25);
    if (lat > 51.51) return new T.Vector3(0.8, -0.4, 0.15);
    return new T.Vector3(-0.36, -0.62, 0.08);
  }
  return new T.Vector3(clamp((lng + 87.7) * 41, -3.1, 3.1), -0.45, clamp((41.91 - lat) * 72, -1.2, 1.75));
}

export function Stage({ event, region, places, choose, leave, raster }) {
  const [useMap, setUseMap] = useState(false);
  const host = useRef(null),
    api = useRef(null);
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
  useEffect(() => {
    const marks = Array.from(host.current.querySelectorAll('.pin'), (el) => {
      const p = places.get(el.dataset.site).site;
      return { el, point: onSphere(p.lat, p.lng, 1.014), active: p.id === event.site?.id };
    }).sort((a, b) => Number(b.active) - Number(a.active));
    api.current?.update(city, event, marks);
  }, [city, event, places, useMap]);
  return (
    <section className="stage" aria-label={region ? '区域模型' : '世界地球仪'}>
      <div className="room">
        <div className="desk-frame" aria-hidden="true" />
        <div className="viewport" ref={host}>
          {region && (
            <span hidden className="local-pin">
              <i>{event.title}</i>
            </span>
          )}
          {!region &&
            Array.from(places.values(), (e) => (
              <button
                key={e.site.id}
                hidden
                className="pin"
                data-site={e.site.id}
                aria-pressed={event.site?.id === e.site.id}
                onClick={() => {
                  choose(e);
                  if (event.site === e.site) api.current?.reset();
                }}
              >
                <span>
                  {e.site.name}
                  {event.site?.id === e.site.id && <small>{e.site.en}</small>}
                </span>
              </button>
            ))}
        </div>
        <Desk region={region} site={event.site} />
      </div>
      {status && status !== globeLoading && status !== cityLoading && (
        <div className="stage-status" role="status">
          {status}
        </div>
      )}
      {region && (
        <Button variant="outline" startIcon="←" className="leave" onClick={leave}>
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
