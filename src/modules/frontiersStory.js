/**
 * Act 6: 360vh Sticky Scrollytelling Theatre —
 * "跨越胡焕庸线与四极疆域 · Geographic Extremes, Hu Huanyong Line & 12 Autonomous Prefectures"
 *
 * Beat 0 (0.00–0.34): 四极疆域 — Orbital target lock onto North (伊春 47.73°N), South (三亚 18.25°N),
 *                     West (博尔塔拉 82.07°E), East (双鸭山 131.15°E) spanning 29.5° lat × 49.1° lon.
 * Beat 1 (0.34–0.69): 跨越胡焕庸线 — Draws Black-River-to-Tengchong demographic divide;
 *                     compares 238 eastern vs 46 western HSR cities across 2008-2026.
 * Beat 2 (0.69–1.00): 十二民族自治州入网 — Pulses all 12 autonomous prefectures in real opening order (2013-2025).
 */

import { motionPreference, onMotionChange, adaptiveDamp, bindStoryTabs, clamp, lerp, plateauBeat, smoothstep } from "./scrollEngine.js?v=20261216f";
import { makeLabelPlacer, storyMapFrame, traceProjectedPath } from "./atlasGeometry.js?v=20261216f";
import { escapeHtml } from "../utils/safeDom.js?v=20261216f";
import { isPageHidden, onPageVisibilityChange } from "../utils/lifecycle.js?v=20261216f";

const HU_NORTH = [127.5, 50.2]; // 黑河 Heihe
const HU_SOUTH = [98.5, 25.0];  // 腾冲 Tengchong

// Project a city onto the same Heihe–Tengchong axis as the canvas. Pan
// and zoom are uniform, so the fraction can be cached once per city.
const LON_SCALE = 0.81915;
export function huSweepFraction(city) {
  const dx = (HU_SOUTH[0] - HU_NORTH[0]) * LON_SCALE;
  const dy = HU_SOUTH[1] - HU_NORTH[1];
  const cx = (city.x - HU_NORTH[0]) * LON_SCALE;
  const cy = city.yy - HU_NORTH[1];
  return clamp((cx * dx + cy * dy) / (dx * dx + dy * dy), 0, 1);
}

// Cross-border international rail extensions connecting Southwest China & ASEAN (Beat 2 vision)
const CHINA_LAOS_CORRIDOR = [
  [102.72, 25.05], // 昆明 Kunming
  [102.55, 24.35], // 玉溪
  [100.80, 22.01], // 西双版纳
  [101.68, 21.18], // 磨憨口岸 Mohan
  [102.63, 17.97], // 万象 Vientiane
];

const LAND_SEA_CORRIDOR = [
  [104.07, 30.67], // 成都 Chengdu
  [106.55, 29.57], // 重庆 Chongqing
  [106.63, 26.65], // 贵阳 Guiyang
  [108.37, 22.82], // 南宁 Nanning
  [106.75, 22.10], // 凭祥 / 东盟门户 Pingxiang
];

const FR_CUES = [
  "01 / 03 · 向下滚动绘出胡焕庸线 ↓",
  "02 / 03 · 向下滚动点亮 12 民族自治州与东盟陆桥 ↓",
  "03 / 03 · 即将进入四大极限地貌工程剖面 ↓",
];

// Preferred label directions. Near neighbours yield to a pinned prefecture.
const AUTO_LABEL_OFFSET = {
  延边州: [-74, 3],
  博尔塔拉州: [8, -6],
  阿坝州: [-58, -6],
  楚雄州: [8, 4],
  大理州: [-68, -6],
  红河州: [-66, 13],
  文山州: [8, 9],
  黔西南州: [-72, 2],
  黔南州: [-56, -9],
  黔东南州: [9, -4],
  湘西州: [9, 6],
  恩施州: [-60, -7],
};

function isWestOfHu(c) {
  const huLon =
    HU_SOUTH[0] +
    ((c.yy - HU_SOUTH[1]) / (HU_NORTH[1] - HU_SOUTH[1])) * (HU_NORTH[0] - HU_SOUTH[0]);
  return c.x < huLon;
}

