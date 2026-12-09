import { speedColor, THEME } from "../data/loader.js?v=20261209d";

const railColors = [speedColor(200), speedColor(250), speedColor(350), THEME.amberBright];
// The main frame and South China Sea inset share the project's original geographic features.
const west = 72.2, east = 136.5, north = 54.8, south = 17.2;
const aspect = (east - west) * Math.cos(35 * Math.PI / 180) / (north - south);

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
