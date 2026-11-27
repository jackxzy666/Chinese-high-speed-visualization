import { loadDatasets } from "./data/loader.js";
import { initMotionSystem } from "./modules/motion.js";
import { initHero } from "./modules/hero.js";
import { initManifestoScene, initConstellationScene } from "./modules/scenes.js";
import { initCommandMap } from "./modules/commandMap.js";
import { initReachability } from "./modules/reachability.js";
import { initAnalytics } from "./modules/analytics.js";
import { initLedger } from "./modules/ledger.js";
import { initMethodologyDialog } from "./modules/methodology.js";

async function bootstrap() {
  initMotionSystem();
  initMethodologyDialog();

  const { data } = await loadDatasets();

  // Act 1-3 bespoke canvas scenes
  initHero(data);
  initManifestoScene(data);
  initConstellationScene(data);

  // Act 4-6 interactive ECharts + table modules
  const controllers = [
    initCommandMap(data),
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
