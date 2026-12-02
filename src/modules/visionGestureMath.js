/**
 * Pure deterministic math & signal-processing engine for MediaPipe
 * HandLandmarker (21x2 landmarks) + PoseLandmarker Lite (33 landmarks).
 * Zero DOM dependencies — 100% unit-testable in Node.js.
 */

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * One-Euro adaptive low-pass filter: rock-steady when still, zero lag during fast swipes.
 */
export class OneEuroFilter {
  constructor(minCutoff = 1.1, beta = 0.012, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  _alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * Math.max(0.001, cutoff));
    return 1 / (1 + tau / Math.max(0.001, dt));
  }

  filter(x, tSec) {
    if (this.xPrev == null || this.tPrev == null) {
      this.xPrev = x;
      this.tPrev = tSec;
      this.dxPrev = 0;
      return x;
    }
    const dt = Math.max(0.001, Math.min(0.25, tSec - this.tPrev));
    this.tPrev = tSec;

    const dx = (x - this.xPrev) / dt;
    const aD = this._alpha(this.dCutoff, dt);
    const dxHat = aD * dx + (1 - aD) * this.dxPrev;
    this.dxPrev = dxHat;

    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const a = this._alpha(cutoff, dt);
    const xHat = a * x + (1 - a) * this.xPrev;
    this.xPrev = xHat;
    return xHat;
  }

  reset() {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }
}

function dist2D(a, b) {
  return Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0));
}

/**
 * Scale-invariant hand pose classification from 21 MediaPipe hand landmarks.
 */
export function classifyHandPose(lm) {
  if (!Array.isArray(lm) || lm.length < 21) {
    return {
      pose: "NEUTRAL",
      pinchRatio: 1,
      palmCenter: [0.5, 0.5],
      indexTip: [0.5, 0.5],
      wristAngle: 0,
      extendedCount: 0,
    };
  }

  const wrist = lm[0];
  const indexMcp = lm[5];
  const middleMcp = lm[9];
  const pinkyMcp = lm[17];

  const palmScale = Math.max(0.04, dist2D(wrist, middleMcp));
  const palmCenter = [
    (wrist.x + indexMcp.x + middleMcp.x + pinkyMcp.x) * 0.25,
    (wrist.y + indexMcp.y + middleMcp.y + pinkyMcp.y) * 0.25,
  ];
  const indexTip = [lm[8].x, lm[8].y];
  const wristAngle = Math.atan2(middleMcp.y - wrist.y, middleMcp.x - wrist.x);

  // Finger extension via tip-to-wrist vs pip-to-wrist ratio (foreshortening-resistant 1.06)
  const isExt = (tipIdx, pipIdx, ratio = 1.06) =>
    dist2D(lm[tipIdx], wrist) > dist2D(lm[pipIdx], wrist) * ratio;

  const indexExt = isExt(8, 6);
  const middleExt = isExt(12, 10);
  const ringExt = isExt(16, 14);
  const pinkyExt = isExt(20, 18);
  const thumbExt = dist2D(lm[4], pinkyMcp) > dist2D(lm[3], pinkyMcp) * 1.12;

  const nonThumbExt = [indexExt, middleExt, ringExt, pinkyExt].filter(Boolean).length;
  const extendedCount = nonThumbExt + (thumbExt ? 1 : 0);
  const pinchRatio = dist2D(lm[4], lm[8]) / palmScale;

  const indexCurledTight = dist2D(lm[8], wrist) <= dist2D(indexMcp, wrist) * 1.18;
  const middleCurledTight = dist2D(lm[12], wrist) <= dist2D(middleMcp, wrist) * 1.18;

  let pose = "NEUTRAL";
  if (nonThumbExt === 0 && !thumbExt && indexCurledTight && middleCurledTight) {
    pose = "FIST";
  } else if (pinchRatio < 0.34) {
    pose = "PINCH";
  } else if (indexExt && middleExt && !ringExt && !pinkyExt) {
    pose = "VICTORY";
  } else if (indexExt && !middleExt && !ringExt && !pinkyExt) {
    pose = "POINT";
  } else if (nonThumbExt >= 3) {
    pose = "OPEN_PALM";
  }

  return {
    pose,
    pinchRatio,
    palmCenter,
    indexTip,
    wristAngle,
    extendedCount,
  };
}

/**
 * Normalized [0, 1] distance between two detected hands (dual-hand explode / living circle).
 */
export function computeDualHandSpan(hands) {
  if (!Array.isArray(hands) || hands.length < 2) return null;
  const a = classifyHandPose(hands[0]).palmCenter;
  const b = classifyHandPose(hands[1]).palmCenter;
  const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
  return clamp((dist - 0.14) / 0.5, 0, 1);
}

/**
 * Nearest-Visitor Lock: selects the foreground visitor closest to the screen center
 * with the largest shoulder span so background passers-by never hijack the installation.
 */
export function selectPrimaryPose(poses) {
  if (!Array.isArray(poses) || !poses.length) return null;
  let best = null;
  let bestSpan = 0;

  for (const lm of poses) {
    if (!Array.isArray(lm) || lm.length < 17) continue;
    const lSh = lm[11];
    const rSh = lm[12];
    if (!lSh || !rSh) continue;
    const vis = Math.min(lSh.visibility ?? 1, rSh.visibility ?? 1);
    if (vis < 0.35) continue;
    const midX = (lSh.x + rSh.x) * 0.5;
    if (midX < 0.18 || midX > 0.82) continue;
    const span = dist2D(lSh, rSh);
    if (span > bestSpan) {
      bestSpan = span;
      best = lm;
    }
  }
  return best;
}

/**
 * Extract presence, proximity, mirrored horizontal parallax, and dual-arm wingspan [0..1]
 * from a primary 33-point MediaPipe PoseLandmarker skeleton.
 */
