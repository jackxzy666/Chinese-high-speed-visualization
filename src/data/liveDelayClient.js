/**
 * Native Yupiao Live Delay API Client
 * Fetches full snapshot (`GET /api/delay/live?date=YYYY-MM-DD`) then polls incremental
 * patches (`&since=<rev>`), handling rev-gap full resync, entry deletions (`null`),
 * staleness detection, and graceful offline fallback.
 */

const LIVE_API_BASE = "https://www.yupiao.info/api/delay/live";
const POLL_INTERVAL_MS = 60000;
const STALE_THRESHOLD_MS = 45 * 60 * 1000; // 45 min
const FETCH_TIMEOUT_MS = 12000;

export function createLiveDelayClient(onUpdate) {
  let version = 0;
  let state = {
    status: "idle", // "idle" | "loading" | "ok" | "offline" | "error" | "stale"
    date: "",
    rev: 0,
    version: 0,
    ts: 0,
    bjTime: "",
    stats: null,
    runs: new Map(),
    errorMsg: "",
    lastFetchAt: 0,
  };

  let pollTimer = null;
  let active = false;
  let seq = 0;
  let abortCtrl = null;

  function emit() {
    if (typeof onUpdate === "function") onUpdate(state);
  }

  function checkStale(tsSec) {
    if (!tsSec || !Number.isFinite(tsSec)) return false;
    return Date.now() - tsSec * 1000 > STALE_THRESHOLD_MS;
  }

  async function fetchJson(url) {
    if (abortCtrl) abortCtrl.abort();
    abortCtrl = new AbortController();
    const timer = setTimeout(() => abortCtrl.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        mode: "cors",
        cache: "no-store",
        signal: abortCtrl.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function applyFull(payload, dateStr) {
    const runs = new Map();
    if (payload.runs && typeof payload.runs === "object") {
      for (const [rk, val] of Object.entries(payload.runs)) {
        if (val != null) runs.set(rk, val);
      }
    }
    const ts = Number(payload.ts) || 0;
    const stale = checkStale(ts);
    state = {
      status: stale ? "stale" : "ok",
      date: payload.date || dateStr,
      rev: Number(payload.rev) || 1,
      version: ++version,
      ts,
      bjTime: payload.bj_time || "",
      stats: payload.stats || null,
      runs,
      errorMsg: stale ? "实况快照超过 45 分钟未更新，已回退图定推算" : "",
      lastFetchAt: Date.now(),
    };
  }

  function applyPatch(payload) {
    if (payload.date && state.date && payload.date !== state.date) return "resync";
    const nextRev = Number(payload.rev) || 0;
    if (nextRev === state.rev) {
      state.lastFetchAt = Date.now();
      if (payload.ts) state.ts = Number(payload.ts);
      if (payload.bj_time) state.bjTime = payload.bj_time;
      return "noop";
    }
    if (Number(payload.base_rev) !== state.rev) return "resync";

    if (payload.runs && typeof payload.runs === "object") {
      for (const [rk, val] of Object.entries(payload.runs)) {
        if (val === null) state.runs.delete(rk);
        else state.runs.set(rk, val);
      }
    }
    state.rev = nextRev;
    state.version = ++version;
    if (payload.ts != null) state.ts = Number(payload.ts);
    if (payload.bj_time) state.bjTime = payload.bj_time;
    if (payload.stats) state.stats = payload.stats;
    state.lastFetchAt = Date.now();
    state.status = checkStale(state.ts) ? "stale" : "ok";
    state.errorMsg = state.status === "stale" ? "实况快照已过期，已回退图定推算" : "";
    return "patched";
  }

  async function sync(dateOrFn, forceFull = false) {
    const dateStr = typeof dateOrFn === "function" ? dateOrFn() : dateOrFn;
    const mySeq = ++seq;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      state = {
        ...state,
        status: "offline",
        errorMsg: "当前离线，已自动显示图定推算位置",
      };
      emit();
      return;
    }

    const needFull = forceFull || state.status !== "ok" || state.date !== dateStr || !state.rev;
    if (needFull) {
      state = { ...state, status: "loading", errorMsg: "" };
      emit();
    }

    const url = needFull
      ? `${LIVE_API_BASE}?date=${encodeURIComponent(dateStr)}`
      : `${LIVE_API_BASE}?date=${encodeURIComponent(dateStr)}&since=${encodeURIComponent(state.rev)}`;

    try {
      const payload = await fetchJson(url);
      if (mySeq !== seq) return;
      if (!payload || typeof payload !== "object") throw new Error("Empty payload");

      if (payload.mode === "patch" && !needFull) {
        const res = applyPatch(payload);
        if (res === "resync") {
          await sync(dateStr, true);
          return;
        }
      } else {
        applyFull(payload, dateStr);
      }
      emit();
    } catch (err) {
      if (mySeq !== seq || err?.name === "AbortError") return;
      // Preserve existing valid snapshot if transient incremental poll failed, otherwise fall back cleanly
      if (state.status === "ok" && !checkStale(state.ts) && !forceFull) {
        state.errorMsg = "增量轮询受限，沿用上次实况快照";
      } else {
        state = {
          ...state,
          status: "error",
          errorMsg: "实况接口暂不可达，已自动回退图定推算",
        };
      }
      emit();
    }
  }

  function start(dateStr) {
    active = true;
    clearInterval(pollTimer);
    sync(dateStr, false);
    pollTimer = setInterval(() => {
      if (active && !document.hidden) sync(dateStr, false);
    }, POLL_INTERVAL_MS);
  }

  function stop() {
    active = false;
    clearInterval(pollTimer);
    pollTimer = null;
    if (abortCtrl) {
      abortCtrl.abort();
      abortCtrl = null;
    }
  }

  return {
    start,
    stop,
    refresh: (dateStr) => sync(dateStr, true),
    get state() {
      return state;
    },
  };
}
