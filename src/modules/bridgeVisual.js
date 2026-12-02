import { adaptiveDamp, clamp, smoothstep } from "./scrollEngine.js?v=20261203a";

/**
 * Inter-Act Scale Transition Visual (#bridgeCanvas)
 * Translates reference library R03/R08 volumetric & atomic dot-matrix grammar
 * into Orbital OLED dark telemetry:
 *   0.00-0.30: 209 m 8-car hairline silhouette + scale ruler
 *   0.32-0.68: 24x8 (192-cell) atomic EMU fleet matrix representing 4,806 standard sets
 *   0.70-1.00: 48,000 km orbital arc (1.2x Earth equator) with luminous amber beacon
 */
export function initBridgeVisual() {
  const section = document.getElementById("bridge");
  const canvas = document.getElementById("bridgeCanvas");
  if (!section || !canvas) return null;

  const ctx = canvas.getContext("2d");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let w = 0;
  let h = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let targetP = reduced ? 1 : 0;
  let currentP = targetP;
  let inView = false;
  let rafId = 0;
  let lastTs = performance.now();

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.round(rect.width));
    h = Math.max(1, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function updateScroll() {
    if (reduced) {
      targetP = 1;
      return;
    }
    const rect = section.getBoundingClientRect();
    const vh = window.innerHeight || 900;
    targetP = clamp((vh * 0.88 - rect.top) / (vh * 0.62), 0, 1);
  }

  function draw() {
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);

    const p = currentP;
    const compact = w < 640;
    const midY = h * 0.52;

    const z1End = w * 0.28;
    const z2Start = w * 0.33;
    const z2End = w * 0.67;
    const z3Start = w * 0.72;
    const z3End = w - 10;

    // Subtle baseline telemetry rail across full width
    ctx.strokeStyle = "rgba(226, 240, 236, 0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h - 18);
    ctx.lineTo(w, h - 18);
    ctx.stroke();

    // ---- ZONE 1: Single 209 m 8-car hairline silhouette ----
    const t1 = smoothstep(0.02, 0.34, p);
    const carCount = 8;
    const trainW = Math.max(64, z1End - 18);
    const carGap = 2.5;
    const carW = (trainW - carGap * (carCount - 1)) / carCount;
    const carH = compact ? 8 : 10;
    const trainY = midY - carH * 0.5 - 4;

    ctx.save();
    for (let i = 0; i < carCount; i++) {
      const reveal = clamp(t1 * carCount - i, 0, 1);
      if (reveal <= 0) continue;
      const x = 6 + i * (carW + carGap);
      ctx.fillStyle =
        i === 0 || i === carCount - 1
          ? `rgba(244, 174, 96, ${(0.88 * reveal).toFixed(3)})`
          : `rgba(122, 216, 197, ${(0.72 * reveal).toFixed(3)})`;
      ctx.beginPath();
      if (i === 0) {
        ctx.moveTo(x, trainY + carH);
        ctx.lineTo(x + carW * 0.35, trainY);
        ctx.lineTo(x + carW, trainY);
        ctx.lineTo(x + carW, trainY + carH);
      } else if (i === carCount - 1) {
        ctx.moveTo(x, trainY);
        ctx.lineTo(x + carW * 0.65, trainY);
        ctx.lineTo(x + carW, trainY + carH);
        ctx.lineTo(x, trainY + carH);
      } else {
        ctx.rect(x, trainY, carW, carH);
      }
      ctx.closePath();
      ctx.fill();
    }

    // Hairline scale bracket under train
    ctx.strokeStyle = `rgba(122, 216, 197, ${(0.42 * t1).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(6, trainY + carH + 6);
    ctx.lineTo(6 + trainW * t1, trainY + carH + 6);
    ctx.stroke();

    ctx.font = `${compact ? 9 : 10}px "JetBrains Mono", monospace`;
    ctx.fillStyle = `rgba(155, 176, 172, ${(0.82 * t1).toFixed(3)})`;
    ctx.fillText("209 M · 8 CARS", 6, h - 4);
    ctx.restore();

    // Connector dashed arrow 1 -> 2
    const c12 = smoothstep(0.24, 0.40, p);
    if (c12 > 0.02) {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = `rgba(122, 216, 197, ${(0.48 * c12).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(z1End - 4, midY - 4);
      ctx.lineTo(z1End - 4 + (z2Start - z1End) * c12, midY - 4);
      ctx.stroke();
      ctx.restore();
    }

    // ---- ZONE 2: Atomic Dot-Matrix (4,806 Standard EMU Sets) ----
    const t2 = smoothstep(0.28, 0.72, p);
    const cols = compact ? 16 : 24;
    const rows = compact ? 5 : 8;
    const matW = Math.max(60, z2End - z2Start);
    const matH = compact ? 38 : 56;
    const cellW = matW / cols;
    const cellH = matH / rows;
    const dotSize = Math.max(2, Math.min(cellW, cellH) - 2.4);
    const matTop = midY - matH * 0.5 - 6;

    for (let col = 0; col < cols; col++) {
      const colFrac = col / Math.max(1, cols - 1);
      const lit = clamp((t2 - colFrac * 0.75) / 0.25, 0, 1);
      for (let row = 0; row < rows; row++) {
        const dx = z2Start + col * cellW + (cellW - dotSize) * 0.5;
        const dy = matTop + row * cellH + (cellH - dotSize) * 0.5;
        if (lit <= 0.01) {
          ctx.fillStyle = "rgba(226, 240, 236, 0.07)";
        } else {
          const isAmberAccent = col >= cols - 4 && row < 3;
          ctx.fillStyle = isAmberAccent
            ? `rgba(244, 174, 96, ${(0.88 * lit).toFixed(3)})`
            : `rgba(122, 216, 197, ${(0.28 + 0.58 * lit).toFixed(3)})`;
        }
        ctx.fillRect(dx, dy, dotSize, dotSize);
      }
    }

    ctx.font = `${compact ? 9 : 10}px "JetBrains Mono", monospace`;
    ctx.fillStyle = `rgba(122, 216, 197, ${(0.35 + 0.55 * t2).toFixed(3)})`;
    ctx.fillText("×4,806 EMU SETS // FLEET MATRIX", z2Start, h - 4);

    // Connector dashed arrow 2 -> 3
    const c23 = smoothstep(0.60, 0.76, p);
    if (c23 > 0.02) {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = `rgba(244, 174, 96, ${(0.52 * c23).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(z2End + 4, midY - 4);
      ctx.lineTo(z2End + 4 + (z3Start - z2End - 8) * c23, midY - 4);
      ctx.stroke();
      ctx.restore();
    }

    // ---- ZONE 3: 48,000 km Orbital Arc (1.2x Earth Equator) ----
    const t3 = smoothstep(0.64, 1.0, p);
    const arcW = Math.max(60, z3End - z3Start);
    const p0x = z3Start;
    const p0y = midY + 14;
    const cpx = z3Start + arcW * 0.52;
    const cpy = midY - (compact ? 32 : 46);
    const p1x = z3End;
    const p1y = midY - 6;

    // Ghost full orbital guide
    ctx.save();
    ctx.strokeStyle = "rgba(226, 240, 236, 0.10)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(p0x, p0y);
    ctx.quadraticCurveTo(cpx, cpy, p1x, p1y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Progressive luminous amber orbital arc
    if (t3 > 0.01) {
      const steps = 32;
      const maxStep = Math.max(1, Math.floor(steps * t3));
      const quadAt = (u) => {
        const inv = 1 - u;
        return [
          inv * inv * p0x + 2 * inv * u * cpx + u * u * p1x,
          inv * inv * p0y + 2 * inv * u * cpy + u * u * p1y,
        ];
      };

      ctx.strokeStyle = "rgba(229, 141, 53, 0.28)";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i <= maxStep; i++) {
        const [x, y] = quadAt((i / steps) * (t3 / (maxStep / steps)));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = "#F4AE60";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i <= maxStep; i++) {
        const [x, y] = quadAt((i / steps) * (t3 / (maxStep / steps)));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      const [tipX, tipY] = quadAt(t3);
      ctx.beginPath();
      ctx.arc(tipX, tipY, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = "#FFF3D6";
      ctx.fill();
    }

    ctx.font = `${compact ? 9 : 10}px "JetBrains Mono", monospace`;
    ctx.fillStyle = `rgba(244, 174, 96, ${(0.35 + 0.62 * t3).toFixed(3)})`;
    ctx.fillText("48,000 KM · 1.2× EQUATOR", z3Start, h - 4);
    ctx.restore();
  }

  function tick(now) {
    if (!inView) {
      rafId = 0;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    if (!reduced) {
      currentP = adaptiveDamp(currentP, targetP, 11, 30, dt, 0.45);
    } else {
      currentP = 1;
    }
    draw();
    if (Math.abs(targetP - currentP) > 0.0008) {
      rafId = requestAnimationFrame(tick);
    } else {
      currentP = targetP;
      draw();
      rafId = 0;
    }
  }

  function schedule() {
    updateScroll();
    if (inView && !rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  window.addEventListener("scroll", schedule, { passive: true });
  const io = new IntersectionObserver(
    (entries) => {
      inView = entries[0].isIntersecting;
      if (inView) {
        schedule();
      } else {
        updateScroll();
        currentP = targetP;
        draw();
      }
    },
    { threshold: 0.01 }
  );
  io.observe(section);

  resize();
  updateScroll();
  draw();

  return { resize };
}
