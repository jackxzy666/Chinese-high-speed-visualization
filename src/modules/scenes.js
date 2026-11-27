import { fmtNum } from "../data/loader.js";

/**
 * Act 2: Tilted 3D Perspective Rail Corridor Field sitting behind ORVION 3+1 stepped metric grid.
 */
export function initManifestoScene(data) {
  const canvas = document.getElementById("manifestoCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const trunkLines = data.L.filter((d) => d.d !== 0 && d.a && d.b && d.sp >= 250);
  const hubs = data.C.filter((c) => c.lvl === "直辖市" || c.lvl === "省会");

  const pulses = Array.from({ length: 24 }, (_, i) => ({
    idx: Math.floor((i * trunkLines.length) / 24),
    t: Math.random(),
    speed: 0.004 + Math.random() * 0.004,
  }));

  let w = 0,
    h = 0,
    dpr = 1,
    rafId = null,
    visible = false;

  // Perspective camera projection (tilted orbital pass over Eastern/Central China)
  function proj3D(lon, lat) {
    const nx = (lon - 108) / 24; // centered on Central-East China
    const ny = (34.5 - lat) / 17;
    const z = ny + 1.85;
    const scale = 1.65 / Math.max(0.55, z);
    const sx = w * 0.56 + nx * w * 0.55 * scale;
    const sy = h * 0.44 + (ny * 0.65) * h * scale;
    return [sx, sy, Math.min(1, Math.max(0.15, scale * 0.72))];
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = rect.width;
    h = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(false);
  }

  function draw(advance) {
    ctx.clearRect(0, 0, w, h);

    // Perspective horizon grid
    ctx.strokeStyle = "rgba(200, 224, 218, 0.06)";
    ctx.lineWidth = 1;
    for (let lon = 88; lon <= 128; lon += 4) {
      const a = proj3D(lon, 18);
      const b = proj3D(lon, 50);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
    for (let lat = 20; lat <= 48; lat += 4) {
      const a = proj3D(88, lat);
      const b = proj3D(128, lat);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }

    // Rail corridors in perspective
    ctx.lineCap = "round";
    for (const seg of trunkLines) {
      const a = proj3D(seg.a[0], seg.a[1]);
      const b = proj3D(seg.b[0], seg.b[1]);
      const depth = (a[2] + b[2]) * 0.5;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.strokeStyle =
        seg.sp >= 350
          ? `rgba(216, 240, 234, ${(depth * 0.62).toFixed(2)})`
          : `rgba(128, 152, 148, ${(depth * 0.3).toFixed(2)})`;
      ctx.lineWidth = seg.sp >= 350 ? 1.45 * depth : 0.85 * depth;
      ctx.stroke();
    }

    // Capital beacons
    for (const c of hubs) {
      const p = proj3D(c.x, c.yy);
      ctx.beginPath();
      ctx.arc(p[0], p[1], 2.2 * p[2] + 0.8, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(244, 250, 248, 0.85)";
      ctx.fill();
    }

    // Amber pulses
    if (!reducedMotion) {
      for (const p of pulses) {
        if (advance) {
          p.t += p.speed;
          if (p.t > 1) {
            p.t = 0;
            p.idx = Math.floor(Math.random() * trunkLines.length);
          }
        }
        const seg = trunkLines[p.idx];
        if (!seg) continue;
        const a = proj3D(seg.a[0], seg.a[1]);
        const b = proj3D(seg.b[0], seg.b[1]);
        const x = a[0] + (b[0] - a[0]) * p.t;
        const y = a[1] + (b[1] - a[1]) * p.t;
        const grad = ctx.createRadialGradient(x, y, 0, x, y, 7);
        grad.addColorStop(0, "rgba(255, 224, 178, 0.95)");
        grad.addColorStop(0.45, "rgba(229, 141, 53, 0.52)");
        grad.addColorStop(1, "rgba(229, 141, 53, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function loop() {
    if (!visible) return;
    draw(true);
    rafId = requestAnimationFrame(loop);
  }

  const obs = new IntersectionObserver(
    (entries) => {
      visible = entries[0].isIntersecting;
      if (visible && !reducedMotion && !rafId) rafId = requestAnimationFrame(loop);
      else if (!visible && rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    { threshold: 0.05 }
  );
  obs.observe(canvas);

  window.addEventListener("resize", resize);
  resize();
}

/**
 * Act 3: Behance-style Full-Bleed Constellation Canvas + 3 Staggered Floating Cards with live regional highlight.
 */
export function initConstellationScene(data) {
  const canvas = document.getElementById("constellationCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const segs = data.L.filter((d) => d.d !== 0 && d.a && d.b);
  const cities = data.C;
  let activeRegion = null; // "east" | "west" | "central" | null
  let w = 0,
    h = 0,
    dpr = 1;

  // Compute exact stats for the 3 micro-visualizations
  const totalKm = data.L.reduce((s, d) => s + (d.km || 0), 0);
  const km350 = data.L.filter((d) => d.sp >= 350).reduce((s, d) => s + (d.km || 0), 0);
  const km250 = data.L.filter((d) => d.sp >= 250 && d.sp < 350).reduce((s, d) => s + (d.km || 0), 0);
  const share350 = totalKm ? (km350 / totalKm) * 100 : 50.5;
  const share250 = totalKm ? (km250 / totalKm) * 100 : 35.0;

  const shareEl = document.getElementById("fcHighSpeedShare");
  if (shareEl) shareEl.textContent = `${share350.toFixed(1)}%`;

  // Render Mini SVG 1: Concentric Orbital Speed Rings
  const c1 = 2 * Math.PI * 38;
  const c2 = 2 * Math.PI * 26;
  document.getElementById("miniSpeedViz").innerHTML = `
    <svg viewBox="0 0 220 104" width="220" height="104" aria-hidden="true">
      <g transform="translate(56,52) rotate(-90)">
        <circle r="38" fill="none" stroke="rgba(226,240,236,0.08)" stroke-width="4.5"/>
        <circle r="38" fill="none" stroke="#7AD8C5" stroke-width="4.5" stroke-linecap="round"
          stroke-dasharray="${c1.toFixed(1)}" stroke-dashoffset="${(c1 * (1 - share350 / 100)).toFixed(1)}"/>
        <circle r="26" fill="none" stroke="rgba(226,240,236,0.07)" stroke-width="3.5"/>
        <circle r="26" fill="none" stroke="#E58D35" stroke-width="3.5" stroke-linecap="round"
          stroke-dasharray="${c2.toFixed(1)}" stroke-dashoffset="${(c2 * (1 - share250 / 100)).toFixed(1)}"/>
      </g>
      <g font-family="JetBrains Mono, monospace" font-size="10" fill="#98ABA7">
        <circle cx="116" cy="34" r="3" fill="#7AD8C5"/>
        <text x="125" y="38">≥350 km/h · ${share350.toFixed(1)}%</text>
        <circle cx="116" cy="56" r="3" fill="#E58D35"/>
        <text x="125" y="60">250–310 · ${share250.toFixed(1)}%</text>
        <circle cx="116" cy="78" r="3" fill="#465756"/>
        <text x="125" y="82">200 km/h · ${(100 - share350 - share250).toFixed(1)}%</text>
      </g>
    </svg>`;

  // Render Mini SVG 2: Annual Growth Phase Sparkline
  const A = data.A;
  const maxNew = Math.max(...A.map((d) => d.new));
  const pts = A.map((d, i) => {
    const x = 14 + (i / (A.length - 1)) * 212;
    const y = 86 - (d.new / maxNew) * 66;
    return [x, y, d.y, d.new];
  });
  const poly = pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = `14,88 ${poly} 226,88`;
  const peakPts = pts.filter((p) => p[2] === 2014 || p[2] === 2019);

  document.getElementById("miniPhaseViz").innerHTML = `
    <svg viewBox="0 0 240 104" width="240" height="104" aria-hidden="true">
      <defs>
        <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="rgba(229,141,53,0.34)"/>
          <stop offset="100%" stop-color="rgba(229,141,53,0)"/>
        </linearGradient>
      </defs>
      <polygon points="${area}" fill="url(#sparkFill)"/>
      <polyline points="${poly}" fill="none" stroke="#F4AE60" stroke-width="1.8"/>
      ${peakPts
        .map(
          (p) =>
            `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.5" fill="#F4AE60"/>` +
            `<text x="${p[0].toFixed(1)}" y="${(p[1] - 8).toFixed(1)}" text-anchor="middle" fill="#EEF4F2" font-family="JetBrains Mono, monospace" font-size="9">${p[2]}</text>`
        )
        .join("")}
      <text x="14" y="100" fill="#5D706D" font-family="JetBrains Mono, monospace" font-size="9">2008</text>
      <text x="226" y="100" text-anchor="end" fill="#5D706D" font-family="JetBrains Mono, monospace" font-size="9">2024</text>
    </svg>`;

  // Render Mini SVG 3: Central Hub Radial Star Constellation
  const hubs = data.HUB.slice(0, 6);
  const cx = 120,
    cy = 52;
  const spokes = hubs
    .map((hb, idx) => {
      const ang = (idx / hubs.length) * Math.PI * 2 - Math.PI / 2;
      const r = 34;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      const tx = cx + Math.cos(ang) * (r + 16);
      const ty = cy + Math.sin(ang) * (r + 12) + 3;
      return (
        `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(122,216,197,0.45)" stroke-width="1"/>` +
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="${idx === 0 ? "#F4AE60" : "#E6F2EF"}"/>` +
        `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" fill="#98ABA7" font-family="Space Grotesk, sans-serif" font-size="9.5">${hb.n} ${hb.c4}</text>`
      );
    })
    .join("");

  document.getElementById("miniHubViz").innerHTML = `
    <svg viewBox="0 0 240 104" width="240" height="104" aria-hidden="true">
      <circle cx="${cx}" cy="${cy}" r="34" fill="none" stroke="rgba(226,240,236,0.08)" stroke-dasharray="2 4"/>
      <circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="rgba(226,240,236,0.08)"/>
      ${spokes}
      <circle cx="${cx}" cy="${cy}" r="5" fill="#7AD8C5"/>
    </svg>`;

  // Check if segment belongs to hovered focus region
  function inRegion(seg, region) {
    if (!region) return false;
    const mx = (seg.a[0] + seg.b[0]) * 0.5;
    const my = (seg.a[1] + seg.b[1]) * 0.5;
    if (region === "east") return mx >= 114 && my >= 28 && my <= 41 && seg.sp >= 350;
    if (region === "west") return mx < 109 || my > 41;
    if (region === "central") return mx >= 108 && mx <= 119 && my >= 29 && my <= 37;
    return false;
  }

  function project(lon, lat) {
    const nx = (lon - 73.5) / 61.5;
    const ny = 1 - (lat - 17.5) / 36.3;
    const aspect = 1.38;
    const mapH = Math.min(h * 0.88, w * 0.72);
    const mapW = mapH * aspect;
    const ox = (w - mapW) * 0.48;
    const oy = (h - mapH) * 0.52;
    return [ox + nx * mapW, oy + ny * mapH];
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);

    // Dot matrix backdrop
    ctx.fillStyle = "rgba(180, 210, 204, 0.08)";
    for (let x = 24; x < w; x += 36) {
      for (let y = 24; y < h; y += 36) {
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // All network edges
    ctx.lineCap = "round";
    for (const seg of segs) {
      const a = project(seg.a[0], seg.a[1]);
      const b = project(seg.b[0], seg.b[1]);
      const hi = inRegion(seg, activeRegion);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      if (hi) {
        ctx.strokeStyle = "rgba(244, 174, 96, 0.78)";
        ctx.lineWidth = 1.75;
      } else {
        ctx.strokeStyle = activeRegion
          ? "rgba(120, 145, 142, 0.14)"
          : "rgba(156, 188, 182, 0.25)";
        ctx.lineWidth = seg.sp >= 350 ? 1.15 : 0.75;
      }
      ctx.stroke();
    }

    // City dots
    for (const c of cities) {
      const p = project(c.x, c.yy);
      const major = c.lvl === "直辖市" || c.lvl === "省会";
      ctx.beginPath();
      ctx.arc(p[0], p[1], major ? 2.2 : 1.1, 0, Math.PI * 2);
      ctx.fillStyle = major
        ? "rgba(226, 242, 238, 0.65)"
        : "rgba(130, 152, 148, 0.32)";
      ctx.fill();
    }

    // Target reticle on hovered region focal point
    if (activeRegion) {
      const foci = {
        east: [118.8, 34.5],
        west: [103.8, 36.0],
        central: [113.65, 34.75],
      };
      const fp = project(...foci[activeRegion]);
      ctx.save();
      ctx.strokeStyle = "rgba(244, 174, 96, 0.72)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(fp[0], fp[1], 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(fp[0], fp[1], 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = rect.width;
    h = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  document.querySelectorAll(".float-card[data-region]").forEach((card) => {
    card.addEventListener("mouseenter", () => {
      activeRegion = card.dataset.region;
      draw();
    });
    card.addEventListener("mouseleave", () => {
      activeRegion = null;
      draw();
    });
  });

  window.addEventListener("resize", resize);
  resize();
}
