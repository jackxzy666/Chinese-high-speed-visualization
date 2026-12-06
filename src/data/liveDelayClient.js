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
const MAX_RUN_ENTRIES = 50000;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function safeShortString(val, maxLen = 64) {
  return typeof val === "string" ? val.slice(0, maxLen) : "";
}

function isSafeRunEntry(rk, val) {
  return typeof rk === "string" && rk.length > 0 && rk.length <= 48 && !FORBIDDEN_KEYS.has(rk) && val != null && typeof val === "object" && !Array.isArray(val);
}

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
    if (payload.runs && typeof payload.runs === "object" && !Array.isArray(payload.runs)) {
      let count = 0;
      for (const [rk, val] of Object.entries(payload.runs)) {
        if (count >= MAX_RUN_ENTRIES) break;
        if (isSafeRunEntry(rk, val)) {
          runs.set(rk, val);
          count++;
        }
      }
    }
    const ts = Number.isFinite(Number(payload.ts)) ? Number(payload.ts) : 0;
    const stale = checkStale(ts);
    state = {
      status: stale ? "stale" : "ok",
      date: safeShortString(payload.date, 16) || dateStr,
      rev: Number.isFinite(Number(payload.rev)) && Number(payload.rev) > 0 ? Number(payload.rev) : 1,
      version: ++version,
      ts,
      bjTime: safeShortString(payload.bj_time, 32),
      stats: payload.stats && typeof payload.stats === "object" && !Array.isArray(payload.stats) ? payload.stats : null,
      runs,
      errorMsg: stale ? "实况快照超过 45 分钟未更新，已回退图定推算" : "",
      lastFetchAt: Date.now(),
    };
  }

  function applyPatch(payload) {
    const pDate = safeShortString(payload.date, 16);
    if (pDate && state.date && pDate !== state.date) return "resync";
    const nextRev = Number.isFinite(Number(payload.rev)) ? Number(payload.rev) : 0;
    if (nextRev === state.rev) {
      state.lastFetchAt = Date.now();
      if (Number.isFinite(Number(payload.ts))) state.ts = Number(payload.ts);
      if (payload.bj_time) state.bjTime = safeShortString(payload.bj_time, 32);
      return "noop";
    }
    if (Number(payload.base_rev) !== state.rev) return "resync";

    if (payload.runs && typeof payload.runs === "object" && !Array.isArray(payload.runs)) {
      for (const [rk, val] of Object.entries(payload.runs)) {
        if (FORBIDDEN_KEYS.has(rk) || rk.length === 0 || rk.length > 48) continue;
        if (val === null) state.runs.delete(rk);
        else if (isSafeRunEntry(rk, val) && state.runs.size < MAX_RUN_ENTRIES) state.runs.set(rk, val);
      }
    }
    state.rev = nextRev;
    state.version = ++version;
    if (payload.ts != null && Number.isFinite(Number(payload.ts))) state.ts = Number(payload.ts);
    if (payload.bj_time) state.bjTime = safeShortString(payload.bj_time, 32);
    if (payload.stats && typeof payload.stats === "object" && !Array.isArray(payload.stats)) state.stats = payload.stats;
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
