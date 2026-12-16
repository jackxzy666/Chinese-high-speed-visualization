import { FONT_MONO, FONT_SANS, shortCityName } from "../data/loader.js?v=20261216f";
import { motionPreference, onMotionChange, clamp, damp, easeOutExpo, lerp, smoothstep } from "./scrollEngine.js?v=20261216f";
import { sonifier } from "./sonification.js?v=20261216f";
import { escapeHtml } from "../utils/safeDom.js?v=20261216f";
import { getLang, t, displayCityName, onLanguageChange } from "../utils/i18n.js?v=20261216f";
import { isPageHidden, observeRenderActivity } from "../utils/lifecycle.js?v=20261216f";

const TAU = Math.PI * 2;
const FOCUS_ANGLE = (-28 * Math.PI) / 180; // Top-right golden reading angle
const INTRO_DUR = 1.35; // Seconds for full 5-stage orbital astrolabe unfolding
const CHORD_DUR = 0.52; // Seconds for hub-switch <=4h Bézier chord shoot-out
const INTRO_SPIN_RAD = (-58 * Math.PI) / 180;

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
  let reducedMotion = motionPreference().matches;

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
  const regionNames = {
    A: ["North & Northeast", "Nord et Nord-Est"],
    B: ["East Coast", "Littoral est"],
    C: ["Central Plains", "Plaine centrale"],
    D: ["South & Southwest", "Sud et Sud-Ouest"],
    E: ["Northwest", "Nord-Ouest"],
  };
  const regionName = (id, zh) => getLang() === "zh" ? zh : regionNames[id][getLang() === "en" ? 0 : 1];
  function translateWheel() {
    const tr = (zh, en, fr) => ({ zh, en, fr })[getLang()];
    canvas.setAttribute("aria-label", tr("全国 32 座省会高铁枢纽可旋转放射星轮图", "Radial chart of 32 hubs", "Diagramme radial des 32 pôles"));
    btnCCW.setAttribute("aria-label", tr("逆时针旋转", "Rotate anticlockwise", "Tourner à gauche"));
    btnCW.setAttribute("aria-label", tr("顺时针旋转", "Rotate clockwise", "Tourner à droite"));
    btnReset.setAttribute("aria-label", tr("定位当前枢纽", "Centre on selected hub", "Centrer sur le pôle choisi"));
    const labels = [
      tr("星轮同心轨道编码", "Ring key", "Légende des anneaux"),
      tr("外弧括号：五大地理板块分区", "Outer arcs · 5 regions", "Arcs extérieurs · 5 régions"),
      tr("中环长条：4h 可达省会数（c4）", "Long bars · hubs within 4 h", "Barres longues · pôles à 4 h ou moins"),
      tr("内环细条：高铁客运站数（st）", "Short bars · HSR stations", "Barres courtes · gares LGV"),
      tr("内芯弧弦：≤2h / 2–4h 可达连线", "Chords · ≤2 h / 2–4 h", "Cordes · ≤2 h / 2–4 h"),
    ];
    document.querySelectorAll(".wheel-ring-legend > div").forEach((line, i) => {
      line.lastChild.textContent = labels[i];
    });
  }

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
        rank: summary?.rank ?? null,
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

  let introStarted = reducedMotion;
  let introElapsed = reducedMotion ? INTRO_DUR : 0;
  let chordElapsed = reducedMotion ? CHORD_DUR : 0;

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

  function playIntro(forceReplay = false) {
    if (reducedMotion) {
      introStarted = true;
      introElapsed = INTRO_DUR;
      chordElapsed = CHORD_DUR;
      draw();
      return;
    }
    if (introStarted && !forceReplay) return;
    introStarted = true;
    introElapsed = 0;
    chordElapsed = 0;
    snapToIdx(activeIdx, true);
    sonifier.playWheelUnfold();
    ensureAnim();
  }

  function updateSidebar() {
    const sp = spokeByIdx.get(activeIdx);
    if (!sp) return;
    const zh = getLang() === "zh";
    if (cityNameEl) cityNameEl.textContent = zh ? sp.fullName : displayCityName(sp.fullName);
    const rank = sp.rank == null ? t("reach.noData") : `${t("reach.rank")} #${sp.rank} / ${index.rankCount}`;
    if (regionTagEl) regionTagEl.textContent = `${sp.regionId} // ${regionName(sp.regionId, sp.regionName)}${zh ? "板块" : ""} · ${rank}`;
    if (c4El) c4El.textContent = sp.rank == null ? "—" : `${sp.c4}${zh ? " 城" : ""}`;
    if (stEl) stEl.textContent = sp.st > 0 ? `${sp.st}${zh ? " 座" : ""}` : "—";
    if (yearEl) yearEl.textContent = sp.y0 ? String(sp.y0) : "—";
    if (avgEl) avgEl.textContent = sp.avgHours != null ? `${sp.avgHours.toFixed(1)}h` : "—";

    if (linksListEl) {
      linksListEl.innerHTML = sp.destinations.length
        ? sp.destinations
            .map((d) => {
              const dotColor = d.hours <= 2 ? "#E6F4F1" : "#7AD8C5";
              return (
                `<li data-wheel-idx="${d.idx}"><button type="button" class="dest-choice">` +
                `<span class="dest-city"><i class="dest-dot" style="background:${dotColor}"></i>${escapeHtml(displayCityName(d.name))}</span>` +
                `<span class="dest-time">${d.hours.toFixed(1)}h</span>` +
                `</button></li>`
              );
            })
            .join("")
        : `<li class="dest-empty">${t(sp.rank == null ? "reach.noData" : "reach.noNearby")}</li>`;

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
        li.addEventListener("focusin", () => { hoveredLinkIdx = destIdx; draw(); });
        li.addEventListener("focusout", () => { hoveredLinkIdx = null; draw(); });
        li.addEventListener("click", (event) => {
          hoveredLinkIdx = null;
          if (typeof onSelect === "function") onSelect(destIdx);
          else setOrigin(destIdx, true);
          if (event.detail === 0) linksListEl.querySelector("button")?.focus({ preventScroll: true });
        });
      });
    }
  }

  function draw() {
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const compact = Math.min(w, h) < 480;
    const S = Math.min(w, h) * 0.5;

    // Strict SCMP outer -> inner radial hierarchy (guaranteed zero bracket/label overlap)
    const rBracket = S * 0.895;
    const rNode = S * 0.835;
    const rNameOuter = S * 0.8;
    const rC4Outer = S * (compact ? 0.535 : 0.575);
    const rC4Inner = S * (compact ? 0.423 : 0.455);
    const rStOuter = S * (compact ? 0.41 : 0.44);
    const rStInner = S * 0.36;
    const rGaugeOuter = S * 0.35;
    const rGaugeInner = S * 0.32;
    const rChord = S * 0.312;
    const rCore = Math.max(22, S * (compact ? 0.13 : 0.115));
    let highlightPill = null;

    const focusSpoke = spokeByIdx.get(hoveredIdx ?? activeIdx) || spokeByIdx.get(activeIdx);
    const activeSpoke = spokeByIdx.get(activeIdx);
    const connectedMap = new Map(
      (focusSpoke?.destinations || []).map((d) => [d.idx, d.hours])
    );

    const rawIntro = reducedMotion
      ? 1
      : introStarted
      ? clamp(introElapsed / INTRO_DUR, 0, 1)
      : 0;
    const spinEase = easeOutExpo(smoothstep(0, 0.82, rawIntro));
    const renderAngle = currentAngle + INTRO_SPIN_RAD * (1 - spinEase);
    const ringSweep = rawIntro >= 0.999 ? 1 : easeOutExpo(smoothstep(0.0, 0.48, rawIntro));
    const coreScale = rawIntro >= 0.999 ? 1 : lerp(0.55, 1.0, easeOutExpo(smoothstep(0.0, 0.28, rawIntro)));
    const startSweepA = -Math.PI / 2;

    // 1. Subtle radial ambient rings (sweeping clockwise 0 -> 2π during Stage 1)
    ctx.save();
    if (ringSweep > 0.005) {
      const endSweepA = startSweepA + TAU * ringSweep;
      for (const [rad, alpha, dash] of [
        [rC4Outer, 0.09, []],
        [rStOuter, 0.06, [2, 4]],
        [rGaugeOuter, 0.14, []],
        [rGaugeInner, 0.12, []],
      ]) {
        ctx.beginPath();
        ctx.arc(cx, cy, rad, startSweepA, endSweepA);
        ctx.setLineDash(dash);
        ctx.strokeStyle = `rgba(226, 240, 236, ${alpha})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Shaded inner gauge ring band (SCMP inner rank band reference)
      ctx.beginPath();
      ctx.arc(cx, cy, (rGaugeOuter + rGaugeInner) * 0.5, startSweepA, endSweepA);
      ctx.strokeStyle = "rgba(122, 216, 197, 0.055)";
      ctx.lineWidth = rGaugeOuter - rGaugeInner;
      ctx.stroke();

      // 64 precision degree ticks on inner gauge ring
      ctx.strokeStyle = "rgba(226, 240, 236, 0.16)";
      ctx.lineWidth = 0.8;
      const tickCount = Math.ceil(64 * ringSweep);
      for (let i = 0; i < tickCount; i++) {
        const a = renderAngle + (i / 64) * TAU;
        const len = i % 8 === 0 ? 5.5 : 2.8;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * rGaugeInner, cy + Math.sin(a) * rGaugeInner);
        ctx.lineTo(cx + Math.cos(a) * (rGaugeInner + len), cy + Math.sin(a) * (rGaugeInner + len));
        ctx.stroke();
      }
    }

    // Center boot pulse ring during Stage 1 (0.00 -> 0.42)
    if (!reducedMotion && introStarted && rawIntro > 0.005 && rawIntro < 0.44) {
      const pPulse = clamp(rawIntro / 0.44, 0, 1);
      const pulseR = lerp(rCore, rGaugeOuter * 1.05, easeOutExpo(pPulse));
      ctx.beginPath();
      ctx.arc(cx, cy, pulseR, 0, TAU);
      ctx.strokeStyle = `rgba(244, 174, 96, ${((1 - pPulse) * 0.65).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();

    // 2. Outer Regional Bracket Arcs (A-E) sweeping sequentially during Stage 3 (0.34 -> 0.78)
    ctx.save();
    for (let grpIdx = 0; grpIdx < groupArcs.length; grpIdx++) {
      const grp = groupArcs[grpIdx];
      const grpP =
        rawIntro >= 0.999
          ? 1
          : easeOutExpo(clamp((rawIntro - (0.34 + grpIdx * 0.06)) / 0.26, 0, 1));
      if (grpP <= 0.005) continue;

      const a0 = grp.startA + renderAngle;
      const a1 = grp.endA + renderAngle;
      const aDrawEnd = lerp(a0, a1, grpP);
      const aMid = grp.midA + renderAngle;
      const isActiveGrp = focusSpoke?.regionId === grp.id;

      ctx.strokeStyle = grp.color;
      ctx.globalAlpha = (isActiveGrp ? 0.92 : 0.42) * grpP;
      ctx.lineWidth = isActiveGrp ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, rBracket, a0, aDrawEnd);
      ctx.stroke();

      // Bracket end ticks pointing inward
      const endTicks = grpP > 0.85 ? [a0, a1] : [a0];
      for (const aEnd of endTicks) {
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(aEnd) * rBracket, cy + Math.sin(aEnd) * rBracket);
        ctx.lineTo(cx + Math.cos(aEnd) * (rBracket - 5.5), cy + Math.sin(aEnd) * (rBracket - 5.5));
        ctx.stroke();
      }

      // Reserve the label's projected half-width along the spoke at every rotation.
      const dx = Math.cos(aMid), dy = Math.sin(aMid);
      ctx.globalAlpha = (isActiveGrp ? 1 : 0.72) * grpP;
      ctx.font = `600 ${compact ? 10 : 11}px ${FONT_MONO}`;
      ctx.fillStyle = grp.color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = `${grp.id} · ${regionName(grp.id, grp.name)}`;
      const halfWidth = ctx.measureText(label).width / 2;
      const radius = rBracket + 4 + Math.abs(dx) * halfWidth + Math.abs(dy) * 6;
      const fits = !compact && Math.abs(dx) * radius + halfWidth + 2 < cx &&
        Math.abs(dy) * radius + 8 < cy;
      const r = fits ? radius : rBracket + 9;
      ctx.fillText(fits ? label : grp.id, cx + dx * r, cy + dy * r);
    }
    ctx.restore();

    // 3. Inner Golden/Mint Bézier Connectivity Chords (<=4h shooting out during Stage 4 & hub switch)
    const introChordP = clamp((rawIntro - 0.52) / 0.46, 0, 1);
    const switchChordP = reducedMotion ? 1 : clamp(chordElapsed / CHORD_DUR, 0, 1);
    const chordMaster = rawIntro < 0.999 ? introChordP : switchChordP;

    if (focusSpoke && chordMaster > 0.005) {
      const aSrc = focusSpoke.baseAngle + renderAngle;
      const sx = cx + Math.cos(aSrc) * rChord;
      const sy = cy + Math.sin(aSrc) * rChord;
      const dests = focusSpoke.destinations;

      ctx.save();
      for (let dIdx = 0; dIdx < dests.length; dIdx++) {
        const dest = dests[dIdx];
        const target = spokeByIdx.get(dest.idx);
        if (!target) continue;

        const stagger = dests.length > 1 ? (dIdx / (dests.length - 1)) * 0.36 : 0;
        const frac =
          chordMaster >= 0.999
            ? 1
            : easeOutExpo(clamp((chordMaster - stagger) / (1 - stagger), 0, 1));
        if (frac <= 0.005) continue;

        const aDst = target.baseAngle + renderAngle;
        const dx = cx + Math.cos(aDst) * rChord;
        const dy = cy + Math.sin(aDst) * rChord;
        const isHot = hoveredLinkIdx === dest.idx;
        const isFast = dest.hours <= 2.0;

        // Pull control point softly toward center for graceful SCMP interior chord arcs
        const pull = 0.22;
        const cpx = cx + ((sx + dx) * 0.5 - cx) * pull;
        const cpy = cy + ((sy + dy) * 0.5 - cy) * pull;

        ctx.beginPath();
        if (frac >= 0.995) {
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(cpx, cpy, dx, dy);
        } else {
          const steps = 18;
          for (let s = 0; s <= steps; s++) {
            const t = (s / steps) * frac;
            const inv = 1 - t;
            const px = inv * inv * sx + 2 * inv * t * cpx + t * t * dx;
            const py = inv * inv * sy + 2 * inv * t * cpy + t * t * dy;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
        }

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

        // Moving leading spark while chord is shooting out
        if (frac < 0.995 && !reducedMotion) {
          const inv = 1 - frac;
          const hx = inv * inv * sx + 2 * inv * frac * cpx + frac * frac * dx;
          const hy = inv * inv * sy + 2 * inv * frac * cpy + frac * frac * dy;
          ctx.shadowBlur = 0;
          ctx.beginPath();
          ctx.arc(hx, hy, 2.2, 0, TAU);
          ctx.fillStyle = "#FFF2D8";
          ctx.fill();
        } else {
          // Destination anchor dot on chord ring upon arrival
          ctx.shadowBlur = 0;
          ctx.beginPath();
          ctx.arc(dx, dy, isHot ? 3.8 : 2.3, 0, TAU);
          ctx.fillStyle = isHot ? "#F4AE60" : isFast ? "#E6F4F1" : "#7AD8C5";
          ctx.fill();
        }

        if (isHot) {
          highlightPill = `${displayCityName(focusSpoke.fullName)} ↔ ${displayCityName(target.fullName)} · ${dest.hours.toFixed(1)}h`;
        }
      }

      // Source beacon dot on chord ring
      ctx.shadowBlur = 10;
      ctx.shadowColor = "rgba(244, 174, 96, 0.9)";
      ctx.beginPath();
      ctx.arc(sx, sy, 4.4 * Math.min(1, chordMaster * 2.5), 0, TAU);
      ctx.fillStyle = "#F4AE60";
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.restore();
    }

    // 4. Radial Spokes (32 Hubs: clockwise fan-unfold starting from active hub!)
    const activeOrderIdx = Math.max(0, spokes.findIndex((s) => s.idx === activeIdx));
    const nSpokes = Math.max(1, spokes.length);

    for (let sIdx = 0; sIdx < spokes.length; sIdx++) {
      const sp = spokes[sIdx];
      const cwRank = (sIdx - activeOrderIdx + nSpokes) % nSpokes;
      const spP =
        rawIntro >= 0.999
          ? 1
          : easeOutExpo(clamp((rawIntro - (0.10 + (cwRank / nSpokes) * 0.38)) / 0.24, 0, 1));
      if (spP <= 0.005) continue;

      const a = sp.baseAngle + renderAngle;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const isFocused = focusSpoke?.idx === sp.idx;
      const isSelected = activeIdx === sp.idx;
      const isConnected = connectedMap.has(sp.idx);
      const isHotLink = hoveredLinkIdx === sp.idx;

      const nodeR = ((compact ? 2.4 : 3.0) + (sp.st / maxSt) * (compact ? 2.6 : 3.6)) * spP;

      // Clean two-segment radial spoke hairline (leaves label ring unobstructed — zero strike-through!)
      ctx.save();
      ctx.globalAlpha = spP;
      ctx.strokeStyle = isFocused || isHotLink
        ? "rgba(244, 174, 96, 0.58)"
        : isConnected
        ? "rgba(122, 216, 197, 0.28)"
        : "rgba(226, 240, 236, 0.07)";
      ctx.lineWidth = isFocused || isHotLink ? 1.2 : 0.7;

      // Inner spoke segment (gauge -> c4 outer)
      const innerEndR = lerp(rGaugeOuter, rC4Outer, spP);
      ctx.beginPath();
      ctx.moveTo(cx + cosA * rGaugeOuter, cy + sinA * rGaugeOuter);
      ctx.lineTo(cx + cosA * innerEndR, cy + sinA * innerEndR);
      ctx.stroke();

      // Outer micro-tick connecting label outer edge cleanly to node emblem
      const tickStart = rNameOuter + 4;
      const tickEnd = Math.max(tickStart, rNode - nodeR - 2);
      if (tickEnd > tickStart + 1) {
        ctx.beginPath();
        ctx.moveTo(cx + cosA * tickStart, cy + sinA * tickStart);
        ctx.lineTo(cx + cosA * lerp(tickStart, tickEnd, spP), cy + sinA * lerp(tickStart, tickEnd, spP));
        ctx.stroke();
      }
      ctx.restore();

      // Ring 1: 4h Reachability Bar (c4) growing inward from rC4Outer
      const c4Len = (sp.c4 / maxC4) * (rC4Outer - rC4Inner) * spP;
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

      // Ring 2: Station Count Bar (st) growing inward from rStOuter
      const stLen = (sp.st / maxSt) * (rStOuter - rStInner) * spP;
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
      if (isSelected || isFocused || isHotLink) {
        ctx.beginPath();
        ctx.arc(nx, ny, nodeR + 3.5 * spP, 0, TAU);
        ctx.strokeStyle = `rgba(244, 174, 96, ${(0.72 * spP).toFixed(3)})`;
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
      ctx.globalAlpha = (isSelected || isFocused || isConnected || isHotLink ? 1 : 0.62) * spP;
      ctx.fill();
      ctx.globalAlpha = 1;

      // Right-side-up Rotating Radial City Label gliding smoothly into rNameOuter
      const flip = cosA < 0;
      const labelR = Math.min(rNameOuter, rNode - nodeR - (isFocused || isSelected || isHotLink ? 5.5 : 2.5))
        - (1 - spP) * 8;
      const tx = cx + cosA * labelR;
      const ty = cy + sinA * labelR;
      ctx.save();
      ctx.globalAlpha = spP;
      ctx.translate(tx, ty);
      ctx.rotate(flip ? a + Math.PI : a);
      ctx.textAlign = flip ? "left" : "right";
      ctx.textBaseline = "middle";
      const labelFont = compact ? 10.5 : 11;
      ctx.font = `${isSelected || isFocused ? "600" : "500"} ${labelFont}px ${FONT_SANS}`;
      ctx.fillStyle = isSelected || isFocused || isHotLink
        ? "#FFFFFF"
        : isConnected
        ? "#E6F2EF"
        : "rgba(178, 201, 196, 0.88)";
      const available = Math.max(20, labelR - rC4Outer - 5);
      const name = getLang() === "zh" ? sp.shortName : displayCityName(sp.fullName);
      const fullLabel = `${name} ${sp.rank == null ? "—" : sp.c4}`;
      const label = !compact && ctx.measureText(fullLabel).width <= available ? fullLabel : name;
      ctx.fillText(label, 0, 0, available);
      ctx.restore();
    }

    // 5. Center Subtle Astrolabe Medallion (compact & semi-transparent, scales in during Stage 1)
    if (activeSpoke) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(coreScale, coreScale);
      ctx.globalAlpha = rawIntro > 0.01 || reducedMotion ? Math.min(1, coreScale) : 0.65;
      ctx.beginPath();
      ctx.arc(0, 0, rCore, 0, TAU);
      ctx.fillStyle = "rgba(3, 6, 8, 0.80)";
      ctx.fill();
      ctx.strokeStyle = "rgba(229, 141, 53, 0.42)";
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `600 ${compact ? 10 : 12.5}px ${FONT_SANS}`;
      ctx.fillStyle = "#F2F7F5";
      ctx.fillText(displayCityName(activeSpoke.fullName), 0, -(compact ? 6 : 7.5), rCore * 1.75);

      ctx.font = `600 ${compact ? 8 : 9.5}px ${FONT_MONO}`;
      ctx.fillStyle = "#F4AE60";
      ctx.fillText(`4H · ${activeSpoke.rank == null ? "—" : activeSpoke.c4}`, 0, compact ? 6 : 7.5);
      ctx.restore();
    }

    // Place the comparison after the centre seal, which used to obscure the travel time.
    if (highlightPill) {
      ctx.save();
      ctx.font = `600 11px ${FONT_MONO}`;
      const width = Math.min(w - 20, ctx.measureText(highlightPill).width + 18);
      const y = cy - rCore - 18;
      ctx.fillStyle = "rgba(4, 8, 10, 0.96)";
      ctx.strokeStyle = "#F4AE60";
      ctx.lineWidth = 1;
      ctx.fillRect(cx - width / 2, y - 12, width, 24);
      ctx.strokeRect(cx - width / 2, y - 12, width, 24);
      ctx.fillStyle = "#FFF3D6";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(highlightPill, cx, y, width - 12);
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

    if (introStarted && introElapsed < INTRO_DUR) {
      introElapsed = Math.min(INTRO_DUR, introElapsed + dt);
    }
    if (chordElapsed < CHORD_DUR) {
      chordElapsed = Math.min(CHORD_DUR, chordElapsed + dt);
    }

    if (autoSpin && !isDragging && !reducedMotion) {
      targetAngle += dt * 0.14;
    }

    if (!reducedMotion) {
      currentAngle = damp(currentAngle, targetAngle, 9.0, dt);
    } else {
      currentAngle = targetAngle;
    }

    draw();

    const introDone = !introStarted || introElapsed >= INTRO_DUR;
    const chordDone = chordElapsed >= CHORD_DUR;
    const settled =
      !autoSpin &&
      !isDragging &&
      introDone &&
      chordDone &&
      Math.abs(targetAngle - currentAngle) < 0.0006;

    if (!renderActive || isPageHidden()) {
      rafId = 0;
      return;
    }

    if (settled) {
      currentAngle = targetAngle;
      draw();
      rafId = 0;
    } else {
      rafId = requestAnimationFrame(tick);
    }
  }

  let renderActive = true;
  observeRenderActivity(canvas, (active) => {
    renderActive = active;
    if (!active) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else if (autoSpin || (introStarted && introElapsed < INTRO_DUR) || chordElapsed < CHORD_DUR || Math.abs(targetAngle - currentAngle) >= 0.0006) {
      ensureAnim();
    }
  });

  function ensureAnim() {
    if (!rafId && renderActive && !isPageHidden()) {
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
    const changed = idx !== activeIdx;
    if (autoSpin) setAutoSpin(false);
    hoveredLinkIdx = null;
    activeIdx = idx;
    if (changed && linksListEl) linksListEl.scrollTop = 0;
    updateSidebar();
    if (changed && introStarted && !reducedMotion) {
      chordElapsed = 0;
      const sp = spokeByIdx.get(idx);
      sonifier.playHubLock(sp?.c4 ?? 8);
    }
    if (snap) snapToIdx(idx, false);
    else if (changed && introStarted && !reducedMotion) ensureAnim();
    else draw();
  }

  // Pointer Drag-to-Rotate & Click-to-Lock (scroll-safe on touchscreens!)
  canvas.style.touchAction = "pan-y";
  let wheelTouchPending = false;
  let wheelTouchId = -1;
  let wheelOriginX = 0;
  let wheelOriginY = 0;

  canvas.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || (e.button !== 0 && e.pointerType !== "touch")) return;
    if (introStarted && introElapsed < INTRO_DUR * 0.75) {
      introElapsed = INTRO_DUR * 0.75;
    } else if (!introStarted) {
      introStarted = true;
      introElapsed = INTRO_DUR;
      chordElapsed = CHORD_DUR;
    }
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    dragMoved = false;
    dragStartPointerAngle = Math.atan2(y - h * 0.5, x - w * 0.5);
    dragStartTargetAngle = targetAngle;
    if (e.pointerType === "touch") {
      wheelTouchPending = true;
      wheelTouchId = e.pointerId;
      wheelOriginX = e.clientX;
      wheelOriginY = e.clientY;
      isDragging = false;
      return;
    }
    isDragging = true;
    if (autoSpin) setAutoSpin(false);
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    canvas.style.cursor = "grabbing";
    ensureAnim();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!e.isPrimary) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (wheelTouchPending && e.pointerId === wheelTouchId) {
      const tdx = e.clientX - wheelOriginX;
      const tdy = e.clientY - wheelOriginY;
      if (Math.abs(tdy) > 8 && Math.abs(tdy) >= Math.abs(tdx) * 0.85) {
        wheelTouchPending = false;
        isDragging = false;
        return;
      }
      if (Math.abs(tdx) > 10 && Math.abs(tdx) > Math.abs(tdy) * 1.3) {
        wheelTouchPending = false;
        isDragging = true;
        dragMoved = true;
        if (autoSpin) setAutoSpin(false);
        dragStartPointerAngle = Math.atan2(y - h * 0.5, x - w * 0.5);
        dragStartTargetAngle = targetAngle;
        try { canvas.setPointerCapture(e.pointerId); } catch {}
        ensureAnim();
      } else {
        return;
      }
    }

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

    if (e.pointerType === "touch") return;
    const hit = hitTestSpoke(e.clientX, e.clientY);
    const nextHover = hit ? hit.idx : null;
    if (nextHover !== hoveredIdx) {
      hoveredIdx = nextHover;
      canvas.style.cursor = hit ? "pointer" : "grab";
      draw();
    }
  });

  function endWheelPointer(e) {
    if (!e.isPrimary) return;
    const wasTap = (wheelTouchPending || isDragging) && !dragMoved;
    wheelTouchPending = false;
    wheelTouchId = -1;
    if (isDragging) {
      isDragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {}
      canvas.style.cursor = hoveredIdx != null ? "pointer" : "grab";
    }
    if (wasTap && e.type === "pointerup") {
      const hit = hitTestSpoke(e.clientX, e.clientY);
      if (hit) {
        if (typeof onSelect === "function") onSelect(hit.idx);
        else setOrigin(hit.idx, true);
      }
    }
  }
  canvas.addEventListener("pointerup", endWheelPointer);
  canvas.addEventListener("pointercancel", endWheelPointer);

  canvas.addEventListener("pointerleave", () => {
    if (!isDragging && hoveredIdx != null) {
      hoveredIdx = null;
      draw();
    }
  });

  onMotionChange((reduced) => {
    reducedMotion = reduced;
    if (btnAuto) btnAuto.hidden = reduced;
    if (!reduced) return;
    setAutoSpin(false);
    currentAngle = targetAngle;
    playIntro();
  });

  const STEP_24 = (24 * Math.PI) / 180;
  btnCCW?.addEventListener("click", () => rotateBy(-STEP_24));
  btnCW?.addEventListener("click", () => rotateBy(STEP_24));
  if (btnAuto) {
    btnAuto.hidden = reducedMotion;
    btnAuto.addEventListener("click", () => setAutoSpin(!autoSpin));
  }
  btnReset?.addEventListener("click", () => {
    setAutoSpin(false);
    snapToIdx(activeIdx, false);
  });

  onLanguageChange(() => {
    translateWheel();
    setAutoSpin(autoSpin);
    updateSidebar();
    draw();
  });

  translateWheel();
  snapToIdx(activeIdx, true);
  updateSidebar();
  resize();

  function setAutoSpin(on) {
    autoSpin = Boolean(on) && !reducedMotion;
    if (btnAuto) {
      btnAuto.classList.toggle("active", autoSpin);
      btnAuto.setAttribute("aria-pressed", String(autoSpin));
      btnAuto.textContent = t(autoSpin ? "reach.pauseSpin" : "reach.autoSpin");
    }
    if (autoSpin) ensureAnim();
  }

  function rotateBy(deltaRad) {
    if (!Number.isFinite(deltaRad)) return;
    if (autoSpin) setAutoSpin(false);
    targetAngle += deltaRad;
    ensureAnim();
  }

  return {
    setOrigin,
    resize,
    playIntro,
    setAutoSpin,
    rotateBy,
  };
}
