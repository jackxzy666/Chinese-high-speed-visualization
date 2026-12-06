import { sonifier } from "./sonification.js?v=20261206b";
import { getLang, onLanguageChange, t } from "../utils/i18n.js?v=20261206b";

const MOVEMENTS = [
  {
    id: "hero",
    code: "01 / 07",
    zh: "序章 · 行星轨纪与八纵八横",
    en: "Prologue · Planetary Rail Horizon & National Backbone",
    fr: "Prologue · Terre Orbitale & Dorsale Nationale",
    durationMs: 9000,
    enter: (hooks) => {
      hooks.scrollToSection?.("hero", 0);
    },
  },
  {
    id: "train",
    code: "02 / 07",
    zh: "第一章 · 复兴号 CR400AF 三维工程解构",
    en: "Act I · CR400AF Kinetic Arrival & 7-Subsystem CAD Disassembly",
    fr: "Acte I · Rame CR400AF & Vue Éclatée CAO 7 Sous-systèmes",
    durationMs: 15000,
    enter: (hooks) => {
      hooks.scrollToSection?.("train", 0.08);
    },
    midway: [
      { atMs: 4200, run: (hooks) => hooks.scrollToSection?.("train", 0.56) },
      { atMs: 9200, run: (hooks) => hooks.scrollToSection?.("train", 0.86) },
    ],
  },
  {
    id: "evolution",
    code: "03 / 07",
    zh: "第二章 · 十九年时空脉动（2008—2026）",
    en: "Act II · 19-Year Continuous Spatiotemporal Network Genesis",
    fr: "Acte II · Genèse Spatio-Temporelle Continue (2008–2026)",
    durationMs: 19500,
    enter: (hooks) => {
      hooks.scrollToSection?.("evolution", 0.04);
      setTimeout(() => hooks.startEvolutionTimelapse?.(), 650);
    },
    leave: (hooks) => {
      hooks.stopEvolutionTimelapse?.();
    },
  },
  {
    id: "zhongyuan",
    code: "04 / 07",
    zh: "第三章 · 居中而辐：郑州「中 / 米」字枢纽",
    en: "Act III · Time-Space Folding & Central Plains Eight-Ray Hub",
    fr: "Acte III · Pliage Spatio-Temporel & Étoile de Zhengzhou",
    durationMs: 13500,
    enter: (hooks) => {
      hooks.scrollToSection?.("zhongyuan", 0.12);
    },
    midway: [
      { atMs: 4500, run: (hooks) => hooks.scrollToSection?.("zhongyuan", 0.52) },
      { atMs: 9500, run: (hooks) => hooks.scrollToSection?.("zhongyuan", 0.88) },
    ],
  },
  {
    id: "livingCircle",
    code: "05 / 07",
    zh: "第四章 · 早发午至：07:00 四小时中国生活圈",
    en: "Act IV · 07:00–11:00 Four-Hour Living Circle (Zhengzhou & Chengdu)",
    fr: "Acte IV · Cercle de Vie de 4 Heures (07h00–11h00)",
    durationMs: 15000,
    enter: (hooks) => {
      hooks.scrollToSection?.("livingCircle", 0.15);
      setTimeout(() => hooks.focusLivingOrigin?.("郑州市", 0, true), 500);
    },
    midway: [
      {
        atMs: 8200,
        run: (hooks) => hooks.focusLivingOrigin?.("成都市", 0, true),
      },
    ],
  },
  {
    id: "frontiers",
    code: "06 / 07",
    zh: "第五章 · 跨越胡焕庸线与中老—东盟陆桥",
    en: "Act V · Beyond the Hu Line, 12 Prefectures & China–ASEAN Overland Bridge",
    fr: "Acte V · Au-delà de la Ligne Hu & Corridor Chine–ASEAN",
    durationMs: 14500,
    enter: (hooks) => {
      hooks.scrollToSection?.("frontiers", 0.14);
    },
    midway: [
      { atMs: 4600, run: (hooks) => hooks.scrollToSection?.("frontiers", 0.52) },
      { atMs: 9200, run: (hooks) => hooks.scrollToSection?.("frontiers", 0.92) },
    ],
  },
  {
    id: "reachability",
    code: "07 / 07",
    zh: "第六章 · 32 省会枢纽放射星轮",
    en: "Act VI · Interactive 32-Hub Radial Star-Wheel Astrolabe",
    fr: "Acte VI · Astrolabe Radial Interactif des 32 Capitales",
    durationMs: 15500,
    enter: (hooks) => {
      hooks.scrollToSection?.("reachability", 0);
      setTimeout(() => hooks.focusReachHub?.("郑州市", "wheel", true, true), 550);
    },
    midway: [
      {
        atMs: 8500,
        run: (hooks) => hooks.focusReachHub?.("成都市", "wheel", false, true),
      },
    ],
    leave: (hooks) => {
      hooks.focusReachHub?.("郑州市", "wheel", false, false);
    },
  },
];

/**
 * Museum Exhibition Kiosk & Bilingual Auto-Curator Mode (?mode=exhibition or Shift+E)
 * Ideal for unattended 4K gallery displays and silky 1-take 1080p demo video recording.
 */
