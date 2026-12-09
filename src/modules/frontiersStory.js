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

import { adaptiveDamp, clamp, lerp, plateauBeat, smoothstep } from "./scrollEngine.js?v=20261209d";
import { isPageHidden, onPageVisibilityChange } from "../utils/lifecycle.js?v=20261209d";

const HU_NORTH = [127.5, 50.2]; // 黑河 Heihe
const HU_SOUTH = [98.5, 25.0];  // 腾冲 Tengchong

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

// Non-overlapping per-prefecture label offsets (keeps 延边州 inside right edge & separates 文山/红河)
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
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
    .sort((a, b) => a.y0 - b.y0);

  // Populate R08-style 284-city Isotype micro-dot matrix (238 East mint + 46 West amber)
  if (dotMatrixEl) {
    const eastN = eastCities.length;
    const westN = westCities.length;
    const dots = [];
    for (let i = 0; i < eastN; i++) dots.push('<span class="fr-dot east" aria-hidden="true"></span>');
    for (let i = 0; i < westN; i++) dots.push('<span class="fr-dot west" aria-hidden="true"></span>');
    dotMatrixEl.innerHTML = dots.join("");
  }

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

  // Populate Beat 2 Autonomous Prefectures tags
  if (autoListEl) {
    autoListEl.innerHTML = autoPrefs
      .map(
        (c) =>
          `<div class="fr-auto-chip">` +
          `<span class="mono amber">${c.y0}</span>` +
          `<b>${c.n.replace(/(蒙古|苗族侗族|布依族苗族|朝鲜族|壮族苗族|哈尼族彝族|白族|土家族苗族|藏族羌族|彝族)+自治州$/, "州")}</b>` +
          `<span class="sub">${c.p.replace(/(省|壮族自治区|维吾尔自治区)$/, "")}</span>` +
          `</div>`
      )
      .join("");
  }

  let w = 0;
  let h = 0;
  let mapFrameL = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let scrollP = reducedMotion ? 0.5 : 0;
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
    // Map-safe frame: on wide layouts the left story shell covers ~1/3 of the stage, so fit China to the free area
    mapFrameL = 0;
    if (w > 960 && storyShell) {
      const shellRight = storyShell.getBoundingClientRect().right - rect.left;
      if (shellRight > 0 && shellRight < w * 0.5) mapFrameL = shellRight + 28;
    }
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    baseCache.width = canvas.width;
    baseCache.height = canvas.height;
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cacheW = 0;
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
    const cos35 = 0.81915;
    const isPortrait = w <= 960;
    let baseScale;
    let cx;
    let cy;
    if (!isPortrait && mapFrameL > 0) {
      // 73.5°E–135°E spans ~50.4 projected degrees; keep a small margin on both sides of the free area
      const freeW = Math.max(1, w - mapFrameL - 20);
      baseScale = Math.min(freeW / 53, h / 41) * camZoom;
      cx = mapFrameL + freeW * 0.5;
      cy = h * 0.51;
    } else if (isPortrait) {
      baseScale = Math.min(w / 54, (h * 0.48) / 38) * camZoom;
      cx = w * 0.5;
      cy = h * 0.29;
    } else {
      baseScale = Math.min(w / 58, h / 41) * camZoom;
      cx = w * 0.5;
      cy = h * 0.51;
    }
    return [
      cx + (lon - camLon) * cos35 * baseScale,
      cy + (camLat - lat) * baseScale,
    ];
  }

  function updateScroll() {
    if (reducedMotion || !sticky) return;
    const rect = section.getBoundingClientRect();
    const scrollable = Math.max(1, section.offsetHeight - sticky.offsetHeight);
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
    scrollP = clamp((navH - rect.top) / scrollable, 0, 1);
    if (progressEl) progressEl.style.transform = `scaleX(${scrollP.toFixed(4)})`;
  }

  function setBeatUI(beatIdx) {
    if (beatIdx === activeBeat) return;
    activeBeat = beatIdx;
    beatBtns.forEach((b) => b.classList.toggle("active", Number(b.dataset.frBeat) === beatIdx));
    beatPanels.forEach((p) => {
      const match = Number(p.dataset.frPanel) === beatIdx;
      p.classList.toggle("active", match);
      p.setAttribute("aria-hidden", String(!match));
    });
    if (cueLabelEl) cueLabelEl.textContent = FR_CUES[beatIdx] || FR_CUES[0];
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
    const autoWeight = smoothstep(0.66, 0.78, p);

    renderBaseCache(camLon, camLat, camZoom);
    ctx.drawImage(baseCache, 0, 0, w, h);

    // 3. Base city field
    for (const c of eastCities) {
      const pt = project(c.x, c.yy, camLon, camLat, camZoom);
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], huWeight > 0.1 ? 2.1 : 1.5, 0, Math.PI * 2);
      ctx.fillStyle =
        huWeight > 0.1
          ? `rgba(122, 216, 197, ${(0.22 + 0.42 * huWeight).toFixed(3)})`
          : "rgba(182, 214, 208, 0.24)";
      ctx.fill();
    }
    for (const c of westCities) {
      const pt = project(c.x, c.yy, camLon, camLat, camZoom);
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], huWeight > 0.1 ? 3.2 : 1.8, 0, Math.PI * 2);
      ctx.fillStyle =
        huWeight > 0.1
          ? `rgba(244, 174, 96, ${(0.35 + 0.60 * huWeight).toFixed(3)})`
          : "rgba(244, 174, 96, 0.42)";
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
      const drawT = smoothstep(0.32, 0.52, p);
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
      for (let i = 0; i < revealCount; i++) {
        const c = autoPrefs[i];
        const pt = project(c.x, c.yy, camLon, camLat, camZoom);
        const ripple = 6 + (((phase * 18 + i * 5) % 16));

        ctx.beginPath();
        ctx.arc(pt[0], pt[1], ripple, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(122, 216, 197, ${((1 - (ripple - 6) / 16) * 0.65 * autoWeight).toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(pt[0], pt[1], 4.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(122, 216, 197, ${autoWeight.toFixed(3)})`;
        ctx.fill();

        const shortN = c.n.replace(
          /(蒙古|苗族侗族|布依族苗族|朝鲜族|壮族苗族|哈尼族彝族|白族|土家族苗族|藏族羌族|彝族)+自治州$/,
          "州"
        );
        ctx.font = '500 10px "Space Grotesk", "PingFang SC", sans-serif';
        ctx.fillStyle = `rgba(232, 246, 242, ${(0.92 * autoWeight).toFixed(3)})`;
        const [dx, dy] = AUTO_LABEL_OFFSET[shortN] || [8, 4];
        const lx = clamp(pt[0] + dx, 18, w - 84);
        const ly = clamp(pt[1] + dy, 18, h - 14);
        ctx.fillText(`${shortN} ${c.y0}`, lx, ly);
      }

      // 7. China–ASEAN Cross-Border Overland Rail Extensions (中老铁路 & 西部陆海新通道)
      const aseanT = smoothstep(0.72, 0.94, p);
      if (aseanT > 0.02) {
        const drawDashedRoute = (coords, progress, colorGlow, colorCore) => {
          const totalSegs = coords.length - 1;
          const drawTo = progress * totalSegs;
          let tip = null;

          const trace = () => {
            ctx.beginPath();
            const p0 = project(coords[0][0], coords[0][1], camLon, camLat, camZoom);
            ctx.moveTo(p0[0], p0[1]);
            tip = p0;
            for (let i = 0; i < totalSegs; i++) {
              if (i >= drawTo) break;
              const segT = Math.min(1, drawTo - i);
              const lx = lerp(coords[i][0], coords[i + 1][0], segT);
              const ly = lerp(coords[i][1], coords[i + 1][1], segT);
              const pp = project(lx, ly, camLon, camLat, camZoom);
              ctx.lineTo(pp[0], pp[1]);
              tip = pp;
            }
            ctx.stroke();
          };

          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.strokeStyle = colorGlow;
          ctx.lineWidth = 5.2;
          trace();
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = colorCore;
          ctx.lineWidth = 1.7;
          trace();
          ctx.setLineDash([]);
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

          ctx.font = '600 10.5px "Space Grotesk", "PingFang SC", sans-serif';
          ctx.fillStyle = `rgba(255, 224, 174, ${(0.95 * fadeIn).toFixed(3)})`;
          ctx.fillText(
            "万象 Vientiane · 中老铁路 1,035km",
            clamp(vPt[0] + 9, 18, w - 196),
            clamp(vPt[1] + 4, 22, h - 18)
          );

          if (lsTip) {
            ctx.beginPath();
            ctx.arc(lsTip[0], lsTip[1], 3.2, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(122, 216, 197, ${fadeIn.toFixed(3)})`;
            ctx.fill();
            ctx.font = '500 9.5px "JetBrains Mono", "PingFang SC", monospace';
            ctx.fillStyle = `rgba(164, 232, 220, ${(0.88 * fadeIn).toFixed(3)})`;
            ctx.fillText(
              "西部陆海新通道 · 东盟门户",
              clamp(lsTip[0] + 8, 18, w - 165),
              clamp(lsTip[1] + 12, 22, h - 16)
            );
          }
        } else if (clTip) {
          ctx.beginPath();
          ctx.arc(clTip[0], clTip[1], 3.2, 0, Math.PI * 2);
          ctx.fillStyle = "#FFF1D6";
          ctx.fill();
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
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    if (!reducedMotion) {
      smoothP = adaptiveDamp(smoothP, scrollP, 10.5, 30, dt, 0.42);
      phase += dt * 1.1;
    }
    drawFrame();
  }

  beatBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.frBeat);
      const targetP = idx === 0 ? 0.14 : idx === 1 ? 0.52 : 0.88;
      if (sticky) {
        const scrollable = Math.max(1, section.offsetHeight - sticky.offsetHeight);
        const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
        const top = section.offsetTop - navH + scrollable * targetP;
        window.scrollTo({ top, behavior: reducedMotion ? "auto" : "smooth" });
      }
    });
  });

  window.addEventListener("scroll", updateScroll, { passive: true });
  const io = new IntersectionObserver(
    (entries) => {
      inView = entries[0].isIntersecting;
      if (inView && !isPageHidden() && !rafId) {
        lastTs = performance.now();
        updateScroll();
        rafId = requestAnimationFrame(tick);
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
  updateScroll();
  drawFrame();

  function jumpToBeat(idx) {
    const targetP = idx === 0 ? 0.14 : idx === 1 ? 0.52 : 0.92;
    if (sticky) {
      const scrollable = Math.max(1, section.offsetHeight - sticky.offsetHeight);
      const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
      const top = section.offsetTop - navH + scrollable * targetP;
      window.scrollTo({ top, behavior: reducedMotion ? "auto" : "smooth" });
    }
  }

  return { resize, jumpToBeat };
}
