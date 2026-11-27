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

const MAJOR_LEVELS = new Set(["直辖市", "省会"]);
const GAUGE_CIRC = 2 * Math.PI * 40; // 251.327

const EVOLUTION_BEATS = [
  {
    idx: 0,
    year: 2010,
    code: "PHASE 01 // 2008—2010",
    title: "离散点火 · 局部先行",
    summary: "京津、武广、郑西、沪宁多点开通，路网呈区域离散片段。",
  },
  {
    idx: 1,
    year: 2013,
    code: "PHASE 02 // 2011—2013",
    title: "双脊纵贯 · 中原合龙",
    summary: "京沪与京广全线贯通，中原枢纽接入全国南北主轴。",
  },
  {
    idx: 2,
    year: 2016,
    code: "PHASE 03 // 2014—2016",
    title: "东西合围 · 拓扑相变",
    summary: "沪昆、兰新、贵广贯通，BFS 最大连通子图跨越临界跃升。",
  },
  {
    idx: 3,
    year: 2020,
    code: "PHASE 04 // 2017—2020",
    title: "峰值加密 · 挺进西部",
    summary: "成网期年均新增 3,780 km，西成与京张打通西部干线。",
  },
  {
    idx: 4,
    year: 2026,
    code: "PHASE 05 // 2021—2026",
    title: "全网定格 · 自由探索",
    summary: "284 城并网、最大连通子图 93.7%，底部时间轴与枢纽可自由操控。",
  },
];

export function initCommandMap(data) {
  const mapEl = document.getElementById("cMap");
  if (!mapEl) return null;

  const evoSection = document.getElementById("evolution");
  const evoStage = document.getElementById("commandDeck");
  const storyCodeEl = document.getElementById("evoStoryCode");
  const storyTitleEl = document.getElementById("evoStoryTitle");
  const storySummaryEl = document.getElementById("evoStorySummary");
  const storyStepBtns = [...document.querySelectorAll("[data-evo-beat]")];

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const chart = window.echarts.init(mapEl);

  const cityByName = new Map(data.C.map((c) => [c.n, c]));

  let currentYear = reducedMotion ? 2026 : 2010;
  let speedFilter = "all";
  let typeFilter = "all";
  let focusedHub = null;
  let playTimer = null;
  let scrollDriven = !reducedMotion;
  let activeBeatIdx = reducedMotion ? 4 : 0;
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
              period: 3.6,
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
          width: isHubLink ? 2.8 : isNew ? speedWidth(d.sp) + 0.65 : speedWidth(d.sp),
          opacity: focusedHub
            ? isHubLink
              ? 0.98
              : 0.16
            : isNew
            ? 0.96
            : d.sp >= 350
            ? 0.72
            : 0.42,
          curveness: 0.05,
          shadowBlur: isHubLink || isNew ? 10 : 0,
          shadowColor: isHubLink || isNew ? "rgba(229, 141, 53, 0.75)" : "transparent",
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

    // Year & Milestone Scramble Update
    yearEl.textContent = String(currentYear);
    if (pulse && !reducedMotion) {
      yearEl.classList.remove("pulse");
      void yearEl.offsetWidth;
      yearEl.classList.add("pulse");
    }
    const nextTag = getMilestoneTag(currentYear);
    if (milestoneTagEl.textContent !== nextTag) {
      scrambleText(milestoneTagEl, nextTag, 420);
    }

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
    currentYear = Math.max(2008, Math.min(2026, Number(y)));
    slider.value = String(currentYear);
    render(pulse);
  }

  function updateStoryCard(beatIdx) {
    const beat = EVOLUTION_BEATS[beatIdx] || EVOLUTION_BEATS[4];
    activeBeatIdx = beat.idx;
    if (storyCodeEl) storyCodeEl.textContent = beat.code;
    if (storyTitleEl) storyTitleEl.textContent = beat.title;
    if (storySummaryEl) storySummaryEl.textContent = beat.summary;
    storyStepBtns.forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.evoBeat) === beat.idx);
    });
  }

  function releaseScrollControl() {
    scrollDriven = false;
  }

  function syncBeatFromScroll() {
    if (!scrollDriven || !evoSection || !evoStage) return;
    const rect = evoSection.getBoundingClientRect();
    const stickyH = evoStage.offsetHeight || window.innerHeight;
    const scrollable = Math.max(1, evoSection.offsetHeight - stickyH);
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
    if (rect.bottom < 0 || rect.top > window.innerHeight) return;
    const p = Math.max(0, Math.min(1, (navH - rect.top) / scrollable));
    const idx = Math.min(4, Math.floor(p * 4.999));
    if (idx !== activeBeatIdx) {
      updateStoryCard(idx);
      setYear(EVOLUTION_BEATS[idx].year, true);
    }
  }

  window.addEventListener("scroll", syncBeatFromScroll, { passive: true });

  storyStepBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.evoBeat);
      const beat = EVOLUTION_BEATS[idx];
      if (!beat) return;
      stopPlay();
      updateStoryCard(idx);
      setYear(beat.year, true);
      if (evoSection && evoStage && !reducedMotion) {
        const stickyH = evoStage.offsetHeight || window.innerHeight;
        const scrollable = Math.max(1, evoSection.offsetHeight - stickyH);
        const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
        const top = evoSection.offsetTop - navH + scrollable * ((idx + 0.25) / 5);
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
    if (currentYear >= 2026) setYear(2008, true);
    playIcon.textContent = "❚❚";
    playBtn.setAttribute("aria-label", "暂停演化动画");
    playTimer = setInterval(() => {
      if (currentYear >= 2026) {
        stopPlay();
        return;
      }
      setYear(currentYear + 1, true);
    }, 780);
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
  updateStoryCard(activeBeatIdx);
  render(false);

  return {
    resize: () => chart.resize(),
  };
}
