/**
 * Act 5B: 210vh Sticky Scrollytelling Human-Scale Time Sandbox —
 * "07:00 出发 · 四小时中国生活圈实时推演"
 *
 * Reads exact 32×32 minimum travel hours from public/data/hsr-data.json.
 * Default origin: 郑州东站 (Zhengzhou, #1 nationwide with 15 capitals under 4 hours).
 * Scrolling naturally sweeps the 07:00 → 11:00 orbital clock while preserving full manual
 * takeover (Auto-Play, Slider, 08:00–11:00 presets, and 6-Hub switching).
 */

import { adaptiveDamp, clamp } from "./scrollEngine.js?v=20261209d";
import { sonifier } from "./sonification.js?v=20261209d";
import { isPageHidden, onPageVisibilityChange } from "../utils/lifecycle.js?v=20261209d";

const ORIGINS = [
  { city: "郑州市", station: "郑州东站", tag: "中原枢纽 #1" },
  { city: "北京市", station: "北京南 / 西站", tag: "京津冀核心" },
  { city: "上海市", station: "上海虹桥站", tag: "长三角门户" },
  { city: "武汉市", station: "武汉站", tag: "九省通衢" },
  { city: "成都市", station: "成都东站", tag: "西南主枢纽" },
  { city: "广州市", station: "广州南站", tag: "大湾区核心" },
];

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

