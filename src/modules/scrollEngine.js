/**
 * Unified frame-rate independent motion, plateau dwell curve,
 * narrative-weighted scroll mapping, and viewport-triggered observation engine.
 */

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
  const diff = Math.abs(target - current);
  if (diff < 0.0005 || diff >= snapThreshold) return target;
  const boost = clamp(diff / snapThreshold, 0, 1);
  const rate = lerp(baseRate, fastRate, boost * boost);
  return damp(current, target, rate, dt);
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
