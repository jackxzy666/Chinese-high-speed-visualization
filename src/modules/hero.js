import {
  ASIA_CONTEXT_POLYGONS,
  HERO_HUBS,
  HSR_CORRIDORS,
} from "../data/corridors.js";

const DEG = Math.PI / 180;

const OUTER_RING_TEXT =
  "京沪 1,318 KM · 京广 2,298 KM · 沪昆 2,252 KM · 兰新 1,776 KM · 沿江 2,100 KM · 八纵八横国家骨干路网 · ";
const INNER_RING_TEXT =
  "CR400AF 复兴号 · 350 KM/H · 4.8万 KM 营业里程 · 284 通达城市 · 平均时空压缩 −59% · 四小时交通圈 · ";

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
 * pitch: tilts ring plane forward/back so front arc passes below China & back arc behind north rim.
 * roll: tilts ring axis left/right in screen space (creating crossing dual orbital bands).
 */
function ringPoint3D(theta, r, pitchRad, rollRad) {
  const x0 = r * Math.cos(theta);
  const z0 = r * Math.sin(theta); // +z is toward viewer (in front of Earth)
  // Tilt around X by pitchRad
  const y1 = -z0 * Math.sin(pitchRad);
  const z1 = z0 * Math.cos(pitchRad);
  // Roll around Z by rollRad
  const cosR = Math.cos(rollRad);
  const sinR = Math.sin(rollRad);
  const x2 = x0 * cosR - y1 * sinR;
  const y2 = x0 * sinR + y1 * cosR;
  return [x2, y2, z1];
}

/**
 * Act 1: True 3D Orthographic Spherical Earth Globe centered on China
 * with Depth-Sorted Twin Counter-Rotating Orbital Text Rings (双线并行 / 八纵八横星轨).
 */
