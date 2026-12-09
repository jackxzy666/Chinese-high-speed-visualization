import { HSR_CORRIDORS } from "../data/corridors.js?v=20261209d";
import { isPageHidden, onPageVisibilityChange } from "../utils/lifecycle.js?v=20261209d";

function extractChinaRings(chinaGeo) {
  const rings = [];
  if (!chinaGeo || !Array.isArray(chinaGeo.features)) return rings;
  for (const feat of chinaGeo.features) {
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === "Polygon") {
      for (const r of geom.coordinates) rings.push(r);
    } else if (geom.type === "MultiPolygon") {
      for (const p of geom.coordinates) {
        for (const r of p) rings.push(r);
      }
    }
  }
  return rings;
}

/**
 * Act 2: Tilted 3D Perspective China Rail Corridor Field sitting behind ORVION 3+1 stepped metric grid.
 * Uses clean MNR China border + verified "八纵八横" backbone corridors (zero chaotic chords).
 */
export function initManifestoScene(data, chinaGeo) {
  const canvas = document.getElementById("manifestoCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const chinaRings = extractChinaRings(chinaGeo);
  const hubs = data.C.filter((c) => c.lvl === "直辖市" || c.lvl === "省会");
  const primaryRoutes = HSR_CORRIDORS.filter((c) => c.tier === "primary");

  const pulses = Array.from({ length: 18 }, (_, i) => ({
    route: primaryRoutes[i % primaryRoutes.length],
    t: (i * 0.29) % 1,
    speed: 0.0025 + (i % 4) * 0.0006,
  }));

  let w = 0,
    h = 0,
    dpr = 1,
    rafId = null,
    visible = false;

  // True isotropic aspect-correct projection (zero horizontal stretching or vertical flattening!)
  function projMap(lon, lat) {
    const cos35 = 0.81915;
    const dx = (lon - 104.5) * cos35;
    const dy = 35.6 - lat;
    const scale = Math.min(w / 58, h / 39) * 0.96;
    const sx = w * 0.56 + dx * scale;
    const sy = h * 0.52 + dy * scale;
    return [sx, sy, 1];
  }

  function sampleRoute(pts, t) {
    const idxF = Math.max(0, Math.min(1, t)) * (pts.length - 1);
    const i0 = Math.floor(idxF);
    const i1 = Math.min(pts.length - 1, i0 + 1);
    const f = idxF - i0;
    return [
      pts[i0][0] + (pts[i1][0] - pts[i0][0]) * f,
      pts[i0][1] + (pts[i1][1] - pts[i0][1]) * f,
    ];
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

    // Subtle architectural coordinate grid
    ctx.strokeStyle = "rgba(200, 224, 218, 0.05)";
    ctx.lineWidth = 1;
    for (let lon = 76; lon <= 136; lon += 6) {
      const a = projMap(lon, 16);
      const b = projMap(lon, 54);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
    for (let lat = 18; lat <= 54; lat += 6) {
      const a = projMap(74, lat);
      const b = projMap(136, lat);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }

    // Aspect-correct MNR China territory contour
    ctx.strokeStyle = "rgba(156, 206, 198, 0.18)";
    ctx.fillStyle = "rgba(18, 38, 42, 0.42)";
    ctx.lineWidth = 0.7;
    for (const ring of chinaRings) {
      if (ring.length < 10) continue;
      ctx.beginPath();
      for (let i = 0; i < ring.length; i += 2) {
        const p = projMap(ring[i][0], ring[i][1]);
        if (i === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Clean "八纵八横" rail corridors
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const c of HSR_CORRIDORS) {
      ctx.beginPath();
      for (let i = 0; i < c.pts.length; i++) {
        const p = projMap(c.pts[i][0], c.pts[i][1]);
        if (i === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
      ctx.strokeStyle =
        c.tier === "primary"
          ? "rgba(176, 236, 224, 0.68)"
          : "rgba(128, 166, 160, 0.34)";
      ctx.lineWidth = c.tier === "primary" ? 1.4 : 0.85;
      ctx.stroke();
    }

    // Capital beacons
    for (const c of hubs) {
      const p = projMap(c.x, c.yy);
      ctx.beginPath();
      ctx.arc(p[0], p[1], 2.0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(244, 250, 248, 0.85)";
      ctx.fill();
    }

    // Amber pulses
    if (!reducedMotion) {
      for (const p of pulses) {
        if (advance) {
          p.t = (p.t + p.speed) % 1;
        }
        const [lon, lat] = sampleRoute(p.route.pts, p.t);
        const [x, y] = projMap(lon, lat);
        const grad = ctx.createRadialGradient(x, y, 0, x, y, 6.5);
        grad.addColorStop(0, "rgba(255, 224, 178, 0.95)");
        grad.addColorStop(0.45, "rgba(229, 141, 53, 0.52)");
        grad.addColorStop(1, "rgba(229, 141, 53, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function loop() {
    if (!visible || isPageHidden()) {
      rafId = null;
      return;
    }
    draw(true);
    rafId = requestAnimationFrame(loop);
  }

  const obs = new IntersectionObserver(
    (entries) => {
      visible = entries[0].isIntersecting;
      if (visible && !reducedMotion && !isPageHidden() && !rafId) rafId = requestAnimationFrame(loop);
      else if (!visible && rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    { threshold: 0.05 }
  );
  obs.observe(canvas);

  onPageVisibilityChange((hidden) => {
    if (hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else if (visible && !reducedMotion && !rafId) {
      rafId = requestAnimationFrame(loop);
    }
  });

  window.addEventListener("resize", resize);
  resize();
}

/**
 * Act 4: Behance-style Full-Bleed Constellation Canvas + 3 Staggered Floating Cards with live regional highlight.
 * Renders MNR China map silhouette + aspect-correct clean "八纵八横" corridors.
 */
export function initConstellationScene(data, chinaGeo) {
  const canvas = document.getElementById("constellationCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const chinaRings = extractChinaRings(chinaGeo);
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

  // Render Mini SVG 1: Concentric Orbital Speed Rings (wide viewBox so "%" never clips)
  const c1 = 2 * Math.PI * 36;
  const c2 = 2 * Math.PI * 24;
  document.getElementById("miniSpeedViz").innerHTML = `
    <svg viewBox="0 0 256 104" width="256" height="104" aria-hidden="true">
      <g transform="translate(50,52) rotate(-90)">
        <circle r="36" fill="none" stroke="rgba(226,240,236,0.08)" stroke-width="4.5"/>
        <circle r="36" fill="none" stroke="#7AD8C5" stroke-width="4.5" stroke-linecap="round"
          stroke-dasharray="${c1.toFixed(1)}" stroke-dashoffset="${(c1 * (1 - share350 / 100)).toFixed(1)}"/>
        <circle r="24" fill="none" stroke="rgba(226,240,236,0.07)" stroke-width="3.5"/>
        <circle r="24" fill="none" stroke="#E58D35" stroke-width="3.5" stroke-linecap="round"
          stroke-dasharray="${c2.toFixed(1)}" stroke-dashoffset="${(c2 * (1 - share250 / 100)).toFixed(1)}"/>
      </g>
      <g font-family="JetBrains Mono, monospace" font-size="9.5" fill="#98ABA7">
        <circle cx="104" cy="34" r="3" fill="#7AD8C5"/>
        <text x="112" y="38">≥350 km/h · ${share350.toFixed(1)}%</text>
        <circle cx="104" cy="56" r="3" fill="#E58D35"/>
        <text x="112" y="60">250–310 · ${share250.toFixed(1)}%</text>
        <circle cx="104" cy="78" r="3" fill="#465756"/>
        <text x="112" y="82">200 km/h · ${(100 - share350 - share250).toFixed(1)}%</text>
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

  // Render Mini SVG 3: Central Hub Radial Star Constellation (generous label clearance)
  const hubs = data.HUB.slice(0, 6);
  const hcx = 132,
    hcy = 54;
  const spokes = hubs
    .map((hb, idx) => {
      const ang = (idx / hubs.length) * Math.PI * 2 - Math.PI / 2;
      const r = 28;
      const x = hcx + Math.cos(ang) * r;
      const y = hcy + Math.sin(ang) * r;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const tx = hcx + cosA * (r + 22);
      const ty = hcy + sinA * (r + 15) + 3;
      const anchor = Math.abs(cosA) < 0.2 ? "middle" : cosA > 0 ? "start" : "end";
      return (
        `<line x1="${hcx}" y1="${hcy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(122,216,197,0.45)" stroke-width="1"/>` +
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.0" fill="${idx === 0 ? "#F4AE60" : "#E6F2EF"}"/>` +
        `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anchor}" fill="#98ABA7" font-family="Space Grotesk, sans-serif" font-size="9.5">${hb.n} ${hb.c4}</text>`
      );
    })
    .join("");

  document.getElementById("miniHubViz").innerHTML = `
    <svg viewBox="0 0 264 108" width="264" height="108" aria-hidden="true">
      <circle cx="${hcx}" cy="${hcy}" r="28" fill="none" stroke="rgba(226,240,236,0.08)" stroke-dasharray="2 4"/>
      <circle cx="${hcx}" cy="${hcy}" r="15" fill="none" stroke="rgba(226,240,236,0.08)"/>
      ${spokes}
      <circle cx="${hcx}" cy="${hcy}" r="4.5" fill="#7AD8C5"/>
    </svg>`;

  // True aspect-correct projection centered on China (cos(35°) longitudinal scaling)
  function project(lon, lat) {
    const cos35 = 0.81915;
    const dx = (lon - 104.5) * cos35;
    const dy = 35.8 - lat;
    const scale = Math.min(w / 62, h / 43) * 0.92;
    return [w * 0.49 + dx * scale, h * 0.52 + dy * scale];
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);

    // Dot matrix backdrop
    ctx.fillStyle = "rgba(180, 210, 204, 0.075)";
    for (let x = 24; x < w; x += 36) {
      for (let y = 24; y < h; y += 36) {
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // Subtle MNR China national & provincial silhouette
    ctx.fillStyle = "rgba(14, 28, 32, 0.46)";
    ctx.strokeStyle = "rgba(164, 210, 202, 0.16)";
    ctx.lineWidth = 0.8;
    for (const ring of chinaRings) {
      if (ring.length < 8) continue;
      ctx.beginPath();
      for (let i = 0; i < ring.length; i++) {
        const p = project(ring[i][0], ring[i][1]);
        if (i === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Clean "八纵八横" backbone corridors with regional hover focus
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const c of HSR_CORRIDORS) {
      const hi = activeRegion && c.region === activeRegion;
      ctx.beginPath();
      for (let i = 0; i < c.pts.length; i++) {
        const p = project(c.pts[i][0], c.pts[i][1]);
        if (i === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
      if (hi) {
        ctx.strokeStyle = "rgba(244, 174, 96, 0.86)";
        ctx.lineWidth = 2.0;
      } else {
        ctx.strokeStyle = activeRegion
          ? "rgba(120, 148, 144, 0.18)"
          : c.tier === "primary"
          ? "rgba(122, 216, 197, 0.46)"
          : "rgba(156, 188, 182, 0.28)";
        ctx.lineWidth = c.tier === "primary" ? 1.35 : 0.9;
      }
      ctx.stroke();
    }

    // City dots
    for (const c of cities) {
      const p = project(c.x, c.yy);
      const major = c.lvl === "直辖市" || c.lvl === "省会";
      ctx.beginPath();
      ctx.arc(p[0], p[1], major ? 2.2 : 1.0, 0, Math.PI * 2);
      ctx.fillStyle = major
        ? "rgba(226, 242, 238, 0.72)"
        : "rgba(130, 152, 148, 0.28)";
      ctx.fill();
    }

    // Target reticle on hovered region focal point
    if (activeRegion) {
      const foci = {
        east: [119.2, 32.8],
        west: [103.8, 35.8],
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
