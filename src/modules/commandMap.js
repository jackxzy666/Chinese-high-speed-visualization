import {
  FONT_SANS,
  THEME,
  fmtNum,
  matchSpeedTier,
  shortCityName,
  speedWidth,
} from "../data/loader.js?v=20261216f";
import {
  computeTopologyMetrics,
  getMilestoneTag,
} from "../algorithms/topology.js?v=20261216f";
import { makeLabelPlacer, pickMapCity, traceRailCurve } from "./atlasGeometry.js?v=20261216f";
import { scrambleText } from "./motion.js?v=20261216f";
import { sonifier } from "./sonification.js?v=20261216f";
import {
  adaptiveDamp,
  clamp,
  easeOutExpo,
  indexToWeightedScroll,
  motionPreference,
  onMotionChange,
  lerp,
  weightedScrollToContinuous,
} from "./scrollEngine.js?v=20261216f";
import { escapeHtml } from "../utils/safeDom.js?v=20261216f";
import { isPageHidden, onPageVisibilityChange } from "../utils/lifecycle.js?v=20261216f";
import { displayCityName, getLang, onLanguageChange, t } from "../utils/i18n.js?v=20261216f";

const MAJOR_LEVELS = new Set(["直辖市", "省会"]);
// Favor the six origins readers can investigate again in the travel-time chapter.
const TRAVEL_HUBS = new Set(["郑州市", "北京市", "上海市", "武汉市", "成都市", "广州市"]);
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
  2026: { era: 4, code: "PHASE 05 // 2026 定格", title: "雄商北极 · 全网自由探索", summary: "台账收录 357 个区段、284 座城市。可按设计时速与线路类型查看不同网络。" },
};

const ERA_TARGET_YEARS = [2010, 2012, 2016, 2019, 2026];
// Narrative-weighted scroll allocation across 2008..2026 (extra breathing room for 2014-2020 burst)
const YEAR_WEIGHTS = [
  0.75, 0.75, 0.80, 1.25, 1.25, 0.85,
  1.35, 1.20, 1.40, 1.45, 1.35, 1.50,
  1.35, 0.90, 0.95, 0.90, 1.00, 0.95, 1.05,
];

