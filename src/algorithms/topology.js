import { matchSpeedTier, shortCityName } from "../data/loader.js?v=20261203a";

export const MILESTONE_LABELS = [
  { y: 2008, tag: "城际起步" },
  { y: 2011, tag: "京沪主轴" },
  { y: 2012, tag: "京广贯通" },
  { y: 2014, tag: "跨区扩张" },
  { y: 2016, tag: "骨架成型" },
  { y: 2019, tag: "省域加密" },
  { y: 2026, tag: "通道补网" },
];

export function getMilestoneTag(year) {
  let tag = MILESTONE_LABELS[0].tag;
  for (const m of MILESTONE_LABELS) {
    if (year >= m.y) tag = m.tag;
  }
  return tag;
}

/**
 * Compute live graph topology metrics for the filtered HSR network up to `year`.
 */
export function computeTopologyMetrics(data, year, speedTier = "all", lineType = "all") {
  const activeLines = data.L.filter((d) => {
    if (d.y <= 0 || d.y > year) return false;
    if (!matchSpeedTier(d.sp, speedTier)) return false;
    if (lineType !== "all" && d.t !== lineType) return false;
    return true;
  });

  const newLines = activeLines.filter((d) => d.y === year);
  const newKm = newLines.reduce((sum, d) => sum + (d.km || 0), 0);
  const totalKm = activeLines.reduce((sum, d) => sum + (d.km || 0), 0);
  const highSpeedKm = activeLines
    .filter((d) => d.sp >= 350)
    .reduce((sum, d) => sum + (d.km || 0), 0);

  // Helper: map geo coordinate to nearest city node in C (for bridging cross-province connectors)
  const nearestCity = (pt) => {
    if (!pt || pt.length < 2) return null;
    const cosLat = Math.cos((pt[1] * Math.PI) / 180);
    let best = null;
    let bestDist = 0.8;
    for (const c of data.C) {
      const dx = (c.x - pt[0]) * cosLat;
      const dy = c.yy - pt[1];
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        best = c.n;
      }
    }
    return best;
  };

  // Build undirected adjacency graph across cities
  const adj = new Map();
  const sectionDegree = new Map();

  const addNode = (name) => {
    if (!name) return;
    if (!adj.has(name)) adj.set(name, new Set());
    if (!sectionDegree.has(name)) sectionDegree.set(name, 0);
  };

  const addEdge = (u, v, countSection = false) => {
    if (!u || !v) return;
    addNode(u);
    addNode(v);
    if (countSection) sectionDegree.set(u, sectionDegree.get(u) + 1);
    if (u !== v) {
      adj.get(u).add(v);
      adj.get(v).add(u);
      if (countSection) sectionDegree.set(v, sectionDegree.get(v) + 1);
    }
  };

  for (const seg of activeLines) {
    addEdge(seg.st, seg.sd, true);
    if (seg.a && seg.b) {
      const ua = nearestCity(seg.a);
      const ub = nearestCity(seg.b);
      if (ua) addEdge(seg.st, ua, false);
      if (ub) addEdge(seg.sd, ub, false);
    }
  }

  // Include same-line geometric connector segments (bridging provincial border splits)
  if (lineType === "all") {
    for (const sc of data.SC || []) {
      if (sc.y <= 0 || sc.y > year) continue;
      if (!matchSpeedTier(sc.sp, speedTier)) continue;
      const ua = nearestCity(sc.a);
      const ub = nearestCity(sc.b);
      if (ua && ub) addEdge(ua, ub, false);
    }
  }

  // BFS for connected components & giant component ratio
  const visited = new Set();
  let components = 0;
  let giantSize = 0;

  for (const node of adj.keys()) {
    if (visited.has(node)) continue;
    components++;
    let size = 0;
    const queue = [node];
    visited.add(node);
    while (queue.length > 0) {
      const cur = queue.shift();
      size++;
      for (const nb of adj.get(cur)) {
        if (!visited.has(nb)) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }
    if (size > giantSize) giantSize = size;
  }

  const nodeCount = adj.size;
  let edgeSum = 0;
  for (const neighbors of adj.values()) edgeSum += neighbors.size;
  const avgDegree = nodeCount > 0 ? edgeSum / nodeCount : 0;
  const giantRatio = nodeCount > 0 ? (giantSize / nodeCount) * 100 : 0;
  const highSpeedRatio = totalKm > 0 ? (highSpeedKm / totalKm) * 100 : 0;

  // Rank Top 5 Hubs by distinct neighbor degree (tie-break by total incident sections)
  const hubs = [...adj.entries()]
    .map(([name, neighbors]) => ({
      name,
      shortName: shortCityName(name),
      degree: neighbors.size,
      sections: sectionDegree.get(name) || 0,
    }))
    .sort((a, b) => b.degree - a.degree || b.sections - a.sections)
    .slice(0, 5);

  // Active cities count (when no type/speed filter, use full city opening year table for exact alignment)
  let cityCount;
  if (speedTier === "all" && lineType === "all") {
    cityCount = data.C.filter((c) => c.y0 <= year).length;
  } else {
    cityCount = nodeCount;
  }

  return {
    activeLines,
    newLines,
    newCount: newLines.length,
    newKm,
    totalKm,
    cityCount,
    nodeCount,
    components,
    giantRatio,
    highSpeedRatio,
    avgDegree,
    hubs,
  };
}

