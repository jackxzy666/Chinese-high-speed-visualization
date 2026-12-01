import {
  DARK_AXIS_LABEL,
  DARK_AXIS_LINE,
  DARK_SPLIT_LINE,
  DARK_TOOLTIP,
  FONT_MONO,
  FONT_SANS,
  THEME,
  fmtNum,
} from "../data/loader.js?v=20261201b";
import { observeOnce } from "./scrollEngine.js?v=20261201b";

function formatHours(v) {
  const n = Math.round(v * 10) / 10;
  return (n % 1 ? n.toFixed(1) : String(n)) + "h";
}

export function initAnalytics(data) {
  const A = data.A;
  const BT = data.BT;
  const years = A.map((d) => d.y);

  // 3-phase annual increments
  const avgRange = (y0, y1) => {
    const a = A.find((d) => d.y === y0);
    const b = A.find((d) => d.y === y1);
    if (!a || !b) return 0;
    return Math.round(((b.km - a.km) * 10000) / (y1 - y0));
  };

  document.getElementById("phase1Val").textContent = fmtNum(avgRange(2008, 2013));
  document.getElementById("phase2Val").textContent = fmtNum(avgRange(2014, 2019));
  document.getElementById("phase3Val").textContent = fmtNum(avgRange(2020, 2024));

  // 1. Unified Tabbed Macro Chart (Trend / New Peaks / Section Types)
  const cMacro = window.echarts.init(document.getElementById("cMacro"));
  const macroUnitEl = document.getElementById("macroUnit");
  let activeMacroMode = "trend";

  const avgNew = A.reduce((s, d) => s + d.new, 0) / A.length;
  const sortedNew = A.map((d) => d.new).sort((a, b) => b - a);
  const peakCut = sortedNew[1] || sortedNew[0];

  function renderMacro(mode) {
    if (mode === "trend") {
      macroUnitEl.textContent = "万 km / %";
      cMacro.setOption(
        {
          backgroundColor: "transparent",
          textStyle: { fontFamily: FONT_SANS },
          animationDuration: 720,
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
            itemGap: 16,
            textStyle: { color: THEME.sub, fontSize: 11 },
          },
          grid: { left: 42, right: 44, top: 44, bottom: 26 },
          xAxis: {
            type: "category",
            data: years,
            axisLine: DARK_AXIS_LINE,
            axisTick: { show: false },
            axisLabel: { ...DARK_AXIS_LABEL, interval: 1 },
          },
          yAxis: [
            {
              type: "value",
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: DARK_AXIS_LABEL,
              splitLine: DARK_SPLIT_LINE,
            },
            {
              type: "value",
              max: 35,
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { ...DARK_AXIS_LABEL, formatter: "{value}%" },
              splitLine: { show: false },
            },
          ],
          series: [
            {
              name: "营业里程（万 km）",
              type: "bar",
              barWidth: 12,
              data: A.map((d) => d.km),
              itemStyle: {
                borderRadius: [2, 2, 0, 0],
                color: new window.echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: "rgba(197, 234, 225, 0.78)" },
                  { offset: 1, color: "rgba(122, 216, 197, 0.12)" },
                ]),
              },
            },
            {
              name: "占铁路总里程比重",
              type: "line",
              yAxisIndex: 1,
              smooth: true,
              data: A.map((d) => d.share),
              lineStyle: { width: 2.2, color: THEME.amberBright },
              itemStyle: { color: THEME.amberBright },
              symbol: "circle",
              symbolSize: 5,
            },
          ],
        },
        true
      );
    } else if (mode === "new") {
      macroUnitEl.textContent = "km / 年";
      cMacro.setOption(
        {
          backgroundColor: "transparent",
          textStyle: { fontFamily: FONT_SANS },
          animationDuration: 720,
          tooltip: {
            ...DARK_TOOLTIP,
            trigger: "axis",
            axisPointer: { type: "shadow", shadowStyle: { color: "rgba(229,141,53,0.06)" } },
            formatter: (ps) =>
              `<b>${ps[0].axisValue} 年</b><br>新增营业里程 <b style="color:${THEME.amberBright}">${fmtNum(ps[0].value)} km</b>`,
          },
          grid: { left: 48, right: 18, top: 44, bottom: 26 },
          xAxis: {
            type: "category",
            data: years,
            axisLine: DARK_AXIS_LINE,
            axisTick: { show: false },
            axisLabel: { ...DARK_AXIS_LABEL, interval: 1 },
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
              data: A.map((d) => ({
                value: d.new,
                itemStyle: {
                  color:
                    d.new >= peakCut
                      ? THEME.amberBright
                      : "rgba(152, 171, 167, 0.34)",
                  borderRadius: [2, 2, 0, 0],
                },
              })),
              markLine: {
                silent: true,
                symbol: "none",
                label: {
                  formatter: `均值 ${fmtNum(Math.round(avgNew))} km`,
                  color: THEME.mint,
                  fontSize: 10.5,
                  fontFamily: FONT_MONO,
                  position: "insideStartTop",
                },
                lineStyle: { color: THEME.mint, type: "dashed", width: 1 },
                data: [{ yAxis: Math.round(avgNew) }],
              },
            },
          ],
        },
        true
      );
    } else {
      macroUnitEl.textContent = "条 / 年";
      cMacro.setOption(
        {
          backgroundColor: "transparent",
          textStyle: { fontFamily: FONT_SANS },
          animationDuration: 720,
          tooltip: {
            ...DARK_TOOLTIP,
            trigger: "axis",
            axisPointer: { type: "shadow", shadowStyle: { color: "rgba(229,141,53,0.06)" } },
          },
          legend: {
            right: 0,
            top: 0,
            itemWidth: 10,
            itemHeight: 10,
            itemGap: 16,
            textStyle: { color: THEME.sub, fontSize: 11 },
          },
          grid: { left: 40, right: 16, top: 44, bottom: 26 },
          xAxis: {
            type: "category",
            data: BT.map((d) => d.y),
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
              name: "干线",
              type: "bar",
              stack: "t",
              barWidth: "40%",
              data: BT.map((d) => d.a),
              itemStyle: { color: THEME.mint },
            },
            {
              name: "区域连接",
              type: "bar",
              stack: "t",
              data: BT.map((d) => d.b),
              itemStyle: { color: THEME.amberBright },
            },
            {
              name: "城际",
              type: "bar",
              stack: "t",
              data: BT.map((d) => d.c),
              itemStyle: { color: "#465756", borderRadius: [2, 2, 0, 0] },
            },
          ],
        },
        true
      );
    }
  }

  document.querySelectorAll("#macroChartSwitch .pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#macroChartSwitch .pill").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("active", on);
        b.setAttribute("aria-selected", String(on));
      });
      activeMacroMode = btn.dataset.macro;
      triggerAnalytics();
      renderMacro(activeMacroMode);
    });
  });

  // 2. 12 City Pairs Time Compression Dumbbell (Sortable)
  const cPair = window.echarts.init(document.getElementById("cPair"));
  let pairSortKey = "rate";

  function renderPairChart() {
    const rows = data.T.slice().sort((a, b) => {
      if (pairSortKey === "aft") return a.aft - b.aft;
      if (pairSortKey === "cut") return b.cut - a.cut;
      return b.rate - a.rate;
    });

    const narrow = window.innerWidth < 760;

    cPair.setOption({
      backgroundColor: "transparent",
      textStyle: { fontFamily: FONT_SANS },
      animationDuration: 650,
      tooltip: {
        ...DARK_TOOLTIP,
        trigger: "item",
        formatter: (p) => {
          const d = rows[p.dataIndex];
          if (!d) return "";
          return (
            `<b>${d.n}</b><br>` +
            `<span style="color:${THEME.muted}">${d.line}（${d.ym}）</span><br>` +
            `开通前 <b>${formatHours(d.bef)}</b>　开通后 <b style="color:${THEME.mint}">${formatHours(d.aft)}</b><br>` +
            `缩短 <b style="color:${THEME.amberBright}">${d.cut} 小时</b>（−${d.rate}%）`
          );
        },
      },
      grid: { left: narrow ? 92 : 112, right: narrow ? 64 : 78, top: 16, bottom: 26 },
      xAxis: {
        type: "value",
        min: 0,
        max: 24,
        interval: 4,
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
        axisLabel: { ...DARK_AXIS_LABEL, formatter: "{value}h" },
        splitLine: DARK_SPLIT_LINE,
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: rows.map((d) => d.n),
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
        axisLabel: { color: THEME.ink, fontSize: narrow ? 11 : 11.5 },
      },
      series: [
        {
          type: "custom",
          encode: { x: [1, 2], y: 0 },
          data: rows.map((d, i) => [i, d.bef, d.aft]),
          renderItem: (params, api) => {
            const i = api.value(0);
            const a = api.coord([api.value(1), i]);
            const b = api.coord([api.value(2), i]);
            const right = params.coordSys.x + params.coordSys.width;
            const d = rows[i];

            return {
              type: "group",
              children: [
                {
                  type: "line",
                  silent: true,
                  shape: { x1: b[0], y1: b[1], x2: a[0], y2: a[1] },
                  style: {
                    stroke: "rgba(122, 216, 197, 0.34)",
                    lineWidth: 2.8,
                    lineCap: "round",
                  },
                },
                {
                  type: "circle",
                  silent: true,
                  shape: { cx: a[0], cy: a[1], r: 4.2 },
                  style: { fill: "#070B0D", stroke: "#6B7E7B", lineWidth: 1.4 },
                },
                {
                  type: "circle",
                  silent: true,
                  shape: { cx: b[0], cy: b[1], r: 4.8 },
                  style: { fill: THEME.mint, shadowBlur: 8, shadowColor: THEME.mint },
                },
                {
                  type: "text",
                  silent: true,
                  style: {
                    text: formatHours(d.bef),
                    x: a[0] + 9,
                    y: a[1],
                    textAlign: "left",
                    textVerticalAlign: "middle",
                    fill: THEME.muted,
                    font: `10.5px ${FONT_MONO}`,
                  },
                },
                {
                  type: "text",
                  silent: true,
                  style: {
                    text: formatHours(d.aft),
                    x: b[0],
                    y: b[1] - 10,
                    textAlign: "center",
                    textVerticalAlign: "bottom",
                    fill: THEME.mint,
                    font: `600 10px ${FONT_MONO}`,
                  },
                },
                {
                  type: "text",
                  silent: true,
                  style: {
                    text: `−${Math.round(d.rate)}%`,
                    x: right + 12,
                    y: a[1],
                    textAlign: "left",
                    textVerticalAlign: "middle",
                    fill: THEME.amberBright,
                    font: `600 11.5px ${FONT_MONO}`,
                  },
                },
              ],
            };
          },
        },
      ],
    });
  }

  document.querySelectorAll("#pairSortSwitch .pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#pairSortSwitch .pill").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      pairSortKey = btn.dataset.sort;
      triggerAnalytics();
      renderPairChart();
    });
  });

  // 3. EMU Fleet vs Passenger Volume
  const flowRows = A.filter((d) => d.y >= 2015 && d.emu);
  const cFlow = window.echarts.init(document.getElementById("cFlow"));
  function renderFlowChart() {
    cFlow.setOption({
    backgroundColor: "transparent",
    textStyle: { fontFamily: FONT_SANS },
    animationDuration: 780,
    tooltip: {
      ...DARK_TOOLTIP,
      trigger: "axis",
      axisPointer: { type: "line", lineStyle: { color: "rgba(229,141,53,0.35)" } },
      formatter: (ps) => {
        const d = flowRows[ps[0].dataIndex];
        if (!d) return "";
        return (
          `<b>${d.y} 年</b><br>` +
          `动车组保有量 <b>${fmtNum(d.emu)} 组</b><br>` +
          `铁路旅客发送量 <b style="color:${THEME.mint}">${d.railPax} 亿人次</b>` +
          (d.paxShare ? `<br>高铁客运占比 <b style="color:${THEME.amberBright}">${d.paxShare}%</b>` : "")
        );
      },
    },
    legend: {
      right: 0,
      top: 0,
      itemWidth: 10,
      itemHeight: 10,
      itemGap: 14,
      textStyle: { color: THEME.sub, fontSize: 11 },
    },
    grid: { left: 46, right: 40, top: 44, bottom: 26 },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: flowRows.map((d) => String(d.y)),
      axisLine: DARK_AXIS_LINE,
      axisTick: { show: false },
      axisLabel: DARK_AXIS_LABEL,
    },
    yAxis: [
      {
        type: "value",
        max: 5000,
        interval: 1000,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: DARK_AXIS_LABEL,
        splitLine: DARK_SPLIT_LINE,
      },
      {
        type: "value",
        max: 50,
        interval: 10,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: DARK_AXIS_LABEL,
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: "动车组保有量（组）",
        type: "line",
        smooth: true,
        data: flowRows.map((d) => d.emu),
        lineStyle: { width: 2, color: THEME.frost },
        itemStyle: { color: THEME.frost },
        symbol: "circle",
        symbolSize: 4.5,
        areaStyle: { color: "rgba(230, 242, 239, 0.05)" },
        markArea: {
          silent: true,
          itemStyle: { color: "rgba(209, 67, 56, 0.11)" },
          label: {
            show: true,
            position: "insideTop",
            color: THEME.crimson,
            fontSize: 10,
            fontFamily: FONT_MONO,
            formatter: "2020—2022",
          },
          data: [[{ xAxis: "2020" }, { xAxis: "2022" }]],
        },
      },
      {
        name: "铁路旅客发送量（亿人次）",
        type: "line",
        yAxisIndex: 1,
        smooth: true,
        data: flowRows.map((d) => d.railPax),
        lineStyle: { width: 2.2, color: THEME.mint },
        itemStyle: { color: THEME.mint },
        symbol: "circle",
        symbolSize: 4.5,
      },
    ],
  });
  }

  let analyticsRendered = false;
  function renderAllAnalytics() {
    if (analyticsRendered) return;
    analyticsRendered = true;
    renderMacro(activeMacroMode);
    renderPairChart();
    renderFlowChart();
  }

  const triggerAnalytics = observeOnce(
    document.getElementById("analytics") || document.getElementById("cMacro"),
    renderAllAnalytics
  );

  return {
    resize: () => {
      cMacro.resize();
      cPair.resize();
      cFlow.resize();
    },
  };
}