// Quantize from the start of the month, never to the nearest half month.
// Rounding could cache June's readout while the map had already entered July.
export function evolutionTimeSlot(year) {
  return Math.floor(year * 24 + 1e-8);
}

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
  const resumeBtns = [...evoStage.querySelectorAll(".evo-resume-btn")];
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

  let reducedMotion = motionPreference().matches;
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
    const ta = allowDrag ? "none" : "pan-y pinch-zoom";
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
  let followOnResume = true;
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

  const visibleCities = [];
  let cityTargets = [];
  let hubLabels = [];
  let focusLabel = null;
  let labelLayoutKey = "";
  const mapOverlays = [...evoStage.querySelectorAll(".hud-island, .hud-map-zoom")];

  function reprojectAll() {
    projDirty = false;
    labelLayoutKey = "";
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
    if (resetBtn) resetBtn.hidden = false;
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
      const current = Number(btn.dataset.evoBeat) === info.era;
      btn.classList.toggle("active", current);
      btn.setAttribute("aria-pressed", String(current));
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
    milestoneBtns.forEach((b) => {
      b.classList.toggle("active", b === activeM);
      if (b === activeM) b.setAttribute("aria-current", "step");
      else b.removeAttribute("aria-current");
    });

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
    const slot = evolutionTimeSlot(tFloat);
    const monthNum = Math.min(12, Math.floor((slot - y0 * 24) / 2) + 1);

    const contKey = `${slot}|${speedFilter}|${typeFilter}`;
    if (!force && contKey === lastContinuousKey) return;
    lastContinuousKey = contKey;

    if (monthEl) {
      monthEl.textContent = `.${String(monthNum).padStart(2, "0")}`;
    }
    if (slider) {
      if (document.activeElement !== slider || playing || scrollDriven || force) {
        slider.value = clamp(tFloat, MIN_YEAR, 2026.95).toFixed(2);
      }
      slider.setAttribute("aria-valuetext", `${y0}-${String(monthNum).padStart(2, "0")}`);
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
    if (giantEl) {
      giantEl.textContent = `${giantRatio.toFixed(1)}%`;
      giantEl.title = `${y0} · ${t0.giantSize} / ${t0.nodeCount}`;
    }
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

  function drawHubNames(tFloat) {
    // Openings are cumulative for a fixed filter. Reuse measured text boxes
    // until the projected dots, language, filter or overlay geometry changes.
    const key = [visibleCities.length, speedFilter, typeFilter, getLang()].join("|");
    flowCtx.save();
    flowCtx.font = `500 ${w < 540 ? 10.5 : 11}px ${FONT_SANS}`;
    flowCtx.textBaseline = "alphabetic";
    flowCtx.textAlign = "left";
    if (labelLayoutKey !== key) {
      labelLayoutKey = key;
      cityTargets = visibleCities.map((d) => ({ d, destPt: [d.px, d.py] }));
      const rect = flowCanvas.getBoundingClientRect();
      const reserved = [];
      for (const overlay of mapOverlays) {
        const r = overlay.getBoundingClientRect();
        if (!r.width || !r.height || (overlay === filterPanel && compactControls.matches && !overlay.classList.contains("is-open"))) continue;
        reserved.push([r.left - rect.left - 3, r.top - rect.top - 3, r.right - rect.left + 3, r.bottom - rect.top + 3]);
      }
      const frame = { left: 0, width: w, height: h };
      const place = makeLabelPlacer(frame, cityTargets.map((node) => node.destPt), reserved);
      hubLabels = [];
      const hubs = cityTargets.filter(({ d }) => d.isMajor && d.px >= 0 && d.py >= 0 && d.px <= w && d.py <= h);
      hubs.sort((a, b) => Number(TRAVEL_HUBS.has(b.d.name)) - Number(TRAVEL_HUBS.has(a.d.name)));
      for (const { d, destPt } of hubs) {
        const text = displayCityName(d.shortName);
        const width = Math.ceil(flowCtx.measureText(text).width);
        const left = d.px < w * 0.58;
        const alternatives = [];
        if (TRAVEL_HUBS.has(d.name)) {
          // A short leader can reach open space at the edge of a dense cluster.
          // These positions still have to clear every marker and control.
          for (const distance of [24, 36, 48]) {
            for (const side of left ? [-1, 1] : [1, -1]) {
              const offset = side === 1 ? distance : -distance - width;
              alternatives.push([offset, 4], [offset, -distance * 0.7], [offset, distance * 0.7 + 8]);
            }
            alternatives.push([-width / 2, -distance], [-width / 2, distance + 8]);
          }
        }
        const spot = place(destPt, width, [left ? -8 : 9, 4], false, alternatives);
        if (!spot) continue;
        const [x, y] = spot;
        const box = { x0: x - 2, y0: y - 11, x1: x + width + 2, y1: y + 3 };
        hubLabels.push({ d, text, x, y, box });
      }
    }
    if (!focusedHub && !customRoute) {
      for (const { d, box } of hubLabels) {
        const dx = clamp(d.px, box.x0, box.x1) - d.px;
        const dy = clamp(d.py, box.y0, box.y1) - d.py;
        const length = Math.hypot(dx, dy);
        if (length < 19) continue;
        flowCtx.globalAlpha = reducedMotion ? 1 : lerp(0.36, 1, clamp((tFloat - d.tOpen) / 0.3, 0, 1));
        flowCtx.beginPath();
        flowCtx.moveTo(d.px + dx * 5 / length, d.py + dy * 5 / length);
        flowCtx.lineTo(d.px + dx, d.py + dy);
        flowCtx.strokeStyle = "rgba(180, 201, 199, 0.77)";
        flowCtx.lineWidth = 0.8;
        flowCtx.stroke();
      }
      flowCtx.lineWidth = 3.2;
      flowCtx.strokeStyle = "rgba(3, 5, 6, 0.92)";
      for (const { d, text, x, y } of hubLabels) {
        flowCtx.fillStyle = TRAVEL_HUBS.has(d.name) ? "#e6f2ef" : "#c1d4d1";
        flowCtx.globalAlpha = reducedMotion ? 1 : lerp(0.36, 1, clamp((tFloat - d.tOpen) / 0.3, 0, 1));
        flowCtx.strokeText(text, x, y);
        flowCtx.fillText(text, x, y);
      }
    }
    flowCtx.restore();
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

      // Reuse one curve for both passes so the head, halo and rail agree
      // even at high map zoom or when the reader rolls the year backwards.
      let tip;
      if (grow === 1) {
        flowCtx.beginPath();
        flowCtx.moveTo(seg.ax, seg.ay);
        flowCtx.quadraticCurveTo(seg.cx, seg.cy, seg.bx, seg.by);
      } else {
        tip = traceRailCurve(flowCtx, seg.ax, seg.ay, seg.cx, seg.cy, seg.bx, seg.by, grow);
      }
      if ((cool < 0.55 && !focusedHub) || isHubLink || isHovered) {
        const glowAlpha = isHovered ? 0.32 : isHubLink ? 0.28 : (1 - cool / 0.55) * 0.22;
        flowCtx.strokeStyle = `rgba(229, 141, 53, ${glowAlpha.toFixed(3)})`;
        flowCtx.lineWidth = lw + 3.2;
        flowCtx.stroke();
      }
      flowCtx.strokeStyle = strokeColor;
      flowCtx.lineWidth = lw;
      flowCtx.stroke();

      // Leading construction spark while actively drawing in
      if (!reducedMotion && grow > 0.03 && grow < 0.99 && !focusedHub) {
        const [tx, ty] = tip;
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
    visibleCities.length = 0;
    flowCtx.textBaseline = "middle";

    for (const c of allCities) {
      if (!c.valid || c.tOpen > tFloat) continue;
      if (activeCityNames && !activeCityNames.has(c.name)) continue;
      visibleCities.push(c);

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
    }
    drawHubNames(tFloat);

    // Pass 3: Focused hub dark pill label on top
    focusLabel = null;
    if (focusedHub) {
      const fc = visibleCities.find((c) => c.name === focusedHub);
      if (fc) {
        flowCtx.font = `600 11.5px ${FONT_SANS}`;
        const focusedName = displayCityName(fc.shortName);
        const tw = flowCtx.measureText(focusedName).width + 14;
        const bx = clamp(fc.px - tw * 0.5, 8, w - tw - 8);
        const by = clamp(fc.py - 30, 8, h - 28);
        flowCtx.fillStyle = "rgba(6, 10, 12, 0.88)";
        flowCtx.strokeStyle = "rgba(229, 141, 53, 0.65)";
        flowCtx.lineWidth = 1;
        focusLabel = { d: fc, box: { x0: bx, y0: by, x1: bx + tw, y1: by + 20 } };
        flowCtx.fillRect(bx, by, tw, 20);
        flowCtx.strokeRect(bx, by, tw, 20);
        flowCtx.fillStyle = "#FFFFFF";
        flowCtx.textAlign = "center";
        flowCtx.fillText(focusedName, bx + tw * 0.5, by + 10.5);
        flowCtx.textAlign = "left";
      }
    }

    drawCustomRoute(nowSec);
    flowCtx.restore();
  }

  // ===== Round 3: 284-city shortest-route light trail (AI curator <-> national map linkage) =====
  let customRoute = null;
  let previousView = null;
  let routeClearBtn = null;

  const filterButtons = [...document.querySelectorAll("#speedFilter .pill, #typeFilter .pill")];
  const filterToggle = document.getElementById("btnEvoFilters");
  const filterPanel = document.getElementById("evoFilterPanel");
  const filterCount = document.getElementById("evoFilterCount");
  const clearFilters = document.getElementById("btnEvoResetFilters");
  const compactControls = window.matchMedia("(max-width: 1180px)");
  const head = filterToggle.closest(".hud-tl");
  function placeControls() {
    evoStage.style.setProperty("--evo-head-end", (head.offsetTop + head.offsetHeight + 7) + "px");
  }
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(placeControls).observe(head);
  placeControls();
  function setFiltersOpen(open) {
    labelLayoutKey = "";
    filterToggle.setAttribute("aria-expanded", String(open));
    filterPanel.classList.toggle("is-open", open);
    if (open) placeControls();
    if (reducedMotion && inView) drawFlowCanvas(performance.now() / 1000);
  }
  filterToggle.addEventListener("click", () => setFiltersOpen(!filterPanel.classList.contains("is-open")));
  compactControls.addEventListener("change", () => setFiltersOpen(false));
  function dismissFilters(event) {
    if (filterPanel.classList.contains("is-open") && !filterPanel.contains(event.target) && !filterToggle.contains(event.target)) {
      setFiltersOpen(false);
    }
  }
  document.addEventListener("pointerdown", dismissFilters, { passive: true });
  document.addEventListener("focusin", dismissFilters);
  evoStage.addEventListener("keydown", event => {
    if (event.key === "Escape" && filterPanel.classList.contains("is-open")) {
      setFiltersOpen(false);
      filterToggle.focus({ preventScroll: true });
    }
  });
  clearFilters.addEventListener("click", () => {
    clearCustomRoute();
    speedFilter = typeFilter = "all";
    syncFilters();
    renderAll(true);
    setFiltersOpen(false);
    filterToggle.focus({ preventScroll: true });
  });
  filterPanel.querySelector("[data-open-running]")?.addEventListener("click", () => setFiltersOpen(false));
  function syncFilters() {
    const count = Number(speedFilter !== "all") + Number(typeFilter !== "all");
    filterCount.hidden = !count;
    filterCount.textContent = String(count);
    clearFilters.disabled = !count;
    filterButtons.forEach((button) => {
      const active = button.dataset.speed != null ? button.dataset.speed === speedFilter : button.dataset.type === typeFilter;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function clearCustomRoute() {
    if (!customRoute) return;
    customRoute = null;
    if (routeClearBtn) routeClearBtn.hidden = true;
    if (previousView) {
      const previous = previousView;
      previousView = null;
      focusedHub = previous.hub;
      mapZoom = previous.zoom;
      speedFilter = previous.speed;
      typeFilter = previous.type;
      syncFilters();
      timeCurrent = timeTarget = previous.time;
      setScrollControl(previous.scroll);
      if (resetBtn) resetBtn.hidden = previous.resetHidden;
      chart.setOption({ geo: { center: previous.center, zoom: mapZoom } });
      projDirty = true;
      if (scrollDriven) syncTimeFromScroll(true);
    }
    renderAll(true);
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
      .map((c) => ({ name: c.n, short: displayCityName(shortCityName(c.n)), x: c.x, y: c.yy }));
    if (pts.length < 2) return false;
    previousView ??= {
      center: chart.getOption().geo?.[0]?.center?.slice() || getDefaultCenter(),
      zoom: mapZoom, hub: focusedHub, speed: speedFilter, type: typeFilter,
      time: timeCurrent, scroll: scrollDriven, resetHidden: resetBtn?.hidden,
    };
    speedFilter = typeFilter = "all";
    syncFilters();
    stopPlay();
    setScrollControl(false);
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
    customRoute = {
      pts, cum, total, dur, t0: null, lastChime: -1,
      label: String(opts.label || ""), refresh: opts.refresh,
    };
    ensureRouteClearBtn(opts.clearLabel);
    if (routeClearBtn) routeClearBtn.title = customRoute.label;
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
    const now = performance.now();
    if (r.t0 == null && inView) r.t0 = now;
    const prog = reducedMotion ? 1 : clamp((now - (r.t0 ?? now)) / r.dur, 0, 1);
    const reach = prog * r.total;
    if (inView && !isPageHidden() && !reducedMotion) {
      let stop = last;
      while (stop > 0 && r.cum[stop] > reach) stop--;
      if (stop !== r.lastChime && (stop % Math.ceil(px.length / 12) === 0 || stop === last)) {
        r.lastChime = stop;
        sonifier.playArrivalChime(r.pts[stop].x, Math.round((stop / last) * 7));
      }
    }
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
      const tw = Math.min(w - 16, flowCtx.measureText(r.label).width + 18);
      const bx = clamp(px[last][0] - tw / 2, 8, Math.max(8, w - tw - 8));
      const by = clamp(px[last][1] + 18, 8, Math.max(8, h - 34));
      flowCtx.globalAlpha = a;
      flowCtx.fillStyle = "rgba(4, 8, 10, 0.94)";
      flowCtx.strokeStyle = "#F4AE60";
      flowCtx.lineWidth = 1;
      flowCtx.fillRect(bx, by, tw, 24);
      flowCtx.strokeRect(bx, by, tw, 24);
      flowCtx.fillStyle = "#FFF3D6";
      flowCtx.fillText(r.label, bx + 9, by + 12.5, Math.max(1, tw - 18));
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
    if (!rafId && !isPageHidden() && inView) {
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
    } else if (inView) {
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
    const needsFrame = inView && (playing || settling || !reducedMotion);
    rafId = needsFrame ? requestAnimationFrame(tick) : 0;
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

  function hitTest(mx, my, touch = false) {
    const tFloat = timeCurrent;
    // The focused badge is opaque. Tapping it again, including its padding,
    // must release focus rather than land on a station behind it.
    const badge = focusLabel?.box;
    if (badge && mx >= badge.x0 && mx <= badge.x1 && my >= badge.y0 && my <= badge.y1) {
      return { type: "city", item: focusLabel.d };
    }
    const city = pickMapCity(cityTargets, focusedHub || customRoute ? [] : hubLabels, mx, my, touch);
    if (city) return { type: "city", item: city };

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
  const fingers = new Map();
  let multiTouch = false;
  let pinchSpan = 0;
  mapEl.addEventListener("pointerdown", (e) => {
    dragDownX = e.clientX;
    dragDownY = e.clientY;
    if (e.isPrimary) multiTouch = false;
    if (e.pointerType !== "touch") return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size > 1) multiTouch = true;
    pinchSpan = fingers.size === 2 ? fingerSpacing() : 0;
  });

  function fingerSpacing() {
    const [a, b] = fingers.values();
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  }

  function removeFinger(e) {
    if (!fingers.delete(e.pointerId)) return;
    pinchSpan = fingers.size === 2 ? fingerSpacing() : 0;
  }
  mapEl.addEventListener("pointerup", removeFinger);
  mapEl.addEventListener("pointercancel", removeFinger);
  mapEl.addEventListener("lostpointercapture", removeFinger);
  // The ordinary reading mode retains browser zoom and vertical page scroll.
  // Only the explicit map mode scales the map about the two-finger midpoint.
  mapEl.addEventListener("pointermove", (event) => {
    if (!mapPanUnlocked || !fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
    if (fingers.size !== 2 || !pinchSpan) return;
    const span = fingerSpacing();
    if (span < 18 || Math.abs(span - pinchSpan) < 1) return;
    const [a, b] = fingers.values();
    const rect = mapEl.getBoundingClientRect();
    const nextZoom = clamp(mapZoom * span / pinchSpan, 0.85, 5.5);
    pinchSpan = span;
    if (nextZoom === mapZoom) return;
    chart.dispatchAction({
      type: "geoRoam", componentType: "geo", geoIndex: 0,
      zoom: nextZoom / mapZoom,
      originX: (a[0] + b[0]) / 2 - rect.left,
      originY: (a[1] + b[1]) / 2 - rect.top,
    });
    mapZoom = nextZoom;
  }, { passive: true });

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
    if (multiTouch) return;
    if (Math.hypot(e.clientX - dragDownX, e.clientY - dragDownY) > 5) return;
    const rect = mapEl.getBoundingClientRect();
    const hit = hitTest(e.clientX - rect.left, e.clientY - rect.top, e.pointerType === "touch");
    if (hit && hit.type === "city") {
      toggleFocusHub(hit.item.name);
    }
  });

  function toggleFocusHub(target) {
    clearCustomRoute();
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
    clearCustomRoute();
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
    if (panToggleBtn) {
      panToggleBtn.title = t(mapPanUnlocked ? "evo.panOff" : "evo.panOn");
      panToggleBtn.setAttribute("aria-label", panToggleBtn.title);
    }
    playBtn?.setAttribute("aria-label", t(playing ? "lc.pause" : "lc.play"));
    if (mobEvoHint) {
      mobEvoHint.textContent = t(mapPanUnlocked ? "mob.zoneEvoPan" : scrollDriven ? "mob.zoneEvoScroll" : "mob.zoneEvoManual");
      mobEvoHint.classList.toggle("is-pan-active", mapPanUnlocked);
    }
  }
  if (zoomInBtn) zoomInBtn.addEventListener("click", () => applyMapZoom(mapZoom * 1.28));
  if (zoomOutBtn) zoomOutBtn.addEventListener("click", () => applyMapZoom(mapZoom / 1.28));
  if (zoomResetBtn) zoomResetBtn.addEventListener("click", resetCamera);
  if (panToggleBtn) {
    panToggleBtn.addEventListener("click", () => {
      fingers.clear();
      pinchSpan = 0;
      mapPanUnlocked = !mapPanUnlocked;
      panToggleBtn.classList.toggle("active", mapPanUnlocked);
      panToggleBtn.setAttribute("aria-pressed", String(mapPanUnlocked));
      chart.setOption({ geo: { roam: mapPanUnlocked ? "move" : false } });
      syncMapTouchAction();
      syncEvoHintUi();
    });
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && mapPanUnlocked && inView && !event.defaultPrevented &&
        !document.querySelector("dialog[open], .inspector-drawer.open, #chapterMenuPopover:not([hidden])")) {
      panToggleBtn?.click();
    }
  });
  onLanguageChange(() => {
    syncEvoHintUi();
    if (!customRoute) renderAll(true);
    if (customRoute) {
      const r = customRoute;
      r.pts.forEach((pt) => { pt.short = displayCityName(shortCityName(pt.name)); });
      r.label = r.refresh?.() || r.label;
      const lang = getLang();
      ensureRouteClearBtn(lang === "en" ? "Clear route" : lang === "fr" ? "Effacer le tracé" : "清除路径高亮");
      if (routeClearBtn) routeClearBtn.title = r.label;
      renderAll(true);
    }
  });
  syncEvoHintUi();
  syncFilters();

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
    playBtn?.setAttribute("aria-label", t("lc.play"));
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

  function setScrollControl(enabled) {
    followOnResume = enabled;
    scrollDriven = enabled && !reducedMotion;
    for (const button of resumeBtns) button.hidden = reducedMotion || scrollDriven;
    syncEvoHintUi();
  }

  for (const button of resumeBtns) {
    button.addEventListener("click", () => {
      clearCustomRoute();
      stopPlay();
      if (mapPanUnlocked) panToggleBtn?.click();
      if (document.activeElement === button) slider?.focus({ preventScroll: true });
      setScrollControl(true);
      syncTimeFromScroll(false);
      ensureLoop();
    });
  }

  // Continuous 19-year narrative-weighted scroll-driven progression (2008.00 -> 2026.99)
  let scrollRaf = 0;
  function syncTimeFromScroll(snap = false) {
    scrollRaf = 0;
    if (!evoSection || !evoStage || reducedMotion !== motionPreference().matches) return;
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
      () => {
        // A preference change can queue both exit and entry before delivery.
        // Only a real exit should reset a manually selected year or route.
        const rect = evoSection.getBoundingClientRect();
        const wasVisible = inView;
        inView = rect.top < window.innerHeight && rect.bottom > 0;
        if (inView) {
          syncTimeFromScroll(false);
          ensureLoop();
        } else if (wasVisible) {
          if (rafId) cancelAnimationFrame(rafId);
          rafId = 0;
          stopPlay();
          clearCustomRoute();
          setFiltersOpen(false);
          if (mapPanUnlocked) panToggleBtn?.click();
          setScrollControl(true);
          syncTimeFromScroll(true);
        }
      },
      { threshold: 0.01 }
    );
    io.observe(evoSection);
  }

  storyStepBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      clearCustomRoute();
      const eraIdx = Number(btn.dataset.evoBeat);
      const targetYear = ERA_TARGET_YEARS[eraIdx] ?? 2026;
      stopPlay();
      setScrollControl(true);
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
      const value = slider.value;
      clearCustomRoute();
      slider.value = value;
      setScrollControl(false);
      stopPlay();
      setTargetTime(slider.value, false);
    });
  }

  if (playBtn) {
    playBtn.addEventListener("click", () => {
      clearCustomRoute();
      setScrollControl(false);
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
      playBtn.setAttribute("aria-label", t("lc.pause"));
      ensureLoop();
    });
  }

  milestoneBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      clearCustomRoute();
      setScrollControl(false);
      stopPlay();
      setTargetTime(Number(btn.dataset.y) + 0.92, false);
    });
  });

  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      clearCustomRoute();
      setScrollControl(false);
      if (focusedHub) resetCamera();
      hideTooltip();
      if (btn.dataset.speed != null) speedFilter = btn.dataset.speed;
      if (btn.dataset.type != null) typeFilter = btn.dataset.type;
      syncFilters();
      renderAll(true);
    });
  });

  onMotionChange((reduced, frame) => {
    reducedMotion = reduced;
    if (reduced) {
      stopPlay();
      if (scrollDriven) timeTarget = frame == null ? MAX_TIME
        : clamp(MIN_YEAR + weightedScrollToContinuous(frame, YEAR_WEIGHTS), MIN_TIME, MAX_TIME);
      timeCurrent = timeTarget;
    }
    setScrollControl(followOnResume);
    chart.resize();
    placeControls();
    resizeCanvas();
    syncTimeFromScroll(true);
    renderAll(true);
    ensureLoop();
  }, evoSection, () => {
    const year = Math.floor(timeTarget);
    return indexToWeightedScroll(year - MIN_YEAR, YEAR_WEIGHTS, timeTarget - year);
  });

  resizeCanvas();
  if (slider) slider.value = timeCurrent.toFixed(2);
  renderAll(true);

  return {
    resize: () => {
      chart.resize();
      placeControls();
      if (filterPanel.classList.contains("is-open")) setFiltersOpen(false);
      resizeCanvas();
      renderAll(false);
    },
    jumpToYear: (yFloat) => {
      clearCustomRoute();
      setScrollControl(false);
      stopPlay();
      setTargetTime(yFloat, false);
    },
    startTimelapse: (resume = false) => {
      clearCustomRoute();
      setScrollControl(false);
      if (focusedHub) resetCamera();
      if (!resume) timeCurrent = timeTarget = MIN_TIME;
      else if (timeCurrent >= MAX_TIME) return;
      playing = true;
      if (playIcon) playIcon.textContent = "❚❚";
      if (playBtn) playBtn.setAttribute("aria-label", t("lc.pause"));
      ensureLoop();
    },
    stopTimelapse: () => {
      stopPlay();
    },
    highlightCustomRoute,
    clearCustomRoute,
  };
}
