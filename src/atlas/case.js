import "./case.css";
import { opening, caseGate } from "./Opening.js";

let overlay;
export function loadingCase() {
  if (overlay) return overlay;
  const el = document.createElement("div");
  el.className = "atlas-case";
  el.innerHTML = `<div class="case-progress" role="progressbar" aria-label="装载图志">
    <span>0%</span><em></em></div><button class="case-skip" hidden>跳过开场　›</button>`;
  document.body.append(el);
  const progress = el.querySelector(".case-progress");
  const label = el.querySelector("em");
  const skip = el.querySelector("button");
  const atlas = document.querySelector("#atlas");
  if (atlas) atlas.inert = true;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let stage,
    frame,
    start,
    done = false,
    loaded = false,
    ready = false;
  if (!reduced.matches) {
    try {
      stage = opening(el);
      stage.ready.then(() => {
        ready = true;
      });
    } catch (error) {
      console.warn("开场渲染不可用", error);
    }
  }
  function finish() {
    if (done) return;
    done = true;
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
    if (loaded && ready && start === undefined) {
      start = now;
    }
    const t = start === undefined ? 0 : (now - start) / 1000;
    if (t >= 6.4) return finish();
    el.dataset.phase =
      t < 0.45
        ? "closed"
        : t < 1.85
          ? "opening"
          : t < 2.8
            ? "study"
            : t < 5.35
              ? "dolly"
              : "enter";
    progress.style.opacity = 1 - ease(t / 0.55);
    const ui = ease((t - 5.6) / 0.8);
    atlas?.style.setProperty("--intro-ui", ui);
    el.style.setProperty("--shade", 1 - ui);
    if (ready)
      stage.draw(
        ease((t - 0.45) / 1.4),
        ease((t - 2.8) / 2.8),
        ease((t - 0.12) / 0.31),
        true,
      );
    frame = requestAnimationFrame(animate);
  }
  frame = requestAnimationFrame(animate);
  overlay = (n, message) => {
    label.textContent = message;
    if (loaded) return;
    el.setAttribute("aria-valuenow", n);
    progress.setAttribute("aria-valuenow", n);
    progress.querySelector("span").textContent = n + "%";
    if (n >= 100) {
      loaded = true;

      skip.hidden = false;
    }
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