export function estimateBodyTelemetry(pose) {
  if (!Array.isArray(pose) || pose.length < 17) {
    return { presence: false, proximity: 0, parallaxX: 0, armSpan: null, shoulderSpan: 0 };
  }
  const lSh = pose[11];
  const rSh = pose[12];
  const lWr = pose[15];
  const rWr = pose[16];

  const shoulderSpan = dist2D(lSh, rSh);
  const presence = shoulderSpan > 0.11;
  const proximity = clamp((shoulderSpan - 0.12) / 0.24, 0, 1);
  const midX = (lSh.x + rSh.x) * 0.5;
  // Mirror camera X so stepping left shifts view left naturally
  const parallaxX = clamp((0.5 - midX) * 2.4, -1, 1);

  let armSpan = null;
  const wrVis = Math.min(lWr?.visibility ?? 1, rWr?.visibility ?? 1);
  if (presence && wrVis >= 0.45 && shoulderSpan > 0.08) {
    const wristDist = dist2D(lWr, rWr);
    const ratio = wristDist / shoulderSpan;
    // Trigger wingspan telemetry only when wrists spread meaningfully wider than resting stance
    if (ratio > 1.25) {
      armSpan = clamp((ratio - 1.25) / 2.1, 0, 1);
    }
  }

  return {
    presence,
    proximity,
    parallaxX,
    armSpan,
    shoulderSpan,
  };
}

/**
 * Tremor-free museum-pace continuous vertical palm velocity-zone scroll:
 * - Upper zone (normY < 0.34): smooth upward velocity (-135..-540 px/s)
 * - Lower zone (normY > 0.66): smooth downward velocity (+135..+540 px/s)
 * - Middle neutral band (0.34..0.66): strictly 0 px/s (zero hand-tremor jitter)
 */
export function evaluateVerticalScrollRate(normY, _dy = 0, dtSec = 0.033, _viewportH = 900) {
  const dt = clamp(dtSec, 0.008, 0.12);
  if (normY < 0.34) {
    const t = clamp((0.34 - normY) / 0.28, 0, 1);
    const speedPxPerSec = -(135 + 405 * t * t);
    return { speedPxPerSec, pxDelta: speedPxPerSec * dt, zone: "UP", intensity: t };
  }
  if (normY > 0.66) {
    const t = clamp((normY - 0.66) / 0.28, 0, 1);
    const speedPxPerSec = 135 + 405 * t * t;
    return { speedPxPerSec, pxDelta: speedPxPerSec * dt, zone: "DOWN", intensity: t };
  }
  return { speedPxPerSec: 0, pxDelta: 0, zone: "NEUTRAL", intensity: 0 };
}

/**
 * Frame-rate-independent 60/120fps exponential scroll velocity damper.
 */
export function stepSmoothScrollVelocity(currentVel, targetVel, dtSec) {
  const dt = clamp(dtSec, 0.004, 0.05);
  const lambda = Math.abs(targetVel) > 1 ? 6.5 : 11.5;
  const alpha = 1 - Math.exp(-lambda * dt);
  const next = currentVel + (targetVel - currentVel) * alpha;
  return targetVel === 0 && Math.abs(next) < 6 ? 0 : next;
}

/**
 * Rolling-window (80..320ms) horizontal swipe detector with continuous same-direction cadence
 * and opposite-direction anti-rebound guard so return strokes never undo the previous page flip.
 */
export function detectHorizontalSwipe(history, nowMs, lastSwipeMs = 0, lastSwipeDir = 0) {
  if (!Array.isArray(history) || history.length < 2) {
    return { triggered: false, dir: 0, progress: 0, avgVx: 0 };
  }

  const cur = history[history.length - 1];
  let best = null;
  let bestAbsDx = 0;

  for (let i = history.length - 2; i >= 0; i--) {
    const s = history[i];
    const age = cur.t - s.t;
    if (age < 80) continue;
    if (age > 260) break;
    const absDx = Math.abs(cur.x - s.x);
    if (absDx > bestAbsDx) {
      bestAbsDx = absDx;
      best = s;
    }
  }

  if (!best) {
    return { triggered: false, dir: 0, progress: 0, avgVx: 0 };
  }

  const spanDx = cur.x - best.x;
  const spanDy = cur.y - best.y;
  const spanDt = Math.max(0.08, (cur.t - best.t) / 1000);
  const avgVx = spanDx / spanDt;

  const isHorizLikely = Math.abs(spanDx) >= Math.abs(spanDy) * 1.1;
  const progress = isHorizLikely ? clamp(spanDx / 0.14, -1, 1) : 0;

  const horizontalDominant = Math.abs(spanDx) >= Math.abs(spanDy) * 1.3;
  // Require deliberate flick speed (>= 0.82/s) so relaxed hand-return strokes (~0.5-0.75/s) never rebound
  if (!horizontalDominant || Math.abs(spanDx) < 0.14 || Math.abs(avgVx) < 0.82) {
    return { triggered: false, dir: 0, progress, avgVx };
  }

  // Mirrored coords: swiping right-to-left (spanDx < 0) -> NEXT (+1); left-to-right -> PREV (-1)
  const dir = spanDx < 0 ? 1 : -1;
  const elapsed = nowMs - lastSwipeMs;

  let allowed = false;
  if (lastSwipeDir === 0 || dir === lastSwipeDir) {
    allowed = elapsed >= 520;
  } else {
    allowed =
      elapsed >= 1250 ||
      (elapsed >= 520 && Math.abs(avgVx) >= 1.35 && Math.abs(spanDx) >= 0.20);
  }

  return {
    triggered: allowed,
    dir: allowed ? dir : 0,
    progress,
    avgVx,
  };
}
