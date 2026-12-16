import {
  DARK_AXIS_LABEL,
  DARK_AXIS_LINE,
  DARK_SPLIT_LINE,
  FONT_MONO,
  FONT_SANS,
  THEME,
  fmtNum,
} from "../data/loader.js?v=20261216f";
import { bindChartSwitch, chartMotion, chartTooltip, yearLabels } from "../utils/chartControls.js?v=20261216f";
import { observeOnce } from "./scrollEngine.js?v=20261216f";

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
    const motion = { ...chartMotion(480), animationDelay: (index) => index * 10 };
    if (mode === "trend") {
      macroUnitEl.textContent = "万 km / %";
      cMacro.setOption(
        {
          backgroundColor: "transparent",
          textStyle: { fontFamily: FONT_SANS },
          ...motion,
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
            itemGap: 16,
            textStyle: { color: THEME.sub, fontSize: 11 },
          },
          grid: { left: 25, right: 34, top: 44, bottom: 26 },
          xAxis: {
            type: "category",
            data: years,
            axisLine: DARK_AXIS_LINE,
            axisTick: { show: false },
            axisLabel: yearLabels(cMacro, years.length, 59),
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
              barWidth: "62%",
              barMaxWidth: 16,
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
          ...motion,
          tooltip: {
            ...chartTooltip,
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
            axisLabel: yearLabels(cMacro, years.length, 66),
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
                  backgroundColor: "rgba(3,5,6,.88)",
                  padding: [3, 5],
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
      // Grow the entire stack from zero. Independent entry animations leave
      // the upper two segments suspended above the lower bar mid-transition.
      const totals = BT.map((d) => d.a + d.b + d.c);
      const values = ["a", "b", "c"].map((key) => BT.map((d) => d[key]));
      const initial = motion.animation ? values.map((v) => v.map(() => 0)) : values;
      cMacro.setOption(
        {
          backgroundColor: "transparent",
          textStyle: { fontFamily: FONT_SANS },
          ...motion,
          animationDuration: 0,
          animationDelay: 0,
          animationDelayUpdate: motion.animationDelay,
          animationEasingUpdate: "cubicOut",
          tooltip: {
            ...chartTooltip,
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
            axisLabel: yearLabels(cMacro, BT.length, 56),
          },
          yAxis: {
            type: "value",
            max: Math.ceil(Math.max(...totals) / 5) * 5,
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
              data: initial[0],
              itemStyle: { color: THEME.mint },
            },
            {
              name: "区域连接",
              type: "bar",
              stack: "t",
              data: initial[1],
              itemStyle: { color: THEME.amberBright },
            },
            {
              name: "城际",
              type: "bar",
              stack: "t",
              data: initial[2],
              itemStyle: { color: "#465756", borderRadius: [2, 2, 0, 0] },
            },
          ],
        },
        true
      );
      if (motion.animation) cMacro.setOption({ series: values.map((data) => ({ data })) });
    }
  }

  const showMacro = observeOnce(cMacro.getDom(), () => renderMacro(activeMacroMode));
  bindChartSwitch(document.getElementById("macroChartSwitch"), cMacro.getDom(), (button) => {
    activeMacroMode = button.dataset.macro;
    if (cMacro.getOption()) renderMacro(activeMacroMode);
    else showMacro();
  });

  // 2. 12 City Pairs Time Compression Dumbbell (Sortable)
  const pairEl = document.getElementById("cPair");
  const cPair = window.echarts.init(pairEl);
  const pairReading = document.getElementById("pairReading");
  let pairSortKey = "rate";
  let compactPairs = false;
  let rows = [];
  let rowIndex = 0;

  function renderPairChart() {
    rows = data.T.slice().sort((a, b) => {
      if (pairSortKey === "aft") return a.aft - b.aft;
      if (pairSortKey === "cut") return b.cut - a.cut;
      return b.rate - a.rate;
    });

    compactPairs = cPair.getWidth() < 464;
    const byHours = pairSortKey === "cut";
    document.getElementById("pairMeasure").textContent = byHours ? "节省时长" : "压缩率";
    cPair.setOption({
      backgroundColor: "transparent",
      textStyle: { fontFamily: FONT_SANS },
      ...chartMotion(480),
      tooltip: {
        ...chartTooltip,
        trigger: "item",
        position: (point, params, _dom, _rect, size) => {
          const y = cPair.convertToPixel({ yAxisIndex: 0 }, params.dataIndex);
          const [w, h] = size.contentSize;
          const x = Math.max(0, Math.min(size.viewSize[0] - w, point[0] - w / 2));
          return [x, y > size.viewSize[1] / 2 ? y - h - 23 : y + 23];
        },
        formatter: (p) => {
          const d = rows[p.dataIndex];
          if (!d) return "";
          return (
            `<b>${d.n}</b><br>` +
            `<span style="color:${THEME.sub}">${d.line}（${d.ym}）</span><br>` +
            `开通前 <b>${formatHours(d.bef)}</b>　开通后 <b style="color:${THEME.mint}">${formatHours(d.aft)}</b><br>` +
            `缩短 <b style="color:${THEME.amberBright}">${d.cut} 小时</b>（−${d.rate}%）`
          );
        },
      },
      grid: { left: compactPairs ? 12 : 96, right: compactPairs ? 12 : 176, top: 4, bottom: 29 },
      xAxis: {
        type: "value",
        min: 0,
        max: 24,
        interval: 4,
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
        axisLabel: { ...DARK_AXIS_LABEL, color: THEME.sub, formatter: "{value}h" },
        splitLine: DARK_SPLIT_LINE,
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: rows.map((d) => d.n),
        show: false,
      },
      series: [
        {
          type: "custom",
          encode: { x: [1, 2], y: 0 },
          // Keep the text in its own row throughout sorting. Only the two
          // endpoints and the connecting line travel to the new durations.
          data: rows.map((d, i) => ({ id: String(i), name: d.n, value: [i, d.bef, d.aft] })),
          renderItem: (params, api) => {
            const index = api.value(0);
            const d = rows[index];
            const [before, center] = api.coord([d.bef, index]);
            const [after] = api.coord([d.aft, index]);
            const width = api.getWidth();
            const height = params.coordSys.height / rows.length;
            const lineY = compactPairs ? 8 : 0;
            const labelY = compactPairs ? -8 : 0;
            // Match the three fixed columns in .pair-columns. Separating the
            // labels from the dots also works for very short trips.
            const label = (text, x, fill, city = false) => ({
              type: "text", silent: true,
              style: {
                text, x, y: labelY, fill,
                align: city ? "left" : "right", verticalAlign: "middle",
                font: city ? `11.5px ${FONT_SANS}` : `11px ${FONT_MONO}`,
              },
            });
            const radius = compactPairs ? 3.2 : 4;
            return {
              type: "group", y: center,
              children: [
                {
                  type: "rect",
                  shape: { x: 0, y: -height / 2, width, height },
                  style: { fill: "transparent" },
                  emphasis: { style: { fill: "rgba(122,216,197,.09)" } },
                },
                {
                  type: "line", silent: true, transition: ["shape"],
                  shape: { x1: after, y1: lineY, x2: before, y2: lineY },
                  style: { stroke: "rgba(122,216,197,.52)", lineWidth: 2, lineCap: "round" },
                },
                {
                  type: "circle", silent: true, transition: ["shape"],
                  shape: { cx: before, cy: lineY, r: radius },
                  style: { fill: "#070b0d", stroke: THEME.sub, lineWidth: 1.4 },
                },
                {
                  type: "circle", silent: true, transition: ["shape"],
                  shape: { cx: after, cy: lineY, r: radius },
                  style: { fill: THEME.mint },
                },
                label(d.n, 3, THEME.frost, true),
                label(formatHours(d.bef), width - 111, THEME.sub),
                label(formatHours(d.aft), width - 57, THEME.mint),
                label(byHours ? formatHours(d.cut) : `−${Math.round(d.rate)}%`, width - 3, THEME.amberBright),
              ],
            };
          },
        },
      ],
    });
  }

  const showPair = observeOnce(pairEl, renderPairChart);
  bindChartSwitch(document.getElementById("pairSortSwitch"), pairEl, (button) => {
    pairSortKey = button.dataset.sort;
    rowIndex = 0;
    if (rows.length) renderPairChart();
    else showPair();
  });

  let keyboardPair = false;
  function clearPairFocus() {
    if (!keyboardPair) return;
    keyboardPair = false;
    cPair.dispatchAction({ type: "downplay", seriesIndex: 0 });
    cPair.dispatchAction({ type: "hideTip" });
  }
  function inspectPair(index) {
    showPair();
    keyboardPair = true;
    rowIndex = index;
    const d = rows[index];
    pairReading.textContent = `${d.n}，开通前 ${d.bef} 小时，开通后 ${d.aft} 小时，节省 ${d.cut} 小时，压缩率 ${d.rate}%`;
    cPair.dispatchAction({ type: "downplay", seriesIndex: 0 });
    cPair.dispatchAction({ type: "highlight", seriesIndex: 0, dataIndex: index });
    cPair.dispatchAction({ type: "showTip", seriesIndex: 0, dataIndex: index });
  }
  pairEl.addEventListener("focus", () => {
    if (pairEl.matches(":focus-visible")) inspectPair(rowIndex);
  });
  pairEl.addEventListener("blur", clearPairFocus);
  pairEl.addEventListener("pointermove", clearPairFocus);
  pairEl.addEventListener("pointerdown", clearPairFocus);
  pairEl.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === "Escape") return clearPairFocus();
    const last = data.T.length - 1;
    const next = {
      ArrowUp: Math.max(0, rowIndex - 1),
      ArrowDown: Math.min(last, rowIndex + 1),
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    inspectPair(next);
  });

  // 3. EMU Fleet vs Passenger Volume
  const flowRows = A.filter((d) => d.y >= 2015 && d.emu);
  const cFlow = window.echarts.init(document.getElementById("cFlow"));
  function renderFlowChart() {
    cFlow.setOption({
      backgroundColor: "transparent",
      textStyle: { fontFamily: FONT_SANS },
      ...chartMotion(640),
      tooltip: {
        ...chartTooltip,
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: "rgba(229,141,53,0.35)" } },
        formatter: (ps) => {
          const d = flowRows[ps[0]?.dataIndex];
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
        itemGap: 12,
        formatter: (name) => name.replace("动车组保有量", "动车组").replace("铁路旅客发送量", "铁路客运量"),
        textStyle: { color: THEME.sub, fontSize: 11 },
      },
      grid: { left: 46, right: 28, top: 44, bottom: 26 },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: flowRows.map((d) => String(d.y)),
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
        axisLabel: yearLabels(cFlow, flowRows.length, 74, false),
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

  observeOnce(cFlow.getDom(), renderFlowChart);

  return {
    resize: () => {
      cMacro.resize();
      cPair.resize();
      if (rows.length && compactPairs !== (cPair.getWidth() < 464)) renderPairChart();
      cFlow.resize();
    },
  };
}
