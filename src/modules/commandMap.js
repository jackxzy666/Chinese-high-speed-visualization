import {
  FONT_SANS,
  THEME,
  fmtNum,
  matchSpeedTier,
  shortCityName,
  speedWidth,
} from "../data/loader.js?v=20261209d";
import {
  computeTopologyMetrics,
  getMilestoneTag,
} from "../algorithms/topology.js?v=20261209d";
import { scrambleText } from "./motion.js?v=20261209d";
import { sonifier } from "./sonification.js?v=20261209d";
import {
  adaptiveDamp,
  clamp,
  easeOutExpo,
  indexToWeightedScroll,
  lerp,
  weightedScrollToContinuous,
} from "./scrollEngine.js?v=20261209d";
import { escapeHtml } from "../utils/safeDom.js?v=20261209d";
import { isPageHidden, onPageVisibilityChange } from "../utils/lifecycle.js?v=20261209d";
import { onLanguageChange, t } from "../utils/i18n.js?v=20261209d";

const MAJOR_LEVELS = new Set(["直辖市", "省会"]);
const GAUGE_CIRC = 2 * Math.PI * 40; // 251.327
const MIN_YEAR = 2008;
const MAX_YEAR = 2026;
const MIN_TIME = 2008.0;
const MAX_TIME = 2026.99;

const RGB_AMBER = [244, 174, 96];
const RGB_350 = [122, 216, 197];
const RGB_250 = [141, 162, 158];
const RGB_200 = [70, 87, 86];
const RGB_FROST = [230, 242, 239];
const RGB_SLATE = [100, 120, 117];

function speedRgb(sp) {
  if (sp >= 350) return RGB_350;
  if (sp >= 250) return RGB_250;
  return RGB_200;
}

