const DAY_MS = 86400000;
const BEIJING_OFFSET = 8 * 3600000;

export function normalizeTrainCode(value) {
  return String(value || "").normalize("NFKC").toUpperCase().replace(/\s+/g, "").replace(/次$/, "");
}

// A cross-midnight service can occur twice. Prefer the current trip, then
// today's departure. Exact train numbers precede longer prefixes.
export function suggestTrainRuns(runs, value, activePoints = [], limit = 5) {
  const prefix = normalizeTrainCode(value);
  if (!/^[GDC]\d*$/.test(prefix)) return [];
  const matches = new Map();
  const add = (run) => {
    if (!matches.has(run.code) && run.code.startsWith(prefix)) matches.set(run.code, run);
  };
  for (const point of activePoints) add(point.run);
  for (const run of runs) if (!run.back) add(run);
  for (const run of runs) if (run.back) add(run);
  return [...matches.values()]
    .sort((a, b) => a.code.length - b.code.length || a.code.localeCompare(b.code))
    .slice(0, limit);
}

export function beijingClock(epoch = Date.now()) {
  const local = new Date(epoch + BEIJING_OFFSET);
  const iso = local.toISOString();
  return {
    day: Math.floor(local.getTime() / DAY_MS),
    date: iso.slice(0, 10),
    clock: iso.slice(11, 19),
    minute:
      local.getUTCHours() * 60 +
      local.getUTCMinutes() +
      (local.getUTCSeconds() + local.getUTCMilliseconds() / 1000) / 60,
  };
}

export function dayToDate(day) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

export function formatCall(minute) {
  if (minute == null || !Number.isFinite(minute)) return "--:--";
  const rounded = Math.round(minute);
  const days = Math.floor(rounded / 1440);
  const rem = ((rounded % 1440) + 1440) % 1440;
  const clock = `${String(Math.floor(rem / 60)).padStart(2, "0")}:${String(rem % 60).padStart(2, "0")}`;
  return days === 0 ? clock : days > 0 ? (days === 1 ? `次日 ${clock}` : `+${days}日 ${clock}`) : `前日 ${clock}`;
}

function normStationName(name) {
  return String(name || "").trim().replace(/站$/, "");
}

/**
 * Order-preserving matching of yupiao entry.s stop delays onto GTFS run.calls.
 * Uses exact DP alignment when a loop train visits a station name more than once.
 */
function matchStopEntries(calls, stations, entryS) {
  const n = calls.length;
  const matched = new Array(n).fill(null);
  if (!Array.isArray(entryS) || !entryS.length || !n) return matched;

  const callNames = calls.map((c) => normStationName(stations[c[0]]?.[0]));
  const byName = new Map();
  let hasDup = false;
  for (let i = 0; i < n; i++) {
    const nm = callNames[i];
    if (byName.has(nm)) hasDup = true;
    else byName.set(nm, i);
  }

  if (!hasDup) {
    for (const item of entryS) {
      if (!item) continue;
      const idx = byName.get(normStationName(item[0]));
      if (idx !== undefined) matched[idx] = item;
    }
    return matched;
  }

  // Loop / repeated station DP: maximize ordered match count, preferring arr==null at origin & dep==null at terminus
  const m = entryS.length;
  const dp = Array.from({ length: m + 1 }, () => new Int16Array(n + 1));
  const pick = Array.from({ length: m }, () => new Int8Array(n));
  for (let p = m - 1; p >= 0; p--) {
    const it = entryS[p];
    const itName = it ? normStationName(it[0]) : "";
    for (let q = n - 1; q >= 0; q--) {
      let best = Math.max(dp[p + 1][q], dp[p][q + 1]);
      let take = 0;
      if (it && itName === callNames[q]) {
        const bonus = (it[1] == null && q === 0 ? 2 : 0) + (it[2] == null && q === n - 1 ? 2 : 0) + 10;
        const cand = bonus + dp[p + 1][q + 1];
        if (cand >= best) {
          best = cand;
          take = 1;
        }
      }
      dp[p][q] = best;
      pick[p][q] = take;
    }
  }
  let p = 0;
  let q = 0;
  while (p < m && q < n) {
    if (pick[p][q]) {
      matched[q] = entryS[p];
      p++;
      q++;
    } else if (dp[p + 1][q] >= dp[p][q + 1]) {
      p++;
    } else {
      q++;
    }
  }
  return matched;
}

/**
 * Build a strictly monotonic live-delay-adjusted schedule overlay for a single GTFS run.
 */
