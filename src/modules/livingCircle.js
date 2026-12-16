/** Four-hour travel simulation. The city matrix is a model, not a timetable. */
import { displayCityName, getLang, onLanguageChange, t } from "../utils/i18n.js?v=20261216f";
import { motionPreference, onMotionChange, adaptiveDamp, bindPanelSwipe, clamp, lerp, smoothstep } from "./scrollEngine.js?v=20261216f";
import { pickMapCity as pickArrival, traceRailCurve } from "./atlasGeometry.js?v=20261216f";
import { sonifier } from "./sonification.js?v=20261216f";
import { isPageHidden, onPageVisibilityChange } from "../utils/lifecycle.js?v=20261216f";

export { pickArrival };

const ORIGINS = [
  { city: "郑州市", station: "郑州东站", latin: "Zhengzhou East" },
  { city: "北京市", station: "北京南 / 西站", latin: "Beijing South / West" },
  { city: "上海市", station: "上海虹桥站", latin: "Shanghai Hongqiao" },
  { city: "武汉市", station: "武汉站", latin: "Wuhan" },
  { city: "成都市", station: "成都东站", latin: "Chengdu East" },
  { city: "广州市", station: "广州南站", latin: "Guangzhou South" },
];

function setText(el, value) {
  if (el && el.textContent !== value) el.textContent = value;
}

function press(el, active) {
  if (!el || el.getAttribute("aria-pressed") === String(active)) return;
  el.classList.toggle("active", active);
  el.setAttribute("aria-pressed", String(active));
}

// Non-overlapping label offsets for closely packed capitals
const LC_LABEL_OFFSET = {
  北京: [-62, -7],
  天津: [7, 5],
  石家庄: [7, -4],
  太原: [-66, -4],
  西安: [-62, 4],
  济南: [7, -4],
  合肥: [-64, 11],
  南京: [7, -6],
  上海: [7, 2],
  杭州: [7, 13],
  武汉: [-64, 7],
  长沙: [-62, 6],
  南昌: [7, 8],
  银川: [-62, 3],
  兰州: [-62, 4],
  重庆: [-62, 6],
  郑州: [8, -6],
  沈阳: [7, -4],
  长春: [7, -4],
  呼和浩特: [-76, -8],
  贵阳: [-62, 6],
  福州: [7, 6],
};

function extractRings(chinaGeo) {
  const out = [];
  if (!chinaGeo || !Array.isArray(chinaGeo.features)) return out;
  for (const f of chinaGeo.features) {
    const g = f.geometry;
    if (!g) continue;
    if (g.type === "Polygon") {
      for (const r of g.coordinates) out.push(r);
    } else if (g.type === "MultiPolygon") {
      for (const p of g.coordinates) {
        for (const r of p) out.push(r);
      }
    }
  }
  return out;
}

function arrivalMinute(hours) {
  return Math.round(hours * 60);
}

function fmtClock(elapsedHours) {
  const totalMins = 7 * 60 + arrivalMinute(elapsedHours);
  const hh = String(Math.floor(totalMins / 60)).padStart(2, "0");
  const mm = String(totalMins % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function haversineKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(s)));
}

