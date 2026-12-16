/**
 * Act 5 (Soul Centerpiece): 380vh Sticky Scrollytelling Theatre —
 * "时空折叠与中原『中』枢 · Time-Space Folding & Zhengzhou Central Hub"
 *
 * Beat 0 (0.00–0.34): 时间折叠距离 — Animated contraction of 12 real city-pair travel times (−59% avg)
 * Beat 1 (0.34–0.72): 居中而辐：郑州「米 / 中」字高速网 — Camera zooms into Central China (Zhengzhou),
 *                     illuminating the 8 real radial high-speed corridors (京广南北 / 徐兰东西 / 郑太 / 郑济 / 郑渝 / 郑阜合)
 *                     & 4-hour reach to 15 capitals (#1 nationwide), honoring the Central Plains rail heritage ("中").
 * Beat 2 (0.72–1.00): 跨越东西 · 区域均衡 — Zoom pulls back to highlight western breakthrough lines
 *                     (西成 −81.2%, 贵广 −81.0%, 兰新 1,776 km, 广西/贵州 100% 市市通), handing directly into #reachability.
 */

import { motionPreference, onMotionChange, adaptiveDamp, bindStoryTabs, clamp, lerp, plateauBeat, smoothstep } from "./scrollEngine.js?v=20261216f";
import { makeLabelPlacer, storyMapFrame, traceProjectedPath } from "./atlasGeometry.js?v=20261216f";
import { isPageHidden, onPageVisibilityChange } from "../utils/lifecycle.js?v=20261216f";

const ZHENGZHOU = [113.62, 34.75];

const ZY_CUES = [
  "01 / 03 · 向下滚动推近中原枢纽 ↓",
  "02 / 03 · 向下滚动查看西部突破 ↓",
  "03 / 03 · 即将进入 07:00 四小时生活圈 ↓",
];

// Authentic 8-direction Zhengzhou "米" high-speed radial spokes (with real geographic waypoints)
const ZHENGZHOU_RAYS = [
  { name: "京广北（石家庄—北京）", primary: true, pts: [ZHENGZHOU, [114.48, 36.62], [114.52, 38.05], [116.40, 39.90]] },
  { name: "京广南（武汉—长沙—广州）", primary: true, pts: [ZHENGZHOU, [114.30, 30.60], [112.93, 28.23], [113.27, 23.13]] },
  { name: "徐兰西（洛阳—西安—兰州）", primary: true, pts: [ZHENGZHOU, [112.45, 34.62], [108.93, 34.27], [103.82, 36.07]] },
  { name: "徐兰东（商丘—徐州—连云港）", primary: true, pts: [ZHENGZHOU, [115.65, 34.45], [117.18, 34.27], [119.22, 34.60]] },
  { name: "郑太（焦作—长治—太原）", primary: false, pts: [ZHENGZHOU, [113.24, 35.22], [113.11, 36.19], [112.55, 37.87]] },
  { name: "郑济（濮阳—聊城—济南）", primary: false, pts: [ZHENGZHOU, [115.03, 35.76], [115.98, 36.45], [116.98, 36.67]] },
  { name: "郑渝（南阳—襄阳—重庆）", primary: false, pts: [ZHENGZHOU, [112.53, 33.00], [112.12, 32.01], [108.41, 30.81], [106.55, 29.57]] },
  { name: "郑阜合（周口—阜阳—合肥—上海）", primary: false, pts: [ZHENGZHOU, [114.65, 33.62], [115.82, 32.90], [117.25, 31.83], [118.78, 32.07], [121.47, 31.23]] },
];

// Featured western & national balance breakthrough corridors (Beat 2)
const WEST_CORRIDORS = [
  { name: "西成高铁 −81.2%", pts: [[108.93, 34.27], [107.02, 33.07], [105.83, 32.43], [104.07, 30.67]] },
  { name: "贵广高铁 −81.0%", pts: [[106.63, 26.65], [110.28, 25.28], [113.27, 23.13]] },
  { name: "兰新高铁 1,776 km", pts: [[103.82, 36.07], [101.78, 36.62], [98.27, 39.80], [93.52, 42.83], [87.62, 43.82]] },
  { name: "沪昆西段", pts: [[112.93, 28.23], [110.00, 27.57], [106.63, 26.65], [102.72, 25.05]] },
  { name: "银西—包海", pts: [[106.28, 38.47], [108.93, 34.27], [106.55, 29.57], [106.63, 26.65], [108.37, 22.82]] },
];

