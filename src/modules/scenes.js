import { motionPreference, onMotionChange } from "./scrollEngine.js?v=20261216f";
import { HSR_CORRIDORS } from "../data/corridors.js?v=20261216f";
import { isPageHidden, onPageVisibilityChange } from "../utils/lifecycle.js?v=20261216f";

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
  let reducedMotion = motionPreference().matches;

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
      visible = entries.at(-1).isIntersecting;
      if (visible && !reducedMotion && !isPageHidden() && !rafId) rafId = requestAnimationFrame(loop);
      else if (!visible && rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    { threshold: 0.05 }
  );
  obs.observe(canvas);

  onMotionChange((reduced) => {
    reducedMotion = reduced;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    draw(false);
    if (visible && !reduced && !isPageHidden()) rafId = requestAnimationFrame(loop);
  });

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

import { buildReachabilityIndex, hasConsistentEndpoints } from "../algorithms/topology.js?v=20261216f";
import { displayCityName, getLang, onLanguageChange } from "../utils/i18n.js?v=20261216f";
import { escapeHtml } from "../utils/safeDom.js?v=20261216f";

// Chapter 10. A national statistic never implies an east/west corridor.
export function initConstellationScene(data, chinaGeo) {
  const canvas = document.getElementById("constellationCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const chinaRings = extractChinaRings(chinaGeo);
  const cities = data.C;
  const cards = [...document.querySelectorAll("#constellation button[data-insight]")];
  const mapKey = document.getElementById("constellationKey");
  const cityByName = new Map(cities.map((c) => [c.n, c]));
  const drawable = data.L.filter((d) => d.d !== 0 && d.a && d.b && hasConsistentEndpoints(d, cityByName));
  const mapSegments = {
    speed: drawable.filter((d) => d.sp >= 350),
    phase: drawable.filter((d) => d.y >= 2014 && d.y <= 2019),
  };
  const reach = buildReachabilityIndex(data);
  const zheng = reach.summaries.find((s) => s.name === "郑州市");
  const within4h = zheng.destinations.filter((d) => d.hours <= 4 && d.coord);
  let pinned = null;
  let active = null;
  let captions;
  let w = 0,
    h = 0,
    dpr = 1;

  // Compute exact stats for the 3 micro-visualizations
  const totalKm = data.L.reduce((s, d) => s + (d.km || 0), 0);
  const km350 = data.L.filter((d) => d.sp >= 350).reduce((s, d) => s + (d.km || 0), 0);
  const km250 = data.L.filter((d) => d.sp >= 250 && d.sp < 350).reduce((s, d) => s + (d.km || 0), 0);
  const share350 = totalKm ? (km350 / totalKm) * 100 : 0;
  const share250 = totalKm ? (km250 / totalKm) * 100 : 0;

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
      <g font-family="JetBrains Mono, monospace" font-size="11.5" fill="#B5CBC6">
        <circle cx="104" cy="34" r="3" fill="#7AD8C5"/>
        <text x="112" y="38">≥350 km/h · ${share350.toFixed(1)}%</text>
        <circle cx="104" cy="56" r="3" fill="#E58D35"/>
        <text x="112" y="60">250–310 km/h · ${share250.toFixed(1)}%</text>
        <circle cx="104" cy="78" r="3" fill="#9BB0AC"/>
        <text x="112" y="82">200 km/h · ${(100 - share350 - share250).toFixed(1)}%</text>
      </g>
    </svg>`;

  // Render Mini SVG 2: Annual Growth Phase Sparkline
  const A = data.A;
  // Match chapter 11's endpoint difference over the five-year interval.
  const start = A.find((d) => d.y === 2014);
  const end = A.find((d) => d.y === 2019);
  const avgKm = Math.round((end.km - start.km) * 10000 / (end.y - start.y));
  const fmt = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
  document.getElementById("fcPeakRate").textContent = fmt(avgKm);
  document.getElementById("fcHubCount").textContent = zheng.c4;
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
            `<text x="${p[0].toFixed(1)}" y="${(p[1] - 8).toFixed(1)}" text-anchor="middle" fill="#EEF4F2" font-family="JetBrains Mono, monospace" font-size="11">${p[2]}</text>`
        )
        .join("")}
      <text x="14" y="100" fill="#9BB0AC" font-family="JetBrains Mono, monospace" font-size="11">2008</text>
      <text x="226" y="100" text-anchor="end" fill="#9BB0AC" font-family="JetBrains Mono, monospace" font-size="11">2024</text>
    </svg>`;

  // Render Mini SVG 3: Central Hub Radial Star Constellation (generous label clearance)
  const hubs = data.HUB.slice(0, 6);
  const hcx = 132,
    hcy = 54;
  function drawHubs() {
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
          `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anchor}" fill="#B5CBC6" font-family="Space Grotesk, sans-serif" font-size="11.5">${escapeHtml(displayCityName(hb.n))} ${hb.c4}</text>`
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

  }

  // True aspect-correct projection centered on China (cos(35°) longitudinal scaling)
  function project(lon, lat) {
    const cos35 = 0.81915;
    const dx = (lon - 104.5) * cos35;
    const dy = 35.8 - lat;
    const scale = Math.min(w / 55, h / 40);
    return [w * 0.5 + dx * scale, h * 0.5 + dy * scale];
  }

  function draw() {
    if (!w || !h) return;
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

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const c of HSR_CORRIDORS) {
      ctx.beginPath();
      c.pts.forEach(([lon, lat], i) => {
        const [x, y] = project(lon, lat);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = active ? "rgba(120,148,144,0.16)"
        : c.tier === "primary" ? "rgba(122,216,197,0.65)" : "rgba(156,188,182,0.36)";
      ctx.lineWidth = c.tier === "primary" ? 1.45 : 0.9;
      ctx.stroke();
    }

    // Segment positions are schematic endpoint chords. Keep the complete ledger in the totals.
    if (mapSegments[active]) {
      ctx.strokeStyle = "#F4AE60";
      ctx.lineWidth = w < 640 ? 1.5 : 2.4;
      ctx.beginPath();
      for (const segment of mapSegments[active]) {
        ctx.moveTo(...project(...segment.a));
        ctx.lineTo(...project(...segment.b));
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

    // Dashed arcs encode matrix reachability, never a direct rail alignment.
    if (active === "hub") {
      const [x, y] = project(...zheng.coord);
      ctx.save();
      ctx.lineWidth = w < 640 ? 1 : 1.6;
      for (const d of within4h) {
        const [u, v] = project(...d.coord);
        ctx.strokeStyle = "rgba(244,174,96,0.86)";
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo((x + u) / 2 - (v - y) * 0.25, (y + v) / 2 + (u - x) * 0.25, u, v);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(u, v, w < 640 ? 2.2 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = "#F4AE60";
        ctx.fill();
      }
      ctx.setLineDash([]);
      ctx.fillStyle = "#E6F2EF";
      ctx.beginPath();
      ctx.arc(x, y, w < 640 ? 3.5 : 5, 0, Math.PI * 2);
      ctx.fill();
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

  function showInsight(key) {
    active = key;
    mapKey.textContent = captions[key]?.map || captions.overview;
    mapKey.classList.toggle("is-highlighted", Boolean(key));
    for (const card of cards) {
      const id = card.dataset.insight;
      card.classList.toggle("is-highlighted", id === key);
      card.setAttribute("aria-pressed", String(id === pinned));
      card.querySelector(".fc-detail").textContent = id === key ? captions[id].detail : captions[id].context;
    }
    draw();
  }

  function updateCaptions() {
    const tr = (zh, en, fr) => ({ zh, en, fr })[getLang()];
    document.getElementById("constellationTitle").textContent = tr("复杂路网，", "One network,", "Un réseau,");
    document.getElementById("constellationSubtitle").textContent = tr("三维结构洞察。", "three dimensions.", "trois dimensions.");
    document.querySelector("#constellation .fc-big small").textContent = tr("城", "hubs", "pôles");
    captions = {
      overview: tr("全国高铁骨架示意", "National rail corridors", "Grands axes ferroviaires"),
      speed: {
        title: tr("速率层级", "Speed tiers", "Vitesses"),
        label: tr("≥350 km/h 骨干里程占比", "Share at ≥350 km/h", "Part à ≥350 km/h"),
        map: tr("≥350 km/h · 区段示意", "Segments at ≥350 km/h", "Tronçons à ≥350 km/h"),
        context: tr(`台账累计 · ${data.L.length} 条区段`, `Registry · ${data.L.length} segments`, `Registre · ${data.L.length} tronçons`),
        detail: `${fmt(km350)} / ${fmt(totalKm)} km`,
      },
      phase: {
        title: tr("阶段增速", "Network growth", "Croissance"),
        label: tr("成网期年均增量 km/年", "Growth in km/year", "Gain en km/an"),
        map: tr("2014–2019 · 开通区段示意", "Openings in 2014–2019", "Ouvertures 2014–2019"),
        context: tr("2008–2024 · 年度新增里程", "2008–2024 · Annual additions", "2008–2024 · Ajouts annuels"),
        detail: `2014–2019 · ${fmt(start.km * 10000)} → ${fmt(end.km * 10000)} km`,
      },
      hub: {
        title: tr("中原枢纽辐射", "Hub reach", "Rayonnement"),
        label: tr("郑州 4 小时可达省会", "Within 4 h of Zhengzhou", "À 4 h de Zhengzhou"),
        map: tr("郑州 · 4 小时可达关系", "4 h reach from Zhengzhou", "Accessibilité à 4 h de Zhengzhou"),
        context: tr("4 小时可达枢纽数 · 前六位", "Top 6 hubs by 4 h reach", "Six premiers pôles à 4 h"),
        detail: tr(
          `≤2 小时 · ${zheng.c2} 城 / 2–4 小时 · ${zheng.c2to4} 城`,
          `${zheng.c2} cities in ≤2 h · ${zheng.c2to4} in 2–4 h`,
          `${zheng.c2} villes en ≤2 h · ${zheng.c2to4} en 2–4 h`
        ),
      },
    };
    cards.forEach((card, i) => {
      const copy = captions[card.dataset.insight];
      card.querySelector(".fc-head .mono").textContent = `0${i + 1} // ${copy.title}`;
      card.querySelector(".fc-label").textContent = copy.label;
    });
    drawHubs();
    showInsight(active);
  }

  cards.forEach((card) => {
    const key = card.dataset.insight;
    card.addEventListener("pointerenter", (event) => {
      if (!pinned && event.pointerType === "mouse") showInsight(key);
    });
    card.addEventListener("pointerleave", () => {
      if (!pinned && active === key) showInsight(null);
    });
    card.addEventListener("click", () => {
      pinned = pinned === key ? null : key;
      showInsight(pinned);
    });
    card.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && active) {
        event.preventDefault();
        pinned = null;
        showInsight(null);
      }
    });
  });

  updateCaptions();
  onLanguageChange(updateCaptions);
  new ResizeObserver(resize).observe(canvas);
  resize();
}
