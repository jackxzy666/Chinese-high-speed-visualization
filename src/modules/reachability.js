import {
  DARK_AXIS_LABEL,
  DARK_AXIS_LINE,
  DARK_SPLIT_LINE,
  DARK_TOOLTIP,
  FONT_MONO,
  FONT_SANS,
  THEME,
  shortCityName,
} from "../data/loader.js?v=20261209d";
import { buildReachabilityIndex } from "../algorithms/topology.js?v=20261209d";
import { scrambleText } from "./motion.js?v=20261209d";
import { observeOnce } from "./scrollEngine.js?v=20261209d";
import { createHubWheel } from "./hubWheel.js?v=20261209d";
import { escapeHtml } from "../utils/safeDom.js?v=20261209d";

const BUCKET_COLOR = {
  b2: "#E6F4F1",
  b4: "#6FD6C2",
  b6: "#E58D35",
  bgt: "#526167",
};

const QUICK_HUBS = [
  "郑州市",
  "武汉市",
  "西安市",
  "合肥市",
  "南京市",
  "北京市",
  "上海市",
  "广州市",
  "成都市",
];

export function initReachability(data) {
  const index = buildReachabilityIndex(data);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let activeCapitalIdx = index.labels.indexOf("郑州市");
  if (activeCapitalIdx < 0) activeCapitalIdx = 0;

  let isoChart = null;
  let hubWheel = null;
  let heatChart = null;
  let coverChart = null;
  let isoZoom = 1.18;
  let showAllDestinations = false;
  let activeView = "wheel";

  const quickListEl = document.getElementById("capitalQuickList");
  const selectEl = document.getElementById("capitalSelect");
  const viewSwitchBtns = [...document.querySelectorAll("#reachViewSwitch .pill")];
  const views = {
    isochrone: document.getElementById("viewIsochrone"),
    wheel: document.getElementById("viewWheel"),
    matrix: document.getElementById("viewMatrix"),
    coverage: document.getElementById("viewCoverage"),
  };

  quickListEl.innerHTML = QUICK_HUBS.map((fullName) => {
    const idx = index.labels.indexOf(fullName);
    if (idx < 0) return "";
    const summary = index.summaries[idx];
    return (
      `<button type="button" class="hub-btn" data-idx="${idx}">` +
      `<span>${summary.shortName}</span>` +
      `<span class="hub-n">${summary.c4}</span>` +
      `</button>`
    );
  }).join("");

  selectEl.innerHTML = index.ranked
    .map((s) => `<option value="${s.idx}">${s.shortName}（4h 可达 ${s.c4} 城）</option>`)
    .join("");

  function ensureIsoChart() {
    if (isoChart) return;
    isoChart = window.echarts.init(document.getElementById("cIsoMap"));
    isoChart.setOption({
      backgroundColor: "transparent",
      textStyle: { fontFamily: FONT_SANS },
      tooltip: {
        ...DARK_TOOLTIP,
        trigger: "item",
        formatter: (p) => {
          if (p.seriesType === "lines" && p.data._info) {
            const info = p.data._info;
            return `<b>${escapeHtml(info.from)} → ${escapeHtml(info.to)}</b><br>最短旅行时间 <b style="color:${info.color}">${escapeHtml(info.hours)} 小时</b>`;
          }
          if (p.data && p.data._dest) {
            const d = p.data._dest;
            return `<b>${escapeHtml(d.name)}</b><br>最短旅行时间 <b style="color:${BUCKET_COLOR[d.bucket]}">${escapeHtml(d.hours)} 小时</b>`;
          }
          if (p.data && p.data._origin) {
            const o = p.data._origin;
            return `<b>${escapeHtml(o.name)}</b><br>4 小时可达 <b style="color:${THEME.amberBright}">${escapeHtml(o.c4)} 座省会</b>`;
          }
          return escapeHtml(p.name);
        },
      },
      geo: {
        map: "cn",
        roam: window.matchMedia("(pointer: coarse)").matches || window.innerWidth <= 900 ? false : "move",
        zoom: window.innerWidth <= 820 ? 1.02 : 1.18,
        center: [105.6, 35.4],
        scaleLimit: { min: 0.85, max: 5 },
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
          name: "远程可达走廊",
          type: "lines",
          coordinateSystem: "geo",
          zlevel: 1,
          data: [],
        },
        {
          name: "4 小时可达走廊",
          type: "lines",
          coordinateSystem: "geo",
          zlevel: 2,
          effect: reducedMotion
            ? { show: false }
            : {
                show: true,
                period: 4.0,
                trailLength: 0.25,
                symbol: "circle",
                symbolSize: 3,
                color: "#FFE5BE",
              },
          data: [],
        },
        {
          name: "目标省会",
          type: "scatter",
          coordinateSystem: "geo",
          zlevel: 3,
          labelLayout: { hideOverlap: true, moveOverlap: "shiftY" },
          data: [],
        },
        {
          name: "当前枢纽",
          type: "effectScatter",
          coordinateSystem: "geo",
          zlevel: 4,
          rippleEffect: {
            brushType: "stroke",
            scale: reducedMotion ? 1 : 4.4,
            period: 3.2,
          },
          data: [],
        },
      ],
    });

    isoChart.on("click", (params) => {
      if (params.data && typeof params.data._idx === "number") {
        setOrigin(params.data._idx);
      }
    });

    const isoMapEl = document.getElementById("cIsoMap");
    if (isoMapEl) {
      isoMapEl.addEventListener(
        "wheel",
        (e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            applyIsoZoom(isoZoom * (e.deltaY < 0 ? 1.16 : 1 / 1.16));
          }
        },
        { passive: false }
      );
    }
  }

  function applyIsoZoom(nextZoom) {
    isoZoom = Math.max(0.85, Math.min(4.8, nextZoom));
    if (isoChart) isoChart.setOption({ geo: { zoom: isoZoom } });
  }

  function resetIsoView() {
    isoZoom = 1.18;
    if (isoChart) isoChart.setOption({ geo: { center: [106.5, 35.4], zoom: 1.18 } });
  }

  const isoZoomIn = document.getElementById("btnIsoZoomIn");
  const isoZoomOut = document.getElementById("btnIsoZoomOut");
  const isoZoomReset = document.getElementById("btnIsoZoomReset");
  if (isoZoomIn) isoZoomIn.addEventListener("click", () => applyIsoZoom(isoZoom * 1.28));
  if (isoZoomOut) isoZoomOut.addEventListener("click", () => applyIsoZoom(isoZoom / 1.28));
  if (isoZoomReset) isoZoomReset.addEventListener("click", resetIsoView);

  function ensureHeatChart() {
    if (heatChart) return;
    const labs = index.labels.map(shortCityName);
    const vals = data.M.data.map((d) => d[2]).sort((a, b) => a - b);
    const p90 = vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.9))];
    const vmax = Math.max(4, Math.ceil(p90 / 2) * 2);

    const maxEl = document.getElementById("matrixMaxLabel");
    if (maxEl) maxEl.textContent = `${vmax}h`;

    heatChart = window.echarts.init(document.getElementById("cHeat"));
    heatChart.setOption({
      backgroundColor: "transparent",
      textStyle: { fontFamily: FONT_SANS },
      animation: false,
      tooltip: {
        ...DARK_TOOLTIP,
        position: "top",
        formatter: (p) =>
          `<b>${labs[p.value[0]]} → ${labs[p.value[1]]}</b><br>最短旅行时间 <b style="color:${THEME.amberBright}">${p.value[2]} 小时</b>`,
      },
      grid: { left: 74, right: 16, top: 12, bottom: 72 },
      xAxis: {
        type: "category",
        data: labs,
        axisLabel: { rotate: 45, fontSize: 10, color: THEME.muted, interval: 0 },
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
      },
      yAxis: {
        type: "category",
        data: labs,
        axisLabel: { fontSize: 10, color: THEME.muted, interval: 0 },
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
      },
      visualMap: {
        show: false,
        min: 0,
        max: vmax,
        inRange: {
          color: ["#E6F2EF", "#7AD8C5", "#E58D35", "#2A3636", "#0E1416"],
        },
      },
      series: [
        {
          type: "heatmap",
          data: data.M.data.map((d) => ({
            value: d,
            itemStyle: { opacity: d[2] <= 4 ? 0.95 : 0.28 },
          })),
          itemStyle: {
            borderColor: "#040708",
            borderWidth: 1,
            borderRadius: 2,
          },
          emphasis: {
            itemStyle: {
              borderColor: "#F4AE60",
              borderWidth: 1.5,
              opacity: 1,
            },
          },
        },
      ],
    });

    heatChart.on("click", (p) => {
      if (p.value && typeof p.value[0] === "number") {
        setOrigin(p.value[0]);
        switchView("isochrone");
      }
    });
  }

  function ensureCoverChart() {
    if (coverChart) return;
    const provs = data.P.map((d) => d.p).slice().reverse();
    const strictRates = data.P.map((d) => d.r2).slice().reverse();
    const fullRates = data.P.map((d) => d.r).slice().reverse();

    coverChart = window.echarts.init(document.getElementById("cCover"));
    coverChart.setOption({
      backgroundColor: "transparent",
      textStyle: { fontFamily: FONT_SANS },
      animationDuration: 750,
      tooltip: {
        ...DARK_TOOLTIP,
        trigger: "axis",
        axisPointer: { type: "shadow", shadowStyle: { color: "rgba(229,141,53,0.06)" } },
        formatter: (ps) => {
          const i = ps[0].dataIndex;
          const d = data.P[data.P.length - 1 - i];
          return (
            `<b>${d.p}</b><br>` +
            `地级行政区 <b>${d.den}</b> 个<br>` +
            `全口径（含 200 km/h）<b>${d.cov}</b> 个（${d.r}%）<br>` +
            `严格口径（≥250 km/h）<b style="color:${THEME.mint}">${d.cov2}</b> 个（${d.r2}%）`
          );
        },
      },
      legend: {
        right: 0,
        top: 0,
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 18,
        textStyle: { color: THEME.sub, fontSize: 11 },
      },
      grid: { left: 112, right: 34, top: 40, bottom: 20 },
      xAxis: {
        type: "value",
        max: 100,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { ...DARK_AXIS_LABEL, formatter: "{value}%" },
        splitLine: DARK_SPLIT_LINE,
      },
      yAxis: {
        type: "category",
        data: provs,
        axisLabel: { fontSize: 11, color: THEME.sub },
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
      },
      series: [
        {
          name: "严格口径 ≥250 km/h",
          type: "bar",
          data: strictRates,
          barWidth: 6.5,
          barGap: "36%",
          itemStyle: { color: THEME.mint, borderRadius: [0, 2, 2, 0] },
        },
        {
          name: "全口径（含 200 km/h）",
          type: "bar",
          data: fullRates,
          barWidth: 6.5,
          itemStyle: { color: "rgba(152, 171, 167, 0.32)", borderRadius: [0, 2, 2, 0] },
        },
      ],
    });
  }

  function updateOriginText(animateName = false) {
    const origin = index.summaries[activeCapitalIdx];
    if (!origin) return null;

    selectEl.value = String(activeCapitalIdx);
    quickListEl.querySelectorAll(".hub-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.idx) === activeCapitalIdx);
    });

    const cityNameEl = document.getElementById("isoCityName");
    if (animateName) scrambleText(cityNameEl, origin.name, 420);
    else cityNameEl.textContent = origin.name;

    document.getElementById("isoC4").textContent = `${origin.c4} 城`;
    document.getElementById("isoC8").textContent = `${origin.c8} 城`;
    document.getElementById("isoAvg").textContent =
      origin.avgHours != null ? `${origin.avgHours.toFixed(1)}h` : "—";
    document.getElementById("isoRank").textContent = `#${origin.rank} / 32`;

    document.getElementById("isoBuckets").innerHTML = [
      { label: "≤2h", val: origin.c2, color: BUCKET_COLOR.b2 },
      { label: "2–4h", val: origin.c2to4, color: BUCKET_COLOR.b4 },
      { label: "4–6h", val: origin.c4to6, color: BUCKET_COLOR.b6 },
      { label: ">6h", val: origin.gt6, color: BUCKET_COLOR.bgt },
    ]
      .map(
        (b) =>
          `<div class="bucket-pill" style="border-left-color:${b.color}">` +
          `<span class="b-label">${b.label}</span>` +
          `<span class="b-val">${b.val}</span>` +
          `</div>`
      )
      .join("");

    const listEl = document.getElementById("isoDestList");
    const toggleBtn = document.getElementById("btnIsoDestToggle");
    const totalDests = origin.destinations.length;
    const shownDests = showAllDestinations
      ? origin.destinations
      : origin.destinations.slice(0, 8);

    listEl.innerHTML = shownDests.length
      ? shownDests
          .map(
            (d) =>
              `<li data-idx="${d.idx}">` +
              `<span class="dest-city"><i class="dest-dot" style="background:${BUCKET_COLOR[d.bucket]}"></i>${escapeHtml(d.shortName)}</span>` +
              `<span class="dest-time">${d.hours.toFixed(1)}h</span>` +
              `</li>`
          )
          .join("")
      : `<li style="color:${THEME.muted};cursor:default">未接入大陆高铁主网</li>`;

    if (toggleBtn) {
      toggleBtn.hidden = totalDests <= 8;
      toggleBtn.textContent = showAllDestinations
        ? "收起列表"
        : `展开全部 ${totalDests} 座省会`;
    }

    listEl.querySelectorAll("li[data-idx]").forEach((li) => {
      li.addEventListener("click", () => setOrigin(Number(li.dataset.idx)));
    });

    return origin;
  }

  function renderOrigin(animateName = false) {
    ensureIsoChart();
    const origin = updateOriginText(animateName);
    if (!origin) return;

    const farArcs = [];
    const fastArcs = [];
    const destNodes = [];

    for (const d of origin.destinations) {
      if (!origin.coord || !d.coord) continue;
      const color = BUCKET_COLOR[d.bucket];
      const isFast = d.hours <= 4;
      const arc = {
        coords: [origin.coord, d.coord],
        lineStyle: {
          color,
          width: d.hours <= 2 ? 2.1 : isFast ? 1.5 : d.hours <= 6 ? 0.95 : 0.6,
          opacity: d.hours <= 2 ? 0.92 : isFast ? 0.72 : d.hours <= 6 ? 0.34 : 0.14,
          curveness: 0.15,
        },
        _info: { from: origin.shortName, to: d.shortName, hours: d.hours, color },
      };
      if (isFast) fastArcs.push(arc);
      else farArcs.push(arc);

      destNodes.push({
        name: d.shortName,
        value: [d.coord[0], d.coord[1], d.hours],
        symbolSize: isFast ? 6.5 : 4.2,
        itemStyle: {
          color,
          opacity: isFast ? 0.95 : 0.66,
          borderColor: "#030506",
          borderWidth: 1,
        },
        label: {
          show: isFast,
          formatter: `${d.shortName} ${d.hours.toFixed(1)}h`,
          position: d.coord[0] < origin.coord[0] ? "left" : "right",
          fontSize: 10,
          color: d.hours <= 2 ? "#EEF4F2" : "#98ABA7",
          fontFamily: FONT_MONO,
          distance: 6,
        },
        _dest: d,
        _idx: d.idx,
      });
    }

    const originNode = origin.coord
      ? [
          {
            name: origin.shortName,
            value: [origin.coord[0], origin.coord[1], origin.c4],
            symbolSize: 11,
            itemStyle: {
              color: "#F4AE60",
              shadowBlur: 18,
              shadowColor: "#E58D35",
            },
            label: {
              show: true,
              formatter: origin.shortName,
              position: "top",
              fontSize: 12,
              fontWeight: 600,
              color: "#FFFFFF",
              backgroundColor: "rgba(6, 10, 12, 0.84)",
              borderColor: "rgba(229, 141, 53, 0.55)",
              borderWidth: 1,
              borderRadius: 3,
              padding: [2, 7],
              distance: 10,
            },
            _origin: origin,
            _idx: origin.idx,
          },
        ]
      : [];

    isoChart.setOption({
      series: [
        { data: farArcs },
        { data: fastArcs },
        { data: destNodes },
        { data: originNode },
      ],
    });
  }

  function ensureHubWheel() {
    if (!hubWheel) {
      hubWheel = createHubWheel(data, index, (idx) => setOrigin(idx));
    }
    hubWheel?.setOrigin(activeCapitalIdx, true);
  }

  function setOrigin(idx) {
    if (idx < 0 || idx >= index.labels.length) return;
    activeCapitalIdx = idx;
    if (activeView === "wheel") {
      updateOriginText(false);
      ensureHubWheel();
    } else {
      renderOrigin(true);
      hubWheel?.setOrigin(activeCapitalIdx, true);
    }
  }

  function switchView(viewKey) {
    activeView = viewKey;
    viewSwitchBtns.forEach((btn) => {
      const on = btn.dataset.view === viewKey;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", String(on));
    });

    Object.entries(views).forEach(([k, el]) => {
      if (el) el.hidden = k !== viewKey;
    });

    if (viewKey === "isochrone") {
      renderOrigin(false);
      setTimeout(() => isoChart?.resize(), 20);
    } else if (viewKey === "wheel") {
      ensureHubWheel();
      setTimeout(() => {
        hubWheel?.resize();
        hubWheel?.playIntro(true);
      }, 20);
    } else if (viewKey === "matrix") {
      ensureHeatChart();
      setTimeout(() => heatChart?.resize(), 20);
    } else if (viewKey === "coverage") {
      ensureCoverChart();
      setTimeout(() => coverChart?.resize(), 20);
    }
  }

  quickListEl.querySelectorAll(".hub-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setOrigin(Number(btn.dataset.idx));
      if (activeView !== "isochrone" && activeView !== "wheel") {
        switchView("wheel");
      }
    });
  });

  selectEl.addEventListener("change", () => {
    setOrigin(Number(selectEl.value));
    if (activeView !== "isochrone" && activeView !== "wheel") {
      switchView("wheel");
    }
  });

  viewSwitchBtns.forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  const isoDestToggleBtn = document.getElementById("btnIsoDestToggle");
  if (isoDestToggleBtn) {
    isoDestToggleBtn.addEventListener("click", () => {
      showAllDestinations = !showAllDestinations;
      renderOrigin(false);
    });
  }

  // Populate sidebar KPIs & prepare 32-hub star-wheel; trigger rotational unfolding when scrolled into view
  updateOriginText(false);
  ensureHubWheel();
  observeOnce(
    document.getElementById("reachability") || views.wheel,
    () => {
      if (activeView === "wheel") {
        ensureHubWheel();
        setTimeout(() => {
          hubWheel?.resize();
          hubWheel?.playIntro(false);
        }, 20);
      } else if (activeView === "isochrone") {
        renderOrigin(false);
      }
    },
    { rootMargin: "0px 0px -12% 0px", threshold: 0.12 }
  );

  return {
    resize: () => {
      isoChart?.resize();
      hubWheel?.resize();
      heatChart?.resize();
      coverChart?.resize();
    },
    focusHubAndView: (cityName, viewKey = "wheel", replayIntro = false, autoSpin = false) => {
      const idx = index.labels.indexOf(cityName);
      if (idx >= 0) activeCapitalIdx = idx;
      switchView(viewKey);
      if (idx >= 0) setOrigin(idx);
      if (viewKey === "wheel") {
        if (replayIntro) hubWheel?.playIntro(true);
        if (typeof autoSpin === "boolean") hubWheel?.setAutoSpin(autoSpin);
      }
    },
    rotateWheelBy: (deltaRad) => {
      if (activeView === "wheel") {
        ensureHubWheel();
        hubWheel?.rotateBy?.(deltaRad);
      }
    },
  };
}
