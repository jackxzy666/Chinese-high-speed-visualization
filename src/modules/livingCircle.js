/**
 * Act 5B: Interactive Human-Scale Time Sandbox —
 * "07:00 出发 · 四小时中国生活圈实时推演"
 *
 * Reads exact 32×32 minimum travel hours from public/data/hsr-data.json.
 * Default origin: 郑州东站 (Zhengzhou, #1 nationwide with 15 capitals under 4 hours).
 * Users drag the 07:00 → 11:00 orbital clock or click Auto-Play to watch radial beams
 * expand across China and unlock each provincial capital at its exact arrival minute.
 */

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
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const originBtnsHost = document.getElementById("lcOriginSwitch");
  const slider = document.getElementById("lcTimeSlider");
  const playBtn = document.getElementById("btnLcPlay");
  const playIcon = document.getElementById("lcPlayIcon");
  const clockEl = document.getElementById("lcClockDisplay");
  const stationEl = document.getElementById("lcStationLabel");
  const reachedEl = document.getElementById("lcReachedCount");
  const maxDistEl = document.getElementById("lcMaxDist");
  const boardEl = document.getElementById("lcArrivalBoard");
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
  let elapsedHours = 2.6; // Default 09:36 showcasing immediate lively arrival state!
  let playing = false;
  let rafId = 0;
  let lastTs = 0;
  let w = 0;
  let h = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.round(rect.width));
    h = Math.max(1, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMap();
  }

  function project(lon, lat) {
    const cos35 = 0.81915;
    const scale = Math.min(w / 46, h / 34) * 0.96;
    const cx = w * 0.50;
    const cy = h * 0.53;
    return [
      cx + (lon - 109.5) * cos35 * scale,
      cy + (33.5 - lat) * scale,
    ];
  }

  let lastBoardKey = "";
  function updateReadouts() {
    if (clockEl) clockEl.textContent = fmtClock(elapsedHours);
    if (stationEl) stationEl.textContent = `${activeOrigin.station} 07:00 始发 · ${activeOrigin.tag}`;
    if (slider) slider.value = elapsedHours.toFixed(2);

    presetBtns.forEach((b) => {
      b.classList.toggle("active", Math.abs(Number(b.dataset.lcHour) - elapsedHours) < 0.08);
    });

    const arrived = activeData.dests.filter((d) => d.hours <= elapsedHours + 0.001);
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
    ctx.clearRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = "rgba(180, 218, 210, 0.045)";
    ctx.lineWidth = 1;
    for (let lon = 82; lon <= 134; lon += 6) {
      const a = project(lon, 18);
      const b = project(lon, 50);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
    for (let lat = 20; lat <= 50; lat += 6) {
      const a = project(80, lat);
      const b = project(134, lat);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }

    // MNR China Territory
    ctx.fillStyle = "rgba(12, 24, 28, 0.72)";
    ctx.strokeStyle = "rgba(154, 206, 198, 0.16)";
    ctx.lineWidth = 0.7;
    for (const r of rings) {
      if (r.length < 6) continue;
      ctx.beginPath();
      for (let i = 0; i < r.length; i++) {
        const pt = project(r[i][0], r[i][1]);
        if (i === 0) ctx.moveTo(pt[0], pt[1]);
        else ctx.lineTo(pt[0], pt[1]);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const origPt = project(activeData.originCoord[0], activeData.originCoord[1]);
    const pxPerDeg = Math.min(w / 46, h / 34) * 0.96;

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
    ctx.save();
    ctx.lineCap = "round";
    for (const d of activeData.dests) {
      const destPt = project(d.coord[0], d.coord[1]);
      const frac = Math.max(0, Math.min(1, elapsedHours / Math.max(0.1, d.hours)));
      const reached = frac >= 0.999;

      // Quadratic control point for subtle orbital arc
      const mx = (origPt[0] + destPt[0]) * 0.5;
      const my = (origPt[1] + destPt[1]) * 0.5 - Math.hypot(destPt[0] - origPt[0], destPt[1] - origPt[1]) * 0.12;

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
        const lx = Math.max(8, Math.min(w - 78, destPt[0] + ox));
        const ly = Math.max(14, Math.min(h - 8, destPt[1] + oy));
        ctx.font = '500 10px "Space Grotesk", "PingFang SC", sans-serif';
        ctx.fillStyle = "#EAF6F3";
        ctx.fillText(`${d.short} ${fmtClock(d.hours)}`, lx, ly);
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

  function stopPlay() {
    playing = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (playIcon) playIcon.textContent = "▶";
  }

  function playStep(ts) {
    if (!playing) return;
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    elapsedHours += dt * 0.62; // ~6.5 seconds for full 07:00 -> 11:00 run
    if (elapsedHours >= 4.0) {
      elapsedHours = 4.0;
      updateReadouts();
      drawMap();
      stopPlay();
      return;
    }
    updateReadouts();
    drawMap();
    rafId = requestAnimationFrame(playStep);
  }

  if (playBtn) {
    playBtn.addEventListener("click", () => {
      if (playing) {
        stopPlay();
        return;
      }
      if (elapsedHours >= 3.95) elapsedHours = 0;
      playing = true;
      lastTs = 0;
      if (playIcon) playIcon.textContent = "❚❚";
      rafId = requestAnimationFrame(playStep);
    });
  }

  if (slider) {
    slider.addEventListener("input", () => {
      stopPlay();
      elapsedHours = Number(slider.value);
      updateReadouts();
      drawMap();
    });
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      stopPlay();
      elapsedHours = Number(btn.dataset.lcHour);
      updateReadouts();
      drawMap();
    });
  });

  if (originBtnsHost) {
    originBtnsHost.querySelectorAll("[data-lc-origin]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = ORIGINS.find((o) => o.city === btn.dataset.lcOrigin);
        if (!next) return;
        stopPlay();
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

  if (reducedMotion) elapsedHours = 4.0;
  resize();
  updateReadouts();
  drawMap();

  return { resize };
}
