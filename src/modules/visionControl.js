import {
  AirAim,
  GestureHold,
  OneEuroFilter,
  clamp,
  classifyHandPose,
  computeDualHandSpan,
  detectHorizontalSwipe,
  estimateBodyTelemetry,
  evaluateVerticalScrollRate,
  selectPrimaryPose,
  stepSmoothScrollVelocity,
} from "./visionGestureMath.js?v=20261216f";
import { activeChapterAt, chapterSections } from "./scrollEngine.js?v=20261216f";
import { sonifier } from "./sonification.js?v=20261216f";
import { CHAPTER_GUIDES, initVisionGuide } from "./visionGuide.js?v=20261216f";

const FIST_HOLD_MS = 1300;
const STARTUP_LOCK_GRACE_MS = 2200;
const PALM_UNLOCK_MS = 650;

// MediaPipe 21-point hand bone connections
const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

// Upper-body posture bones for gallery telemetry
const POSE_BONES = [
  [11, 12], // shoulders
  [11, 13], [13, 15], // left arm
  [12, 14], [14, 16], // right arm
  [11, 23], [12, 24], // torso rails
];

const MEDIAPIPE_BUNDLE_URL = "../../public/vendor/mediapipe/vision_bundle.mjs";
const MEDIAPIPE_WASM_DIR = "./public/vendor/mediapipe/wasm";
const HAND_MODEL_URL = "./public/vendor/mediapipe/models/hand_landmarker.task";
const POSE_MODEL_URL = "./public/vendor/mediapipe/models/pose_landmarker_lite.task";
const MEDIAPIPE_CACHE_NAME = "crh-mediapipe-0.10.18";
const DEFAULT_WASM_BYTES = 9_150_000;
const DEFAULT_HAND_BYTES = 7_550_000;

/**
 * Offline Edge Computer-Vision Gesture & Body-Posture Controller
 * powered by MediaPipe HandLandmarker + PoseLandmarker Lite.
 * - Zero cloud uploads (100% local WASM + WebGL GPU inference)
 * - Default OLED Privacy Vector Mode (renders glowing skeletons only, no face video)
 * - Context-aware sculpting per act + universal swipe page flip + air cursor pinch click
 */
