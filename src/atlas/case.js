import "./case.css";
import {prepareRecord} from "./record.js";
import { opening, caseGate } from "./Opening.js";

let overlay;
export function loadingCase() {
  if (overlay) return overlay;
  const arrival=document.getElementById('arrival');
  arrival?.querySelector('div')?.remove();
  const el = document.createElement("div");
  el.className = "atlas-case waiting";
  el.innerHTML = `<div class="case-progress" role="progressbar" aria-label="装载图志">
    <span>0%</span><em></em></div><button class="case-skip" hidden>跳过开场　›</button>`;
  document.body.append(el);
  const progress = el.querySelector(".case-progress");
  const label = el.querySelector("em");
  const skip = el.querySelector("button");
  const atlas = document.querySelector("#atlas");
  if (atlas) atlas.inert = true;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  // Keep the lid short of fully open until the record is decoded.
  let music=false, musicFailed=false;
  let globe=0, actor=0, desk=0, painted=false, shown=0, target=0, previous;
  let message='正在布置书房', actorTimer, lastHint=0, hint=0;
  const audioHints=[];
  function showHint(now) {
    if (loaded) {
      const text=musicFailed?'音乐未能加载，点击唱片机重试':shown<100?'正在打开手提箱':message;
      if (label.textContent!==text) label.textContent=text;
      return;
    }
    if (now-lastHint<2200 && label.textContent) return;
    const tasks=[];
    if (!ready) tasks.push('正在布置书房');
    else if (!desk) tasks.push('正在读取档案');
    else {
      if (globe<100) tasks.push(message);
      if (actor<1) tasks.push('正在加载维尔汀');
      if (!music) tasks.push('正在加载音乐');
    }
    if (painted && tasks.length>1) tasks.push(...audioHints);
    label.textContent=tasks[hint%tasks.length];
    if (painted) hint++;
    lastHint=now;
  }
  function update() {
    if (done || loaded) return;
    const complete=ready && desk===1 && globe===100 && actor===1 && music;
    target=Math.max(target,(ready?16:0)+desk*12+globe*.42+actor*15+(music?15:0));
    if (complete) {
      loaded=true;
      target=100;
      skip.hidden=false;
    }
  }
  let stage,
    frame,
    start,
    done = false,
    loaded = false,
    ready = reduced.matches;
  if (!reduced.matches) {
    try {
      stage = opening(el);
      stage.ready.then(() => {
        ready = true;
        update();
      });
    } catch (error) {
      ready=true;
      console.warn("开场渲染不可用", error);
    }
  }
  function finish() {
    if (done) return;
    done = true;
    el.setAttribute('aria-valuenow',100);
    clearTimeout(actorTimer);
    arrival?.remove();
    cancelAnimationFrame(frame);
    document.removeEventListener("keydown", escape);
    stage?.dispose();
    stage = null;
    if (atlas) {
      atlas.inert = false;
      atlas.style.removeProperty("--intro-ui");
    }
    el.classList.add("complete");
    el.dataset.phase = "complete";
    skip.hidden = true;
  }
  function escape(e) {
    if (e.key === "Escape" && loaded) finish();
  }
  skip.onclick = finish;
  document.addEventListener("keydown", escape);
  function ease(t) {
    const v = Math.max(0, Math.min(1, t));
    return v * v * (3 - 2 * v);
  }
  function animate(now) {
    if (!el.isConnected || (loaded && (!stage || reduced.matches || atlas?.dataset.skipIntro==='true')))
      return finish();
    // Limit both elapsed time and angular speed. A cached file, a resumed
    // tab or a large response must never snap the hinges to the next pose.
    const dt=Math.min(.05,(now-(previous??now))/1000);
    previous=now;
    if (ready && stage && !painted && stage.draw(0,0,0,true)) {
      painted=true;
      el.classList.remove('waiting');
      arrival?.remove();
    }
    const limit=painted || !stage ? target : Math.min(12,target);
    shown+=Math.min(31*dt,(limit-shown)*(1-Math.exp(-4*dt)));
    if (loaded && shown>99.7) shown=100;
    const value=Math.floor(shown);
    if (progress.getAttribute('aria-valuenow')!==String(value)) {
      progress.setAttribute('aria-valuenow',value);
      progress.querySelector('span').textContent=value+'%';
      el.setAttribute('aria-valuenow',value);
    }
    showHint(now);
    if (loaded && shown===100 && start===undefined) start=now;
    const t=start===undefined?0:(now-start)/1000;
    if (t>=3.75) return finish();
    const open=ease((shown-12)/88);
    el.dataset.lid=open.toFixed(4);
    el.dataset.phase=open===0?'closed':shown<100?'opening':t<.45?'study':t<3?'dolly':'enter';
    progress.style.opacity=1-ease(t/.5);
    atlas?.style.setProperty('--intro-ui',ease((t-3)/.75));
    if (painted) stage.draw(open,ease((t-.45)/2.8),ease(t/.25),false,ease(t/.85),t);
    frame=requestAnimationFrame(animate);
  }
  frame=requestAnimationFrame(animate);
  overlay=(n,text)=>{
    if (loaded) { if (done) label.textContent=text; return; }
    message=text;
    globe=Math.max(globe,n);
    update();
  };
  overlay.ready=stage?.ready??Promise.resolve();
  overlay.configure=({main,assets})=>{
    desk=1;
    const live=main.actor&&!main.portrait;
    music=!main.player;
    if (main.player) overlay.ready
      .then(()=>prepareRecord(assets[main.music]?.src))
      .catch(error=>{
        musicFailed=true;
        console.warn('唱片载入失败',error);
      })
      .finally(()=>{music=true;update();});
    if (live) {
      audioHints.push('对话时加载语音');
      actorTimer=setTimeout(()=>overlay.actor(1),15000);
    } else overlay.actor(1);
    update();
  };
  overlay.actor=amount=>{
    if (amount===1) clearTimeout(actorTimer);
    actor=Math.max(actor,amount);
    update();
  };
  return overlay;
}