export function initExhibitionMode(hooks = {}) {
  const toggleBtn = document.getElementById("btnExhibitionMode");
  const bar = document.getElementById("exhibitionCaptionBar");
  const codeEl = document.getElementById("exhMoveCode");
  const zhEl = document.getElementById("exhMoveZh");
  const enEl = document.getElementById("exhMoveEn");
  const statusEl = document.getElementById("exhTourStatus");
  const dotsHost = document.getElementById("exhMoveDots");
  const pauseBtn = document.getElementById("btnExhPause");
  const exitBtn = document.getElementById("btnExhExit");

  if (!bar) return null;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let active = false;
  let paused = false;
  let currentIdx = 0;
  let stepTimer = null;
  let idleTimer = null;
  let midTimers = [];

  if (dotsHost) {
    dotsHost.innerHTML = MOVEMENTS.map(
      (m, i) =>
        `<button type="button" class="exh-dot ${i === 0 ? "active" : ""}" data-exh-idx="${i}" aria-label="${m.zh}"></button>`
    ).join("");
    dotsHost.querySelectorAll("[data-exh-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        paused = false;
        syncPauseUI();
        runMovement(Number(btn.dataset.exhIdx));
      });
    });
  }

  function clearTimers() {
    clearTimeout(stepTimer);
    stepTimer = null;
    clearTimeout(idleTimer);
    idleTimer = null;
    for (const t of midTimers) clearTimeout(t);
    midTimers = [];
  }

  function renderMovementLabels(mv) {
    if (!mv) return;
    const lang = getLang();
    if (codeEl) codeEl.textContent = mv.code;
    if (zhEl) zhEl.textContent = lang === "fr" ? mv.fr : lang === "en" ? mv.en : mv.zh;
    if (enEl) enEl.textContent = lang === "fr" ? mv.en : lang === "en" ? mv.fr : mv.en;
  }

  function syncPauseUI() {
    if (pauseBtn) {
      pauseBtn.textContent = paused ? t("exh.resume") : t("exh.pause");
    }
    if (exitBtn) {
      exitBtn.textContent = t("exh.exit");
    }
    if (statusEl) {
      statusEl.textContent = paused ? t("exh.statusPaused") : t("exh.statusAuto");
    }
  }

  onLanguageChange(() => {
    syncPauseUI();
    renderMovementLabels(MOVEMENTS[currentIdx]);
  });

  function runMovement(idx) {
    clearTimers();
    const prev = MOVEMENTS[currentIdx];
    if (prev && prev.leave && idx !== currentIdx) {
      prev.leave(hooks);
    }
    currentIdx = ((idx % MOVEMENTS.length) + MOVEMENTS.length) % MOVEMENTS.length;
    const mv = MOVEMENTS[currentIdx];

    renderMovementLabels(mv);
    if (dotsHost) {
      dotsHost.querySelectorAll(".exh-dot").forEach((d, i) => {
        d.classList.toggle("active", i === currentIdx);
      });
    }

    mv.enter?.(hooks);

    if (!paused && !reducedMotion) {
      for (const mid of mv.midway || []) {
        midTimers.push(
          setTimeout(() => {
            if (active && !paused) mid.run(hooks);
          }, mid.atMs)
        );
      }
      stepTimer = setTimeout(() => {
        if (active && !paused) runMovement(currentIdx + 1);
      }, mv.durationMs);
    }
  }

  function handleVisitorInterrupt(e) {
    if (!active || paused) return;
    if (e.target && bar.contains(e.target)) return;
    if (e.target && toggleBtn && toggleBtn.contains(e.target)) return;
    paused = true;
    clearTimers();
    syncPauseUI();
    idleTimer = setTimeout(() => {
      if (active && paused) {
        paused = false;
        syncPauseUI();
        runMovement(currentIdx);
      }
    }, 20000);
  }

  function start() {
    if (active) return;
    active = true;
    paused = false;
    document.body.classList.add("exhibition-mode");
    bar.hidden = false;
    if (toggleBtn) {
      toggleBtn.classList.add("active");
      toggleBtn.setAttribute("aria-pressed", "true");
    }
    syncPauseUI();
    runMovement(0);
  }

  function stop() {
    if (!active) return;
    active = false;
    paused = false;
    clearTimers();
    MOVEMENTS[currentIdx]?.leave?.(hooks);
    document.body.classList.remove("exhibition-mode");
    bar.hidden = true;
    if (toggleBtn) {
      toggleBtn.classList.remove("active");
      toggleBtn.setAttribute("aria-pressed", "false");
    }
  }

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      if (active) stop();
      else start();
    });
  }

  if (pauseBtn) {
    pauseBtn.addEventListener("click", () => {
      paused = !paused;
      syncPauseUI();
      if (paused) {
        clearTimers();
      } else {
        runMovement(currentIdx);
      }
    });
  }

  if (exitBtn) exitBtn.addEventListener("click", stop);

  // Seamless visitor handoff
  window.addEventListener("wheel", handleVisitorInterrupt, { passive: true });
  window.addEventListener("pointerdown", handleVisitorInterrupt, { passive: true });
  window.addEventListener("touchstart", handleVisitorInterrupt, { passive: true });

  document.addEventListener("keydown", (e) => {
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.shiftKey && (e.key === "E" || e.key === "e")) {
      e.preventDefault();
      if (active) stop();
      else start();
    } else if (e.key === "Escape" && active) {
      stop();
    }
  });

  // Auto-enable when opened via kiosk URL ?mode=exhibition
  const params = new URLSearchParams(window.location.search);
  if (params.get("mode") === "exhibition") {
    setTimeout(() => start(), 600);
  }

  function notifyVisitorPresence(present) {
    if (!active) return;
    if (present && !paused) {
      paused = true;
      clearTimers();
      syncPauseUI();
      if (statusEl) {
        statusEl.textContent = t("exh.statusVisitor");
      }
    } else if (!present && paused) {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (active && paused) {
          paused = false;
          syncPauseUI();
          runMovement(currentIdx);
        }
      }, 20000);
    }
  }

  return {
    start,
    stop,
    notifyVisitorPresence,
    isActive: () => active,
    sonifier,
  };
}