export function initLivingCircle(data, chinaGeo) {
  const section = document.getElementById("livingCircle");
  const canvas = document.getElementById("livingCanvas");
  if (!section || !canvas) return null;

  const ctx = canvas.getContext("2d");
  const sticky = section.querySelector(".lc-sticky");
  let reducedMotion = motionPreference().matches;

  const originBtnsHost = document.getElementById("lcOriginSwitch");
  const slider = document.getElementById("lcTimeSlider");
  const playBtn = document.getElementById("btnLcPlay");
  const playIcon = document.getElementById("lcPlayIcon");
  const resumeBtn = document.getElementById("btnLcResumeScroll");
  const extentBtn = document.getElementById("btnLcExtent");
  const mapKey = section.querySelector(".lc-map-key");
  const clockEl = document.getElementById("lcClockDisplay");
  const stationEl = document.getElementById("lcStationLabel");
  const reachedEl = document.getElementById("lcReachedCount");
  const maxDistEl = document.getElementById("lcMaxDist");
  const boardEl = document.getElementById("lcArrivalBoard");
  const cueLabelEl = document.getElementById("lcCueLabel");
  const progressEl = document.getElementById("lcProgressFill");
  const presetBtns = [...section.querySelectorAll("[data-lc-hour]")];

  const coordMap = new Map((data.C || []).map((c) => [c.n, [c.x, c.yy]]));
  const labels = data.M?.labels || [];
  const matData = data.M?.data || [];

  // Pre-index destinations under 4h for any origin
  function getDestinations(cityName) {
    const idx = labels.indexOf(cityName);
    const originCoord = coordMap.get(cityName);
    if (idx < 0 || !originCoord) return { originCoord: [113.62, 34.75], dests: [] };
    const dests = [];
    for (const [i, j, h] of matData) {
      if (i === idx && j !== idx && h != null && h <= 4.0) {
        const name = labels[j];
        const coord = coordMap.get(name);
        if (coord) {
          dests.push({
            full: name,
            short: displayCityName(name, "zh"),
            coord,
            hours: Number(h),
            distKm: haversineKm(originCoord, coord),
          });
        }
      }
    }
    dests.sort((a, b) => a.hours - b.hours);
    return { originCoord, dests };
  }

  const arrivalFocus = document.getElementById("lcArrivalFocus");
  const consoleEl = section.querySelector(".lc-console");
  const originButtons = ORIGINS.map((origin) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pill";
    button.dataset.lcOrigin = origin.city;
    originBtnsHost?.append(button);
    return button;
  });
  let selected = null;
  let preview = null;
  let chips = [];
  let lastArrivedCount = -1;
  let activeOrigin = ORIGINS[0];
  let activeData = getDestinations(activeOrigin.city);
  let scrollDriven = !reducedMotion;
  let followOnResume = true;
  let targetHours = reducedMotion ? 4.0 : 0;
  let elapsedHours = targetHours;
  let playing = false;
  let inView = false;
  let rafId = 0;
  let lastTs = performance.now();
  let w = 0;
  let h = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  // Offscreen cache for static MNR China territory & lat/lon grid (60fps scroll sweep!)
  const baseCache = document.createElement("canvas");
  const bctx = baseCache.getContext("2d");
  let cacheW = 0;
  let cacheH = 0;

  // The opening view keeps national context. Selecting an arrival can frame the
  // four-hour region, while an explicit scale choice persists across city changes.
  let localView = false;
  let manualExtent = false;
  let centerLon = 104.6, centerLat = 35.8, scale = 1;
  const cos35 = 0.81915;
  const labelTargets = [];
  let nodes = [];
  let framing = null;
  let legendWidth = 0;
  // The national outline and province paths are invariant. Build them once
  // so zooms can move the map, labels and hit targets together.
  const paths = extractRings(chinaGeo).filter(r => r.length >= 6).map((ring) => {
    const path = new Path2D();
    for (const [i, [lon, lat]] of ring.entries()) {
      const x = (lon - 104.6) * cos35, y = 35.8 - lat;
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    path.closePath();
    return path;
  });

  function measureKey() {
    if (!mapKey) return;
    mapKey.hidden = h < 190;
    legendWidth = mapKey.offsetWidth;
  }

  function frameMap(animate = false) {
    const from = { centerLon, centerLat, scale };
    centerLon = 104.6;
    centerLat = 35.8;
    scale = Math.min(w / 52, h / 36) * 0.94;
    if (localView && activeData.dests.length) {
      const points = [activeData.originCoord, ...activeData.dests.map(d => d.coord)];
      const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
      const west = Math.min(...xs), east = Math.max(...xs);
      const south = Math.min(...ys), north = Math.max(...ys);
      centerLon = (west + east) / 2;
      centerLat = (south + north) / 2;
      scale = Math.min(w * 0.73 / Math.max(4, (east - west) * cos35), h * 0.62 / Math.max(4, north - south));
    }
    if (localView) centerLat += 0.04 * h / scale;
    framing = null;
    if (animate && inView && !reducedMotion) {
      framing = { start: performance.now(), from, to: { centerLon, centerLat, scale } };
      ({ centerLon, centerLat, scale } = from);
      ensureLoop();
    }
    cacheW = 0;
    extentBtn?.classList.toggle("is-local", localView);
    setText(extentBtn, t(localView ? "lc.fullMap" : "lc.zoom"));
  }

  function stepFraming(now) {
    if (!framing) return;
    const { from, to, start } = framing;
    const p = smoothstep(0, 340, now - start);
    scale = lerp(from.scale, to.scale, p);
    // Interpolate in screen space to keep both endpoints in view throughout.
    const u = p * to.scale / scale;
    centerLat = lerp(from.centerLat, to.centerLat, u);
    centerLon = lerp(from.centerLon, to.centerLon, u);
    cacheW = 0;
    if (p >= 1) framing = null;
  }

  function project(lon, lat) {
    return [
      w * 0.5 + (lon - centerLon) * cos35 * scale,
      h * 0.5 + (centerLat - lat) * scale,
    ];
  }

  function renderBaseCache() {
    if (cacheW === w && cacheH === h) return;
    cacheW = w;
    cacheH = h;
    if (baseCache.width !== canvas.width) baseCache.width = canvas.width;
    if (baseCache.height !== canvas.height) baseCache.height = canvas.height;
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bctx.clearRect(0, 0, w, h);

    // Subtle grid
    bctx.strokeStyle = "rgba(180, 218, 210, 0.045)";
    bctx.lineWidth = 1;
    for (let lon = 82; lon <= 134; lon += 6) {
      const a = project(lon, 18);
      const b = project(lon, 50);
      bctx.beginPath();
      bctx.moveTo(a[0], a[1]);
      bctx.lineTo(b[0], b[1]);
      bctx.stroke();
    }
    for (let lat = 20; lat <= 50; lat += 6) {
      const a = project(80, lat);
      const b = project(134, lat);
      bctx.beginPath();
      bctx.moveTo(a[0], a[1]);
      bctx.lineTo(b[0], b[1]);
      bctx.stroke();
    }

    // MNR China Territory
    bctx.fillStyle = "rgba(12, 24, 28, 0.72)";
    bctx.strokeStyle = "rgba(154, 206, 198, 0.16)";
    const [ox, oy] = project(104.6, 35.8);
    bctx.translate(ox, oy);
    bctx.scale(scale, scale);
    bctx.lineWidth = 0.7 / scale;
    for (const path of paths) {
      bctx.fill(path);
      bctx.stroke(path);
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.round(rect.width));
    h = Math.max(1, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    measureKey();
    frameMap();
    renderBaseCache();
    updateReadouts();
    drawMap();
  }

  function labelBoard() {
    for (const [i, origin] of ORIGINS.entries()) {
      const btn = originButtons[i];
      setText(btn, displayCityName(origin.city));
      btn.title = getLang() === "zh" ? origin.station : origin.latin;
      press(btn, origin === activeOrigin);
    }
    for (const [i, d] of activeData.dests.entries()) {
      const name = displayCityName(d.full);
      const chip = chips[i];
      const clock = fmtClock(d.hours);
      const minutes = Math.round(d.hours * 60);
      const duration = getLang() === "zh" ? `${minutes} 分钟` : `${minutes} min`;
      setText(chip.children[0], clock);
      setText(chip.children[1], name);
      setText(chip.children[2], getLang() === "zh" ? `${minutes}分` : duration);
      chip.setAttribute("aria-label", `${t("lc.pick")} · ${name} · ${clock} · ${duration}`);
      chip.title = `${name} · ${duration} · ${d.distKm} km`;
    }
    const station = getLang() === "zh" ? activeOrigin.station : displayCityName(activeOrigin.city);
    setText(stationEl, `${station} · ${t("lc.depart")}`);
  }

  // A stable button per destination keeps focus and scroll position as the clock advances.
  function buildBoard() {
    lastArrivedCount = -1;
    selected = preview = null;
    chips = activeData.dests.map((d) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "lc-chip";
      chip.dataset.lcDest = d.full;
      chip.innerHTML = '<span class="mono lc-chip-t"></span><span class="lc-chip-n"></span><span class="mono lc-chip-h"></span>';
      chip.addEventListener("click", () => seek(d.hours, d));
      chip.addEventListener("pointerenter", (event) => {
        if (event.pointerType === "mouse") showPreview(d);
      });
      chip.addEventListener("pointerleave", () => showPreview(null));
      chip.addEventListener("focus", () => {
        if (chip.matches(":focus-visible")) showPreview(d);
      });
      chip.addEventListener("blur", () => showPreview(null));
      return chip;
    });
    boardEl?.replaceChildren(...chips);
    if (boardEl) boardEl.scrollTop = 0;
    if (consoleEl) consoleEl.scrollTop = 0;
    labelBoard();
  }

  function showPreview(d) {
    if (preview === d) return;
    preview = d;
    drawMap();
  }

  function updateReadouts() {
    sticky.classList.toggle("is-manual", !scrollDriven);
    const clock = fmtClock(elapsedHours);
    setText(clockEl, clock);
    if (slider) {
      const value = elapsedHours.toFixed(2);
      if (Number(slider.value) !== Number(value)) slider.value = value;
      if (slider.getAttribute("aria-valuetext") !== clock) slider.setAttribute("aria-valuetext", clock);
    }
    if (playBtn) {
      const label = t(playing ? "lc.pause" : "lc.play");
      if (playBtn.getAttribute("aria-label") !== label) playBtn.setAttribute("aria-label", label);
      setText(playIcon, playing ? "❚❚" : "▶");
    }
    if (progressEl) progressEl.style.transform = `scaleX(${clamp(elapsedHours / 4, 0, 1).toFixed(4)})`;
    presetBtns.forEach((btn) => press(btn, fmtClock(Number(btn.dataset.lcHour)) === clock));

    const dests = activeData.dests;
    const count = dests.filter((d) => arrivalMinute(d.hours) <= arrivalMinute(elapsedHours)).length;
    if (inView && !isPageHidden() && lastArrivedCount >= 0 && count > lastArrivedCount) {
      sonifier.playArrivalChime(dests[count - 1].coord[0], count);
    }
    if (count !== lastArrivedCount) {
      lastArrivedCount = count;
      const farthest = dests.slice(0, count).reduce((m, d) => Math.max(m, d.distKm), 0);
      setText(reachedEl, `${count} / ${dests.length}`);
      setText(maxDistEl, `${farthest.toLocaleString("en-US")} km`);
      chips.forEach((chip, i) => chip.classList.toggle("reached", i < count));
    }
    chips.forEach((chip, i) => press(chip, dests[i] === selected));
    const next = dests[count];
    const info = selected
      ? `${displayCityName(selected.full)} · ${Math.round(selected.hours * 60)} ${getLang() === "zh" ? "分钟" : "min"}`
      : "";
    setText(arrivalFocus, info);
    setText(cueLabelEl, next ? `${t("lc.next")} · ${displayCityName(next.full)} ${fmtClock(next.hours)}` : t("lc.all"));
  }

  function drawMap() {
    if (!w || !h) return;
    renderBaseCache();
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(baseCache, 0, 0, w, h);

    const origPt = project(activeData.originCoord[0], activeData.originCoord[1]);
    const pxPerDeg = scale;
    labelTargets.length = 0;

    // Expanding isochrone shockwave ring (rough 2.55° per hour at ~280 km/h effective average)
    const waveR = Math.max(4, elapsedHours * 2.55 * pxPerDeg);
    ctx.save();
    const waveGrad = ctx.createRadialGradient(origPt[0], origPt[1], 0, origPt[0], origPt[1], waveR);
    waveGrad.addColorStop(0, "rgba(229, 141, 53, 0.10)");
    waveGrad.addColorStop(0.75, "rgba(122, 216, 197, 0.05)");
    waveGrad.addColorStop(1, "rgba(122, 216, 197, 0.22)");
    ctx.fillStyle = waveGrad;
    ctx.beginPath();
    ctx.arc(origPt[0], origPt[1], waveR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(122, 216, 197, 0.42)";
    ctx.setLineDash([4, 5]);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(origPt[0], origPt[1], waveR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Draw dynamic radial train beams from origin to all 4h capitals
    const compactMap = w < 460;
    const focus = preview || selected;
    const originText = displayCityName(activeOrigin.city);
    const labelFont = '600 11.5px "Space Grotesk", "PingFang SC", sans-serif';
    ctx.font = labelFont;
    const originWidth = ctx.measureText(originText).width;
    // A city name must never cover the tappable centre of another city.
    nodes = activeData.dests.map(d => ({ d, destPt: project(...d.coord) }));
    const placedLabels = nodes.map(({ destPt: [x, y] }) => ({ x0: x - 4, y0: y - 4, x1: x + 4, y1: y + 4 }));
    placedLabels.push({ x0: origPt[0] - 6, y0: origPt[1] - 6, x1: origPt[0] + 6, y1: origPt[1] + 6 });
    placedLabels.push({ x0: 0, y0: 0, x1: 115, y1: 47 });
    if (legendWidth) placedLabels.push({ x0: 0, y0: h - 36, x1: legendWidth + 14, y1: h });
    if (compactMap && scrollDriven) placedLabels.push({ x0: Math.max(0, w - 195), y0: 0, x1: w, y1: 35 });
    function freeLabel(x, y, width) {
      const box = { x0: x - 4, y0: y - 12, x1: x + width + 4, y1: y + 4 };
      if (box.x0 < 2 || box.x1 > w - 2 || box.y0 < 2 || box.y1 > h - 2) return null;
      return placedLabels.some(b => box.x1 >= b.x0 && box.x0 <= b.x1 && box.y1 >= b.y0 && box.y0 <= b.y1) ? null : box;
    }
    const [cx, cy] = origPt;
    const origins = [[cx + 12, cy - 10], [cx - originWidth - 12, cy - 10],
      [cx + 12, cy + 17], [cx - originWidth - 12, cy + 17],
      [cx - originWidth / 2, cy - 14], [cx - originWidth / 2, cy + 22]];
    const [origLabelX, origLabelY] = origins.find(([x, y]) => freeLabel(x, y, originWidth)) ||
      [clamp(cx + 10, 8, Math.max(8, w - originWidth - 8)), clamp(cy - 10, 14, Math.max(14, h - 10))];
    placedLabels.push({ x0: origLabelX - 4, y0: origLabelY - 12, x1: origLabelX + originWidth + 4, y1: origLabelY + 4 });
    const mapLabels = [];
    ctx.save();
    ctx.lineCap = "round";
    if (focus) nodes.sort((a, b) => Number(a.d === focus) - Number(b.d === focus));
    for (const { d, destPt } of nodes) {
      const focused = focus === d;
      ctx.globalAlpha = !focus || focused ? 1 : 0.38;
      const frac = clamp(elapsedHours / Math.max(0.1, d.hours), 0, 1);
      const reached = arrivalMinute(d.hours) <= arrivalMinute(elapsedHours);

      // Quadratic control point for subtle orbital arc
      const mx = (origPt[0] + destPt[0]) * 0.5;
      const my =
        (origPt[1] + destPt[1]) * 0.5 -
        Math.hypot(destPt[0] - origPt[0], destPt[1] - origPt[1]) * 0.12;

      // Faint preview track
      ctx.strokeStyle = focused ? "#F4AE60" : "rgba(226, 240, 236, 0.13)";
      ctx.lineWidth = focused ? 2.3 : 0.9;
      ctx.beginPath();
      ctx.moveTo(origPt[0], origPt[1]);
      ctx.quadraticCurveTo(mx, my, destPt[0], destPt[1]);
      ctx.stroke();

      // Active beam up to frac
      if (frac > 0.01) {
        ctx.strokeStyle = focused ? "#F4AE60" : reached ? "rgba(122, 216, 197, 0.85)" : "rgba(244, 174, 96, 0.88)";
        ctx.lineWidth = focused ? 2.4 : reached ? 1.55 : 1.9;
        const [hx, hy] = traceRailCurve(ctx, ...origPt, mx, my, ...destPt, reached ? 1 : frac);
        ctx.stroke();

        if (!reached) {
          ctx.beginPath();
          ctx.arc(hx, hy, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = "#FFF1D6";
          ctx.fill();
        }
      }

      // A single expanding ring marks the same minute the tally and list
      // change. Scrubbing back retracts it, with no autonomous timer.
      const minutesSince = (elapsedHours - d.hours) * 60;
      if (!reducedMotion && reached && minutesSince < 12 && (!focus || focused)) {
        const t = clamp(minutesSince / 12, 0, 1);
        const radius = (focused ? 9 : 5) + (compactMap ? 6 : 10) * (1 - (1 - t) ** 2);
        ctx.beginPath();
        ctx.arc(...destPt, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${focused ? "244,174,96" : "122,216,197"},${0.85 * (1 - t)})`;
        ctx.lineWidth = 1.4 - t * 0.6;
        ctx.stroke();
      }

      // Destination city node
      ctx.beginPath();
      ctx.arc(destPt[0], destPt[1], focused ? 5 : reached ? 4 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = focused ? "#F4AE60" : reached ? "#7AD8C5" : "rgba(160, 184, 180, 0.55)";
      ctx.fill();
      if (focused) {
        ctx.beginPath();
        ctx.arc(...destPt, 8.5, 0, Math.PI * 2);
        ctx.strokeStyle = "#F4AE60";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      if (localView || reached || focused) mapLabels.push({ d, focused, destPt });
    }

    // Hover changes the colour, never the label's geometry or hit area.
    // Only a committed selection can move a name to make room for the time.
    mapLabels.sort((a, b) => Number(b.d === selected) - Number(a.d === selected) ||
      a.d.hours - b.d.hours || a.d.full.localeCompare(b.d.full));
    for (const { d, focused, destPt: [x, y] } of mapLabels) {
      const [ox, oy] = LC_LABEL_OFFSET[d.short] || [7, 3];
      const name = displayCityName(d.full);
      const pinned = d === selected;
      const text = !pinned && compactMap ? name : `${name} ${fmtClock(d.hours)}`;
      ctx.font = pinned ? labelFont : '500 10.5px "Space Grotesk", "PingFang SC", sans-serif';
      const tw = ctx.measureText(text).width;
      const gap = pinned ? 14 : 9;
      const right = x + gap;
      const left = x - tw - gap;
      const preferred = ox < 0 ? left : right;
      const opposite = ox < 0 ? right : left;
      const candidates = [
        [preferred, y + oy], [opposite, y + oy],
        [x - tw / 2, y - gap - 2], [x - tw / 2, y + gap + 10],
        [preferred, y + 21], [preferred, y - 18], [opposite, y + 21], [opposite, y - 18],
      ];
      if (focused) candidates.push([8, h - 10], [w - tw - 8, h - 10]);
      for (const [lx, ly] of candidates) {
        const box = freeLabel(lx, ly, tw);
        if (!box) continue;
        placedLabels.push(box);
        labelTargets.push({ box, d });
        ctx.globalAlpha = focused || !focus && arrivalMinute(d.hours) <= arrivalMinute(elapsedHours) ? 1 : 0.58;
        ctx.fillStyle = focused ? "rgba(0,0,0,0.94)" : "rgba(0,0,0,0.68)";
        ctx.fillRect(box.x0, box.y0, tw + 8, 16);
        ctx.fillStyle = focused ? "#F4AE60" : "#EAF6F3";
        ctx.fillText(text, lx, ly);
        break;
      }
    }
    ctx.globalAlpha = 1;

    // Origin beacon
    ctx.beginPath();
    ctx.arc(origPt[0], origPt[1], 6.0, 0, Math.PI * 2);
    ctx.fillStyle = "#F4AE60";
    ctx.fill();
    ctx.font = labelFont;
    ctx.fillStyle = "rgba(0,0,0,0.82)";
    ctx.fillRect(origLabelX - 4, origLabelY - 12, originWidth + 8, 16);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(originText, origLabelX, origLabelY);
    ctx.restore();
  }

  function updateScroll() {
    if (reducedMotion || motionPreference().matches || !sticky) return;
    const rect = section.getBoundingClientRect();
    const scrollable = Math.max(1, section.offsetHeight - sticky.offsetHeight);
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
    const p = clamp((navH - rect.top) / scrollable, 0, 1);
    if (scrollDriven) {
      targetHours = p * 4.0;
    }
  }

  function ensureLoop() {
    if (!rafId && !isPageHidden() && inView) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function cancelLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  onPageVisibilityChange((hidden) => {
    if (hidden) cancelLoop();
    else ensureLoop();
  });

  function stopPlay() {
    if (!playing) return;
    playing = false;
    targetHours = elapsedHours;
    updateReadouts();
  }

  function releaseScrollControl() {
    followOnResume = false;
    scrollDriven = false;
    if (resumeBtn && !reducedMotion) resumeBtn.hidden = false;
  }

  function seek(hours, destination = null) {
    releaseScrollControl();
    playing = false;
    selected = destination;
    preview = null;
    if (destination && !localView && !manualExtent) {
      localView = true;
      frameMap(true);
    }
    targetHours = elapsedHours = clamp(hours, 0, 4);
    updateReadouts();
    drawMap();
  }

  function startPlay() {
    releaseScrollControl();
    selected = preview = null;
    if (elapsedHours >= 4) targetHours = elapsedHours = 0;
    playing = true;
    updateReadouts();
    ensureLoop();
  }

  function changeOrigin(next) {
    if (!next || activeOrigin === next) return;
    stopPlay();
    activeOrigin = next;
    activeData = getDestinations(next.city);
    frameMap();
    buildBoard();
    updateReadouts();
    drawMap();
  }

  function tick(now) {
    if (isPageHidden()) {
      rafId = 0;
      return;
    }
    stepFraming(now);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (playing) {
      elapsedHours += dt * 0.62; // ~6.5 seconds for full 07:00 -> 11:00 run
      if (elapsedHours >= 4.0) {
        elapsedHours = 4.0;
        targetHours = 4.0;
        stopPlay();
      } else {
        targetHours = elapsedHours;
      }
    } else if (scrollDriven && !reducedMotion) {
      elapsedHours = adaptiveDamp(elapsedHours, targetHours, 10, 28, dt, 1.6);
    } else {
      elapsedHours = targetHours;
    }

    updateReadouts();
    drawMap();

    const settling = Math.abs(targetHours - elapsedHours) > 0.002;
    if (playing || (inView && (settling || framing))) {
      rafId = requestAnimationFrame(tick);
    } else {
      elapsedHours = targetHours;
      updateReadouts();
      drawMap();
      rafId = 0;
    }
  }

  onMotionChange((reduced, frame) => {
    if (reduced) {
      // A lazily mounted chapter can already be in reduced mode on the first
      // change event. Only explicit timeline input may opt out of following.
      scrollDriven = false;
      stopPlay();
      if (followOnResume) targetHours = elapsedHours = (frame ?? 1) * 4;
    } else {
      scrollDriven = followOnResume;
    }
    reducedMotion = reduced;
    if (resumeBtn) resumeBtn.hidden = reduced || scrollDriven;
    updateScroll();
    resize();
    ensureLoop();
  }, section, () => targetHours / 4);

  resumeBtn?.addEventListener("click", () => {
    stopPlay();
    selected = preview = null;
    followOnResume = scrollDriven = true;
    resumeBtn.hidden = true;
    updateScroll();
    ensureLoop();
    slider?.focus({ preventScroll: true });
  });

  playBtn?.addEventListener("click", () => playing ? stopPlay() : startPlay());
  slider?.addEventListener("input", () => seek(Number(slider.value)));
  presetBtns.forEach((btn) => btn.addEventListener("click", () => seek(Number(btn.dataset.lcHour))));
  originButtons.forEach((btn, i) => btn.addEventListener("click", () => changeOrigin(ORIGINS[i])));

  extentBtn?.addEventListener("click", () => {
    localView = !localView;
    manualExtent = true;
    frameMap(true);
    drawMap();
  });

  function destinationAt(event) {
    const rect = canvas.getBoundingClientRect();
    const tx = (event.clientX - rect.left) * w / rect.width;
    const ty = (event.clientY - rect.top) * h / rect.height;
    return pickArrival(nodes, labelTargets, tx, ty, event.pointerType === "touch");
  }

  bindPanelSwipe(canvas, (direction) => {
    const hour = Math.round(elapsedHours * 60) / 60;
    const next = direction > 0 ? Math.floor(hour) + 1 : Math.ceil(hour) - 1;
    if (next >= 0 && next <= 4) seek(next);
  });

  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const d = destinationAt(event);
    canvas.style.cursor = d ? "pointer" : "";
    showPreview(d);
  }, { passive: true });
  canvas.addEventListener("pointerleave", () => showPreview(null));
  canvas.addEventListener("click", (event) => {
    const d = destinationAt(event);
    if (!d) return;
    seek(d.hours, d);
    revealDestination(d);
  });

  function revealDestination(d) {
    // Reveal the selection only within the board, never move the page.
    const chip = chips[activeData.dests.indexOf(d)];
    if (boardEl && boardEl.scrollHeight > boardEl.clientHeight) {
      boardEl.scrollTop += chip.getBoundingClientRect().top - boardEl.getBoundingClientRect().top -
        (boardEl.clientHeight - chip.offsetHeight) / 2;
    } else if (consoleEl && chip) {
      const bounds = consoleEl.getBoundingClientRect();
      const pos = chip.getBoundingClientRect();
      const clockBottom = consoleEl.firstElementChild.getBoundingClientRect().bottom;
      if (pos.bottom > bounds.bottom - 8) consoleEl.scrollTop += pos.bottom - bounds.bottom + 8;
      else if (pos.top < clockBottom + 6) consoleEl.scrollTop -= clockBottom + 6 - pos.top;
    }
  }

  onLanguageChange(() => {
    measureKey();
    setText(extentBtn, t(localView ? "lc.fullMap" : "lc.zoom"));
    labelBoard();
    updateReadouts();
    drawMap();
  });

  window.addEventListener(
    "scroll",
    () => {
      updateScroll();
      if (inView && scrollDriven) ensureLoop();
    },
    { passive: true }
  );

  if (typeof IntersectionObserver !== "undefined") {
    const io = new IntersectionObserver(() => {
      // The old and new stage heights may report opposite intersections
      // together. Check the final box before pausing the running clock.
      const rect = section.getBoundingClientRect();
      const wasVisible = inView;
      inView = rect.top < window.innerHeight && rect.bottom > 0;
      if (inView) {
        updateScroll();
        ensureLoop();
      } else if (wasVisible) {
        cancelLoop();
        stopPlay();
        preview = null;
        // Keep a deliberate time/city selection when the visitor returns.
        if (scrollDriven) {
          updateScroll();
          elapsedHours = targetHours;
          updateReadouts();
        }
      }
    });
    io.observe(section);
  } else {
    inView = true;
  }

  buildBoard();
  updateScroll();
  if (scrollDriven) elapsedHours = targetHours;
  resize();

  return {
    resize,
    stopPlay,
    resumePlay: () => {
      if (!playing && elapsedHours < 4) startPlay();
    },
    focusOriginAndHour: (cityName, hour = 4.0, autoplay = false, destination = null) => {
      changeOrigin(ORIGINS.find((o) => o.city === cityName));
      const d = activeData.dests.find((dest) => dest.full === destination);
      seek(autoplay ? 0 : d?.hours ?? hour, d || null);
      if (d) revealDestination(d);
      if (autoplay) startPlay();
    },
    setVisionHour: (hour) => {
      if (!inView) return;
      releaseScrollControl();
      stopPlay();
      selected = preview = null;
      targetHours = clamp(Number(hour) || 0, 0, 4);
      ensureLoop();
    },
  };
}
