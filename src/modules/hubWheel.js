import { FONT_MONO, FONT_SANS, shortCityName } from "../data/loader.js";
import { clamp, damp } from "./scrollEngine.js";

const TAU = Math.PI * 2;
const FOCUS_ANGLE = (-28 * Math.PI) / 180; // Top-right golden reading angle

const REGION_GROUPS = [
  {
    id: "A",
    name: "华北东北",
    color: "#7AD8C5",
    cities: ["北京市", "天津市", "石家庄市", "太原市", "呼和浩特市", "沈阳市", "长春市", "哈尔滨市"],
  },
  {
    id: "B",
    name: "华东沿海",
    color: "#A8E4D8",
    cities: ["上海市", "南京市", "杭州市", "合肥市", "福州市", "南昌市", "济南市"],
  },
  {
    id: "C",
    name: "华中中原",
    color: "#F4AE60",
    cities: ["郑州市", "武汉市", "长沙市"],
  },
  {
    id: "D",
    name: "华南西南",
    color: "#E58D35",
    cities: ["广州市", "香港特别行政区", "南宁市", "海口市", "成都市", "重庆市", "贵阳市", "昆明市", "拉萨市"],
  },
  {
    id: "E",
    name: "西北陆桥",
    color: "#9FBAC2",
    cities: ["西安市", "兰州市", "西宁市", "银川市", "乌鲁木齐市"],
  },
];

function compactHubName(fullName) {
  if (fullName === "香港特别行政区") return "香港";
  return shortCityName(fullName);
}

function shortestAngleDiff(from, to) {
  let d = ((to - from + Math.PI) % TAU) - Math.PI;
  if (d < -Math.PI) d += TAU;
  return d;
}

/**
 * Interactive Rotating 32-Hub Radial Star-Wheel (#cHubWheel)
 * Dark-OLED Orbital Systems translation of radial grouped dossier charts:
 * - Outer regional bracket arcs (A-E)
 * - Right-side-up rotating radial hub names
 * - Station-count scaled emblem dots
 * - Inward radial metric bars (4h reachability c4 + station count st + opening year)
 * - Inner precision gauge band + luminous <=4h Bézier connectivity chords
 */
