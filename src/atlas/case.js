import "./case.css";
import { opening, caseGate } from "./Opening.js";

let overlay;
export function loadingCase() {
  if (overlay) return overlay;
  const el = document.createElement("div");
  el.className = "atlas-case";
  el.innerHTML = `<div class="case-progress" role="progressbar" aria-label="装载图志">
    <span>0%</span><em></em></div><button class="case-skip" hidden>跳过开场　›</button>`;
  // Bridge the reload with the final frame, then discard it immediately.
  try {
    const frame = sessionStorage.getItem("atlas:closed-frame");
    sessionStorage.removeItem("atlas:closed-frame");
    if (frame?.startsWith("data:image/jpeg;base64,")) {
      el.style.backgroundImage = "url(" + frame + ")";
      el.style.backgroundSize = "100% 100%";
    }
  } catch {
    /* Storage can be disabled. */
  }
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
    if (!el.isConnected || (loaded && (!stage || reduced.matches)))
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
    if (ready && el.style.backgroundImage) {
      el.style.backgroundImage = "";
      el.style.backgroundSize = "";
    }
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

// Match the crop used for the miniature, then reload the same history entry.
export async function reopenCase(event) {
  const button = event.currentTarget;
  if (button.disabled) return;
  button.disabled = true;
  let stage;
  try {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const curtain = document.createElement("div");
    curtain.className = "atlas-case case-return";
    stage = opening(curtain);
    await Promise.race([
      stage.ready,
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
    const rect = button.getBoundingClientRect();
    const w = innerWidth,
      h = innerHeight;
    const { width, height } = caseGate(w, h);
    const gate =
      "inset(" +
      Math.max(0, (h - height) / 2) +
      "px " +
      Math.max(0, (w - width) / 2) +
      "px round 6%)";
    const dx = rect.left + rect.width / 2 - w / 2,
      dy = rect.top + rect.height / 2 - h / 2;
    document.body.append(curtain);
    stage.draw(0, 0, 0);
    try {
      sessionStorage.setItem(
        "atlas:closed-frame",
        curtain.querySelector("canvas").toDataURL("image/jpeg", 0.87),
      );
    } catch {
      /* Reload still works without frame caching. */
    }
    await curtain.animate(
      [
        {
          transform:
            "translate(" +
            dx +
            "px," +
            dy +
            "px) scale(" +
            rect.width / width +
            ")",
          clipPath: gate,
        },
        {
          transform: "translate(0,0) scale(1)",
          clipPath: "inset(0% 0% round 0%)",
        },
      ],
      { duration: 1150, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" },
    ).finished;
  } catch (error) {
    console.warn("无法播放回到箱子的镜头", error);
  } finally {
    location.reload();
  }
}
