import {
  DARK_AXIS_LABEL,
  DARK_AXIS_LINE,
  DARK_SPLIT_LINE,
  FONT_MONO,
  FONT_SANS,
  THEME,
} from "../data/loader.js?v=20261216f";
import { chartMotion, chartTooltip } from "../utils/chartControls.js?v=20261216f";
import { bindPanelSwipe, motionPreference, observeOnce, onMotionChange } from "./scrollEngine.js?v=20261216f";
import { isPageHidden, observeRenderActivity } from "../utils/lifecycle.js?v=20261216f";

/**
 * Act 7: Extreme Terrain Engineering Profiles & Low-Carbon Comparison Lab
 * - Left: Interactive Canvas 2D Topographic Elevation + Bridge/Tunnel Radar Profile for 4 legendary corridors
 * - Right: ECharts 800 km Golden Radius Door-to-Door Travel Time & Per-Passenger Carbon Emissions benchmark
 */

const CORRIDOR_PROFILES = [
  {
    id: "xicheng",
    photo: {
      file: "qinling.jpg",
      place: "陕西 · 秦岭太白山",
      alt: "秦岭太白山的陡峭岩壁与层叠山脊",
      source: "https://commons.wikimedia.org/wiki/File:Mountain_Taibai_No.2.jpg",
    },
    name: "西成高铁 · 秦岭隧道群",
    code: "ENG-01 // QINLING TUNNEL CHAIN",
    length: "658 km",
    btRatio: "93.5%",
    extreme: "最高海拔 1,384 m",
    impact: "16h → 3h（−81.2%）",
    summary: "连续 135 km 穿越秦岭山脉，以 25‰ 大坡度隧道群贯通南北地理分界线，彻底打破「蜀道难」。",
    maxAlt: 2200,
    stations: [
      { f: 0.04, n: "西安北", alt: 400 },
      { f: 0.34, n: "秦岭隧道群", alt: 1384, peak: true },
      { f: 0.56, n: "汉中", alt: 520 },
      { f: 0.78, n: "广元", alt: 540 },
      { f: 0.96, n: "成都东", alt: 500 },
    ],
    // Normalized [frac, groundAlt, trackAlt, mode: "surface"|"tunnel"|"bridge"]
    profile: [
      [0.0, 410, 410, "surface"],
      [0.10, 560, 540, "bridge"],
      [0.18, 1280, 780, "tunnel"],
      [0.26, 1890, 1080, "tunnel"],
      [0.34, 2120, 1384, "tunnel"],
      [0.42, 1650, 1020, "tunnel"],
      [0.50, 980, 680, "tunnel"],
      [0.56, 520, 520, "bridge"],
      [0.64, 1140, 640, "tunnel"],
      [0.72, 1320, 610, "tunnel"],
      [0.78, 540, 540, "bridge"],
      [0.88, 690, 530, "bridge"],
      [1.0, 500, 500, "surface"],
    ],
  },
  {
    id: "guiguang",
    photo: {
      file: "guilin-karst.jpg",
      place: "广西桂林 · 漓江喀斯特峰林",
      alt: "晨雾中的漓江与密集的喀斯特峰林",
      source: "https://commons.wikimedia.org/wiki/File:Sunrise_at_Xianggong,_China.jpg",
    },
    name: "贵广高铁 · 西南喀斯特",
    code: "ENG-02 // KARST VIADUCT & TUNNELS",
    length: "857 km",
    btRatio: "83.0%",
    extreme: "238 隧道 · 510 桥梁",
    impact: "21h → 4h（−81.0%）",
    summary: "纵贯云贵高原至珠江三角洲，穿越世界罕见岩溶喀斯特地貌，桥隧交替如「空中地铁」。",
    maxAlt: 1800,
    stations: [
      { f: 0.04, n: "贵阳北", alt: 1120 },
      { f: 0.32, n: "都匀/榕江", alt: 680, peak: true },
      { f: 0.58, n: "桂林西", alt: 170 },
      { f: 0.80, n: "肇庆东", alt: 45 },
      { f: 0.96, n: "广州南", alt: 18 },
    ],
    profile: [
      [0.0, 1120, 1120, "bridge"],
      [0.10, 1480, 1020, "tunnel"],
      [0.20, 1360, 880, "tunnel"],
      [0.32, 620, 680, "bridge"],
      [0.42, 1150, 510, "tunnel"],
      [0.50, 860, 340, "tunnel"],
      [0.58, 170, 190, "bridge"],
      [0.68, 590, 140, "tunnel"],
      [0.78, 120, 90, "bridge"],
      [0.88, 65, 45, "bridge"],
      [1.0, 18, 18, "surface"],
    ],
  },
  {
    id: "lanxin",
    photo: {
      file: "xinjiang-wind.jpg",
      place: "新疆 · 兰新铁路沿线风电场",
      alt: "新疆风电场的开阔地面与成排风机",
      source: "https://commons.wikimedia.org/wiki/File:Wind_farm_xinjiang.jpg",
    },
    name: "兰新高铁 · 百里风区高原",
    code: "ENG-03 // QILIAN HIGHLAND & WIND ZONE",
    length: "1,776 km",
    btRatio: "防风墙 462 km",
    extreme: "最高海拔 3,607 m",
    impact: "亚欧大陆桥高速西延",
    summary: "翻越海拔 3,607 m 祁连山隧道并穿越百里风区与达坂城大风区，建成世界最长一次性建高铁。",
    maxAlt: 4400,
    stations: [
      { f: 0.04, n: "兰州西", alt: 1520 },
      { f: 0.24, n: "祁连山隧道", alt: 3607, peak: true },
      { f: 0.52, n: "嘉峪关南", alt: 1620 },
      { f: 0.76, n: "百里风区", alt: 780 },
      { f: 0.96, n: "乌鲁木齐", alt: 820 },
    ],
    profile: [
      [0.0, 1520, 1520, "surface"],
      [0.12, 2320, 2260, "bridge"],
      [0.24, 4280, 3607, "tunnel"],
      [0.34, 3180, 2650, "tunnel"],
      [0.44, 1950, 1880, "surface"],
      [0.54, 1620, 1620, "surface"],
      [0.66, 1180, 1160, "bridge"],
      [0.76, 820, 780, "bridge"],
      [0.86, 480, 520, "bridge"],
      [1.0, 820, 820, "surface"],
    ],
  },
  {
    id: "hada",
    photo: {
      file: "heilongjiang-snow.jpg",
      place: "黑龙江海林 · 东北高寒地区冬景",
      alt: "黑龙江海林积雪覆盖的林地与村落",
      source: "https://commons.wikimedia.org/wiki/File:Snow_scenery_of_Hailin_City,_Heilongjiang.jpg",
    },
    name: "哈大高铁 · 极寒冻土首创",
    code: "ENG-04 // ALPINE PERMAFROST LINE",
    length: "921 km",
    btRatio: "73.3%",
    extreme: "−40℃ ~ +40℃ 温差",
    impact: "世界首条高寒高速铁路",
    summary: "攻克松辽平原深季节性冻土路基冻胀与高寒接触网除冰难题，树立国际高寒高铁工程标杆。",
    maxAlt: 600,
    stations: [
      { f: 0.04, n: "哈尔滨西", alt: 145 },
      { f: 0.30, n: "长春西", alt: 225, peak: true },
      { f: 0.60, n: "沈阳北", alt: 55 },
      { f: 0.80, n: "营口东", alt: 22 },
      { f: 0.96, n: "大连北", alt: 38 },
    ],
    profile: [
      [0.0, 145, 165, "bridge"],
      [0.16, 190, 210, "bridge"],
      [0.30, 225, 240, "bridge"],
      [0.46, 150, 175, "bridge"],
      [0.60, 55, 75, "bridge"],
      [0.72, 130, 110, "tunnel"],
      [0.82, 22, 42, "bridge"],
      [0.92, 175, 95, "tunnel"],
      [1.0, 38, 38, "surface"],
    ],
  },
];

