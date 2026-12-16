import {
  DARK_AXIS_LABEL,
  DARK_AXIS_LINE,
  DARK_SPLIT_LINE,
  FONT_MONO,
  FONT_SANS,
  THEME,
} from "../data/loader.js?v=20261216f";
import { bindChartSwitch, chartMotion, chartTooltip, yearLabels } from "../utils/chartControls.js?v=20261216f";
import { observeOnce } from "./scrollEngine.js?v=20261216f";

/**
 * Act 8: Engineering Cadence & Urban Diffusion Dynamics (100% live from hsr-data.json)
 * 1. 12-Month Orbital Polar Pulse Radar (reveals 187 Dec openings = 52.4% year-end delivery cadence!)
 * 2. 2008-2026 × 1-12 Month Launch Window Matrix Heatmap
 * 3. 284-City Tier Diffusion Stream / Stacked Area (Direct/Capitals -> East Pref -> Mid-West Pref -> 12 Autonomous Prefs)
 * 4. Switchable 435 Capital-Pair Travel-Time Distribution Histogram & Top-10 Multi-Station Hubs
 */

const EAST_PROVS = new Set([
  "北京市", "天津市", "河北省", "辽宁省", "上海市", "江苏省",
  "浙江省", "福建省", "山东省", "广东省", "海南省", "香港特别行政区",
]);

const TOP_LEVELS = new Set(["直辖市", "省会", "计划单列市", "特别行政区"]);