export function buildLiveOverlay(run, entry, stations) {
  if (!entry) return null;
  const calls = run.calls;
  const n = calls.length;
  const isStopped = Boolean(entry.stop);
  const fbDl = typeof entry.dl === "number" && Number.isFinite(entry.dl) ? entry.dl : 0;
  const rawObs =
    Array.isArray(entry.obs) && entry.obs.length >= 2 && Number.isFinite(+entry.obs[0]) && +entry.obs[0] > 0
      ? [+entry.obs[0], String(entry.obs[1] || "")]
      : null;

  const matched = matchStopEntries(calls, stations, entry.s);
  const arrDl = new Array(n).fill(null);
  const depDl = new Array(n).fill(null);
  const flags = new Uint8Array(n);
  const wickets = new Array(n).fill(null);
  const hitIdx = [];
  let bestObsTs = 0;
  let bestObsSt = "";

  for (let i = 0; i < n; i++) {
    const it = matched[i];
    if (!it) continue;
    const ad = it[1] != null && Number.isFinite(+it[1]) ? +it[1] : null;
    const dd = it[2] != null && Number.isFinite(+it[2]) ? +it[2] : null;
    flags[i] = it[3] != null ? +it[3] : 0;
    wickets[i] = it[4] ? String(it[4]) : null;
    if (it[5] != null && Number.isFinite(+it[5]) && +it[5] > 0 && +it[5] >= bestObsTs) {
      bestObsTs = +it[5];
      bestObsSt = stations[calls[i][0]]?.[0] || "";
    }
    if (ad != null || dd != null) {
      arrDl[i] = ad != null ? ad : dd;
      depDl[i] = dd != null ? dd : ad;
      hitIdx.push(i);
    }
  }

  if (!hitIdx.length) {
    for (let i = 0; i < n; i++) {
      arrDl[i] = fbDl;
      depDl[i] = fbDl;
    }
  } else {
    const first = hitIdx[0];
    const last = hitIdx[hitIdx.length - 1];
    for (let i = 0; i < first; i++) {
      arrDl[i] = arrDl[first];
      depDl[i] = arrDl[first];
    }
    for (let i = last + 1; i < n; i++) {
      arrDl[i] = depDl[last];
      depDl[i] = depDl[last];
    }
    for (let k = 0; k < hitIdx.length - 1; k++) {
      const p = hitIdx[k];
      const q = hitIdx[k + 1];
      if (q - p <= 1) continue;
      const tp = calls[p][2];
      const tq = calls[q][1];
      const span = tq - tp;
      const dp0 = depDl[p];
      const aq1 = arrDl[q];
      for (let i = p + 1; i < q; i++) {
        const ua = span > 0 ? Math.max(0, Math.min(1, (calls[i][1] - tp) / span)) : (i - p) / (q - p);
        const ud = span > 0 ? Math.max(0, Math.min(1, (calls[i][2] - tp) / span)) : (i - p) / (q - p);
        arrDl[i] = Math.round((dp0 + ua * (aq1 - dp0)) * 10) / 10;
        depDl[i] = Math.round((dp0 + ud * (aq1 - dp0)) * 10) / 10;
      }
    }
  }

  // Strictly monotonic adjusted calls: [stationIdx, adjArr, adjDep, pathId]
  const adjCalls = new Array(n);
  const effArrDl = new Float64Array(n);
  const effDepDl = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const [stIdx, a0, d0, pathId] = calls[i];
    let a = a0 + arrDl[i];
    let d = d0 + depDl[i];
    if (i > 0) {
      const prevD = adjCalls[i - 1][2];
      const schedGap = a0 - calls[i - 1][2];
      const minGap = schedGap <= 0 ? 0 : Math.min(0.5, schedGap);
      if (a < prevD + minGap) a = prevD + minGap;
    }
    if (d < a) d = a;
    adjCalls[i] = [stIdx, a, d, pathId];
    effArrDl[i] = a - a0;
    effDepDl[i] = d - d0;
  }

  return {
    stop: isStopped,
    dl: fbDl,
    matchedStops: hitIdx.length,
    adjCalls,
    effArrDl,
    effDepDl,
    flags,
    wickets,
    obs: rawObs || (bestObsTs > 0 ? [bestObsTs, bestObsSt] : null),
  };
}

/**
 * Lookup live delay entry for a GTFS run by `<codePart>|<startDate>`.
 */
export function lookupDelayEntry(delayRunsMap, run) {
  if (!delayRunsMap || !delayRunsMap.size) return null;
  const direct = delayRunsMap.get(`${run.code}|${run.startDate}`);
  if (direct) return direct;
  if (run.code.includes("/")) {
    for (const part of run.code.split("/")) {
      const found = delayRunsMap.get(`${part}|${run.startDate}`);
      if (found) return found;
    }
  }
  return null;
}

