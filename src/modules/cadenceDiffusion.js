import {
  DARK_AXIS_LABEL,
  DARK_AXIS_LINE,
  DARK_SPLIT_LINE,
  DARK_TOOLTIP,
  FONT_MONO,
  FONT_SANS,
  THEME,
} from "../data/loader.js?v=20261202g";
import { observeOnce } from "./scrollEngine.js?v=20261202g";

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
      animationDuration: 860,
      animationEasing: "cubicOut",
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
          fontSize: compact ? 8.5 : 9.5,
          color: "#7AD8C5",
          letterSpacing: 1,
        },
      },
      tooltip: {
        ...DARK_TOOLTIP,
        formatter: (p) =>
          `<b>${p.name} 开通区段</b><br>累计投运 <b style="color:${THEME.amberBright}">${p.value} 条</b>（占 ${((p.value / totalWithMonth) * 100).toFixed(1)}%）`,
      },
      polar: { radius: ["34%", "78%"] },
      angleAxis: {
        type: "category",
        data: ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
        startAngle: 90,
        axisLine: { lineStyle: { color: "rgba(226,240,236,0.18)" } },
        axisTick: { show: true, length: 5, lineStyle: { color: "rgba(226,240,236,0.24)" } },
        splitLine: { show: true, lineStyle: { color: "rgba(226,240,236,0.05)" } },
        axisLabel: { color: THEME.sub, fontSize: compact ? 9.5 : 10.5, fontFamily: FONT_MONO, margin: 10 },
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
            label:
              i === 11
                ? {
                    show: true,
                    position: "end",
                    formatter: `${v}`,
                    color: "#FFE3BD",
                    fontSize: 10,
                    fontFamily: FONT_MONO,
                    fontWeight: 600,
                  }
                : { show: false },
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
  function renderHeat() {
    heatChart.setOption({
      backgroundColor: "transparent",
      textStyle: { fontFamily: FONT_SANS },
      animation: true,
      animationDuration: 520,
      tooltip: {
        ...DARK_TOOLTIP,
        formatter: (p) => {
          const y = years[p.value[0]];
          const m = p.value[1] + 1;
          const v = p.value[2];
          return `<b>${y} 年 ${m} 月</b><br>新通区段 <b style="color:${v > 0 ? THEME.amberBright : THEME.muted}">${v} 条</b>`;
        },
      },
      grid: { left: 42, right: 16, top: 14, bottom: 28 },
      xAxis: {
        type: "category",
        data: years.map((y) => String(y).slice(2)),
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
        axisLabel: { ...DARK_AXIS_LABEL, interval: 0 },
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
        max: Math.min(14, maxYM),
        inRange: {
          color: ["#060A0C", "#13292C", "#2C6B67", "#7AD8C5", "#E58D35", "#FFE0AE"],
        },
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
          emphasis: {
            itemStyle: { borderColor: "#FFFFFF", borderWidth: 1.2 },
          },
        },
      ],
    });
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
      animationDuration: 840,
      animationEasing: "cubicOut",
      tooltip: {
        ...DARK_TOOLTIP,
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
      grid: { left: 42, right: 16, top: 44, bottom: 26 },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: years.map(String),
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
        axisLabel: { ...DARK_AXIS_LABEL, interval: 2 },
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
          animationDuration: 680,
          tooltip: {
            ...DARK_TOOLTIP,
            trigger: "axis",
            axisPointer: { type: "shadow", shadowStyle: { color: "rgba(229,141,53,0.06)" } },
            formatter: (ps) =>
              `<b>耗时区间 ${ps[0].axisValue}</b><br>覆盖省会对 <b style="color:${THEME.amberBright}">${ps[0].value} 对</b>`,
          },
          grid: { left: 42, right: 16, top: 28, bottom: 28 },
          xAxis: {
            type: "category",
            data: ["≤2h", "2–4h", "4–6h", "6–8h", "8–12h", ">12h"],
            axisLine: DARK_AXIS_LINE,
            axisTick: { show: false },
            axisLabel: DARK_AXIS_LABEL,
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
          animationDuration: 680,
          tooltip: {
            ...DARK_TOOLTIP,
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
  let chartsRendered = false;
  function renderAllCharts() {
    if (chartsRendered) return;
    chartsRendered = true;
    renderPolar();
    renderHeat();
    renderDiff();
    renderDistMode(activeDistMode);
  }

  const triggerCadence = observeOnce(document.getElementById("cadence") || polarEl, renderAllCharts);

  document.querySelectorAll("#distHubSwitch .pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#distHubSwitch .pill").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("active", on);
        b.setAttribute("aria-selected", String(on));
      });
      activeDistMode = btn.dataset.dist;
      triggerCadence();
      renderDistMode(activeDistMode);
    });
  });

  return {
    resize: () => {
      if (chartsRendered) renderPolar();
      polarChart.resize();
      heatChart.resize();
      diffChart.resize();
      distChart.resize();
    },
  };
}