export function initCadenceDiffusion(data) {
  const polarEl = document.getElementById("cCadencePolar");
  const heatEl = document.getElementById("cCadenceHeat");
  const diffEl = document.getElementById("cDiffusionArea");
  const distEl = document.getElementById("cDistHub");
  if (!polarEl || !heatEl || !diffEl || !distEl) return null;

  // 1. Aggregate exact monthly opening counts & year×month matrix from data.L
  const monthCounts = Array(12).fill(0);
  const years = [];
  for (let y = 2008; y <= 2026; y++) years.push(y);
  const ymMap = new Map();

  for (const seg of data.L || []) {
    if (seg.m >= 1 && seg.m <= 12) {
      monthCounts[seg.m - 1]++;
      if (seg.y >= 2008 && seg.y <= 2026) {
        const key = `${seg.y}-${seg.m}`;
        ymMap.set(key, (ymMap.get(key) || 0) + 1);
      }
    }
  }

  const totalWithMonth = monthCounts.reduce((a, b) => a + b, 0) || 357;
  const decCount = monthCounts[11];
  const decShareEl = document.getElementById("cadenceDecShare");
  if (decShareEl) {
    decShareEl.textContent = `${decCount} 条（${((decCount / totalWithMonth) * 100).toFixed(1)}%）`;
  }

  // Chart A: R02-inspired Dual-Ring Orbital Cadence Astrolabe
  const polarChart = window.echarts.init(polarEl);
  const decSharePct = ((decCount / totalWithMonth) * 100).toFixed(1);
  function renderPolar() {
    const compact = polarEl.clientWidth < 360;
    polarChart.setOption({
      backgroundColor: "transparent",
      textStyle: { fontFamily: FONT_SANS },
      ...chartMotion(620),
      title: {
        text: `${decSharePct}%`,
        subtext: `DEC · ${decCount} 条`,
        left: "center",
        top: "middle",
        itemGap: 3,
        textStyle: {
          fontFamily: '"Orbitron", "Space Grotesk", sans-serif',
          fontSize: compact ? 16 : 20,
          fontWeight: 700,
          color: "#F4AE60",
        },
        subtextStyle: {
          fontFamily: FONT_MONO,
          fontSize: compact ? 9.5 : 10.5,
          color: "#7AD8C5",
          letterSpacing: 1,
        },
      },
      tooltip: {
        ...chartTooltip,
        trigger: "axis",
        axisPointer: { axis: "angle", type: "shadow", shadowStyle: { color: "rgba(122,216,197,.09)" } },
        formatter: ([p]) => p
          ? `<b>${p.axisValue} 开通区段</b><br>累计投运 <b style="color:${THEME.amberBright}">${p.value} 条</b>（占 ${((p.value / totalWithMonth) * 100).toFixed(1)}%）`
          : "",
      },
      polar: { radius: ["36%", compact ? "75%" : "78%"] },
      angleAxis: {
        type: "category",
        data: ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
        startAngle: 90,
        axisLine: { lineStyle: { color: "rgba(226,240,236,0.18)" } },
        axisTick: { show: true, length: 5, lineStyle: { color: "rgba(226,240,236,0.24)" } },
        splitLine: { show: true, lineStyle: { color: "rgba(226,240,236,0.05)" } },
        axisLabel: { color: THEME.sub, fontSize: 11, fontFamily: FONT_MONO, margin: 10 },
      },
      radiusAxis: {
        max: 200,
        splitNumber: 4,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { show: false },
        splitLine: { lineStyle: { color: "rgba(226,240,236,0.09)", type: "dashed" } },
      },
      series: [
        {
          type: "bar",
          coordinateSystem: "polar",
          barWidth: "66%",
          roundCap: true,
          data: monthCounts.map((v, i) => ({
            value: v,
            itemStyle: {
              color:
                i === 11
                  ? "#F4AE60"
                  : i === 8 || i === 5
                  ? "#7AD8C5"
                  : "rgba(156, 198, 190, 0.36)",
              shadowBlur: i === 11 ? 16 : 0,
              shadowColor: i === 11 ? "rgba(229, 141, 53, 0.72)" : "transparent",
            },
          })),
        },
      ],
    });
  }

  // Chart B: 2008-2026 × 1-12 Month Matrix Heatmap
  const heatPoints = [];
  let maxYM = 1;
  for (let yi = 0; yi < years.length; yi++) {
    for (let m = 1; m <= 12; m++) {
      const val = ymMap.get(`${years[yi]}-${m}`) || 0;
      if (val > maxYM) maxYM = val;
      heatPoints.push([yi, m - 1, val]);
    }
  }

  const heatChart = window.echarts.init(heatEl);
  const heatGrid = { left: 34, right: 14, top: 10, bottom: 32 };
  const heatColors = ["#080e10", "#13292C", "#2C6B67", "#7AD8C5", "#E58D35", "#FFE0AE"];
  const colorLimit = Math.min(14, maxYM);
  const reading = document.getElementById("cadenceReading");
  const yearSteps = [...document.querySelectorAll("#cadence [data-year-step]")];
  const scale = document.getElementById("cadScaleMax");
  scale.textContent = maxYM > colorLimit ? `${colorLimit}+` : String(colorLimit);
  scale.parentElement.style.setProperty("--cad-gradient", `linear-gradient(90deg, ${heatColors.join(",")})`);

  // Keep the exact cell reading outside the plot, unobstructed by the finger.
  // A single year step is finer than the width of a fingertip on phones.
  let selectedCell = Math.max(0, heatPoints.findIndex(([, , n]) => n === maxYM));
  function positionCell() {
    const [yi, mi] = heatPoints[selectedCell];
    const [x, y] = heatChart.convertToPixel({ seriesIndex: 0 }, [yi, mi]);
    // Keep all four sides above the adjoining cell strokes. An in-series
    // border can be overpainted by the next column or row.
    heatEl.style.setProperty("--cell-x", `${x}px`);
    heatEl.style.setProperty("--cell-y", `${y}px`);
    heatEl.style.setProperty("--cell-w", `${(heatChart.getWidth() - heatGrid.left - heatGrid.right) / years.length}px`);
    heatEl.style.setProperty("--cell-h", `${(heatChart.getHeight() - heatGrid.top - heatGrid.bottom) / 12}px`);
  }
  function inspectCell(index) {
    if (!heatPoints[index]) return;
    const [yi, mi, value] = heatPoints[index];
    selectedCell = index;
    positionCell();
    reading.innerHTML = `${years[yi]} / ${String(mi + 1).padStart(2, "0")} · <b>${value} 条</b>`;
    yearSteps.forEach((button) => {
      button.disabled = !years[yi + Number(button.dataset.yearStep)];
    });
  }

  yearSteps.forEach((button) => button.addEventListener("click", () => {
    showHeat();
    inspectCell(selectedCell + 12 * Number(button.dataset.yearStep));
  }));
  heatEl.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const [yi, mi] = heatPoints[selectedCell];
    const last = years.length - 1;
    const next = {
      ArrowLeft: Math.max(0, yi - 1) * 12 + mi,
      ArrowRight: Math.min(last, yi + 1) * 12 + mi,
      ArrowUp: yi * 12 + Math.min(11, mi + 1),
      ArrowDown: yi * 12 + Math.max(0, mi - 1),
      Home: mi,
      End: last * 12 + mi,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    showHeat();
    inspectCell(next);
  });
  heatChart.on("mouseover", ({ dataIndex, event }) => {
    if (!event?.event?.zrByTouch && dataIndex !== selectedCell) inspectCell(dataIndex);
  });
  heatChart.on("click", ({ dataIndex }) => inspectCell(dataIndex));

  function renderHeat() {
    heatChart.setOption({
      backgroundColor: "transparent",
      textStyle: { fontFamily: FONT_SANS },
      ...chartMotion(420),
      grid: heatGrid,
      xAxis: {
        type: "category",
        data: years.map(String),
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
        axisLabel: yearLabels(heatChart, years.length, heatGrid.left + heatGrid.right),
      },
      yAxis: {
        type: "category",
        data: ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
        axisLabel: { color: THEME.sub, fontSize: 10, fontFamily: FONT_MONO },
      },
      visualMap: {
        show: false,
        min: 0,
        max: colorLimit,
        inRange: { color: heatColors },
      },
      series: [
        {
          type: "heatmap",
          data: heatPoints,
          itemStyle: {
            borderColor: "#000000",
            borderWidth: 2,
            borderRadius: 2,
          },
          emphasis: { disabled: true },
        },
      ],
    });
    inspectCell(selectedCell);
  }

  // Chart C: 284-City Tier Diffusion Stacked Area (2008-2026)
  const cities = data.C || [];
  const tierCore = [];
  const tierEastPref = [];
  const tierWestPref = [];
  const tierAuto = [];

  for (const y of years) {
    let cCore = 0;
    let cEast = 0;
    let cWest = 0;
    let cAuto = 0;
    for (const c of cities) {
      if (c.y0 > y) continue;
      if (c.lvl === "自治州") cAuto++;
      else if (TOP_LEVELS.has(c.lvl)) cCore++;
      else if (EAST_PROVS.has(c.p)) cEast++;
      else cWest++;
    }
    tierCore.push(cCore);
    tierEastPref.push(cEast);
    tierWestPref.push(cWest);
    tierAuto.push(cAuto);
  }

  const diffChart = window.echarts.init(diffEl);
  function renderDiff() {
    diffChart.setOption({
      backgroundColor: "transparent",
      color: ["#E6F2EF", "#7AD8C5", "#E58D35", "#FFE0AE"],
      textStyle: { fontFamily: FONT_SANS },
      ...chartMotion(620),
      tooltip: {
        ...chartTooltip,
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: "rgba(229,141,53,0.4)" } },
      },
      legend: {
        right: 0,
        top: 0,
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 12,
        textStyle: { color: THEME.sub, fontSize: 10.5 },
      },
      grid: { left: 34, right: 16, top: 60, bottom: 26 },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: years.map(String),
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
        axisLabel: yearLabels(diffChart, years.length, 50, false),
      },
      yAxis: {
        type: "value",
        max: 300,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: DARK_AXIS_LABEL,
        splitLine: DARK_SPLIT_LINE,
      },
      series: [
        {
          name: "直辖/省会/单列市",
          type: "line",
          stack: "cities",
          smooth: true,
          symbol: "none",
          itemStyle: { color: "#E6F2EF" },
          lineStyle: { width: 1.5, color: "#E6F2EF" },
          areaStyle: { color: "rgba(230, 242, 239, 0.24)" },
          data: tierCore,
        },
        {
          name: "东部地级市",
          type: "line",
          stack: "cities",
          smooth: true,
          symbol: "none",
          itemStyle: { color: "#7AD8C5" },
          lineStyle: { width: 1.5, color: "#7AD8C5" },
          areaStyle: { color: "rgba(122, 216, 197, 0.28)" },
          data: tierEastPref,
        },
        {
          name: "中西部地级市",
          type: "line",
          stack: "cities",
          smooth: true,
          symbol: "none",
          itemStyle: { color: "#E58D35" },
          lineStyle: { width: 1.6, color: "#E58D35" },
          areaStyle: { color: "rgba(229, 141, 53, 0.30)" },
          data: tierWestPref,
        },
        {
          name: "少数民族自治州",
          type: "line",
          stack: "cities",
          smooth: true,
          symbol: "none",
          itemStyle: { color: "#FFE0AE" },
          lineStyle: { width: 1.6, color: "#FFE0AE" },
          areaStyle: { color: "rgba(255, 224, 174, 0.45)" },
          data: tierAuto,
        },
      ],
    });
  }

  // Chart D: Switchable 435 Capital-Pair Distribution vs Multi-Station Super Hubs Top 10
  const bins = [0, 0, 0, 0, 0, 0];
  for (const [i, j, h] of data.M?.data || []) {
    if (i >= j || h == null) continue;
    if (h <= 2) bins[0]++;
    else if (h <= 4) bins[1]++;
    else if (h <= 6) bins[2]++;
    else if (h <= 8) bins[3]++;
    else if (h <= 12) bins[4]++;
    else bins[5]++;
  }

  const topStations = cities
    .slice()
    .sort((a, b) => (b.st || 0) - (a.st || 0))
    .slice(0, 10)
    .reverse();

  const distChart = window.echarts.init(distEl);

  function renderDistMode(mode) {
    if (mode === "pairs") {
      distChart.setOption(
        {
          backgroundColor: "transparent",
          textStyle: { fontFamily: FONT_SANS },
          ...chartMotion(),
          animationDelay: (i) => i * 26,
          tooltip: {
            ...chartTooltip,
            trigger: "axis",
            axisPointer: { type: "shadow", shadowStyle: { color: "rgba(229,141,53,0.06)" } },
            formatter: (ps) =>
              `<b>耗时区间 ${ps[0].axisValue}</b><br>覆盖省会对 <b style="color:${THEME.amberBright}">${ps[0].value} 对</b>`,
          },
          grid: { left: 32, right: 4, top: 28, bottom: 28 },
          xAxis: {
            type: "category",
            data: ["≤2h", "2–4h", "4–6h", "6–8h", "8–12h", ">12h"],
            axisLine: DARK_AXIS_LINE,
            axisTick: { show: false },
            axisLabel: { ...DARK_AXIS_LABEL, color: THEME.sub, fontSize: 10, interval: 0 },
          },
          yAxis: {
            type: "value",
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: DARK_AXIS_LABEL,
            splitLine: DARK_SPLIT_LINE,
          },
          series: [
            {
              type: "bar",
              barWidth: "48%",
              data: bins.map((v, i) => ({
                value: v,
                itemStyle: {
                  color: i <= 1 ? "#7AD8C5" : i <= 3 ? "#E58D35" : "rgba(152,171,167,0.34)",
                  borderRadius: [3, 3, 0, 0],
                },
              })),
              label: { show: true, position: "top", color: THEME.frost, fontSize: 10.5, fontFamily: FONT_MONO },
            },
          ],
        },
        true
      );
    } else {
      distChart.setOption(
        {
          backgroundColor: "transparent",
          textStyle: { fontFamily: FONT_SANS },
          ...chartMotion(),
          animationDelay: (i) => (9 - i) * 18,
          tooltip: {
            ...chartTooltip,
            trigger: "axis",
            axisPointer: { type: "shadow", shadowStyle: { color: "rgba(229,141,53,0.06)" } },
            formatter: (ps) => {
              const c = topStations[ps[0].dataIndex];
              return `<b>${c.n}</b><br>高铁客运站 <b style="color:${THEME.amberBright}">${c.st} 座</b>（首通 ${c.y0}）`;
            },
          },
          grid: { left: 56, right: 34, top: 18, bottom: 24 },
          xAxis: {
            type: "value",
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: DARK_AXIS_LABEL,
            splitLine: DARK_SPLIT_LINE,
          },
          yAxis: {
            type: "category",
            data: topStations.map((c) => c.n.replace(/市$/, "")),
            axisLine: DARK_AXIS_LINE,
            axisTick: { show: false },
            axisLabel: { color: THEME.ink, fontSize: 11 },
          },
          series: [
            {
              type: "bar",
              barWidth: 12,
              data: topStations.map((c, idx) => ({
                value: c.st,
                itemStyle: {
                  color: idx >= 8 ? "#F4AE60" : "#7AD8C5",
                  borderRadius: [0, 3, 3, 0],
                },
              })),
              label: { show: true, position: "right", formatter: "{c} 站", color: THEME.sub, fontSize: 10, fontFamily: FONT_MONO },
            },
          ],
        },
        true
      );
    }
  }

  let activeDistMode = "pairs";
  let polarRendered = false;
  observeOnce(polarEl, () => {
    polarRendered = true;
    renderPolar();
  });
  const showHeat = observeOnce(heatEl, renderHeat);
  observeOnce(diffEl, renderDiff);
  const showDist = observeOnce(distEl, () => renderDistMode(activeDistMode));

  bindChartSwitch(document.getElementById("distHubSwitch"), distEl, (button) => {
    activeDistMode = button.dataset.dist;
    if (distChart.getOption()) renderDistMode(activeDistMode);
    else showDist();
  });

  return {
    resize: () => {
      polarChart.resize();
      if (polarRendered) renderPolar();
      heatChart.resize();
      if (heatChart.getOption()) positionCell();
      diffChart.resize();
      distChart.resize();
    },
  };
}
