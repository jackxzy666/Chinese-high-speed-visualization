import { speedColor, THEME } from "../data/loader.js?v=20261216f";

const railColors = [speedColor(200), speedColor(250), speedColor(350), THEME.amberBright];
// The main frame and South China Sea inset share the project's original geographic features.
const west = 72.2, east = 136.5, north = 54.8, south = 17.2;
const aspect = (east - west) * Math.cos(35 * Math.PI / 180) / (north - south);

// The story card moves from the bottom to the left when a phone rotates.
// Derive the map's available space from that card, including split-screen tablets.
export function storyMapFrame(stage, card) {
  const side = card && card.width > 0 && card.width < stage.width * 0.7;
  const left = side ? Math.max(0, card.right - stage.left + 10) : 0;
  const width = Math.max(1, stage.width - left);
  const height = side ? stage.height : stage.height * 0.52;
  return { left, width, height, side, x: left + width * 0.5, y: height * 0.51 };
}

// A direct marker hit takes priority over text. Elsewhere text is an exact
// target and the larger touch tolerance only applies to empty map space.
export function pickMapCity(nodes, labels, tx, ty, touch = false) {
  let distance = touch ? 19 : 11;
  let nearest = null;
  for (const { d, destPt: [x, y] } of nodes) {
    const delta = Math.hypot(x - tx, y - ty);
    if (delta < distance) {
      distance = delta;
      nearest = d;
    }
  }
  if (distance <= 5) return nearest;
  const hit = labels.find(({ box }) => tx >= box.x0 && tx <= box.x1 && ty >= box.y0 && ty <= box.y1);
  return hit?.d || nearest;
}

// Reserve markers first, then place text in reading priority order. Never move
// a geographic point to make its label fit. Dense neighbours retain their dots.
export function makeLabelPlacer(frame, points, reserved = []) {
  const boxes = points.map(([x, y]) => [x - 5, y - 5, x + 5, y + 5]);
  boxes.push(...reserved);
  return function place([px, py], width, [dx, dy] = [8, 3], priority = false, offsetsIfCrowded = []) {
    const left = -width - 9;
    const preferred = dx < 0 ? left : dx;
    const other = dx < 0 ? 9 : left;
    const offsets = [[preferred, dy], [other, dy], [preferred, -10], [other, -10],
      [preferred, 17], [other, 17], [-width / 2, -12], [-width / 2, 20], ...offsetsIfCrowded];
    for (const [ox, oy] of offsets) {
      const x = Math.round(px + ox), y = Math.round(py + oy);
      if (x < frame.left + 5 || x + width > frame.left + frame.width - 6 || y < 14 || y > frame.height - 6) continue;
      if (boxes.some(([l, t, r, b]) => x - 2 < r && x + width + 2 > l && y - 11 < b && y + 3 > t)) continue;
      boxes.push([x - 2, y - 11, x + width + 2, y + 3]);
      return [x, y];
    }
    if (!priority) return null;
    const x = Math.max(frame.left + 6, Math.min(px + preferred, frame.left + frame.width - width - 6));
    const y = Math.max(14, Math.min(frame.height - 6, py > frame.height / 2 ? py - 25 : py + 30));
    boxes.push([x - 2, y - 11, x + width + 2, y + 3]);
    return [x, y];
  };
}

// The growing line and the moving point share the same quadratic Bézier.
// Draw the exact prefix and allow the caller to stroke it again for a halo.
export function traceRailCurve(ctx, ax, ay, cx, cy, bx, by, progress) {
  const t = Math.max(0, Math.min(1, progress));
  const qx = ax + (cx - ax) * t;
  const qy = ay + (cy - ay) * t;
  const x = qx + (cx + (bx - cx) * t - qx) * t;
  const y = qy + (cy + (by - cy) * t - qy) * t;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(qx, qy, x, y);
  return [x, y];
}

// A stop is a waypoint, not a unit of time. Splitting a long line into more
// vertices must not change the travel speed or cause a pause at a junction.
export function traceProjectedPath(ctx, points, progress) {
  ctx.beginPath();
  if (!points.length) return null;
  ctx.moveTo(...points[0]);
  const lengths = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const length = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    lengths.push(length);
    total += length;
  }
  let remaining = total * Math.max(0, Math.min(1, progress));
  for (let i = 1; i < points.length; i++) {
    const length = lengths[i - 1];
    if (!length) continue;
    if (remaining < length && progress < 1) {
      const [x, y] = points[i - 1];
      const fraction = remaining / length;
      const tip = [x + (points[i][0] - x) * fraction, y + (points[i][1] - y) * fraction];
      ctx.lineTo(...tip);
      return tip;
    }
    ctx.lineTo(...points[i]);
    remaining -= length;
  }
  return points.at(-1);
}

export function prepareAtlas(china) {
  const features = china.features.map(feature => {
    const geometry = feature.geometry;
    if (geometry.type !== "MultiPolygon") return feature;
    // Keep whole polygons. The offshore islands and boundary segments also appear in the inset.
    const coordinates = geometry.coordinates.filter(polygon => polygon[0].some(([, lat]) => lat >= south));
    return { ...feature, geometry: { ...geometry, coordinates } };
  });
  window.echarts.registerMap("rail-atlas", { type: "FeatureCollection", features });

  return prepareSeaInset(china, document.getElementById("evoSea"));
}

export function prepareSeaInset(china, canvas) {
  const context = canvas.getContext("2d");
  const offshore = china.features.filter(f => ["海南省", "广东省", "广西壮族自治区", "福建省", "台湾省", "香港特别行政区", "澳门特别行政区", ""].includes(f.properties.name));
  const path = new Path2D();
  for (const f of offshore) {
    const polygons = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [f.geometry.coordinates];
    for (const polygon of polygons) for (const ring of polygon) {
      ring.forEach(([lon, lat], i) => {
        if (i === 0) path.moveTo(lon, -lat);
        else path.lineTo(lon, -lat);
      });
      path.closePath();
    }
  }
  return function drawInset() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const scale = Math.min(w / 22, h / 24);
    context.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (w / 2 - 115.5 * scale), dpr * (h / 2 + 14.5 * scale));
    context.fillStyle = "#182423";
    context.strokeStyle = "#829691";
    context.lineWidth = .68 / scale;
    context.fill(path, "evenodd");
    context.stroke(path);
  };
}

export function atlasViewport(w, h) {
  const width = Math.max(1, Math.min(w * .985, h * .96 * aspect));
  const height = width / aspect;
  return {
    boundingCoords: [[west, north], [east, south]],
    left: (w - width) / 2, top: (h - height) / 2, width, height,
  };
}

export const atlasCenter = [(west + east) / 2, (north + south) / 2];

// Paths retain their segment ID as they change from new to existing. ECharts can then
// interpolate the same stroke and reverse an unfinished entry when the reader scrolls back.
export function drawRail(params, api) {
  const a = api.coord([api.value(0), api.value(1)]);
  const b = api.coord([api.value(2), api.value(3)]);
  const dx = b[0] - a[0], dy = b[1] - a[1];
  return {
    type: "bezierCurve", silent: true,
    shape: { x1: a[0], y1: a[1], x2: b[0], y2: b[1],
      cpx1: (a[0] + b[0]) / 2 + dy * .05, cpy1: (a[1] + b[1]) / 2 - dx * .05,
      percent: api.value(7), transition: ["percent"] },
    style: { fill: null, stroke: railColors[api.value(4)], lineWidth: api.value(5), opacity: api.value(6), lineCap: "round",
      transition: ["stroke", "lineWidth", "opacity"] },
  };
}
