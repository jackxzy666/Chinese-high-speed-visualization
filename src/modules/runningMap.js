import { atlasCenter, atlasViewport, prepareSeaInset } from "./atlasGeometry.js?v=20261216f";
import { drawMapLabel } from "./mapLabels.js?v=20261216f";
import { FONT_MONO, FONT_SANS, shortCityName } from "../data/loader.js?v=20261216f";

const COLOR_ON_TIME = "#7AD8C5";
const COLOR_DELAY_MED = "#F4AE60";
const COLOR_DELAY_HIGH = "#D14338";
const COLOR_SCHED_FALLBACK = "rgba(176, 212, 206, 0.50)";

function ensureRailAtlas(china) {
  if (window.echarts.getMap("rail-atlas")) return;
  const south = 17.2;
  const features = china.features.map((feature) => {
    const geometry = feature.geometry;
    if (geometry.type !== "MultiPolygon") return feature;
    const coordinates = geometry.coordinates.filter((polygon) =>
      polygon[0].some(([, lat]) => lat >= south)
    );
    return { ...feature, geometry: { ...geometry, coordinates } };
  });
  window.echarts.registerMap("rail-atlas", { type: "FeatureCollection", features });
}

export function createRunningMap(feed, china, cities, choose) {
  ensureRailAtlas(china);

  const host = document.getElementById("runMap");
  const rails = document.getElementById("runRails");
  const trains = document.getElementById("runTrains");
  const chart = window.echarts.init(host);
  const inset = prepareSeaInset(china, document.getElementById("runSea"));

  const railPath = new Path2D();
  for (const flat of feed.paths) {
    railPath.moveTo(flat[0], flat[1]);
    for (let i = 2; i < flat.length; i += 2) railPath.lineTo(flat[i], flat[i + 1]);
  }

  const preferred = [
    "北京市", "上海市", "广州市", "郑州市", "武汉市", "成都市",
    "哈尔滨市", "乌鲁木齐市", "昆明市", "兰州市", "西安市", "沈阳市", "南宁市", "福州市",
  ];
  const labels = preferred.map((name) => cities.find((c) => c.n === name)).filter(Boolean);

  let active = [];
  let selected = null;
  let liveMode = false;
  let transform = null;
  let hits = [];
  let dpr = 1;
  let paintHandle = 0;

  const viewport = () => atlasViewport(chart.getWidth(), chart.getHeight());
  const narrow = host.clientWidth < 540;
  chart.setOption({
    animation: false,
    geo: {
      map: "rail-atlas",
      ...viewport(),
      roam: true,
      center: narrow ? [110.5, 34.8] : atlasCenter,
      zoom: narrow ? 1.65 : 1,
      scaleLimit: { min: 0.85, max: 18 },
      itemStyle: { areaColor: "#0c1618", borderColor: "rgba(154, 206, 198, 0.24)", borderWidth: 0.7 },
      emphasis: { disabled: true },
      select: { disabled: true },
    },
  });

  function background() {
    const a = chart.convertToPixel({ geoIndex: 0 }, [100, 35]);
    const b = chart.convertToPixel({ geoIndex: 0 }, [101, 36]);
    const sx = (b[0] - a[0]) / 1000;
    const sy = (b[1] - a[1]) / 1000;
    transform = { sx, sy, tx: a[0] - 100000 * sx, ty: a[1] - 35000 * sy };
    const ctx = rails.getContext("2d");
    ctx.resetTransform();
    ctx.clearRect(0, 0, rails.width, rails.height);
    ctx.setTransform(dpr * sx, 0, 0, dpr * sy, dpr * transform.tx, dpr * transform.ty);
    ctx.strokeStyle = "rgba(74, 134, 126, 0.42)";
    ctx.lineWidth = 0.7 / Math.abs(sx);
    ctx.lineJoin = "round";
    ctx.stroke(railPath);
  }

  function trainColor(p) {
    if (!liveMode) return COLOR_ON_TIME;
    if (!p.isLive) return COLOR_SCHED_FALLBACK;
    if (p.delayMin >= 15) return COLOR_DELAY_HIGH;
    if (p.delayMin >= 6) return COLOR_DELAY_MED;
    return COLOR_ON_TIME;
  }

  function paint() {
    if (!transform) return;
    const { sx, sy, tx, ty } = transform;
    const w = host.clientWidth;
    const h = host.clientHeight;
    const ctx = trains.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    hits = [];

    const pos = selected && active.find((p) => p.run === selected);

    // 1. Bucket dots by semantic priority so delayed trains render cleanly ON TOP
    const baseR = Math.min(3.3, Math.max(1.3, Math.abs(sx) * 84));
    const buckets = {
      sched: [],
      ok: [],
      med: [],
      high: [],
    };
    for (const p of active) {
      const x = p.x * sx + tx;
      const y = p.y * sy + ty;
      if (x < -6 || y < -6 || x > w + 6 || y > h + 6) continue;
      hits.push({ x, y, p });
      if (!liveMode) {
        buckets.ok.push([x, y]);
      } else if (!p.isLive) {
        buckets.sched.push([x, y]);
      } else if (p.delayMin >= 15) {
        buckets.high.push([x, y]);
      } else if (p.delayMin >= 6) {
        buckets.med.push([x, y]);
      } else {
        buckets.ok.push([x, y]);
      }
    }

    const drawBucket = (arr, color, r, alpha) => {
      if (!arr.length) return;
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      for (const [x, y] of arr) {
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    };

    drawBucket(buckets.sched, COLOR_SCHED_FALLBACK, baseR * 0.85, 0.65);
    drawBucket(buckets.ok, COLOR_ON_TIME, baseR, 0.86);
    drawBucket(buckets.med, COLOR_DELAY_MED, baseR * 1.28, 0.96);
    drawBucket(buckets.high, COLOR_DELAY_HIGH, baseR * 1.48, 0.98);
    ctx.globalAlpha = 1;

    // 2. Keep the route available for a scheduled or completed service. Only an
    // active service gets a train beacon, so the timetable cannot imply a location.
    if (selected) {
      const calls = pos?.calls || selected.calls;
      const routeColor = liveMode && pos?.isLive && pos.delayMin >= 15 ? COLOR_DELAY_HIGH : COLOR_DELAY_MED;
      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineWidth = pos ? 2.0 : 2.6;
      ctx.strokeStyle = routeColor;
      for (let i = 0; i < calls.length - 1; i++) {
        const [station, , , id] = calls[i];
        const start = feed.stations[station];
        ctx.beginPath();
        ctx.moveTo(start[1] * sx + tx, start[2] * sy + ty);
        if (id) {
          const flat = feed.paths[Math.abs(id) - 1];
          const step = id > 0 ? 2 : -2;
          for (let j = id > 0 ? 0 : flat.length - 2; j >= 0 && j < flat.length; j += step) {
            ctx.lineTo(flat[j] * sx + tx, flat[j + 1] * sy + ty);
          }
        } else {
          const end = feed.stations[calls[i + 1][0]];
          ctx.setLineDash([3, 4]);
          ctx.lineTo(end[1] * sx + tx, end[2] * sy + ty);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // 3. Reserve selected callout tag box, then draw non-overlapping city labels
    const occupied = [];
    let trainTag = null;
    if (pos) {
      const x = pos.x * sx + tx;
      const y = pos.y * sy + ty;
      if (x >= 0 && y >= 0 && x <= w && y <= h) {
        const dlRounded = Math.round(pos.delayMin || 0);
        const tagText =
          liveMode && pos.isLive
            ? dlRounded >= 1
              ? `${pos.run.code} +${dlRounded}分`
              : `${pos.run.code} 正点`
            : pos.run.code;
        ctx.font = `600 11.5px ${FONT_MONO}`;
        const width = Math.ceil(ctx.measureText(tagText).width) + 12;
        const left = x + width + 10 < w ? x + 10 : x - width - 10;
        trainTag = {
          l: Math.max(2, left),
          t: Math.max(2, Math.min(h - 22, y - 22)),
          width,
          text: tagText,
          color: trainColor(pos),
        };
        occupied.push({
          l: trainTag.l,
          r: trainTag.l + width,
          t: trainTag.t,
          b: trainTag.t + 20,
        });
      }
    }

    const labelSize = w < 500 ? 10 : 11.5;
    ctx.font = `${labelSize}px ${FONT_SANS}`;
    ctx.fillStyle = "rgba(196, 214, 210, 0.84)";
    ctx.shadowColor = "#000000";
    ctx.shadowBlur = 4;
    if (selected && !pos) {
      ctx.fillStyle = COLOR_DELAY_MED;
      ctx.font = `600 ${labelSize + 1}px ${FONT_SANS}`;
      for (const call of [selected.calls[0], selected.calls.at(-1)]) {
        const [station, lon, lat] = feed.stations[call[0]];
        const x = lon * sx + tx;
        const y = lat * sy + ty;
        if (x < 0 || x > w || y < 0 || y > h) continue;
        ctx.fillRect(x - 3, y - 3, 6, 6);
        drawMapLabel(ctx, occupied, [w, h], [x, y], station, [7, -6]);
      }
      ctx.font = `${labelSize}px ${FONT_SANS}`;
      ctx.fillStyle = "rgba(196, 214, 210, 0.84)";
    }
    for (const city of labels.slice(0, w < 500 ? 7 : labels.length)) {
      const x = city.x * 1000 * sx + tx;
      const y = city.yy * 1000 * sy + ty;
      if (x > 8 && y > 12 && x < w - 35 && y < h - 12) {
        drawMapLabel(ctx, occupied, [w, h], [x, y], shortCityName(city.n), [5, -5]);
      }
    }
    ctx.shadowBlur = 0;

    // 4. Selected train target beacon & callout pill
    if (pos) {
      const x = pos.x * sx + tx;
      const y = pos.y * sy + ty;
      const accent = liveMode && pos.isLive && pos.delayMin >= 15 ? COLOR_DELAY_HIGH : "#F4AE60";
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(8, 12, 14, 0.82)";
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();

      if (trainTag) {
        const { l, t, width, text } = trainTag;
        ctx.fillStyle = "rgba(6, 10, 12, 0.92)";
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1;
        ctx.fillRect(l, t, width, 20);
        ctx.strokeRect(l, t, width, 20);
        ctx.fillStyle = "#F2F7F5";
        ctx.font = `600 11.5px ${FONT_MONO}`;
        ctx.fillText(text, l + 6, t + 14);
      }
    }
  }

  function redraw() {
    background();
    paint();
  }

  chart.on("georoam", () => {
    if (!paintHandle) {
      paintHandle = requestAnimationFrame(() => {
        paintHandle = 0;
        redraw();
      });
    }
  });

  chart.getZr().on("click", (event) => {
    let target = null;
    let best = 14 ** 2;
    for (const hit of hits) {
      const dist = (hit.x - event.offsetX) ** 2 + (hit.y - event.offsetY) ** 2;
      if (dist < best) {
        best = dist;
        target = hit;
      }
    }
    if (target) choose(target.p.run);
  });

  function zoom(factor) {
    chart.setOption({
      geo: { zoom: Math.max(0.85, Math.min(18, chart.getOption().geo[0].zoom * factor)) },
    });
    redraw();
  }

  const btnIn = document.getElementById("runZoomIn");
  const btnOut = document.getElementById("runZoomOut");
  const btnReset = document.getElementById("runZoomReset");
  if (btnIn) btnIn.onclick = () => zoom(1.55);
  if (btnOut) btnOut.onclick = () => zoom(1 / 1.55);
  if (btnReset) {
    btnReset.onclick = () => {
      chart.setOption({ geo: { center: atlasCenter, zoom: 1 } });
      redraw();
    };
  }

  function resize() {
    if (!host.clientWidth || !host.clientHeight) return;
    chart.resize();
    chart.setOption({ geo: viewport() });
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const canvas of [rails, trains]) {
      canvas.width = Math.round(host.clientWidth * dpr);
      canvas.height = Math.round(host.clientHeight * dpr);
    }
    inset();
    redraw();
  }

  new ResizeObserver(resize).observe(host);
  resize();

  return {
    render(points, run, isLiveMode) {
      active = points;
      selected = run;
      liveMode = Boolean(isLiveMode);
      paint();
    },
    fitRoute(run) {
      const stations = run.calls.map(([id]) => feed.stations[id]);
      const xs = stations.map(s => s[1] / 1000);
      const ys = stations.map(s => s[2] / 1000);
      const left = Math.min(...xs), right = Math.max(...xs);
      const bottom = Math.min(...ys), top = Math.max(...ys);
      const a = chart.convertToPixel({ geoIndex: 0 }, [left, bottom]);
      const b = chart.convertToPixel({ geoIndex: 0 }, [right, top]);
      const fit = Math.min(
        host.clientWidth * 0.68 / Math.max(1, Math.abs(b[0] - a[0])),
        host.clientHeight * 0.62 / Math.max(1, Math.abs(b[1] - a[1]))
      );
      const zoom = Math.min(14, Math.max(0.85, chart.getOption().geo[0].zoom * fit));
      chart.setOption({ geo: { center: [(left + right) / 2, (bottom + top) / 2], zoom } });
      redraw();
    },
    locate(point) {
      chart.setOption({
        geo: {
          center: [point.x / 1000, point.y / 1000],
          zoom: Math.max(3.8, chart.getOption().geo[0].zoom),
        },
      });
      redraw();
    },
  };
}
