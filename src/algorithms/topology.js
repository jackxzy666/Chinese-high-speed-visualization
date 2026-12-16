import { matchSpeedTier, shortCityName } from "../data/loader.js?v=20261216f";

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

function haversineKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.yy - a.yy) * rad;
  const dLon = (b.x - a.x) * rad;
  const chord = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.yy * rad) * Math.cos(b.yy * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(chord)));
}

// A distant station/city mismatch can turn a short segment into a shortcut
// across several provinces. Quarantine it for graph calculations only.
export function hasConsistentEndpoints(seg, cityByName) {
  const matches = (point, name) => {
    const city = cityByName.get(name);
    if (!city) return false;
    if (!point) return true;
    return haversineKm(city, { x: point[0], yy: point[1] }) <= 500;
  };
  return matches(seg.a, seg.st) && matches(seg.b, seg.sd);
}

function nearestCity(cities, pt) {
  if (!pt || pt.length < 2) return null;
  const cosLat = Math.cos((pt[1] * Math.PI) / 180);
  let best = null;
  let bestDist = 0.8;
  for (const city of cities) {
    const dx = (city.x - pt[0]) * cosLat;
    const dy = city.yy - pt[1];
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = city.n;
    }
  }
  return best;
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

  const cityByName = new Map(data.C.map((city) => [city.n, city]));
  const nearest = (point) => nearestCity(data.C, point);
  let excludedSegments = 0;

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
    if (!hasConsistentEndpoints(seg, cityByName)) {
      excludedSegments++;
      continue;
    }
    addEdge(seg.st, seg.sd, true);
    if (seg.a && seg.b) {
      const ua = nearest(seg.a);
      const ub = nearest(seg.b);
      if (ua) addEdge(seg.st, ua, false);
      if (ub) addEdge(seg.sd, ub, false);
    }
  }

  // Include same-line geometric connector segments (bridging provincial border splits)
  if (lineType === "all") {
    for (const sc of data.SC || []) {
      if (sc.y <= 0 || sc.y > year) continue;
      if (!matchSpeedTier(sc.sp, speedTier)) continue;
      const ua = nearest(sc.a);
      const ub = nearest(sc.b);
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
    giantSize,
    excludedSegments,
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
  // Keep every hub selectable. A missing travel-time row is not a zero score.
  let rankCount = 0;
  for (const item of ranked) {
    item.rank = item.destinations.length ? ++rankCount : null;
  }

  return { labels, matrix, summaries, ranked, rankCount, coordMap };
}

/**
 * Build a weighted 284-city undirected high-speed rail graph from data.C, data.L & data.SC
 * for schematic routes where the section ledger supports a connection.
 */
export function buildRailGraph(data) {
  const cityByName = new Map();
  const adj = new Map();

  for (const c of data.C || []) {
    cityByName.set(c.n, c);
    adj.set(c.n, []);
  }

  const nearest = (point) => nearestCity(data.C || [], point);

  const addEdge = (u, v, meta) => {
    if (!u || !v || u === v) return;
    if (!adj.has(u)) adj.set(u, []);
    if (!adj.has(v)) adj.set(v, []);
    adj.get(u).push({ to: v, ...meta });
    adj.get(v).push({ to: u, ...meta });
  };

  for (const seg of data.L || []) {
    if (seg.y <= 0 || !hasConsistentEndpoints(seg, cityByName)) continue;
    const sp = Math.max(160, Number(seg.sp) || 250);
    const rawKm = Number(seg.km) || 0;
    const cSt = cityByName.get(seg.st);
    const cSd = cityByName.get(seg.sd);
    const km = Math.max(rawKm || haversineKm(cSt, cSd) * 1.15, haversineKm(cSt, cSd));
    const weight = km / (sp * 0.8) + 0.08;
    const edgeMeta = {
      weight,
      km,
      sp,
      line: seg.n || "",
      seg: seg.s || "",
      year: seg.y || 0,
      isConnector: false,
    };
    addEdge(seg.st, seg.sd, edgeMeta);

    if (seg.a && seg.b) {
      const ua = nearest(seg.a);
      const ub = nearest(seg.b);
      if (ua && ua !== seg.st) {
        const dKm = haversineKm(cityByName.get(seg.st), cityByName.get(ua));
        addEdge(seg.st, ua, { weight: dKm / 260 + 0.04, km: dKm, sp, line: seg.n || "", seg: "", year: seg.y || 0, isConnector: true });
      }
      if (ub && ub !== seg.sd) {
        const dKm = haversineKm(cityByName.get(seg.sd), cityByName.get(ub));
        addEdge(seg.sd, ub, { weight: dKm / 260 + 0.04, km: dKm, sp, line: seg.n || "", seg: "", year: seg.y || 0, isConnector: true });
      }
    }
  }

  for (const sc of data.SC || []) {
    if (sc.y <= 0 || !sc.a || !sc.b) continue;
    const ua = nearest(sc.a);
    const ub = nearest(sc.b);
    if (ua && ub && ua !== ub) {
      const sp = Math.max(180, Number(sc.sp) || 250);
      const direct = haversineKm(cityByName.get(ua), cityByName.get(ub));
      const km = Math.max(Number(sc.km) || direct * 1.1, direct);
      addEdge(ua, ub, {
        weight: km / (sp * 0.82) + 0.05,
        km,
        sp,
        line: sc.n || "",
        seg: "",
        year: sc.y || 0,
        isConnector: true,
      });
    }
  }

  return { adj, cityByName };
}

/**
 * Dijkstra shortest travel-time route finder between any two cities in the 284-city HSR graph.
 */
export function findShortestRailRoute(graph, originName, destName) {
  if (!graph || !graph.adj.has(originName) || !graph.adj.has(destName)) {
    return { found: false, origin: originName, dest: destName };
  }
  if (originName === destName) {
    return {
      found: true,
      origin: originName,
      dest: destName,
      cities: [originName],
      corridors: [],
      hops: 0,
      totalKm: 0,
      estHours: 0,
      maxSpeed: 0,
    };
  }

  const dist = new Map([[originName, 0]]);
  const prev = new Map();
  const visited = new Set();

  while (true) {
    let bestNode = null;
    let bestDist = Infinity;
    for (const [node, d] of dist.entries()) {
      if (!visited.has(node) && d < bestDist) {
        bestDist = d;
        bestNode = node;
      }
    }
    if (!bestNode || bestNode === destName) break;
    visited.add(bestNode);

    const neighbors = graph.adj.get(bestNode) || [];
    for (const edge of neighbors) {
      if (visited.has(edge.to)) continue;
      const alt = bestDist + edge.weight;
      if (alt < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, alt);
        prev.set(edge.to, { from: bestNode, edge });
      }
    }
  }

  if (!prev.has(destName)) {
    return { found: false, origin: originName, dest: destName };
  }

  const cities = [];
  const rawEdges = [];
  let cur = destName;
  while (cur && cur !== originName) {
    cities.push(cur);
    const step = prev.get(cur);
    if (!step) break;
    rawEdges.push(step.edge);
    cur = step.from;
  }
  cities.push(originName);
  cities.reverse();
  rawEdges.reverse();

  const corridors = [];
  const seenCorridors = new Set();
  let totalKm = 0;
  let maxSpeed = 0;
  for (const e of rawEdges) {
    totalKm += e.km || 0;
    if ((e.sp || 0) > maxSpeed) maxSpeed = e.sp;
    if (e.line && !seenCorridors.has(e.line)) {
      seenCorridors.add(e.line);
      corridors.push(e.line);
    }
  }

  return {
    found: true,
    origin: originName,
    dest: destName,
    cities,
    corridors,
    hops: rawEdges.length,
    totalKm: Math.round(totalKm),
    estHours: Number(dist.get(destName).toFixed(1)),
    maxSpeed,
  };
}
