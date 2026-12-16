import {
  DARK_AXIS_LABEL,
  DARK_AXIS_LINE,
  DARK_SPLIT_LINE,
  DARK_TOOLTIP,
  FONT_MONO,
  FONT_SANS,
  THEME,
} from "../data/loader.js?v=20261216f";
import { buildReachabilityIndex } from "../algorithms/topology.js?v=20261216f";
import { scrambleText } from "./motion.js?v=20261216f";
import { motionPreference, observeOnce, onMotionChange } from "./scrollEngine.js?v=20261216f";
import { createHubWheel } from "./hubWheel.js?v=20261216f";
import { escapeHtml } from "../utils/safeDom.js?v=20261216f";

import { getLang, displayCityName, t, onLanguageChange } from "../utils/i18n.js?v=20261216f";

const BUCKET_COLOR = {
  b2: "#E6F4F1",
  b4: "#6FD6C2",
  b6: "#E58D35",
  bgt: "#526167",
};

const PROVINCE_LABELS = {
  广西壮族自治区: "Guangxi", 湖北省: "Hubei", 河北省: "Hebei", 福建省: "Fujian",
  贵州省: "Guizhou", 湖南省: "Hunan", 浙江省: "Zhejiang", 安徽省: "Anhui",
  宁夏回族自治区: "Ningxia", 吉林省: "Jilin", 江苏省: "Jiangsu", 陕西省: "Shaanxi",
  山东省: "Shandong", 江西省: "Jiangxi", 河南省: "Henan", 辽宁省: "Liaoning",
  广东省: "Guangdong", 四川省: "Sichuan", 山西省: "Shanxi", 海南省: "Hainan",
  黑龙江省: "Heilongjiang", 甘肃省: "Gansu", 云南省: "Yunnan", 新疆维吾尔自治区: "Xinjiang",
  青海省: "Qinghai", 西藏自治区: "Xizang",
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
  let reducedMotion = motionPreference().matches;

  let activeCapitalIdx = index.labels.indexOf("郑州市");
  if (activeCapitalIdx < 0) activeCapitalIdx = 0;

  let isoChart = null;
  let hubWheel = null;
  let heatChart = null;
  let coverChart = null;
  const initialZoom = () => window.innerWidth <= 820 ? 1.02 : 1.18;
  const isoCenter = [105.6, 35.4];
  let isoZoom = initialZoom();
  let matrixDestination = null;
  const matrixSelect = document.getElementById("matrixDestination");
  const matrixDuration = document.getElementById("matrixDuration");
  const matrixOrigin = document.getElementById("matrixOrigin");
  const tr = (zh, en, fr) => ({ zh, en, fr })[getLang()];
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

  function translateHubs() {
    selectEl.setAttribute("aria-label", tr("出发枢纽", "Origin hub", "Pôle de départ"));
    quickListEl.setAttribute("aria-label", tr("核心省会枢纽", "Major hubs", "Pôles principaux"));
    document.getElementById("reachViewSwitch").setAttribute("aria-label", tr("可达性视图切换", "Accessibility views", "Vues accessibles"));
    document.getElementById("btnIsoZoomIn").setAttribute("aria-label", tr("放大地图", "Zoom in", "Zoom avant"));
    document.getElementById("btnIsoZoomOut").setAttribute("aria-label", tr("缩小地图", "Zoom out", "Zoom arrière"));
    document.getElementById("btnIsoZoomReset").setAttribute("aria-label", tr("重置地图视角", "Reset map", "Réinitialiser la carte"));
    document.querySelector(".matrix-topbar > .mono").textContent = tr("高亮 ≤ 4 h", "Highlight ≤ 4 h", "En 4 h ou moins");
    for (const btn of quickListEl.querySelectorAll(".hub-btn")) {
      btn.firstElementChild.textContent = displayCityName(index.labels[Number(btn.dataset.idx)]);
    }
    selectEl.replaceChildren(...index.ranked.map((s) => {
      const count = s.rank == null ? t("reach.noData") : `${t("reach.c4")} ${s.c4}${getLang() === "zh" ? " 城" : ""}`;
      return new Option(`${displayCityName(s.name)} · ${count}`, String(s.idx));
    }));
    selectEl.value = String(activeCapitalIdx);
  }
  translateHubs();

  function isoSeries() {
    return [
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
        labelLayout: { hideOverlap: true },
        data: [],
      },
      {
        name: "当前枢纽",
        type: reducedMotion ? "scatter" : "effectScatter",
        coordinateSystem: "geo",
        zlevel: 4,
        rippleEffect: {
          brushType: "stroke",
          scale: reducedMotion ? 1 : 4.4,
          period: 3.2,
        },
        data: [],
      },
    ];
  }

  function ensureIsoChart() {
    if (isoChart) return;
    isoZoom = initialZoom();
    isoChart = window.echarts.init(document.getElementById("cIsoMap"));
    isoChart.setOption({
      backgroundColor: "transparent",
      animation: !reducedMotion,
      textStyle: { fontFamily: FONT_SANS },
      tooltip: {
        ...DARK_TOOLTIP,
        trigger: "item",
        confine: true,
        formatter: (p) => {
          if (p.seriesType === "lines" && p.data._info) {
            const info = p.data._info;
            return `<b>${escapeHtml(info.from)} → ${escapeHtml(info.to)}</b><br>${tr("最短旅行时间", "Travel time", "Trajet")} <b style="color:${info.color}">${escapeHtml(info.hours)} h</b>`;
          }
          if (p.data && p.data._dest) {
            const d = p.data._dest;
            return `<b>${escapeHtml(displayCityName(d.name))}</b><br>${tr("最短旅行时间", "Travel time", "Trajet")} <b style="color:${BUCKET_COLOR[d.bucket]}">${escapeHtml(d.hours)} h</b>`;
          }
          if (p.data && p.data._origin) {
            const o = p.data._origin;
            const value = o.rank == null ? t("reach.noData") : `${t("reach.c4")} · ${o.c4}`;
            return `<b>${escapeHtml(displayCityName(o.name))}</b><br><b style="color:${THEME.amberBright}">${escapeHtml(value)}</b>`;
          }
          return escapeHtml(p.name);
        },
      },
      geo: {
        map: "cn",
        roam: window.matchMedia("(pointer: coarse)").matches || window.innerWidth <= 900 ? false : "move",
        zoom: isoZoom,
        center: isoCenter,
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
      series: isoSeries(),
    });

    isoChart.on("click", (params) => {
      if (params.data && typeof params.data._idx === "number") {
        setOrigin(params.data._idx);
      }
    });
    let frame = 0;
    isoChart.on("georoam", () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refreshIsoLabels);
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
    refreshIsoLabels();
  }

  function resetIsoView() {
    isoZoom = initialZoom();
    if (isoChart) isoChart.setOption({ geo: { center: isoCenter, zoom: isoZoom } });
    refreshIsoLabels();
  }

  const isoZoomIn = document.getElementById("btnIsoZoomIn");
  const isoZoomOut = document.getElementById("btnIsoZoomOut");
  const isoZoomReset = document.getElementById("btnIsoZoomReset");
  if (isoZoomIn) isoZoomIn.addEventListener("click", () => applyIsoZoom(isoZoom * 1.28));
  if (isoZoomOut) isoZoomOut.addEventListener("click", () => applyIsoZoom(isoZoom / 1.28));
  if (isoZoomReset) isoZoomReset.addEventListener("click", resetIsoView);

  function renderMatrixPair(destination = matrixDestination) {
    heatChart.dispatchAction({ type: "hideTip" });
    const origin = index.summaries[activeCapitalIdx];
    matrixOrigin.textContent = displayCityName(origin.name);
    matrixSelect.setAttribute("aria-label", tr("到达枢纽", "Destination", "Destination"));
    if (!origin.destinations.some((d) => d.idx === destination)) {
      destination = origin.destinations[0]?.idx ?? null;
    }
    matrixDestination = destination;
    matrixSelect.replaceChildren(...origin.destinations.map((d) =>
      new Option(displayCityName(d.name), String(d.idx))));
    matrixSelect.disabled = destination == null;
    const hours = destination == null ? null : index.matrix[origin.idx][destination];
    if (hours == null) {
      matrixSelect.replaceChildren(new Option("—", ""));
      matrixDuration.textContent = t("reach.noData");
    } else {
      matrixSelect.value = String(destination);
      matrixDuration.textContent = `${Math.round(hours * 60)} ${tr("分钟", "min", "min")} · ${hours} h`;
    }
    const compact = heatChart.getWidth() < 640;
    const labs = index.labels.map((name) => displayCityName(name));
    const step = Math.max(1, Math.ceil(labs.length * (getLang() === "zh" ? 16 : 20) / Math.max(1, heatChart.getWidth() - 80)));
    const selected = (i) => i === activeCapitalIdx;
    // In narrow matrices keep the selected column and enough spacing for the other labels.
    heatChart.setOption({
      grid: { left: getLang() === "zh" ? 56 : 74, right: compact ? 6 : 16, top: 12, bottom: getLang() === "zh" ? 54 : 80 },
      xAxis: {
        data: labs,
        axisLabel: {
          rotate: compact ? 72 : 45,
          interval: (i) => selected(i) || (i % step === 0 && Math.abs(i - activeCapitalIdx) >= step),
          color: (_, i) => selected(i) ? THEME.amberBright : THEME.sub,
        },
      },
      yAxis: {
        data: labs,
        axisLabel: { color: (_, i) => i === destination ? THEME.amberBright : THEME.sub },
      },
      series: [{
        markPoint: {
          silent: true,
          symbol: "rect",
          symbolSize: [Math.max(7, (heatChart.getWidth() - 80) / labs.length), 15],
          label: { show: false },
          itemStyle: { color: "transparent", borderColor: THEME.amberBright, borderWidth: 2 },
          data: hours == null ? [] : [{ coord: [origin.idx, destination] }],
        },
      }],
    });
  }

  function ensureHeatChart() {
    if (heatChart) return;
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
        confine: true,
        triggerOn: window.matchMedia("(hover: hover)").matches ? "mousemove" : "none",
        formatter: (p) =>
          `<b>${escapeHtml(displayCityName(index.labels[p.value[0]]))} → ${escapeHtml(displayCityName(index.labels[p.value[1]]))}</b><br>` +
          `<b style="color:${THEME.amberBright}">${Math.round(p.value[2] * 60)} min · ${p.value[2]} h</b>`,
      },
      xAxis: {
        type: "category",
        data: index.labels,
        axisLabel: { fontSize: 10.5 },
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
      },
      yAxis: {
        type: "category",
        data: index.labels,
        axisLabel: { fontSize: 10.5, interval: 0 },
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
        activeCapitalIdx = p.value[0];
        updateOriginText(false);
        renderMatrixPair(p.value[1]);
      }
    });
  }

  matrixSelect.addEventListener("change", () => renderMatrixPair(Number(matrixSelect.value)));
  document.getElementById("btnMatrixIso").addEventListener("click", () => {
    switchView("isochrone");
    const tab = document.getElementById("reachTab-isochrone");
    tab.focus({ preventScroll: true });
    // The matrix pair stays pinned while the reader scrolls deep into the grid.
    const offset = tab.getBoundingClientRect().top - document.querySelector(".topbar").offsetHeight - 8;
    if (offset < 0) window.scrollBy({ top: offset, behavior: "instant" });
  });

  function renderCoverage() {
    const provinceName = (name) => {
      if (getLang() === "zh") return name;
      if (name === "内蒙古自治区") return tr(name, "Inner Mongolia", "Mongolie-Intérieure");
      return PROVINCE_LABELS[name] || displayCityName(name);
    };
    const strictLabel = tr("严格口径 ≥250 km/h", "Strict ≥250 km/h", "Strict ≥250 km/h");
    const fullLabel = tr("全口径（含 200 km/h）", "All incl. 200 km/h", "Avec 200 km/h");
    const provs = data.P.map((d) => provinceName(d.p)).reverse();
    const strictRates = data.P.map((d) => d.r2).slice().reverse();
    const fullRates = data.P.map((d) => d.r).slice().reverse();

    if (!coverChart) coverChart = window.echarts.init(document.getElementById("cCover"));
    coverChart.setOption({
      backgroundColor: "transparent",
      textStyle: { fontFamily: FONT_SANS },
      animation: !reducedMotion,
      animationDuration: 750,
      tooltip: {
        ...DARK_TOOLTIP,
        trigger: "axis",
        confine: true,
        axisPointer: { type: "shadow", shadowStyle: { color: "rgba(229,141,53,0.06)" } },
        formatter: (ps) => {
          const i = ps[0].dataIndex;
          const d = data.P[data.P.length - 1 - i];
          return (
            `<b>${escapeHtml(provinceName(d.p))}</b> · ${tr("地级行政区", "Prefectures", "Préfectures")} ${d.den}<br>` +
            `${fullLabel} <b>${d.cov}</b> (${d.r}%)<br>` +
            `${strictLabel} <b style="color:${THEME.mint}">${d.cov2}</b> (${d.r2}%)`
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
      grid: { left: getLang() === "fr" ? 118 : 104, right: 22, top: 48, bottom: 28 },
      xAxis: {
        type: "value",
        max: 100,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { ...DARK_AXIS_LABEL, color: THEME.sub, formatter: "{value}%" },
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
          name: strictLabel,
          type: "bar",
          data: strictRates,
          barWidth: 6.5,
          barGap: "36%",
          itemStyle: { color: THEME.mint, borderRadius: [0, 2, 2, 0] },
        },
        {
          name: fullLabel,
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
      const selected = Number(btn.dataset.idx) === activeCapitalIdx;
      btn.classList.toggle("active", selected);
      btn.setAttribute("aria-pressed", String(selected));
    });

    const cityNameEl = document.getElementById("isoCityName");
    const name = getLang() === "zh" ? origin.name : displayCityName(origin.name);
    if (animateName && !reducedMotion) scrambleText(cityNameEl, name, 420);
    else cityNameEl.textContent = name;

    const cityCount = (n) => origin.rank == null ? "—" : `${n}${getLang() === "zh" ? " 城" : ""}`;
    document.getElementById("isoC4").textContent = cityCount(origin.c4);
    document.getElementById("isoC8").textContent = cityCount(origin.c8);
    document.getElementById("isoAvg").textContent =
      origin.avgHours != null ? `${origin.avgHours.toFixed(1)}h` : "—";
    document.getElementById("isoRank").textContent = origin.rank == null ? "—" : `#${origin.rank} / ${index.rankCount}`;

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
          `<span class="b-val">${origin.rank == null ? "—" : b.val}</span>` +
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
              `<li data-idx="${d.idx}"><button type="button" class="dest-choice">` +
              `<span class="dest-city"><i class="dest-dot" style="background:${BUCKET_COLOR[d.bucket]}"></i>${escapeHtml(displayCityName(d.name))}</span>` +
              `<span class="dest-time">${d.hours.toFixed(1)}h</span>` +
              `</button></li>`
          )
          .join("")
      : `<li style="color:${THEME.muted};cursor:default">${t("reach.noData")}</li>`;

    if (toggleBtn) {
      toggleBtn.hidden = totalDests <= 8;
      toggleBtn.setAttribute("aria-expanded", String(showAllDestinations));
      toggleBtn.textContent = showAllDestinations ? t("reach.fewer") : t("reach.all").replace("{n}", totalDests);
    }

    listEl.querySelectorAll("li[data-idx]").forEach((li) => {
      li.addEventListener("click", (event) => {
        setOrigin(Number(li.dataset.idx));
        if (event.detail === 0) listEl.querySelector("button")?.focus({ preventScroll: true });
      });
    });

    return origin;
  }

  // Reserve space for the origin and the map controls before placing the nearest labels.
  // Their coordinates are recomputed after panning, zooming, and resizing.
  const measureLabel = document.createElement("canvas").getContext("2d");
  function layoutIsoLabels(origin, nodes) {
    if (!origin.coord) return;
    const width = isoChart.getWidth(), height = isoChart.getHeight();
    const [ox, oy] = isoChart.convertToPixel("geo", origin.coord);
    measureLabel.font = `600 12px ${FONT_SANS}`;
    const pad = measureLabel.measureText(displayCityName(origin.name)).width / 2 + 12;
    const used = [[ox - pad, oy - 38, ox + pad, oy + 8]];
    const mapBox = isoChart.getDom().getBoundingClientRect();
    for (const el of views.isochrone.querySelectorAll(".iso-legend, .iso-zoom-ctrl")) {
      const r = el.getBoundingClientRect();
      used.push([r.left - mapBox.left, r.top - mapBox.top, r.right - mapBox.left, r.bottom - mapBox.top]);
    }
    measureLabel.font = `10px ${FONT_MONO}`;
    for (const node of nodes) {
      if (node._dest.hours > 4) continue;
      const [x, y] = isoChart.convertToPixel("geo", node._dest.coord);
      const len = measureLabel.measureText(node.label.formatter).width + 4;
      const left = [x - 10 - len, y - 8, x - 8, y + 8];
      const right = [x + 8, y - 8, x + 10 + len, y + 8];
      const options = x <= ox ? [left, right] : [right, left];
      const fit = options.find(([l, t, r, b]) => l > 2 && r < width - 2 && t > 0 && b < height &&
        used.every(([x0, y0, x1, y1]) => r < x0 || x1 < l || b < y0 || y1 < t));
      node.label.show = Boolean(fit);
      if (fit) {
        node.label.position = fit === left ? "left" : "right";
        used.push(fit);
      }
    }
  }

  let isoNodes = [];
  function refreshIsoLabels() {
    if (!isoChart || activeView !== "isochrone") return;
    layoutIsoLabels(index.summaries[activeCapitalIdx], isoNodes);
    isoChart.setOption({ series: [{}, {}, { data: isoNodes }] });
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
        _info: { from: displayCityName(origin.name), to: displayCityName(d.name), hours: d.hours, color },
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
          formatter: `${displayCityName(d.name)} ${d.hours.toFixed(1)}h`,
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
              formatter: displayCityName(origin.name),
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

    isoNodes = destNodes;
    layoutIsoLabels(origin, destNodes);
    isoChart.dispatchAction({ type: "hideTip" });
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
    if (!hubWheel) hubWheel = createHubWheel(data, index, setOrigin);
    return hubWheel;
  }

  function setOrigin(idx) {
    if (!index.summaries[idx]) return;
    activeCapitalIdx = idx;
    if (activeView === "isochrone") {
      renderOrigin(true);
    } else if (activeView === "wheel") {
      updateOriginText(false);
      ensureHubWheel()?.setOrigin(idx, true);
    } else if (activeView === "matrix") {
      updateOriginText(false);
      renderMatrixPair();
    } else {
      switchView("wheel");
    }
  }

  function switchView(viewKey) {
    if (!views[viewKey]) return;
    if (viewKey !== "wheel") hubWheel?.setAutoSpin(false);
    activeView = viewKey;
    quickListEl.closest(".hub-selector-bar").hidden = viewKey === "coverage";
    viewSwitchBtns.forEach((btn) => {
      const on = btn.dataset.view === viewKey;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", String(on));
      btn.tabIndex = on ? 0 : -1;
    });

    Object.entries(views).forEach(([k, el]) => {
      if (el) el.hidden = k !== viewKey;
    });

    // Size only the visible chart. A delayed resize/intro can otherwise land on a hidden panel.
    if (viewKey === "isochrone") {
      isoChart?.resize();
      renderOrigin(false);
    } else if (viewKey === "wheel") {
      updateOriginText(false);
      ensureHubWheel()?.setOrigin(activeCapitalIdx, true);
      hubWheel?.resize();
      hubWheel?.playIntro(false);
    } else if (viewKey === "matrix") {
      ensureHeatChart();
      heatChart?.resize();
      updateOriginText(false);
      renderMatrixPair();
    } else if (viewKey === "coverage") {
      if (!coverChart) renderCoverage();
      coverChart?.resize();
    }
  }

  quickListEl.querySelectorAll(".hub-btn").forEach((btn) => {
    btn.addEventListener("click", () => setOrigin(Number(btn.dataset.idx)));
  });

  selectEl.addEventListener("change", () => setOrigin(Number(selectEl.value)));

  viewSwitchBtns.forEach((btn, i) => {
    const panel = views[btn.dataset.view];
    btn.id = `reachTab-${btn.dataset.view}`;
    btn.tabIndex = btn.dataset.view === activeView ? 0 : -1;
    btn.setAttribute("aria-controls", panel.id);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", btn.id);
    btn.addEventListener("click", () => switchView(btn.dataset.view));
    btn.addEventListener("keydown", (event) => {
      const n = viewSwitchBtns.length;
      const target = { ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[event.key];
      if (target == null) return;
      event.preventDefault();
      switchView(viewSwitchBtns[target].dataset.view);
      viewSwitchBtns[target].focus({ preventScroll: true });
    });
  });

  onLanguageChange(() => {
    translateHubs();
    if (activeView === "isochrone") renderOrigin(false);
    else updateOriginText(false);
    if (activeView === "matrix") renderMatrixPair();
    if (coverChart) renderCoverage();
  });

  const isoDestToggleBtn = document.getElementById("btnIsoDestToggle");
  if (isoDestToggleBtn) {
    isoDestToggleBtn.addEventListener("click", () => {
      showAllDestinations = !showAllDestinations;
      renderOrigin(false);
    });
  }

  onMotionChange((reduced) => {
    reducedMotion = reduced;
    coverChart?.setOption({ animation: !reduced });
    if (!isoChart) return;
    // Only the series change. Keep the user's map center, zoom and hub.
    isoChart.setOption({ animation: !reduced, series: isoSeries() });
    if (activeView === "isochrone") renderOrigin(false);
  });

  // Populate sidebar KPIs & prepare 32-hub star-wheel; trigger rotational unfolding when scrolled into view
  updateOriginText(false);
  ensureHubWheel();
  observeOnce(
    document.getElementById("reachability") || views.wheel,
    () => {
      if (activeView === "wheel") {
        ensureHubWheel();
        hubWheel?.resize();
        hubWheel?.playIntro(false);
      } else if (activeView === "isochrone") {
        renderOrigin(false);
      }
    },
    { rootMargin: "0px 0px -12% 0px", threshold: 0.12 }
  );

  return {
    resize: () => {
      if (activeView === "isochrone") {
        isoChart?.resize();
        refreshIsoLabels();
      }
      if (activeView === "wheel") hubWheel?.resize();
      if (activeView === "matrix") {
        heatChart.resize();
        renderMatrixPair();
      }
      if (activeView === "coverage") coverChart?.resize();
    },
    focusHubAndView: (cityName, viewKey = "wheel", replayIntro = false, autoSpin = false) => {
      const idx = index.labels.indexOf(cityName);
      if (idx >= 0) activeCapitalIdx = idx;
      switchView(viewKey);
      if (viewKey === "wheel") {
        if (replayIntro) hubWheel?.playIntro(true);
        if (typeof autoSpin === "boolean") hubWheel?.setAutoSpin(autoSpin);
      }
    },
    setAutoSpin: (enabled) => hubWheel?.setAutoSpin(enabled),
    rotateWheelBy: (deltaRad) => {
      if (activeView === "wheel") {
        ensureHubWheel();
        hubWheel?.rotateBy?.(deltaRad);
      }
    },
  };
}