function mixRgba(a, b, t, alpha) {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgba(${r}, ${g}, ${bl}, ${alpha.toFixed(3)})`;
}

/**
 * Continuous 19-year (2008-2026) verified historical chronology
 * so scrolling moves smoothly month-by-month with zero jump-cuts.
 */
const YEAR_CHRONICLE = {
  2008: { era: 0, code: "PHASE 01 // 2008 启幕", title: "京津破冰 · 零的起点", summary: "京津城际 350 km/h 首发，合武、胶济客专同步开通，全国 10 城初入高铁时代。" },
  2009: { era: 0, code: "PHASE 01 // 2009 纵深", title: "武广贯通 · 千公里提速", summary: "京广高铁武广段开通，单年新增 1,944 km，350 km/h 长距离干线首次跨省投运。" },
  2010: { era: 0, code: "PHASE 01 // 2010 点火", title: "郑西通中原 · 环岛初试", summary: "徐兰高铁郑西段贯通中原与关中，海南东环首探热带高铁，累计通达 51 城。" },
  2011: { era: 1, code: "PHASE 02 // 2011 东脊", title: "京沪全线 · 东部主轴", summary: "京沪高铁 1,318 km 全线运营，连通京津冀与长三角核心经济带，72 城并网。" },
  2012: { era: 1, code: "PHASE 02 // 2012 合龙", title: "京广纵贯 · 哈大破寒", summary: "京广郑武段打通南北大动脉、世界首条高寒高铁哈大通车，中原核心枢纽成形。" },
  2013: { era: 1, code: "PHASE 02 // 2013 沿海", title: "东南闭环 · 初探边疆", summary: "杭深沿海干线全线贯通，新疆博尔塔拉与云南楚雄率先接入，127 城跨入网内。" },
  2014: { era: 2, code: "PHASE 03 // 2014 西进", title: "兰新贯漠 · 贵广入黔", summary: "兰新 1,776 km 穿越河西走廊，贵广穿行西南喀斯特，单年新增 5,863 km 创早期高峰。" },
  2015: { era: 2, code: "PHASE 03 // 2015 扩网", title: "合福贯闽 · 热带闭环", summary: "合福高铁、长珲入延边、海南西环建成全球首条热带环岛高铁，195 城连通。" },
  2016: { era: 2, code: "PHASE 03 // 2016 相变", title: "沪昆合龙 · 东西贯通", summary: "沪昆贵昆段与南昆百昆段开通，2,252 km 东西大动脉全线拉通，主网跨越连通相变。" },
  2017: { era: 3, code: "PHASE 04 // 2017 越岭", title: "西成穿秦岭 · 复兴号首发", summary: "西成高铁 93.5% 桥隧比打破蜀道天堑（−81.2%），宝兰连接西北，CR400AF 正式投运。" },
  2018: { era: 3, code: "PHASE 04 // 2018 跨境", title: "广深港入港 · 东北北拓", summary: "广深港高铁接入香港西九龙，承沈、哈佳、怀衡与大理段通车，单年新增 3,991 km。" },
  2019: { era: 3, code: "PHASE 04 // 2019 峰值", title: "中原成米 · 京张智启", summary: "单年 29 段 / 4,400 km 集中爆发：郑渝郑襄段、昌赣、武西与京张通车，恩施/湘西入网。" },
  2020: { era: 3, code: "PHASE 04 // 2020 加密", title: "银西纵贯 · 郑太补翼", summary: "银西 543 km 与郑太太焦段 354 km 贯通，宁夏接入主网，郑州「米」字骨架基本齐备。" },
  2021: { era: 4, code: "PHASE 05 // 2021 极东", title: "赣深南下 · 牡佳抵极东", summary: "京港赣深段、张吉怀及沈佳牡佳段通车，路网东抵黑龙江双鸭山（131.15°E）。" },
  2022: { era: 4, code: "PHASE 05 // 2022 八向", title: "郑渝全通 · 济郑合龙", summary: "郑渝襄万段与济郑濮郑段建成，郑州「米」字形八向高速放射走廊正式成型。" },
  2023: { era: 4, code: "PHASE 05 // 2023 高原", title: "沪宁沿江 · 挺进阿坝", summary: "沪宁沿江、福漳高铁与川青铁路接入四川阿坝藏族羌族自治州，268 城入网。" },
  2024: { era: 4, code: "PHASE 05 // 2024 跃升", title: "突破四万八 · 杭温兰张", summary: "杭温与兰张兰武段通车，全国高铁营业里程突破 4.8 万公里，占全球总程超七成。" },
  2025: { era: 4, code: "PHASE 05 // 2025 补链", title: "包银广湛 · 黔省全通", summary: "包银包惠段、广湛高铁及黔西南州接入，贵州实现全部地州市通高铁，281 城联网。" },
  2026: { era: 4, code: "PHASE 05 // 2026 定格", title: "雄商北极 · 全网自由探索", summary: "京港雄商段、十西段及最北端伊春入网，284 城最大连通率达 93.7%，可自由操控交互。" },
};

const ERA_TARGET_YEARS = [2010, 2012, 2016, 2019, 2026];
// Narrative-weighted scroll allocation across 2008..2026 (extra breathing room for 2014-2020 burst)
const YEAR_WEIGHTS = [
  0.75, 0.75, 0.80, 1.25, 1.25, 0.85,
  1.35, 1.20, 1.40, 1.45, 1.35, 1.50,
  1.35, 0.90, 0.95, 0.90, 1.00, 0.95, 1.05,
];

function quadPoint(ax, ay, cx, cy, bx, by, t) {
  const inv = 1 - t;
  return [
    inv * inv * ax + 2 * inv * t * cx + t * t * bx,
    inv * inv * ay + 2 * inv * t * cy + t * t * by,
  ];
}

function pointToSegDistSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return (px - x1) * (px - x1) + (py - y1) * (py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return (px - projX) * (px - projX) + (py - projY) * (py - projY);
}

export function initCommandMap(data) {
  const mapEl = document.getElementById("cMap");
  if (!mapEl) return null;

  const evoSection = document.getElementById("evolution");
  const evoStage = document.getElementById("commandDeck");
  const flowCanvas = document.getElementById("evoFlowCanvas");
  const flowCtx = flowCanvas ? flowCanvas.getContext("2d") : null;
  const tooltipEl = document.getElementById("evoTooltip");

  const storyCardEl = evoSection?.querySelector(".evo-story-card");
  const storyCodeEl = document.getElementById("evoStoryCode");
  const storyTitleEl = document.getElementById("evoStoryTitle");
  const storySummaryEl = document.getElementById("evoStorySummary");
  const sparkEl = document.getElementById("evoSparkline");
  const scrollProgressEl = document.getElementById("evoScrollProgress");
  const resumeBtn = document.getElementById("btnEvoResumeScroll");
  const storyStepBtns = [...document.querySelectorAll("[data-evo-beat]")];

  const slider = document.getElementById("yearSlider");
  const playBtn = document.getElementById("btnPlay");
  const playIcon = document.getElementById("playIcon");
  const yearEl = document.getElementById("hudYear");
  const monthEl = document.getElementById("hudMonth");
  const milestoneTagEl = document.getElementById("hudMilestoneTag");
  const chipsEl = document.getElementById("yearChips");
  const resetBtn = document.getElementById("btnResetMap");
  const milestoneBtns = [...document.querySelectorAll("#milestoneRail button")];

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const chart = window.echarts.init(mapEl);

  const cityByName = new Map(data.C.map((c) => [c.n, c]));

  // Precompute continuous opening timestamps tOpen for L, SC, and C
  const lineMonthByNY = new Map();
  const cityEarliestT = new Map();
  const allSegs = [];

  for (const d of data.L || []) {
    if (d.y <= 0) continue;
    const m = d.m >= 1 && d.m <= 12 ? d.m : 12;
    const tOpen = d.y + (m - 1) / 12;
    const nyKey = `${d.n}|${d.y}`;
    if (!lineMonthByNY.has(nyKey) || m < lineMonthByNY.get(nyKey)) {
      lineMonthByNY.set(nyKey, m);
    }
    for (const cname of [d.st, d.sd]) {
      if (!cname) continue;
      const cMeta = cityByName.get(cname);
      if (cMeta && cMeta.y0 === d.y) {
        const prev = cityEarliestT.get(cname);
        if (prev == null || tOpen < prev) cityEarliestT.set(cname, tOpen);
      }
    }
    if (d.d !== 0 && d.a && d.b) {
      allSegs.push({
        raw: d,
        isSC: false,
        tOpen,
        sp: d.sp || 250,
        t: d.t || "干线",
        st: d.st || "",
        sd: d.sd || "",
        a: d.a,
        b: d.b,
        rgb: speedRgb(d.sp || 250),
        baseW: speedWidth(d.sp || 250),
        ax: 0,
        ay: 0,
        bx: 0,
        by: 0,
        cx: 0,
        cy: 0,
        valid: false,
      });
    }
  }

  for (const s of data.SC || []) {
    if (s.y <= 0 || !s.a || !s.b) continue;
    const m = lineMonthByNY.get(`${s.n}|${s.y}`) ?? 6;
    const tOpen = s.y + (m - 1) / 12;
    allSegs.push({
      raw: s,
      isSC: true,
      tOpen,
      sp: s.sp || 250,
      t: "all",
      st: "",
      sd: "",
      a: s.a,
      b: s.b,
      rgb: speedRgb(s.sp || 250),
      baseW: speedWidth(s.sp || 250) * 0.78,
      ax: 0,
      ay: 0,
      bx: 0,
      by: 0,
      cx: 0,
      cy: 0,
      valid: false,
    });
  }

  // Sort segments by tOpen ascending so newer corridors draw cleanly above older corridors
  allSegs.sort((u, v) => u.tOpen - v.tOpen);

  const allCities = (data.C || []).map((c) => {
    const tOpen = cityEarliestT.has(c.n) ? cityEarliestT.get(c.n) : c.y0 + 0.45;
    const isMajor = MAJOR_LEVELS.has(c.lvl);
    return {
      raw: c,
      name: c.n,
      shortName: shortCityName(c.n),
      tOpen,
      isMajor,
      radius: isMajor
        ? 2.2 + Math.sqrt(c.st || 1) * 0.45
        : 1.4 + Math.sqrt(c.st || 1) * 0.3,
      px: 0,
      py: 0,
      valid: false,
    };
  });
  allCities.sort((u, v) => u.tOpen - v.tOpen);

  // Cached per-filter 19-year topology lookup (O(1) per frame!)
  const topoCache = new Map();
  function getTopoSeries(spFilter, tpFilter) {
    const key = `${spFilter}|${tpFilter}`;
    if (topoCache.has(key)) return topoCache.get(key);
    const arr = [];
    for (let y = MIN_YEAR; y <= MAX_YEAR; y++) {
      arr.push(computeTopologyMetrics(data, y, spFilter, tpFilter));
    }
    topoCache.set(key, arr);
    return arr;
  }

  const baseSeries = getTopoSeries("all", "all");
  const maxSeriesKm = Math.max(...baseSeries.map((d) => d.totalKm), 1);

  const isTouchViewport = () =>
    window.matchMedia("(pointer: coarse)").matches || window.innerWidth <= 900;
  const getDefaultZoom = () => (window.innerWidth <= 820 ? 1.02 : 1.18);
  const getDefaultCenter = () => (window.innerWidth <= 820 ? [104.2, 35.4] : [105.2, 35.8]);
  let mapPanUnlocked = false;

  function syncMapTouchAction() {
    const allowDrag = !isTouchViewport() || mapPanUnlocked;
    const ta = allowDrag ? "none" : "pan-y";
    mapEl.style.touchAction = ta;
    mapEl.querySelectorAll("canvas, div").forEach((el) => {
      el.style.touchAction = ta;
    });
  }

  // ECharts keeps ONLY the interactive MNR geo base map (zero line/scatter setOption blinks!)
  // On touch/mobile devices, disable single-finger roam by default so vertical swiping ALWAYS scrolls the story!
  chart.setOption({
    backgroundColor: "transparent",
    textStyle: { fontFamily: FONT_SANS },
    tooltip: { show: false },
    geo: {
      map: "cn",
      roam: isTouchViewport() ? false : "move",
      zoom: getDefaultZoom(),
      center: getDefaultCenter(),
      scaleLimit: { min: 0.85, max: 6 },
      itemStyle: {
        areaColor: THEME.mapArea,
        borderColor: THEME.mapBorder,
        borderWidth: 0.85,
      },
      emphasis: {
        itemStyle: { areaColor: THEME.mapAreaHover },
        label: { show: false },
      },
      select: { disabled: true },
    },
    series: [
      {
        type: "scatter",
        coordinateSystem: "geo",
        silent: true,
        data: [],
      },
    ],
  });
  syncMapTouchAction();

  // Canvas & projection state
  let w = 0;
  let h = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let projDirty = true;

  let timeTarget = reducedMotion ? MAX_TIME : MIN_TIME;
  let timeCurrent = timeTarget;
  let speedFilter = "all";
  let typeFilter = "all";
  let focusedHub = null;
  let playing = false;
  let scrollDriven = !reducedMotion;
  let mapZoom = getDefaultZoom();
  let inView = false;
  let rafId = 0;
  let lastTs = performance.now();
  let lastDiscreteKey = "";
  let lastContinuousKey = "";
  let hoveredHit = null;

  function resizeCanvas() {
    if (!flowCanvas || !flowCtx) return;
    const rect = mapEl.getBoundingClientRect();
    w = Math.max(1, Math.round(rect.width));
    h = Math.max(1, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    flowCanvas.width = Math.floor(w * dpr);
    flowCanvas.height = Math.floor(h * dpr);
    flowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const allowDrag = !isTouchViewport() || mapPanUnlocked;
    chart.setOption({ geo: { roam: allowDrag ? "move" : false } });
    syncMapTouchAction();
    projDirty = true;
  }

  function reprojectAll() {
    projDirty = false;
    for (const seg of allSegs) {
      const pa = chart.convertToPixel("geo", seg.a);
      const pb = chart.convertToPixel("geo", seg.b);
      if (
        !pa ||
        !pb ||
        !Number.isFinite(pa[0]) ||
        !Number.isFinite(pa[1]) ||
        !Number.isFinite(pb[0]) ||
        !Number.isFinite(pb[1])
      ) {
        seg.valid = false;
        continue;
      }
      seg.ax = pa[0];
      seg.ay = pa[1];
      seg.bx = pb[0];
      seg.by = pb[1];
      const dx = pb[0] - pa[0];
      const dy = pb[1] - pa[1];
      // Match ECharts curveness: 0.05
      seg.cx = (pa[0] + pb[0]) * 0.5 - dy * 0.05;
      seg.cy = (pa[1] + pb[1]) * 0.5 + dx * 0.05;
      seg.valid = true;
    }

    for (const c of allCities) {
      const p = chart.convertToPixel("geo", [c.raw.x, c.raw.yy]);
      if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) {
        c.valid = false;
        continue;
      }
      c.px = p[0];
      c.py = p[1];
      c.valid = true;
    }
  }

  chart.on("georoam", () => {
    projDirty = true;
    hideTooltip();
    drawFlowCanvas(performance.now() / 1000);
  });

  function setGauge(arcId, pct) {
    const el = document.getElementById(arcId);
    if (!el) return;
    const clamped = clamp(pct, 0, 100);
    el.style.strokeDashoffset = (GAUGE_CIRC * (1 - clamped / 100)).toFixed(1);
  }

  function renderSparkline(tFloat) {
    if (!sparkEl) return;
    const W = 286;
    const H = 44;
    const padX = 4;
    const padY = 5;
    const spanW = W - padX * 2;
    const spanH = H - padY * 2;
    const normT = clamp((tFloat - MIN_YEAR) / (MAX_YEAR - MIN_YEAR), 0, 1);
    const idxF = normT * (baseSeries.length - 1);
    const i0 = Math.floor(idxF);
    const i1 = Math.min(baseSeries.length - 1, i0 + 1);
    const frac = idxF - i0;

    const kmPts = baseSeries.map((d, i) => [
      padX + (i / (baseSeries.length - 1)) * spanW,
      H - padY - (d.totalKm / maxSeriesKm) * spanH,
    ]);
    const bfsPts = baseSeries.map((d, i) => [
      padX + (i / (baseSeries.length - 1)) * spanW,
      H - padY - (d.giantRatio / 100) * spanH,
    ]);

    const cxVal = padX + normT * spanW;
    const kyVal = lerp(kmPts[i0][1], kmPts[i1][1], frac);
    const byVal = lerp(bfsPts[i0][1], bfsPts[i1][1], frac);

    const toPoly = (arr) => arr.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    const activeKm = kmPts.slice(0, i0 + 1);
    activeKm.push([cxVal, kyVal]);
    const activeBfs = bfsPts.slice(0, i0 + 1);
    activeBfs.push([cxVal, byVal]);

    const cx = cxVal.toFixed(1);
    const ky = kyVal.toFixed(1);
    const by = byVal.toFixed(1);

    sparkEl.innerHTML =
      `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" aria-hidden="true">` +
      `<polyline points="${toPoly(kmPts)}" fill="none" stroke="rgba(244,174,96,0.18)" stroke-width="1"/>` +
      `<polyline points="${toPoly(bfsPts)}" fill="none" stroke="rgba(122,216,197,0.18)" stroke-width="1" stroke-dasharray="2 2"/>` +
      `<line x1="${cx}" y1="2" x2="${cx}" y2="${H - 2}" stroke="rgba(226,240,236,0.22)" stroke-width="1"/>` +
      `<polyline points="${toPoly(activeBfs)}" fill="none" stroke="#7AD8C5" stroke-width="1.4"/>` +
      `<polyline points="${toPoly(activeKm)}" fill="none" stroke="#F4AE60" stroke-width="1.8"/>` +
      `<circle cx="${cx}" cy="${by}" r="2.6" fill="#7AD8C5"/>` +
      `<circle cx="${cx}" cy="${ky}" r="3.2" fill="#F4AE60"/>` +
      `</svg>`;
  }

  let storyInitDone = false;
  let storyAnimTimer = null;
  function updateStoryCard(year) {
    const info = YEAR_CHRONICLE[year] || YEAR_CHRONICLE[2026];
    if (storyCodeEl) storyCodeEl.textContent = info.code;
    if (storyTitleEl) storyTitleEl.textContent = info.title;
    if (storySummaryEl) storySummaryEl.textContent = info.summary;
    storyStepBtns.forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.evoBeat) === info.era);
    });
    if (storyInitDone && storyCardEl && !reducedMotion) {
      storyCardEl.classList.remove("is-updating");
      void storyCardEl.offsetWidth;
      storyCardEl.classList.add("is-updating");
      clearTimeout(storyAnimTimer);
      storyAnimTimer = setTimeout(() => storyCardEl.classList.remove("is-updating"), 260);
    }
    storyInitDone = true;
  }

  let lastSoundYear = -1;
  function updateDiscreteHud(displayYear, force = false) {
    const key = `${displayYear}|${speedFilter}|${typeFilter}|${focusedHub || ""}`;
    if (!force && key === lastDiscreteKey) return;
    lastDiscreteKey = key;

    const series = getTopoSeries(speedFilter, typeFilter);
    const topo = series[clamp(displayYear - MIN_YEAR, 0, series.length - 1)];

    if (displayYear !== lastSoundYear) {
      const prevYear = lastSoundYear;
      lastSoundYear = displayYear;
      if (prevYear >= MIN_YEAR && topo.newLines.length > 0) {
        const lead = topo.newLines[0];
        const lon = lead?.a?.[0] ?? 113.6;
        sonifier.playCorridorPulse({ speed: lead?.sp || 350, lon, intensity: 0.72 });
      }
      sonifier.setNetworkState(topo.giantRatio / 100, topo.highSpeedRatio / 100);
    }

    if (yearEl) yearEl.textContent = String(displayYear);
    const nextTag = getMilestoneTag(displayYear);
    if (milestoneTagEl && milestoneTagEl.textContent !== nextTag) {
      scrambleText(milestoneTagEl, nextTag, 320);
    }

    updateStoryCard(displayYear);

    let activeM = milestoneBtns[0];
    for (const btn of milestoneBtns) {
      if (Number(btn.dataset.y) <= displayYear) activeM = btn;
    }
    milestoneBtns.forEach((b) => b.classList.toggle("active", b === activeM));

    // Annual delta counts
    const newCountEl = document.getElementById("hudNewCount");
    const newKmEl = document.getElementById("hudNewKm");
    const compEl = document.getElementById("topoComponents");
    if (newCountEl) newCountEl.textContent = `${topo.newCount} 条`;
    if (newKmEl) newKmEl.textContent = `${fmtNum(Math.round(topo.newKm))} km`;
    if (compEl) compEl.textContent = String(topo.components);

    // Interactive Top 5 Hubs List
    const hubList = document.getElementById("topoHubList");
    if (hubList) {
      const maxDeg = topo.hubs[0]?.degree || 1;
      hubList.innerHTML = topo.hubs.length
        ? topo.hubs
            .map(
              (h, idx) =>
                `<li data-hub="${h.name}" class="${focusedHub === h.name ? "focused" : ""}">` +
                `<span class="rk-idx">0${idx + 1}</span>` +
                `<span class="rk-name">${h.shortName}</span>` +
                `<span class="rk-track"><i class="rk-fill" style="width:${(h.degree / maxDeg) * 100}%"></i></span>` +
                `<span class="rk-val">${h.degree}</span>` +
                `</li>`
            )
            .join("")
        : `<li style="color:${THEME.muted};grid-column:1/-1;cursor:default">无匹配节点</li>`;

      hubList.querySelectorAll("li[data-hub]").forEach((li) => {
        li.addEventListener("click", () => {
          toggleFocusHub(li.dataset.hub);
        });
      });
    }

    // Deduplicated corridor chips (merges multi-province splits of the same corridor!)
    if (chipsEl) {
      const grouped = new Map();
      for (const d of topo.newLines) {
        const label = d.s || d.n;
        const prev = grouped.get(label);
        if (prev) {
          prev.km += d.km || 0;
          prev.sp = Math.max(prev.sp, d.sp || 0);
        } else {
          grouped.set(label, { label, km: d.km || 0, sp: d.sp || 0 });
        }
      }
      const uniqueChips = [...grouped.values()].sort((a, b) => b.km - a.km);
      chipsEl.innerHTML = uniqueChips.length
        ? uniqueChips
            .slice(0, 14)
            .map(
              (c) =>
                `<span class="year-chip"><b>${c.label}</b><span>${
                  c.km ? Math.round(c.km) + " km" : c.sp + " km/h"
                }</span></span>`
            )
            .join("")
        : `<span class="year-chip">当前条件下无新通区段</span>`;
    }
  }

  function updateContinuousHud(tFloat, force = false) {
    const y0 = clamp(Math.floor(tFloat), MIN_YEAR, MAX_YEAR);
    const y1 = Math.min(MAX_YEAR, y0 + 1);
    const frac = clamp(tFloat - y0, 0, 1);
    const monthNum = Math.min(12, Math.floor(frac * 12) + 1);

    const contKey = `${Math.round(tFloat * 24)}|${speedFilter}|${typeFilter}`;
    if (!force && contKey === lastContinuousKey) return;
    lastContinuousKey = contKey;

    if (monthEl) {
      monthEl.textContent = `.${String(monthNum).padStart(2, "0")}`;
    }
    if (slider && document.activeElement !== slider) {
      slider.value = clamp(tFloat, MIN_YEAR, 2026.95).toFixed(2);
    }

    const series = getTopoSeries(speedFilter, typeFilter);
    const t0 = series[y0 - MIN_YEAR];
    const t1 = series[y1 - MIN_YEAR];
    const useBlend = y0 < MAX_YEAR && frac > 0.01;

    const totalKm = useBlend ? lerp(t0.totalKm, t1.totalKm, frac) : t0.totalKm;
    const cityCount = useBlend ? Math.round(lerp(t0.cityCount, t1.cityCount, frac)) : t0.cityCount;
    const giantRatio = useBlend ? lerp(t0.giantRatio, t1.giantRatio, frac) : t0.giantRatio;
    const hsRatio = useBlend ? lerp(t0.highSpeedRatio, t1.highSpeedRatio, frac) : t0.highSpeedRatio;
    const avgDeg = useBlend ? lerp(t0.avgDegree, t1.avgDegree, frac) : t0.avgDegree;

    const totalKmEl = document.getElementById("hudTotalKm");
    const cityCountEl = document.getElementById("hudCityCount");
    const giantEl = document.getElementById("topoGiant");
    const hsEl = document.getElementById("topoHighSpeed");
    const avgDegEl = document.getElementById("topoAvgDeg");

    if (totalKmEl) totalKmEl.textContent = `${(totalKm / 10000).toFixed(2)} 万 km`;
    if (cityCountEl) cityCountEl.textContent = `${cityCount} 座`;
    if (giantEl) giantEl.textContent = `${giantRatio.toFixed(1)}%`;
    setGauge("gaugeGiantArc", giantRatio);
    if (hsEl) hsEl.textContent = `${hsRatio.toFixed(1)}%`;
    setGauge("gaugeSpeedArc", hsRatio);
    if (avgDegEl) avgDegEl.textContent = avgDeg.toFixed(2);

    renderSparkline(tFloat);
  }

  function isSegVisible(seg, tFloat) {
    if (!seg.valid || seg.tOpen > tFloat) return false;
    if (!matchSpeedTier(seg.sp, speedFilter)) return false;
    if (seg.isSC) return typeFilter === "all";
    if (typeFilter !== "all" && seg.t !== typeFilter) return false;
    return true;
  }

  function drawFlowCanvas(nowSec) {
    if (!flowCtx || !w || !h) return;
    if (projDirty) reprojectAll();

    flowCtx.clearRect(0, 0, w, h);
    const tFloat = timeCurrent;
    const hasFilter = speedFilter !== "all" || typeFilter !== "all";
    const activeCityNames = hasFilter ? new Set() : null;

    flowCtx.save();
    flowCtx.lineCap = "round";
    flowCtx.lineJoin = "round";

    // Pass 1: Continuous progressive corridor drawing + smooth amber->tier RGB cooling
    for (const seg of allSegs) {
      if (!isSegVisible(seg, tFloat)) continue;

      if (activeCityNames && !seg.isSC) {
        if (seg.st) activeCityNames.add(seg.st);
        if (seg.sd) activeCityNames.add(seg.sd);
      }

      const age = tFloat - seg.tOpen;
      const grow = reducedMotion ? 1 : easeOutExpo(clamp(age / 0.36, 0, 1));
      const cool = clamp((age - 0.36) / 1.0, 0, 1);
      const isHubLink = Boolean(focusedHub) && !seg.isSC && (seg.st === focusedHub || seg.sd === focusedHub);
      const isHovered = hoveredHit?.type === "seg" && hoveredHit.item === seg;

      let strokeColor;
      let lw;
      if (isHovered) {
        strokeColor = "rgba(255, 240, 210, 0.98)";
        lw = seg.baseW + 1.5;
      } else if (focusedHub) {
        if (isHubLink) {
          strokeColor = "rgba(244, 174, 96, 0.96)";
          lw = 2.6;
        } else {
          strokeColor = mixRgba(seg.rgb, seg.rgb, 1, 0.14);
          lw = seg.baseW * 0.85;
        }
      } else {
        const targetAlpha = seg.isSC ? 0.34 : seg.sp >= 350 ? 0.68 : 0.42;
        const alpha = lerp(0.95, targetAlpha, cool);
        strokeColor = mixRgba(RGB_AMBER, seg.rgb, cool, alpha);
        lw = seg.baseW + 0.85 * (1 - cool);
      }

      // Subtle warm glow halo while newly opening or hub-focused
      if ((cool < 0.55 && !focusedHub) || isHubLink || isHovered) {
        const glowAlpha = isHovered ? 0.32 : isHubLink ? 0.28 : (1 - cool / 0.55) * 0.22;
        flowCtx.strokeStyle = `rgba(229, 141, 53, ${glowAlpha.toFixed(3)})`;
        flowCtx.lineWidth = lw + 3.2;
        flowCtx.beginPath();
        if (grow >= 0.995) {
          flowCtx.moveTo(seg.ax, seg.ay);
          flowCtx.quadraticCurveTo(seg.cx, seg.cy, seg.bx, seg.by);
        } else {
          const steps = 10;
          for (let s = 0; s <= steps; s++) {
            const [x, y] = quadPoint(seg.ax, seg.ay, seg.cx, seg.cy, seg.bx, seg.by, (s / steps) * grow);
            if (s === 0) flowCtx.moveTo(x, y);
            else flowCtx.lineTo(x, y);
          }
        }
        flowCtx.stroke();
      }

      // Core rail line
      flowCtx.strokeStyle = strokeColor;
      flowCtx.lineWidth = lw;
      flowCtx.beginPath();
      if (grow >= 0.995) {
        flowCtx.moveTo(seg.ax, seg.ay);
        flowCtx.quadraticCurveTo(seg.cx, seg.cy, seg.bx, seg.by);
      } else {
        const steps = 10;
        for (let s = 0; s <= steps; s++) {
          const [x, y] = quadPoint(seg.ax, seg.ay, seg.cx, seg.cy, seg.bx, seg.by, (s / steps) * grow);
          if (s === 0) flowCtx.moveTo(x, y);
          else flowCtx.lineTo(x, y);
        }
      }
      flowCtx.stroke();

      // Leading construction spark while actively drawing in
      if (!reducedMotion && grow > 0.03 && grow < 0.99 && !focusedHub) {
        const [tx, ty] = quadPoint(seg.ax, seg.ay, seg.cx, seg.cy, seg.bx, seg.by, grow);
        flowCtx.beginPath();
        flowCtx.arc(tx, ty, 5.2, 0, Math.PI * 2);
        flowCtx.fillStyle = "rgba(244, 174, 96, 0.28)";
        flowCtx.fill();

        flowCtx.beginPath();
        flowCtx.arc(tx, ty, 2.2, 0, Math.PI * 2);
        flowCtx.fillStyle = "#FFF2D8";
        flowCtx.fill();
      }
    }

    // Pass 2: Clean city dots + single crisp ignition ring (zero muddy orange blobs!)
    const placedLabels = [];
    flowCtx.font = `500 9.5px ${FONT_SANS}`;
    flowCtx.textBaseline = "middle";

    for (const c of allCities) {
      if (!c.valid || c.tOpen > tFloat) continue;
      if (activeCityNames && !activeCityNames.has(c.name)) continue;

      const age = tFloat - c.tOpen;
      const isFocused = focusedHub === c.name;
      const isHovered = hoveredHit?.type === "city" && hoveredHit.item === c;

      // Single delicate expanding ignition ring when a city first joins the network
      if (!reducedMotion && !focusedHub && age >= 0 && age < 0.45) {
        const pIgn = age / 0.45;
        const ringR = 3 + pIgn * 13;
        const ringAlpha = (1 - pIgn) * 0.55;
        flowCtx.beginPath();
        flowCtx.arc(c.px, c.py, ringR, 0, Math.PI * 2);
        flowCtx.strokeStyle = `rgba(244, 174, 96, ${ringAlpha.toFixed(3)})`;
        flowCtx.lineWidth = 1.0;
        flowCtx.stroke();
      }

      if (isFocused) {
        const ripR = 6 + ((nowSec * 18) % 18);
        const ripOp = (1 - (ripR - 6) / 18) * 0.68;
        flowCtx.beginPath();
        flowCtx.arc(c.px, c.py, ripR, 0, Math.PI * 2);
        flowCtx.strokeStyle = `rgba(244, 174, 96, ${ripOp.toFixed(3)})`;
        flowCtx.lineWidth = 1.25;
        flowCtx.stroke();

        flowCtx.beginPath();
        flowCtx.arc(c.px, c.py, 5.2, 0, Math.PI * 2);
        flowCtx.fillStyle = "#F4AE60";
        flowCtx.fill();
        flowCtx.strokeStyle = "#030506";
        flowCtx.lineWidth = 1.1;
        flowCtx.stroke();
      } else {
        const cool = clamp(age / 0.6, 0, 1);
        const baseRgb = c.isMajor ? RGB_FROST : RGB_SLATE;
        const baseAlpha = focusedHub ? 0.24 : c.isMajor ? 0.92 : 0.56;
        const dotAlpha = lerp(0.98, baseAlpha, cool);
        const r = isHovered ? c.radius + 1.8 : c.radius + (1 - cool) * 0.9;

        flowCtx.beginPath();
        flowCtx.arc(c.px, c.py, r, 0, Math.PI * 2);
        flowCtx.fillStyle = isHovered
          ? "#F4AE60"
          : mixRgba(RGB_AMBER, baseRgb, cool, dotAlpha);
        flowCtx.fill();
        if (c.isMajor || isHovered) {
          flowCtx.strokeStyle = "rgba(3, 5, 6, 0.85)";
          flowCtx.lineWidth = 0.7;
          flowCtx.stroke();
        }
      }

      // Major hub label with smooth fade-in and bounding-box collision culling
      // While a custom route is lit, its own station labels take over; hub labels would collide with them
      if (c.isMajor && !focusedHub && !customRoute) {
        const labelAlpha = clamp(age / 0.3, 0, 1) * 0.82;
        if (labelAlpha > 0.05) {
          const lx = c.px + 6;
          const ly = c.py;
          const tw = flowCtx.measureText(c.shortName).width;
          const box = [lx - 2, ly - 7, lx + tw + 3, ly + 7];
          let collides = false;
          for (const b of placedLabels) {
            if (box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]) {
              collides = true;
              break;
            }
          }
          if (!collides) {
            placedLabels.push(box);
            flowCtx.fillStyle = `rgba(152, 171, 167, ${labelAlpha.toFixed(3)})`;
            flowCtx.fillText(c.shortName, lx, ly);
          }
        }
      }
    }

    // Pass 3: Focused hub dark pill label on top
    if (focusedHub) {
      const fc = allCities.find((c) => c.name === focusedHub && c.valid);
      if (fc) {
        flowCtx.font = `600 11.5px ${FONT_SANS}`;
        const tw = flowCtx.measureText(fc.shortName).width + 14;
        const bx = clamp(fc.px - tw * 0.5, 8, w - tw - 8);
        const by = clamp(fc.py - 30, 8, h - 28);
        flowCtx.fillStyle = "rgba(6, 10, 12, 0.88)";
        flowCtx.strokeStyle = "rgba(229, 141, 53, 0.65)";
        flowCtx.lineWidth = 1;
        flowCtx.fillRect(bx, by, tw, 20);
        flowCtx.strokeRect(bx, by, tw, 20);
        flowCtx.fillStyle = "#FFFFFF";
        flowCtx.textAlign = "center";
        flowCtx.fillText(fc.shortName, bx + tw * 0.5, by + 10.5);
        flowCtx.textAlign = "left";
      }
    }

    drawCustomRoute(nowSec);
    flowCtx.restore();
  }

  // ===== Round 3: 284-city shortest-route light trail (AI curator <-> national map linkage) =====
  let customRoute = null;
  let routeTimers = [];
  let routeClearBtn = null;

  function clearCustomRoute() {
    routeTimers.forEach((id) => clearTimeout(id));
    routeTimers = [];
    customRoute = null;
    if (routeClearBtn) routeClearBtn.hidden = true;
    drawFlowCanvas(performance.now() / 1000);
  }

  function ensureRouteClearBtn(label) {
    if (!routeClearBtn && evoStage) {
      routeClearBtn = document.createElement("button");
      routeClearBtn.type = "button";
      routeClearBtn.className = "route-clear-btn mono";
      routeClearBtn.addEventListener("click", clearCustomRoute);
      evoStage.appendChild(routeClearBtn);
    }
    if (routeClearBtn) {
      routeClearBtn.textContent = String(label || "Clear route");
      routeClearBtn.hidden = false;
    }
  }

  function highlightCustomRoute(route, opts = {}) {
    if (!route || !route.found || !Array.isArray(route.cities) || route.cities.length < 2) return false;
    const pts = route.cities
      .map((n) => cityByName.get(n))
      .filter(Boolean)
      .map((c) => ({ name: c.n, short: shortCityName(c.n), x: c.x, y: c.yy }));
    if (pts.length < 2) return false;
    routeTimers.forEach((id) => clearTimeout(id));
    routeTimers = [];
    stopPlay();
    releaseScrollControl();
    focusedHub = null;
    setTargetTime(MAX_TIME, true);

    const n = pts.length;
    const cum = [0];
    for (let i = 1; i < n; i++) {
      const cosLat = Math.cos(((pts[i].y + pts[i - 1].y) * Math.PI) / 360);
      cum.push(cum[i - 1] + Math.hypot((pts[i].x - pts[i - 1].x) * cosLat, pts[i].y - pts[i - 1].y));
    }
    const total = Math.max(1e-6, cum[n - 1]);
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const span = Math.max((maxX - minX) * 0.82, maxY - minY);
    mapZoom = span > 24 ? 1.18 : span > 13 ? 1.7 : span > 6 ? 2.6 : 3.6;
    chart.setOption({ geo: { center: [(minX + maxX) / 2, (minY + maxY) / 2], zoom: mapZoom } });
    projDirty = true;
    if (resetBtn) resetBtn.hidden = false;

    const dur = reducedMotion ? 1 : clamp(1800 + n * 320, 2600, 6200);
    customRoute = { pts, cum, total, dur, t0: performance.now(), label: String(opts.label || "") };
    ensureRouteClearBtn(opts.clearLabel);

    const chimeStep = Math.max(1, Math.ceil(n / 12));
    for (let i = 0; i < n; i++) {
      if (i % chimeStep !== 0 && i !== n - 1) continue;
      const rank = Math.round((i / (n - 1)) * 7);
      routeTimers.push(
        setTimeout(() => sonifier.playArrivalChime(pts[i].x, rank), reducedMotion ? 0 : (cum[i] / total) * dur)
      );
    }
    renderAll(true);
    ensureLoop();
    return true;
  }

  function drawCustomRoute(nowSec) {
    const r = customRoute;
    if (!r || !flowCtx) return;
    const px = [];
    for (const p of r.pts) {
      const q = chart.convertToPixel("geo", [p.x, p.y]);
      if (!q || !Number.isFinite(q[0]) || !Number.isFinite(q[1])) return;
      px.push(q);
    }
    const last = px.length - 1;
    const prog = reducedMotion ? 1 : clamp((performance.now() - r.t0) / r.dur, 0, 1);
    const reach = prog * r.total;
    let tip = px[0];
    const trace = () => {
      flowCtx.beginPath();
      flowCtx.moveTo(px[0][0], px[0][1]);
      for (let i = 1; i <= last; i++) {
        if (r.cum[i] <= reach) {
          flowCtx.lineTo(px[i][0], px[i][1]);
          tip = px[i];
        } else {
          const f = clamp((reach - r.cum[i - 1]) / Math.max(1e-6, r.cum[i] - r.cum[i - 1]), 0, 1);
          tip = [lerp(px[i - 1][0], px[i][0], f), lerp(px[i - 1][1], px[i][1], f)];
          flowCtx.lineTo(tip[0], tip[1]);
          break;
        }
      }
      flowCtx.stroke();
    };

    flowCtx.save();
    flowCtx.lineCap = "round";
    flowCtx.lineJoin = "round";
    flowCtx.strokeStyle = "rgba(229, 141, 53, 0.22)";
    flowCtx.lineWidth = 9;
    trace();
    flowCtx.strokeStyle = "rgba(244, 174, 96, 0.96)";
    flowCtx.lineWidth = 3.2;
    trace();
    flowCtx.strokeStyle = "rgba(255, 244, 222, 0.92)";
    flowCtx.lineWidth = 1.1;
    trace();

    if (!reducedMotion) {
      let hx = tip[0];
      let hy = tip[1];
      if (prog >= 1) {
        const d = ((nowSec * 0.32) % 1) * r.total;
        for (let i = 1; i <= last; i++) {
          if (d <= r.cum[i]) {
            const f = clamp((d - r.cum[i - 1]) / Math.max(1e-6, r.cum[i] - r.cum[i - 1]), 0, 1);
            hx = lerp(px[i - 1][0], px[i][0], f);
            hy = lerp(px[i - 1][1], px[i][1], f);
            break;
          }
        }
      }
      flowCtx.beginPath();
      flowCtx.arc(hx, hy, 8, 0, Math.PI * 2);
      flowCtx.fillStyle = "rgba(255, 226, 170, 0.28)";
      flowCtx.fill();
      flowCtx.beginPath();
      flowCtx.arc(hx, hy, 3, 0, Math.PI * 2);
      flowCtx.fillStyle = "#FFF6E4";
      flowCtx.fill();
    }

    const labelSet = new Set([0, last]);
    const stepL = Math.ceil(px.length / 5);
    for (let i = stepL; i < last; i += stepL) labelSet.add(i);
    flowCtx.font = `600 11px ${FONT_SANS}`;
    flowCtx.textBaseline = "middle";
    const routeLabelBox = (q, i) => {
      const rightSide = q[0] > w - 96;
      const tx = q[0] + (rightSide ? -10 : 10);
      const tw = flowCtx.measureText(r.pts[i].short).width;
      const bx0 = rightSide ? tx - tw : tx;
      return [bx0 - 3, q[1] - 18, bx0 + tw + 3, q[1] - 2];
    };
    // Endpoints always label, so reserve their boxes first; intermediate stops yield on overlap
    const routeLabelBoxes = [routeLabelBox(px[0], 0), routeLabelBox(px[last], last)];
    px.forEach((q, i) => {
      if (r.cum[i] > reach + 1e-9) return;
      const isEnd = i === 0 || i === last;
      if (!reducedMotion) {
        const ph = (nowSec * 0.9 + i * 0.17) % 1;
        flowCtx.beginPath();
        flowCtx.arc(q[0], q[1], 4 + ph * 11, 0, Math.PI * 2);
        flowCtx.strokeStyle = `rgba(244, 174, 96, ${((1 - ph) * 0.5).toFixed(3)})`;
        flowCtx.lineWidth = 1;
        flowCtx.stroke();
      }
      flowCtx.beginPath();
      flowCtx.arc(q[0], q[1], isEnd ? 5.4 : 3.2, 0, Math.PI * 2);
      flowCtx.fillStyle = isEnd ? "#F4AE60" : "#FFE5BE";
      flowCtx.fill();
      flowCtx.strokeStyle = "#030506";
      flowCtx.lineWidth = 1.1;
      flowCtx.stroke();
      if (labelSet.has(i)) {
        const rightSide = q[0] > w - 96;
        flowCtx.textAlign = rightSide ? "right" : "left";
        const tx = q[0] + (rightSide ? -10 : 10);
        if (!isEnd) {
          const box = routeLabelBox(q, i);
          if (routeLabelBoxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) return;
          routeLabelBoxes.push(box);
        }
        flowCtx.lineWidth = 3;
        flowCtx.strokeStyle = "rgba(3, 5, 6, 0.92)";
        flowCtx.strokeText(r.pts[i].short, tx, q[1] - 10);
        flowCtx.fillStyle = "#FFFFFF";
        flowCtx.fillText(r.pts[i].short, tx, q[1] - 10);
      }
    });
    flowCtx.textAlign = "left";

    if (r.label && prog > 0.85) {
      const a = clamp((prog - 0.85) / 0.15, 0, 1);
      flowCtx.font = `600 11px ${FONT_SANS}`;
      const tw = flowCtx.measureText(r.label).width + 18;
      const bx = clamp(px[last][0] - tw / 2, 8, Math.max(8, w - tw - 8));
      const by = clamp(px[last][1] + 18, 8, Math.max(8, h - 34));
      flowCtx.globalAlpha = a;
      flowCtx.fillStyle = "rgba(4, 8, 10, 0.94)";
      flowCtx.strokeStyle = "#F4AE60";
      flowCtx.lineWidth = 1;
      flowCtx.fillRect(bx, by, tw, 24);
      flowCtx.strokeRect(bx, by, tw, 24);
      flowCtx.fillStyle = "#FFF3D6";
      flowCtx.fillText(r.label, bx + 9, by + 12.5);
      flowCtx.globalAlpha = 1;
    }
    flowCtx.restore();
  }

  function renderAll(forceHud = false) {
    const displayYear = clamp(Math.floor(timeCurrent), MIN_YEAR, MAX_YEAR);
    updateDiscreteHud(displayYear, forceHud);
    updateContinuousHud(timeCurrent, forceHud);
    drawFlowCanvas(performance.now() / 1000);
  }

  function ensureLoop() {
    if (!rafId && !isPageHidden() && (inView || playing)) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  onPageVisibilityChange((hidden) => {
    if (hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else if (inView || playing) {
      ensureLoop();
    }
  });

  function tick(now) {
    if (isPageHidden()) {
      rafId = 0;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (playing) {
      timeTarget += dt * 1.05;
      if (timeTarget >= MAX_TIME) {
        timeTarget = MAX_TIME;
        stopPlay();
      }
    }

    if (reducedMotion) {
      timeCurrent = timeTarget;
    } else {
      timeCurrent = adaptiveDamp(timeCurrent, timeTarget, 10.5, 30, dt, 4.5);
    }

    const displayYear = clamp(Math.floor(timeCurrent), MIN_YEAR, MAX_YEAR);
    updateDiscreteHud(displayYear, false);
    updateContinuousHud(timeCurrent, false);
    drawFlowCanvas(now / 1000);

    const settling = Math.abs(timeTarget - timeCurrent) > 0.0015;
    const animatingSparks = !reducedMotion && (inView || playing);
    if (inView || playing || settling) {
      if (animatingSparks || settling || focusedHub) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    } else {
      rafId = 0;
    }
  }

  // Hover Tooltip & Click-to-Focus Hub (attached to #cMap while preserving roam:"move" drag!)
  function hideTooltip() {
    if (tooltipEl) tooltipEl.hidden = true;
    if (hoveredHit) {
      hoveredHit = null;
      drawFlowCanvas(performance.now() / 1000);
    }
  }

  function formatHitHtml(hit) {
    if (hit.type === "city") {
      const c = hit.item.raw;
      return (
        `<b>${escapeHtml(c.n)}</b><br>` +
        `<span style="color:${THEME.muted}">${escapeHtml(c.p)}</span><br>` +
        `首通年份 <b style="color:${THEME.amberBright}">${escapeHtml(c.y0)}</b>　高铁站 <b>${escapeHtml(c.st)}</b> 座`
      );
    }
    const d = hit.item.raw;
    if (hit.item.isSC) {
      return `<b>${escapeHtml(d.n)}</b><br><span style="color:${THEME.muted}">跨省衔接段 · 约 ${escapeHtml(d.km)} km</span>`;
    }
    const via = d.sa && d.sb ? `${d.sa} → ${d.sb}` : `${d.st} → ${d.sd}`;
    const dateStr = d.y + (d.m ? "-" + String(d.m).padStart(2, "0") : "");
    return (
      `<b>${escapeHtml(d.n)}</b><br>` +
      `<span style="color:${THEME.sub}">${escapeHtml(d.s || via)}</span><br>` +
      `<span style="color:${THEME.muted}">起讫</span> ${escapeHtml(via)}<br>` +
      `<span style="color:${THEME.muted}">开通</span> <b style="color:${THEME.amberBright}">${escapeHtml(dateStr)}</b>　` +
      `<span style="color:${THEME.muted}">时速</span> <b style="color:${THEME.mint}">${escapeHtml(d.sp)} km/h</b><br>` +
      `<span style="color:${THEME.muted}">里程</span> <b>${d.km ? escapeHtml(d.km) + " km" : "—"}</b>　${escapeHtml(d.t)}`
    );
  }

  function hitTest(mx, my) {
    const tFloat = timeCurrent;
    let bestCity = null;
    let bestCityD2 = 121; // 11px radius
    for (const c of allCities) {
      if (!c.valid || c.tOpen > tFloat) continue;
      const dx = mx - c.px;
      const dy = my - c.py;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestCityD2) {
        bestCityD2 = d2;
        bestCity = c;
      }
    }
    if (bestCity) return { type: "city", item: bestCity };

    let bestSeg = null;
    let bestSegD2 = 49; // 7px radius
    for (const seg of allSegs) {
      if (!isSegVisible(seg, tFloat)) continue;
      // Quick bounding box rejection
      const minX = Math.min(seg.ax, seg.bx, seg.cx) - 8;
      const maxX = Math.max(seg.ax, seg.bx, seg.cx) + 8;
      if (mx < minX || mx > maxX) continue;
      const minY = Math.min(seg.ay, seg.by, seg.cy) - 8;
      const maxY = Math.max(seg.ay, seg.by, seg.cy) + 8;
      if (my < minY || my > maxY) continue;

      const mid = quadPoint(seg.ax, seg.ay, seg.cx, seg.cy, seg.bx, seg.by, 0.5);
      const d2 = Math.min(
        pointToSegDistSq(mx, my, seg.ax, seg.ay, mid[0], mid[1]),
        pointToSegDistSq(mx, my, mid[0], mid[1], seg.bx, seg.by)
      );
      if (d2 < bestSegD2) {
        bestSegD2 = d2;
        bestSeg = seg;
      }
    }
    if (bestSeg) return { type: "seg", item: bestSeg };
    return null;
  }

  let dragDownX = 0;
  let dragDownY = 0;
  mapEl.addEventListener("pointerdown", (e) => {
    dragDownX = e.clientX;
    dragDownY = e.clientY;
  });

  mapEl.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "touch") return;
      if (!tooltipEl || !evoStage) return;
      const rect = mapEl.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const hit = hitTest(mx, my);
      if (!hit) {
        if (hoveredHit) hideTooltip();
        return;
      }
      const changed = !hoveredHit || hoveredHit.item !== hit.item;
      hoveredHit = hit;
      if (changed) {
        tooltipEl.innerHTML = formatHitHtml(hit);
        drawFlowCanvas(performance.now() / 1000);
      }
      tooltipEl.hidden = false;
      const tw = tooltipEl.offsetWidth || 220;
      const th = tooltipEl.offsetHeight || 88;
      let tx = mx + 16;
      let ty = my - th * 0.4;
      if (tx + tw > rect.width - 14) tx = mx - tw - 16;
      tx = clamp(tx, 12, Math.max(12, rect.width - tw - 12));
      ty = clamp(ty, 12, Math.max(12, rect.height - th - 12));
      tooltipEl.style.transform = `translate3d(${Math.round(tx)}px, ${Math.round(ty)}px, 0)`;
    },
    { passive: true }
  );

  mapEl.addEventListener("pointerleave", hideTooltip);

  mapEl.addEventListener("click", (e) => {
    if (Math.hypot(e.clientX - dragDownX, e.clientY - dragDownY) > 5) return;
    const rect = mapEl.getBoundingClientRect();
    const hit = hitTest(e.clientX - rect.left, e.clientY - rect.top);
    if (hit && hit.type === "city") {
      toggleFocusHub(hit.item.name);
    }
  });

  function toggleFocusHub(target) {
    if (focusedHub === target) {
      resetCamera();
      return;
    }
    focusedHub = target;
    if (resetBtn) resetBtn.hidden = false;
    if (cityByName.has(focusedHub)) {
      const fc = cityByName.get(focusedHub);
      mapZoom = 2.55;
      chart.setOption({ geo: { center: [fc.x, fc.yy], zoom: mapZoom } });
      projDirty = true;
    }
    renderAll(true);
    ensureLoop();
  }

  function applyMapZoom(nextZoom) {
    mapZoom = clamp(nextZoom, 0.85, 5.5);
    chart.setOption({ geo: { zoom: mapZoom } });
    projDirty = true;
    if (resetBtn) resetBtn.hidden = Math.abs(mapZoom - getDefaultZoom()) < 0.05 && !focusedHub;
    drawFlowCanvas(performance.now() / 1000);
  }

  function resetCamera() {
    focusedHub = null;
    mapZoom = getDefaultZoom();
    if (resetBtn) resetBtn.hidden = true;
    chart.setOption({ geo: { center: getDefaultCenter(), zoom: mapZoom } });
    projDirty = true;
    renderAll(true);
  }

  if (resetBtn) resetBtn.addEventListener("click", resetCamera);

  const zoomInBtn = document.getElementById("btnEvoZoomIn");
  const zoomOutBtn = document.getElementById("btnEvoZoomOut");
  const zoomResetBtn = document.getElementById("btnEvoZoomReset");
  const panToggleBtn = document.getElementById("btnEvoMapPan");
  const mobEvoHint = document.getElementById("mobEvoHint");
  function syncEvoHintUi() {
    if (!mobEvoHint) return;
    mobEvoHint.textContent = t(mapPanUnlocked ? "mob.zoneEvoPan" : "mob.zoneEvoScroll");
    mobEvoHint.classList.toggle("is-pan-active", mapPanUnlocked);
  }
  if (zoomInBtn) zoomInBtn.addEventListener("click", () => applyMapZoom(mapZoom * 1.28));
  if (zoomOutBtn) zoomOutBtn.addEventListener("click", () => applyMapZoom(mapZoom / 1.28));
  if (zoomResetBtn) zoomResetBtn.addEventListener("click", resetCamera);
  if (panToggleBtn) {
    panToggleBtn.addEventListener("click", () => {
      mapPanUnlocked = !mapPanUnlocked;
      panToggleBtn.classList.toggle("active", mapPanUnlocked);
      panToggleBtn.setAttribute("aria-pressed", String(mapPanUnlocked));
      panToggleBtn.title = mapPanUnlocked ? "点击锁定地图，恢复单指滑屏" : "点击解锁自由拖动地图";
      chart.setOption({ geo: { roam: mapPanUnlocked ? "move" : false } });
      syncMapTouchAction();
      syncEvoHintUi();
    });
  }
  onLanguageChange(syncEvoHintUi);
  syncEvoHintUi();

  mapEl.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        applyMapZoom(mapZoom * (e.deltaY < 0 ? 1.16 : 1 / 1.16));
      }
    },
    { passive: false }
  );

  function stopPlay() {
    playing = false;
    if (playIcon) playIcon.textContent = "▶";
    if (playBtn) playBtn.setAttribute("aria-label", "播放演化动画");
  }

  function setTargetTime(t, snap = false) {
    timeTarget = clamp(Number(t), MIN_TIME, MAX_TIME);
    if (snap || reducedMotion) {
      timeCurrent = timeTarget;
      renderAll(true);
    } else {
      ensureLoop();
    }
  }

  function releaseScrollControl() {
    scrollDriven = false;
    if (resumeBtn && !reducedMotion) resumeBtn.hidden = false;
  }

  if (resumeBtn) {
    resumeBtn.addEventListener("click", () => {
      stopPlay();
      scrollDriven = true;
      resumeBtn.hidden = true;
      syncTimeFromScroll(false);
      ensureLoop();
    });
  }

  // Continuous 19-year narrative-weighted scroll-driven progression (2008.00 -> 2026.99)
  let scrollRaf = 0;
  function syncTimeFromScroll(snap = false) {
    scrollRaf = 0;
    if (!evoSection || !evoStage) return;
    const rect = evoSection.getBoundingClientRect();
    const stickyH = evoStage.offsetHeight || window.innerHeight;
    const scrollable = Math.max(1, evoSection.offsetHeight - stickyH);
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
    const p = clamp((navH - rect.top) / scrollable, 0, 1);
    if (scrollProgressEl) {
      scrollProgressEl.style.transform = `scaleX(${p.toFixed(4)})`;
    }
    if (!scrollDriven) return;
    const nextTarget = clamp(MIN_YEAR + weightedScrollToContinuous(p, YEAR_WEIGHTS), MIN_TIME, MAX_TIME);
    setTargetTime(nextTarget, snap);
  }

  window.addEventListener(
    "scroll",
    () => {
      if (!scrollRaf) scrollRaf = requestAnimationFrame(() => syncTimeFromScroll(false));
    },
    { passive: true }
  );

  // Viewport observer: run 60fps loop only while visible; snap cleanly on exit + auto re-arm scroll
  if (evoSection && typeof IntersectionObserver !== "undefined") {
    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0].isIntersecting;
        if (inView) {
          syncTimeFromScroll(false);
          ensureLoop();
        } else {
          if (!reducedMotion && !playing && !scrollDriven) {
            scrollDriven = true;
            if (resumeBtn) resumeBtn.hidden = true;
          }
          syncTimeFromScroll(true);
          if (!playing) {
            timeCurrent = timeTarget;
            renderAll(false);
          }
        }
      },
      { threshold: 0.01 }
    );
    io.observe(evoSection);
  }

  storyStepBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const eraIdx = Number(btn.dataset.evoBeat);
      const targetYear = ERA_TARGET_YEARS[eraIdx] ?? 2026;
      stopPlay();
      scrollDriven = !reducedMotion;
      if (resumeBtn) resumeBtn.hidden = true;
      setTargetTime(targetYear + 0.92, false);
      if (evoSection && evoStage && !reducedMotion) {
        const stickyH = evoStage.offsetHeight || window.innerHeight;
        const scrollable = Math.max(1, evoSection.offsetHeight - stickyH);
        const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
        const frac = indexToWeightedScroll(targetYear - MIN_YEAR, YEAR_WEIGHTS, 0.82);
        const top = evoSection.offsetTop - navH + scrollable * frac;
        window.scrollTo({ top, behavior: "smooth" });
      }
    });
  });

  if (slider) {
    slider.addEventListener("input", () => {
      releaseScrollControl();
      stopPlay();
      setTargetTime(slider.value, false);
    });
  }

  if (playBtn) {
    playBtn.addEventListener("click", () => {
      releaseScrollControl();
      if (playing) {
        stopPlay();
        return;
      }
      if (focusedHub) resetCamera();
      if (timeCurrent >= MAX_TIME - 0.08) {
        timeCurrent = MIN_TIME;
        timeTarget = MIN_TIME;
      }
      playing = true;
      if (playIcon) playIcon.textContent = "❚❚";
      playBtn.setAttribute("aria-label", "暂停演化动画");
      ensureLoop();
    });
  }

  milestoneBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      releaseScrollControl();
      stopPlay();
      setTargetTime(Number(btn.dataset.y) + 0.92, false);
    });
  });

  document.querySelectorAll("#speedFilter .pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      releaseScrollControl();
      document.querySelectorAll("#speedFilter .pill").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      speedFilter = btn.dataset.speed;
      renderAll(true);
    });
  });

  document.querySelectorAll("#typeFilter .pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      releaseScrollControl();
      document.querySelectorAll("#typeFilter .pill").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      typeFilter = btn.dataset.type;
      renderAll(true);
    });
  });

  resizeCanvas();
  if (slider) slider.value = timeCurrent.toFixed(2);
  renderAll(true);

  return {
    resize: () => {
      chart.resize();
      resizeCanvas();
      renderAll(false);
    },
    jumpToYear: (yFloat) => {
      releaseScrollControl();
      stopPlay();
      setTargetTime(yFloat, false);
    },
    startTimelapse: () => {
      releaseScrollControl();
      if (focusedHub) resetCamera();
      timeCurrent = MIN_TIME;
      timeTarget = MIN_TIME;
      playing = true;
      if (playIcon) playIcon.textContent = "❚❚";
      if (playBtn) playBtn.setAttribute("aria-label", "暂停演化动画");
      ensureLoop();
    },
    stopTimelapse: () => {
      stopPlay();
    },
    highlightCustomRoute,
    clearCustomRoute,
  };
}