export function initHero(data, chinaGeo) {
  const canvas = document.getElementById("heroCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const { landRings, dashRings } = parseChinaGeo(chinaGeo);
  const smoothCorridors = HSR_CORRIDORS.map((c) => ({
    ...c,
    dense: subdivideCorridor(c.pts, 1.35),
  }));
  const smoothContextPolys = ASIA_CONTEXT_POLYGONS.map((poly) =>
    subdivideCorridor(poly, 3.0)
  );

  const majorCities = (data.C || [])
    .filter((c) => c.lvl === "直辖市" || c.lvl === "省会")
    .map((c) => [c.x, c.yy]);

  const primaryCorridors = smoothCorridors.filter((c) => c.tier === "primary");
  const packets = Array.from({ length: 24 }, (_, i) => {
    const corridor = primaryCorridors[i % primaryCorridors.length];
    return {
      corridor,
      t: (i * 0.37) % 1,
      speed: 0.0017 + (i % 5) * 0.0004,
      dir: i % 2 === 0 ? 1 : -1,
      amber: i % 3 === 0,
    };
  });

  // Twin counter-rotating 3D orbital text rings
  const orbitalRings = [
    {
      chars: Array.from(OUTER_RING_TEXT),
      radiusScale: 1.24,
      pitch: 24 * DEG,
      roll: -12 * DEG,
      phase: 0.4,
      speed: 0.0011, // Counter-clockwise
      color: [176, 236, 224], // Frost-Mint (spatial corridors)
      trackColor: "rgba(122, 216, 197, 0.22)",
      fontSize: 10.5,
    },
    {
      chars: Array.from(INNER_RING_TEXT),
      radiusScale: 1.12,
      pitch: 28 * DEG,
      roll: 11 * DEG,
      phase: 2.1,
      speed: -0.0015, // Clockwise (dual-track opposing flow!)
      color: [244, 174, 96], // Orbital Amber (speed & compression telemetry)
      trackColor: "rgba(229, 141, 53, 0.20)",
      fontSize: 10.0,
    },
  ];

  // Center China clearly on the illuminated face of the Earth sphere
  const BASE_LON = 105.0;
  const BASE_LAT = 30.5;
  let curLon = BASE_LON;
  let curLat = BASE_LAT;
  let tgtLon = BASE_LON;
  let tgtLat = BASE_LAT;

  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let cx = 0;
  let cy = 0;
  let radius = 240;
  let rafId = null;
  let visible = true;

  // Offscreen cache for static Earth sphere + China map + corridors
  const globeCache = document.createElement("canvas");
  const gctx = globeCache.getContext("2d");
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

    globeCache.width = Math.max(1, Math.floor(width * dpr));
    globeCache.height = Math.max(1, Math.floor(height * dpr));
    gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gctx.clearRect(0, 0, width, height);

    // 1. Atmospheric outer scattering glow concentrated around northern horizon
    gctx.save();
    const outerGlow = gctx.createRadialGradient(
      cx,
      cy - radius * 0.34,
      radius * 0.72,
      cx,
      cy,
      radius * 1.24
    );
    outerGlow.addColorStop(0, "rgba(176, 232, 222, 0.22)");
    outerGlow.addColorStop(0.52, "rgba(86, 152, 146, 0.07)");
    outerGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    gctx.fillStyle = outerGlow;
    gctx.beginPath();
    gctx.arc(cx, cy, radius * 1.24, 0, Math.PI * 2);
    gctx.fill();
    gctx.restore();

    // 2. Clip inside TRUE circular Earth sphere
    gctx.save();
    gctx.beginPath();
    gctx.arc(cx, cy, radius, 0, Math.PI * 2);
    gctx.clip();

    // Pitch-black night-ocean spherical volume shading
    const sphereGrad = gctx.createRadialGradient(
      cx - radius * 0.14,
      cy - radius * 0.62,
      radius * 0.08,
      cx,
      cy,
      radius * 1.06
    );
    sphereGrad.addColorStop(0, "#0c191c");
    sphereGrad.addColorStop(0.36, "#040a0c");
    sphereGrad.addColorStop(0.76, "#010304");
    sphereGrad.addColorStop(1, "#000000");
    gctx.fillStyle = sphereGrad;
    gctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // 3. Spherical latitude/longitude graticule
    gctx.strokeStyle = "rgba(196, 230, 224, 0.065)";
    gctx.lineWidth = 0.75;
    for (let lon = 15; lon <= 195; lon += 15) {
      gctx.beginPath();
      let started = false;
      for (let lat = -60; lat <= 80; lat += 3) {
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
    for (let lat = -30; lat <= 75; lat += 15) {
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
    gctx.fillStyle = "rgba(15, 28, 32, 0.58)";
    gctx.strokeStyle = "rgba(148, 192, 186, 0.16)";
    gctx.lineWidth = 0.7;
    for (const poly of smoothContextPolys) {
      gctx.beginPath();
      traceSphereRing(gctx, poly, lon0, lat0, true);
      gctx.fill();
      gctx.stroke();
    }

    // 5. MNR Standard China Territory (china.json projected cleanly onto 3D sphere)
    gctx.fillStyle = "rgba(22, 46, 52, 0.90)";
    gctx.strokeStyle = "rgba(146, 198, 190, 0.22)";
    gctx.lineWidth = 0.65;
    for (const ring of landRings) {
      gctx.beginPath();
      traceSphereRing(gctx, ring, lon0, lat0, true);
      gctx.fill();
      gctx.stroke();
    }

    // Luminous China national border
    gctx.strokeStyle = "rgba(208, 246, 238, 0.58)";
    gctx.lineWidth = 1.05;
    for (const ring of landRings) {
      if (ring.length < 18) continue;
      gctx.beginPath();
      traceSphereRing(gctx, ring, lon0, lat0, false);
      gctx.stroke();
    }

    // South China Sea nine-dash line
    gctx.strokeStyle = "rgba(196, 236, 228, 0.44)";
    gctx.lineWidth = 0.9;
    for (const ring of dashRings) {
      gctx.beginPath();
      traceSphereRing(gctx, ring, lon0, lat0, false);
      gctx.stroke();
    }

    // 6. Clean "八纵八横" China High-Speed Rail corridors
    gctx.lineCap = "round";
    gctx.lineJoin = "round";
    for (const c of smoothCorridors) {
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
      if (c.tier === "primary") {
        gctx.strokeStyle = "rgba(122, 216, 197, 0.24)";
        gctx.lineWidth = 3.5;
        gctx.stroke();
        gctx.strokeStyle = "rgba(178, 240, 228, 0.88)";
        gctx.lineWidth = 1.35;
        gctx.stroke();
      } else {
        gctx.strokeStyle = "rgba(156, 206, 198, 0.44)";
        gctx.lineWidth = 0.9;
        gctx.stroke();
      }
    }

    // 7. Capital city stars & landmark labels
    for (const [lon, lat] of majorCities) {
      const [x, y, z] = projectSphere(lon, lat, lon0, lat0);
      if (z <= 0) continue;
      gctx.beginPath();
      gctx.arc(x, y, 1.9, 0, Math.PI * 2);
      gctx.fillStyle = "rgba(238, 248, 245, 0.92)";
      gctx.fill();
    }

    gctx.font = '500 9.5px "Space Grotesk", -apple-system, "PingFang SC", sans-serif';
    for (const hub of HERO_HUBS) {
      const [x, y, z] = projectSphere(hub.coord[0], hub.coord[1], lon0, lat0);
      if (z <= 0.1) continue;
      gctx.beginPath();
      gctx.arc(x, y, 2.5, 0, Math.PI * 2);
      gctx.fillStyle = hub.name === "北京" ? "#F4AE60" : "#E6F2EF";
      gctx.fill();
      gctx.fillStyle = "rgba(222, 240, 236, 0.80)";
      gctx.fillText(hub.name, x + hub.dx, y + hub.dy);
    }

    // 8. Inner atmospheric limb rim shading
    const innerRim = gctx.createRadialGradient(
      cx,
      cy + radius * 0.12,
      radius * 0.72,
      cx,
      cy,
      radius
    );
    innerRim.addColorStop(0, "rgba(0, 0, 0, 0)");
    innerRim.addColorStop(0.82, "rgba(2, 6, 8, 0.26)");
    innerRim.addColorStop(0.95, "rgba(168, 224, 214, 0.18)");
    innerRim.addColorStop(1, "rgba(226, 246, 241, 0.56)");
    gctx.fillStyle = innerRim;
    gctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    gctx.restore(); // End sphere clip

    // 9. Crisp sunlit northern planetary horizon arc
    gctx.save();
    const arcGrad = gctx.createLinearGradient(cx, cy - radius, cx, cy + radius * 0.45);
    arcGrad.addColorStop(0, "rgba(236, 250, 246, 0.82)");
    arcGrad.addColorStop(0.36, "rgba(122, 216, 197, 0.30)");
    arcGrad.addColorStop(0.8, "rgba(122, 216, 197, 0.05)");
    arcGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    gctx.strokeStyle = arcGrad;
    gctx.lineWidth = 1.6;
    gctx.beginPath();
    gctx.arc(cx, cy, radius, 0, Math.PI * 2);
    gctx.stroke();
    gctx.restore();
  }

  /**
   * Draw either the back half (z < 0, occluded behind Earth) or front half (z >= 0, passing in front)
   * of our twin counter-rotating 3D orbital text rings.
   */
  function drawOrbitalTextRings(frontPass) {
    if (radius < 120) return;

    for (const ring of orbitalRings) {
      const r = radius * ring.radiusScale;
      const steps = 110;

      // 1) Hairline 3D orbital track arc (back or front half)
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
      ctx.globalAlpha = frontPass ? 0.9 : 0.34;
      ctx.lineWidth = frontPass ? 0.9 : 0.65;
      ctx.stroke();
      ctx.restore();

      // 2) Individually tangent-aligned 3D orbiting characters
      const chars = ring.chars;
      const count = chars.length;
      const [cr, cg, cb] = ring.color;

      ctx.save();
      ctx.font = `500 ${ring.fontSize}px "JetBrains Mono", "Space Grotesk", "PingFang SC", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let i = 0; i < count; i++) {
        const ch = chars[i];
        if (ch === " ") continue;
        // Distribute text smoothly around full 2π ring
        const theta = (i / count) * Math.PI * 2 + ring.phase;
        const [x, y, z] = ringPoint3D(theta, r, ring.pitch, ring.roll);
        const inPass = frontPass ? z >= 0 : z < 0;
        if (!inPass) continue;

        // Tangent direction in screen space for authentic curved ring typography
        const [xn, yn] = ringPoint3D(theta + 0.02, r, ring.pitch, ring.roll);
        let angle = Math.atan2(yn - y, xn - x);
        // Keep characters upright on front pass (readable left-to-right across the foreground!)
        if (angle > Math.PI * 0.5 || angle < -Math.PI * 0.5) {
          angle += Math.PI;
        }

        // Depth normalization: +1 closest front, -1 farthest back
        const depthNorm = z / r;
        // Perspective foreshortening near the left/right edges of the ellipse
        const edgeCos = Math.max(0.28, Math.abs(Math.sin(theta)));
        const scale = 0.84 + (depthNorm + 1) * 0.13;
        const alpha = frontPass
          ? 0.26 + Math.pow(Math.max(0, depthNorm), 0.65) * 0.66
          : 0.07 + Math.max(0, 1 + depthNorm) * 0.15;

        ctx.save();
        ctx.translate(cx + x, cy + y);
        ctx.rotate(angle);
        ctx.scale(scale * (0.45 + 0.55 * edgeCos), scale);
        ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
        ctx.fillText(ch, 0, 0);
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

    // Balanced circular Earth sphere leaving full room for twin 1.24R 3D orbiting text rings
    cx = width * 0.5;
    cy = height * 0.54;
    radius = Math.min(width * 0.34, height * 0.45);
    cachedW = 0;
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

  function draw(advance) {
    if (advance && !reducedMotion) {
      curLon += (tgtLon - curLon) * 0.06;
      curLat += (tgtLat - curLat) * 0.06;
      for (const ring of orbitalRings) {
        ring.phase = (ring.phase + ring.speed + Math.PI * 2) % (Math.PI * 2);
      }
    }

    renderStaticGlobe(curLon, curLat);
    ctx.clearRect(0, 0, width, height);

    // Pass 1: Back halves of twin 3D orbital text rings (passing BEHIND Planet Earth)
    drawOrbitalTextRings(false);

    // Pass 2: True 3D Earth Sphere + MNR China + 八纵八横 corridors
    ctx.drawImage(globeCache, 0, 0, width, height);

    // Pass 3: Animated high-speed train light packets inside sphere clip
    if (!reducedMotion) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      for (const pk of packets) {
        if (advance) {
          pk.t += pk.speed * pk.dir;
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
          pk.t - pk.dir * 0.045
        );
        const [tx, ty] = projectSphere(lonTail, latTail, curLon, curLat);
        const trailGrad = ctx.createLinearGradient(x, y, tx, ty);
        if (pk.amber) {
          trailGrad.addColorStop(0, "rgba(255, 224, 174, 0.92)");
          trailGrad.addColorStop(1, "rgba(229, 141, 53, 0)");
        } else {
          trailGrad.addColorStop(0, "rgba(232, 252, 248, 0.88)");
          trailGrad.addColorStop(1, "rgba(122, 216, 197, 0)");
        }
        ctx.strokeStyle = trailGrad;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        const headGrad = ctx.createRadialGradient(x, y, 0, x, y, 5.2);
        if (pk.amber) {
          headGrad.addColorStop(0, "rgba(255, 236, 200, 0.98)");
          headGrad.addColorStop(0.45, "rgba(229, 141, 53, 0.52)");
          headGrad.addColorStop(1, "rgba(229, 141, 53, 0)");
        } else {
          headGrad.addColorStop(0, "rgba(244, 254, 252, 0.96)");
          headGrad.addColorStop(0.45, "rgba(122, 216, 197, 0.48)");
          headGrad.addColorStop(1, "rgba(122, 216, 197, 0)");
        }
        ctx.fillStyle = headGrad;
        ctx.beginPath();
        ctx.arc(x, y, 5.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Pass 4: Front halves of twin 3D orbital text rings (sweeping cleanly IN FRONT of Earth's southern rim)
    drawOrbitalTextRings(true);
  }

  // Gentle 3D globe tilt on pointer move over hero
  const heroSec = document.getElementById("hero");
  if (heroSec && !reducedMotion) {
    heroSec.addEventListener(
      "pointermove",
      (e) => {
        const rect = heroSec.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
        const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
        tgtLon = BASE_LON + nx * 9.0;
        tgtLat = BASE_LAT - ny * 5.5;
      },
      { passive: true }
    );
    heroSec.addEventListener("pointerleave", () => {
      tgtLon = BASE_LON;
      tgtLat = BASE_LAT;
    });
  }

  function loop() {
    if (!visible) return;
    draw(true);
    rafId = requestAnimationFrame(loop);
  }

  const obs = new IntersectionObserver(
    (entries) => {
      visible = entries[0].isIntersecting;
      if (visible && !reducedMotion && !rafId) {
        rafId = requestAnimationFrame(loop);
      } else if (!visible && rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    { threshold: 0.05 }
  );
  obs.observe(canvas);

  window.addEventListener("resize", resize);
  resize();
  if (!reducedMotion) rafId = requestAnimationFrame(loop);

  // Sync exact compression KPI data-count attribute
  const avgCompress =
    data.T.reduce((sum, item) => sum + item.rate, 0) / data.T.length;
  const kpiCompress = document.getElementById("kpiCompress");
  if (kpiCompress) kpiCompress.dataset.count = String(Math.round(avgCompress));
}