/**
 * Build indexed 32-capital reachability structure from DATA.M & DATA.C.
 */
export function buildReachabilityIndex(data) {
  const labels = data.M.labels;
  const coordMap = new Map();
  for (const c of data.C) {
    coordMap.set(c.n, [c.x, c.yy]);
  }
  // Fallback for Lhasa (0 HSR coverage in C)
  if (!coordMap.has("拉萨市")) coordMap.set("拉萨市", [91.1322, 29.6604]);

  // Adjacency matrix of travel hours
  const matrix = Array.from({ length: labels.length }, () =>
    Array(labels.length).fill(null)
  );
  for (const [i, j, hours] of data.M.data) {
    matrix[i][j] = hours;
  }

  const summaries = labels.map((name, idx) => {
    const destinations = [];
    let c2 = 0,
      c4 = 0,
      c6 = 0,
      c8 = 0,
      gt6 = 0;
    let sum = 0;

    for (let j = 0; j < labels.length; j++) {
      if (j === idx) continue;
      const h = matrix[idx][j];
      if (h == null) continue;
      sum += h;
      if (h <= 2) c2++;
      if (h <= 4) c4++;
      if (h <= 6) c6++;
      if (h <= 8) c8++;
      if (h > 6) gt6++;
      destinations.push({
        idx: j,
        name: labels[j],
        shortName: shortCityName(labels[j]),
        hours: h,
        coord: coordMap.get(labels[j]) || null,
        bucket: h <= 2 ? "b2" : h <= 4 ? "b4" : h <= 6 ? "b6" : "bgt",
      });
    }

    destinations.sort((a, b) => a.hours - b.hours);

    return {
      idx,
      name,
      shortName: shortCityName(name),
      coord: coordMap.get(name) || null,
      c2,
      c4,
      c2to4: c4 - c2,
      c4to6: c6 - c4,
      c8,
      gt6,
      avgHours: destinations.length ? sum / destinations.length : null,
      destinations,
    };
  });

  // Compute rank by 4-hour reachable count (tie-break by lower average hours)
  const ranked = [...summaries].sort(
    (a, b) =>
      b.c4 - a.c4 ||
      (a.avgHours ?? 999) - (b.avgHours ?? 999)
  );
  ranked.forEach((item, r) => {
    item.rank = r + 1;
  });

  return { labels, matrix, summaries, ranked, coordMap };
}
