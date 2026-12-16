/**
 * Unified frame-rate independent motion, plateau dwell curve,
 * narrative-weighted scroll mapping, and viewport-triggered observation engine.
 */

// The navigation module restores the reading position before notifying scenes.
// The last frame is captured before the sticky heights collapse. Intersection
// observers may temporarily consider the reader to be in a different chapter.
let motionMedia;
const frameReaders = new WeakMap();
export function motionPreference() {
  return motionMedia ??= window.matchMedia("(prefers-reduced-motion: reduce)");
}

export function onMotionChange(update, section, readFrame) {
  if (section && readFrame) frameReaders.set(section, readFrame);
  window.addEventListener("crh:motion-change", ({ detail }) => {
    update(detail.reduced, section && section === detail.section ? detail.frame : null);
  });
}

// Text sections keep their pixel offset. A sticky stage has an entrance,
// a scroll-driven interval, and an exit. Reduced motion collapses only that
// interval. A frame chosen while paused takes precedence when expanding it.
export function remapReadingOffset(offset, oldSpan, newSpan, frame = null) {
  if (offset < -1) return offset;
  if (oldSpan > 1 && offset > oldSpan + 1) return newSpan + offset - oldSpan;
  if (oldSpan <= 1 && newSpan <= 1) return offset;
  if (oldSpan <= 1 && offset > 1) return newSpan + offset;
  const p = oldSpan > 1 ? offset / oldSpan : frame ?? 0;
  return newSpan <= 1 ? 0 : clamp(p, 0, 1) * newSpan;
}

export function storyFrame(section) {
  return frameReaders.get(section)?.();
}

// The unnumbered scale bridge is an interlude, never a navigation stop.
export function chapterSections() {
  return [...document.querySelectorAll("main section[data-sec]")];
}