export function createHubWheel(data, index, onSelect) {
  const canvas = document.getElementById("cHubWheel");
  if (!canvas) return null;

  const ctx = canvas.getContext("2d");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const btnCCW = document.getElementById("btnWheelCCW");
  const btnCW = document.getElementById("btnWheelCW");
  const btnAuto = document.getElementById("btnWheelAuto");
  const btnReset = document.getElementById("btnWheelReset");

  const cityNameEl = document.getElementById("wheelCityName");
  const regionTagEl = document.getElementById("wheelRegionTag");
  const c4El = document.getElementById("wheelC4");
  const stEl = document.getElementById("wheelStations");
  const yearEl = document.getElementById("wheelYear");
  const avgEl = document.getElementById("wheelAvg");
  const linksListEl = document.getElementById("wheelLinksList");

  const cityMetaByName = new Map((data.C || []).map((c) => [c.n, c]));
  const labelToIdx = new Map(index.labels.map((lbl, i) => [lbl, i]));

  // Build ordered 32 spokes with regional breathing gaps
  const GAP_RAD = (2.6 * Math.PI) / 180;
  const totalCities = REGION_GROUPS.reduce((sum, g) => sum + g.cities.length, 0);
  const usableArc = TAU - REGION_GROUPS.length * GAP_RAD;
  const stepRad = usableArc / Math.max(1, totalCities);

  const spokes = [];
  const spokeByIdx = new Map();
  const groupArcs = [];

  let cursor = -Math.PI / 2;
  for (const grp of REGION_GROUPS) {
    const startA = cursor;
    let firstValid = null;
    let lastValid = null;
    for (const fullName of grp.cities) {
      const mIdx = labelToIdx.get(fullName);
      if (mIdx == null) continue;
      const summary = index.summaries[mIdx];
      const meta = cityMetaByName.get(fullName);
      const angle = cursor + stepRad * 0.5;
      const item = {
        idx: mIdx,
        fullName,
        shortName: compactHubName(fullName),
        regionId: grp.id,
        regionName: grp.name,
        regionColor: grp.color,
        baseAngle: angle,
        c4: summary?.c4 ?? 0,
        c8: summary?.c8 ?? 0,
        avgHours: summary?.avgHours ?? null,
        rank: summary?.rank ?? 32,
        st: meta?.st ?? 0,
        y0: meta?.y0 ?? null,
        destinations: (summary?.destinations || []).filter((d) => d.hours <= 4.0),
      };
      spokes.push(item);
      spokeByIdx.set(mIdx, item);
      if (firstValid == null) firstValid = angle;
      lastValid = angle;
      cursor += stepRad;
    }
    groupArcs.push({
      ...grp,
      startA: (firstValid ?? startA) - stepRad * 0.38,
      endA: (lastValid ?? cursor) + stepRad * 0.38,
      midA: ((firstValid ?? startA) + (lastValid ?? cursor)) * 0.5,
    });
    cursor += GAP_RAD;
  }

  const maxC4 = Math.max(1, ...spokes.map((s) => s.c4));
  const maxSt = Math.max(1, ...spokes.map((s) => s.st));

  let w = 0;
  let h = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let activeIdx = labelToIdx.get("郑州市") ?? spokes[0]?.idx ?? 0;
  let hoveredIdx = null;
  let hoveredLinkIdx = null;

  let currentAngle = 0;
  let targetAngle = 0;
  let autoSpin = false;
  let isDragging = false;
  let dragMoved = false;
  let dragStartPointerAngle = 0;
  let dragStartTargetAngle = 0;
  let rafId = 0;
  let lastTs = performance.now();

  function snapToIdx(idx, immediate = false) {
    const sp = spokeByIdx.get(idx);
    if (!sp) return;
    const desired = FOCUS_ANGLE - sp.baseAngle;
    targetAngle = currentAngle + shortestAngleDiff(currentAngle, desired);
    if (immediate || reducedMotion) {
      currentAngle = targetAngle;
    }
    ensureAnim();
  }

  function updateSidebar() {
    const sp = spokeByIdx.get(activeIdx);
    if (!sp) return;
    if (cityNameEl) cityNameEl.textContent = sp.fullName;
    if (regionTagEl) regionTagEl.textContent = `${sp.regionId} // ${sp.regionName}板块 · 全国可达 #${sp.rank}`;
    if (c4El) c4El.textContent = `${sp.c4} 城`;
    if (stEl) stEl.textContent = sp.st > 0 ? `${sp.st} 座` : "—";
    if (yearEl) yearEl.textContent = sp.y0 ? String(sp.y0) : "—";
    if (avgEl) avgEl.textContent = sp.avgHours != null ? `${sp.avgHours.toFixed(1)}h` : "—";

    if (linksListEl) {
      linksListEl.innerHTML = sp.destinations.length
        ? sp.destinations
            .map((d) => {
              const dotColor = d.hours <= 2 ? "#E6F4F1" : "#7AD8C5";
              return (
                `<li data-wheel-idx="${d.idx}">` +
                `<span class="dest-city"><i class="dest-dot" style="background:${dotColor}"></i>${d.shortName}</span>` +
                `<span class="dest-time">${d.hours.toFixed(1)}h</span>` +
                `</li>`
              );
            })
            .join("")
        : `<li style="color:#5d726e;cursor:default">4 小时圈内暂无其他省会直达</li>`;

      linksListEl.querySelectorAll("li[data-wheel-idx]").forEach((li) => {
        const destIdx = Number(li.dataset.wheelIdx);
        li.addEventListener("pointerenter", () => {
          hoveredLinkIdx = destIdx;
          draw();
        });
        li.addEventListener("pointerleave", () => {
          hoveredLinkIdx = null;
          draw();
        });
        li.addEventListener("click", () => {
          hoveredLinkIdx = null;
          if (typeof onSelect === "function") onSelect(destIdx);
          else setOrigin(destIdx, true);
        });
      });
    }
  }

  function draw() {
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const compact = Math.min(w, h) < 440;
    const S = Math.min(w, h) * 0.5;

    // Strict SCMP outer -> inner radial hierarchy (guaranteed zero bracket/label overlap)
    const rRegionLabel = S * 0.95;
    const rBracket = S * 0.895;
    const rNode = S * 0.835;
    const rNameOuter = S * 0.795;
    const rC4Outer = S * 0.575;
    const rC4Inner = S * 0.455;
    const rStOuter = S * 0.44;
    const rStInner = S * 0.365;
    const rGaugeOuter = S * 0.35;
    const rGaugeInner = S * 0.32;
    const rChord = S * 0.312;
    const rCore = S * 0.115;

    const focusSpoke = spokeByIdx.get(hoveredIdx ?? activeIdx) || spokeByIdx.get(activeIdx);
    const activeSpoke = spokeByIdx.get(activeIdx);
    const connectedMap = new Map(
      (focusSpoke?.destinations || []).map((d) => [d.idx, d.hours])
    );

    // 1. Subtle radial ambient rings
    ctx.save();
    for (const [rad, alpha, dash] of [
      [rC4Outer, 0.09, []],
      [rStOuter, 0.06, [2, 4]],
      [rGaugeOuter, 0.14, []],
      [rGaugeInner, 0.12, []],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, TAU);
      ctx.setLineDash(dash);
      ctx.strokeStyle = `rgba(226, 240, 236, ${alpha})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Shaded inner gauge ring band (SCMP inner rank band reference)
    ctx.beginPath();
    ctx.arc(cx, cy, (rGaugeOuter + rGaugeInner) * 0.5, 0, TAU);
    ctx.strokeStyle = "rgba(122, 216, 197, 0.055)";
    ctx.lineWidth = rGaugeOuter - rGaugeInner;
    ctx.stroke();

    // 64 precision degree ticks on inner gauge ring
    ctx.strokeStyle = "rgba(226, 240, 236, 0.16)";
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 64; i++) {
      const a = currentAngle + (i / 64) * TAU;
      const len = i % 8 === 0 ? 5.5 : 2.8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rGaugeInner, cy + Math.sin(a) * rGaugeInner);
      ctx.lineTo(cx + Math.cos(a) * (rGaugeInner + len), cy + Math.sin(a) * (rGaugeInner + len));
      ctx.stroke();
    }
    ctx.restore();

    // 2. Outer Regional Bracket Arcs (A-E)
    ctx.save();
    for (const grp of groupArcs) {
      const a0 = grp.startA + currentAngle;
      const a1 = grp.endA + currentAngle;
      const aMid = grp.midA + currentAngle;
      const isActiveGrp = focusSpoke?.regionId === grp.id;

      ctx.strokeStyle = grp.color;
      ctx.globalAlpha = isActiveGrp ? 0.92 : 0.42;
      ctx.lineWidth = isActiveGrp ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, rBracket, a0, a1);
      ctx.stroke();

      // Bracket end ticks pointing inward
      for (const aEnd of [a0, a1]) {
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(aEnd) * rBracket, cy + Math.sin(aEnd) * rBracket);
        ctx.lineTo(cx + Math.cos(aEnd) * (rBracket - 5.5), cy + Math.sin(aEnd) * (rBracket - 5.5));
        ctx.stroke();
      }

      // Region badge centered cleanly on rRegionLabel
      const bx = cx + Math.cos(aMid) * rRegionLabel;
      const by = cy + Math.sin(aMid) * rRegionLabel;
      ctx.globalAlpha = isActiveGrp ? 1 : 0.72;
      ctx.font = `600 ${compact ? 8.5 : 10}px ${FONT_MONO}`;
      ctx.fillStyle = grp.color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(compact ? grp.id : `${grp.id} · ${grp.name}`, bx, by);
    }
    ctx.restore();

    // 3. Inner Golden/Mint Bézier Connectivity Chords (<=4h from focused hub)
    if (focusSpoke) {
      const aSrc = focusSpoke.baseAngle + currentAngle;
      const sx = cx + Math.cos(aSrc) * rChord;
      const sy = cy + Math.sin(aSrc) * rChord;

      ctx.save();
      let highlightPill = null;
      for (const dest of focusSpoke.destinations) {
        const target = spokeByIdx.get(dest.idx);
        if (!target) continue;
        const aDst = target.baseAngle + currentAngle;
        const dx = cx + Math.cos(aDst) * rChord;
        const dy = cy + Math.sin(aDst) * rChord;
        const isHot = hoveredLinkIdx === dest.idx;
        const isFast = dest.hours <= 2.0;

        // Pull control point softly toward center for graceful SCMP interior chord arcs
        const pull = 0.22;
        const cpx = cx + ((sx + dx) * 0.5 - cx) * pull;
        const cpy = cy + ((sy + dy) * 0.5 - cy) * pull;

        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(cpx, cpy, dx, dy);
        if (isHot) {
          ctx.strokeStyle = "#F4AE60";
          ctx.lineWidth = 2.6;
          ctx.shadowColor = "rgba(244, 174, 96, 0.85)";
          ctx.shadowBlur = 10;
        } else if (isFast) {
          ctx.strokeStyle = hoveredLinkIdx != null ? "rgba(230, 244, 241, 0.25)" : "rgba(230, 244, 241, 0.78)";
          ctx.lineWidth = 1.65;
          ctx.shadowBlur = 0;
        } else {
          ctx.strokeStyle = hoveredLinkIdx != null ? "rgba(122, 216, 197, 0.16)" : "rgba(122, 216, 197, 0.44)";
          ctx.lineWidth = 1.1;
          ctx.shadowBlur = 0;
        }
        ctx.stroke();

        // Destination anchor dot on chord ring
        ctx.beginPath();
        ctx.arc(dx, dy, isHot ? 3.8 : 2.3, 0, TAU);
        ctx.fillStyle = isHot ? "#F4AE60" : isFast ? "#E6F4F1" : "#7AD8C5";
        ctx.fill();

        if (isHot) {
          const mx = 0.25 * sx + 0.5 * cpx + 0.25 * dx;
          const my = 0.25 * sy + 0.5 * cpy + 0.25 * dy;
          highlightPill = {
            x: mx,
            y: my,
            text: `${focusSpoke.shortName} ↔ ${target.shortName} · ${dest.hours.toFixed(1)}h`,
          };
        }
      }

      // Source beacon dot on chord ring
      ctx.shadowBlur = 10;
      ctx.shadowColor = "rgba(244, 174, 96, 0.9)";
      ctx.beginPath();
      ctx.arc(sx, sy, 4.4, 0, TAU);
      ctx.fillStyle = "#F4AE60";
      ctx.fill();
      ctx.shadowBlur = 0;

      if (highlightPill) {
        ctx.font = `600 10.5px ${FONT_MONO}`;
        const tw = ctx.measureText(highlightPill.text).width + 14;
        const px = clamp(highlightPill.x - tw * 0.5, 10, w - tw - 10);
        const py = clamp(highlightPill.y - 11, 10, h - 28);
        ctx.fillStyle = "rgba(4, 8, 10, 0.94)";
        ctx.strokeStyle = "#F4AE60";
        ctx.lineWidth = 1;
        ctx.fillRect(px, py, tw, 22);
        ctx.strokeRect(px, py, tw, 22);
        ctx.fillStyle = "#FFF3D6";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(highlightPill.text, px + 7, py + 11);
      }
      ctx.restore();
    }

    // 4. Radial Spokes (32 Hubs: guideline + c4 bar + st bar + emblem + right-side-up name)
    for (const sp of spokes) {
      const a = sp.baseAngle + currentAngle;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const isFocused = focusSpoke?.idx === sp.idx;
      const isSelected = activeIdx === sp.idx;
      const isConnected = connectedMap.has(sp.idx);
      const isHotLink = hoveredLinkIdx === sp.idx;

      // Subtle radial spoke hairline
      ctx.beginPath();
      ctx.moveTo(cx + cosA * rGaugeOuter, cy + sinA * rGaugeOuter);
      ctx.lineTo(cx + cosA * rNode, cy + sinA * rNode);
      ctx.strokeStyle = isFocused || isHotLink
        ? "rgba(244, 174, 96, 0.55)"
        : isConnected
        ? "rgba(122, 216, 197, 0.28)"
        : "rgba(226, 240, 236, 0.06)";
      ctx.lineWidth = isFocused || isHotLink ? 1.2 : 0.7;
      ctx.stroke();

      // Ring 1: 4h Reachability Bar (c4) extending inward from rC4Outer
      const c4Len = (sp.c4 / maxC4) * (rC4Outer - rC4Inner);
      if (c4Len > 1) {
        ctx.beginPath();
        ctx.moveTo(cx + cosA * rC4Outer, cy + sinA * rC4Outer);
        ctx.lineTo(cx + cosA * (rC4Outer - c4Len), cy + sinA * (rC4Outer - c4Len));
        ctx.strokeStyle = isFocused || isSelected || isHotLink
          ? "#F4AE60"
          : isConnected
          ? "#7AD8C5"
          : "rgba(122, 216, 197, 0.42)";
        ctx.lineWidth = compact ? 3.2 : 4.4;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      // Ring 2: Station Count Bar (st) extending inward from rStOuter
      const stLen = (sp.st / maxSt) * (rStOuter - rStInner);
      if (stLen > 1) {
        ctx.beginPath();
        ctx.moveTo(cx + cosA * rStOuter, cy + sinA * rStOuter);
        ctx.lineTo(cx + cosA * (rStOuter - stLen), cy + sinA * (rStOuter - stLen));
        ctx.strokeStyle = isFocused || isSelected
          ? "#E6F2EF"
          : isConnected
          ? "rgba(230, 242, 239, 0.65)"
          : "rgba(155, 176, 172, 0.28)";
        ctx.lineWidth = compact ? 2.0 : 2.6;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      // Hub Emblem Node on rNode (radius scaled by station count)
      const nx = cx + cosA * rNode;
      const ny = cy + sinA * rNode;
      const nodeR = (compact ? 2.4 : 3.0) + (sp.st / maxSt) * (compact ? 2.6 : 3.6);
      if (isSelected || isFocused || isHotLink) {
        ctx.beginPath();
        ctx.arc(nx, ny, nodeR + 3.5, 0, TAU);
        ctx.strokeStyle = "rgba(244, 174, 96, 0.72)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(nx, ny, nodeR, 0, TAU);
      ctx.fillStyle = isSelected || isFocused || isHotLink
        ? "#F4AE60"
        : isConnected
        ? "#7AD8C5"
        : sp.regionColor;
      ctx.globalAlpha = isSelected || isFocused || isConnected || isHotLink ? 1 : 0.62;
      ctx.fill();
      ctx.globalAlpha = 1;

      // Right-side-up Rotating Radial City Label anchored at rNameOuter extending INWARD (never crosses bracket!)
      const flip = cosA < 0;
      const tx = cx + cosA * rNameOuter;
      const ty = cy + sinA * rNameOuter;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(flip ? a + Math.PI : a);
      ctx.textAlign = flip ? "left" : "right";
      ctx.textBaseline = "middle";
      const labelFont = compact ? 8.5 : 10.5;
      ctx.font = `${isSelected || isFocused ? "600" : "500"} ${labelFont}px ${FONT_SANS}`;
      ctx.fillStyle = isSelected || isFocused || isHotLink
        ? "#FFFFFF"
        : isConnected
        ? "#E6F2EF"
        : "rgba(155, 176, 172, 0.76)";
      const shortLbl = compact && sp.shortName.length > 3 ? sp.shortName.slice(0, 2) : sp.shortName;
      const labelText = compact ? shortLbl : `${shortLbl} ${sp.c4 > 0 ? sp.c4 : ""}`.trim();
      ctx.fillText(labelText, 0, 0);
      ctx.restore();
    }

    // 5. Center Subtle Astrolabe Medallion (compact & semi-transparent so interior chords remain clear)
    if (activeSpoke) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rCore, 0, TAU);
      ctx.fillStyle = "rgba(3, 6, 8, 0.80)";
      ctx.fill();
      ctx.strokeStyle = "rgba(229, 141, 53, 0.42)";
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `600 ${compact ? 10 : 12.5}px ${FONT_SANS}`;
      ctx.fillStyle = "#F2F7F5";
      ctx.fillText(activeSpoke.shortName, cx, cy - (compact ? 6 : 7.5));

      ctx.font = `600 ${compact ? 8 : 9.5}px ${FONT_MONO}`;
      ctx.fillStyle = "#F4AE60";
      ctx.fillText(`4H · ${activeSpoke.c4} 城`, cx, cy + (compact ? 6 : 7.5));
      ctx.restore();
    }
  }

  function hitTestSpoke(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const dist = Math.hypot(x - cx, y - cy);
    const S = Math.min(w, h) * 0.5;
    if (dist < S * 0.30 || dist > S * 0.92) return null;

    const pointerA = Math.atan2(y - cy, x - cx);
    let best = null;
    let bestDiff = stepRad * 0.65;
    for (const sp of spokes) {
      const diff = Math.abs(shortestAngleDiff(pointerA, sp.baseAngle + currentAngle));
      if (diff < bestDiff) {
        bestDiff = diff;
        best = sp;
      }
    }
    return best;
  }

  function tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (autoSpin && !isDragging && !reducedMotion) {
      targetAngle += dt * 0.14;
    }

    if (!reducedMotion) {
      currentAngle = damp(currentAngle, targetAngle, 9.0, dt);
    } else {
      currentAngle = targetAngle;
    }

    draw();

    const settled = !autoSpin && !isDragging && Math.abs(targetAngle - currentAngle) < 0.0006;
    if (settled) {
      currentAngle = targetAngle;
      draw();
      rafId = 0;
    } else {
      rafId = requestAnimationFrame(tick);
    }
  }

  function ensureAnim() {
    if (!rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    w = Math.round(rect.width);
    h = Math.round(rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function setOrigin(idx, snap = true) {
    if (!spokeByIdx.has(idx)) return;
    activeIdx = idx;
    updateSidebar();
    if (snap) snapToIdx(idx, false);
    else draw();
  }

  // Pointer Drag-to-Rotate & Click-to-Lock
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    isDragging = true;
    dragMoved = false;
    dragStartPointerAngle = Math.atan2(y - h * 0.5, x - w * 0.5);
    dragStartTargetAngle = targetAngle;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
    ensureAnim();
  });

  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (isDragging) {
      const a = Math.atan2(y - h * 0.5, x - w * 0.5);
      const delta = shortestAngleDiff(dragStartPointerAngle, a);
      if (Math.abs(delta) > 0.015) dragMoved = true;
      dragStartPointerAngle = a;
      dragStartTargetAngle += delta;
      targetAngle = dragStartTargetAngle;
      ensureAnim();
      return;
    }

    const hit = hitTestSpoke(e.clientX, e.clientY);
    const nextHover = hit ? hit.idx : null;
    if (nextHover !== hoveredIdx) {
      hoveredIdx = nextHover;
      canvas.style.cursor = hit ? "pointer" : "grab";
      draw();
    }
  });

  canvas.addEventListener("pointerup", (e) => {
    if (!isDragging) return;
    isDragging = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {}
    canvas.style.cursor = hoveredIdx != null ? "pointer" : "grab";
    if (!dragMoved) {
      const hit = hitTestSpoke(e.clientX, e.clientY);
      if (hit) {
        if (typeof onSelect === "function") onSelect(hit.idx);
        else setOrigin(hit.idx, true);
      }
    }
  });

  canvas.addEventListener("pointerleave", () => {
    if (!isDragging && hoveredIdx != null) {
      hoveredIdx = null;
      draw();
    }
  });

  const STEP_24 = (24 * Math.PI) / 180;
  if (btnCCW) {
    btnCCW.addEventListener("click", () => {
      targetAngle -= STEP_24;
      ensureAnim();
    });
  }
  if (btnCW) {
    btnCW.addEventListener("click", () => {
      targetAngle += STEP_24;
      ensureAnim();
    });
  }
  if (btnAuto) {
    btnAuto.addEventListener("click", () => {
      autoSpin = !autoSpin && !reducedMotion;
      btnAuto.classList.toggle("active", autoSpin);
      btnAuto.setAttribute("aria-pressed", String(autoSpin));
      btnAuto.textContent = autoSpin ? "暂停缓旋" : "自动缓旋";
      if (autoSpin) ensureAnim();
    });
  }
  if (btnReset) {
    btnReset.addEventListener("click", () => {
      snapToIdx(activeIdx, false);
    });
  }

  snapToIdx(activeIdx, true);
  updateSidebar();
  resize();

  return {
    setOrigin,
    resize,
  };
}