export function makeSchedule(feed) {
  const startDay = Math.floor(Date.parse(feed.start + "T00:00:00Z") / DAY_MS);
  const services = feed.services.map((dates) => new Set(dates));
  const latestArrival = feed.trips.reduce((n, [, , calls]) => Math.max(n, calls.at(-1)[1]), 0);
  const lookback = Math.floor(latestArrival / 1440);
  const paths = feed.paths.map((flat) => {
    const lengths = new Float64Array(flat.length / 2);
    for (let i = 2; i < flat.length; i += 2) {
      const lonScale = Math.cos(((flat[i + 1] + flat[i - 1]) * Math.PI) / 360000);
      lengths[i / 2] =
        lengths[i / 2 - 1] + Math.hypot((flat[i] - flat[i - 2]) * lonScale, flat[i + 1] - flat[i - 1]);
    }
    return { flat, lengths };
  });

  let lastDay;
  let servicesForDay;
  let scheduledToday;

  function runs(day) {
    if (day === lastDay) return servicesForDay;
    lastDay = day;
    scheduledToday = 0;
    servicesForDay = [];
    for (const [code, service, calls] of feed.trips) {
      for (let back = 0; back <= lookback; back++) {
        if (back && calls.at(-1)[1] <= back * 1440) break;
        if (!services[service].has(day - startDay - back)) continue;
        if (back === 0) scheduledToday++;
        servicesForDay.push({
          code,
          calls,
          back,
          startDate: dayToDate(day - back),
          live: null,
          liveRev: -1,
        });
      }
    }
    return servicesForDay;
  }

  function applyLiveMap(dayRuns, delayRunsMap, rev) {
    let matchedCount = 0;
    let delayedCount = 0;
    let stoppedCount = 0;
    for (const run of dayRuns) {
      if (run.liveRev !== rev) {
        const entry = lookupDelayEntry(delayRunsMap, run);
        run.live = entry ? buildLiveOverlay(run, entry, feed.stations) : null;
        run.liveRev = rev;
      }
      if (run.live) {
        matchedCount++;
        if (run.live.stop) stoppedCount++;
        else if (run.live.dl >= 6) delayedCount++;
      }
    }
    return { matchedCount, delayedCount, stoppedCount };
  }

  function position(run, minute, useLive = false) {
    const live = useLive ? run.live : null;
    if (live && live.stop) return null;

    const t = minute + run.back * 1440;
    const calls = live ? live.adjCalls : run.calls;
    if (t < calls[0][2] || t >= calls.at(-1)[1]) return null;

    let low = 0;
    let high = calls.length - 1;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (calls[mid][1] <= t) low = mid;
      else high = mid;
    }

    const leg = low;
    const left = calls[leg];
    const right = calls[leg + 1];
    const a = feed.stations[left[0]];

    let delayMin = 0;
    if (live) {
      if (t < left[2]) {
        delayMin = live.effDepDl[leg];
      } else {
        const span = Math.max(1, right[1] - left[2]);
        const u = Math.max(0, Math.min(1, (t - left[2]) / span));
        delayMin = live.effDepDl[leg] + u * (live.effArrDl[leg + 1] - live.effDepDl[leg]);
      }
    }

    const isLive = Boolean(live);
    if (t < left[2]) {
      return {
        run,
        leg,
        dwell: true,
        x: a[1],
        y: a[2],
        isLive,
        delayMin,
        calls,
      };
    }

    const ratio = (t - left[2]) / Math.max(1, right[1] - left[2]);
    const id = left[3];
    if (!id) {
      const b = feed.stations[right[0]];
      return {
        run,
        leg,
        dwell: false,
        x: a[1] + (b[1] - a[1]) * ratio,
        y: a[2] + (b[2] - a[2]) * ratio,
        isLive,
        delayMin,
        calls,
      };
    }

    const { flat, lengths } = paths[Math.abs(id) - 1];
    const target = lengths.at(-1) * (id > 0 ? ratio : 1 - ratio);
    low = 0;
    high = lengths.length - 1;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (lengths[mid] <= target) low = mid;
      else high = mid;
    }
    const u = (target - lengths[low]) / (lengths[high] - lengths[low] || 1);
    return {
      run,
      leg,
      dwell: false,
      x: flat[2 * low] + (flat[2 * high] - flat[2 * low]) * u,
      y: flat[2 * low + 1] + (flat[2 * high + 1] - flat[2 * low + 1]) * u,
      isLive,
      delayMin,
      calls,
    };
  }

  return {
    runs,
    applyLiveMap,
    position,
    get todayCount() {
      return scheduledToday;
    },
  };
}
