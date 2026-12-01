import {
  DARK_TOOLTIP,
  FONT_SANS,
  THEME,
  fmtNum,
  matchSpeedTier,
  shortCityName,
  speedColor,
  speedWidth,
} from "../data/loader.js";
import {
  computeTopologyMetrics,
  getMilestoneTag,
} from "../algorithms/topology.js";
import { scrambleText } from "./motion.js";
import { indexToWeightedScroll, weightedScrollToIndex } from "./scrollEngine.js";

const MAJOR_LEVELS = new Set(["直辖市", "省会"]);
const GAUGE_CIRC = 2 * Math.PI * 40; // 251.327
const MIN_YEAR = 2008;
const MAX_YEAR = 2026;

/**
 * Continuous 19-year (2008-2026) verified historical chronology
 * so scrolling moves year-by-year with zero jump-cuts across 2016-2020.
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

export function initCommandMap(data) {
  const mapEl = document.getElementById("cMap");
  if (!mapEl) return null;

  const evoSection = document.getElementById("evolution");
  const evoStage = document.getElementById("commandDeck");
  const storyCardEl = evoSection?.querySelector(".evo-story-card");
  const storyCodeEl = document.getElementById("evoStoryCode");
  const storyTitleEl = document.getElementById("evoStoryTitle");
  const storySummaryEl = document.getElementById("evoStorySummary");
  const sparkEl = document.getElementById("evoSparkline");
  const scrollProgressEl = document.getElementById("evoScrollProgress");
  const resumeBtn = document.getElementById("btnEvoResumeScroll");
  const storyStepBtns = [...document.querySelectorAll("[data-evo-beat]")];

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const chart = window.echarts.init(mapEl);

  const cityByName = new Map(data.C.map((c) => [c.n, c]));

  // Precompute 19-year cumulative km & giant component ratio series once for the live SVG sparkline
  const yearlySeries = [];
  for (let y = MIN_YEAR; y <= MAX_YEAR; y++) {
    const t = computeTopologyMetrics(data, y, "all", "all");
    yearlySeries.push({
      y,
      totalKm: t.totalKm,
      giantRatio: t.giantRatio,
      cityCount: t.cityCount,
    });
  }
  const maxSeriesKm = Math.max(...yearlySeries.map((d) => d.totalKm), 1);

  let currentYear = reducedMotion ? 2026 : 2008;
  let speedFilter = "all";
  let typeFilter = "all";
  let focusedHub = null;
  let playTimer = null;
  let scrollDriven = !reducedMotion;
  let mapZoom = 1.18;

  const slider = document.getElementById("yearSlider");
  const playBtn = document.getElementById("btnPlay");
  const playIcon = document.getElementById("playIcon");
  const yearEl = document.getElementById("hudYear");
  const milestoneTagEl = document.getElementById("hudMilestoneTag");
  const chipsEl = document.getElementById("yearChips");
  const resetBtn = document.getElementById("btnResetMap");
  const milestoneBtns = [...document.querySelectorAll("#milestoneRail button")];

  chart.setOption({
    backgroundColor: "transparent",
    textStyle: { fontFamily: FONT_SANS },
    tooltip: {
      ...DARK_TOOLTIP,
      trigger: "item",
      formatter: (p) => {
        if (p.seriesType === "lines") {
          const d = p.data._d;
          if (!d) return "";
          if (d.sc) {
            return `<b>${d.n}</b><br><span style="color:${THEME.muted}">跨省衔接段 · 约 ${d.km} km</span>`;
          }
          const via = d.sa && d.sb ? `${d.sa} → ${d.sb}` : `${d.st} → ${d.sd}`;
          const dateStr = d.y + (d.m ? "-" + String(d.m).padStart(2, "0") : "");
          return (
            `<b>${d.n}</b><br>` +
            `<span style="color:${THEME.sub}">${d.s || via}</span><br>` +
            `<span style="color:${THEME.muted}">起讫</span> ${via}<br>` +
            `<span style="color:${THEME.muted}">开通</span> <b style="color:${THEME.amberBright}">${dateStr}</b>　` +
            `<span style="color:${THEME.muted}">时速</span> <b style="color:${THEME.mint}">${d.sp} km/h</b><br>` +
            `<span style="color:${THEME.muted}">里程</span> <b>${d.km ? d.km + " km" : "—"}</b>　${d.t}`
          );
        }
        if (p.seriesType === "scatter" || p.seriesType === "effectScatter") {
          const c = p.data._c;
          if (!c) return p.name;
          return (
            `<b>${c.n}</b><br>` +
            `<span style="color:${THEME.muted}">${c.p}</span><br>` +
            `首通年份 <b style="color:${THEME.amberBright}">${c.y0}</b>　高铁站 <b>${c.st}</b> 座`
          );
        }
        return p.name;
      },
    },
    geo: {
      map: "cn",
      roam: "move",
      zoom: 1.18,
      center: [105.2, 35.8],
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
        name: "既有路网",
        type: "lines",
        coordinateSystem: "geo",
        polyline: false,
        zlevel: 1,
        data: [],
      },
      {
        name: "当年新通",
        type: "lines",
        coordinateSystem: "geo",
        polyline: false,
        zlevel: 2,
        effect: reducedMotion
          ? { show: false }
          : {
              show: true,
              period: 3.4,
              trailLength: 0.34,
              symbol: "circle",
              symbolSize: 3.2,
              color: "#FFE3BD",
            },
        data: [],
      },
      {
        name: "通达城市",
        type: "scatter",
        coordinateSystem: "geo",
        zlevel: 3,
        labelLayout: { hideOverlap: true },
        emphasis: { scale: 1.45 },
        data: [],
      },
      {
        name: "当年首通或聚焦枢纽",
        type: "effectScatter",
        coordinateSystem: "geo",
        zlevel: 4,
        showEffectOn: "render",
        rippleEffect: {
          brushType: "stroke",
          scale: reducedMotion ? 1 : 3.8,
          period: 3.0,
        },
        data: [],
      },
    ],
  });

  function setGauge(arcId, pct) {
    const el = document.getElementById(arcId);
    if (!el) return;
    const clamped = Math.max(0, Math.min(100, pct));
    el.style.strokeDashoffset = (GAUGE_CIRC * (1 - clamped / 100)).toFixed(1);
  }

  function renderSparkline(year) {
    if (!sparkEl) return;
    const W = 286;
    const H = 44;
    const padX = 4;
    const padY = 5;
    const spanW = W - padX * 2;
    const spanH = H - padY * 2;
    const curIdx = Math.max(0, Math.min(yearlySeries.length - 1, year - MIN_YEAR));

    const kmPts = yearlySeries.map((d, i) => [
      padX + (i / (yearlySeries.length - 1)) * spanW,
      H - padY - (d.totalKm / maxSeriesKm) * spanH,
    ]);
    const bfsPts = yearlySeries.map((d, i) => [
      padX + (i / (yearlySeries.length - 1)) * spanW,
      H - padY - (d.giantRatio / 100) * spanH,
    ]);

    const toPoly = (arr) => arr.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    const activeKm = kmPts.slice(0, curIdx + 1);
    const activeBfs = bfsPts.slice(0, curIdx + 1);
    const cx = kmPts[curIdx][0].toFixed(1);
    const ky = kmPts[curIdx][1].toFixed(1);
    const by = bfsPts[curIdx][1].toFixed(1);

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
      storyAnimTimer = setTimeout(() => storyCardEl.classList.remove("is-updating"), 300);
    }
    storyInitDone = true;
    renderSparkline(year);
  }

  function render(pulse = false) {
    const topo = computeTopologyMetrics(data, currentYear, speedFilter, typeFilter);

    const histLines = [];
    const newLines = [];

    for (const d of topo.activeLines) {
      if (d.d === 0 || !d.a || !d.b) continue;
      const isNew = d.y === currentYear;
      const isHubLink = focusedHub && (d.st === focusedHub || d.sd === focusedHub);
      const item = {
        coords: [d.a, d.b],
        lineStyle: {
          color: isHubLink || isNew ? "#F4AE60" : speedColor(d.sp),
          width: isHubLink ? 2.8 : isNew ? speedWidth(d.sp) + 0.75 : speedWidth(d.sp),
          opacity: focusedHub
            ? isHubLink
              ? 0.98
              : 0.16
            : isNew
            ? 0.98
            : d.sp >= 350
            ? 0.68
            : 0.40,
          curveness: 0.05,
          shadowBlur: isHubLink || isNew ? 10 : 0,
          shadowColor: isHubLink || isNew ? "rgba(229, 141, 53, 0.78)" : "transparent",
        },
        _d: d,
      };
      if (isNew || isHubLink) newLines.push(item);
      else histLines.push(item);
    }

    if (typeFilter === "all") {
      for (const s of data.SC || []) {
        if (s.y <= 0 || s.y > currentYear) continue;
        if (!matchSpeedTier(s.sp, speedFilter)) continue;
        const isNew = s.y === currentYear;
        const target = isNew ? newLines : histLines;
        target.push({
          coords: [s.a, s.b],
          lineStyle: {
            color: isNew ? "#F4AE60" : speedColor(s.sp),
            width: speedWidth(s.sp) * 0.78,
            opacity: focusedHub ? 0.14 : isNew ? 0.85 : 0.34,
            curveness: 0.05,
          },
          _d: s,
        });
      }
    }

    const activeCityNames = new Set();
    if (speedFilter !== "all" || typeFilter !== "all") {
      for (const d of topo.activeLines) {
        if (d.st) activeCityNames.add(d.st);
        if (d.sd) activeCityNames.add(d.sd);
      }
    }

    const cities = [];
    const beacons = [];

    for (const c of data.C) {
      if (c.y0 > currentYear) continue;
      if (activeCityNames.size > 0 && !activeCityNames.has(c.n)) continue;
      const isMajor = MAJOR_LEVELS.has(c.lvl);
      const isFocused = focusedHub === c.n;
      const isFirst =
        !focusedHub && c.y0 === currentYear && speedFilter === "all" && typeFilter === "all";

      if (isFocused || isFirst) {
        beacons.push({
          name: c.n,
          value: [c.x, c.yy, c.st],
          symbolSize: isFocused ? 11 : 4.5 + Math.sqrt(c.st || 1) * 1.0,
          itemStyle: {
            color: "#F4AE60",
            shadowBlur: 14,
            shadowColor: "#E58D35",
          },
          label: isFocused
            ? {
                show: true,
                formatter: shortCityName(c.n),
                position: "top",
                fontSize: 12,
                fontWeight: 600,
                color: "#FFFFFF",
                distance: 8,
              }
            : { show: false },
          _c: c,
        });
      } else {
        cities.push({
          name: c.n,
          value: [c.x, c.yy, c.st],
          symbolSize: isMajor
            ? 4.0 + Math.sqrt(c.st || 1) * 0.8
            : 2.1 + Math.sqrt(c.st || 1) * 0.6,
          itemStyle: {
            color: isMajor ? "#E6F2EF" : "#647875",
            opacity: focusedHub ? 0.25 : isMajor ? 0.9 : 0.54,
            borderColor: "#030506",
            borderWidth: 0.6,
          },
          label: {
            show: isMajor && !focusedHub,
            formatter: shortCityName(c.n),
            position: "right",
            fontSize: 9.5,
            color: "#98ABA7",
            distance: 4,
            fontFamily: FONT_SANS,
          },
          _c: c,
        });
      }
    }

    const opt = {
      series: [
        { data: histLines },
        { data: newLines },
        { data: cities },
        { data: beacons },
      ],
    };

    if (focusedHub && cityByName.has(focusedHub)) {
      const fc = cityByName.get(focusedHub);
      mapZoom = 2.55;
      opt.geo = { center: [fc.x, fc.yy], zoom: mapZoom };
    }

    chart.setOption(opt);

    // Year & Milestone Update
    yearEl.textContent = String(currentYear);
    if (pulse && !reducedMotion) {
      yearEl.classList.remove("pulse");
      void yearEl.offsetWidth;
      yearEl.classList.add("pulse");
    }
    const nextTag = getMilestoneTag(currentYear);
    if (milestoneTagEl.textContent !== nextTag) {
      scrambleText(milestoneTagEl, nextTag, 360);
    }

    updateStoryCard(currentYear);

    let activeM = milestoneBtns[0];
    for (const btn of milestoneBtns) {
      if (Number(btn.dataset.y) <= currentYear) activeM = btn;
    }
    milestoneBtns.forEach((b) => b.classList.toggle("active", b === activeM));

    // Annual Delta KPIs
    document.getElementById("hudNewCount").textContent = `${topo.newCount} 条`;
    document.getElementById("hudNewKm").textContent = `${fmtNum(Math.round(topo.newKm))} km`;
    document.getElementById("hudTotalKm").textContent = `${(topo.totalKm / 10000).toFixed(2)} 万 km`;
    document.getElementById("hudCityCount").textContent = `${topo.cityCount} 座`;

    // Orbital SVG Gauges & Topology Metrics
    document.getElementById("topoGiant").textContent = `${topo.giantRatio.toFixed(1)}%`;
    setGauge("gaugeGiantArc", topo.giantRatio);

    document.getElementById("topoHighSpeed").textContent = `${topo.highSpeedRatio.toFixed(1)}%`;
    setGauge("gaugeSpeedArc", topo.highSpeedRatio);

    document.getElementById("topoAvgDeg").textContent = topo.avgDegree.toFixed(2);
    document.getElementById("topoComponents").textContent = String(topo.components);

    // Interactive Top 5 Hubs List
    const hubList = document.getElementById("topoHubList");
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
        const target = li.dataset.hub;
        if (focusedHub === target) {
          resetCamera();
        } else {
          focusedHub = target;
          if (resetBtn) resetBtn.hidden = false;
          render(false);
        }
      });
    });

    // Bottom Chips
    const sortedNew = [...topo.newLines].sort((a, b) => (b.km || 0) - (a.km || 0));
    chipsEl.innerHTML = sortedNew.length
      ? sortedNew
          .slice(0, 14)
          .map(
            (d) =>
              `<span class="year-chip"><b>${d.s || d.n}</b><span>${
                d.km ? Math.round(d.km) + " km" : d.sp + " km/h"
              }</span></span>`
          )
          .join("")
      : `<span class="year-chip">当前条件下无新通区段</span>`;
  }

  function applyMapZoom(nextZoom) {
    mapZoom = Math.max(0.85, Math.min(5.5, nextZoom));
    chart.setOption({ geo: { zoom: mapZoom } });
    if (resetBtn) resetBtn.hidden = Math.abs(mapZoom - 1.18) < 0.05 && !focusedHub;
  }

  function resetCamera() {
    focusedHub = null;
    mapZoom = 1.18;
    if (resetBtn) resetBtn.hidden = true;
    chart.setOption({ geo: { center: [105.2, 35.8], zoom: 1.18 } });
    render(false);
  }

  if (resetBtn) resetBtn.addEventListener("click", resetCamera);

  // Explicit zoom controls + pinch/Ctrl+Wheel zoom (never hijacks normal vertical page scrolling!)
  const zoomInBtn = document.getElementById("btnEvoZoomIn");
  const zoomOutBtn = document.getElementById("btnEvoZoomOut");
  const zoomResetBtn = document.getElementById("btnEvoZoomReset");
  if (zoomInBtn) zoomInBtn.addEventListener("click", () => applyMapZoom(mapZoom * 1.28));
  if (zoomOutBtn) zoomOutBtn.addEventListener("click", () => applyMapZoom(mapZoom / 1.28));
  if (zoomResetBtn) zoomResetBtn.addEventListener("click", resetCamera);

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
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
    }
    playIcon.textContent = "▶";
    playBtn.setAttribute("aria-label", "播放演化动画");
  }

  function setYear(y, pulse = true) {
    const next = Math.max(MIN_YEAR, Math.min(MAX_YEAR, Number(y)));
    if (next === currentYear && slider.value === String(next)) return;
    currentYear = next;
    slider.value = String(currentYear);
    render(pulse);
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
      syncYearFromScroll();
    });
  }

  // Continuous 19-year narrative-weighted scroll-driven progression (2008 -> 2026)
  let scrollRaf = 0;
  function syncYearFromScroll() {
    scrollRaf = 0;
    if (!evoSection || !evoStage) return;
    const rect = evoSection.getBoundingClientRect();
    const stickyH = evoStage.offsetHeight || window.innerHeight;
    const scrollable = Math.max(1, evoSection.offsetHeight - stickyH);
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
    if (rect.bottom < 0 || rect.top > window.innerHeight) return;
    const p = Math.max(0, Math.min(1, (navH - rect.top) / scrollable));
    if (scrollProgressEl) {
      scrollProgressEl.style.transform = `scaleX(${p.toFixed(4)})`;
    }
    if (!scrollDriven) return;
    const targetYear = Math.min(MAX_YEAR, MIN_YEAR + weightedScrollToIndex(p, YEAR_WEIGHTS));
    if (targetYear !== currentYear) {
      setYear(targetYear, true);
    }
  }

  window.addEventListener(
    "scroll",
    () => {
      if (!scrollRaf) scrollRaf = requestAnimationFrame(syncYearFromScroll);
    },
    { passive: true }
  );

  // Auto re-arm scroll progression once user leaves #evolution so returning never feels stuck
  if (evoSection && !reducedMotion && typeof IntersectionObserver !== "undefined") {
    const rearmObs = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting && !playTimer && !scrollDriven) {
          scrollDriven = true;
          if (resumeBtn) resumeBtn.hidden = true;
        }
      },
      { threshold: 0.01 }
    );
    rearmObs.observe(evoSection);
  }

  storyStepBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const eraIdx = Number(btn.dataset.evoBeat);
      const targetYear = ERA_TARGET_YEARS[eraIdx] ?? 2026;
      stopPlay();
      scrollDriven = !reducedMotion;
      if (resumeBtn) resumeBtn.hidden = true;
      setYear(targetYear, true);
      if (evoSection && evoStage && !reducedMotion) {
        const stickyH = evoStage.offsetHeight || window.innerHeight;
        const scrollable = Math.max(1, evoSection.offsetHeight - stickyH);
        const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
        const frac = indexToWeightedScroll(targetYear - MIN_YEAR, YEAR_WEIGHTS, 0.4);
        const top = evoSection.offsetTop - navH + scrollable * frac;
        window.scrollTo({ top, behavior: "smooth" });
      }
    });
  });

  slider.addEventListener("input", () => {
    releaseScrollControl();
    stopPlay();
    setYear(slider.value, true);
  });

  playBtn.addEventListener("click", () => {
    releaseScrollControl();
    if (playTimer) {
      stopPlay();
      return;
    }
    if (focusedHub) resetCamera();
    if (currentYear >= MAX_YEAR) setYear(MIN_YEAR, true);
    playIcon.textContent = "❚❚";
    playBtn.setAttribute("aria-label", "暂停演化动画");
    playTimer = setInterval(() => {
      if (currentYear >= MAX_YEAR) {
        stopPlay();
        return;
      }
      setYear(currentYear + 1, true);
    }, 760);
  });

  milestoneBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      releaseScrollControl();
      stopPlay();
      setYear(btn.dataset.y, true);
    });
  });

  document.querySelectorAll("#speedFilter .pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      releaseScrollControl();
      document.querySelectorAll("#speedFilter .pill").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      speedFilter = btn.dataset.speed;
      render(false);
    });
  });

  document.querySelectorAll("#typeFilter .pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      releaseScrollControl();
      document.querySelectorAll("#typeFilter .pill").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      typeFilter = btn.dataset.type;
      render(false);
    });
  });

  slider.value = String(currentYear);
  render(false);

  return {
    resize: () => chart.resize(),
  };
}
