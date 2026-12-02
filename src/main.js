import { loadDatasets } from "./data/loader.js?v=20261202f";
import { initMotionSystem } from "./modules/motion.js?v=20261202f";
import { initHero } from "./modules/hero.js?v=20261202f";
import { initManifestoScene, initConstellationScene } from "./modules/scenes.js?v=20261202f";
import { initTrainShowcase } from "./modules/trainShowcase.js?v=20261202f";
import { initBridgeVisual } from "./modules/bridgeVisual.js?v=20261202f";
import { initCommandMap } from "./modules/commandMap.js?v=20261202f";
import { initZhongyuanStory } from "./modules/zhongyuanStory.js?v=20261202f";
import { initLivingCircle } from "./modules/livingCircle.js?v=20261202f";
import { initFrontiersStory } from "./modules/frontiersStory.js?v=20261202f";
import { initEngineeringLab } from "./modules/engineeringLab.js?v=20261202f";
import { initCadenceDiffusion } from "./modules/cadenceDiffusion.js?v=20261202f";
import { initReachability } from "./modules/reachability.js?v=20261202f";
import { initAnalytics } from "./modules/analytics.js?v=20261202f";
import { initLedger } from "./modules/ledger.js?v=20261202f";
import { initMethodologyDialog } from "./modules/methodology.js?v=20261202f";
import { initRunningTrains } from "./modules/runningTrains.js?v=20261202f";
import { sonifier } from "./modules/sonification.js?v=20261202f";
import { initAiCurator } from "./modules/aiCurator.js?v=20261202f";
import { initExhibitionMode } from "./modules/exhibitionMode.js?v=20261202f";
import { initVisionControl } from "./modules/visionControl.js?v=20261202f";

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

function scrollToSectionFraction(sectionId, frac = 0) {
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
  initMotionSystem();
  initMethodologyDialog();
  initSoundToggleButton();

  // Act 3 real SolidWorks CR400AF 3D arrival & disassembly stage (starts loading GLB in parallel)
  const trainCtrl = initTrainShowcase();

  const { china, data } = await loadDatasets();

  // Bespoke canvas hero & editorial backdrops (with MNR China GeoJSON + verified corridors)
  const heroCtrl = initHero(data, china);
  initManifestoScene(data, china);
  initConstellationScene(data, china);

  // Native live-delay & scheduled running trains radar modal
  const openRunningMap = initRunningTrains(china, data.C);

  // Interactive WebGL, Scrollytelling Canvases, ECharts & Table controllers
  const bridgeCtrl = initBridgeVisual();
  const commandCtrl = initCommandMap(data);
  const zhongyuanCtrl = initZhongyuanStory(data, china);
  const livingCtrl = initLivingCircle(data, china);
  const frontiersCtrl = initFrontiersStory(data, china);
  const engCtrl = initEngineeringLab();
  const cadenceCtrl = initCadenceDiffusion(data);
  const reachCtrl = initReachability(data);
  const analyticsCtrl = initAnalytics(data);
  const ledgerCtrl = initLedger(data);

  const curatorialHooks = {
    scrollToSection: (id, frac = 0) => scrollToSectionFraction(id, frac),
    jumpEvolutionYear: (yFloat) => {
      scrollToSectionFraction("evolution", 0.04);
      setTimeout(() => commandCtrl?.jumpToYear?.(yFloat), 380);
    },
    scrubEvolutionYear: (yFloat) => commandCtrl?.jumpToYear?.(yFloat),
    startEvolutionTimelapse: () => commandCtrl?.startTimelapse?.(),
    stopEvolutionTimelapse: () => commandCtrl?.stopTimelapse?.(),
    focusLivingOrigin: (cityName, hour = 4.0, autoplay = false) => {
      scrollToSectionFraction("livingCircle", 0.15);
      setTimeout(() => livingCtrl?.focusOriginAndHour?.(cityName, hour, autoplay), 360);
    },
    focusFrontiersBeat: (beatIdx) => frontiersCtrl?.jumpToBeat?.(beatIdx),
    focusReachHub: (cityName, viewKey = "wheel", replayIntro = false, autoSpin = false) => {
      scrollToSectionFraction("reachability", 0);
      setTimeout(() => reachCtrl?.focusHubAndView?.(cityName, viewKey, replayIntro, autoSpin), 360);
    },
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
    toggleTrainExplode: () => document.getElementById("btnTrainExplode")?.click(),
    stepEvolutionBy: (deltaYears) => {
      const s = document.getElementById("yearSlider");
      const cur = s ? Number(s.value || 2008) : 2008;
      const next = Math.min(2026.95, Math.max(2008, cur + deltaYears));
      commandCtrl?.jumpToYear?.(next);
    },
    setLivingVisionHour: (h) => livingCtrl?.setVisionHour?.(h),
    rotateWheelBy: (dRad) => reachCtrl?.rotateWheelBy?.(dRad),
    onVisitorPresence: (present) => exhibitionCtrl?.notifyVisitorPresence?.(present),
  };

  const exhibitionCtrl = initExhibitionMode(curatorialHooks);
  initAiCurator(data, curatorialHooks);
  initVisionControl(curatorialHooks);

  const controllers = [
    trainCtrl,
    bridgeCtrl,
    commandCtrl,
    zhongyuanCtrl,
    livingCtrl,
    frontiersCtrl,
    engCtrl,
    cadenceCtrl,
    reachCtrl,
    analyticsCtrl,
    ledgerCtrl,
  ].filter(Boolean);

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      for (const ctrl of controllers) {
        if (typeof ctrl.resize === "function") ctrl.resize();
      }
    }, 100);
  });
}

bootstrap().catch((err) => {
  console.error("[CRH Atlas] Bootstrap failed:", err);
});
