import {
  OneEuroFilter,
  clamp,
  classifyHandPose,
  computeDualHandSpan,
  detectHorizontalSwipe,
  estimateBodyTelemetry,
  evaluateVerticalScrollRate,
  selectPrimaryPose,
  stepSmoothScrollVelocity,
} from "./visionGestureMath.js?v=20261209d";
import { sonifier } from "./sonification.js?v=20261209d";
import { CHAPTER_GUIDES, initVisionGuide } from "./visionGuide.js?v=20261209d";

const FIST_HOLD_MS = 1300;
const STARTUP_LOCK_GRACE_MS = 2200;
const PALM_UNLOCK_MS = 650;

const NAV_STOPS = [
  "hero",
  "manifesto",
  "train",
  "evolution",
  "zhongyuan",
  "livingCircle",
  "frontiers",
  "engineering",
  "cadence",
  "reachability",
  "analytics",
  "ledger",
];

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
export function initVisionControl(hooks = {}) {
  const toggleBtn = document.getElementById("btnVisionToggle");
  const pipEl = document.getElementById("visionHudPip");
  const videoEl = document.getElementById("visionVideo");
  const skelCanvas = document.getElementById("visionSkeletonCanvas");
  const cmdEl = document.getElementById("visionCmdBadge");
  const statusEl = document.getElementById("visionStatusText");
  const modeBtn = document.getElementById("btnVisionViewMode");
  const demoBtn = document.getElementById("btnVisionDemo");
  const closeBtn = document.getElementById("btnVisionClose");
  const cursorEl = document.getElementById("visionAirCursor");
  const edgeFlashEl = document.getElementById("visionEdgeFlash");

  if (!toggleBtn || !pipEl || !skelCanvas) return null;

  const sctx = skelCanvas.getContext("2d");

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

  let prevPalmX = null;
  let prevPalmY = null;
  let prevPalmTs = 0;
  let palmHistory = [];
  let lastOpenPalmMs = 0;
  let lastSwipeMs = 0;
  let lastSwipeDir = 0;
  let pendingNavIdx = null;
  let pendingNavUntilMs = 0;
  let lastVictoryMs = 0;
  let lastPinchClickMs = 0;
  let prevPinched = false;
  let fistStartMs = 0;
  let locked = false;
  let prevDialAngle = null;
  let lastScrubYear = -1;
  let lastPresence = false;
  let lastPoseFrame = null;
  let flashTimer = null;
  let cmdHoldUntil = 0;
  let scrollSyncRaf = 0;
  let visionReadyMs = 0;
  let palmUnlockStartMs = 0;
  let hoveredEl = null;
  let scrollVelTarget = 0;
  let scrollVelCurrent = 0;
  let scrollSubPx = 0;
  let lastRafMs = 0;
  let inputMode = "camera"; // "camera" | "video" | "fixture" | "demo"
  let activeSource = "";
  let fixtureScenario = null;
  let fixtureStartMs = 0;
  let fixtureCanvas = null;
  let fixtureCtx = null;
  let fixtureImgs = {};
  let lastFixtureInferMs = 0;
  let lastTelemetrySyncMs = 0;
  let lastMonitoredScrollY = 0;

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
      drawCropped(fixtureImgs.victory, 0, 1, 0.50, 0.50, 210);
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

  window.addEventListener("wheel", () => {
    pendingNavIdx = null;
    haltSmoothScroll();
  }, { passive: true });
  window.addEventListener("pointerdown", (e) => {
    if (!pipEl.contains(e.target)) {
      pendingNavIdx = null;
      haltSmoothScroll();
    }
  }, { passive: true });

  function clearAirHover() {
    if (hoveredEl) {
      hoveredEl.classList.remove("vision-air-hover");
      hoveredEl = null;
    }
  }

  function unlockManual() {
    if (!locked) return;
    locked = false;
    telemetry.unlockCount++;
    fistStartMs = 0;
    palmUnlockStartMs = 0;
    guide.setLocked(false);
    setCommand("UNLOCKED // 恢复体感操控", 1100);
    guide.showToast("swipe", "已恢复体感操控", "可继续挥手翻页或互动", 1500);
    sonifier.playHubLock(10);
  }

  function handleTryGesture(gestureId) {
    const actId = getActiveSectionId();
    if (gestureId === "swipe") {
      stepChapter(1);
    } else if (gestureId === "scroll") {
      window.scrollBy({ top: Math.round(window.innerHeight * 0.65), behavior: "smooth" });
      guide.showToast("scroll", "已试演 · 张掌缓移滚卷", "对着镜头张掌上下缓移即可控制滚动", 1600);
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
        hooks.setLivingVisionHour?.(3.2);
        guide.showToast("spread", "已试演 · 生活圈时间推进", "双掌/双臂张合可实时推演 07:00→11:00", 1800);
      } else {
        hooks.scrollToSection?.("train", 0.56);
        guide.showToast("spread", "已定位至复兴号章节", "在此幕张开双掌即可拆解 7 大工程子系统", 1800);
      }
    } else if (gestureId === "dial") {
      if (actId !== "reachability") hooks.scrollToSection?.("reachability", 0);
      hooks.rotateWheelBy?.(0.55);
      guide.showToast("dial", "已试演 · 旋转 32 枢纽星轮", "对着镜头顺逆转动手腕即可隔空拨盘", 1800);
    } else if (gestureId === "scrub") {
      hooks.stepEvolutionBy?.(3);
      guide.showToast("scrub", "已试演 · 推演演化年份", "在此幕张开单掌左右平移即可定位年份", 1800);
    } else if (gestureId === "fist") {
      locked = !locked;
      guide.setLocked(locked);
      guide.showToast(
        locked ? "fist" : "swipe",
        locked ? "画面已定格锁定" : "已恢复体感操控",
        locked ? "张开五指保持 0.6 秒或点「解锁」恢复" : "可继续挥手翻页或隔空互动",
        1800
      );
    } else {
      guide.openAtlas();
    }
  }

  const guide = initVisionGuide({
    onUnlock: unlockManual,
    onTryGesture: handleTryGesture,
  });

  function syncChapterGuide() {
    if (!active && pipEl.hidden) return;
    guide.setChapter(getActiveSectionId());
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
    if (cmdEl) cmdEl.textContent = text;
  }

  function triggerEdgeFlash(dir) {
    if (!edgeFlashEl) return;
    edgeFlashEl.classList.remove("flash-next", "flash-prev");
    void edgeFlashEl.offsetWidth;
    edgeFlashEl.classList.add(dir > 0 ? "flash-next" : "flash-prev");
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      edgeFlashEl.classList.remove("flash-next", "flash-prev");
    }, 420);
  }

  function getActiveSectionId() {
    const vh = window.innerHeight || 900;
    const threshold = vh * 0.42;
    let best = "hero";
    for (const id of NAV_STOPS) {
      const el = document.getElementById(id);
      if (el && el.getBoundingClientRect().top <= threshold) {
        best = id;
      }
    }
    return best;
  }

  function stepChapter(dir) {
    haltSmoothScroll();
    const now = performance.now();
    const baseIdx =
      pendingNavIdx != null && now < pendingNavUntilMs
        ? pendingNavIdx
        : Math.max(0, NAV_STOPS.indexOf(getActiveSectionId()));
    const nextIdx = clamp(baseIdx + dir, 0, NAV_STOPS.length - 1);
    pendingNavIdx = nextIdx;
    pendingNavUntilMs = now + 1800;

    const targetId = NAV_STOPS[nextIdx];
    const targetLabel = CHAPTER_GUIDES[targetId]?.label || targetId.toUpperCase();
    hooks.scrollToSection?.(targetId, 0);
    triggerEdgeFlash(dir);
    guide.setChapter(targetId);
    guide.showToast(
      "swipe",
      dir > 0 ? `下一幕 → ${targetLabel}` : `← 上一幕 ${targetLabel}`,
      "可连续同方向挥手快速翻页",
      1500
    );
    setCommand(dir > 0 ? `SWIPE NEXT → ${targetId.toUpperCase()}` : `← SWIPE PREV ${targetId.toUpperCase()}`, 1100);
    sonifier.playCorridorPulse({ speed: dir > 0 ? 350 : 250, lon: dir > 0 ? 122 : 96, intensity: 0.78 });
  }

  function hideCursor() {
    if (cursorEl) cursorEl.hidden = true;
    clearAirHover();
  }

  function updateAirCursor(normX, normY, isPinch, tSec) {
    if (!cursorEl) return;
    const sx = fCursorX.filter(1 - normX, tSec) * window.innerWidth;
    const sy = fCursorY.filter(normY, tSec) * window.innerHeight;
    cursorEl.hidden = false;
    cursorEl.classList.toggle("pinching", isPinch);
    cursorEl.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0)`;

    // Live interactive target highlight beneath air reticle
    cursorEl.hidden = true;
    const target = document.elementFromPoint(sx, sy);
    cursorEl.hidden = false;
    const interactive = target?.closest?.("button, a, .pill, .hub-btn, [data-open-running]");
    const validTarget = interactive && !pipEl.contains(interactive) ? interactive : null;

    if (validTarget !== hoveredEl) {
      clearAirHover();
      if (validTarget) {
        hoveredEl = validTarget;
        hoveredEl.classList.add("vision-air-hover");
      }
    }

    if (validTarget && !isPinch) {
      const label = (validTarget.textContent || validTarget.getAttribute("aria-label") || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 12);
      if (label) setCommand(`瞄准：${label} · 捏合点击`);
    }

    const now = performance.now();
    if (isPinch && !prevPinched && now - lastPinchClickMs > 550) {
      lastPinchClickMs = now;
      if (validTarget) {
        validTarget.click();
        setCommand("PINCH CLICK ✓", 900);
        guide.showToast("pinch", "隔空捏合点击 ✓", "", 1100);
        sonifier.playHubLock(11);
      }
    }
    prevPinched = isPinch;
  }

  function drawSkeletonOverlay(hands, pose, demoPhase = null, feedback = null) {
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

    // Synthetic holographic skeleton demo preview when camera is unavailable
    if (demoPhase != null) {
      const sway = Math.sin(demoPhase * 1.4) * 16;
      const spread = (Math.sin(demoPhase * 0.9) * 0.5 + 0.5) * 42;
      const cx = w * 0.5 + sway * 0.35;
      const shY = h * 0.42;
      sctx.strokeStyle = "rgba(122, 216, 197, 0.65)";
      sctx.lineWidth = 1.7;
      sctx.beginPath();
      sctx.moveTo(cx - 26, shY);
      sctx.lineTo(cx + 26, shY);
      sctx.moveTo(cx - 26, shY);
      sctx.lineTo(cx - 42 - spread * 0.5, shY + 26);
      sctx.lineTo(cx - 52 - spread, shY + 8);
      sctx.moveTo(cx + 26, shY);
      sctx.lineTo(cx + 42 + spread * 0.5, shY + 26);
      sctx.lineTo(cx + 52 + spread, shY + 8);
      sctx.stroke();

      for (const [px, py] of [
        [cx - 26, shY],
        [cx + 26, shY],
        [cx - 52 - spread, shY + 8],
        [cx + 52 + spread, shY + 8],
      ]) {
        sctx.beginPath();
        sctx.arc(px, py, 3.2, 0, Math.PI * 2);
        sctx.fillStyle = "#F4AE60";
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

  function processDetections(hands, primaryPose, nowMs) {
    const tSec = nowMs / 1000;
    const actId = getActiveSectionId();
    guide.setChapter(actId);
    scrollVelTarget = 0;
    canvasFeedback = {
      fistProgress: 0,
      fistCenter: null,
      swipeProgress: 0,
      scrollZone: "NEUTRAL",
      scrollIntensity: 0,
    };
    const body = estimateBodyTelemetry(primaryPose);

    // 1. Visitor Presence Handoff & Body Parallax
    if (body.presence !== lastPresence) {
      lastPresence = body.presence;
      hooks.onVisitorPresence?.(body.presence);
    }

    if (body.presence && !locked) {
      if (actId === "hero") {
        hooks.setHeroParallax?.(body.parallaxX, 0);
      } else if (actId === "train") {
        hooks.setTrainVisionYaw?.(body.parallaxX * 0.48);
      }
    }

    // 2. Dual-Hand OR Dual-Arm Wingspan Modulation (CR400AF Explode / Living Circle Sweep)
    const dualSpan = computeDualHandSpan(hands);
    const activeSpan = dualSpan != null ? dualSpan : body.armSpan;
    if (activeSpan != null && !locked) {
      const smoothSpan = fSpan.filter(activeSpan, tSec);
      if (actId === "train") {
        hooks.setTrainVisionExplode?.(smoothSpan);
        setCommand(`DUAL-SPAN EXPLODE ${Math.round(smoothSpan * 100)}%`);
        guide.setActiveGesture("spread");
        guide.setLivePose("双臂张合", true);
      } else if (actId === "livingCircle") {
        hooks.setLivingVisionHour?.(smoothSpan * 4.0);
        setCommand(`LIVING CIRCLE ${(7 + smoothSpan * 4).toFixed(1)}H`);
        guide.setActiveGesture("spread");
        guide.setLivePose("双臂推演", true);
      }
    }

    // 3. Single Primary Hand Gesture Machine
    if (!hands || hands.length === 0) {
      hideCursor();
      prevPalmX = null;
      prevPalmY = null;
      palmHistory = [];
      prevDialAngle = null;
      prevPinched = false;
      fistStartMs = 0;
      if (locked) {
        guide.setLivePose("已定格", true);
        guide.setActiveGesture("fist");
        setCommand("LOCKED · 点击解锁或握拳 1 秒");
      } else if (body.presence) {
        guide.setLivePose("身体锁定", true);
        guide.setActiveGesture(actId === "hero" ? "parallax" : null);
        setCommand("BODY LOCKED · 抬起手掌左右挥手翻页");
      } else {
        guide.setLivePose("待机", false);
        guide.setActiveGesture(null);
        setCommand("STANDBY · 抬手面向镜头即可操控");
      }
      return;
    }

    const h0 = classifyHandPose(hands[0]);
    telemetry.lastPose = h0.pose;
    telemetry.poseCounts[h0.pose] = (telemetry.poseCounts[h0.pose] || 0) + 1;

    // Fist Hold >= FIST_HOLD_MS (1.3s, after 2.2s startup grace) -> deliberate toggle lock
    if (h0.pose === "FIST") {
      hideCursor();
      palmUnlockStartMs = 0;
      if (!locked && nowMs - visionReadyMs < STARTUP_LOCK_GRACE_MS) {
        guide.setLivePose("手势预热", true);
        setCommand("体感已就绪 · 抬起手掌挥动翻页");
        return;
      }
      guide.setLivePose(locked ? "握拳解锁中…" : "握拳蓄力…", true);
      guide.setActiveGesture("fist");
      if (!fistStartMs) fistStartMs = nowMs;
      const elapsed = nowMs - fistStartMs;
      if (elapsed >= 0 && elapsed < FIST_HOLD_MS) {
        const prog = clamp(elapsed / FIST_HOLD_MS, 0, 1);
        canvasFeedback = { fistProgress: prog, fistCenter: h0.palmCenter, swipeProgress: 0 };
        setCommand(
          locked
            ? `UNLOCKING ${Math.round(prog * 100)}% · 保持握拳`
            : `HOLD FIST ${Math.round(prog * 100)}% · 蓄力定格`
        );
      } else if (elapsed >= FIST_HOLD_MS) {
        fistStartMs = nowMs + 10000; // wait until release
        locked = !locked;
        if (locked) telemetry.lockCount++;
        else telemetry.unlockCount++;
        guide.setLocked(locked);
        setCommand(locked ? "LOCKED // 画面已定格" : "UNLOCKED // 恢复操控", 1200);
        guide.showToast(
          locked ? "fist" : "swipe",
          locked ? "画面已定格锁定" : "已恢复体感操控",
          locked ? "张开五指 0.6 秒、再握拳或点「解锁」恢复" : "可继续挥手翻页或隔空互动",
          2000
        );
        sonifier.playHubLock(locked ? 4 : 10);
      }
      return;
    } else {
      fistStartMs = 0;
    }

    if (locked) {
      hideCursor();
      if (h0.pose === "OPEN_PALM") {
        if (!palmUnlockStartMs) palmUnlockStartMs = nowMs;
        const pElapsed = nowMs - palmUnlockStartMs;
        const prog = clamp(pElapsed / PALM_UNLOCK_MS, 0, 1);
        canvasFeedback = { fistProgress: prog, fistCenter: h0.palmCenter, swipeProgress: 0 };
        guide.setLivePose("张掌解锁中…", true);
        setCommand(`OPEN PALM UNLOCK ${Math.round(prog * 100)}%`);
        if (pElapsed >= PALM_UNLOCK_MS) {
          unlockManual();
        }
      } else {
        palmUnlockStartMs = 0;
        guide.setLivePose("已定格", true);
        guide.setActiveGesture("fist");
        setCommand("LOCKED · 张开五指或点「解锁」");
      }
      return;
    }

    // Victory ("V") -> Toggle CR400AF Titanium <-> Blueprint Wireframe (Act 3 #train only)
    if (h0.pose === "VICTORY" && actId === "train" && nowMs - lastVictoryMs > 1100) {
      lastVictoryMs = nowMs;
      hideCursor();
      guide.setLivePose("比 V 触发", true);
      guide.setActiveGesture("victory");
      hooks.toggleTrainWireframe?.();
      setCommand("WIREFRAME TOGGLE ✌", 1000);
      guide.showToast("victory", "复兴号视图已切换 ✌", "钛金实体 ↔ 工程蓝图线框", 1400);
      sonifier.playHubLock(13);
      return;
    }

    // Point / Pinch -> Precision Air Cursor + Pinch Click
    if (h0.pose === "POINT" || h0.pose === "PINCH") {
      updateAirCursor(h0.indexTip[0], h0.indexTip[1], h0.pose === "PINCH", tSec);
      guide.setLivePose(h0.pose === "PINCH" ? "捏合点击" : "食指瞄准", true);
      guide.setActiveGesture("pinch");
      setCommand(h0.pose === "PINCH" ? "PINCH // 隔空点击" : "AIR CURSOR // 捏合点击");
      prevPalmX = null;
      prevDialAngle = null;
      return;
    } else {
      hideCursor();
      prevPinched = false;
    }

    // Open Palm (with 240ms NEUTRAL hysteresis so fast motion blur never breaks swipe/scroll)
    if (h0.pose === "OPEN_PALM") {
      lastOpenPalmMs = nowMs;
    }
    const isPalmTracking =
      h0.pose === "OPEN_PALM" ||
      (h0.pose === "NEUTRAL" && nowMs - lastOpenPalmMs < 240);

    if (isPalmTracking) {
      const mx = fPalmX.filter(1 - h0.palmCenter[0], tSec);
      const my = fPalmY.filter(h0.palmCenter[1], tSec);
      guide.setLivePose("张掌操控", true);

      palmHistory.push({ x: mx, y: my, t: nowMs });
      while (palmHistory.length > 2 && nowMs - palmHistory[0].t > 340) {
        palmHistory.shift();
      }

      // A. Rolling-window continuous horizontal swipe detection (works repeatedly!)
      const swipeRes = detectHorizontalSwipe(palmHistory, nowMs, lastSwipeMs, lastSwipeDir);
      canvasFeedback.swipeProgress = swipeRes.progress;

      if (swipeRes.triggered) {
        lastSwipeMs = nowMs;
        lastSwipeDir = swipeRes.dir;
        palmHistory = [];
        telemetry.swipeCount++;
        telemetry.swipeDirs.push(swipeRes.dir);
        if (telemetry.swipeDirs.length > 20) telemetry.swipeDirs.shift();
        guide.setActiveGesture("swipe");
        stepChapter(swipeRes.dir);
        prevPalmX = mx;
        prevPalmY = my;
        prevPalmTs = nowMs;
        return;
      }

      // B. Smooth 60/120fps continuous vertical palm scroll (velocity fed into rAF loop)
      const scrollRes = evaluateVerticalScrollRate(my);
      telemetry.lastScrollZone = scrollRes.zone;
      telemetry.scrollZoneCounts[scrollRes.zone] = (telemetry.scrollZoneCounts[scrollRes.zone] || 0) + 1;
      canvasFeedback.scrollZone = scrollRes.zone;
      canvasFeedback.scrollIntensity = scrollRes.intensity;

      const inContinuousScrollZone = scrollRes.zone === "UP" || scrollRes.zone === "DOWN";

      if (inContinuousScrollZone) {
        // Feed continuous target velocity to 60/120fps display loop (behavior: "instant", zero jitter!)
        pendingNavIdx = null;
        scrollVelTarget = scrollRes.speedPxPerSec;
        guide.setActiveGesture("scroll");
        guide.setLivePose(scrollRes.zone === "UP" ? "持续上滚" : "持续下滚", true);
        setCommand(scrollRes.zone === "UP" ? "▲ PALM SCROLL UP · 持续上滚" : "▼ PALM SCROLL DOWN · 持续下滚");
        prevDialAngle = null;
      } else if (actId === "reachability" && hands.length === 1) {
        // Middle band in Act 9 -> Wrist-dial rotates 32-Hub Star-Wheel
        scrollVelTarget = 0;
        guide.setActiveGesture("dial");
        if (prevDialAngle != null) {
          let dA = h0.wristAngle - prevDialAngle;
          if (dA > Math.PI) dA -= Math.PI * 2;
          if (dA < -Math.PI) dA += Math.PI * 2;
          if (Math.abs(dA) > 0.015 && Math.abs(dA) < 0.65) {
            hooks.rotateWheelBy?.(-dA * 1.45);
            setCommand(`STAR-WHEEL DIAL ${dA > 0 ? "↺" : "↻"}`);
          }
        }
        prevDialAngle = h0.wristAngle;
      } else if (actId === "evolution" && hands.length === 1 && Math.abs(swipeRes.avgVx) < 0.42) {
        // Middle band in Act 4 -> Smooth year scrub
        scrollVelTarget = 0;
        guide.setActiveGesture("scrub");
        const yearF = 2008 + clamp((mx - 0.16) / 0.68, 0, 1) * 18.95;
        if (Math.abs(yearF - lastScrubYear) > 0.08) {
          lastScrubYear = yearF;
          hooks.scrubEvolutionYear?.(yearF);
        }
        setCommand(`TIMELINE SCRUB ${Math.floor(yearF)}`);
        prevDialAngle = null;
      } else {
        scrollVelTarget = 0;
        guide.setActiveGesture("swipe");
        prevDialAngle = null;
      }

      prevPalmX = mx;
      prevPalmY = my;
      prevPalmTs = nowMs;
    } else {
      guide.setLivePose("手势识别中", true);
      guide.setActiveGesture(null);
      prevPalmX = null;
      prevPalmY = null;
      palmHistory = [];
      prevDialAngle = null;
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

    try {
      return await attempt(runtimeFileset, "GPU", gpuTimeoutMs);
    } catch {
      try {
        return await attempt(runtimeFileset, "CPU", 0);
      } catch {
        return await attempt(baseFileset, "CPU", 0);
      }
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
    })().catch(() => {
      poseLoadPromise = null;
      return null;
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
    if (!active) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(visionLoop);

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
          lastMonitoredScrollY = nextY;
        }
      } else {
        scrollSubPx = 0;
      }
    } else if (locked) {
      haltSmoothScroll();
    }

    if (demoMode) {
      const ph = nowMs / 1000;
      const actId = getActiveSectionId();
      guide.setChapter(actId);
      const actItems = (CHAPTER_GUIDES[actId] || CHAPTER_GUIDES.hero).items;
      const demoIdx = Math.floor(ph / 2.2) % actItems.length;
      guide.setActiveGesture(actItems[demoIdx]);
      guide.setLivePose("模拟演示", true);
      drawSkeletonOverlay(null, null, ph, null);
      const pct = Math.round((Math.sin(ph * 0.9) * 0.5 + 0.5) * 100);
      setCommand(`DEMO TELEMETRY · SPAN ${pct}%`);
      syncTelemetryDom(nowMs);
      return;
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
    telemetry.framesProcessed++;

    let hands = [];
    try {
      const hRes = handLandmarker.detectForVideo(mediaSource, nowMs);
      hands = hRes?.landmarks || [];
    } catch {}
    if (hands.length > 0) telemetry.handDetectedFrames++;

    // Run lightweight pose inference every 2nd frame to preserve 60fps main-thread budget
    if (poseLandmarker && inputMode !== "fixture" && frameCount % 2 === 0) {
      try {
        const pRes = poseLandmarker.detectForVideo(mediaSource, nowMs);
        lastPoseFrame = selectPrimaryPose(pRes?.landmarks || []);
      } catch {}
    } else if (inputMode === "fixture") {
      lastPoseFrame = null;
    }
    if (lastPoseFrame) telemetry.poseDetectedFrames++;

    processDetections(hands, lastPoseFrame, nowMs);
    drawSkeletonOverlay(hands, lastPoseFrame, null, canvasFeedback);
    syncTelemetryDom(nowMs);
  }

  async function start() {
    if (active || loading) return;
    loading = true;
    demoMode = false;
    inputMode = "camera";
    activeSource = "webcam";
    const t0 = performance.now();
    telemetry = createEmptyTelemetry();
    telemetry.inputMode = "camera";
    telemetry.source = "webcam";
    telemetry.minScrollY = Math.round(window.scrollY || 0);
    telemetry.maxScrollY = telemetry.minScrollY;
    pipEl.hidden = false;
    guide.setChapter(getActiveSectionId());
    guide.setLivePose("初始化…", false);
    toggleBtn.classList.add("active");
    toggleBtn.setAttribute("aria-pressed", "true");
    if (demoBtn) demoBtn.hidden = true;
    setCommand("INITIALIZING EDGE AI…");
    setStatus("正在并行请求摄像头与端侧手势引擎…");
    guide.setLoadingStep("请求摄像头并载入端侧手势引擎…", 0.04);

    // Launch hand model download/cache hydration in parallel with camera permission prompt
    const modelPromise = ensureHandModelLoaded((stepText, frac) => {
      if (!loading) return;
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
        stream = s;
        if (videoEl) {
          videoEl.removeAttribute("src");
          videoEl.srcObject = stream;
          await videoEl.play();
        }
      })();

      const [, modelRes] = await Promise.all([camPromise, modelPromise]);
      if (!loading) return;
      active = true;
      loading = false;
      visionReadyMs = performance.now();
      telemetry.bootTimeMs = Math.round(visionReadyMs - t0);
      telemetry.fromCache = Boolean(modelRes?.fromCache);
      guide.setLoadingStep(null);
      setStatus("EDGE AI · 本地推理零上传");
      setCommand("READY · 挥手翻页 / 张掌滚卷");
      guide.setChapter(getActiveSectionId());
      guide.showToast(
        "swipe",
        "体感已就绪 · 试试左右挥手翻页",
        "右下角展示本幕动画指引（可直接点击试演），点「⇄」可换边",
        4800,
        true
      );
      syncTelemetryDom(performance.now(), true);
      rafId = requestAnimationFrame(visionLoop);
      // Stage 2: silently hydrate 33-point upper-body PoseLandmarker Lite in background
      loadPoseInBackground(450);
    } catch (err) {
      loading = false;
      guide.setLoadingStep(null);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
      setStatus("未检测到可用摄像头或未授权");
      setCommand("CAMERA UNAVAILABLE · 可体验骨骼模拟");
      guide.setLivePose("无摄像头", false);
      if (demoBtn) demoBtn.hidden = false;
      drawSkeletonOverlay(null, null, 0.4, null);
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
    activeSource = url;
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
    if (demoBtn) demoBtn.hidden = true;
    guide.setChapter(getActiveSectionId());
    guide.setLivePose("视频回放…", false);
    guide.setLoadingStep("并行载入测试视频与端侧手势引擎…", 0.05);
    setStatus(`QA VIDEO // ${url.split("/").pop()}`);

    const modelPromise = ensureHandModelLoaded((stepText, frac) => {
      if (!loading) return;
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
        await videoEl.play();
      })();

      const [, modelRes] = await Promise.all([videoLoadPromise, modelPromise]);
      if (!loading) return;
      active = true;
      loading = false;
      lastVideoTime = -1;
      visionReadyMs = performance.now();
      telemetry.bootTimeMs = Math.round(visionReadyMs - t0);
      telemetry.fromCache = Boolean(modelRes?.fromCache);
      guide.setLoadingStep(null);
      setStatus(`QA VIDEO // ${url.split("/").pop()}`);
      setCommand("REPLAY ACTIVE · 真实视频端侧推理中");
      syncTelemetryDom(performance.now(), true);
      rafId = requestAnimationFrame(visionLoop);
      // Hydrate PoseLandmarker immediately in background for real-video body telemetry
      loadPoseInBackground(0);
    } catch (err) {
      loading = false;
      guide.setLoadingStep(null);
      setStatus(`视频回放失败: ${err.message}`);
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
    activeSource = scenarioName;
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
    if (demoBtn) demoBtn.hidden = true;
    guide.setChapter(getActiveSectionId());
    guide.setLivePose("素材轨迹…", false);
    guide.setLoadingStep("并行载入人手素材与端侧手势引擎…", 0.05);
    setStatus(`QA FIXTURE // ${scenarioName}`);

    const modelPromise = ensureHandModelLoaded((stepText, frac) => {
      if (!loading) return;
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
      if (!loading) return;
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
      setStatus(`QA FIXTURE // ${scenarioName}`);
      setCommand(`FIXTURE ACTIVE · ${scenarioName}`);
      syncTelemetryDom(performance.now(), true);
      rafId = requestAnimationFrame(visionLoop);
    } catch (err) {
      loading = false;
      guide.setLoadingStep(null);
      setStatus(`素材回放失败: ${err.message}`);
      setCommand("FIXTURE ERROR");
    }
  }

  function startDemoPreview() {
    demoMode = true;
    active = true;
    if (demoBtn) demoBtn.hidden = true;
    setStatus("模拟传感演示 · 无摄像头预览");
    setCommand("DEMO TELEMETRY · 骨骼传感演示");
    guide.setChapter(getActiveSectionId());
    guide.showToast(
      "swipe",
      "骨骼模拟演示已开启",
      "右下角动态高亮本幕推荐动作，点「图鉴」预览全部 9 组动画",
      4200,
      true
    );
    if (!rafId) rafId = requestAnimationFrame(visionLoop);
  }

  function stop() {
    active = false;
    demoMode = false;
    loading = false;
    locked = false;
    palmUnlockStartMs = 0;
    palmHistory = [];
    lastSwipeDir = 0;
    pendingNavIdx = null;
    pendingNavUntilMs = 0;
    lastOpenPalmMs = 0;
    lastScrubYear = -1;
    lastRafMs = 0;
    haltSmoothScroll();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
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
    pipEl.hidden = true;
    delete document.documentElement.dataset.visionTelemetry;
    guide.reset();
    hideCursor();
    fCursorX.reset();
    fCursorY.reset();
    fPalmX.reset();
    fPalmY.reset();
    fSpan.reset();
    hooks.clearHeroParallax?.();
    hooks.setTrainVisionExplode?.(null);
    toggleBtn.classList.remove("active");
    toggleBtn.setAttribute("aria-pressed", "false");
  }

  toggleBtn.addEventListener("pointerenter", prewarmHandAssets, { once: true, passive: true });
  toggleBtn.addEventListener("click", () => {
    if (active || !pipEl.hidden) stop();
    else start();
  });

  if (closeBtn) closeBtn.addEventListener("click", stop);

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