function extractRings(chinaGeo) {
  const out = [];
  if (!chinaGeo || !Array.isArray(chinaGeo.features)) return out;
  for (const f of chinaGeo.features) {
    const g = f.geometry;
    if (!g) continue;
    if (g.type === "Polygon") {
      for (const r of g.coordinates) out.push(r);
    } else if (g.type === "MultiPolygon") {
      for (const p of g.coordinates) {
        for (const r of p) out.push(r);
      }
    }
  }
  return out;
}

export function initFrontiersStory(data, chinaGeo) {
  const section = document.getElementById("frontiers");
  const canvas = document.getElementById("frontiersCanvas");
  if (!section || !canvas) return null;

  const ctx = canvas.getContext("2d");
  let reducedMotion = motionPreference().matches;
  const sticky = section.querySelector(".fr-sticky");
  const storyShell = section.querySelector(".fr-story-shell");
  const progressEl = document.getElementById("frProgressFill");
  const cueLabelEl = document.getElementById("frCueLabel");
  const dotMatrixEl = document.getElementById("frHuDotMatrix");
  const beatBtns = [...section.querySelectorAll("[data-fr-beat]")];
  const beatPanels = [...section.querySelectorAll("[data-fr-panel]")];
  const autoListEl = document.getElementById("frAutoList");
  const huBarsEl = document.getElementById("frHuTimeline");

  const rings = extractRings(chinaGeo);
  const cities = data.C || [];

  // Derive exact geographic extremes live from dataset
  const north = cities.reduce((a, b) => (b.yy > a.yy ? b : a), cities[0]);
  const south = cities.reduce((a, b) => (b.yy < a.yy ? b : a), cities[0]);
  const west = cities.reduce((a, b) => (b.x < a.x ? b : a), cities[0]);
  const east = cities.reduce((a, b) => (b.x > a.x ? b : a), cities[0]);

  const extremes = [
    { key: "N", tag: "最北极点", city: north, coordText: `${north.yy.toFixed(2)}°N`, dx: -82, dy: -12 },
    { key: "S", tag: "最南极点", city: south, coordText: `${south.yy.toFixed(2)}°N`, dx: 12, dy: 4 },
    { key: "W", tag: "最西极点", city: west, coordText: `${west.x.toFixed(2)}°E`, dx: 12, dy: -10 },
    { key: "E", tag: "最东极点", city: east, coordText: `${east.x.toFixed(2)}°E`, dx: -96, dy: 14 },
  ];

  const eastCities = [];
  const westCities = [];
  for (const c of cities) {
    if (isWestOfHu(c)) westCities.push(c);
    else eastCities.push(c);
  }

  const autoPrefs = cities
    .filter((c) => c.lvl === "自治州")
    .sort((a, b) => a.y0 - b.y0)
    .map(c => ({
      ...c,
      short: c.n.replace(/(蒙古|苗族侗族|布依族苗族|朝鲜族|壮族苗族|哈尼族彝族|白族|土家族苗族|藏族羌族|彝族)+自治州$/, "州"),
      province: c.p.replace(/(省|壮族自治区|维吾尔自治区)$/, ""),
    }));

  // Populate R08-style 284-city Isotype micro-dot matrix (238 East mint + 46 West amber)
  if (dotMatrixEl) {
    const eastN = eastCities.length;
    const westN = westCities.length;
    const dots = [];
    for (let i = 0; i < eastN; i++) dots.push('<span class="fr-dot east" aria-hidden="true"></span>');
    for (let i = 0; i < westN; i++) dots.push('<span class="fr-dot west" aria-hidden="true"></span>');
    dotMatrixEl.innerHTML = dots.join("");
  }

  // Keep the count and both colours visible throughout. Only brightness
  // changes with the sweep, in the same order on the map and in the matrix.
  const huMarkers = [eastCities, westCities].flatMap((group, side) =>
    group.map(city => ({ city, west: side === 1, fraction: huSweepFraction(city) }))
      .sort((a, b) => a.fraction - b.fraction)
  );
  huMarkers.forEach((marker, index) => {
    marker.dot = dotMatrixEl?.children[index];
    marker.lit = true;
  });

  // Populate Beat 1 Hu Line evolution bars (2010, 2014, 2018, 2022, 2026)
  if (huBarsEl) {
    const milYears = [2010, 2014, 2018, 2022, 2026];
    const maxW = westCities.length || 46;
    huBarsEl.innerHTML = milYears
      .map((y) => {
        const wCnt = westCities.filter((c) => c.y0 <= y).length;
        const eCnt = eastCities.filter((c) => c.y0 <= y).length;
        return (
          `<div class="fr-hu-row">` +
          `<span class="mono fr-hu-yr">${y}</span>` +
          `<span class="fr-hu-track"><i style="width:${((wCnt / maxW) * 100).toFixed(1)}%"></i></span>` +
          `<span class="mono fr-hu-val"><b class="amber">西 ${wCnt}</b> / 东 ${eCnt}</span>` +
          `</div>`
        );
      })
      .join("");
  }

  let selectedPref = -1;
  const prefButtons = autoPrefs.map((c, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "fr-auto-chip";
    button.setAttribute("aria-pressed", "false");
    button.title = [c.p, c.n, c.y0].join(" · ");
    button.setAttribute("aria-label", button.title);
    button.innerHTML = `<span class="mono amber">${c.y0}</span><b>${escapeHtml(c.short)}</b><span class="sub">${escapeHtml(c.province)}</span>`;
    button.addEventListener("click", () => {
      selectPref(selectedPref === i ? -1 : i);
      drawFrame();
    });
    return button;
  });
  function selectPref(i) {
    prefButtons[selectedPref]?.setAttribute("aria-pressed", "false");
    selectedPref = i;
    prefButtons[i]?.setAttribute("aria-pressed", "true");
  }
  autoListEl?.replaceChildren(...prefButtons);
  autoListEl?.addEventListener("keydown", event => {
    if (event.key === "Escape" && selectedPref !== -1) {
      selectPref(-1);
      drawFrame();
    }
  });

  let w = 0;
  let h = 0;
  let mapFrame;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let scrollP = reducedMotion ? 0.14 : 0;
  let smoothP = scrollP;
  let activeBeat = -1;
  let inView = false;
  let rafId = 0;
  let lastTs = performance.now();
  let phase = 0;

  // Offscreen cache for static MNR China territory + coordinate grid during dwell plateaus
  const baseCache = document.createElement("canvas");
  const bctx = baseCache.getContext("2d");
  let cacheLon = NaN;
  let cacheLat = NaN;
  let cacheZoom = NaN;
  let cacheW = 0;
  let cacheH = 0;

  function resize() {
    if (!sticky) return;
    const rect = sticky.getBoundingClientRect();
    w = Math.max(1, Math.round(rect.width));
    h = Math.max(1, Math.round(rect.height));
    mapFrame = storyMapFrame(rect, storyShell?.getBoundingClientRect());
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    baseCache.width = canvas.width;
    baseCache.height = canvas.height;
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cacheW = 0;
    updateScroll();
    drawFrame();
  }

  function renderBaseCache(camLon, camLat, camZoom) {
    if (
      cacheW === w &&
      cacheH === h &&
      Math.abs(camLon - cacheLon) < 0.0005 &&
      Math.abs(camLat - cacheLat) < 0.0005 &&
      Math.abs(camZoom - cacheZoom) < 0.0005
    ) {
      return;
    }
    cacheW = w;
    cacheH = h;
    cacheLon = camLon;
    cacheLat = camLat;
    cacheZoom = camZoom;

    bctx.clearRect(0, 0, w, h);
    bctx.strokeStyle = "rgba(180, 218, 210, 0.04)";
    bctx.lineWidth = 1;
    for (let lon = 76; lon <= 136; lon += 6) {
      const a = project(lon, 16, camLon, camLat, camZoom);
      const b = project(lon, 54, camLon, camLat, camZoom);
      bctx.beginPath();
      bctx.moveTo(a[0], a[1]);
      bctx.lineTo(b[0], b[1]);
      bctx.stroke();
    }
    for (let lat = 18; lat <= 54; lat += 6) {
      const a = project(74, lat, camLon, camLat, camZoom);
      const b = project(136, lat, camLon, camLat, camZoom);
      bctx.beginPath();
      bctx.moveTo(a[0], a[1]);
      bctx.lineTo(b[0], b[1]);
      bctx.stroke();
    }

    bctx.fillStyle = "rgba(12, 24, 28, 0.68)";
    bctx.strokeStyle = "rgba(154, 206, 198, 0.16)";
    bctx.lineWidth = 0.72;
    for (const r of rings) {
      if (r.length < 6) continue;
      bctx.beginPath();
      for (let i = 0; i < r.length; i++) {
        const pt = project(r[i][0], r[i][1], camLon, camLat, camZoom);
        if (i === 0) bctx.moveTo(pt[0], pt[1]);
        else bctx.lineTo(pt[0], pt[1]);
      }
      bctx.closePath();
      bctx.fill();
      bctx.stroke();
    }
  }

  // Aspect-correct projection: right of left shell on desktop, upper 50% above bottom card on portrait phone!
  function project(lon, lat, camLon, camLat, camZoom) {
    const scale = Math.min(mapFrame.width / 54, mapFrame.height / 41) * camZoom;
    return [
      mapFrame.x + (lon - camLon) * LON_SCALE * scale,
      mapFrame.y + (camLat - lat) * scale,
    ];
  }

  function updateScroll() {
    if (reducedMotion || !sticky) return;
    const rect = section.getBoundingClientRect();
    const scrollable = Math.max(1, section.offsetHeight - sticky.offsetHeight);
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
    scrollP = clamp((navH - rect.top) / scrollable, 0, 1);
    if (inView && !isPageHidden() && !rafId && smoothP !== scrollP) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
    if (progressEl) progressEl.style.transform = `scaleX(${scrollP.toFixed(4)})`;
  }

  function setBeatUI(beatIdx) {
    if (beatIdx === activeBeat) return;
    activeBeat = beatIdx;
    if (beatIdx !== 2 && selectedPref !== -1) selectPref(-1);
    tabs.select(beatIdx);
    if (cueLabelEl) {
      cueLabelEl.textContent = reducedMotion
        ? `0${beatIdx + 1} / 03 · ${beatBtns[beatIdx].lastElementChild.textContent}`
        : FR_CUES[beatIdx];
    }
  }

  function drawFrame() {
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);

    const p = smoothP;
    const beatIdx = p < 0.32 ? 0 : p < 0.68 ? 1 : 2;
    setBeatUI(beatIdx);

    // Plateau camera choreography: steady dwell zones across all 3 beats (frames Vientiane cleanly in Beat 2)
    const toAuto = smoothstep(0.64, 0.78, p);
    const camLon = lerp(104.8, 103.0, toAuto);
    const camLat = lerp(35.6, 31.6, toAuto);
    const camZoom = lerp(0.95, 1.04, toAuto);

    const extWeight = 1 - smoothstep(0.26, 0.38, p);
    const huWeight = plateauBeat(p, 0.28, 0.40, 0.64, 0.74);
    const autoWeight = selectedPref !== -1 ? 1 : smoothstep(0.66, 0.78, p);

    renderBaseCache(camLon, camLat, camZoom);
    ctx.drawImage(baseCache, 0, 0, w, h);

    // 3. Base city field. Progress is reversible and never clock-driven.
    const drawT = smoothstep(0.32, 0.52, p);
    for (const marker of huMarkers) {
      const { city, west, fraction, dot } = marker;
      const pt = project(city.x, city.yy, camLon, camLat, camZoom);
      const lit = beatIdx !== 1 || drawT >= fraction || reducedMotion;
      if (dot && marker.lit !== lit) {
        dot.style.opacity = lit ? "" : "0.38";
        marker.lit = lit;
      }
      const crossed = reducedMotion ? 1 : smoothstep(fraction - 0.08, fraction, drawT);
      const weight = huWeight * (0.18 + 0.82 * crossed);
      const crest = reducedMotion ? 0 : huWeight * (1 - smoothstep(0, 0.065, Math.abs(fraction - drawT)))
        * smoothstep(0, 0.08, drawT) * (1 - smoothstep(0.92, 1, drawT));
      const radius = west ? lerp(1.8, 3.2, weight) : lerp(1.5, 2.1, weight);
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], radius + crest * 0.95, 0, Math.PI * 2);
      ctx.fillStyle = west
        ? `rgba(244,174,96,${Math.min(1, 0.42 + 0.53 * weight + crest * 0.2)})`
        : `rgba(122,216,197,${Math.min(1, 0.24 + 0.4 * weight + crest * 0.36)})`;
      ctx.fill();
    }

    // 4. BEAT 0: Four Geographic Extremes & Bounding Crosshairs
    if (extWeight > 0.02) {
      const nPt = project(north.x, north.yy, camLon, camLat, camZoom);
      const sPt = project(south.x, south.yy, camLon, camLat, camZoom);
      const wPt = project(west.x, west.yy, camLon, camLat, camZoom);
      const ePt = project(east.x, east.yy, camLon, camLat, camZoom);

      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = `rgba(122, 216, 197, ${(0.36 * extWeight).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      // N-S Latitude Span Axis
      ctx.beginPath();
      ctx.moveTo(nPt[0], nPt[1]);
      ctx.lineTo(sPt[0], sPt[1]);
      ctx.stroke();
      // W-E Longitude Span Axis
      ctx.strokeStyle = `rgba(244, 174, 96, ${(0.40 * extWeight).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(wPt[0], wPt[1]);
      ctx.lineTo(ePt[0], ePt[1]);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const ex of extremes) {
        const pt = project(ex.city.x, ex.city.yy, camLon, camLat, camZoom);
        const pulseR = 7 + ((phase * 20) % 18);
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], pulseR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(244, 174, 96, ${((1 - (pulseR - 7) / 18) * 0.6 * extWeight).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(pt[0], pt[1], 4.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(244, 174, 96, ${extWeight.toFixed(3)})`;
        ctx.fill();

        ctx.font = '600 11px "Space Grotesk", "PingFang SC", sans-serif';
        ctx.fillStyle = `rgba(242, 247, 245, ${(0.95 * extWeight).toFixed(3)})`;
        ctx.fillText(
          `${ex.tag} · ${ex.city.n.replace(/(市|蒙古自治州)$/, "")}`,
          pt[0] + ex.dx,
          pt[1] + ex.dy
        );
        ctx.font = '500 9.5px "JetBrains Mono", monospace';
        ctx.fillStyle = `rgba(122, 216, 197, ${(0.82 * extWeight).toFixed(3)})`;
        ctx.fillText(
          `${ex.coordText} · ${ex.city.y0}`,
          pt[0] + ex.dx,
          pt[1] + ex.dy + 13
        );
      }
      ctx.restore();
    }

    // 5. BEAT 1: Hu Huanyong Line (Heihe -> Tengchong) Animated Sweep
    if (huWeight > 0.02 || autoWeight > 0.02) {
      const huAlpha = Math.max(huWeight, autoWeight * 0.45);
      const pA = project(HU_NORTH[0], HU_NORTH[1], camLon, camLat, camZoom);
      const pB = project(HU_SOUTH[0], HU_SOUTH[1], camLon, camLat, camZoom);
      const curX = lerp(pA[0], pB[0], drawT);
      const curY = lerp(pA[1], pB[1], drawT);

      ctx.save();
      ctx.strokeStyle = `rgba(229, 141, 53, ${(0.28 * huAlpha).toFixed(3)})`;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(pA[0], pA[1]);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = `rgba(244, 174, 96, ${(0.92 * huAlpha).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pA[0], pA[1]);
      ctx.lineTo(curX, curY);
      ctx.stroke();
      ctx.setLineDash([]);

      if (!reducedMotion && drawT > 0.01 && drawT < 1) {
        ctx.fillStyle = "#fff2d8";
        ctx.beginPath();
        ctx.arc(curX, curY, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(244,174,96,0.62)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(curX, curY, 6.6, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (huWeight > 0.2) {
        ctx.font = '600 10.5px "Space Grotesk", "PingFang SC", sans-serif';
        ctx.fillStyle = `rgba(244, 174, 96, ${(0.92 * huWeight).toFixed(3)})`;
        ctx.fillText("黑河 · 胡焕庸线北端", pA[0] - 110, pA[1] - 8);
        if (drawT > 0.85) {
          ctx.fillText("腾冲 · 南端", pB[0] - 64, pB[1] + 15);
        }
      }
      ctx.restore();
    }

    // 6. BEAT 2: 12 Ethnic Autonomous Prefectures Historic Rail Connections
    if (autoWeight > 0.02) {
      const revealCount = Math.max(
        1,
        Math.ceil(smoothstep(0.68, 0.94, p) * autoPrefs.length)
      );
      ctx.save();
      const markers = autoPrefs.map(c => project(c.x, c.yy, camLon, camLat, camZoom));
      const pinned = selectedPref !== -1;
      const place = makeLabelPlacer(mapFrame, markers);
      const names = [];
      for (let i = 0; i < revealCount; i++) {
        if (i === selectedPref) continue;
        const [x, y] = markers[i];
        const ripple = 6 + ((phase * 18 + i * 5) % 16);
        ctx.beginPath();
        ctx.arc(x, y, ripple, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(122, 216, 197, ${(1 - (ripple - 6) / 16) * (pinned ? 0.14 : 0.48) * autoWeight})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(122, 216, 197, ${(pinned ? 0.46 : 1) * autoWeight})`;
        ctx.fill();
        names.push(i);
      }

      // 7. China–ASEAN Cross-Border Overland Rail Extensions (中老铁路 & 西部陆海新通道)
      const aseanT = reducedMotion ? 1 : smoothstep(0.72, 0.92, p);
      if (aseanT > 0.02) {
        const drawDashedRoute = (coords, progress, colorGlow, colorCore) => {
          const path = coords.map(([x, y]) => project(x, y, camLon, camLat, camZoom));
          const tip = traceProjectedPath(ctx, path, progress);
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.strokeStyle = colorGlow;
          ctx.lineWidth = 5.2;
          ctx.stroke();
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = colorCore;
          ctx.lineWidth = 1.7;
          ctx.stroke();
          ctx.restore();
          return tip;
        };

        // Western Land–Sea Corridor (Chengdu -> Chongqing -> Guiyang -> Nanning -> Pingxiang)
        const lsTip = drawDashedRoute(
          LAND_SEA_CORRIDOR,
          aseanT,
          `rgba(122, 216, 197, ${(0.22 * autoWeight).toFixed(3)})`,
          `rgba(122, 216, 197, ${(0.88 * autoWeight).toFixed(3)})`
        );

        // China–Laos Railway (Kunming -> Mohan -> Vientiane, 1,035 km)
        const clTip = drawDashedRoute(
          CHINA_LAOS_CORRIDOR,
          aseanT,
          `rgba(244, 174, 96, ${(0.30 * autoWeight).toFixed(3)})`,
          `rgba(244, 174, 96, ${(0.96 * autoWeight).toFixed(3)})`
        );

        if (aseanT > 0.72) {
          const fadeIn = smoothstep(0.72, 0.92, aseanT) * autoWeight;
          const vPt = project(102.63, 17.97, camLon, camLat, camZoom);
          const mPt = project(101.68, 21.18, camLon, camLat, camZoom);

          // Pulsing ASEAN terminus beacon at Vientiane
          const vRip = 6 + ((phase * 22) % 18);
          ctx.beginPath();
          ctx.arc(vPt[0], vPt[1], vRip, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(244, 174, 96, ${((1 - (vRip - 6) / 18) * 0.72 * fadeIn).toFixed(3)})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(vPt[0], vPt[1], 4.2, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(244, 174, 96, ${fadeIn.toFixed(3)})`;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(mPt[0], mPt[1], 2.8, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 240, 208, ${fadeIn.toFixed(3)})`;
          ctx.fill();

          if (!pinned) {
            const name = mapFrame.width < 510 ? "万象 · 中老铁路" : "万象 Vientiane · 中老铁路 1,035 km";
            ctx.font = '600 10.5px "Space Grotesk", "PingFang SC", sans-serif';
            ctx.fillStyle = `rgba(255, 224, 174, ${0.95 * fadeIn})`;
            const pos = place(vPt, ctx.measureText(name).width, [9, 8]);
            if (pos) ctx.fillText(name, ...pos);
          }

          if (lsTip) {
            ctx.beginPath();
            ctx.arc(lsTip[0], lsTip[1], 3.2, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(122, 216, 197, ${fadeIn.toFixed(3)})`;
            ctx.fill();
            if (!pinned) {
              const name = mapFrame.width < 510 ? "西部陆海新通道" : "西部陆海新通道 · 东盟门户";
              ctx.font = '500 10px "Space Grotesk", "PingFang SC", sans-serif';
              ctx.fillStyle = `rgba(164, 232, 220, ${0.94 * fadeIn})`;
              const pos = place(lsTip, ctx.measureText(name).width, [12, 7]);
              if (pos) ctx.fillText(name, ...pos);
            }
          }
        } else if (clTip) {
          ctx.beginPath();
          ctx.arc(clTip[0], clTip[1], 3.2, 0, Math.PI * 2);
          ctx.fillStyle = "#FFF1D6";
          ctx.fill();
        }
      }

      if (pinned) {
        const c = autoPrefs[selectedPref];
        const pt = markers[selectedPref];
        const label = `${c.province} · ${c.short} ${c.y0}`;
        ctx.font = '600 12px "Space Grotesk", "PingFang SC", sans-serif';
        const width = ctx.measureText(label).width;
        const [x, y] = place(pt, width, [14, -14], true);
        ctx.strokeStyle = "#F4AE60";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(...pt);
        ctx.lineTo(clamp(pt[0], x, x + width), y - 4);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(...pt, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(...pt, 4.6, 0, Math.PI * 2);
        ctx.fillStyle = "#F4AE60";
        ctx.fill();
        ctx.fillStyle = "#060C0D";
        ctx.fillRect(x - 4, y - 14, width + 8, 20);
        ctx.fillStyle = "#FFCC86";
        ctx.fillText(label, x, y);
      } else {
        ctx.font = '500 10px "Space Grotesk", "PingFang SC", sans-serif';
        ctx.fillStyle = `rgba(232, 246, 242, ${0.94 * autoWeight})`;
        for (const i of names) {
          const c = autoPrefs[i];
          const label = `${c.short} ${c.y0}`;
          const pos = place(markers[i], ctx.measureText(label).width, AUTO_LABEL_OFFSET[c.short]);
          if (pos) ctx.fillText(label, ...pos);
        }
      }
      ctx.restore();
    }
  }

  function tick(now) {
    if (!inView || isPageHidden()) {
      rafId = 0;
      return;
    }
    rafId = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    if (!reducedMotion) {
      smoothP = adaptiveDamp(smoothP, scrollP, 10.5, 30, dt, 0.42);
      phase += dt * 1.1;
    }
    drawFrame();
    // Static reading frames can sleep. Scrolling wakes the camera again.
    const pulsing = smoothP < 0.38 || smoothP > 0.66;
    if (!reducedMotion && (pulsing || smoothP !== scrollP)) rafId = requestAnimationFrame(tick);
  }

  const tabs = bindStoryTabs({
    section, sticky, buttons: beatBtns, panels: beatPanels,
    showFrame(position) {
      smoothP = scrollP = position;
      if (progressEl) progressEl.style.transform = `scaleX(${position})`;
      drawFrame();
    },
  });

  onMotionChange((reduced) => {
    reducedMotion = reduced;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    if (reduced) {
      // Settle on a complete beat, even if the switch came mid-transition.
      const beat = inView && activeBeat >= 0 ? activeBeat : 0;
      scrollP = smoothP = [0.14, 0.52, 0.92][beat];
      if (progressEl) progressEl.style.transform = `scaleX(${scrollP})`;
    } else {
      updateScroll();
      smoothP = scrollP;
    }
    activeBeat = -1;
    resize();
  }, section, () => scrollP);

  window.addEventListener("scroll", updateScroll, { passive: true });
  const io = new IntersectionObserver(
    (entries) => {
      inView = entries.at(-1).isIntersecting;
      if (inView && !isPageHidden() && !rafId) {
        lastTs = performance.now();
        updateScroll();
        if (!rafId) rafId = requestAnimationFrame(tick);
      } else if (!inView) {
        updateScroll();
        smoothP = scrollP;
        drawFrame();
      }
    },
    { threshold: 0.01 }
  );
  io.observe(section);

  onPageVisibilityChange((hidden) => {
    if (hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else if (inView && !rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  });

  resize();
  if (reducedMotion && progressEl) progressEl.style.transform = `scaleX(${scrollP})`;
  drawFrame();

  const jumpToBeat = tabs.go;
  return { resize, jumpToBeat };
}
