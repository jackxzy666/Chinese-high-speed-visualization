import { loadDatasets } from "./data/loader.js?v=20261216f";
import { initMotionSystem } from "./modules/motion.js?v=20261216f";
import { initHero } from "./modules/hero.js?v=20261216f";
import { initManifestoScene, initConstellationScene } from "./modules/scenes.js?v=20261216f";
import { initTrainShowcase } from "./modules/trainShowcase.js?v=20261216f";
import { initBridgeVisual } from "./modules/bridgeVisual.js?v=20261216f";
import { initCommandMap } from "./modules/commandMap.js?v=20261216f";
import { initZhongyuanStory } from "./modules/zhongyuanStory.js?v=20261216f";
import { initLivingCircle } from "./modules/livingCircle.js?v=20261216f";
import { initFrontiersStory } from "./modules/frontiersStory.js?v=20261216f";
import { initEngineeringLab } from "./modules/engineeringLab.js?v=20261216f";
import { initCadenceDiffusion } from "./modules/cadenceDiffusion.js?v=20261216f";
import { initReachability } from "./modules/reachability.js?v=20261216f";
import { initAnalytics } from "./modules/analytics.js?v=20261216f";
import { initLedger } from "./modules/ledger.js?v=20261216f";
import { initMethodologyDialog } from "./modules/methodology.js?v=20261216f";
import { initRunningTrains } from "./modules/runningTrains.js?v=20261216f";
import { sonifier } from "./modules/sonification.js?v=20261216f";
import { initAiCurator } from "./modules/aiCurator.js?v=20261216f";
import { initExhibitionMode } from "./modules/exhibitionMode.js?v=20261216f";
import { initVisionControl } from "./modules/visionControl.js?v=20261216f";
import { createLazySection } from "./utils/lifecycle.js?v=20261216f";
import { initI18n } from "./utils/i18n.js?v=20261216f";

function initSoundToggleButton() {
  const btn = document.getElementById("btnSoundToggle");
  if (!btn) return;
  const sync = (on) => {
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", String(on));
  };
  sonifier.onChange(sync);
  btn.addEventListener("click", () => {
    sonifier.toggle();
  });
}

function showBootstrapError(err) {
  const existing = document.getElementById("crhBootstrapError");
  if (existing) existing.remove();
  const banner = document.createElement("div");
  banner.id = "crhBootstrapError";
  banner.className = "bootstrap-error-banner";
  banner.setAttribute("role", "alert");

  const msg = document.createElement("span");
  msg.textContent = `数据或渲染引擎初始化受阻：${err?.message || "请检查本地服务与网络连接"}`;

  const retryBtn = document.createElement("button");
  retryBtn.type = "button";
  retryBtn.textContent = "重新载入";
  retryBtn.addEventListener("click", () => window.location.reload());

  banner.append(msg, retryBtn);
  document.body.appendChild(banner);
}

function scrollToSectionFraction(sectionId, frac = 0, ensureById = null) {
  window.dispatchEvent(new Event("crh:leave-anchor"));
  if (typeof ensureById === "function") ensureById(sectionId);
  const sec = document.getElementById(sectionId);
  if (!sec) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
  const sticky = sec.querySelector(".hero-sticky, .train-sticky, .command-stage, .zy-sticky, .lc-sticky, .fr-sticky");
  let top = sec.offsetTop - (sectionId === "hero" ? 0 : navH);
  if (sticky && frac > 0) {
    const scrollable = Math.max(0, sec.offsetHeight - sticky.offsetHeight);
    top += scrollable * Math.max(0, Math.min(1, frac));
  }
  window.scrollTo({ top: Math.max(0, top), behavior: reduced ? "auto" : "smooth" });
}

// Native fragment navigation can land before the fonts, translated copy and
// lazy charts above the requested chapter have taken their final height.
// Correct the entry position only during start-up and never after user input.
function watchEntryAnchor() {
  const id = window.location.hash.slice(1);
  const section = id && document.getElementById(id);
  if (!section || !section.matches("main > section") || id === "hero" ||
      performance.getEntriesByType("navigation")[0]?.type === "back_forward") return;
  const cancel = new AbortController();
  const { signal } = cancel;
  let observer = null;
  let frame = 0;
  function stop() {
    cancel.abort();
    observer?.disconnect();
    cancelAnimationFrame(frame);
  }
  for (const event of ["pointerdown", "touchstart", "wheel", "keydown", "hashchange",
    "crh:chapter-jump", "crh:leave-anchor", "pagehide"]) {
    window.addEventListener(event, stop, { capture: true, passive: true, signal });
  }
  function schedule() {
    if (signal.aborted || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (window.location.hash !== "#" + id) return stop();
      const nav = document.getElementById("topbar")?.offsetHeight || 0;
      const delta = section.getBoundingClientRect().top - nav;
      if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: "instant" });
    });
  }
  if (typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(schedule);
    for (const el of document.querySelectorAll("main > section")) {
      observer.observe(el);
      if (el === section) break;
    }
  }
  document.fonts?.ready.then(schedule);
  window.addEventListener("load", schedule, { once: true, signal });
  setTimeout(stop, 2400);
  return schedule;
}

