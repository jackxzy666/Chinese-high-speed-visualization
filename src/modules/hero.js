/**
 * Act 1: Orbital Horizon Star-Map Canvas centered in Hero Eclipse Dome.
 * Platinum-sage & ice-mint rail corridors + warm amber telemetry packets.
 */
export function initHero(data) {
  const canvas = document.getElementById("heroCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const lonMin = 73.5,
    lonMax = 135.0;
  const latMin = 17.5,
    latMax = 53.8;

  const segments = data.L.filter((d) => d.d !== 0 && d.a && d.b).map((d) => ({
    ax: d.a[0],
    ay: d.a[1],
    bx: d.b[0],
    by: d.b[1],
    sp: d.sp,
    isTrunk: d.sp >= 350 && d.t === "干线",
  }));

  const trunkSegs = segments.filter((s) => s.isTrunk);
  const cities = data.C.map((c) => ({
    x: c.x,
    y: c.yy,
    major: c.lvl === "直辖市" || c.lvl === "省会",
  }));

  // Mix warm amber and frost-white telemetry pulses along 350 km/h trunks
  const pulses = Array.from({ length: Math.min(48, trunkSegs.length) }, (_, i) => ({
    segIndex: Math.floor((i * trunkSegs.length) / 48),
    t: Math.random(),
    speed: 0.0032 + Math.random() * 0.0046,
    dir: Math.random() > 0.5 ? 1 : -1,
    amber: i % 3 === 0,
  }));

  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let rafId = null;
  let visible = true;

  let projSegs = [];
  let projTrunks = [];
  let projCities = [];

  function project(lon, lat) {
    const nx = (lon - lonMin) / (lonMax - lonMin);
    const ny = 1 - (lat - latMin) / (latMax - latMin);
    const aspect = 1.34;
    const mapH = Math.min(height * 0.94, width / aspect);
    const mapW = mapH * aspect;
    const ox = (width - mapW) * 0.5;
    const oy = (height - mapH) * 0.52;
    return [ox + nx * mapW, oy + ny * mapH];
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    projSegs = segments.map((s) => ({
      a: project(s.ax, s.ay),
      b: project(s.bx, s.by),
      sp: s.sp,
    }));
    projTrunks = trunkSegs.map((s) => ({
      a: project(s.ax, s.ay),
      b: project(s.bx, s.by),
    }));
    projCities = cities.map((c) => ({
      p: project(c.x, c.y),
      major: c.major,
    }));
    draw(false);
  }

  function draw(advance) {
    ctx.clearRect(0, 0, width, height);

    // Subtle rail network in platinum-mist & ice-mint
    ctx.save();
    ctx.lineCap = "round";
    for (const s of projSegs) {
      ctx.beginPath();
      ctx.moveTo(s.a[0], s.a[1]);
      ctx.lineTo(s.b[0], s.b[1]);
      if (s.sp >= 350) {
        ctx.strokeStyle = "rgba(180, 232, 220, 0.48)";
        ctx.lineWidth = 1.3;
      } else if (s.sp >= 250) {
        ctx.strokeStyle = "rgba(148, 174, 170, 0.24)";
        ctx.lineWidth = 0.9;
      } else {
        ctx.strokeStyle = "rgba(92, 112, 110, 0.16)";
        ctx.lineWidth = 0.7;
      }
      ctx.stroke();
    }
    ctx.restore();

    // City stars
    for (const c of projCities) {
      ctx.beginPath();
      ctx.arc(c.p[0], c.p[1], c.major ? 2.2 : 1.0, 0, Math.PI * 2);
      ctx.fillStyle = c.major
        ? "rgba(238, 246, 244, 0.92)"
        : "rgba(148, 172, 168, 0.36)";
      ctx.fill();
      if (c.major) {
        ctx.beginPath();
        ctx.arc(c.p[0], c.p[1], 6, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(164, 222, 210, 0.13)";
        ctx.fill();
      }
    }

    // Animated telemetry light packets
    if (!reducedMotion && projTrunks.length > 0) {
      for (const p of pulses) {
        if (advance) {
          p.t += p.speed * p.dir;
          if (p.t > 1 || p.t < 0) {
            p.segIndex = Math.floor(Math.random() * projTrunks.length);
            p.dir = Math.random() > 0.5 ? 1 : -1;
            p.t = p.dir > 0 ? 0 : 1;
          }
        }
        const seg = projTrunks[p.segIndex];
        if (!seg) continue;
        const x = seg.a[0] + (seg.b[0] - seg.a[0]) * p.t;
        const y = seg.a[1] + (seg.b[1] - seg.a[1]) * p.t;
        const grad = ctx.createRadialGradient(x, y, 0, x, y, 6.5);
        if (p.amber) {
          grad.addColorStop(0, "rgba(255, 228, 190, 0.98)");
          grad.addColorStop(0.42, "rgba(229, 141, 53, 0.55)");
          grad.addColorStop(1, "rgba(229, 141, 53, 0)");
        } else {
          grad.addColorStop(0, "rgba(240, 252, 250, 0.95)");
          grad.addColorStop(0.42, "rgba(122, 216, 197, 0.45)");
          grad.addColorStop(1, "rgba(122, 216, 197, 0)");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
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
