import { loadDatasets } from "./data/loader.js";
import { initMotionSystem } from "./modules/motion.js";
import { initHero } from "./modules/hero.js";
import { initManifestoScene, initConstellationScene } from "./modules/scenes.js";
import { initTrainShowcase } from "./modules/trainShowcase.js";
import { initBridgeVisual } from "./modules/bridgeVisual.js";
import { initCommandMap } from "./modules/commandMap.js";
import { initZhongyuanStory } from "./modules/zhongyuanStory.js";
import { initLivingCircle } from "./modules/livingCircle.js";
import { initFrontiersStory } from "./modules/frontiersStory.js";
import { initEngineeringLab } from "./modules/engineeringLab.js?v=20261201a";
import { initCadenceDiffusion } from "./modules/cadenceDiffusion.js";
import { initReachability } from "./modules/reachability.js";
import { initAnalytics } from "./modules/analytics.js";
import { initLedger } from "./modules/ledger.js";
import { initMethodologyDialog } from "./modules/methodology.js";
import { initRunningTrains } from "./modules/runningTrains.js";

async function bootstrap() {
  initMotionSystem();
  initMethodologyDialog();

  // Act 3 real SolidWorks CR400AF 3D arrival & disassembly stage (starts loading GLB in parallel)
  const trainCtrl = initTrainShowcase();

  const { china, data } = await loadDatasets();

  // Bespoke canvas hero & editorial backdrops (with MNR China GeoJSON + verified corridors)
  initHero(data, china);
  initManifestoScene(data, china);
  initConstellationScene(data, china);

  // Native live-delay & scheduled running trains radar modal
  initRunningTrains(china, data.C);

  // Interactive WebGL, Scrollytelling Canvases, ECharts & Table controllers
  const controllers = [
    trainCtrl,
    initBridgeVisual(),
    initCommandMap(data),
    initZhongyuanStory(data, china),
    initLivingCircle(data, china),
    initFrontiersStory(data, china),
    initEngineeringLab(),
    initCadenceDiffusion(data),
    initReachability(data),
    initAnalytics(data),
    initLedger(data),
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
