import { loadDatasets } from "./data/loader.js?v=20261209d";
import { initMotionSystem } from "./modules/motion.js?v=20261209d";
import { initHero } from "./modules/hero.js?v=20261209d";
import { initManifestoScene, initConstellationScene } from "./modules/scenes.js?v=20261209d";
import { initTrainShowcase } from "./modules/trainShowcase.js?v=20261209d";
import { initBridgeVisual } from "./modules/bridgeVisual.js?v=20261209d";
import { initCommandMap } from "./modules/commandMap.js?v=20261209d";
import { initZhongyuanStory } from "./modules/zhongyuanStory.js?v=20261209d";
import { initLivingCircle } from "./modules/livingCircle.js?v=20261209d";
import { initFrontiersStory } from "./modules/frontiersStory.js?v=20261209d";
import { initEngineeringLab } from "./modules/engineeringLab.js?v=20261209d";
import { initCadenceDiffusion } from "./modules/cadenceDiffusion.js?v=20261209d";
import { initReachability } from "./modules/reachability.js?v=20261209d";
import { initAnalytics } from "./modules/analytics.js?v=20261209d";
import { initLedger } from "./modules/ledger.js?v=20261209d";
import { initMethodologyDialog } from "./modules/methodology.js?v=20261209d";
import { initRunningTrains } from "./modules/runningTrains.js?v=20261209d";
import { sonifier } from "./modules/sonification.js?v=20261209d";
import { initAiCurator } from "./modules/aiCurator.js?v=20261209d";
import { initExhibitionMode } from "./modules/exhibitionMode.js?v=20261209d";
import { initVisionControl } from "./modules/visionControl.js?v=20261209d";
import { createLazySection } from "./utils/lifecycle.js?v=20261209d";
import { initI18n } from "./utils/i18n.js?v=20261209d";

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

async function bootstrap() {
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
  document.addEventListener("click", (e) => {
    const link = e.target?.closest?.('a[href^="#"]');
    if (!link) return;
    const targetId = link.getAttribute("href")?.slice(1);
    if (targetId) ensureSectionById(targetId);
  });

  if (window.location.hash.length > 1) {
    ensureSectionById(window.location.hash.slice(1));
  }

  const curatorialHooks = {
    scrollToSection: (id, frac = 0) => scrollToSectionFraction(id, frac, ensureSectionById),
    jumpEvolutionYear: (yFloat) => {
      const ctrl = commandHandle.ensure();
      scrollToSectionFraction("evolution", 0.04, ensureSectionById);
      setTimeout(() => ctrl?.jumpToYear?.(yFloat), 380);
    },
    scrubEvolutionYear: (yFloat) => commandHandle.ensure()?.jumpToYear?.(yFloat),
    startEvolutionTimelapse: () => commandHandle.ensure()?.startTimelapse?.(),
    stopEvolutionTimelapse: () => commandHandle.get()?.stopTimelapse?.(),
    focusLivingOrigin: (cityName, hour = 4.0, autoplay = false) => {
      const ctrl = livingHandle.ensure();
      scrollToSectionFraction("livingCircle", 0.15, ensureSectionById);
      setTimeout(() => ctrl?.focusOriginAndHour?.(cityName, hour, autoplay), 360);
    },
    focusFrontiersBeat: (beatIdx) => frontiersHandle.ensure()?.jumpToBeat?.(beatIdx),
    focusReachHub: (cityName, viewKey = "wheel", replayIntro = false, autoSpin = false) => {
      const ctrl = reachHandle.ensure();
      scrollToSectionFraction("reachability", 0, ensureSectionById);
      setTimeout(() => ctrl?.focusHubAndView?.(cityName, viewKey, replayIntro, autoSpin), 360);
    },
    highlightRoute: (route, opts) => {
      const ctrl = commandHandle.ensure();
      scrollToSectionFraction("evolution", 0.04, ensureSectionById);
      setTimeout(() => ctrl?.highlightCustomRoute?.(route, opts), 420);
    },
    clearRoute: () => commandHandle.get()?.clearCustomRoute?.(),
    openRunningMap: () => openRunningMap?.("live"),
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
  initVisionControl(curatorialHooks);

  const resizableControllers = [
    trainCtrl,
    bridgeCtrl,
    ...lazyMap.values(),
  ].filter(Boolean);

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      for (const ctrl of resizableControllers) {
        if (typeof ctrl.resize === "function") ctrl.resize();
      }
    }, 100);
  });
}

bootstrap().catch((err) => {
  console.error("[CRH Atlas] Bootstrap failed:", err);
  showBootstrapError(err);
});
