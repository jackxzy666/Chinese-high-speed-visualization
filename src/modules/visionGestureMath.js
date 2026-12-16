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

// Fire once per continuous hold. A single misclassified frame may interrupt
// a pending hold, but never re-arms an action that already fired.
export class GestureHold {
  constructor(holdMs, releaseMs = 180) {
    this.holdMs = holdMs;
    this.releaseMs = releaseMs;
    this.reset();
  }

  reset() {
    this.start = null;
    this.releasedAt = null;
    this.latched = false;
    this.progress = 0;
  }

  // Suspended input breaks a pending hold, but it isn't evidence that
  // an already recognised pose was released.
  interrupt() {
    this.start = this.releasedAt = null;
    this.progress = 0;
  }

  update(present, now) {
    if (this.releasedAt != null && now - this.releasedAt >= this.releaseMs) this.reset();
    if (!present) {
      this.start = null;
      this.progress = 0;
      if (this.latched) this.releasedAt ??= now;
      return false;
    }
    this.releasedAt = null;
    if (this.latched) return false;
    this.start ??= now;
    this.progress = clamp((now - this.start) / this.holdMs, 0, 1);
    this.latched = this.progress === 1;
    return this.latched;
  }
}

// A pinch must close on a target already acquired with the pointing finger.
// A held pinch, a different element or a change of input cannot click again.
export class AirAim {
  constructor() {
    this.reset();
  }

  reset() {
    this.target = null;
    this.since = null;
    this.armed = false;
  }

  update(target, pinched, now) {
    if (pinched || !target) {
      const fire = !!target && this.armed && target === this.target;
      this.reset();
      return fire;
    }
    if (target !== this.target) {
      this.target = target;
      this.since = now;
    }
    this.armed = now - this.since >= 180;
    return false;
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
  const a = classifyHandPose(hands[0]);
  const b = classifyHandPose(hands[1]);
  if (a.pose !== "OPEN_PALM" || b.pose !== "OPEN_PALM") return null;
  if (Math.abs(a.palmCenter[1] - b.palmCenter[1]) > 0.25) return null;
  const dist = Math.abs(a.palmCenter[0] - b.palmCenter[0]);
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
  // A relaxed arm at either side, or one raised hand, must not operate the dial.
  if (presence && lWr && rWr && wrVis >= 0.55 &&
      Math.max(lWr.y, rWr.y) < (lSh.y + rSh.y) / 2 + shoulderSpan * 0.95 &&
      Math.abs(lWr.y - rWr.y) <= shoulderSpan * 0.85) {
    const ratio = Math.abs(lWr.x - rWr.x) / shoulderSpan;
    if (ratio >= 1.05) armSpan = clamp((ratio - 1.25) / 2.1, 0, 1);
  }

  return {
    presence,
    proximity,
    parallaxX,
    armSpan,
    shoulderSpan,
  };
}

// Ease out of the central rest band without a 135 px/s velocity discontinuity.
// Farther from the centre the original top speed and travel distance are retained.
export function evaluateVerticalScrollRate(normY, _dy = 0, dtSec = 0.033) {
  const dt = clamp(dtSec, 0.008, 0.12);
  const edge = Math.abs(normY - 0.5) - 0.16;
  if (edge < 1e-6) return { speedPxPerSec: 0, pxDelta: 0, zone: "NEUTRAL", intensity: 0 };
  const intensity = clamp(edge / 0.28, 0, 1);
  const ramp = Math.min(1, edge / 0.05);
  const speed = (135 + 405 * intensity ** 2) * ramp ** 2 * (3 - 2 * ramp);
  const speedPxPerSec = normY < 0.5 ? -speed : speed;
  return { speedPxPerSec, pxDelta: speedPxPerSec * dt, zone: normY < 0.5 ? "UP" : "DOWN", intensity };
}

/**
 * Frame-rate-independent 60/120fps exponential scroll velocity damper.
 */
export function stepSmoothScrollVelocity(currentVel, targetVel, dtSec) {
  const dt = clamp(dtSec, 0.004, 0.05);
  if (currentVel * targetVel < 0) currentVel = 0;
  const lambda = Math.abs(targetVel) > 1 ? 6.5 : 18;
  const alpha = 1 - Math.exp(-lambda * dt);
  const next = currentVel + (targetVel - currentVel) * alpha;
  return targetVel === 0 && Math.abs(next) < 6 ? 0 : next;
}

/**
 * Rolling-window (80..280ms) horizontal swipe detector with continuous same-direction cadence
 * and opposite-direction anti-rebound guard so return strokes never undo the previous page flip.
 */
export function detectHorizontalSwipe(history, nowMs, lastSwipeMs = 0, lastSwipeDir = 0) {
  if (!Array.isArray(history) || history.length < 2) {
    return { triggered: false, dir: 0, progress: 0, avgVx: 0 };
  }

  const cur = history[history.length - 1];
  let best = null;
  let bestAbsDx = 0;
  let moving = null;

  for (let i = history.length - 2; i >= 0; i--) {
    const s = history[i];
    const age = cur.t - s.t;
    if (age < 80) continue;
    if (age > 280) break;
    const absDx = Math.abs(cur.x - s.x);
    if (absDx > bestAbsDx) {
      bestAbsDx = absDx;
      best = s;
    }
    // A stationary lead-in can dilute a deliberate short flick. Match a
    // moving sub-window, but reject an isolated tracking jump or hand swap.
    if (absDx < 0.14 || absDx < 1.3 * Math.abs(cur.y - s.y) ||
        absDx * 1000 < 0.82 * age || (moving && absDx <= Math.abs(cur.x - moving.x))) continue;
    const sign = Math.sign(cur.x - s.x);
    for (let j = i + 1; j < history.length - 1; j++) {
      const mid = history[j];
      if (sign * (mid.x - s.x) > 0.022 && sign * (cur.x - mid.x) > 0.022) {
        moving = s;
        break;
      }
    }
  }

  if (!best) {
    return { triggered: false, dir: 0, progress: 0, avgVx: 0 };
  }

  if (moving) best = moving;
  const spanDx = cur.x - best.x;
  const spanDy = cur.y - best.y;
  const spanDt = Math.max(0.08, (cur.t - best.t) / 1000);
  const avgVx = spanDx / spanDt;

  const isHorizLikely = Math.abs(spanDx) >= Math.abs(spanDy) * 1.1;
  const progress = isHorizLikely ? clamp(spanDx / 0.14, -1, 1) : 0;

  if (!moving) {
    return { triggered: false, dir: 0, progress, avgVx };
  }

  // Mirrored coords: swiping right-to-left (spanDx < 0) -> NEXT (+1); left-to-right -> PREV (-1)
  const dir = spanDx < 0 ? 1 : -1;
  const elapsed = nowMs - lastSwipeMs;

  const allowed = !lastSwipeDir || elapsed >= (dir === lastSwipeDir ? 520 : 1150);

  return {
    triggered: allowed,
    dir: allowed ? dir : 0,
    progress,
    avgVx,
  };
}
