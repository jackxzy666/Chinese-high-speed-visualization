import { sonifier } from "./sonification.js?v=20261216f";
import { getLang, onLanguageChange, t } from "../utils/i18n.js?v=20261216f";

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
    },
    midway: [{ atMs: 650, run: (hooks) => hooks.startEvolutionTimelapse?.() }],
    resume: (hooks) => hooks.startEvolutionTimelapse?.(true),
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
    },
    leave: (hooks) => hooks.stopLivingPlay?.(),
    resume: (hooks) => hooks.resumeLivingPlay?.(),
    midway: [
      { atMs: 500, run: (hooks) => hooks.focusLivingOrigin?.("郑州市", 0, true) },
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
    },
    resume: (hooks) => hooks.setReachAutoSpin?.(true),
    midway: [
      { atMs: 550, run: (hooks) => hooks.focusReachHub?.("郑州市", "wheel", true, true) },
      {
        atMs: 8500,
        run: (hooks) => hooks.focusReachHub?.("成都市", "wheel", false, true),
      },
    ],
    leave: (hooks) => {
      hooks.setReachAutoSpin?.(false);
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

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  reducedMotion.addEventListener?.("change", ({ matches }) => {
    if (matches) pause("manual");
  });
  let active = false;
  let pauseKind = ""; // Explicit pauses never acquire a visitor idle timer.
  let currentIdx = 0;
  let stepTimer = null;
  let idleTimer = null;
  let startupTimer = null;
  let dueAt = 0;
  let elapsed = 0;
  let nextCue = 0;
  let visitorPresent = false;
  let panelOpen = false;
  let restartAfterVisit = false;
  const idleMs = 20000;
  const dots = MOVEMENTS.map((movement, index) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "exh-dot";
    dot.dataset.exhIdx = String(index);
    dot.addEventListener("click", () => {
      if (!active) return;
      if (pauseKind !== "manual") pauseKind = "";
      runMovement(index);
    });
    dotsHost?.append(dot);
    return dot;
  });

  function clearTimers() {
    clearTimeout(stepTimer);
    clearTimeout(idleTimer);
    stepTimer = idleTimer = null;
  }

  function syncUI() {
    const movement = MOVEMENTS[currentIdx];
    const lang = getLang();
    if (codeEl) codeEl.textContent = movement.code;
    if (zhEl) zhEl.textContent = movement[lang];
    if (enEl) enEl.textContent = lang === "en" ? movement.fr : movement.en;
    dots.forEach((dot, index) => {
      dot.classList.toggle("active", index === currentIdx);
      dot.setAttribute("aria-pressed", String(index === currentIdx));
      dot.setAttribute("aria-label", MOVEMENTS[index][lang]);
      dot.title = MOVEMENTS[index][lang];
    });
    if (pauseBtn) pauseBtn.textContent = t(pauseKind ? "exh.resume" : "exh.pause");
    if (exitBtn) exitBtn.textContent = t("exh.exit");
    const status = pauseKind === "manual" ? "Manual" : panelOpen ? "Panel"
      : visitorPresent ? "Visitor" : pauseKind ? "Paused" : "Auto";
    if (statusEl) statusEl.textContent = t(`exh.status${status}`);
    bar.classList.toggle("paused", Boolean(pauseKind));
  }
  onLanguageChange(syncUI);

  // One cancellable timer owns every cue, including the first animation in a chapter.
  function scheduleCue() {
    if (!active || pauseKind) return;
    const mv = MOVEMENTS[currentIdx];
    const cue = mv.midway?.[nextCue];
    const at = cue?.atMs ?? mv.durationMs;
    const wait = Math.max(0, at - elapsed);
    dueAt = performance.now() + wait;
    stepTimer = setTimeout(() => {
      stepTimer = null;
      if (!active || pauseKind) return;
      if (document.hidden || panelOpen || visitorPresent) {
        interrupt();
        return;
      }
      if (!cue) return runMovement(currentIdx + 1);
      nextCue++;
      elapsed = at;
      cue.run(hooks);
      scheduleCue();
    }, wait);
  }

  function runMovement(index) {
    clearTimers();
    if (nextCue) MOVEMENTS[currentIdx].leave?.(hooks);
    currentIdx = index % MOVEMENTS.length;
    elapsed = nextCue = 0;
    restartAfterVisit = false;
    syncUI();
    MOVEMENTS[currentIdx].enter?.(hooks);
    scheduleCue();
  }

  function pause(kind) {
    if (!active || pauseKind === "manual") return;
    if (!pauseKind) {
      const mv = MOVEMENTS[currentIdx];
      const at = mv.midway?.[nextCue]?.atMs ?? mv.durationMs;
      if (stepTimer !== null) elapsed = Math.max(elapsed, at - Math.max(0, dueAt - performance.now()));
      if (nextCue) mv.leave?.(hooks);
      // Stop an in-flight smooth chapter jump without delaying the visitor's own scroll.
      window.scrollTo({ top: window.scrollY, behavior: "instant" });
    }
    clearTimers();
    pauseKind = kind;
    syncUI();
  }

  function resume() {
    if (!active || !pauseKind || document.hidden || panelOpen || visitorPresent) return;
    clearTimers();
    pauseKind = "";
    if (restartAfterVisit) {
      runMovement(currentIdx);
    } else {
      syncUI();
      if (nextCue) MOVEMENTS[currentIdx].resume?.(hooks);
      scheduleCue();
    }
  }

  function interrupt(restart = false) {
    if (!active) return;
    if (restart) restartAfterVisit = true;
    if (pauseKind === "manual") return;
    if (!pauseKind) pause("visitor");
    clearTimeout(idleTimer);
    if (!document.hidden && !panelOpen && !visitorPresent) {
      idleTimer = setTimeout(resume, idleMs);
    }
  }

  function handleVisitorInterrupt(event) {
    if (event.target !== window && (bar.contains(event.target) || toggleBtn?.contains(event.target))) return;
    if (!active) {
      clearTimeout(startupTimer);
      startupTimer = null;
      return;
    }
    interrupt(true);
  }

  function syncPanels() {
    const open = Boolean(document.querySelector('dialog[open], .inspector-drawer.open, #chapterMenuPopover:not([hidden])'));
    if (panelOpen === open) return;
    panelOpen = open;
    bar.classList.toggle("panel-open", open);
    if (active) {
      interrupt();
      syncUI();
    }
  }

  function start() {
    if (active) return;
    clearTimeout(startupTimer);
    syncPanels();
    active = true;
    pauseKind = reducedMotion.matches ? "manual" : "";
    document.body.classList.add("exhibition-mode");
    bar.hidden = false;
    toggleBtn?.classList.add("active");
    toggleBtn?.setAttribute("aria-pressed", "true");
    runMovement(0);
    if (visitorPresent || panelOpen || document.hidden) interrupt();
  }

  function stop() {
    clearTimeout(startupTimer);
    if (!active) return;
    if (!pauseKind) pause("manual");
    active = false;
    pauseKind = "";
    clearTimers();
    nextCue = 0;
    document.body.classList.remove("exhibition-mode");
    if (bar.contains(document.activeElement)) toggleBtn?.focus({ preventScroll: true });
    bar.hidden = true;
    toggleBtn?.classList.remove("active");
    toggleBtn?.setAttribute("aria-pressed", "false");
  }

  toggleBtn?.addEventListener("click", () => active ? stop() : start());
  pauseBtn?.addEventListener("click", () => pauseKind ? resume() : pause("manual"));
  exitBtn?.addEventListener("click", stop);

  for (const type of ["wheel", "pointerdown", "pointerup", "touchmove", "touchend"]) {
    window.addEventListener(type, handleVisitorInterrupt, { passive: true });
  }
  window.addEventListener("pointermove", (event) => {
    if (event.buttons) handleVisitorInterrupt(event);
  }, { passive: true });

  document.addEventListener("visibilitychange", () => interrupt());
  if (typeof MutationObserver !== "undefined") {
    const observer = new MutationObserver(syncPanels);
    document.querySelectorAll("dialog, .inspector-drawer, #chapterMenuPopover").forEach((el) => {
      observer.observe(el, { attributes: true, attributeFilter: ["open", "hidden", "class"] });
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.isComposing || panelOpen) return;
    if (event.defaultPrevented) return handleVisitorInterrupt(event);
    if (event.target?.closest?.("input, textarea, select, [contenteditable]")) {
      handleVisitorInterrupt(event);
      return;
    }
    if (event.shiftKey && event.key.toLowerCase() === "e" && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      if (active) stop();
      else start();
    } else if (event.key === "Escape" && active) {
      stop();
    } else if (!["Shift", "Alt", "Control", "Meta"].includes(event.key)) {
      handleVisitorInterrupt(event);
    }
  });

  if (new URLSearchParams(window.location.search).get("mode") === "exhibition") {
    startupTimer = setTimeout(start, 600);
  }

  function notifyVisitorPresence(present) {
    if (visitorPresent === Boolean(present)) return;
    visitorPresent = Boolean(present);
    if (active) {
      interrupt(true);
      syncUI();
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
