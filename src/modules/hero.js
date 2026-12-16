import {
  ASIA_CONTEXT_POLYGONS,
  HERO_HUBS,
  HERO_MACRO_CORRIDORS,
} from "../data/corridors.js?v=20261216f";
import { motionPreference, onMotionChange, adaptiveDamp, clamp, damp, smoothstep } from "./scrollEngine.js?v=20261216f";
import { isPageHidden, onPageVisibilityChange } from "../utils/lifecycle.js?v=20261216f";

import { displayCityName, getLang, onLanguageChange } from "../utils/i18n.js?v=20261216f";

const DEG = Math.PI / 180;

const OUTER_RING_PHRASE =
  "京沪 1,318 KM · 京广 2,298 KM · 沪昆 2,252 KM · 兰新 1,776 KM · 沿江 2,100 KM · 八纵八横国家骨干路网 · ";
const INNER_RING_PHRASE =
  "CR400AF 复兴号 · 350 KM/H · 2024 年 48,000 KM · 284 座城市 · 郑州中原「米」字枢纽 · 四小时交通圈 · ";

const RING_PHRASES = {
  zh: [OUTER_RING_PHRASE, INNER_RING_PHRASE],
  en: ["BEIJING–SHANGHAI 1,318 KM · BEIJING–GUANGZHOU 2,298 KM · SHANGHAI–KUNMING 2,252 KM · ", "CR400AF · 350 KM/H · 48,000 KM IN 2024 · 284 CITIES · ZHENGZHOU · FOUR-HOUR NETWORK · "],
  fr: ["PÉKIN–SHANGHAI 1 318 KM · PÉKIN–CANTON 2 298 KM · SHANGHAI–KUNMING 2 252 KM · ", "CR400AF · 350 KM/H · 48 000 KM EN 2024 · 284 VILLES · ZHENGZHOU · QUATRE HEURES · "],
};

/**
 * Build proportionally spaced angular tokens around a full 2π circle
 * so CJK glyphs and ASCII digits have clean luxury aerospace tracking.
 */
function buildRingTokens(phrase, repeats = 3) {
  const full = phrase.repeat(repeats);
  const chars = Array.from(full);
  const weights = chars.map((ch) => {
    if (ch === " ") return 0.62;
    if (ch === "·") return 0.86;
    if (ch.charCodeAt(0) > 0x2e7f) return 1.56;
    return 0.92;
  });
  const totalW = weights.reduce((a, b) => a + b, 0);
  const tokens = [];
  let acc = 0;
  for (let i = 0; i < chars.length; i++) {
    const mid = acc + weights[i] * 0.5;
    if (chars[i] !== " ") {
      tokens.push({
        ch: chars[i],
        angle: (mid / totalW) * Math.PI * 2,
      });
    }
    acc += weights[i];
  }
  return tokens;
}

/**
 * Extract rings from MNR standard China GeoJSON once.
 */
function parseChinaGeo(chinaGeo) {
  const landRings = [];
  const dashRings = [];
  if (!chinaGeo || !Array.isArray(chinaGeo.features)) {
    return { landRings, dashRings };
  }
  for (const feat of chinaGeo.features) {
    const isDash = !feat.properties?.name;
    const target = isDash ? dashRings : landRings;
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === "Polygon") {
      for (const ring of geom.coordinates) target.push(ring);
    } else if (geom.type === "MultiPolygon") {
      for (const poly of geom.coordinates) {
        for (const ring of poly) target.push(ring);
      }
    }
  }
  return { landRings, dashRings };
}

function subdivideCorridor(pts, maxStepDeg = 1.4) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(dist / maxStepDeg));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    }
  }
  if (pts.length) out.push(pts[pts.length - 1]);
  return out;
}

/**
 * Compute 3D point on a tilted orbital ring around the sphere center.
 * theta in (0, π) has z0 > 0 (front half); decreasing theta moves LEFT → RIGHT.
 */
function ringPoint3D(theta, r, pitchRad, rollRad) {
  const x0 = r * Math.cos(theta);
  const z0 = r * Math.sin(theta);
  const y1 = -z0 * Math.sin(pitchRad);
  const z1 = z0 * Math.cos(pitchRad);
  const cosR = Math.cos(rollRad);
  const sinR = Math.sin(rollRad);
  const x2 = x0 * cosR - y1 * sinR;
  const y2 = x0 * sinR + y1 * cosR;
  return [x2, y2, z1];
}

