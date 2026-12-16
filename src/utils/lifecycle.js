/**
 * Viewport & Page-Visibility Lifecycle Engine
 * - Defers heavy below-the-fold act initialization until near viewport or programmatic demand.
 * - Coordinates document.visibilitychange so off-tab Canvas/WebGL loops pause cleanly.
 * - Bridges contentvisibilityautostatechange with IntersectionObserver fallback.
 */

const visibilityListeners = new Set();
let visibilityBound = false;

function handleVisibilityChange() {
  const hidden = typeof document !== "undefined" && document.hidden === true;
  for (const cb of visibilityListeners) {
    try {
      cb(hidden);
    } catch (err) {
      console.error("[CRH Lifecycle] Visibility listener failed:", err);
    }
  }
}

export function isPageHidden() {
  return typeof document !== "undefined" && document.hidden === true;
}

export function onPageVisibilityChange(cb) {
  if (typeof cb !== "function") return () => {};
  visibilityListeners.add(cb);
  if (!visibilityBound && typeof document !== "undefined") {
    visibilityBound = true;
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }
  return () => {
    visibilityListeners.delete(cb);
  };
}

/**
 * Lazily mounts a heavy below-the-fold section controller once it enters rootMargin
 * OR synchronously on first programmatic access via handle.ensure().
 */
export function createLazySection(sectionId, factory, options = {}) {
  const { rootMargin = "950px 0px" } = options;
  const el = typeof document !== "undefined" ? document.getElementById(sectionId) : null;
  let instance = null;
  let mounted = false;
  let observer = null;

  function ensure() {
    if (mounted) return instance;
    mounted = true;
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    try {
      instance = factory() || null;
    } catch (err) {
      console.error(`[CRH Lifecycle] Failed to mount section #${sectionId}:`, err);
      instance = null;
    }
    return instance;
  }

  if (!el || typeof IntersectionObserver === "undefined") {
    ensure();
  } else {
    // Check if the user already loaded scrolled near or past this section (e.g., hash URL or scroll restore)
    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight || 900;
    const preloadMargin = parseInt(rootMargin, 10) || 950;
    if (rect.top <= vh + preloadMargin) {
      ensure();
    } else {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            ensure();
          }
        },
        { rootMargin, threshold: 0.001 }
      );
      observer.observe(el);
    }
  }

  return {
    id: sectionId,
    ensure,
    get: () => instance,
    isMounted: () => mounted,
    resize: () => {
      if (mounted && instance && typeof instance.resize === "function") {
        instance.resize();
      }
    },
  };
}

/**
 * Observes whether a render-heavy element should actively animate:
 * combines IntersectionObserver, contentvisibilityautostatechange (when active), and document.hidden.
 */
export function observeRenderActivity(el, onActiveChange, options = {}) {
  if (!el || typeof onActiveChange !== "function") return () => {};
  const { rootMargin = "160px 0px", threshold = 0.01 } = options;

  let inViewport = false;
  let cvSkipped = false;
  let lastActive = null;

  function emit() {
    const active = inViewport && !cvSkipped && !isPageHidden();
    if (active !== lastActive) {
      lastActive = active;
      onActiveChange(active);
    }
  }

  let io = null;
  if (typeof IntersectionObserver !== "undefined") {
    io = new IntersectionObserver(
      (entries) => {
        inViewport = entries.at(-1)?.isIntersecting ?? false;
        emit();
      },
      { rootMargin, threshold }
    );
    io.observe(el);
  } else {
    inViewport = true;
    emit();
  }

  const onCvState = (event) => {
    cvSkipped = Boolean(event.skipped);
    emit();
  };
  el.addEventListener("contentvisibilityautostatechange", onCvState);

  const unsubVis = onPageVisibilityChange(() => emit());

  return () => {
    if (io) io.disconnect();
    el.removeEventListener("contentvisibilityautostatechange", onCvState);
    unsubVis();
  };
}
