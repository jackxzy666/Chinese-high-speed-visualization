import { loadDatasets } from "./data/loader.js";
import { initMotionSystem } from "./modules/motion.js";
import { initHero } from "./modules/hero.js";
import { initManifestoScene, initConstellationScene } from "./modules/scenes.js";
import { initTrainShowcase } from "./modules/trainShowcase.js";
import { initCommandMap } from "./modules/commandMap.js";
import { initZhongyuanStory } from "./modules/zhongyuanStory.js";
import { initReachability } from "./modules/reachability.js";
import { initAnalytics } from "./modules/analytics.js";
import { initLedger } from "./modules/ledger.js";
import { initMethodologyDialog } from "./modules/methodology.js";

async function bootstrap() {
  initMotionSystem();
  initMethodologyDialog();

  // Act 3 real SolidWorks CR400AF 3D arrival & disassembly stage (starts loading GLB in parallel)
  const trainCtrl = initTrainShowcase();

  const { china, data } = await loadDatasets();

  // Act 1-4 bespoke canvas scenes (with real MNR China GeoJSON + clean 八纵八横 corridors)
  initHero(data, china);
  initManifestoScene(data, china);
  initConstellationScene(data, china);

  // Interactive WebGL, Scrollytelling Canvas, ECharts & table controllers
  const controllers = [
    trainCtrl,
    initCommandMap(data),
    initZhongyuanStory(data, china),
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