export function activeChapterAt(sections, viewportHeight) {
  const threshold = viewportHeight * 0.36;
  let active = "hero";
  for (const section of sections) {
    if (section.getBoundingClientRect().top > threshold) break;
    active = section.dataset.sec;
  }
  return active;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(a, b, x) {
  if (b === a) return x >= b ? 1 : 0;
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutExpo(t) {
  const x = clamp(t, 0, 1);
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

/**
 * Frame-rate independent exponential damping factor (identical feel at 60Hz & 120Hz).
 */
export function dampFactor(dt, rate = 6.5) {
  const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
  return 1 - Math.exp(-safeDt * rate);
}

export function damp(current, target, rate, dt) {
  return current + (target - current) * dampFactor(dt, rate);
}

/**
 * Velocity-aware adaptive damping: silky cinematic damping on calm scrolls,
 * fast catch-up on rapid flicks, and clean snap across large jumps.
 */
export function adaptiveDamp(current, target, baseRate, fastRate, dt, snapThreshold = 0.42) {
  // A slow 3D frame may take more than the damper's 50 ms stability cap.
  // Integrate the elapsed time in small steps, then render just once.
  const steps = dt > 0.05 ? Math.min(3, Math.ceil(dt / 0.05)) : 1;
  for (let i = 0; i < steps; i++) {
    const diff = Math.abs(target - current);
    if (diff < 0.0005 || diff >= snapThreshold) return target;
    const boost = clamp(diff / snapThreshold, 0, 1);
    const rate = lerp(baseRate, fastRate, boost * boost);
    current = damp(current, target, rate, dt / steps);
  }
  return current;
}

/**
 * Bell curve with a flat 1.0 reading dwell plateau across [inEnd, outStart].
 * If outStart >= 1, stays at 1.0 until the end of the scroll track.
 */
export function plateauBeat(p, inStart, inEnd, outStart = 1, outEnd = 1) {
  const enter = inEnd <= inStart ? (p >= inStart ? 1 : 0) : smoothstep(inStart, inEnd, p);
  if (outStart >= 1) return enter;
  const exit = 1 - smoothstep(outStart, outEnd, p);
  return enter * exit;
}

/**
 * Map normalized scroll progress p in [0, 1] across unevenly weighted narrative beats.
 */
export function weightedScrollToIndex(p, weights) {
  if (!Array.isArray(weights) || !weights.length) return 0;
  const total = weights.reduce((acc, w) => acc + Math.max(0.001, w), 0);
  const target = clamp(p, 0, 0.999999) * total;
  let acc = 0;
  for (let i = 0; i < weights.length; i++) {
    acc += Math.max(0.001, weights[i]);
    if (target < acc) return i;
  }
  return weights.length - 1;
}

/**
 * Map normalized scroll progress p in [0, 1] continuously across unevenly weighted bins
 * into [0, weights.length], interpolating linearly within each active bin.
 */
export function weightedScrollToContinuous(p, weights) {
  if (!Array.isArray(weights) || !weights.length) return 0;
  const total = weights.reduce((acc, w) => acc + Math.max(0.001, w), 0);
  const target = clamp(p, 0, 1) * total;
  let acc = 0;
  for (let i = 0; i < weights.length; i++) {
    const w = Math.max(0.001, weights[i]);
    if (target <= acc + w || i === weights.length - 1) {
      return i + clamp((target - acc) / w, 0, 1);
    }
    acc += w;
  }
  return weights.length;
}

/**
 * Map a target discrete index back to the representative normalized scroll position p in [0, 1].
 */
export function indexToWeightedScroll(idx, weights, offsetInBin = 0.35) {
  if (!Array.isArray(weights) || !weights.length) return 0;
  const clampedIdx = clamp(Math.round(idx), 0, weights.length - 1);
  const total = weights.reduce((acc, w) => acc + Math.max(0.001, w), 0);
  let acc = 0;
  for (let i = 0; i < clampedIdx; i++) {
    acc += Math.max(0.001, weights[i]);
  }
  const curW = Math.max(0.001, weights[clampedIdx]);
  return clamp((acc + curW * offsetInBin) / total, 0, 1);
}

// Touch-only, local horizontal navigation. Vertical scroll and pinch-zoom stay
// native. Never claim controls, interactive lists, or the browser's back edge.
export function swipeDirection(dx, dy, width, elapsedMs) {
  const distance = Math.abs(dx);
  const minTravel = clamp(width * 0.14, 42, 76);
  const flick = elapsedMs > 0 && elapsedMs <= 230 && distance >= 34 && distance / elapsedMs >= 0.36;
  if (distance < Math.abs(dy) * 1.6 || (!flick && distance < minTravel)) return 0;
  return dx < 0 ? 1 : -1;
}

export function bindPanelSwipe(surface, step) {
  if (!surface) return;
  let start = null;
  let suppressClickUntil = 0;
  const cancel = () => { start = null; };
  surface.classList.add("swipe-surface");
  // The second finger may land outside this surface.
  document.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch" && !event.isPrimary) cancel();
  }, { capture: true, passive: true });
  surface.addEventListener("pointerdown", (event) => {
    suppressClickUntil = 0;
    cancel();
    if (event.pointerType !== "touch" || !event.isPrimary || event.clientX < 20 ||
        event.clientX > window.innerWidth - 20 ||
        event.target.closest("button, a, input, select, textarea, [data-hscroll-hint], [contenteditable]")) return;
    start = { id: event.pointerId, x: event.clientX, y: event.clientY, t: event.timeStamp };
  }, { passive: true });
  surface.addEventListener("pointermove", (event) => {
    if (!start || start.id !== event.pointerId) return;
    const dy = Math.abs(event.clientY - start.y);
    if (dy > 9 && dy > Math.abs(event.clientX - start.x)) cancel();
  }, { passive: true });
  surface.addEventListener("pointercancel", cancel, { passive: true });
  surface.addEventListener("pointerup", (event) => {
    if (!start || start.id !== event.pointerId) return;
    const direction = swipeDirection(event.clientX - start.x, event.clientY - start.y,
      surface.clientWidth, event.timeStamp - start.t);
    cancel();
    if (!direction) return;
    suppressClickUntil = performance.now() + 400;
    step(direction);
  }, { passive: true });
  // A compatibility click at the end of a swipe must not also select a city.
  surface.addEventListener("click", (event) => {
    if (event.detail > 0 && performance.now() < suppressClickUntil) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
}

// In reduced motion the story panels have no sticky scroll distance. Render the
// chosen frame directly and keep the same tab behavior in both map chapters.
export function bindStoryTabs({ section, sticky, buttons, panels, showFrame }) {
  const stops = [0.14, 0.52, 0.92];
  const shell = buttons[0]?.closest("[data-vscroll-hint]");
  function go(idx) {
    if (!buttons[idx] || !sticky) return;
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
    const distance = Math.max(0, section.offsetHeight - sticky.offsetHeight);
    const instant = motionPreference().matches || distance <= 1;
    const position = stops[idx];
    if (instant) showFrame(position);
    const top = section.offsetTop - navH + (instant ? 0 : distance * position);
    if (!instant || Math.abs(window.scrollY - top) > 1) {
      window.scrollTo({ top, behavior: instant ? "instant" : "smooth" });
    }
  }

  bindPanelSwipe(sticky, (direction) => {
    const current = buttons.findIndex((button) => button.classList.contains("active"));
    if (current >= 0) go(current + direction);
  });

  buttons.forEach((button, i) => {
    const panel = panels[i];
    button.id = section.id + "-tab-" + i;
    button.setAttribute("role", "tab");
    panel.id = section.id + "-panel-" + i;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", button.id);
    button.setAttribute("aria-controls", panel.id);
    button.addEventListener("click", () => go(i));
    button.addEventListener("keydown", (event) => {
      const n = buttons.length;
      const next = { ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[event.key];
      if (next == null) return;
      event.preventDefault();
      buttons[next].focus({ preventScroll: true });
      go(next);
    });
  });

  function select(idx) {
    if (shell) shell.scrollTop = 0;
    buttons.forEach((button, i) => {
      const selected = i === idx;
      button.classList.toggle("active", selected);
      button.tabIndex = selected ? 0 : -1;
      button.setAttribute("aria-selected", String(selected));
      panels[i].classList.toggle("active", selected);
      panels[i].setAttribute("aria-hidden", String(!selected));
      panels[i].inert = !selected;
    });
  }
  return { go, select };
}

/**
 * Fire callback exactly once when `el` enters the viewport (or immediately when reduced-motion
 * is enabled or the element is already intersecting). Returns a manual trigger() helper.
 */
export function observeOnce(
  el,
  onEnter,
  options = { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
) {
  let fired = false;
  let observer = null;
  let scrollFallback = null;

  function trigger() {
    if (fired) return;
    fired = true;
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (scrollFallback) {
      window.removeEventListener("scroll", scrollFallback);
      scrollFallback = null;
    }
    if (typeof onEnter === "function") onEnter();
  }

  if (!el || typeof onEnter !== "function") return trigger;

  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight || 900;
  const alreadyVisibleOrPassed = rect.top < vh * 1.05;

  if (reduced || alreadyVisibleOrPassed || typeof IntersectionObserver === "undefined") {
    trigger();
    return trigger;
  }

  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        trigger();
        break;
      }
    }
  }, options);

  observer.observe(el);

  scrollFallback = () => {
    if (fired) return;
    const r = el.getBoundingClientRect();
    if (r.top < (window.innerHeight || 900) * 1.08) {
      trigger();
    }
  };
  window.addEventListener("scroll", scrollFallback, { passive: true });
  return trigger;
}