// Keep the old desk behind the miniature until the live room fills the frame.
// Only the backdrop is a snapshot. The projected room and audio stay mounted.
export async function reopenCase(event) {
  const button = event.currentTarget;
  if (button.disabled) return;
  const atlas = document.querySelector("#atlas");
  const scene = button.closest(".stage");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) {
    button.animate([{ filter: "brightness(1.5)" }, { filter: "none" }], {
      duration: 200,
    });
    return;
  }
  button.disabled = true;
  const host = document.createElement("div");
  let stage, transition, frame, stop;
  function escape(e) {
    if (e.key === "Escape") stop?.();
  }
  try {
    stage = opening(host, true);
    await stage.ready;
    if (!button.isConnected) return;
    const rect = button.getBoundingClientRect();
    const w = innerWidth,
      h = innerHeight;
    const scale = rect.width / caseGate(w, h).width;
    const dx = rect.left + rect.width / 2 - w / 2,
      dy = rect.top + rect.height / 2 - h / 2;
    const ease = (t) => {
      const v = Math.max(0, Math.min(1, t));
      return v * v * (3 - 2 * v);
    };
    const pose = (t) => {
      const move = ease((t - 0.84) / 1.95);
      const zoom = scale + (1 - scale) * move;
      // Move the surrounding desk with the same camera, centred on the clasp.
      const ratio = zoom / scale;
      root.style.setProperty(
        "--desk-move",
        "translate(" +
          dx * (1 - move - ratio) +
          "px," +
          dy * (1 - move - ratio) +
          "px) scale(" +
          ratio +
          ")",
      );
      root.style.setProperty("--desk-light", 1 - ease((t - 1.28) / 0.85));
      scene.style.transform =
        "translate(" +
        dx * (1 - move) +
        "px," +
        dy * (1 - move) +
        "px) scale(" +
        zoom +
        ")";
      atlas.style.setProperty("--intro-ui", ease((t - 2.79) / 0.38));
      stage.draw(
        ease((t - 0.09) / 0.86),
        ease((t - 1.2) / 1.59),
        ease(t / 0.16),
      );
    };
    const begin = () => {
      atlas.inert = true;
      atlas.classList.add("returning");
      scene.style.transformOrigin =
        w / 2 + "px " + (h / 2 - scene.getBoundingClientRect().top) + "px";
      pose(0);
    };
    const root = document.documentElement;
    root.classList.add("case-transition");
    if (document.startViewTransition) {
      transition = document.startViewTransition(begin);
      await transition.updateCallbackDone;
      await transition.ready.catch(() => {});
    } else begin();
    document.addEventListener("keydown", escape);
    await new Promise((resolve, reject) => {
      stop = resolve;
      const start = performance.now();
      function tick(now) {
        try {
          const t = (now - start) / 1000;
          if (t >= 3.17 || reduced.matches || !button.isConnected)
            return resolve();
          pose(t);
          frame = requestAnimationFrame(tick);
        } catch (error) {
          reject(error);
        }
      }
      frame = requestAnimationFrame(tick);
    });
  } catch (error) {
    console.warn("无法进入手提箱", error);
  } finally {
    cancelAnimationFrame(frame);
    document.removeEventListener("keydown", escape);
    transition?.skipTransition();
    document.documentElement.classList.remove("case-transition");
    document.documentElement.style.removeProperty("--desk-move");
    document.documentElement.style.removeProperty("--desk-light");
    stage?.dispose();
    scene.style.transform = scene.style.transformOrigin = "";
    atlas.style.removeProperty("--intro-ui");
    atlas.classList.remove("returning");
    atlas.inert = false;
    button.disabled = false;
  }
}