export function initVisionControl(hooks = {}, { supportsWebGL = true } = {}) {
  const toggleBtn = document.getElementById("btnVisionToggle");
  const pipEl = document.getElementById("visionHudPip");
  const videoEl = document.getElementById("visionVideo");
  const skelCanvas = document.getElementById("visionSkeletonCanvas");
  const cmdEl = document.getElementById("visionCmdBadge");
  const statusEl = document.getElementById("visionStatusText");
  const modeBtn = document.getElementById("btnVisionViewMode");
  const enableBtn = document.getElementById("btnVisionEnable");
  const demoBtn = document.getElementById("btnVisionDemo");
  const pauseBtn = document.getElementById("btnVisionPause");
  const closeBtn = document.getElementById("btnVisionClose");
  const cursorEl = document.getElementById("visionAirCursor");
  const edgeFlashEl = document.getElementById("visionEdgeFlash");

  if (!toggleBtn || !pipEl || !skelCanvas) return null;

  const sctx = skelCanvas.getContext("2d");
  const sections = chapterSections();
  const NAV_STOPS = sections.map((section) => section.dataset.sec);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let sessionId = 0;
  let active = false;
  let demoMode = false;
  let loading = false;
  let viewMode = "skeleton"; // "skeleton" (privacy vector) | "contour" (low-key mirrored video)
  let stream = null;
  let handLandmarker = null;
  let poseLandmarker = null;
  let handLoadPromise = null;
  let poseLoadPromise = null;
  let cachedVisionMod = null;
  let cachedBaseFileset = null;
  let cachedRuntimeFileset = null;
  let cachedWasmBlobUrl = null;
  let lastBootFromCache = false;
  let prewarmStarted = false;
  const inflightFetches = new Map();
  let handProgressListeners = [];
  let rafId = 0;
  let lastVideoTime = -1;
  let frameCount = 0;

  // Signal filters & gesture state machine (responsive beta for [0..1] normalized coordinates)
  const fCursorX = new OneEuroFilter(1.4, 0.8);
  const fCursorY = new OneEuroFilter(1.4, 0.8);
  const fPalmX = new OneEuroFilter(1.8, 2.5);
  const fPalmY = new OneEuroFilter(1.8, 2.2);
  const fSpan = new OneEuroFilter(1.2, 0.4);

  const fBody = new OneEuroFilter(1.35, 0.65);
  const fistHold = new GestureHold(FIST_HOLD_MS);
  const unlockHold = new GestureHold(PALM_UNLOCK_MS);
  const victoryHold = new GestureHold(220, 220);
  const aim = new AirAim();
  let palmHistory = [];
  let lastOpenPalmMs = -Infinity;
  let lastSwipeMs = -Infinity;
  let lastSwipeDir = 0;
  let pendingNavIdx = null;
  let pendingNavUntilMs = 0;
  let lastPinchClickMs = -Infinity;
  let lastSampleMs = 0;
  let lastGestureChapter = "";
  let lastSpanMs = -Infinity;
  let lastSpanValue = null;
  let parallaxChapter = null;
  let zoneSince = 0;
  let activeZone = "NEUTRAL";
  let scrollReadyUntil = -Infinity;
  let pausedByButton = false;
  let neutralSince = 0;
  let scrubOrigin = null;
  let manualUntilMs = 0;
  const manualPointers = new Set();
  let locked = false;
  let prevDialAngle = null;
  let lastScrubYear = -1;
  let lastPresence = false;
  let lastPoseFrame = null;
  let flashTimer = null;
  let cmdHoldUntil = 0;
  let scrollSyncRaf = 0;
  let visionReadyMs = 0;
  let hoveredEl = null;
  let scrollVelTarget = 0;
  let scrollVelCurrent = 0;
  let scrollSubPx = 0;
  let lastRafMs = 0;
  let inputMode = "camera"; // "camera" | "video" | "fixture" | "demo"
  let returnFocus = null;
  let fixtureScenario = null;
  let fixtureStartMs = 0;
  let fixtureCanvas = null;
  let fixtureCtx = null;
  let fixtureImgs = {};
  let lastFixtureInferMs = 0;
  let lastTelemetrySyncMs = 0;
  let detectionErrors = 0;

  function createEmptyTelemetry() {
    return {
      inputMode: "idle",
      source: "",
      framesProcessed: 0,
      handDetectedFrames: 0,
      poseDetectedFrames: 0,
      poseCounts: {},
      scrollZoneCounts: { UP: 0, DOWN: 0, NEUTRAL: 0 },
      swipeCount: 0,
      swipeDirs: [],
      lockCount: 0,
      victoryCount: 0,
      pinchCount: 0,
      spanUpdates: 0,
      trackingGaps: 0,
      unlockCount: 0,
      scrollReversalsInHold: 0,
      minScrollY: 0,
      maxScrollY: 0,
      scrollY: 0,
      lastPose: "NONE",
      lastScrollZone: "NEUTRAL",
      lastCommand: "",
      currentChapter: "hero",
      bootTimeMs: 0,
      fromCache: false,
    };
  }
  let telemetry = createEmptyTelemetry();

  function syncTelemetryDom(nowMs, force = false) {
    if (!force && nowMs - lastTelemetrySyncMs < 240) return;
    lastTelemetrySyncMs = nowMs;
    const sy = Math.round(window.scrollY || 0);
    telemetry.scrollY = sy;
    if (sy < telemetry.minScrollY) telemetry.minScrollY = sy;
    if (sy > telemetry.maxScrollY) telemetry.maxScrollY = sy;
    telemetry.currentChapter = getActiveSectionId();
    telemetry.lastCommand = cmdEl ? cmdEl.textContent : "";
    try {
      document.documentElement.dataset.visionTelemetry = JSON.stringify(telemetry);
    } catch {}
  }

  function loadFixtureImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load fixture image: ${url}`));
      img.src = url;
    });
  }

  function renderFixtureFrame(nowMs) {
    if (!fixtureCtx || !fixtureCanvas) return;
    const w = fixtureCanvas.width;
    const h = fixtureCanvas.height;
    const elapsedSec = (nowMs - fixtureStartMs) / 1000;

    // Clean light-neutral studio backdrop matching official MediaPipe hand sample photos
    fixtureCtx.fillStyle = "#f2f4f5";
    fixtureCtx.fillRect(0, 0, w, h);

    const drawCropped = (img, sxFrac, swFrac, cxFrac, cyFrac, targetH) => {
      if (!img) return;
      const sx = img.naturalWidth * sxFrac;
      const sw = img.naturalWidth * swFrac;
      const sh = img.naturalHeight;
      const aspect = sw / Math.max(1, sh);
      const dh = targetH;
      const dw = dh * aspect;
      const dx = cxFrac * w - dw * 0.5;
      const dy = cyFrac * h - dh * 0.5;
      fixtureCtx.drawImage(img, sx, 0, sw, sh, dx, dy, dw, dh);
    };

    if (fixtureScenario === "scroll_down_up") {
      // 7.0s cycle: 0..0.6 neutral -> 0.6..3.2 lowered hanging palm (▼ 下滚区) -> 3.2..4.4 center -> 4.4..7.0 raised palm (▲ 上滚区)
      const t = elapsedSec % 7.0;
      if (t < 0.6) {
        drawCropped(fixtureImgs.openPalm, 0.50, 0.50, 0.50, 0.50, 175);
      } else if (t < 3.2) {
        // Use left half of open_palm.jpg = real downward-hanging open palm (手掌下垂)!
        drawCropped(fixtureImgs.openPalm, 0.0, 0.48, 0.50, 0.80, 175);
      } else if (t < 4.4) {
        drawCropped(fixtureImgs.openPalm, 0.50, 0.50, 0.50, 0.50, 175);
      } else {
        drawCropped(fixtureImgs.openPalm, 0.50, 0.50, 0.50, 0.20, 175);
      }
    } else if (fixtureScenario === "multi_swipe") {
      // 5.4s cycle: 3 crisp right-to-left swipes (camera X 0.24->0.74 => mirrored screen mx 0.76->0.26) with gentle returns
      const t = elapsedSec % 5.4;
      const seg = t % 1.8;
      let camX = 0.24;
      if (seg < 0.40) {
        camX = 0.24;
      } else if (seg < 0.68) {
        // Fast swipe right-to-left in mirrored screen coords
        const p = (seg - 0.40) / 0.28;
        camX = 0.24 + p * 0.52;
      } else if (seg < 0.90) {
        camX = 0.76;
      } else if (seg < 1.65) {
        // Gentle slow return stroke (must NOT rebound!)
        const p = (seg - 0.90) / 0.75;
        camX = 0.76 - p * 0.52;
      } else {
        camX = 0.24;
      }
      drawCropped(fixtureImgs.openPalm, 0.50, 0.50, camX, 0.50, 180);
    } else if (fixtureScenario === "victory_wireframe") {
      // Show the entire photograph, with the fingers large enough for palm detection.
      drawCropped(fixtureImgs.victory, 0, 1, 0.50, 0.50, h);
    } else if (fixtureScenario === "fist_lock") {
      const t = elapsedSec % 6.0;
      if (t < 2.4) {
        drawCropped(fixtureImgs.openPalm, 0.50, 0.50, 0.50, 0.50, 180);
      } else if (t < 4.2) {
        drawCropped(fixtureImgs.fist, 0, 1, 0.50, 0.50, 210);
      } else {
        drawCropped(fixtureImgs.openPalm, 0.50, 0.50, 0.50, 0.50, 180);
      }
    }
  }
  let canvasFeedback = {
    fistProgress: 0,
    fistCenter: null,
    swipeProgress: 0,
    scrollZone: "NEUTRAL",
    scrollIntensity: 0,
  };

  function haltSmoothScroll() {
    scrollVelTarget = 0;
    scrollVelCurrent = 0;
    scrollSubPx = 0;
  }

  function clearPalm(dropout = false) {
    // A single lost or duplicate detection must stop motion immediately.
    // Retain a short, time-bounded trace for matching the next real hand.
    if (!dropout) {
      scrollReadyUntil = -Infinity;
      palmHistory = [];
    }
    lastOpenPalmMs = -Infinity;
    prevDialAngle = null;
    neutralSince = 0;
    scrubOrigin = null;
    activeZone = "NEUTRAL";
    telemetry.lastScrollZone = "NEUTRAL";
    fPalmX.reset();
    fPalmY.reset();
  }

  function clearParallax() {
    if (parallaxChapter === "hero") hooks.clearHeroParallax?.();
    if (parallaxChapter === "train") hooks.setTrainVisionYaw?.(0);
    parallaxChapter = null;
    fBody.reset();
  }

  function interruptTracking() {
    haltSmoothScroll();
    clearPalm();
    hideCursor();
    fistHold.interrupt();
    victoryHold.interrupt();
    unlockHold.reset();
    fSpan.reset();
    lastSpanMs = -Infinity;
    lastSpanValue = null;
    lastScrubYear = -1;
    clearParallax();
  }

  function yieldToManualInput() {
    if (!active || demoMode) return;
    const now = performance.now();
    manualUntilMs = now + 750;
    pendingNavIdx = null;
    interruptTracking();
  }

  window.addEventListener("wheel", yieldToManualInput, { passive: true });
  window.addEventListener("pointerdown", (e) => {
    if (!active || demoMode || pipEl.contains(e.target)) return;
    manualPointers.add(e.pointerId);
    yieldToManualInput();
  }, { passive: true, capture: true });
  function endManualInput(e) {
    if (manualPointers.delete(e.pointerId)) yieldToManualInput();
  }
  window.addEventListener("pointerup", endManualInput, true);
  window.addEventListener("pointercancel", endManualInput, true);
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !pipEl.hidden && !document.querySelector("dialog[open], .inspector-drawer.open, #chapterMenuPopover:not([hidden])")) {
      dismiss();
      return;
    }
    yieldToManualInput();
  }, true);
  window.addEventListener("blur", () => {
    manualPointers.clear();
    yieldToManualInput();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      manualPointers.clear();
      yieldToManualInput();
    }
  });
  window.addEventListener("pagehide", () => {
    if (active || loading || !pipEl.hidden) stop();
  });

  function clearAirHover() {
    if (hoveredEl) {
      hoveredEl.classList.remove("vision-air-hover");
      hoveredEl = null;
    }
  }

  function pauseByButton() {
    if (!active || demoMode || loading || !pauseBtn) return;
    if (locked) return unlockManual();
    pausedByButton = true;
    locked = true;
    telemetry.lockCount++;
    pendingNavIdx = null;
    interruptTracking();
    lastSampleMs = lastRafMs = 0;
    lastPoseFrame = null;
    cancelAnimationFrame(rafId);
    rafId = 0;
    if (lastPresence) hooks.onVisitorPresence?.(false);
    lastPresence = false;
    guide.setActiveGesture(null);
    guide.setLivePose("手动暂停", false);
    guide.hideToast();
    pipEl.classList.add("manual-pause");
    pauseBtn.textContent = "恢复";
    pauseBtn.title = "恢复手势识别";
    setCommand(inputMode === "camera" ? "已暂停 · 摄像头仍连接" : "已暂停 · 点恢复继续", 800);
    drawSkeletonOverlay([], null);
    syncTelemetryDom(performance.now(), true);
  }

  function unlockManual() {
    if (!locked) return;
    locked = false;
    if (pausedByButton) {
      pausedByButton = false;
      pipEl.classList.remove("manual-pause");
      if (!rafId) rafId = requestAnimationFrame(visionLoop);
    }
    if (pauseBtn) {
      pauseBtn.hidden = false;
      pauseBtn.textContent = "暂停";
      pauseBtn.title = "暂停手势识别，摄像头保持连接";
    }
    telemetry.unlockCount++;
    interruptTracking();
    manualUntilMs = performance.now() + 420;
    guide.setLocked(false);
    setCommand("已恢复 · 单掌回到中央", 950);
    guide.showToast("swipe", "已恢复体感操控", "可继续挥手翻页或互动", 1500);
    sonifier.playHubLock(10);
  }

  function handleTryGesture(gestureId) {
    if (locked) {
      guide.showToast("fist", "体感已暂停", pausedByButton ? "点「恢复」后继续" : "请先张掌或点「解锁」", 1200);
      return;
    }
    if (loading) return;
    if (!active && !pipEl.hidden) startDemoPreview();
    if (demoMode) guide.setActiveGesture(gestureId);
    const actId = getActiveSectionId();
    if (gestureId === "swipe") {
      stepChapter(actId === NAV_STOPS.at(-1) ? -1 : 1);
    } else if (gestureId === "scroll") {
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
      window.scrollBy({ top: Math.round(window.innerHeight * (atEnd ? -0.65 : 0.65)), behavior: reducedMotion.matches ? "instant" : "smooth" });
      guide.showToast("scroll", atEnd ? "试演 · 向上滚动" : "试演 · 向下滚动", "抬高手掌向上，放低向下，回到中央停住", 1600);
    } else if (gestureId === "victory") {
      if (actId === "train") {
        hooks.toggleTrainWireframe?.();
        guide.showToast("victory", "已试演 · 蓝图线框切换 ✌", "钛金实体 ↔ 工程蓝图线框", 1600);
        sonifier.playHubLock(13);
      } else {
        hooks.scrollToSection?.("train", 0.56);
        guide.showToast("victory", "已定位至复兴号章节", "在此幕比「V」手势可切换蓝图线框", 1800);
      }
    } else if (gestureId === "spread") {
      if (actId === "train") {
        hooks.toggleTrainExplode?.();
        guide.showToast("spread", "已试演 · 复兴号分层拆解", "张开双臂或双掌可无级控制拆解幅度", 1800);
      } else if (actId === "livingCircle") {
        const hour = Number(document.getElementById("lcClockDisplay")?.textContent.slice(0, 2)) >= 9 ? 0 : 2;
        hooks.setLivingVisionHour?.(hour);
        guide.showToast("spread", hour ? "双掌拉开 · 09:00" : "双掌合拢 · 07:00", "真实操作可以连续控制 07:00 到 11:00", 1600);
      } else {
        hooks.scrollToSection?.("train", 0.56);
        guide.showToast("spread", "已定位至复兴号章节", "在此幕张开双掌即可拆解 7 大工程子系统", 1800);
      }
    } else if (gestureId === "dial") {
      if (actId !== "reachability") hooks.scrollToSection?.("reachability", 0);
      document.querySelector('#reachViewSwitch [data-view="wheel"]:not(.active)')?.click();
      hooks.rotateWheelBy?.(0.55);
      guide.showToast("dial", "已试演 · 旋转 32 枢纽星轮", "对着镜头顺逆转动手腕即可隔空拨盘", 1800);
    } else if (gestureId === "scrub") {
      const year = Number(document.getElementById("yearSlider")?.value);
      hooks.stepEvolutionBy?.(year >= 2026 ? -18.95 : 3);
      guide.showToast("scrub", "已试演 · 推演演化年份", "在此幕张开单掌左右平移即可定位年份", 1800);
    } else if (gestureId === "pinch") {
      // A safe local target for practicing an air click without a camera.
      const side = document.getElementById("btnVisionDockSide");
      side?.click();
      guide.showToast("pinch", "试演 · 点中了换边按钮", "食指瞄准按钮，亮圈后轻捏，松开再试", 1600);
    } else {
      guide.openAtlas();
    }
  }

  const guide = initVisionGuide({
    onUnlock: unlockManual,
    onTryGesture: handleTryGesture,
    onToggleDock: () => window.dispatchEvent(new Event("crh:vision-dock")),
  });

  function guideChapter() {
    const actual = getActiveSectionId();
    if (pendingNavIdx != null && NAV_STOPS[pendingNavIdx] !== actual &&
        performance.now() < pendingNavUntilMs) return NAV_STOPS[pendingNavIdx];
    pendingNavIdx = null;
    return actual;
  }

  function syncChapterGuide() {
    if (!active && pipEl.hidden) return;
    guide.setChapter(guideChapter());
    if (demoMode) syncTelemetryDom(performance.now());
  }

  function onWindowScroll() {
    if ((!active && pipEl.hidden) || scrollSyncRaf) return;
    scrollSyncRaf = requestAnimationFrame(() => {
      scrollSyncRaf = 0;
      syncChapterGuide();
    });
  }
  window.addEventListener("scroll", onWindowScroll, { passive: true });

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function setCommand(text, holdMs = 0) {
    const now = performance.now();
    if (holdMs === 0 && now < cmdHoldUntil) return;
    if (holdMs > 0) cmdHoldUntil = now + holdMs;
    if (cmdEl && cmdEl.textContent !== text) cmdEl.textContent = text;
  }

  function triggerEdgeFlash(dir) {
    if (!edgeFlashEl || reducedMotion.matches) return;
    edgeFlashEl.classList.remove("flash-next", "flash-prev");
    void edgeFlashEl.offsetWidth;
    edgeFlashEl.classList.add(dir > 0 ? "flash-next" : "flash-prev");
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      edgeFlashEl.classList.remove("flash-next", "flash-prev");
    }, 420);
  }

  function getActiveSectionId() {
    return activeChapterAt(sections, window.innerHeight);
  }

  function stepChapter(dir) {
    if (locked || (dir !== 1 && dir !== -1)) return false;
    haltSmoothScroll();
    const now = performance.now();
    const baseIdx = Math.max(0, NAV_STOPS.indexOf(guideChapter()));
    const nextIdx = baseIdx + dir;
    const targetId = NAV_STOPS[nextIdx];
    if (!targetId) {
      const title = dir > 0 ? "已到最后一章" : "已在序章";
      guide.showToast("swipe", title, dir > 0 ? "向右挥手回到上一章" : "向左挥手进入下一章", 1250);
      setCommand(title, 1100);
      return false;
    }
    pendingNavIdx = nextIdx;
    pendingNavUntilMs = now + 1800;
    const label = CHAPTER_GUIDES[targetId]?.label || targetId;
    hooks.scrollToSection?.(targetId, 0);
    triggerEdgeFlash(dir);
    guide.setChapter(targetId);
    guide.showToast("swipe", (dir > 0 ? "下一章  " : "上一章  ") + label, "慢慢收手，回到中央可继续挥手", 1350);
    setCommand(label, 1050);
    sonifier.playCorridorPulse({ speed: dir > 0 ? 350 : 250, lon: dir > 0 ? 122 : 96, intensity: 0.78 });
    return true;
  }

  function hideCursor() {
    if (cursorEl) cursorEl.hidden = true;
    clearAirHover();
    aim.reset();
    fCursorX.reset();
    fCursorY.reset();
  }

  function updateAirCursor(normX, normY, isPinch, now) {
    if (!cursorEl) return;
    const sx = fCursorX.filter(1 - normX, now / 1000) * window.innerWidth;
    const sy = fCursorY.filter(normY, now / 1000) * window.innerHeight;
    cursorEl.hidden = false;
    cursorEl.classList.toggle("pinching", isPinch);
    cursorEl.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0)`;

    // pointer-events:none on the reticle keeps it out of the hit test.
    const target = document.elementFromPoint(sx, sy);
    const interactive = target?.closest?.('button, a[href^="#"]');
    const valid = interactive && !interactive.matches(':disabled, [aria-disabled="true"]') &&
      !interactive.closest('[inert], [hidden], [aria-hidden="true"], #visionHudPip, #btnVisionToggle, #visionActionToast')
      ? interactive : null;
    if (valid !== hoveredEl) {
      clearAirHover();
      hoveredEl = valid;
      hoveredEl?.classList.add("vision-air-hover");
    }
    const clicked = aim.update(valid, isPinch, now);
    cursorEl.classList.toggle("ready", aim.armed);
    const label = (valid?.getAttribute("aria-label") || valid?.textContent || valid?.title || "按钮")
      .replace(/\s+/g, " ").trim().slice(0, 14);
    if (clicked && now - lastPinchClickMs >= 480) {
      lastPinchClickMs = now;
      telemetry.pinchCount++;
      hideCursor();
      valid.click();
      setCommand("已点选 · " + label, 900);
      guide.showToast("pinch", "已点选 · " + label, "松开手指后可再次瞄准", 1050);
      sonifier.playHubLock(11);
    } else if (isPinch) {
      setCommand("松开手指 · 先用食指瞄准按钮");
    } else if (valid) {
      setCommand((aim.armed ? "可以捏合 · " : "瞄准中 · ") + label);
    } else {
      setCommand("食指瞄准按钮 · 亮圈后轻捏");
    }
  }

  function drawSkeletonOverlay(hands, pose, feedback = null) {
    const w = skelCanvas.width;
    const h = skelCanvas.height;
    sctx.clearRect(0, 0, w, h);

    // When running a real-photo fixture in contour mode, show subtle mirrored studio backdrop
    if (inputMode === "fixture" && fixtureCanvas && viewMode === "contour") {
      sctx.save();
      sctx.globalAlpha = 0.28;
      sctx.translate(w, 0);
      sctx.scale(-1, 1);
      sctx.drawImage(fixtureCanvas, 0, 0, w, h);
      sctx.restore();
    }

    // Subtle OLED aerospace telemetry grid
    sctx.strokeStyle = "rgba(122, 216, 197, 0.08)";
    sctx.lineWidth = 1;
    for (let x = 28; x < w; x += 28) {
      sctx.beginPath();
      sctx.moveTo(x, 0);
      sctx.lineTo(x, h);
      sctx.stroke();
    }
    for (let y = 24; y < h; y += 24) {
      sctx.beginPath();
      sctx.moveTo(0, y);
      sctx.lineTo(w, y);
      sctx.stroke();
    }

    // Continuous Vertical Scroll Zone rails (top 34% = UP, bottom 34% = DOWN, calm 32% middle)
    const upY = h * 0.34;
    const dnY = h * 0.66;
    if (feedback && feedback.scrollZone === "UP") {
      const a = 0.14 + 0.18 * (feedback.scrollIntensity || 0);
      sctx.fillStyle = `rgba(122, 216, 197, ${a.toFixed(3)})`;
      sctx.fillRect(0, 0, w, upY);
    } else if (feedback && feedback.scrollZone === "DOWN") {
      const a = 0.14 + 0.18 * (feedback.scrollIntensity || 0);
      sctx.fillStyle = `rgba(244, 174, 96, ${a.toFixed(3)})`;
      sctx.fillRect(0, dnY, w, h - dnY);
    }

    sctx.strokeStyle =
      feedback?.scrollZone === "UP" ? "rgba(122, 216, 197, 0.72)" : "rgba(122, 216, 197, 0.22)";
    sctx.lineWidth = 1;
    sctx.setLineDash([4, 3]);
    sctx.beginPath();
    sctx.moveTo(8, upY);
    sctx.lineTo(w - 8, upY);
    sctx.stroke();

    sctx.strokeStyle =
      feedback?.scrollZone === "DOWN" ? "rgba(244, 174, 96, 0.78)" : "rgba(244, 174, 96, 0.22)";
    sctx.beginPath();
    sctx.moveTo(8, dnY);
    sctx.lineTo(w - 8, dnY);
    sctx.stroke();
    sctx.setLineDash([]);

    // Subtle zone hint glyphs
    sctx.font = "600 8.5px ui-monospace, Menlo, monospace";
    sctx.textAlign = "right";
    sctx.fillStyle =
      feedback?.scrollZone === "UP" ? "rgba(122, 216, 197, 0.96)" : "rgba(122, 216, 197, 0.42)";
    sctx.fillText("▲ 上滚区", w - 8, 13);
    sctx.fillStyle =
      feedback?.scrollZone === "DOWN" ? "rgba(244, 174, 96, 0.96)" : "rgba(244, 174, 96, 0.42)";
    sctx.fillText("▼ 下滚区", w - 8, h - 6);
    sctx.textAlign = "left";

    // Center active lock zone brackets
    sctx.strokeStyle = "rgba(244, 174, 96, 0.18)";
    sctx.setLineDash([3, 3]);
    sctx.strokeRect(w * 0.18, h * 0.08, w * 0.64, h * 0.84);
    sctx.setLineDash([]);

    // Draw mirrored upper-body posture skeleton
    if (pose && pose.length >= 17) {
      sctx.strokeStyle = "rgba(122, 216, 197, 0.48)";
      sctx.lineWidth = 1.6;
      for (const [a, b] of POSE_BONES) {
        const pa = pose[a];
        const pb = pose[b];
        if (!pa || !pb) continue;
        if ((pa.visibility ?? 1) < 0.3 || (pb.visibility ?? 1) < 0.3) continue;
        sctx.beginPath();
        sctx.moveTo((1 - pa.x) * w, pa.y * h);
        sctx.lineTo((1 - pb.x) * w, pb.y * h);
        sctx.stroke();
      }
      for (const idx of [11, 12, 13, 14, 15, 16]) {
        const pt = pose[idx];
        if (!pt || (pt.visibility ?? 1) < 0.35) continue;
        sctx.beginPath();
        sctx.arc((1 - pt.x) * w, pt.y * h, 2.6, 0, Math.PI * 2);
        sctx.fillStyle = "#7AD8C5";
        sctx.fill();
      }
    }

    // Draw mirrored 21-point hand skeletons
    for (let hIdx = 0; hIdx < (hands || []).length; hIdx++) {
      const lm = hands[hIdx];
      if (!lm || lm.length < 21) continue;
      const stroke = hIdx === 0 ? "rgba(244, 174, 96, 0.88)" : "rgba(122, 216, 197, 0.88)";
      const dot = hIdx === 0 ? "#FFF1D6" : "#E6F2EF";

      sctx.strokeStyle = stroke;
      sctx.lineWidth = 1.5;
      for (const [a, b] of HAND_BONES) {
        sctx.beginPath();
        sctx.moveTo((1 - lm[a].x) * w, lm[a].y * h);
        sctx.lineTo((1 - lm[b].x) * w, lm[b].y * h);
        sctx.stroke();
      }
      for (let i = 0; i < 21; i++) {
        const r = i === 4 || i === 8 ? 2.6 : 1.5;
        sctx.beginPath();
        sctx.arc((1 - lm[i].x) * w, lm[i].y * h, r, 0, Math.PI * 2);
        sctx.fillStyle = dot;
        sctx.fill();
      }
    }

    // Live Fist Hold radial progress ring (prevents accidental lock surprise)
    if (feedback && feedback.fistProgress > 0.08 && feedback.fistCenter) {
      const fx = (1 - feedback.fistCenter[0]) * w;
      const fy = feedback.fistCenter[1] * h;
      sctx.strokeStyle = "rgba(244, 174, 96, 0.92)";
      sctx.lineWidth = 2.4;
      sctx.beginPath();
      sctx.arc(fx, fy, 18, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * feedback.fistProgress);
      sctx.stroke();
    }

    // Live Horizontal Swipe direction indicator on skeleton stage
    if (feedback && Math.abs(feedback.swipeProgress) > 0.28) {
      const dir = feedback.swipeProgress < 0 ? 1 : -1; // mirrored negative dx -> NEXT (right arrow)
      const alpha = clamp((Math.abs(feedback.swipeProgress) - 0.25) / 0.75, 0.2, 0.92);
      const ax = dir > 0 ? w - 26 : 26;
      const ay = h * 0.5;
      sctx.strokeStyle = dir > 0 ? `rgba(244, 174, 96, ${alpha})` : `rgba(122, 216, 197, ${alpha})`;
      sctx.lineWidth = 2.2;
      sctx.beginPath();
      sctx.moveTo(ax - dir * 7, ay - 9);
      sctx.lineTo(ax + dir * 4, ay);
      sctx.lineTo(ax - dir * 7, ay + 9);
      sctx.stroke();
    }
  }

  function indicate(pose, gesture, message, detected = true) {
    guide.setLivePose(pose, detected);
    guide.setActiveGesture(gesture);
    if (message) setCommand(message);
  }

  function updateBody(body, actId, now) {
    const chapter = body.presence && !locked && (actId === "hero" || actId === "train") ? actId : null;
    if (parallaxChapter !== chapter) clearParallax();
    if (!chapter) return;
    parallaxChapter = chapter;
    const x = fBody.filter(body.parallaxX, now / 1000);
    if (actId === "hero") hooks.setHeroParallax?.(x, 0);
    else hooks.setTrainVisionYaw?.(x * 0.48);
  }

  function updateLock(hand, now) {
    const isFist = hand?.pose === "FIST";
    const warming = !locked && now - visionReadyMs < STARTUP_LOCK_GRACE_MS;
    const toggle = fistHold.update(isFist && !warming, now);
    const palm = locked && hand?.pose === "OPEN_PALM";
    const unlock = unlockHold.update(palm, now);
    if (!isFist && !locked) return false;
    hideCursor();
    clearPalm();
    haltSmoothScroll();
    if (toggle || unlock) {
      if (locked) {
        unlockManual();
      } else {
        locked = true;
        telemetry.lockCount++;
        clearParallax();
        pendingNavIdx = null;
        guide.setLocked(true);
        if (pauseBtn) pauseBtn.hidden = true;
        indicate("已暂停", "fist");
        setCommand("体感已暂停 · 张掌约 0.7 秒恢复", 1200);
        guide.showToast("fist", "已暂停体感", "张开五指稍停、再握拳或点「解锁」恢复", 1900);
        sonifier.playHubLock(4);
      }
    } else if (warming) {
      indicate("手势预热", null, "先张开手掌，稍后可以握拳暂停");
    } else if (palm || (isFist && !fistHold.latched)) {
      const progress = palm ? unlockHold.progress : fistHold.progress;
      canvasFeedback.fistProgress = progress;
      canvasFeedback.fistCenter = hand.palmCenter;
      const text = locked ? "解锁中" : "暂停中";
      indicate(text, "fist", (palm ? "保持张掌" : "保持握拳") + " · " + Math.round(progress * 100) + "%");
    } else {
      indicate(locked ? "已暂停" : "已恢复", "fist", locked ? "张掌约 0.7 秒或点「解锁」" : "松开手指再操作");
    }
    return true;
  }

  function updateSpan(span, actId, now) {
    if (now - lastSpanMs > 230) {
      fSpan.reset();
      lastSpanValue = null;
    }
    lastSpanMs = now;
    hideCursor();
    clearPalm();
    haltSmoothScroll();
    const value = fSpan.filter(span, now / 1000);
    const train = actId === "train";
    // Only redraw the train or clock on visible changes, including end stops.
    const step = train ? 100 : 240;
    const units = Math.round(value * step);
    if (units !== lastSpanValue) {
      lastSpanValue = units;
      if (train) hooks.setTrainVisionExplode?.(units / 100);
      else hooks.setLivingVisionHour?.(units / 60);
      telemetry.spanUpdates++;
    }
    const clock = String(7 + Math.floor(units / 60)).padStart(2, "0") + ":" + String(units % 60).padStart(2, "0");
    indicate("双手张合", "spread", train ? "拆解 " + units + "% · 合拢复原" : "生活圈 " + clock + " · 合拢回拨");
  }

  function updateCentreGesture(hand, actId, mx, swipe, now) {
    if (!neutralSince) {
      neutralSince = now;
      scrubOrigin = mx;
    }
    if (Math.abs(swipe.avgVx) >= 0.48 || now - lastSwipeMs < 900 || pendingNavIdx != null) {
      prevDialAngle = null;
      scrubOrigin = mx;
      neutralSince = now;
      indicate("张掌操控", "swipe", "左挥下一章 · 右挥上一章");
      return;
    }
    if (actId === "reachability" && document.querySelector('#reachViewSwitch [data-view="wheel"].active')) {
      const angle = hand.wristAngle;
      if (prevDialAngle == null) prevDialAngle = angle;
      const delta = Math.atan2(Math.sin(angle - prevDialAngle), Math.cos(angle - prevDialAngle));
      if (Math.abs(delta) > 0.035) {
        prevDialAngle = angle;
        if (Math.abs(delta) < 0.65) hooks.rotateWheelBy?.(-delta * 1.45);
      }
      indicate("转腕拨盘", "dial", "手掌保持在中区 · 缓慢转动手腕");
    } else if (actId === "evolution") {
      // Resting a hand in the middle should never jump the timeline to 2017.
      if (now - neutralSince < 180 || (scrubOrigin != null && Math.abs(mx - scrubOrigin) < 0.032)) {
        indicate("张掌操控", "scrub", "慢移调整年份 · 快挥翻章");
        return;
      }
      scrubOrigin = null;
      const year = 2008 + clamp((mx - 0.16) / 0.68, 0, 1) * 18.95;
      if (Math.abs(year - lastScrubYear) > 0.08) {
        lastScrubYear = year;
        hooks.scrubEvolutionYear?.(year);
      }
      indicate("推演年份", "scrub", "轨网演化 · " + Math.floor(lastScrubYear) + " 年");
    } else {
      indicate("手掌居中", "swipe", "已停住 · 左挥下一章，右挥上一章");
    }
  }

  function updatePalm(hand, actId, now) {
    const mx = fPalmX.filter(1 - hand.palmCenter[0], now / 1000);
    const my = fPalmY.filter(hand.palmCenter[1], now / 1000);
    const rate = evaluateVerticalScrollRate(my);
    const zone = rate.zone;
    if (activeZone !== zone) {
      activeZone = zone;
      zoneSince = now;
      palmHistory = [];
      prevDialAngle = null;
      neutralSince = 0;
      lastScrubYear = -1;
    }
    telemetry.lastScrollZone = zone;
    telemetry.scrollZoneCounts[zone]++;
    canvasFeedback.scrollZone = zone;
    canvasFeedback.scrollIntensity = rate.intensity;
    if (hand.pose === "OPEN_PALM" && (zone === "NEUTRAL" || now <= scrollReadyUntil)) {
      scrollReadyUntil = now + 230;
    }
    if (zone !== "NEUTRAL") {
      // A hand entering at the bottom edge (e.g. a passer-by or a resting
      // arm) is not a request to scroll. Acquire it in the centre first.
      if (now > scrollReadyUntil) {
        indicate("请先居中", "scroll", "先让手掌回到中区，再抬高或放低");
        return;
      }
      // A passing hand or a diagonal return stroke never interrupts a chapter transition.
      if (now - zoneSince < 100 || now - lastSwipeMs < 600 || pendingNavIdx != null) {
        indicate("张掌操控", "scroll", "在上区或下区稍停即可滚动");
        return;
      }
      scrollVelTarget = rate.speedPxPerSec;
      if (actId === "train") hooks.setTrainVisionExplode?.(null);
      const up = zone === "UP";
      indicate(up ? "持续上滚" : "持续下滚", "scroll", (up ? "▲ 向上" : "▼ 向下") + " · 回到中央停住");
      return;
    }

    // Use the unsmoothed trajectory for quick flicks. The low-pass cursor
    // can be several frames behind the palm, especially during a fast move.
    if (palmHistory.length && now - palmHistory.at(-1).t > 220) palmHistory = [];
    palmHistory.push({ x: 1 - hand.palmCenter[0], y: hand.palmCenter[1], t: now });
    while (palmHistory.length > 2 && now - palmHistory[0].t > 280) palmHistory.shift();
    const swipe = detectHorizontalSwipe(palmHistory, now, lastSwipeMs, lastSwipeDir);
    canvasFeedback.swipeProgress = swipe.progress;
    if (swipe.triggered) {
      lastSwipeMs = now;
      lastSwipeDir = swipe.dir;
      clearPalm();
      indicate("挥手翻章", "swipe");
      if (stepChapter(swipe.dir)) {
        telemetry.swipeCount++;
        telemetry.swipeDirs.push(swipe.dir);
        if (telemetry.swipeDirs.length > 20) telemetry.swipeDirs.shift();
      }
      return;
    }
    updateCentreGesture(hand, actId, mx, swipe, now);
  }

  function processDetections(hands, primaryPose, now) {
    const actId = getActiveSectionId();
    guide.setChapter(guideChapter());
    scrollVelTarget = 0;
    canvasFeedback = { fistProgress: 0, fistCenter: null, swipeProgress: 0, scrollZone: "NEUTRAL", scrollIntensity: 0 };
    if (actId !== lastGestureChapter) {
      lastGestureChapter = actId;
      clearParallax();
      hideCursor();
      lastSpanMs = -Infinity;
      neutralSince = 0;
      lastScrubYear = -1;
      prevDialAngle = null;
    }
    const body = estimateBodyTelemetry(primaryPose);
    if (body.presence !== lastPresence) {
      lastPresence = body.presence;
      hooks.onVisitorPresence?.(body.presence);
    }

    const hand = hands.length === 1 ? classifyHandPose(hands[0]) : null;
    telemetry.lastPose = hand?.pose || (hands.length > 1 ? "DUAL" : "NONE");
    if (hand) telemetry.poseCounts[hand.pose] = (telemetry.poseCounts[hand.pose] || 0) + 1;

    if (manualPointers.size || now < manualUntilMs || document.hidden ||
        document.querySelector("dialog[open], .inspector-drawer.open, #chapterMenuPopover:not([hidden]), input:focus:not([type=range]):not([type=checkbox]):not([type=radio]), textarea:focus, select:focus, [contenteditable=true]:focus")) {
      interruptTracking();
      indicate(locked ? "已暂停" : "手动操作", null, locked ? "已暂停体感" : "已暂停手势 · 操作结束后恢复", false);
      return;
    }

    const victory = !locked && actId === "train" && hand?.pose === "VICTORY";
    const changeView = victoryHold.update(victory, now);
    if (updateLock(hand, now)) return;
    updateBody(body, actId, now);

    // Each inference sample owns a single command channel. Two palms or raised
    // arms cannot also swipe, scrub or scroll with the first detected hand.
    const canSpread = actId === "train" || actId === "livingCircle";
    const span = hands.length > 1 ? computeDualHandSpan(hands)
      : !hand || hand.pose === "OPEN_PALM" ? body.armSpan : null;
    // A fast single palm can briefly produce two overlapping detections.
    // Give an intentional closed pair time to settle before resetting a dial.
    const overlap = hands.length > 1 && span === 0 && palmHistory.length > 0 &&
      now - palmHistory.at(-1).t < 145;
    if (canSpread && span != null && pendingNavIdx == null && !overlap) {
      updateSpan(span, actId, now);
      return;
    }
    if (hands.length > 1 || now - lastSpanMs < 230) {
      hideCursor();
      clearPalm(overlap);
      haltSmoothScroll();
      if (overlap) return;
      indicate("双手入画", canSpread ? "spread" : null, canSpread ? "双掌摊开并保持同高" : "只留一只手可翻章或滚动");
      return;
    }
    if (!hand) {
      hideCursor();
      clearPalm(true);
      haltSmoothScroll();
      if (body.presence) indicate("已识别体态", parallaxChapter ? "parallax" : null, "抬起一只手掌 · 在中区挥手翻章");
      else indicate("待机", null, "请抬手 · 让整个手掌进入画面", false);
      return;
    }

    if (victory) {
      hideCursor();
      clearPalm();
      haltSmoothScroll();
      if (changeView) {
        hooks.toggleTrainWireframe?.();
        telemetry.victoryCount++;
        const mode = document.querySelector("[data-train-mode].active")?.textContent || "复兴号视图";
        setCommand("已切换 · " + mode, 1000);
        guide.showToast("victory", "已切换 · " + mode, "放下手再比 V 可切回", 1450);
        sonifier.playHubLock(13);
      }
      indicate("比 V", "victory", victoryHold.latched ? "松手后再比 V 可切回" : "保持 V · 即将切换视图");
      return;
    }
    if (hand.pose === "POINT" || hand.pose === "PINCH") {
      clearPalm();
      haltSmoothScroll();
      indicate(hand.pose === "POINT" ? "食指瞄准" : "捏合", "pinch");
      updateAirCursor(hand.indexTip[0], hand.indexTip[1], hand.pose === "PINCH", now);
      return;
    }
    hideCursor();
    if (hand.pose === "OPEN_PALM") lastOpenPalmMs = now;
    if (hand.pose === "OPEN_PALM" || (hand.pose === "NEUTRAL" && now - lastOpenPalmMs < 160)) {
      updatePalm(hand, actId, now);
    } else {
      clearPalm();
      indicate("识别中", null, "摊开手掌翻章 · 伸出食指瞄准");
    }
  }

  function fetchCachedAsset(url, expectedType, onByteProgress = null) {
    const absUrl = new URL(url, window.location.href).href;
    const existing = inflightFetches.get(absUrl);
    if (existing) {
      if (onByteProgress) {
        existing.listeners.push(onByteProgress);
        if (existing.lastLoaded > 0 || existing.lastTotal > 0) {
          onByteProgress(existing.lastLoaded, existing.lastTotal, false);
        }
      }
      return existing.promise;
    }

    const entry = {
      listeners: onByteProgress ? [onByteProgress] : [],
      lastLoaded: 0,
      lastTotal: 0,
      promise: null,
    };
    const notify = (loaded, total, fromCache) => {
      entry.lastLoaded = loaded;
      entry.lastTotal = total;
      for (const fn of entry.listeners) {
        try {
          fn(loaded, total, fromCache);
        } catch {}
      }
    };

    entry.promise = (async () => {
      let cache = null;
      try {
        if (typeof window !== "undefined" && "caches" in window && window.caches) {
          cache = await window.caches.open(MEDIAPIPE_CACHE_NAME);
          const hit = await cache.match(absUrl);
          if (hit) {
            const buf = await hit.arrayBuffer();
            notify(buf.byteLength, buf.byteLength, true);
            return { buffer: buf, fromCache: true };
          }
        }
      } catch {}

      const res = await fetch(absUrl);
      if (!res.ok) {
        throw new Error(`Model asset HTTP ${res.status}: ${url}`);
      }
      const headerTotal = Number(res.headers.get("content-length")) || 0;
      let mergedBytes = null;

      if (res.body && typeof res.body.getReader === "function") {
        const reader = res.body.getReader();
        const chunks = [];
        let loaded = 0;
        let lastEmitMs = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength) {
            chunks.push(value);
            loaded += value.byteLength;
            const now = performance.now();
            if (now - lastEmitMs >= 65 || (headerTotal > 0 && loaded >= headerTotal)) {
              lastEmitMs = now;
              notify(loaded, headerTotal || loaded, false);
            }
          }
        }
        mergedBytes = new Uint8Array(loaded);
        let offset = 0;
        for (const chunk of chunks) {
          mergedBytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
        notify(loaded, headerTotal || loaded, false);
      } else {
        const buf = await res.arrayBuffer();
        mergedBytes = new Uint8Array(buf);
        notify(mergedBytes.byteLength, mergedBytes.byteLength, false);
      }

      // Persist in browser Cache Storage BEFORE returning buffer so repeat visits load in < 1s
      if (cache && mergedBytes) {
        try {
          await cache.put(
            absUrl,
            new Response(mergedBytes.slice(0), {
              headers: {
                "Content-Type": expectedType,
                "Content-Length": String(mergedBytes.byteLength),
              },
            })
          );
        } catch {}
      }
      return { buffer: mergedBytes.buffer, fromCache: false };
    })().finally(() => {
      inflightFetches.delete(absUrl);
    });

    inflightFetches.set(absUrl, entry);
    return entry.promise;
  }

  async function createTaskWithGpuTimeout(Factory, runtimeFileset, baseFileset, modelBuffer, opts, gpuTimeoutMs = 6000) {
    const buildOptions = (delegate) => ({
      ...opts,
      baseOptions: {
        // MediaPipe forbids setting both modelAssetPath and modelAssetBuffer simultaneously
        modelAssetBuffer: new Uint8Array(modelBuffer.slice(0)),
        delegate,
      },
    });

    const attempt = async (fileset, delegate, timeoutMs = 0) => {
      const taskPromise = Factory.createFromOptions(fileset, buildOptions(delegate));
      if (!timeoutMs) return taskPromise;
      taskPromise.catch(() => {});
      let timer = 0;
      try {
        return await Promise.race([
          taskPromise,
          new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(new Error(`MediaPipe ${delegate} timeout (${timeoutMs}ms)`)),
              timeoutMs
            );
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    };

    // Permit an explicit local CPU fallback on exhibition machines with slow software WebGL.
    if (params.get("visionDelegate") !== "cpu") {
      try {
        return await attempt(runtimeFileset, "GPU", gpuTimeoutMs);
      } catch { /* Retry with the CPU delegate below. */ }
    }
    try {
      return await attempt(runtimeFileset, "CPU", 0);
    } catch {
      return await attempt(baseFileset, "CPU", 0);
    }
  }

  async function ensureHandModelLoaded(onProgress = null) {
    if (handLandmarker) {
      onProgress?.("端侧手势引擎就绪", 1);
      return { fromCache: true };
    }
    if (onProgress) handProgressListeners.push(onProgress);
    if (handLoadPromise) return handLoadPromise;

    const emitProgress = (text, frac) => {
      for (const fn of handProgressListeners) {
        try {
          fn(text, frac);
        } catch {}
      }
    };

    handLoadPromise = (async () => {
      emitProgress("正在初始化离线 WASM 引擎…", 0.05);
      if (!cachedVisionMod) {
        cachedVisionMod = await import(MEDIAPIPE_BUNDLE_URL);
      }
      const { FilesetResolver, HandLandmarker } = cachedVisionMod;
      if (!cachedBaseFileset) {
        cachedBaseFileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_DIR);
      }

      const wasmProg = { loaded: 0, total: DEFAULT_WASM_BYTES, fromCache: false };
      const handProg = { loaded: 0, total: DEFAULT_HAND_BYTES, fromCache: false };

      const emitCombined = () => {
        if (wasmProg.fromCache && handProg.fromCache) {
          emitProgress("本地缓存极速载入中…", 0.88);
          return;
        }
        const loadedSum = wasmProg.loaded + handProg.loaded;
        const totalSum = Math.max(loadedSum, wasmProg.total + handProg.total, 1);
        const ratio = clamp(loadedSum / totalSum, 0, 1);
        const mbLoaded = (loadedSum / 1048576).toFixed(1);
        const mbTotal = (totalSum / 1048576).toFixed(1);
        const pct = Math.round(ratio * 100);
        emitProgress(`载入端侧手势引擎 ${mbLoaded} / ${mbTotal} MB · ${pct}%`, 0.08 + ratio * 0.78);
      };

      const [wasmRes, handRes] = await Promise.all([
        fetchCachedAsset(cachedBaseFileset.wasmBinaryPath, "application/wasm", (l, t, fc) => {
          wasmProg.loaded = l;
          if (t > 0) wasmProg.total = t;
          wasmProg.fromCache = fc;
          emitCombined();
        }),
        fetchCachedAsset(HAND_MODEL_URL, "application/octet-stream", (l, t, fc) => {
          handProg.loaded = l;
          if (t > 0) handProg.total = t;
          handProg.fromCache = fc;
          emitCombined();
        }),
      ]);

      if (!cachedRuntimeFileset) {
        if (cachedWasmBlobUrl) URL.revokeObjectURL(cachedWasmBlobUrl);
        cachedWasmBlobUrl = URL.createObjectURL(
          new Blob([wasmRes.buffer], { type: "application/wasm" })
        );
        cachedRuntimeFileset = {
          ...cachedBaseFileset,
          wasmBinaryPath: cachedWasmBlobUrl,
        };
      }

      lastBootFromCache = Boolean(wasmRes.fromCache && handRes.fromCache);
      emitProgress(
        lastBootFromCache ? "本地缓存极速启动手势推理…" : "正在编译 21 点手势推理引擎…",
        0.91
      );

      handLandmarker = await createTaskWithGpuTimeout(
        HandLandmarker,
        cachedRuntimeFileset,
        cachedBaseFileset,
        handRes.buffer,
        {
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: 0.62,
          minHandPresenceConfidence: 0.58,
          minTrackingConfidence: 0.58,
        },
        6000
      );

      emitProgress("21 点手势引擎就绪", 1);
      return { fromCache: lastBootFromCache };
    })()
      .catch((err) => {
        handLoadPromise = null;
        throw err;
      })
      .finally(() => {
        handProgressListeners = [];
      });

    return handLoadPromise;
  }

  function loadPoseInBackground(delayMs = 450) {
    if (poseLandmarker) return Promise.resolve(poseLandmarker);
    if (poseLoadPromise) return poseLoadPromise;

    poseLoadPromise = (async () => {
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
      if (!active && !loading) return null;
      if (!cachedVisionMod || !cachedBaseFileset || !cachedRuntimeFileset) {
        if (handLoadPromise) await handLoadPromise;
      }
      if (!cachedVisionMod || !cachedBaseFileset || !cachedRuntimeFileset) return null;

      const { PoseLandmarker } = cachedVisionMod;
      const poseRes = await fetchCachedAsset(POSE_MODEL_URL, "application/octet-stream");
      if (!active && !loading) return null;

      poseLandmarker = await createTaskWithGpuTimeout(
        PoseLandmarker,
        cachedRuntimeFileset,
        cachedBaseFileset,
        poseRes.buffer,
        {
          runningMode: "VIDEO",
          numPoses: 2,
          minPoseDetectionConfidence: 0.55,
          minPosePresenceConfidence: 0.55,
          minTrackingConfidence: 0.55,
        },
        6000
      );
      return poseLandmarker;
    })().catch(() => null).finally(() => {
      poseLoadPromise = null;
    });

    return poseLoadPromise;
  }

  function prewarmHandAssets() {
    if (prewarmStarted || handLandmarker || active || loading) return;
    prewarmStarted = true;
    (async () => {
      try {
        if (!cachedVisionMod) {
          cachedVisionMod = await import(MEDIAPIPE_BUNDLE_URL);
        }
        if (!cachedBaseFileset) {
          cachedBaseFileset = await cachedVisionMod.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_DIR);
        }
        await Promise.all([
          fetchCachedAsset(cachedBaseFileset.wasmBinaryPath, "application/wasm"),
          fetchCachedAsset(HAND_MODEL_URL, "application/octet-stream"),
        ]);
      } catch {
        prewarmStarted = false;
      }
    })();
  }

  function visionLoop(nowMs) {
    if (!active || pausedByButton || demoMode) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(visionLoop);

    if (lastSampleMs && nowMs - lastSampleMs > 320) {
      // A stalled camera may repeat currentTime indefinitely. Never replay its last command.
      lastSampleMs = 0;
      lastPoseFrame = null;
      telemetry.trackingGaps++;
      if (lastPresence) hooks.onVisitorPresence?.(false);
      lastPresence = false;
      interruptTracking();
      indicate(locked ? "已暂停" : "等待画面", null, "画面中断 · 已停止手势操作", false);
      drawSkeletonOverlay([], null);
    }

    // 60/120fps display-synced momentum scroll (decoupled from 24-30fps webcam frames)
    // Uses behavior: "instant" to override CSS html { scroll-behavior: smooth } and eliminate jitter!
    const rafDt = lastRafMs > 0 ? clamp((nowMs - lastRafMs) / 1000, 0.004, 0.05) : 0.016;
    lastRafMs = nowMs;
    if (!demoMode && !locked) {
      scrollVelCurrent = stepSmoothScrollVelocity(scrollVelCurrent, scrollVelTarget, rafDt);
      if (Math.abs(scrollVelCurrent) >= 6) {
        scrollSubPx += scrollVelCurrent * rafDt;
        const wholePx = Math.trunc(scrollSubPx);
        if (wholePx !== 0) {
          scrollSubPx -= wholePx;
          const prevY = window.scrollY || 0;
          window.scrollBy({ top: wholePx, behavior: "instant" });
          const nextY = window.scrollY || 0;
          const actualDelta = nextY - prevY;
          if (scrollVelTarget !== 0 && actualDelta !== 0 && Math.sign(actualDelta) !== Math.sign(scrollVelTarget)) {
            telemetry.scrollReversalsInHold++;
          }
        }
      } else {
        scrollSubPx = 0;
      }
    } else if (locked) {
      haltSmoothScroll();
    }

    if (!handLandmarker) return;

    let mediaSource = null;
    if (inputMode === "fixture") {
      if (!fixtureCanvas || nowMs - lastFixtureInferMs < 33) return;
      lastFixtureInferMs = nowMs;
      renderFixtureFrame(nowMs);
      mediaSource = fixtureCanvas;
    } else {
      if (!videoEl || videoEl.readyState < 2) return;
      if (videoEl.currentTime === lastVideoTime) return;
      lastVideoTime = videoEl.currentTime;
      mediaSource = videoEl;
    }
    frameCount++;
    lastSampleMs = nowMs;
    telemetry.framesProcessed++;

    let hands = [];
    try {
      const hRes = handLandmarker.detectForVideo(mediaSource, nowMs);
      hands = hRes?.landmarks || [];
      detectionErrors = 0;
    } catch {
      lastPoseFrame = null;
      if (++detectionErrors >= 5) {
        stop();
        showPicker("手势引擎暂时不可用，可重试或免摄像头试演");
        return;
      }
    }
    if (hands.length > 0) telemetry.handDetectedFrames++;

    // Run lightweight pose inference every 2nd frame to preserve 60fps main-thread budget
    if (poseLandmarker && inputMode !== "fixture" && frameCount % 2 === 0) {
      try {
        const pRes = poseLandmarker.detectForVideo(mediaSource, nowMs);
        lastPoseFrame = selectPrimaryPose(pRes?.landmarks || []);
      } catch {
        lastPoseFrame = null;
      }
    } else if (inputMode === "fixture") {
      lastPoseFrame = null;
    }
    if (lastPoseFrame) telemetry.poseDetectedFrames++;

    processDetections(hands, lastPoseFrame, nowMs);
    drawSkeletonOverlay(hands, lastPoseFrame, canvasFeedback);
    syncTelemetryDom(nowMs);
  }

  async function start() {
    if (!supportsWebGL) return showPicker();
    if (demoMode) stop();
    if (active || loading) return;
    loading = true;
    demoMode = false;
    inputMode = "camera";
    const requestId = ++sessionId;
    const t0 = performance.now();
    telemetry = createEmptyTelemetry();
    telemetry.inputMode = "camera";
    telemetry.source = "webcam";
    telemetry.minScrollY = Math.round(window.scrollY || 0);
    telemetry.maxScrollY = telemetry.minScrollY;
    showPanel();
    setInputOptions(false, false);
    guide.setLivePose("初始化…", false);
    setCommand("请允许使用摄像头 · 可随时关闭");
    setStatus("正在并行请求摄像头与端侧手势引擎…");
    guide.setLoadingStep("请求摄像头并载入端侧手势引擎…", 0.04);

    // Launch hand model download/cache hydration in parallel with camera permission prompt
    const modelPromise = ensureHandModelLoaded((stepText, frac) => {
      if (!loading || requestId !== sessionId) return;
      setStatus(stepText);
      guide.setLoadingStep(stepText, frac);
    });
    modelPromise.catch(() => {});

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("当前浏览器环境不支持摄像头接口");
      }
      const camPromise = (async () => {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: "user" },
          audio: false,
        });
        if (!loading || requestId !== sessionId) {
          s.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = s;
        for (const track of s.getVideoTracks()) {
          track.addEventListener("ended", () => {
            if (stream !== s || requestId !== sessionId) return;
            stop();
            showPicker("摄像头已断开 · 可重试或免摄像头试演");
          }, { once: true });
        }
        if (videoEl) {
          videoEl.removeAttribute("src");
          videoEl.srcObject = stream;
          await videoEl.play();
        }
      })();

      const [, modelRes] = await Promise.all([camPromise, modelPromise]);
      if (!loading || requestId !== sessionId) return;
      active = true;
      loading = false;
      visionReadyMs = performance.now();
      telemetry.bootTimeMs = Math.round(visionReadyMs - t0);
      telemetry.fromCache = Boolean(modelRes?.fromCache);
      guide.setLoadingStep(null);
      setInputOptions(false, false);
      setStatus("EDGE AI · 本地推理零上传");
      setCommand("手掌放在中区 · 左挥进入下一章");
      guide.setChapter(getActiveSectionId());
      guide.showToast(
        "swipe",
        "体感已就绪 · 试试左右挥手翻页",
        "手掌放在中区，向左前进，向右返回。握拳 1.3 秒暂停",
        4800,
        true
      );
      syncTelemetryDom(performance.now(), true);
      rafId = requestAnimationFrame(visionLoop);
      // Stage 2: silently hydrate 33-point upper-body PoseLandmarker Lite in background
      loadPoseInBackground(450);
    } catch (err) {
      if (requestId !== sessionId) return;
      const message = err?.name === "NotAllowedError" ? "未授权摄像头 · 仍可试演"
        : err?.name === "NotReadableError" ? "摄像头被占用 · 稍后可重试"
        : "摄像头或识别引擎不可用 · 仍可试演";
      stop();
      showPicker(message);
    }
  }

  /**
   * Opt-in Real Video Replay QA Mode (?visionVideo=./tests/fixtures/gestures/hand_wave_real.webm).
   * Feeds genuine video frames straight through production MediaPipe HandLandmarker + PoseLandmarker.
   */
  async function startWithVideoUrl(url) {
    if (!url || (!url.startsWith("./") && !url.startsWith("/"))) {
      throw new Error("Only local relative video URLs (./ or /) are allowed for QA replay");
    }
    if (active || loading) stop();
    loading = true;
    demoMode = false;
    inputMode = "video";
    const requestId = ++sessionId;
    const t0 = performance.now();
    telemetry = createEmptyTelemetry();
    telemetry.inputMode = "video";
    telemetry.source = url;
    telemetry.minScrollY = Math.round(window.scrollY || 0);
    telemetry.maxScrollY = telemetry.minScrollY;

    pipEl.hidden = false;
    viewMode = "contour";
    pipEl.classList.add("show-contour");
    if (modeBtn) modeBtn.textContent = "纯骨骼";
    toggleBtn.classList.add("active");
    toggleBtn.setAttribute("aria-pressed", "true");
    setInputOptions(false, false);
    guide.setChapter(getActiveSectionId());
    guide.setLivePose("视频回放…", false);
    guide.setLoadingStep("并行载入测试视频与端侧手势引擎…", 0.05);
    setStatus(`QA VIDEO // ${url.split("/").pop()}`);

    const modelPromise = ensureHandModelLoaded((stepText, frac) => {
      if (!loading || requestId !== sessionId) return;
      guide.setLoadingStep(stepText, frac);
    });
    modelPromise.catch(() => {});

    try {
      if (!videoEl) throw new Error("Missing video element");
      const videoLoadPromise = (async () => {
        videoEl.srcObject = null;
        videoEl.muted = true;
        videoEl.loop = true;
        videoEl.playsInline = true;
        videoEl.crossOrigin = "anonymous";
        videoEl.src = url;
        await new Promise((resolve, reject) => {
          const onReady = () => { cleanup(); resolve(); };
          const onErr = () => { cleanup(); reject(new Error(`Video load failed: ${url}`)); };
          const cleanup = () => {
            videoEl.removeEventListener("loadeddata", onReady);
            videoEl.removeEventListener("error", onErr);
          };
          if (videoEl.readyState >= 2) { resolve(); return; }
          videoEl.addEventListener("loadeddata", onReady, { once: true });
          videoEl.addEventListener("error", onErr, { once: true });
        });
        if (requestId === sessionId) await videoEl.play();
      })();

      const [, modelRes] = await Promise.all([videoLoadPromise, modelPromise]);
      if (!loading || requestId !== sessionId) return;
      active = true;
      loading = false;
      lastVideoTime = -1;
      visionReadyMs = performance.now();
      telemetry.bootTimeMs = Math.round(visionReadyMs - t0);
      telemetry.fromCache = Boolean(modelRes?.fromCache);
      guide.setLoadingStep(null);
      setInputOptions(false, false);
      setStatus(`QA VIDEO // ${url.split("/").pop()}`);
      setCommand("REPLAY ACTIVE · 真实视频端侧推理中");
      syncTelemetryDom(performance.now(), true);
      rafId = requestAnimationFrame(visionLoop);
      // Hydrate PoseLandmarker immediately in background for real-video body telemetry
      loadPoseInBackground(0);
    } catch (err) {
      if (requestId !== sessionId) return;
      stop();
      showPicker(`视频回放失败 · ${err.message}`);
      setCommand("VIDEO REPLAY ERROR");
    }
  }

  /**
   * Opt-in Ground-Truth Real-Photo Trajectory QA Mode (?visionFixture=scroll_down_up|multi_swipe|victory_wireframe|fist_lock).
   * Composites real Google MediaPipe human hand photos along deterministic trajectories and feeds them into real HandLandmarker.
   */
  async function startWithFixture(scenarioName = "scroll_down_up") {
    if (active || loading) stop();
    loading = true;
    demoMode = false;
    inputMode = "fixture";
    fixtureScenario = scenarioName;
    const requestId = ++sessionId;
    const t0 = performance.now();
    telemetry = createEmptyTelemetry();
    telemetry.inputMode = "fixture";
    telemetry.source = scenarioName;
    telemetry.minScrollY = Math.round(window.scrollY || 0);
    telemetry.maxScrollY = telemetry.minScrollY;

    pipEl.hidden = false;
    viewMode = "contour";
    pipEl.classList.add("show-contour");
    if (modeBtn) modeBtn.textContent = "纯骨骼";
    toggleBtn.classList.add("active");
    toggleBtn.setAttribute("aria-pressed", "true");
    setInputOptions(false, false);
    guide.setChapter(getActiveSectionId());
    guide.setLivePose("素材轨迹…", false);
    guide.setLoadingStep("并行载入人手素材与端侧手势引擎…", 0.05);
    setStatus(`QA FIXTURE // ${scenarioName}`);

    const modelPromise = ensureHandModelLoaded((stepText, frac) => {
      if (!loading || requestId !== sessionId) return;
      guide.setLoadingStep(stepText, frac);
    });
    modelPromise.catch(() => {});

    try {
      const base = "./tests/fixtures/gestures";
      const imgsPromise = Promise.all([
        loadFixtureImage(`${base}/open_palm.jpg`),
        loadFixtureImage(`${base}/fist.jpg`),
        loadFixtureImage(`${base}/victory.jpg`),
      ]);
      const [[openPalm, fist, victory], modelRes] = await Promise.all([imgsPromise, modelPromise]);
      if (!loading || requestId !== sessionId) return;
      fixtureImgs = { openPalm, fist, victory };
      if (!fixtureCanvas) {
        fixtureCanvas = document.createElement("canvas");
        fixtureCanvas.width = 640;
        fixtureCanvas.height = 360;
        fixtureCtx = fixtureCanvas.getContext("2d");
      }
      active = true;
      loading = false;
      fixtureStartMs = performance.now();
      lastFixtureInferMs = 0;
      visionReadyMs = fixtureStartMs;
      telemetry.bootTimeMs = Math.round(visionReadyMs - t0);
      telemetry.fromCache = Boolean(modelRes?.fromCache);
      guide.setLoadingStep(null);
      setInputOptions(false, false);
      setStatus(`QA FIXTURE // ${scenarioName}`);
      setCommand(`FIXTURE ACTIVE · ${scenarioName}`);
      syncTelemetryDom(performance.now(), true);
      rafId = requestAnimationFrame(visionLoop);
    } catch (err) {
      if (requestId !== sessionId) return;
      stop();
      showPicker(`素材回放失败 · ${err.message}`);
      setCommand("FIXTURE ERROR");
    }
  }

  function setInputOptions(allowEnable, allowDemo) {
    if (enableBtn) enableBtn.hidden = !allowEnable || !supportsWebGL;
    if (demoBtn) demoBtn.hidden = !allowDemo;
    if (modeBtn) modeBtn.hidden = allowEnable || allowDemo;
    pipEl.classList.toggle("no-video", allowEnable || allowDemo);
    if (pauseBtn) pauseBtn.hidden = allowEnable || allowDemo || loading;
  }

  function showPanel() {
    pipEl.hidden = false;
    guide.setChapter(getActiveSectionId());
    toggleBtn.classList.add("active");
    toggleBtn.setAttribute("aria-pressed", "true");
  }

  function showPicker(message = "仅本机识别 · 影像不上传 · 不用麦克风") {
    showPanel();
    setInputOptions(true, true);
    guide.setLivePose("未启用", false);
    setCommand(supportsWebGL ? "选择体感方式 · 也可直接点动作试演" : "点动作试演 · 无需摄像头");
    setStatus(supportsWebGL ? message : "当前环境未启用 WebGL · 支持动作试演");
    pipEl.scrollTop = 0;
    demoBtn?.focus({ preventScroll: true });
  }

  function startDemoPreview() {
    if (active || loading) stop();
    showPanel();
    demoMode = true;
    active = true;
    inputMode = "demo";
    telemetry = createEmptyTelemetry();
    telemetry.inputMode = "demo";
    setInputOptions(true, false);
    guide.setLivePose("试演中", true);
    setStatus("免摄像头试演 · 未采集影像");
    setCommand("点动作试演 · 图鉴查看全部 9 种动作");
    pipEl.classList.add("demo-mode");
    if (document.activeElement === demoBtn || document.activeElement === document.body) {
      pipEl.querySelector("[data-coach-id]")?.focus({ preventScroll: true });
    }
    syncTelemetryDom(performance.now(), true);
  }

  function stop() {
    sessionId++;
    active = false;
    demoMode = false;
    loading = false;
    locked = pausedByButton = false;
    pipEl.classList.remove("manual-pause", "demo-mode", "no-video");
    if (pauseBtn) {
      pauseBtn.hidden = true;
      pauseBtn.textContent = "暂停";
      pauseBtn.title = "暂停手势识别，摄像头保持连接";
    }
    interruptTracking();
    fistHold.reset();
    unlockHold.reset();
    victoryHold.reset();
    lastSwipeDir = 0;
    pendingNavIdx = null;
    pendingNavUntilMs = 0;
    lastSwipeMs = lastPinchClickMs = -Infinity;
    manualPointers.clear();
    manualUntilMs = lastRafMs = lastSampleMs = cmdHoldUntil = 0;
    lastGestureChapter = "";
    lastVideoTime = -1;
    frameCount = detectionErrors = 0;
    lastPoseFrame = null;
    if (lastPresence) hooks.onVisitorPresence?.(false);
    lastPresence = false;
    hooks.setTrainVisionExplode?.(null);
    cancelAnimationFrame(rafId);
    cancelAnimationFrame(scrollSyncRaf);
    rafId = scrollSyncRaf = 0;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (videoEl) {
      videoEl.pause();
      videoEl.srcObject = null;
      videoEl.removeAttribute("src");
    }
    inputMode = "camera";
    fixtureScenario = null;
    viewMode = "skeleton";
    pipEl.classList.remove("show-contour");
    if (modeBtn) modeBtn.textContent = "轮廓";
    clearTimeout(flashTimer);
    edgeFlashEl?.classList.remove("flash-next", "flash-prev");
    sctx.clearRect(0, 0, skelCanvas.width, skelCanvas.height);
    pipEl.hidden = true;
    delete document.documentElement.dataset.visionTelemetry;
    guide.reset();
    toggleBtn.classList.remove("active");
    toggleBtn.setAttribute("aria-pressed", "false");
  }

  function dismiss() {
    const focus = pipEl.contains(document.activeElement);
    stop();
    if (focus) returnFocus?.focus({ preventScroll: true });
    returnFocus = null;
  }

  enableBtn?.addEventListener("pointerenter", prewarmHandAssets, { once: true, passive: true });
  enableBtn?.addEventListener("click", start);
  toggleBtn.addEventListener("click", () => {
    if (active || !pipEl.hidden) dismiss();
    else {
      returnFocus = toggleBtn.getClientRects().length ? toggleBtn : document.getElementById("btnChapterMenu");
      showPicker();
    }
  });

  closeBtn?.addEventListener("click", dismiss);
  pauseBtn?.addEventListener("click", pauseByButton);

  if (modeBtn) {
    modeBtn.addEventListener("click", () => {
      viewMode = viewMode === "skeleton" ? "contour" : "skeleton";
      pipEl.classList.toggle("show-contour", viewMode === "contour");
      modeBtn.textContent = viewMode === "skeleton" ? "轮廓" : "纯骨骼";
    });
  }

  if (demoBtn) {
    demoBtn.addEventListener("click", startDemoPreview);
  }

  const api = {
    start,
    stop,
    startDemoPreview,
    startWithVideoUrl,
    startWithFixture,
    stepChapter,
    getTelemetry: () => ({ ...telemetry, scrollY: Math.round(window.scrollY || 0), currentChapter: getActiveSectionId() }),
    isActive: () => active,
  };

  // Expose opt-in QA telemetry & replay controller for automated test harnesses
  window.__CRH_VISION__ = api;

  // Auto-enable when opened in gallery kiosk URL (?vision=1) or QA replay URLs (?visionVideo= / ?visionFixture=)
  const params = new URLSearchParams(window.location.search);
  const qVideo = params.get("visionVideo");
  const qFixture = params.get("visionFixture");
  if (qVideo) {
    setTimeout(() => startWithVideoUrl(qVideo), 650);
  } else if (qFixture) {
    setTimeout(() => startWithFixture(qFixture), 650);
  } else if (params.get("vision") === "1") {
    setTimeout(() => start(), 900);
  }

  return api;
}