/**
 * Act 1: Monumental Rising-Horizon 3D Orthographic Earth Globe centered on China
 * with 6 Sparse Iconic HSR Spines & Left-to-Right Twin Counter-Rotating 3D Orbital Rings.
 */
export function initHero(data, chinaGeo) {
  const canvas = document.getElementById("heroCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  let reducedMotion = motionPreference().matches;

  const { landRings, dashRings } = parseChinaGeo(chinaGeo);
  const macroSpines = HERO_MACRO_CORRIDORS.map((c) => ({
    ...c,
    dense: subdivideCorridor(c.pts, 1.35),
  }));
  const smoothContextPolys = ASIA_CONTEXT_POLYGONS.map((poly) =>
    subdivideCorridor(poly, 3.0)
  );

  // Luminous light packets gliding smoothly along Tier 1 & Tier 2 national spines
  const activePacketSpines = macroSpines.filter((c) => c.level <= 2);
  const packets = Array.from({ length: 14 }, (_, i) => {
    const corridor = activePacketSpines[i % activePacketSpines.length];
    return {
      corridor,
      t: (i * 0.37) % 1,
      speed: 0.0014 + (i % 4) * 0.00032,
      dir: i % 2 === 0 ? 1 : -1,
      amber: corridor.level === 1,
    };
  });

  // Twin counter-rotating 3D orbital text rings framing China ABOVE & BELOW without crossing it
  const orbitalRings = [
    {
      tokens: [],
      radiusScale: 1.15,
      pitch: 33 * DEG, // Front arc arches gracefully ABOVE Northern China
      roll: -5.2 * DEG,
      phase: 2.1,
      speed: 0.00072, // Drifts right→left like an orbital ticker while reading cleanly LEFT→RIGHT
      color: [176, 236, 224],
      trackColor: "rgba(122, 216, 197, 0.22)",
      fontSize: 11.2,
    },
    {
      tokens: [],
      radiusScale: 1.10,
      pitch: -11.5 * DEG, // Front arc sweeps cleanly BELOW Southern China
      roll: 4.8 * DEG,
      phase: 0.7,
      speed: -0.00088, // Counter-rotating opposing flow (双线对开)
      color: [244, 174, 96],
      trackColor: "rgba(229, 141, 53, 0.22)",
      fontSize: 10.6,
    },
  ];

  // Center China prominently across the upper-center dome of the giant rising planet
  const BASE_LON = 104.6;
  const BASE_LAT = 22.0;
  let curLon = BASE_LON;
  let curLat = BASE_LAT;
  let tgtLon = BASE_LON;
  let tgtLat = BASE_LAT;
  let heroScrollP = 0;
  let heroScrollCurrent = 0;
  let lastMonumentP = -1;
  let footerTravel = 0;
  let pulsePhase = 0;

  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let cx = 0;
  let cy = 0;
  let radius = 480;
  let zoomRange = 0.36;
  let lift = 0;
  let rafId = null;
  let lastTs = performance.now();
  let visible = true;

  const heroSection = document.getElementById("hero");
  const heroSticky = heroSection?.querySelector(".hero-sticky");
  const heroMonument = heroSection?.querySelector(".hero-monument");
  const heroFooter = heroSection?.querySelector(".hero-footer");

  function updateHeroScroll() {
    if (reducedMotion || !heroSection || !heroSticky) {
      heroScrollP = 0;
      return;
    }
    const rect = heroSection.getBoundingClientRect();
    const scrollable = Math.max(1, heroSection.offsetHeight - heroSticky.offsetHeight);
    heroScrollP = Math.max(0, Math.min(1, -rect.top / scrollable));
  }
  window.addEventListener("scroll", () => {
    if (visible && !reducedMotion) updateHeroScroll();
  }, { passive: true });

  // Offscreen cache for static monumental Earth sphere + China + 6 sparse macro spines
  const globeCache = document.createElement("canvas");
  const gctx = globeCache.getContext("2d");
  const hubLabels = [];
  let cachedLon = NaN;
  let cachedLat = NaN;
  let cachedW = 0;
  let cachedH = 0;

  function projectSphere(lonDeg, latDeg, lon0Deg, lat0Deg) {
    const lon = lonDeg * DEG;
    const lat = latDeg * DEG;
    const lon0 = lon0Deg * DEG;
    const lat0 = lat0Deg * DEG;
    const dLon = lon - lon0;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);
    const cosLat0 = Math.cos(lat0);
    const sinLat0 = Math.sin(lat0);
    const cosDLon = Math.cos(dLon);

    const z = sinLat0 * sinLat + cosLat0 * cosLat * cosDLon;
    const x = cx + radius * cosLat * Math.sin(dLon);
    const y = cy - radius * (cosLat0 * sinLat - sinLat0 * cosLat * cosDLon);
    return [x, y, z];
  }

  function traceSphereRing(targetCtx, ring, lon0, lat0, closePath = true) {
    let drawing = false;
    let firstVisible = null;
    for (let i = 0; i < ring.length; i++) {
      const [lon, lat] = ring[i];
      const [x, y, z] = projectSphere(lon, lat, lon0, lat0);
      if (z >= -0.02) {
        if (!drawing) {
          targetCtx.moveTo(x, y);
          firstVisible = [x, y];
          drawing = true;
        } else {
          targetCtx.lineTo(x, y);
        }
      } else {
        drawing = false;
      }
    }
    if (closePath && drawing && firstVisible) {
      targetCtx.closePath();
    }
  }

  function renderStaticGlobe(lon0, lat0) {
    if (
      Math.abs(lon0 - cachedLon) < 0.008 &&
      Math.abs(lat0 - cachedLat) < 0.008 &&
      cachedW === width &&
      cachedH === height
    ) {
      return;
    }
    cachedLon = lon0;
    cachedLat = lat0;
    cachedW = width;
    cachedH = height;

    // On small low-density screens, keep enough samples for the close-up.
    const cacheDpr = width <= 640 ? Math.min(2, dpr * (1 + zoomRange)) : dpr;
    globeCache.width = Math.max(1, Math.floor(width * cacheDpr));
    globeCache.height = Math.max(1, Math.floor(height * cacheDpr));
    gctx.setTransform(cacheDpr, 0, 0, cacheDpr, 0, 0);
    gctx.clearRect(0, 0, width, height);

    // 1. Atmospheric Rayleigh scattering halo rising around northern horizon
    gctx.save();
    const outerGlow = gctx.createRadialGradient(
      cx,
      cy - radius * 0.36,
      radius * 0.72,
      cx,
      cy,
      radius * 1.22
    );
    outerGlow.addColorStop(0, "rgba(176, 232, 222, 0.24)");
    outerGlow.addColorStop(0.5, "rgba(82, 148, 142, 0.07)");
    outerGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    gctx.fillStyle = outerGlow;
    gctx.beginPath();
    gctx.arc(cx, cy, radius * 1.22, 0, Math.PI * 2);
    gctx.fill();
    gctx.restore();

    // 2. Clip inside TRUE circular monumental Earth sphere
    gctx.save();
    gctx.beginPath();
    gctx.arc(cx, cy, radius, 0, Math.PI * 2);
    gctx.clip();

    // Pitch-black night-ocean spherical shading
    const sphereGrad = gctx.createRadialGradient(
      cx - radius * 0.12,
      cy - radius * 0.64,
      radius * 0.08,
      cx,
      cy,
      radius * 1.06
    );
    sphereGrad.addColorStop(0, "#0b181b");
    sphereGrad.addColorStop(0.35, "#03080a");
    sphereGrad.addColorStop(0.75, "#010203");
    sphereGrad.addColorStop(1, "#000000");
    gctx.fillStyle = sphereGrad;
    gctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // 3. Whisper-thin spherical graticule
    gctx.strokeStyle = "rgba(196, 230, 224, 0.048)";
    gctx.lineWidth = 0.7;
    for (let lon = 15; lon <= 195; lon += 15) {
      gctx.beginPath();
      let started = false;
      for (let lat = -45; lat <= 80; lat += 3) {
        const [x, y, z] = projectSphere(lon, lat, lon0, lat0);
        if (z > 0) {
          if (!started) {
            gctx.moveTo(x, y);
            started = true;
          } else {
            gctx.lineTo(x, y);
          }
        } else {
          started = false;
        }
      }
      gctx.stroke();
    }
    for (let lat = -15; lat <= 75; lat += 15) {
      gctx.beginPath();
      let started = false;
      for (let lon = 15; lon <= 195; lon += 3) {
        const [x, y, z] = projectSphere(lon, lat, lon0, lat0);
        if (z > 0) {
          if (!started) {
            gctx.moveTo(x, y);
            started = true;
          } else {
            gctx.lineTo(x, y);
          }
        } else {
          started = false;
        }
      }
      gctx.stroke();
    }

    // 4. Full-hemisphere Eurasia & Indo-Pacific continental context
    gctx.fillStyle = "rgba(11, 22, 26, 0.62)";
    gctx.strokeStyle = "rgba(148, 192, 186, 0.12)";
    gctx.lineWidth = 0.65;
    for (const poly of smoothContextPolys) {
      gctx.beginPath();
      traceSphereRing(gctx, poly, lon0, lat0, true);
      gctx.fill();
      gctx.stroke();
    }

    // 5. MNR Standard China Territory — clean luminous landmass, delicate internal boundaries (zero clutter!)
    gctx.fillStyle = "rgba(19, 44, 50, 0.90)";
    gctx.strokeStyle = "rgba(164, 224, 214, 0.18)";
    gctx.lineWidth = 0.72;
    for (const ring of landRings) {
      gctx.beginPath();
      traceSphereRing(gctx, ring, lon0, lat0, true);
      gctx.fill();
      gctx.stroke();
    }

    // South China Sea nine-dash line
    gctx.strokeStyle = "rgba(196, 236, 228, 0.38)";
    gctx.lineWidth = 0.9;
    for (const ring of dashRings) {
      gctx.beginPath();
      traceSphereRing(gctx, ring, lon0, lat0, false);
      gctx.stroke();
    }

    // 6. Complete 3-Tier "八纵八横" National Skeleton (visually complete without overcrowding)
    gctx.lineCap = "round";
    gctx.lineJoin = "round";
    // Draw subtle Tier 3 -> Tier 2 -> luminous Tier 1 so main spines always sit cleanly on top
    const orderedSpines = [...macroSpines].sort((a, b) => b.level - a.level);
    for (const c of orderedSpines) {
      gctx.beginPath();
      let started = false;
      for (const [lon, lat] of c.dense) {
        const [x, y, z] = projectSphere(lon, lat, lon0, lat0);
        if (z > 0) {
          if (!started) {
            gctx.moveTo(x, y);
            started = true;
          } else {
            gctx.lineTo(x, y);
          }
        } else {
          started = false;
        }
      }
      if (c.level === 1) {
        // Tier 1: 京广 & 陆桥 crossing at 郑州
        gctx.strokeStyle = "rgba(229, 141, 53, 0.24)";
        gctx.lineWidth = 4.4;
        gctx.stroke();
        gctx.strokeStyle = "rgba(246, 184, 112, 0.94)";
        gctx.lineWidth = 1.45;
        gctx.stroke();
      } else if (c.level === 2) {
        // Tier 2: Primary ice-mint national arteries (京沪/沿海/京哈/沿江/沪昆/京昆/京港)
        gctx.strokeStyle = "rgba(122, 216, 197, 0.16)";
        gctx.lineWidth = 3.2;
        gctx.stroke();
        gctx.strokeStyle = "rgba(176, 238, 226, 0.78)";
        gctx.lineWidth = 1.15;
        gctx.stroke();
      } else {
        // Tier 3: Whisper-fine regional completion veins (包银海/贵广/南广/青银/东北/海南)
        gctx.strokeStyle = "rgba(148, 212, 202, 0.36)";
        gctx.lineWidth = 0.75;
        gctx.stroke();
      }
    }

    // 7. 7 Cleanly Spaced Landmark Hub Anchors
    hubLabels.length = 0;
    for (const hub of HERO_HUBS) {
      const [x, y, z] = projectSphere(hub.coord[0], hub.coord[1], lon0, lat0);
      if (z <= 0.1) continue;
      if (hub.accent) {
        gctx.beginPath();
        gctx.arc(x, y, 7.5, 0, Math.PI * 2);
        gctx.fillStyle = "rgba(244, 174, 96, 0.22)";
        gctx.fill();
      }
      gctx.beginPath();
      gctx.arc(x, y, hub.accent ? 3.4 : 2.6, 0, Math.PI * 2);
      gctx.fillStyle = hub.accent ? "#F4AE60" : "#E6F2EF";
      gctx.fill();
      if (radius < 235 && ["哈尔滨", "乌鲁木齐"].includes(hub.name)) continue;
      const onLeft = hub.dx < 0 || (radius < 245 && hub.accent);
      hubLabels.push({
        text: displayCityName(hub.name),
        x: x + (onLeft ? -8 : hub.dx),
        y: y + (radius < 245 && hub.name === "成都" ? 10 : hub.dy),
        align: onLeft ? "right" : "left",
        color: hub.accent ? "#ffdeb2" : "#d9ebe8",
      });
    }

    // 8. Inner atmospheric limb rim shading + dark southern fade
    const innerRim = gctx.createRadialGradient(
      cx,
      cy + radius * 0.14,
      radius * 0.72,
      cx,
      cy,
      radius
    );
    innerRim.addColorStop(0, "rgba(0, 0, 0, 0)");
    innerRim.addColorStop(0.84, "rgba(1, 5, 7, 0.28)");
    innerRim.addColorStop(0.96, "rgba(168, 224, 214, 0.20)");
    innerRim.addColorStop(1, "rgba(232, 250, 245, 0.62)");
    gctx.fillStyle = innerRim;
    gctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // Subtle pitch-black bottom vignette blending planet base seamlessly into footer
    const bottomFade = gctx.createLinearGradient(0, height * 0.76, 0, height);
    bottomFade.addColorStop(0, "rgba(0, 0, 0, 0)");
    bottomFade.addColorStop(1, "rgba(0, 0, 0, 0.86)");
    gctx.fillStyle = bottomFade;
    gctx.fillRect(0, height * 0.76, width, height * 0.24);

    gctx.restore(); // End sphere clip

    // 9. Crisp sunlit northern planetary horizon arc
    gctx.save();
    const arcGrad = gctx.createLinearGradient(cx, cy - radius, cx, cy + radius * 0.38);
    arcGrad.addColorStop(0, "rgba(240, 252, 248, 0.88)");
    arcGrad.addColorStop(0.32, "rgba(122, 216, 197, 0.34)");
    arcGrad.addColorStop(0.75, "rgba(122, 216, 197, 0.04)");
    arcGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    gctx.strokeStyle = arcGrad;
    gctx.lineWidth = 1.75;
    gctx.beginPath();
    gctx.arc(cx, cy, radius, 0, Math.PI * 2);
    gctx.stroke();
    gctx.restore();
  }

  /**
   * Draw back half (z < 0, behind Earth) or front half (z >= 0, sweeping left-to-right in front)
   * of the twin counter-rotating 3D orbital text rings.
   */
  function drawOrbitalTextRings(frontPass, ringSpread = 1, ringAlphaMul = 1) {
    if (radius < 76 || ringAlphaMul <= 0.01) return;

    for (const ring of orbitalRings) {
      const r = radius * ring.radiusScale * ringSpread;
      const steps = 120;

      // 1) Hairline 3D orbital track arc
      ctx.save();
      ctx.beginPath();
      let drawing = false;
      for (let i = 0; i <= steps; i++) {
        const theta = (i / steps) * Math.PI * 2;
        const [x, y, z] = ringPoint3D(theta, r, ring.pitch, ring.roll);
        const inPass = frontPass ? z >= 0 : z < 0;
        if (inPass) {
          if (!drawing) {
            ctx.moveTo(cx + x, cy + y);
            drawing = true;
          } else {
            ctx.lineTo(cx + x, cy + y);
          }
        } else {
          drawing = false;
        }
      }
      ctx.strokeStyle = ring.trackColor;
      ctx.globalAlpha = (frontPass ? 0.86 : 0.28) * ringAlphaMul;
      ctx.lineWidth = frontPass ? 0.95 : 0.65;
      ctx.stroke();
      ctx.restore();

      // 2) Individually tangent-aligned Left-to-Right 3D orbiting glyphs
      const [cr, cg, cb] = ring.color;
      const ringFs = width < 640 || radius < 140 ? Math.max(8.5, ring.fontSize * 0.82) : ring.fontSize;
      ctx.save();
      ctx.font = `500 ${ringFs.toFixed(1)}px "JetBrains Mono", "Space Grotesk", "PingFang SC", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (const tok of ring.tokens) {
        // Subtract tok.angle so increasing index sweeps LEFT → RIGHT on the z > 0 front arc!
        const theta = ring.phase - tok.angle;
        const [x, y, z] = ringPoint3D(theta, r, ring.pitch, ring.roll);
        const inPass = frontPass ? z >= 0 : z < 0;
        if (!inPass) continue;

        // Tangent along reading direction (decreasing theta moves +x across front arc)
        const [xn, yn] = ringPoint3D(theta - 0.018, r, ring.pitch, ring.roll);
        let angle = Math.atan2(yn - y, xn - x);
        if (angle > Math.PI * 0.5 || angle < -Math.PI * 0.5) {
          angle += Math.PI;
        }

        const depthNorm = z / r;
        const edgeCos = Math.abs(Math.sin(theta));
        if (edgeCos < 0.28) continue;
        const edgeFade = Math.min(1, (edgeCos - 0.28) / 0.36);
        const scale = 0.86 + (depthNorm + 1) * 0.12;
        const alpha =
          (frontPass
            ? 0.22 + Math.pow(Math.max(0, depthNorm), 0.62) * 0.72
            : 0.06 + Math.max(0, 1 + depthNorm) * 0.14) * ringAlphaMul * edgeFade;

        ctx.save();
        ctx.translate(cx + x, cy + y);
        ctx.rotate(angle);
        ctx.scale(scale * (0.48 + 0.52 * edgeCos), scale);
        ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
        ctx.fillText(tok.ch, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Keep the projected network between the masthead and the Chinese title.
    const isPortrait = height > width * 1.15;
    const footerTop = heroFooter?.offsetTop ?? height - 150;
    // Keep the original counter-motion without pushing either CTA into the
    // home indicator or hiding the title while the globe is still pinned.
    const room = height - footerTop - (heroFooter?.offsetHeight || 0);
    footerTravel = clamp(room - 24, 0, width <= 960 ? 10 : 18);
    lastMonumentP = -1;
    cx = width * 0.5;
    zoomRange = 0.36;
    lift = 0;
    if (height <= 500 && width > height) {
      cy = height * 0.51;
      radius = Math.min(width * 0.26, height * 0.275);
    } else if (isPortrait) {
      cy = height * 0.455;
      radius = Math.min(width * 0.41, height * 0.23);
      zoomRange = Math.min(0.68, height * 0.31 / radius - 1);
      lift = Math.max(0, cy + radius * (1 + zoomRange) + 10 - footerTop);
    } else {
      // The lower orbit projects about 0.24 radii below the centre. Allow
      // for the real footer height when a long translated title wraps.
      const sideRoom = width <= 960 ? -18 : Math.min(48, (width - 800) * 0.1);
      const orbitBottom = Math.min(height - 100, footerTop + sideRoom);
      radius = Math.min(width * 0.39, height * 0.56, Math.max(90, (orbitBottom - height * 0.2) / 1.24));
      cy = Math.min(height * 0.76, orbitBottom - radius * 0.24);
      lift = (height - cy) * zoomRange * 0.92;
    }
    // Keep a readable arc length per glyph at small radii, including 320px phones.
    const phrases = radius < 210
      ? ["2008 — 2026 · 357 SEGMENTS · 284 CITIES · ", "CR400AF · 350 KM/H · "]
      : RING_PHRASES[getLang()];
    orbitalRings.forEach((ring, i) => {
      const repeats = radius < 210
        ? (i + 1) * (radius < 100 ? 1 : 2)
        : radius < 315 ? 1 : radius < 445 ? 2 : 3;
      ring.tokens = buildRingTokens(phrases[i], repeats);
    });
    cachedW = 0;
    updateHeroScroll();
    heroScrollCurrent = heroScrollP;
    draw(false);
  }

  function sampleCorridor(dense, t) {
    const clamped = Math.max(0, Math.min(1, t));
    const idxF = clamped * (dense.length - 1);
    const i0 = Math.floor(idxF);
    const i1 = Math.min(dense.length - 1, i0 + 1);
    const f = idxF - i0;
    return [
      dense[i0][0] + (dense[i1][0] - dense[i0][0]) * f,
      dense[i0][1] + (dense[i1][1] - dense[i0][1]) * f,
    ];
  }

  function draw(advance, dt = 0.016) {
    const dt60 = Math.min(0.05, Math.max(0.001, dt)) * 60;
    if (advance && !reducedMotion) {
      curLon = damp(curLon, tgtLon, 3.8, dt);
      curLat = damp(curLat, tgtLat, 3.8, dt);
      heroScrollCurrent = adaptiveDamp(heroScrollCurrent, heroScrollP, 10, 30, dt, 0.42);
      pulsePhase += dt * 1.25;
      for (const ring of orbitalRings) {
        ring.phase = (ring.phase + ring.speed * dt60 + Math.PI * 2) % (Math.PI * 2);
      }
    }

    // Open the orbit around the approaching network. The lit globe and the
    // footer stay readable until the marquee physically scrolls them away.
    const zoom = 1 + heroScrollCurrent * zoomRange;
    const ringSpread = 1 + heroScrollCurrent * 0.19;
    const ringAlphaMul = 1 - smoothstep(0.18, 0.94, heroScrollCurrent);

    if (!reducedMotion && heroMonument && heroScrollCurrent !== lastMonumentP) {
      lastMonumentP = heroScrollCurrent;
      const mOp = 1 - smoothstep(0.18, 0.92, heroScrollCurrent);
      heroMonument.style.opacity = mOp.toFixed(3);
      heroMonument.style.transform = `translate3d(0, ${(-heroScrollCurrent * 24).toFixed(1)}px, 0)`;
      if (heroFooter) {
        const drift = smoothstep(0.06, 0.96, heroScrollCurrent);
        heroFooter.style.transform = `translate3d(0, ${(drift * footerTravel).toFixed(1)}px, 0)`;
        heroFooter.style.opacity = (1 - 0.14 * drift).toFixed(3);
      }
    }

    renderStaticGlobe(curLon, curLat);
    ctx.clearRect(0, 0, width, height);

    ctx.save();
    ctx.translate(cx, cy - lift * heroScrollCurrent);
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -cy);

    // Pass 1: Back halves of twin 3D orbital text rings (passing BEHIND Planet Earth)
    drawOrbitalTextRings(false, ringSpread, ringAlphaMul);

    // Pass 2: Monumental 3D Earth Sphere + MNR China + 6 Sparse Iconic HSR Spines
    ctx.drawImage(globeCache, 0, 0, width, height);

    // Pass 3: Animated light packets + subtle Zhengzhou Central Plains breathing pulse
    if (!reducedMotion) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      // Subtle breathing amber ripple at Zhengzhou crosshair
      const [zzx, zzy, zzz] = projectSphere(113.62, 34.75, curLon, curLat);
      if (zzz > 0.1) {
        const ripR = 5 + ((pulsePhase * 12) % 18);
        const ripOp = (1 - (ripR - 5) / 18) * 0.52;
        ctx.beginPath();
        ctx.arc(zzx, zzy, ripR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(244, 174, 96, ${ripOp.toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }

      for (const pk of packets) {
        if (advance) {
          pk.t += pk.speed * pk.dir * dt60;
          if (pk.t > 1) {
            pk.t = 1;
            pk.dir = -1;
          } else if (pk.t < 0) {
            pk.t = 0;
            pk.dir = 1;
          }
        }
        const [lon, lat] = sampleCorridor(pk.corridor.dense, pk.t);
        const [x, y, z] = projectSphere(lon, lat, curLon, curLat);
        if (z <= 0) continue;

        const [lonTail, latTail] = sampleCorridor(
          pk.corridor.dense,
          pk.t - pk.dir * 0.055
        );
        const [tx, ty] = projectSphere(lonTail, latTail, curLon, curLat);
        const trailGrad = ctx.createLinearGradient(x, y, tx, ty);
        if (pk.amber) {
          trailGrad.addColorStop(0, "rgba(255, 224, 174, 0.94)");
          trailGrad.addColorStop(1, "rgba(229, 141, 53, 0)");
        } else {
          trailGrad.addColorStop(0, "rgba(232, 252, 248, 0.90)");
          trailGrad.addColorStop(1, "rgba(122, 216, 197, 0)");
        }
        ctx.strokeStyle = trailGrad;
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        const headGrad = ctx.createRadialGradient(x, y, 0, x, y, 5.4);
        if (pk.amber) {
          headGrad.addColorStop(0, "rgba(255, 236, 200, 0.98)");
          headGrad.addColorStop(0.45, "rgba(229, 141, 53, 0.50)");
          headGrad.addColorStop(1, "rgba(229, 141, 53, 0)");
        } else {
          headGrad.addColorStop(0, "rgba(244, 254, 252, 0.96)");
          headGrad.addColorStop(0.45, "rgba(122, 216, 197, 0.45)");
          headGrad.addColorStop(1, "rgba(122, 216, 197, 0)");
        }
        ctx.fillStyle = headGrad;
        ctx.beginPath();
        ctx.arc(x, y, 5.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Draw labels at the final zoom, above the moving light packets.
    ctx.save();
    ctx.font = '500 10.5px "Space Grotesk", -apple-system, "PingFang SC", sans-serif';
    ctx.strokeStyle = "rgba(0,0,0,0.86)";
    ctx.lineWidth = 2.8;
    ctx.lineJoin = "round";
    for (const label of hubLabels) {
      ctx.textAlign = label.align;
      ctx.fillStyle = label.color;
      ctx.strokeText(label.text, label.x, label.y);
      ctx.fillText(label.text, label.x, label.y);
    }
    ctx.restore();

    // Pass 4: Front halves of twin 3D orbital text rings (sweeping cleanly ABOVE & BELOW China)
    drawOrbitalTextRings(true, ringSpread, ringAlphaMul);

    ctx.restore();
  }

  // Gentle 3D globe tilt on pointer move over hero
  if (heroSection) {
    heroSection.addEventListener(
      "pointermove",
      (e) => {
        if (reducedMotion) return;
        const rect = (heroSticky || heroSection).getBoundingClientRect();
        const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
        const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
        tgtLon = BASE_LON + nx * 8.0;
        tgtLat = BASE_LAT - ny * 4.5;
      },
      { passive: true }
    );
    heroSection.addEventListener("pointerleave", () => {
      tgtLon = BASE_LON;
      tgtLat = BASE_LAT;
    });
  }

  function loop(now) {
    if (!visible || isPageHidden()) {
      rafId = null;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    draw(true, dt);
    rafId = requestAnimationFrame(loop);
  }

  const obs = new IntersectionObserver(
    (entries) => {
      visible = entries.at(-1).isIntersecting;
      if (visible && !reducedMotion && !isPageHidden() && !rafId) {
        updateHeroScroll();
        heroScrollCurrent = heroScrollP;
        lastTs = performance.now();
        rafId = requestAnimationFrame(loop);
      } else if (!visible) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        updateHeroScroll();
        heroScrollCurrent = heroScrollP;
        draw(false, 0.016);
      }
    },
    { threshold: 0.02 }
  );
  obs.observe(heroSection || canvas);

  onPageVisibilityChange((hidden) => {
    if (hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else if (visible && !reducedMotion && !rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  });

  onMotionChange((reduced) => {
    reducedMotion = reduced;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    lastMonumentP = -1;
    if (reduced) {
      heroMonument?.style.removeProperty("opacity");
      heroMonument?.style.removeProperty("transform");
      heroFooter?.style.removeProperty("opacity");
      heroFooter?.style.removeProperty("transform");
      curLon = tgtLon = BASE_LON;
      curLat = tgtLat = BASE_LAT;
    }
    resize();
    if (visible && !reduced && !isPageHidden()) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  });
  onLanguageChange(resize);
  window.addEventListener("resize", resize);
  if (typeof ResizeObserver !== "undefined") {
    // A mobile browser toolbar may finish resizing after window.resize.
    new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width !== width || contentRect.height !== height) resize();
    }).observe(canvas);
  }
  resize();
  if (!reducedMotion && !isPageHidden()) rafId = requestAnimationFrame(loop);

  // Sync exact compression KPI data-count attribute
  const avgCompress =
    data.T.reduce((sum, item) => sum + item.rate, 0) / data.T.length;
  const kpiCompress = document.getElementById("kpiCompress");
  if (kpiCompress) kpiCompress.dataset.count = String(Math.round(avgCompress));

  return {
    setVisionParallax: (nx, ny = 0) => {
      if (reducedMotion) return;
      const cxN = Math.max(-1, Math.min(1, nx || 0));
      const cyN = Math.max(-1, Math.min(1, ny || 0));
      tgtLon = BASE_LON + cxN * 9.5;
      tgtLat = BASE_LAT - cyN * 5.0;
    },
    clearVisionParallax: () => {
      tgtLon = BASE_LON;
      tgtLat = BASE_LAT;
    },
  };
}
