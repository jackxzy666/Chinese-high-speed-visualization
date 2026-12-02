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

  // Finger extension via tip-to-wrist vs pip-to-wrist ratio (invariant to hand rotation & distance)
  const isExt = (tipIdx, pipIdx, ratio = 1.14) =>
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