export function initEngineeringLab() {
  const canvas = document.getElementById("engProfileCanvas");
  const carbonEl = document.getElementById("cCarbonCompare");
  if (!canvas || !carbonEl) return null;

  const ctx = canvas.getContext("2d");
  let reducedMotion = motionPreference().matches;
  const tabBtns = [...document.querySelectorAll("[data-eng-id]")];
  const photoStack = document.getElementById("engLandscapeImages");
  const photoPlace = document.getElementById("engPhotoPlace");
  const photoSource = document.getElementById("engPhotoSource");
  const panel = document.getElementById("engProfile");
  const metrics = document.getElementById("engMetrics");
  const codeEl = document.getElementById("engCode");
  const summaryEl = document.getElementById("engSummary");
  const kpiLen = document.getElementById("engKpiLen");
  const kpiBt = document.getElementById("engKpiBt");
  const kpiExt = document.getElementById("engKpiExt");
  const kpiImp = document.getElementById("engKpiImp");

  let active = CORRIDOR_PROFILES[0];
  let w = 0;
  let h = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let scanT = 0.25;
  let hoverT = null;
  const plotLeft = 38;
  const plotRight = 12;
  let inView = false;
  let rafId = 0;
  let lastTs = performance.now();
  let photoRequest = 0;
  let copyAnimations = [];

  const photoById = new Map(CORRIDOR_PROFILES.map(({ id, photo }) => {
    const img = document.createElement("img");
    img.alt = photo.alt;
    img.loading = "lazy";
    img.decoding = "async";
    img.src = `./public/images/${photo.file}`;
    img.dataset.corridor = id;
    if (photoStack) photoStack.append(img);
    return [id, img];
  }));

  function resizeCanvas() {
    // Match the content box. Borders and the reveal transform must not scale
    // the rasterized labels a second time.
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    drawProfile();
  }

  function updateCopy() {
    hoverT = null;
    canvas.setAttribute("aria-label", `${active.name}高程剖面，${active.stations.map(st => `${st.n} ${st.alt} 米`).join("，")}`);
    for (const [id, photo] of photoById) {
      const selected = id === active.id;
      photo.classList.toggle("is-active", selected);
      photo.setAttribute("aria-hidden", String(!selected));
    }
    photoPlace.textContent = active.photo.place;
    photoSource.href = active.photo.source;
    photoSource.setAttribute("aria-label", `${active.photo.place}照片来源和授权`);
    if (codeEl) codeEl.textContent = active.code;
    if (summaryEl) summaryEl.textContent = active.summary;
    if (kpiLen) kpiLen.textContent = active.length;
    if (kpiBt) kpiBt.textContent = active.btRatio;
    if (kpiExt) kpiExt.textContent = active.extreme;
    if (kpiImp) kpiImp.textContent = active.impact;
  }

  function sampleTrack(f) {
    const pts = active.profile;
    for (let i = 0; i < pts.length - 1; i++) {
      if (f >= pts[i][0] && f <= pts[i + 1][0]) {
        const t = (f - pts[i][0]) / Math.max(0.0001, pts[i + 1][0] - pts[i][0]);
        return {
          ground: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t,
          track: pts[i][2] + (pts[i + 1][2] - pts[i][2]) * t,
          mode: pts[i + 1][3],
        };
      }
    }
    const last = pts[pts.length - 1];
    return { ground: last[1], track: last[2], mode: last[3] };
  }

  function drawProfile() {
    ctx.clearRect(0, 0, w, h);
    const stagger = w < 414;
    const padL = plotLeft;
    const padR = plotRight;
    const padT = 33;
    const padB = stagger ? 77 : 46;
    const plotW = Math.max(10, w - padL - padR);
    const plotH = Math.max(10, h - padT - padB);
    const maxAlt = active.maxAlt;

    const toX = (f) => padL + f * plotW;
    const toY = (alt) => padT + plotH - (alt / maxAlt) * plotH;

    // 1. Horizontal elevation ticks
    ctx.strokeStyle = "rgba(226, 240, 236, 0.06)";
    ctx.fillStyle = THEME.sub;
    ctx.font = `10px ${FONT_MONO}`;
    ctx.lineWidth = 1;
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const alt = Math.round((maxAlt / steps) * i);
      const y = toY(alt);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillText(`${alt}m`, 4, y + 3);
    }

    // 2. Mountain / Topographic Ground Silhouette
    const pts = active.profile;
    ctx.beginPath();
    ctx.moveTo(toX(pts[0][0]), padT + plotH);
    for (const p of pts) {
      ctx.lineTo(toX(p[0]), toY(p[1]));
    }
    ctx.lineTo(toX(pts[pts.length - 1][0]), padT + plotH);
    ctx.closePath();

    const terrainGrad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    terrainGrad.addColorStop(0, "rgba(32, 64, 70, 0.56)");
    terrainGrad.addColorStop(1, "rgba(4, 10, 12, 0.16)");
    ctx.fillStyle = terrainGrad;
    ctx.fill();

    // Ridge contour line
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = toX(pts[i][0]);
      const y = toY(pts[i][1]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "rgba(164, 214, 206, 0.34)";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // 3. Track Alignment Line (color-coded by Tunnel = Amber dashed / Bridge = Mint / Surface = Frost)
    ctx.lineCap = "round";
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mode = b[3];
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(toX(a[0]), toY(a[2]));
      ctx.lineTo(toX(b[0]), toY(b[2]));
      if (mode === "tunnel") {
        ctx.strokeStyle = "#F4AE60";
        ctx.lineWidth = 2.6;
        ctx.setLineDash([6, 4]);
      } else if (mode === "bridge") {
        ctx.strokeStyle = "#7AD8C5";
        ctx.lineWidth = 2.4;
      } else {
        ctx.strokeStyle = "#E6F2EF";
        ctx.lineWidth = 2.0;
      }
      ctx.stroke();
      ctx.restore();

      // Draw slender viaduct piers under elevated bridges
      if (mode === "bridge") {
        const piers = 4;
        ctx.strokeStyle = "rgba(122, 216, 197, 0.26)";
        ctx.lineWidth = 1;
        for (let k = 1; k < piers; k++) {
          const tf = a[0] + ((b[0] - a[0]) * k) / piers;
          const tAlt = a[2] + ((b[2] - a[2]) * k) / piers;
          const x = toX(tf);
          ctx.beginPath();
          ctx.moveTo(x, toY(tAlt));
          ctx.lineTo(x, padT + plotH);
          ctx.stroke();
        }
      }
    }

    // 4. Station & Landmark Pins
    const baseY = padT + plotH;
    for (const [index, st] of active.stations.entries()) {
      const x = toX(st.f);
      const y = toY(st.alt);
      const alignmentY = toY(sampleTrack(st.f).track);
      if (Math.abs(alignmentY - y) > 3) {
        ctx.beginPath();
        ctx.moveTo(x, alignmentY);
        ctx.lineTo(x, y);
        ctx.lineWidth = 1;
        ctx.strokeStyle = THEME.sub;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x, y, st.peak ? 4.2 : 3.0, 0, Math.PI * 2);
      ctx.fillStyle = st.peak ? "#F4AE60" : "#E6F2EF";
      ctx.fill();

      // Alternating rows keep all five names and elevations legible even on
      // the Lanzhou–Xinjiang route, where several labels are four characters.
      const labelY = baseY + 19 + (stagger && index % 2 ? 33 : 0);
      ctx.font = `500 11px ${FONT_SANS}`;
      const margin = Math.max(15, ctx.measureText(st.n).width / 2) + 4;
      const labelX = Math.min(w - margin, Math.max(margin, x));
      ctx.beginPath();
      ctx.moveTo(x, y + 6);
      ctx.lineTo(x, baseY + 4);
      ctx.lineTo(labelX, labelY - 12);
      ctx.strokeStyle = st.peak ? "rgba(244,174,96,.5)" : "rgba(152,171,167,.32)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillStyle = st.peak ? THEME.amberBright : THEME.frost;
      ctx.fillText(st.n, labelX, labelY);
      ctx.font = `10px ${FONT_MONO}`;
      ctx.fillStyle = THEME.sub;
      ctx.fillText(`${st.alt}m`, labelX, labelY + 14);
    }
    ctx.textAlign = "left";

    // 5. Animated Telemetry Train Cursor gliding along track
    const t = hoverT ?? scanT;
    const sample = sampleTrack(t);
    const cx = toX(t);
    const cy = toY(sample.track);

    ctx.strokeStyle = "rgba(244, 174, 96, 0.28)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, 22);
    ctx.lineTo(cx, padT + plotH);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#FFF4DE";
    ctx.fill();

    const modeLbl = sample.mode === "tunnel" ? "地下隧道" : sample.mode === "bridge" ? "高架桥梁" : "路基区段";
    ctx.font = `500 11px ${FONT_MONO}`;
    ctx.fillStyle = THEME.amberBright;
    const reading = `${Math.round(sample.track)} m · ${modeLbl}`;
    const half = ctx.measureText(reading).width / 2 + 6;
    ctx.textAlign = "center";
    ctx.fillText(reading, Math.min(w - half, Math.max(half, cx)), 16);
    ctx.textAlign = "left";
  }

  // Inspect a point without taking ownership of touch swipes or page scroll.
  function pointOnProfile(event) {
    return Math.max(0, Math.min(1, (event.offsetX - plotLeft) / Math.max(1, w - plotLeft - plotRight)));
  }
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    hoverT = pointOnProfile(event);
    scanT = hoverT;
    drawProfile();
  });
  canvas.addEventListener("pointerleave", () => { hoverT = null; });
  canvas.addEventListener("click", (event) => {
    if (!event.detail) return;
    scanT = pointOnProfile(event);
    drawProfile();
  });

  // Right ECharts: 800 km Golden Radius — Door-to-Door Hours & Per-Passenger CO2 (g/pkm)
  const carbonChart = window.echarts.init(carbonEl);
  // The chart now stretches with its card, so follow element size changes rather than window resizes only
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => carbonChart.resize()).observe(carbonEl);
  }
  function renderCarbon() {
    carbonChart.setOption({
      backgroundColor: "transparent",
      color: ["#7AD8C5", "#F4AE60"],
      textStyle: { fontFamily: FONT_SANS },
      ...chartMotion(540),
      animationDelay: (idx) => idx * 48,
      tooltip: {
        ...chartTooltip,
        trigger: "axis",
        axisPointer: { type: "shadow", shadowStyle: { color: "rgba(229,141,53,0.06)" } },
        formatter: (ps) => {
          if (!ps.length) return "";
          return `<b>${ps[0].axisValue}（800 km 基准）</b><br>` +
            ps.map(({ seriesIndex, value }) => seriesIndex === 0
              ? `门到门总耗时 <b style="color:${THEME.mint}">${value} 小时</b>`
              : `人均碳排放 <b style="color:${THEME.amberBright}">${value} g CO₂ / 人·km</b>`
            ).join("<br>");
        },
      },
      legend: {
        left: 0,
        top: 0,
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 16,
        textStyle: { color: THEME.sub, fontSize: 11 },
      },
      grid: { left: 30, right: 34, top: 64, bottom: 28 },
      xAxis: {
        type: "category",
        data: ["高速铁路", "民航客机", "公路自驾"],
        axisLine: DARK_AXIS_LINE,
        axisTick: { show: false },
        axisLabel: { color: THEME.ink, fontSize: 11.5 },
      },
      yAxis: [
        {
          type: "value",
          name: "小时",
          nameGap: 12,
          nameTextStyle: { color: THEME.muted, fontSize: 10, fontFamily: FONT_MONO },
          max: 10,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: DARK_AXIS_LABEL,
          splitLine: DARK_SPLIT_LINE,
        },
        {
          type: "value",
          name: "g/人km",
          nameGap: 12,
          nameTextStyle: { color: THEME.muted, fontSize: 10, fontFamily: FONT_MONO },
          max: 140,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: DARK_AXIS_LABEL,
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: "门到门耗时（h）",
          type: "bar",
          barWidth: "32%",
          barMaxWidth: 24,
          barGap: "28%",
          itemStyle: { color: THEME.mint, borderRadius: [3, 3, 0, 0] },
          data: [
            { value: 3.2, itemStyle: { color: THEME.mint } },
            { value: 4.1, itemStyle: { color: "rgba(122, 216, 197, 0.45)" } },
            { value: 8.5, itemStyle: { color: "rgba(122, 216, 197, 0.25)" } },
          ],
          label: { show: true, position: "top", formatter: "{c}h", color: THEME.frost, fontSize: 10.5, fontFamily: FONT_MONO },
        },
        {
          name: "碳排放（g CO₂/人km）",
          type: "bar",
          yAxisIndex: 1,
          barWidth: "32%",
          barMaxWidth: 24,
          itemStyle: { color: THEME.amberBright, borderRadius: [3, 3, 0, 0] },
          data: [
            { value: 18, itemStyle: { color: "rgba(244, 174, 96, 0.42)" } },
            { value: 115, itemStyle: { color: THEME.amberBright } },
            { value: 78, itemStyle: { color: "#C8773A" } },
          ],
          label: { show: true, position: "top", formatter: "{c}g", color: THEME.amberBright, fontSize: 10.5, fontFamily: FONT_MONO },
        },
      ],
    });
  }
  observeOnce(carbonEl, renderCarbon);

  bindPanelSwipe(panel, (direction) => {
    const current = tabBtns.findIndex((button) => button.dataset.engId === active.id);
    tabBtns[current + direction]?.click();
  });

  tabBtns.forEach((btn, index) => {
    btn.addEventListener("click", async () => {
      const next = CORRIDOR_PROFILES.find((c) => c.id === btn.dataset.engId);
      const request = ++photoRequest;
      if (!next || next === active) return;
      await photoById.get(next.id).decode().catch(() => {});
      if (request !== photoRequest) return;
      active = next;
      scanT = 0.08;
      tabBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle("active", on);
        b.setAttribute("aria-selected", String(on));
        b.tabIndex = on ? 0 : -1;
      });
      panel.setAttribute("aria-labelledby", btn.id);
      updateCopy();
      drawProfile();
      if (!reducedMotion) {
        copyAnimations.forEach((animation) => animation.cancel());
        copyAnimations = [summaryEl, metrics].map((el, order) => el.animate(
          [{ opacity: 0.48, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }],
          { delay: 70 + order * 65, duration: 280, easing: "ease-out", fill: "backwards" },
        ));
      }
    });

    btn.addEventListener("keydown", (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const last = tabBtns.length - 1;
      const twoRows = tabBtns[last].offsetTop > tabBtns[0].offsetTop;
      const target = {
        ArrowLeft: index === 0 ? last : index - 1,
        ArrowRight: index === last ? 0 : index + 1,
        ArrowUp: twoRows ? (index + 2) % 4 : undefined,
        ArrowDown: twoRows ? (index + 2) % 4 : undefined,
        Home: 0,
        End: last,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      tabBtns[target].focus();
      tabBtns[target].click();
    });
  });

  function tick(now) {
    if (!inView || isPageHidden()) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    if (!reducedMotion && hoverT === null) {
      scanT = (scanT + dt * 0.13) % 1;
      drawProfile();
    }
  }

  function syncScan(active) {
    inView = active;
    if (active && !reducedMotion && !rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    } else if ((!active || reducedMotion) && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }
  observeRenderActivity(canvas, syncScan, { threshold: 0.05 });
  onMotionChange((reduced) => {
    reducedMotion = reduced;
    if (reduced) copyAnimations.forEach((animation) => animation.cancel());
    syncScan(inView);
    drawProfile();
  });

  updateCopy();
  resizeCanvas();

  return {
    resize: () => {
      resizeCanvas();
      carbonChart.resize();
    },
  };
}