// Label placement nudges for closely packed capitals around Central/Eastern China
const LABEL_OFFSET = {
  北京: [-44, -6],
  天津: [8, 4],
  石家庄: [-56, 3],
  太原: [-44, -4],
  西安: [-44, 3],
  济南: [8, -4],
  合肥: [-46, 10],
  南京: [7, -6],
  上海: [8, 2],
  杭州: [8, 12],
  武汉: [-48, 6],
  长沙: [-46, 6],
  南昌: [8, 8],
  银川: [-44, 3],
  重庆: [-46, 6],
};

function extractRings(chinaGeo) {
  const out = [];
  if (!chinaGeo || !Array.isArray(chinaGeo.features)) return out;
  for (const f of chinaGeo.features) {
    const isHenan = f.properties?.name === "河南省";
    const g = f.geometry;
    if (!g) continue;
    if (g.type === "Polygon") {
      for (const r of g.coordinates) out.push({ ring: r, isHenan });
    } else if (g.type === "MultiPolygon") {
      for (const p of g.coordinates) {
        for (const r of p) out.push({ ring: r, isHenan });
      }
    }
  }
  return out;
}

export function initZhongyuanStory(data, chinaGeo) {
  const section = document.getElementById("zhongyuan");
  const canvas = document.getElementById("zhongyuanCanvas");
  if (!section || !canvas) return null;

  const ctx = canvas.getContext("2d");
  let reducedMotion = motionPreference().matches;
  const sticky = section.querySelector(".zy-sticky");
  const storyShell = section.querySelector(".zy-story-shell");
  let mapFrame;
  const progressEl = document.getElementById("zyProgressFill");
  const cueLabelEl = document.getElementById("zyCueLabel");
  const beatBtns = [...section.querySelectorAll("[data-zy-beat]")];
  const beatPanels = [...section.querySelectorAll("[data-zy-panel]")];
  const pairBarsHost = document.getElementById("zyCompressBars");
  const hubBarsHost = document.getElementById("zyHubBars");

  const rings = extractRings(chinaGeo);

  // Derive Zhengzhou's exact 4-hour reachable capitals live from data.M & data.C (100% dataset fidelity)
  const coordMap = new Map((data.C || []).map((c) => [c.n, [c.x, c.yy]]));
  const zz4hTargets = [];
  const zzIdx = (data.M?.labels || []).indexOf("郑州市");
  if (zzIdx >= 0 && Array.isArray(data.M?.data)) {
    for (const [i, j, hours] of data.M.data) {
      if (i === zzIdx && j !== zzIdx && hours != null && hours <= 4.0) {
        const full = data.M.labels[j];
        const coord = coordMap.get(full);
        if (coord) {
          zz4hTargets.push({
            n: full.replace(/市$/, ""),
            c: coord,
            h: `${Number(hours).toFixed(1)}h`,
          });
        }
      }
    }
  }

  // Build Beat 0: Animated Time-Space Compression bars (top 6 highest-impact corridors)
  const featuredPairs = (data.T || [])
    .slice()
    .sort((a, b) => b.rate - a.rate)
    .slice(0, 6)
    .map((d) => {
      const cities = d.n.split("—");
      return { ...d, cities, coords: cities.map((name) => coordMap.get(name + "市")) };
    });
  let selectedPair = 0;
  let previewPair = null;

  if (pairBarsHost) {
    pairBarsHost.innerHTML = featuredPairs
      .map((d, i) => {
        const befPct = Math.min(100, (d.bef / 22) * 100);
        const aftPct = Math.min(100, (d.aft / 22) * 100);
        return (
          `<button type="button" class="zy-cbar" aria-pressed="${i === 0}" aria-controls="zhongyuanCanvas" data-bef="${befPct.toFixed(1)}" data-aft="${aftPct.toFixed(1)}">` +
          `<span class="zy-cbar-top">` +
          `<span class="zy-cbar-name">${d.n}</span>` +
          `<span class="mono zy-cbar-time">${d.bef}h → <b class="mint">${d.aft}h</b> <em class="amber">−${Math.round(d.rate)}%</em></span>` +
          `</span>` +
          `<span class="zy-cbar-track">` +
          `<i class="zy-cbar-bef" style="width:${befPct.toFixed(1)}%"></i>` +
          `<i class="zy-cbar-aft" style="transform:scaleX(${(befPct / 100).toFixed(4)})"></i>` +
          `</span>` +
          `</button>`
        );
      })
      .join("");
  }

  // Build Beat 1: Top 6 National 4h Reachability Hub comparison (Zhengzhou #1!)
  const topHubs = (data.HUB || []).slice(0, 6);
  const maxC4 = topHubs[0]?.c4 || 15;
  if (hubBarsHost) {
    hubBarsHost.innerHTML = topHubs
      .map(
        (h, i) =>
          `<div class="zy-hbar ${i === 0 ? "is-zz" : ""}">` +
          `<span class="mono zy-h-rk">0${i + 1}</span>` +
          `<span class="zy-h-name">${h.n}</span>` +
          `<span class="zy-h-track"><i style="width:${((h.c4 / maxC4) * 100).toFixed(1)}%"></i></span>` +
          `<span class="mono zy-h-val">${h.c4} 城 · 8h ${h.c8}</span>` +
          `</div>`
      )
      .join("");
  }

  const pairAftRows = [...section.querySelectorAll(".zy-cbar")].map((row) => ({
    bef: Number(row.dataset.bef || 50),
    aft: Number(row.dataset.aft || 20),
    bar: row.querySelector(".zy-cbar-aft"),
  }));

  let w = 0;
  let h = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let scrollP = reducedMotion ? 0.14 : 0;
  let smoothP = scrollP;
  let activeBeat = -1;
  let inView = false;
  let rafId = 0;
  let lastTs = performance.now();
  let pulsePhase = 0;

  // Offscreen cache for static MNR China provinces + lat/lon grid during dwell plateaus
  const baseCache = document.createElement("canvas");
  const bctx = baseCache.getContext("2d");
  let cacheLon = NaN;
  let cacheLat = NaN;
  let cacheZoom = NaN;
  let cacheZZ = NaN;
  let cacheW = 0;
  let cacheH = 0;

  // Camera state (lon, lat, zoom)
  let camLon = 108.5;
  let camLat = 33.8;
  let camZoom = 1.0;

  function resize() {
    if (!sticky) return;
    const rect = sticky.getBoundingClientRect();
    mapFrame = storyMapFrame(rect, storyShell?.getBoundingClientRect());
    w = Math.max(1, Math.round(rect.width));
    h = Math.max(1, Math.round(rect.height));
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

  function renderBaseCache(zzWeight) {
    if (
      cacheW === w &&
      cacheH === h &&
      Math.abs(camLon - cacheLon) < 0.0005 &&
      Math.abs(camLat - cacheLat) < 0.0005 &&
      Math.abs(camZoom - cacheZoom) < 0.0005 &&
      Math.abs(zzWeight - cacheZZ) < 0.005
    ) {
      return;
    }
    cacheW = w;
    cacheH = h;
    cacheLon = camLon;
    cacheLat = camLat;
    cacheZoom = camZoom;
    cacheZZ = zzWeight;

    bctx.clearRect(0, 0, w, h);
    bctx.strokeStyle = "rgba(180, 218, 210, 0.045)";
    bctx.lineWidth = 1;
    for (let lon = 76; lon <= 136; lon += 6) {
      const a = project(lon, 16);
      const b = project(lon, 54);
      bctx.beginPath();
      bctx.moveTo(a[0], a[1]);
      bctx.lineTo(b[0], b[1]);
      bctx.stroke();
    }
    for (let lat = 18; lat <= 54; lat += 6) {
      const a = project(74, lat);
      const b = project(136, lat);
      bctx.beginPath();
      bctx.moveTo(a[0], a[1]);
      bctx.lineTo(b[0], b[1]);
      bctx.stroke();
    }

    for (const item of rings) {
      if (item.ring.length < 6) continue;
      bctx.beginPath();
      for (let i = 0; i < item.ring.length; i++) {
        const pt = project(item.ring[i][0], item.ring[i][1]);
        if (i === 0) bctx.moveTo(pt[0], pt[1]);
        else bctx.lineTo(pt[0], pt[1]);
      }
      bctx.closePath();
      if (item.isHenan && zzWeight > 0.02) {
        bctx.fillStyle = `rgba(229, 141, 53, ${(0.14 * zzWeight).toFixed(3)})`;
        bctx.strokeStyle = `rgba(244, 174, 96, ${(0.58 * zzWeight).toFixed(3)})`;
        bctx.lineWidth = 1.2;
      } else {
        bctx.fillStyle = "rgba(12, 22, 26, 0.62)";
        bctx.strokeStyle = "rgba(154, 198, 190, 0.14)";
        bctx.lineWidth = 0.7;
      }
      bctx.fill();
      bctx.stroke();
    }
  }

  function mapScale() {
    return Math.min(mapFrame.width / 54, mapFrame.height / 38) * camZoom;
  }

  function project(lon, lat) {
    const scale = mapScale();
    return [
      mapFrame.x + (lon - camLon) * 0.822 * scale,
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
    if (progressEl) {
      progressEl.style.transform = `scaleX(${scrollP.toFixed(4)})`;
    }
  }

  function setBeatUI(beatIdx) {
    if (beatIdx === activeBeat) return;
    activeBeat = beatIdx;
    tabs.select(beatIdx);
    if (cueLabelEl) {
      cueLabelEl.textContent = reducedMotion
        ? `0${beatIdx + 1} / 03 · ${beatBtns[beatIdx].lastElementChild.textContent}`
        : ZY_CUES[beatIdx];
    }
  }

  function drawTip(tip, progress, bright) {
    if (!tip || reducedMotion || progress <= 0.01 || progress >= 1) return;
    const [x, y] = tip;
    ctx.save();
    ctx.globalAlpha *= smoothstep(0, 0.08, progress) * (1 - smoothstep(0.86, 1, progress));
    ctx.beginPath();
    ctx.arc(x, y, bright ? 5.4 : 4.2, 0, Math.PI * 2);
    ctx.fillStyle = bright ? "rgba(244,174,96,0.32)" : "rgba(122,216,197,0.34)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, bright ? 2.3 : 1.9, 0, Math.PI * 2);
    ctx.fillStyle = bright ? "#fff2d8" : "#e6f2ef";
    ctx.fill();
    ctx.restore();
  }

  function mapLabel(label, position, alpha = 1) {
    if (!position) return;
    // Maintain legibility where a line must pass behind the city name.
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(1, 7, 8, 0.90)";
    ctx.lineWidth = 3.5;
    ctx.strokeText(label, ...position);
    ctx.fillText(label, ...position);
    ctx.restore();
  }

  function drawCityPairs(alpha) {
    if (alpha < 0.01) return;
    const selected = previewPair ?? selectedPair;
    const pairs = featuredPairs.map((pair) => pair.coords.every(Boolean) ? pair.coords.map((xy) => project(...xy)) : []);
    const points = pairs.flat();
    const place = makeLabelPlacer(mapFrame, points);
    ctx.save();
    ctx.globalAlpha = alpha;
    // Compare endpoints, not surveyed tracks. Keep the link schematic and dashed.
    for (const idx of [...pairs.keys()].filter((i) => i !== selected).concat(selected)) {
      const [a, b] = pairs[idx];
      if (!a || !b) continue;
      const active = idx === selected;
      const bend = Math.min(50, Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.36);
      const mid = [(a[0] + b[0]) / 2 - bend, (a[1] + b[1]) / 2 - bend];
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.quadraticCurveTo(...mid, ...b);
      ctx.strokeStyle = active ? "#F4AE60" : "rgba(122,216,197,0.34)";
      ctx.lineWidth = active ? 1.9 : 1;
      ctx.setLineDash(active ? [5, 3] : [2, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const [j, pt] of [a, b].entries()) {
        ctx.beginPath();
        ctx.arc(...pt, active ? 4 : 2.3, 0, Math.PI * 2);
        ctx.fillStyle = active ? "#F4AE60" : "rgba(122,216,197,0.68)";
        ctx.fill();
        if (!active) continue;
        ctx.beginPath();
        ctx.arc(...pt, 8, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(244,174,96,0.45)";
        ctx.lineWidth = 1;
        ctx.stroke();
        const label = featuredPairs[idx].cities[j];
        ctx.font = '600 12px "PingFang SC", sans-serif';
        const position = place(pt, ctx.measureText(label).width, j ? [-10, 14] : [10, -8]);
        ctx.fillStyle = "#F2F7F5";
        mapLabel(label, position);
      }
    }
    const pair = featuredPairs[selected];
    ctx.textAlign = "center";
    ctx.font = '500 12px "JetBrains Mono", "PingFang SC", sans-serif';
    const baseY = Math.round(mapFrame.height * 0.89);
    ctx.fillStyle = "#F4AE60";
    ctx.fillText(pair.n + "   " + pair.bef + " h → " + pair.aft + " h", mapFrame.x, baseY);
    ctx.font = '11px "PingFang SC", sans-serif';
    ctx.fillStyle = "#9EBAB6";
    ctx.fillText(pair.ym + "  " + pair.line + "  ·  节省 " + pair.cut + " h", mapFrame.x, baseY + 18);
    ctx.restore();
  }

  function drawFrame() {
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);

    const p = smoothP;
    const beatIdx = p < 0.32 ? 0 : p < 0.70 ? 1 : 2;
    setBeatUI(beatIdx);

    // Beat 0: zero-reflow GPU scaleX compression bars collapsing bef -> aft across 0.02..0.24
    const compressT = reducedMotion ? 1 : smoothstep(0.02, 0.24, p);
    for (const row of pairAftRows) {
      const cur = lerp(row.bef, row.aft, compressT);
      if (row.bar) row.bar.style.transform = `scaleX(${(cur / 100).toFixed(4)})`;
    }

    // Plateau camera choreography: crisp transitions + calm dwell reading zones
    const toZZ = smoothstep(0.24, 0.38, p);
    const toWest = smoothstep(0.66, 0.78, p);

    const lon1 = lerp(108.5, 113.62, toZZ);
    const lat1 = lerp(33.8, 34.2, toZZ);
    const zoom1 = lerp(0.96, 1.82, toZZ);

    camLon = lerp(lon1, 103.8, toWest);
    camLat = lerp(lat1, 34.2, toWest);
    camZoom = lerp(zoom1, 1.04, toWest);

    const zzWeight = plateauBeat(p, 0.26, 0.38, 0.66, 0.78);
    const westWeight = smoothstep(0.68, 0.80, p);

    renderBaseCache(zzWeight);
    ctx.drawImage(baseCache, 0, 0, w, h);

    drawCityPairs(1 - smoothstep(0.24, 0.32, p));

    // 3. Beat 1: ZHENGZHOU "中 / 米" 8-RAY CENTRAL HUB RADIATION!
    const zzPt = project(ZHENGZHOU[0], ZHENGZHOU[1]);
    if (zzWeight > 0.01) {
      // Draw the cross first, followed by the diagonals that complete 米.
      // All eight settle by the centre of the tab's reading position.
      const cross = reducedMotion ? 1 : smoothstep(0.24, 0.435, p);
      const diagonals = reducedMotion ? 1 : smoothstep(0.315, 0.515, p);
      ctx.save();
      ctx.globalAlpha = zzWeight;

      const ringLabels = [];
      // Subtle architectural "中" / concentric 2h & 4h orbital range rings centered on Zhengzhou
      if (zzWeight > 0.05) {
        ctx.save();
        for (const [mult, label] of [
          [5.4, "2H 交通圈"],
          [10.2, `4H 可达 ${zz4hTargets.length} 城`],
        ]) {
          const rPx = mult * mapScale() * 0.822;
          ctx.beginPath();
          ctx.arc(zzPt[0], zzPt[1], rPx, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(122, 216, 197, ${(0.24 * zzWeight).toFixed(3)})`;
          ctx.setLineDash([4, 6]);
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.setLineDash([]);
          ringLabels.push({ label, pt: [zzPt[0], zzPt[1] - rPx] });
        }

        // Architectural watermark "中" centered lightly behind Zhengzhou's vertical + horizontal cross
        ctx.font = `700 ${Math.round(Math.min(w, h) * 0.24)}px "Space Grotesk", "PingFang SC", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(244, 174, 96, ${(0.045 * zzWeight).toFixed(3)})`;
        ctx.fillText("中", zzPt[0], zzPt[1]);
        ctx.restore();
      }

      // Draw all 8 radial high-speed lines radiating out of Zhengzhou ("米")
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const ray of ZHENGZHOU_RAYS) {
        const extent = ray.primary ? cross : diagonals;
        if (extent <= 0) continue;
        const tip = traceProjectedPath(ctx, ray.pts.map(pt => project(...pt)), extent);
        ctx.strokeStyle = ray.primary ? "rgba(229,141,53,0.28)" : "rgba(122,216,197,0.20)";
        ctx.lineWidth = ray.primary ? 5.2 : 3.2;
        ctx.stroke();
        ctx.strokeStyle = ray.primary ? "rgba(244,174,96,0.95)" : "rgba(154,232,218,0.82)";
        ctx.lineWidth = ray.primary ? 1.85 : 1.25;
        ctx.stroke();
        drawTip(tip, extent, ray.primary);
      }

      const stops = zz4hTargets.map(t => ({ ...t, pt: project(...t.c) }));
      const place = makeLabelPlacer(mapFrame, [zzPt, ...stops.map(t => t.pt)]);
      const title = "郑州 · 中原枢纽";
      ctx.font = '600 12px "Space Grotesk", "PingFang SC", sans-serif';
      const hubLabel = place(zzPt, ctx.measureText(title).width, [10, -10], true);
      if (zzWeight > 0.15) {
        ctx.font = '500 10px "Space Grotesk", "PingFang SC", sans-serif';
        for (const t of stops) {
          ctx.beginPath();
          ctx.arc(...t.pt, 3.0, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(230, 244, 240, ${(0.92 * zzWeight).toFixed(3)})`;
          ctx.fill();
          const label = `${t.n} ${t.h}`;
          const pos = place(t.pt, ctx.measureText(label).width, LABEL_OFFSET[t.n]);
          if (!pos) continue;
          ctx.fillStyle = `rgba(210, 232, 228, ${(0.90 * zzWeight).toFixed(3)})`;
          mapLabel(label, pos);
        }
        ctx.font = '500 9.5px "JetBrains Mono", monospace';
        ctx.fillStyle = `rgba(122, 216, 197, ${(0.72 * zzWeight).toFixed(3)})`;
        for (const { label, pt } of ringLabels.reverse()) {
          const pos = place(pt, ctx.measureText(label).width, [10, -4]);
          if (pos) ctx.fillText(label, ...pos);
        }
      }

      // Zhengzhou Origin Beacon with breathing ripple
      const rippleR = 8 + ((pulsePhase * 26) % 28);
      const rippleOp = (1 - (rippleR - 8) / 28) * 0.72;
      ctx.beginPath();
      ctx.arc(zzPt[0], zzPt[1], rippleR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(244, 174, 96, ${rippleOp.toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(zzPt[0], zzPt[1], 5.5, 0, Math.PI * 2);
      ctx.fillStyle = "#F4AE60";
      ctx.fill();

      ctx.font = '600 12px "Space Grotesk", "PingFang SC", sans-serif';
      ctx.fillStyle = "#FFFFFF";
      mapLabel(title, hubLabel);
      ctx.restore();
      ctx.restore();
    }

    // 4. Beat 2: Western & Cross-Regional Breakthrough Corridors
    if (westWeight > 0.02) {
      const westGrow = reducedMotion ? 1 : smoothstep(0.67, 0.90, p);
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const labelPoints = WEST_CORRIDORS.map((wc) => project(...wc.pts.at(-1)));
      const place = makeLabelPlacer(mapFrame, labelPoints);
      const captions = [];
      for (const wc of WEST_CORRIDORS) {
        ctx.strokeStyle = `rgba(122, 216, 197, ${(0.28 * westWeight).toFixed(3)})`;
        ctx.lineWidth = 5.0;
        const tip = traceProjectedPath(ctx, wc.pts.map(pt => project(...pt)), westGrow);
        ctx.stroke();

        ctx.strokeStyle = `rgba(176, 242, 230, ${(0.92 * westWeight).toFixed(3)})`;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        drawTip(tip, westGrow, true);
        if (tip && westGrow > 0.86) {
          ctx.beginPath();
          ctx.arc(tip[0], tip[1], 3.2, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(244,174,96,${smoothstep(0.86, 1, westGrow)})`;
          ctx.fill();
          if (westGrow >= 0.92) {
            ctx.font = '500 11px "PingFang SC", sans-serif';
            const previous = project(...wc.pts.at(-2));
            const offset = [previous[0] > tip[0] ? -9 : 9, previous[1] > tip[1] ? -8 : 13];
            const pos = place(tip, ctx.measureText(wc.name).width, offset);
            captions.push([wc.name, pos]);
          }
        }
      }
      ctx.fillStyle = "#e6f4f0";
      for (const [label, pos] of captions) mapLabel(label, pos, smoothstep(0.92, 1, westGrow));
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
      pulsePhase += dt * 1.1;
    }
    drawFrame();
    // Static reading frames can sleep. Scrolling wakes the camera again.
    const pulsing = smoothP > 0.26 && smoothP < 0.78;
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

  const pairButtons = [...section.querySelectorAll(".zy-cbar")];
  pairButtons.forEach((button, i) => {
    button.addEventListener("click", () => {
      selectedPair = i;
      previewPair = null;
      pairButtons.forEach((el, j) => el.setAttribute("aria-pressed", String(j === i)));
      drawFrame();
    });
    button.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "mouse") return;
      previewPair = i;
      drawFrame();
    });
    button.addEventListener("pointerleave", () => {
      if (previewPair == null) return;
      previewPair = null;
      drawFrame();
    });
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

  return { resize };
}