function fmtClock(elapsedHours) {
  const totalMins = Math.round(7 * 60 + elapsedHours * 60);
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
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const originBtnsHost = document.getElementById("lcOriginSwitch");
  const slider = document.getElementById("lcTimeSlider");
  const playBtn = document.getElementById("btnLcPlay");
  const playIcon = document.getElementById("lcPlayIcon");
  const resumeBtn = document.getElementById("btnLcResumeScroll");
  const clockEl = document.getElementById("lcClockDisplay");
  const stationEl = document.getElementById("lcStationLabel");
  const reachedEl = document.getElementById("lcReachedCount");
  const maxDistEl = document.getElementById("lcMaxDist");
  const boardEl = document.getElementById("lcArrivalBoard");
  const cueLabelEl = document.getElementById("lcCueLabel");
  const progressEl = document.getElementById("lcProgressFill");
  const presetBtns = [...section.querySelectorAll("[data-lc-hour]")];

  const rings = extractRings(chinaGeo);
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
            short: name.replace(/市$/, ""),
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

  // Render Origin Buttons
  if (originBtnsHost) {
    originBtnsHost.innerHTML = ORIGINS.map(
      (o, i) =>
        `<button type="button" class="pill ${i === 0 ? "active" : ""}" data-lc-origin="${o.city}">${o.station}</button>`
    ).join("");
  }

  let activeOrigin = ORIGINS[0];
  let activeData = getDestinations(activeOrigin.city);
  let scrollDriven = !reducedMotion;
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

  // Frame the whole territory (73.5°E–135°E, 18°N–53.5°N) centred in the panel so Xinjiang and Mohe are not clipped
  function mapScale() {
    if (w < 560) return Math.min(w / 54, h / 36) * 0.94;
    return Math.min(w / 46, h / 34) * 0.92;
  }

  function project(lon, lat) {
    const cos35 = 0.81915;
    const scale = mapScale();
    const cx = w * 0.50;
    const cy = h * 0.50;
    return [
      cx + (lon - 104.6) * cos35 * scale,
      cy + (35.8 - lat) * scale,
    ];
  }

  function renderBaseCache() {
    if (cacheW === w && cacheH === h) return;
    cacheW = w;
    cacheH = h;
    baseCache.width = Math.max(1, Math.floor(w * dpr));
    baseCache.height = Math.max(1, Math.floor(h * dpr));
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
    bctx.lineWidth = 0.7;
    for (const r of rings) {
      if (r.length < 6) continue;
      bctx.beginPath();
      for (let i = 0; i < r.length; i++) {
        const pt = project(r[i][0], r[i][1]);
        if (i === 0) bctx.moveTo(pt[0], pt[1]);
        else bctx.lineTo(pt[0], pt[1]);
      }
      bctx.closePath();
      bctx.fill();
      bctx.stroke();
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
    cacheW = 0;
    renderBaseCache();
    updateReadouts();
    drawMap();
  }

  let lastBoardKey = "";
  let lastArrivedCount = -1;
  function updateReadouts() {
    if (clockEl) clockEl.textContent = fmtClock(elapsedHours);
    if (stationEl) stationEl.textContent = `${activeOrigin.station} 07:00 始发 · ${activeOrigin.tag}`;
    if (slider && document.activeElement !== slider) slider.value = elapsedHours.toFixed(2);

    if (progressEl) {
      progressEl.style.transform = `scaleX(${clamp(elapsedHours / 4, 0, 1).toFixed(4)})`;
    }
    if (cueLabelEl) {
      if (playing) {
        cueLabelEl.textContent = `自动推演中 · ${fmtClock(elapsedHours)} / 11:00`;
      } else if (scrollDriven) {
        cueLabelEl.textContent =
          elapsedHours >= 3.85
            ? "11:00 四小时生活圈展开完毕 · 继续向下进入疆域 ↓"
            : `${fmtClock(elapsedHours)} / 11:00 · 向下滚动推进四小时生活圈 ↓`;
      } else {
        cueLabelEl.textContent = `手动推演模式 · ${fmtClock(elapsedHours)} / 11:00`;
      }
    }

    presetBtns.forEach((b) => {
      b.classList.toggle("active", Math.abs(Number(b.dataset.lcHour) - elapsedHours) < 0.08);
    });

    const arrived = activeData.dests.filter((d) => d.hours <= elapsedHours + 0.001);
    if (lastArrivedCount >= 0 && arrived.length > lastArrivedCount) {
      const newest = arrived[arrived.length - 1];
      sonifier.playArrivalChime(newest?.coord?.[0] ?? 113.6, arrived.length);
    }
    lastArrivedCount = arrived.length;
    const total4h = activeData.dests.length;
    if (reachedEl) reachedEl.textContent = `${arrived.length} / ${total4h} 城`;

    const farthest = arrived.reduce((m, d) => Math.max(m, d.distKm), 0);
    if (maxDistEl) maxDistEl.textContent = farthest ? `${farthest.toLocaleString("en-US")} km` : "0 km";

    const boardKey = `${activeOrigin.city}:${arrived.length}`;
    if (boardEl && boardKey !== lastBoardKey) {
      lastBoardKey = boardKey;
      boardEl.innerHTML = activeData.dests
        .map((d) => {
          const hit = d.hours <= elapsedHours + 0.001;
          return (
            `<div class="lc-chip ${hit ? "reached" : ""}">` +
            `<span class="mono lc-chip-t">${fmtClock(d.hours)}</span>` +
            `<span class="lc-chip-n">${d.short}</span>` +
            `<span class="mono lc-chip-h">${d.hours.toFixed(1)}h</span>` +
            `</div>`
          );
        })
        .join("");
    }
  }

  function drawMap() {
    if (!w || !h) return;
    renderBaseCache();
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(baseCache, 0, 0, w, h);

    const origPt = project(activeData.originCoord[0], activeData.originCoord[1]);
    const pxPerDeg = mapScale();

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
    const placedLabels = [];
    // Reserve origin label box so reached city labels never collide with origin station name
    const origLabelX = clamp(origPt[0] + 10, 8, Math.max(8, w - 82));
    const origLabelY = clamp(origPt[1] - 10, 14, Math.max(14, h - 10));
    placedLabels.push({ x0: origLabelX - 4, y0: origLabelY - 12, x1: origLabelX + 76, y1: origLabelY + 4 });
    // Reserve top-right mobile zone hint pill area on compact canvases
    if (compactMap) {
      placedLabels.push({ x0: Math.max(0, w - 210), y0: 0, x1: w, y1: 38 });
    }

    ctx.save();
    ctx.lineCap = "round";
    for (const d of activeData.dests) {
      const destPt = project(d.coord[0], d.coord[1]);
      const frac = clamp(elapsedHours / Math.max(0.1, d.hours), 0, 1);
      const reached = frac >= 0.999;

      // Quadratic control point for subtle orbital arc
      const mx = (origPt[0] + destPt[0]) * 0.5;
      const my =
        (origPt[1] + destPt[1]) * 0.5 -
        Math.hypot(destPt[0] - origPt[0], destPt[1] - origPt[1]) * 0.12;

      // Faint preview track
      ctx.strokeStyle = "rgba(226, 240, 236, 0.08)";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(origPt[0], origPt[1]);
      ctx.quadraticCurveTo(mx, my, destPt[0], destPt[1]);
      ctx.stroke();

      // Active beam up to frac
      if (frac > 0.01) {
        ctx.strokeStyle = reached ? "rgba(122, 216, 197, 0.85)" : "rgba(244, 174, 96, 0.88)";
        ctx.lineWidth = reached ? 1.55 : 1.9;
        ctx.beginPath();
        const steps = 16;
        for (let s = 0; s <= steps; s++) {
          const t = (s / steps) * frac;
          const inv = 1 - t;
          const x = inv * inv * origPt[0] + 2 * inv * t * mx + t * t * destPt[0];
          const y = inv * inv * origPt[1] + 2 * inv * t * my + t * t * destPt[1];
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Moving train pulse head while en route
        if (!reached) {
          const inv = 1 - frac;
          const hx = inv * inv * origPt[0] + 2 * inv * frac * mx + frac * frac * destPt[0];
          const hy = inv * inv * origPt[1] + 2 * inv * frac * my + frac * frac * destPt[1];
          ctx.beginPath();
          ctx.arc(hx, hy, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = "#FFF1D6";
          ctx.fill();
        }
      }

      // Destination city node
      ctx.beginPath();
      ctx.arc(destPt[0], destPt[1], reached ? 4.0 : 2.1, 0, Math.PI * 2);
      ctx.fillStyle = reached ? "#7AD8C5" : "rgba(160, 184, 180, 0.35)";
      ctx.fill();

      if (reached) {
        const [ox, oy] = LC_LABEL_OFFSET[d.short] || [7, 3];
        const text = compactMap ? d.short : `${d.short} ${fmtClock(d.hours)}`;
        ctx.font = compactMap
          ? '500 9.5px "Space Grotesk", "PingFang SC", sans-serif'
          : '500 10px "Space Grotesk", "PingFang SC", sans-serif';
        const tw = ctx.measureText(text).width;
        const lx = clamp(destPt[0] + ox, 8, Math.max(8, w - tw - 8));
        const ly = clamp(destPt[1] + oy, 14, Math.max(14, h - 8));
        const box = { x0: lx - 3, y0: ly - 10, x1: lx + tw + 3, y1: ly + 3 };
        const collides =
          compactMap &&
          placedLabels.some(
            (b) => !(box.x1 < b.x0 || box.x0 > b.x1 || box.y1 < b.y0 || box.y0 > b.y1)
          );
        if (!collides) {
          placedLabels.push(box);
          ctx.fillStyle = "#EAF6F3";
          ctx.fillText(text, lx, ly);
        }
      }
    }

    // Origin beacon
    ctx.beginPath();
    ctx.arc(origPt[0], origPt[1], 6.0, 0, Math.PI * 2);
    ctx.fillStyle = "#F4AE60";
    ctx.fill();
    ctx.font = '600 11.5px "Space Grotesk", "PingFang SC", sans-serif';
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(activeOrigin.station, origPt[0] + 9, origPt[1] - 8);
    ctx.restore();
  }

  function updateScroll() {
    if (reducedMotion || !sticky) return;
    const rect = section.getBoundingClientRect();
    const scrollable = Math.max(1, section.offsetHeight - sticky.offsetHeight);
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
    const p = clamp((navH - rect.top) / scrollable, 0, 1);
    if (scrollDriven) {
      targetHours = p * 4.0;
    }
  }

  function ensureLoop() {
    if (!rafId && !isPageHidden() && (inView || playing)) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  onPageVisibilityChange((hidden) => {
    if (hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else if (inView || playing) {
      ensureLoop();
    }
  });

  function stopPlay() {
    playing = false;
    if (playIcon) playIcon.textContent = "▶";
  }

  function releaseScrollControl() {
    scrollDriven = false;
    if (resumeBtn && !reducedMotion) {
      resumeBtn.hidden = false;
    }
  }

  function tick(now) {
    if (isPageHidden()) {
      rafId = 0;
      return;
    }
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
    if (playing || (inView && settling)) {
      rafId = requestAnimationFrame(tick);
    } else {
      elapsedHours = targetHours;
      updateReadouts();
      drawMap();
      rafId = 0;
    }
  }

  if (resumeBtn) {
    resumeBtn.addEventListener("click", () => {
      stopPlay();
      scrollDriven = true;
      resumeBtn.hidden = true;
      updateScroll();
      ensureLoop();
    });
  }

  if (playBtn) {
    playBtn.addEventListener("click", () => {
      releaseScrollControl();
      if (playing) {
        stopPlay();
        updateReadouts();
        return;
      }
      if (elapsedHours >= 3.95) {
        elapsedHours = 0;
        targetHours = 0;
      }
      playing = true;
      if (playIcon) playIcon.textContent = "❚❚";
      ensureLoop();
    });
  }

  if (slider) {
    slider.addEventListener("input", () => {
      releaseScrollControl();
      stopPlay();
      elapsedHours = Number(slider.value);
      targetHours = elapsedHours;
      updateReadouts();
      drawMap();
    });
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      releaseScrollControl();
      stopPlay();
      elapsedHours = Number(btn.dataset.lcHour);
      targetHours = elapsedHours;
      updateReadouts();
      drawMap();
    });
  });

  if (originBtnsHost) {
    originBtnsHost.querySelectorAll("[data-lc-origin]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = ORIGINS.find((o) => o.city === btn.dataset.lcOrigin);
        if (!next) return;
        if (playing) stopPlay();
        activeOrigin = next;
        activeData = getDestinations(next.city);
        lastBoardKey = "";
        originBtnsHost.querySelectorAll("[data-lc-origin]").forEach((b) =>
          b.classList.toggle("active", b === btn)
        );
        updateReadouts();
        drawMap();
      });
    });
  }

  window.addEventListener(
    "scroll",
    () => {
      updateScroll();
      if (inView && scrollDriven) ensureLoop();
    },
    { passive: true }
  );

  if (typeof IntersectionObserver !== "undefined") {
    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0].isIntersecting;
        if (inView) {
          updateScroll();
          ensureLoop();
        } else {
          if (!reducedMotion && !playing && !scrollDriven) {
            scrollDriven = true;
            if (resumeBtn) resumeBtn.hidden = true;
          }
          updateScroll();
          if (!playing) {
            elapsedHours = targetHours;
            updateReadouts();
            drawMap();
          }
        }
      },
      { threshold: 0.01 }
    );
    io.observe(section);
  }

  resize();
  updateScroll();
  if (scrollDriven) elapsedHours = targetHours;
  updateReadouts();
  drawMap();

  return {
    resize,
    focusOriginAndHour: (cityName, hour = 4.0, autoplay = false) => {
      const next = ORIGINS.find((o) => o.city === cityName);
      if (next) {
        activeOrigin = next;
        activeData = getDestinations(next.city);
        lastBoardKey = "";
        lastArrivedCount = 0;
        if (originBtnsHost) {
          originBtnsHost.querySelectorAll("[data-lc-origin]").forEach((b) =>
            b.classList.toggle("active", b.dataset.lcOrigin === next.city)
          );
        }
      }
      releaseScrollControl();
      stopPlay();
      if (autoplay) {
        elapsedHours = 0;
        targetHours = 0;
        playing = true;
        if (playIcon) playIcon.textContent = "❚❚";
        ensureLoop();
      } else {
        elapsedHours = clamp(hour, 0, 4);
        targetHours = elapsedHours;
        updateReadouts();
        drawMap();
      }
    },
    setVisionHour: (hour) => {
      releaseScrollControl();
      stopPlay();
      targetHours = clamp(Number(hour) || 0, 0, 4);
      ensureLoop();
    },
  };
}