async function bootstrap() {
  const alignEntry = watchEntryAnchor();
  initI18n();
  initMotionSystem();
  initMethodologyDialog();
  initSoundToggleButton();

  const { china, data } = await loadDatasets();

  // Above-the-fold Hero & immediate Act 1 backdrop mount synchronously for instant LCP
  const heroCtrl = initHero(data, china);
  initManifestoScene(data, china);

  // Act 2 CR400AF 3D stage initializes shell immediately while deferring 6.7MB GLB + WebGL rAF until near/idle
  const trainCtrl = initTrainShowcase();
  const bridgeCtrl = initBridgeVisual();

  // Native live-delay & scheduled running trains radar modal (already lazy-loads 3.4MB GTFS on open)
  const openRunningMap = initRunningTrains(china, data.C);

  // Below-the-fold heavy sections mount lazily when scrolling near OR synchronously on demand
  const commandHandle = createLazySection("evolution", () => initCommandMap(data), { rootMargin: "1100px 0px" });
  const zhongyuanHandle = createLazySection("zhongyuan", () => initZhongyuanStory(data, china), { rootMargin: "950px 0px" });
  const livingHandle = createLazySection("livingCircle", () => initLivingCircle(data, china), { rootMargin: "950px 0px" });
  const frontiersHandle = createLazySection("frontiers", () => initFrontiersStory(data, china), { rootMargin: "950px 0px" });
  const engHandle = createLazySection("engineering", () => initEngineeringLab(), { rootMargin: "900px 0px" });
  const cadenceHandle = createLazySection("cadence", () => initCadenceDiffusion(data), { rootMargin: "900px 0px" });
  const reachHandle = createLazySection("reachability", () => initReachability(data), { rootMargin: "950px 0px" });
  const constellationHandle = createLazySection("constellation", () => {
    initConstellationScene(data, china);
    return null;
  }, { rootMargin: "900px 0px" });
  const analyticsHandle = createLazySection("analytics", () => initAnalytics(data), { rootMargin: "900px 0px" });
  const ledgerHandle = createLazySection("ledger", () => initLedger(data), { rootMargin: "900px 0px" });

  const lazyMap = new Map([
    ["evolution", commandHandle],
    ["zhongyuan", zhongyuanHandle],
    ["livingCircle", livingHandle],
    ["frontiers", frontiersHandle],
    ["engineering", engHandle],
    ["cadence", cadenceHandle],
    ["reachability", reachHandle],
    ["constellation", constellationHandle],
    ["analytics", analyticsHandle],
    ["ledger", ledgerHandle],
  ]);

  function ensureSectionById(sectionId) {
    if (sectionId === "train") {
      trainCtrl?.ensureModel?.();
      return trainCtrl;
    }
    const handle = lazyMap.get(sectionId);
    return handle ? handle.ensure() : null;
  }

  // Ensure target act mounts before any anchor-link click jump (nav, chapter rail, popover, hero CTA)
  window.addEventListener("crh:chapter-jump", (event) => ensureSectionById(event.detail.sectionId));
  document.addEventListener("click", (e) => {
    const link = e.target?.closest?.('a[href^="#"]');
    if (!link) return;
    const targetId = link.getAttribute("href")?.slice(1);
    if (targetId) ensureSectionById(targetId);
  });

  if (window.location.hash.length > 1) {
    ensureSectionById(window.location.hash.slice(1));
    alignEntry?.();
  }

  const curatorialHooks = {
    scrollToSection: (id, frac = 0) => scrollToSectionFraction(id, frac, ensureSectionById),
    jumpEvolutionYear: (yFloat) => {
      const ctrl = commandHandle.ensure();
      scrollToSectionFraction("evolution", 0.04, ensureSectionById);
      ctrl?.jumpToYear?.(yFloat);
    },
    scrubEvolutionYear: (yFloat) => commandHandle.ensure()?.jumpToYear?.(yFloat),
    startEvolutionTimelapse: (resume = false) => commandHandle.ensure()?.startTimelapse?.(resume),
    stopEvolutionTimelapse: () => commandHandle.get()?.stopTimelapse?.(),
    focusLivingOrigin: (cityName, hour = 4.0, autoplay = false, destination = null) => {
      const ctrl = livingHandle.ensure();
      scrollToSectionFraction("livingCircle", 0.15, ensureSectionById);
      ctrl?.focusOriginAndHour?.(cityName, hour, autoplay, destination);
    },
    stopLivingPlay: () => livingHandle.get()?.stopPlay?.(),
    resumeLivingPlay: () => livingHandle.get()?.resumePlay?.(),
    setReachAutoSpin: (enabled) => reachHandle.get()?.setAutoSpin?.(enabled),
    focusFrontiersBeat: (beatIdx) => frontiersHandle.ensure()?.jumpToBeat?.(beatIdx),
    focusReachHub: (cityName, viewKey = "wheel", replayIntro = false, autoSpin = false) => {
      const ctrl = reachHandle.ensure();
      scrollToSectionFraction("reachability", 0, ensureSectionById);
      ctrl?.focusHubAndView?.(cityName, viewKey, replayIntro, autoSpin);
    },
    highlightRoute: (route, opts) => {
      const ctrl = commandHandle.ensure();
      scrollToSectionFraction("evolution", 0.04, ensureSectionById);
      ctrl?.highlightCustomRoute?.(route, opts);
    },
    clearRoute: () => commandHandle.get()?.clearCustomRoute?.(),
    openRunningMap: (mode = "live", code = "") => openRunningMap?.(mode, code),
    startExhibition: () => exhibitionCtrl?.start?.(),
    toggleExhibition: () => {
      if (exhibitionCtrl?.isActive?.()) exhibitionCtrl.stop();
      else exhibitionCtrl?.start?.();
    },
    setHeroParallax: (nx, ny) => heroCtrl?.setVisionParallax?.(nx, ny),
    clearHeroParallax: () => heroCtrl?.clearVisionParallax?.(),
    setTrainVisionExplode: (v) => trainCtrl?.setVisionExplode?.(v),
    setTrainVisionYaw: (rad) => trainCtrl?.setVisionYaw?.(rad),
    toggleTrainWireframe: () => trainCtrl?.toggleRenderMode?.(),
    toggleTrainExplode: () => {
      trainCtrl?.ensureModel?.();
      document.getElementById("btnTrainExplode")?.click();
    },
    stepEvolutionBy: (deltaYears) => {
      const ctrl = commandHandle.ensure();
      const s = document.getElementById("yearSlider");
      const cur = s ? Number(s.value || 2008) : 2008;
      const next = Math.min(2026.95, Math.max(2008, cur + deltaYears));
      ctrl?.jumpToYear?.(next);
    },
    setLivingVisionHour: (h) => livingHandle.ensure()?.setVisionHour?.(h),
    rotateWheelBy: (dRad) => reachHandle.ensure()?.rotateWheelBy?.(dRad),
    onVisitorPresence: (present) => exhibitionCtrl?.notifyVisitorPresence?.(present),
  };

  const exhibitionCtrl = initExhibitionMode(curatorialHooks);
  initAiCurator(data, curatorialHooks);
  initVisionControl(curatorialHooks, { supportsWebGL: trainCtrl?.supportsWebGL });

  // visualViewport changes can finish after window.resize, especially when a
  // phone rotates or the browser toolbar collapses. Follow the actual stage box.
  const resizable = new Set([trainCtrl, bridgeCtrl, ...lazyMap.values()].filter(Boolean));
  if (typeof ResizeObserver !== "undefined") {
    const stages = new Map([
      [document.getElementById("trainCanvas"), trainCtrl],
      [document.querySelector("#evolution .command-stage"), commandHandle],
      [document.querySelector("#zhongyuan .zy-sticky"), zhongyuanHandle],
      [document.getElementById("livingCanvas"), livingHandle],
      [document.querySelector("#frontiers .fr-sticky"), frontiersHandle],
    ]);
    const observer = new ResizeObserver(entries => {
      for (const { target } of entries) stages.get(target)?.resize?.();
    });
    for (const [stage, ctrl] of stages) {
      if (!stage || !ctrl) continue;
      resizable.delete(ctrl);
      observer.observe(stage);
    }
  }

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      for (const ctrl of resizable) ctrl.resize?.();
    }, 100);
  });
}

bootstrap().catch((err) => {
  console.error("[CRH Atlas] Bootstrap failed:", err);
  showBootstrapError(err);
});
