import {
  OneEuroFilter,
  clamp,
  classifyHandPose,
  computeDualHandSpan,
  estimateBodyTelemetry,
  selectPrimaryPose,
} from "./visionGestureMath.js?v=20261202b";
import { sonifier } from "./sonification.js?v=20261202b";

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
  let rafId = 0;
  let lastVideoTime = -1;
  let frameCount = 0;

  // Signal filters & gesture state machine
  const fCursorX = new OneEuroFilter(1.25, 0.015);
  const fCursorY = new OneEuroFilter(1.25, 0.015);
  const fPalmX = new OneEuroFilter(1.1, 0.018);
  const fPalmY = new OneEuroFilter(1.1, 0.018);
  const fSpan = new OneEuroFilter(1.0, 0.01);

  let prevPalmX = null;
  let prevPalmY = null;
  let prevPalmTs = 0;
  let swipeAnchorX = null;
  let swipeAnchorTs = 0;
  let lastSwipeMs = 0;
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
    const curId = getActiveSectionId();
    const curIdx = Math.max(0, NAV_STOPS.indexOf(curId));
    const nextIdx = clamp(curIdx + dir, 0, NAV_STOPS.length - 1);
    const targetId = NAV_STOPS[nextIdx];
    hooks.scrollToSection?.(targetId, 0);
    triggerEdgeFlash(dir);
    setCommand(dir > 0 ? `SWIPE NEXT → ${targetId.toUpperCase()}` : `← SWIPE PREV ${targetId.toUpperCase()}`, 1100);
    sonifier.playCorridorPulse({ speed: dir > 0 ? 350 : 250, lon: dir > 0 ? 122 : 96, intensity: 0.78 });
  }

  function hideCursor() {
    if (cursorEl) cursorEl.hidden = true;
  }

  function updateAirCursor(normX, normY, isPinch, tSec) {
    if (!cursorEl) return;
    const sx = fCursorX.filter(1 - normX, tSec) * window.innerWidth;
    const sy = fCursorY.filter(normY, tSec) * window.innerHeight;
    cursorEl.hidden = false;
    cursorEl.classList.toggle("pinching", isPinch);
    cursorEl.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0)`;

    const now = performance.now();
    if (isPinch && !prevPinched && now - lastPinchClickMs > 550) {
      lastPinchClickMs = now;
      cursorEl.hidden = true;
      const target = document.elementFromPoint(sx, sy);
      cursorEl.hidden = false;
      const interactive = target?.closest?.("button, a, .pill, .hub-btn, [data-open-running]");
      if (interactive && !pipEl.contains(interactive)) {
        interactive.click();
        setCommand("PINCH CLICK ✓", 900);
        sonifier.playHubLock(11);
      }
    }
    prevPinched = isPinch;
  }

  function drawSkeletonOverlay(hands, pose, demoPhase = null) {
    const w = skelCanvas.width;
    const h = skelCanvas.height;
    sctx.clearRect(0, 0, w, h);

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

    // Center active lock zone brackets
    sctx.strokeStyle = "rgba(244, 174, 96, 0.25)";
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
  }

  function processDetections(hands, primaryPose, nowMs) {
    const tSec = nowMs / 1000;
    const actId = getActiveSectionId();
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
      } else if (actId === "livingCircle") {
        hooks.setLivingVisionHour?.(smoothSpan * 4.0);
        setCommand(`LIVING CIRCLE ${(7 + smoothSpan * 4).toFixed(1)}H`);
      }
    }

    // 3. Single Primary Hand Gesture Machine
    if (!hands || hands.length === 0) {
      hideCursor();
      prevPalmX = null;
      prevPalmY = null;
      swipeAnchorX = null;
      prevDialAngle = null;
      prevPinched = false;
      fistStartMs = 0;
      setCommand(body.presence ? "BODY LOCKED · 抬手隔空操控" : "STANDBY · 挥手翻页 / 张臂拆解");
      return;
    }

    const h0 = classifyHandPose(hands[0]);

    // Fist Hold >= 550ms -> toggle lock
    if (h0.pose === "FIST") {
      hideCursor();
      if (!fistStartMs) fistStartMs = nowMs;
      if (nowMs - fistStartMs >= 550) {
        fistStartMs = nowMs + 10000; // wait until release
        locked = !locked;
        setCommand(locked ? "LOCKED // 画面已定格" : "UNLOCKED // 恢复操控", 1000);
        sonifier.playHubLock(locked ? 4 : 10);
      }
      return;
    } else {
      fistStartMs = 0;
    }

    if (locked) {
      hideCursor();
      setCommand("LOCKED · 再次握拳解锁");
      return;
    }

    // Victory ("V") -> Toggle CR400AF Titanium <-> Blueprint Wireframe
    if (h0.pose === "VICTORY" && nowMs - lastVictoryMs > 1100) {
      lastVictoryMs = nowMs;
      hideCursor();
      if (actId === "train") {
        hooks.toggleTrainWireframe?.();
        setCommand("WIREFRAME TOGGLE ✌", 1000);
        sonifier.playHubLock(13);
      } else {
        hooks.toggleExhibition?.();
        setCommand("EXHIBITION TOGGLE ✌", 1000);
      }
      return;
    }

    // Point / Pinch -> Precision Air Cursor + Pinch Click
    if (h0.pose === "POINT" || h0.pose === "PINCH") {
      updateAirCursor(h0.indexTip[0], h0.indexTip[1], h0.pose === "PINCH", tSec);
      setCommand(h0.pose === "PINCH" ? "PINCH // 隔空点击" : "AIR CURSOR // 捏合点击");
      prevPalmX = null;
      prevDialAngle = null;
      return;
    } else {
      hideCursor();
      prevPinched = false;
    }

    // Open Palm -> Swipe Page Flip / Vertical Scroll / Context Scrub / Star-Wheel Dial
    if (h0.pose === "OPEN_PALM") {
      const mx = fPalmX.filter(1 - h0.palmCenter[0], tSec);
      const my = fPalmY.filter(h0.palmCenter[1], tSec);

      if (prevPalmX != null && prevPalmTs > 0) {
        const dt = Math.max(0.016, (nowMs - prevPalmTs) / 1000);
        const vx = (mx - prevPalmX) / dt;
        const dy = my - prevPalmY;

        if (swipeAnchorX == null || nowMs - swipeAnchorTs > 420) {
          swipeAnchorX = mx;
          swipeAnchorTs = nowMs;
        }
        const totalDx = mx - swipeAnchorX;

        // Fast horizontal swipe -> Discrete Chapter Page Flip!
        if (nowMs - lastSwipeMs > 850 && Math.abs(vx) > 0.62 && Math.abs(totalDx) > 0.14) {
          lastSwipeMs = nowMs;
          swipeAnchorX = null;
          // Mirrored coords: swiping hand right-to-left (negative dx) flips to NEXT chapter
          stepChapter(totalDx < 0 ? 1 : -1);
          prevPalmX = mx;
          prevPalmY = my;
          prevPalmTs = nowMs;
          return;
        }

        // Context-specific continuous sculpting
        if (actId === "reachability" && hands.length === 1) {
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
        } else if (actId === "evolution" && hands.length === 1 && Math.abs(vx) < 0.45) {
          const yearF = 2008 + clamp((mx - 0.16) / 0.68, 0, 1) * 18.95;
          if (Math.abs(yearF - lastScrubYear) > 0.08) {
            lastScrubYear = yearF;
            hooks.scrubEvolutionYear?.(yearF);
          }
          setCommand(`TIMELINE SCRUB ${Math.floor(yearF)}`);
          prevDialAngle = null;
        } else if (Math.abs(dy) > 0.008 && Math.abs(vx) < 0.4) {
          window.scrollBy({ top: dy * window.innerHeight * 1.15, behavior: "auto" });
          setCommand("PALM GLIDE // 缓移漫游");
          prevDialAngle = null;
        }
      }

      prevPalmX = mx;
      prevPalmY = my;
      prevPalmTs = nowMs;
    } else {
      prevPalmX = null;
      prevPalmY = null;
      prevDialAngle = null;
    }
  }

  async function ensureModelsLoaded() {
    if (handLandmarker && poseLandmarker) return true;
    setStatus("正在离线加载 MediaPipe 视觉模型…");
    const visionMod = await import(MEDIAPIPE_BUNDLE_URL);
    const { FilesetResolver, HandLandmarker, PoseLandmarker } = visionMod;
    const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_DIR);

    const createWithFallback = async (Factory, opts) => {
      try {
        return await Factory.createFromOptions(fileset, {
          ...opts,
          baseOptions: { ...opts.baseOptions, delegate: "GPU" },
        });
      } catch {
        return await Factory.createFromOptions(fileset, {
          ...opts,
          baseOptions: { ...opts.baseOptions, delegate: "CPU" },
        });
      }
    };

    const [hand, pose] = await Promise.all([
      createWithFallback(HandLandmarker, {
        baseOptions: { modelAssetPath: HAND_MODEL_URL },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.62,
        minHandPresenceConfidence: 0.58,
        minTrackingConfidence: 0.58,
      }),
      createWithFallback(PoseLandmarker, {
        baseOptions: { modelAssetPath: POSE_MODEL_URL },
        runningMode: "VIDEO",
        numPoses: 2,
        minPoseDetectionConfidence: 0.55,
        minPosePresenceConfidence: 0.55,
        minTrackingConfidence: 0.55,
      }),
    ]);

    handLandmarker = hand;
    poseLandmarker = pose;
    return true;
  }

  function visionLoop(nowMs) {
    if (!active) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(visionLoop);

    if (demoMode) {
      const ph = nowMs / 1000;
      drawSkeletonOverlay(null, null, ph);
      const pct = Math.round((Math.sin(ph * 0.9) * 0.5 + 0.5) * 100);
      setCommand(`DEMO TELEMETRY · SPAN ${pct}%`);
      return;
    }

    if (!videoEl || videoEl.readyState < 2 || !handLandmarker) return;
    if (videoEl.currentTime === lastVideoTime) return;
    lastVideoTime = videoEl.currentTime;
    frameCount++;

    let hands = [];
    try {
      const hRes = handLandmarker.detectForVideo(videoEl, nowMs);
      hands = hRes?.landmarks || [];
    } catch {}

    // Run lightweight pose inference every 2nd frame to preserve 60fps main-thread budget
    if (poseLandmarker && frameCount % 2 === 0) {
      try {
        const pRes = poseLandmarker.detectForVideo(videoEl, nowMs);
        lastPoseFrame = selectPrimaryPose(pRes?.landmarks || []);
      } catch {}
    }

    drawSkeletonOverlay(hands, lastPoseFrame, null);
    processDetections(hands, lastPoseFrame, nowMs);
  }

  async function start() {
    if (active || loading) return;
    loading = true;
    demoMode = false;
    pipEl.hidden = false;
    toggleBtn.classList.add("active");
    toggleBtn.setAttribute("aria-pressed", "true");
    if (demoBtn) demoBtn.hidden = true;
    setCommand("INITIALIZING EDGE AI…");
    setStatus("请求本地摄像头授权…");

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("当前浏览器环境不支持摄像头接口");
      }
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: "user" },
        audio: false,
      });
      if (videoEl) {
        videoEl.srcObject = stream;
        await videoEl.play();
      }
      await ensureModelsLoaded();
      active = true;
      loading = false;
      setStatus("EDGE AI · 本地推理零上传");
      setCommand("READY · 挥手翻页 / 张臂拆解");
      rafId = requestAnimationFrame(visionLoop);
    } catch (err) {
      loading = false;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
      setStatus("未检测到可用摄像头或未授权");
      setCommand("CAMERA UNAVAILABLE · 可体验骨骼模拟");
      if (demoBtn) demoBtn.hidden = false;
      drawSkeletonOverlay(null, null, 0.4);
    }
  }

  function startDemoPreview() {
    demoMode = true;
    active = true;
    if (demoBtn) demoBtn.hidden = true;
    setStatus("模拟传感演示 · 无摄像头预览");
    setCommand("DEMO TELEMETRY · 骨骼传感演示");
    if (!rafId) rafId = requestAnimationFrame(visionLoop);
  }

  function stop() {
    active = false;
    demoMode = false;
    loading = false;
    locked = false;
    lastScrubYear = -1;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (videoEl) videoEl.srcObject = null;
    pipEl.hidden = true;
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

  // Auto-enable when opened in gallery kiosk URL ?vision=1
  const params = new URLSearchParams(window.location.search);
  if (params.get("vision") === "1") {
    setTimeout(() => start(), 900);
  }

  return {
    start,
    stop,
    startDemoPreview,
    stepChapter,
    isActive: () => active,
  };
}
