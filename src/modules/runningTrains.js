import { beijingClock, formatCall, makeSchedule, normalizeTrainCode, suggestTrainRuns } from "../data/runningSchedule.js?v=20261216f";
import { getLang, onLanguageChange, t } from "../utils/i18n.js?v=20261216f";
import { createLiveDelayClient } from "../data/liveDelayClient.js?v=20261216f";
import { createRunningMap } from "./runningMap.js?v=20261216f";
import { sonifier } from "./sonification.js?v=20261216f";

const displayDate = (iso) => iso.replaceAll("-", ".");
const snapshotDate = (version) =>
  `${version.slice(0, 4)}-${version.slice(4, 6)}-${version.slice(6, 8)}`;

function formatUnixClock(sec) {
  if (!sec || !Number.isFinite(sec)) return "--:--:--";
  const local = new Date(sec * 1000 + 8 * 3600000);
  return local.toISOString().slice(11, 19);
}

/**
 * Native Dual-Mode Live Delay & Scheduled Train Running Map
 * - Live Mode ("live"): Merges yupiao.info /api/delay/live full snapshot + since=<rev> incremental
 *   delay patches directly onto our own GTFS train geometry & Orbital dark telemetry canvas.
 * - Schedule Mode ("plan"): Pure offline GTFS timetable position estimation (zero network needed).
 */
export function initRunningTrains(china, cities) {
  const el = (id) => document.getElementById(id);
  const dialog = el("runningDialog");
  if (!dialog) return null;

  const mapStatus = el("runMapStatus");
  const formStatus = el("runSearchStatus");
  const replay = el("runReplay");
  const liveBanner = el("runLiveBanner");
  const filterGroup = el("runFilterGroup");
  const query = el("runQuery");
  const matches = el("runMatches");
  const sidebar = dialog.querySelector(".run-sidebar");
  const tr = (zh, en, fr) => ({ zh, en, fr })[getLang()];
  let suggestions = [];
  let activeOption = -1;
  let searchMiss = false;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  let feed = null;
  let loading = null;
  let schedule = null;
  let map = null;
  let timer = null;
  let mode = "live"; // "live" (native yupiao live delay) | "plan" (pure GTFS schedule)
  let filterKey = "all"; // "all" | "delayed" | "liveOnly"
  let allPoints = [];
  let visiblePoints = [];
  let currentRuns = [];
  let minute = 0;
  let lastLocationTick = null;
  let selectedCode = "";
  let preferBack = null;
  let selectedRun = null;
  let useSnapshot = false;

  function notice(node, value) {
    if (!node) return;
    if (node.textContent !== value) node.textContent = value;
    if (node.hidden !== !value) node.hidden = !value;
  }

  const liveClient = createLiveDelayClient(() => {
    if (dialog.open) update(true);
  });

  async function getFeed() {
    if (feed) return feed;
    if (!loading) {
      const embedded = el("runningTimetable");
      loading = (
        embedded
          ? Promise.resolve().then(() => JSON.parse(embedded.textContent))
          : fetch("./public/data/running-trains.json?v=20261216f").then((response) => {
              if (!response.ok) throw new Error("Timetable unavailable");
              return response.json();
            })
      )
        .then((data) => {
          schedule = makeSchedule(data);
          feed = data;
          return data;
        })
        .finally(() => {
          loading = null;
        });
    }
    return loading;
  }

  function isLiveActive() {
    return mode === "live" && !useSnapshot && liveClient.state.status === "ok";
  }

  function updateLiveBanner() {
    const st = liveClient.state;
    const obsEl = el("runObsTime");
    const refreshBtn = el("btnRunRefresh");
    if (refreshBtn) refreshBtn.hidden = mode !== "live" || useSnapshot;

    const scheduled = mode !== "live" || useSnapshot;
    dialog.classList.toggle("is-scheduled", scheduled);
    const legendTitle = dialog.querySelector(".run-legend em");
    const legendLabel = t(scheduled ? "run.legSched" : "run.legOnTime");
    if (legendTitle && legendTitle.textContent !== legendLabel) legendTitle.textContent = legendLabel;
    const title = scheduled ? tr("全国动车组图定运行图", "Scheduled train map", "Carte des horaires") : t("run.title");
    if (el("runHeading").textContent !== title) el("runHeading").textContent = title;
    if (el("runMap").getAttribute("aria-label") !== title) el("runMap").setAttribute("aria-label", title);
    const kicker = dialog.querySelector(".run-head-kicker");
    const source = scheduled ? "GTFS // SCHEDULED POSITIONS" : "LIVE TELEMETRY // REAL-TIME RAIL RADAR";
    if (kicker && kicker.textContent !== source) kicker.textContent = source;
    if (scheduled) {
      if (obsEl) obsEl.textContent = tr("图定模式 · 离线时刻表", "Scheduled · Offline timetable", "Prévisions · Horaires hors ligne");
      notice(liveBanner, "");
      return;
    }

    if (st.status === "loading") {
      if (obsEl) obsEl.textContent = "正在同步全国正晚点实况…";
      notice(liveBanner, "");
    } else if (st.status === "ok") {
      const obsClock = st.bjTime ? st.bjTime.slice(11, 19) : formatUnixClock(st.ts);
      if (obsEl) obsEl.textContent = `实况观测 ${obsClock} · rev ${st.rev}`;
      notice(liveBanner, st.errorMsg || "");
    } else {
      if (obsEl) obsEl.textContent = "已自动回退图定推算";
      notice(liveBanner, st.errorMsg || "实况暂不可达，已自动回退图定位置");
    }
  }

  function displayRun(point, run) {
    const detail = el("runDetail");
    if (!detail) return;
    detail.hidden = !run;
    if (!run) return;

    const liveActive = isLiveActive();
    const live = liveActive ? run.live : null;
    const calls = live ? live.adjCalls : run.calls;
    const schedCalls = run.calls;
    const first = calls[0];
    const last = calls.at(-1);
    const origin = feed.stations[first[0]][0];
    const terminus = feed.stations[last[0]][0];

    let left = first;
    let right = last;
    let leftSched = schedCalls[0];
    let rightSched = schedCalls.at(-1);
    let leftIdx = 0;
    let leftLabel = "始发站";
    let rightLabel = "终到站";
    let stateText = "";
    let stateTone = "frost";

    if (live && live.stop) {
      stateText = "实况停运";
      stateTone = "crimson";
    } else if (point) {
      leftIdx = point.leg;
      left = calls[leftIdx];
      right = calls[leftIdx + 1];
      leftSched = schedCalls[leftIdx];
      rightSched = schedCalls[leftIdx + 1];
      leftLabel = point.dwell ? "停靠站" : "上一站";
      rightLabel = "下一站";
      const baseState = point.dwell ? "停站中" : left[3] ? "站间运行" : "站间示意";
      if (live) {
        const dlR = Math.round(point.delayMin || 0);
        if (dlR >= 15) {
          stateText = `实况晚点 +${dlR}分 · ${baseState}`;
          stateTone = "crimson";
        } else if (dlR >= 6) {
          stateText = `实况晚点 +${dlR}分 · ${baseState}`;
          stateTone = "amber";
        } else if (dlR >= 1) {
          stateText = `实况微晚 +${dlR}分 · ${baseState}`;
          stateTone = "mint";
        } else {
          stateText = `实况正点 · ${baseState}`;
          stateTone = "mint";
        }
      } else {
        stateText = `图定推算 · ${baseState}`;
      }
    } else {
      const t = minute + run.back * 1440;
      const done = t >= last[1];
      const base = done ? "已终到" : "尚未发车";
      if (live && Math.round(live.dl) >= 6) {
        stateText = `实况晚点 +${Math.round(live.dl)}分 · ${base}`;
        stateTone = live.dl >= 15 ? "crimson" : "amber";
      } else {
        stateText = live ? `实况正点 · ${base}` : `图定推算 · ${base}`;
        stateTone = live ? "mint" : "frost";
      }
    }

    el("runNumber").textContent = run.code;
    const stateEl = el("runState");
    stateEl.textContent = stateText;
    stateEl.className = `run-state-badge tone-${stateTone}`;
    el("runRoute").textContent = `${origin} → ${terminus}`;
    el("runFromLabel").textContent = leftLabel;
    el("runToLabel").textContent = rightLabel;
    el("runFrom").textContent = feed.stations[left[0]][0];
    el("runTo").textContent = feed.stations[right[0]][0];

    const depStr = formatCall(left[2]);
    const depSchedStr = formatCall(leftSched[2]);
    el("runDepart").textContent =
      live && depStr !== depSchedStr ? `${depStr} (原 ${depSchedStr})` : depStr;

    const arrStr = formatCall(right[1]);
    const arrSchedStr = formatCall(rightSched[1]);
    el("runArrive").textContent =
      live && arrStr !== arrSchedStr ? `${arrStr} (原 ${arrSchedStr})` : arrStr;

    // Optional live wicket & observation metadata row
    const metaEl = el("runLiveMeta");
    if (metaEl) {
      const parts = [];
      if (live) {
        const wicket = live.wickets[leftIdx] || live.wickets[Math.min(leftIdx + 1, live.wickets.length - 1)];
        if (wicket) parts.push(`检票口：${wicket}`);
        if (live.obs && live.obs[1]) {
          parts.push(`最近观测：${live.obs[1]} ${formatUnixClock(live.obs[0]).slice(0, 5)}`);
        }
        parts.push(`匹配停站 ${live.matchedStops}/${calls.length}`);
      } else if (mode === "live") {
        parts.push("当前车次暂无大屏实况记录，按图定推算");
      }
      metaEl.textContent = parts.join(" · ");
      metaEl.hidden = !parts.length;
    }
  }

  function applyFilter(points) {
    if (!isLiveActive() || filterKey === "all") return points;
    if (filterKey === "delayed") return points.filter((p) => p.isLive && p.delayMin >= 6);
    if (filterKey === "liveOnly") return points.filter((p) => p.isLive);
    return points;
  }

  function choose(run, locate = false) {
    hideMatches();
    searchMiss = false;
    selectedCode = run.code;
    preferBack = run.back;
    selectedRun = run;
    query.value = run.code;
    notice(formStatus, "");
    const point = allPoints.find((p) => p.run === run);
    if (locate && map) {
      if (point) map.locate(point);
      else map.fitRoute(run);
    }
    if (map) map.render(visiblePoints, run, isLiveActive());
    displayRun(point, run);
    if (window.matchMedia("(pointer: coarse)").matches) query.blur();
    revealInSidebar(el("runDetail"));
    sonifier.playHubLock(12);
  }

  function revealInSidebar(node) {
    if (!sidebar || !node) return;
    const outer = sidebar.getBoundingClientRect();
    const rect = node.getBoundingClientRect();
    if (rect.top < outer.top) {
      sidebar.scrollTop += rect.top - outer.top - 6;
    } else if (rect.bottom > outer.bottom) {
      sidebar.scrollTop += Math.min(rect.top - outer.top - 6, rect.bottom - outer.bottom + 8);
    }
  }

  function setFilter(key) {
    filterKey = key;
    filterGroup?.querySelectorAll("[data-run-filter]").forEach((button) => {
      const active = button.dataset.runFilter === key;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    visiblePoints = applyFilter(allPoints);
  }

  function hideMatches() {
    suggestions = [];
    activeOption = -1;
    matches.hidden = true;
    query.setAttribute("aria-expanded", "false");
    query.removeAttribute("aria-activedescendant");
  }

  function chooseMatch(run) {
    if (!run) return;
    if (filterKey !== "all") setFilter("all");
    choose(run, true);
  }

  function showMatches() {
    hideMatches();
    if (searchMiss && !query.value.trim()) {
      searchMiss = false;
      update(true);
    }
    notice(formStatus, "");
    if (!feed || !map) return;
    suggestions = suggestTrainRuns(currentRuns, query.value, allPoints);
    if (!suggestions.length) return;
    matches.replaceChildren(...suggestions.map((run, index) => {
      const option = document.createElement("button");
      option.type = "button";
      option.tabIndex = -1;
      option.id = "run-match-" + index;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");
      const code = document.createElement("b");
      code.textContent = run.code;
      const start = feed.stations[run.calls[0][0]][0];
      const end = feed.stations[run.calls.at(-1)[0]][0];
      option.append(code, document.createTextNode(`${start} → ${end}`));
      option.addEventListener("mousedown", (event) => event.preventDefault());
      option.addEventListener("click", () => chooseMatch(run));
      return option;
    }));
    matches.hidden = false;
    query.setAttribute("aria-expanded", "true");
    const room = sidebar?.clientHeight || 0;
    const row = matches.firstElementChild.offsetHeight;
    // Preserve the query field while revealing as many complete choices as fit.
    const n = Math.min(matches.children.length, Math.max(1, Math.floor((room - query.offsetHeight - 22) / row)));
    revealInSidebar(matches.children[n - 1]);
  }

  query.addEventListener("input", showMatches);
  query.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Tab") return hideMatches();
    if (event.key === "Escape" && !matches.hidden) {
      event.preventDefault();
      event.stopPropagation();
      hideMatches();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (matches.hidden) showMatches();
    if (!suggestions.length) return;
    event.preventDefault();
    const count = suggestions.length;
    const forward = event.key === "ArrowDown";
    activeOption = activeOption < 0 ? (forward ? 0 : count - 1) : (activeOption + (forward ? 1 : -1) + count) % count;
    [...matches.children].forEach((node, i) => node.setAttribute("aria-selected", String(i === activeOption)));
    const option = matches.children[activeOption];
    query.setAttribute("aria-activedescendant", option.id);
    revealInSidebar(option);
  });
  dialog.addEventListener("click", (event) => {
    if (!matches.contains(event.target) && !event.target.closest("#runSearch")) hideMatches();
  });
  setFilter("all");

  function update(force = false) {
    if (document.hidden || !dialog.open || !feed || !map) return;

    const now = beijingClock();
    const date = useSnapshot ? snapshotDate(feed.version) : now.date;
    const day = useSnapshot ? Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000) : now.day;

    el("runClock").textContent = now.clock;
    el("runClock").dateTime = `${date}T${now.clock}+08:00`;
    el("runDate").textContent = (useSnapshot ? "回看 " : "") + displayDate(date);
    updateLiveBanner();

    const tick = `${day}/${Math.floor((now.minute * 60) / (reduced.matches ? 5 : 1))}`;
    if (!force && tick === lastLocationTick) return;
    lastLocationTick = tick;
    minute = now.minute;

    currentRuns = schedule.runs(day);
    const liveActive = isLiveActive();
    let liveStats = { matchedCount: 0, delayedCount: 0, stoppedCount: 0 };
    if (liveActive) {
      liveStats = schedule.applyLiveMap(currentRuns, liveClient.state.runs, liveClient.state.version);
    }

    el("runEdition").textContent =
      `${displayDate(snapshotDate(feed.version))} 版 GTFS · 当日收录 ${schedule.todayCount.toLocaleString("zh-CN")} 班 G / D / C` +
      (liveActive ? ` · 实况对齐 ${liveStats.matchedCount.toLocaleString("zh-CN")} 班` : "");

    allPoints = [];
    let runningDelayed = 0;
    let runningLive = 0;
    for (const run of currentRuns) {
      const p = schedule.position(run, minute, liveActive);
      if (p) {
        allPoints.push(p);
        if (p.isLive) {
          runningLive++;
          if (p.delayMin >= 6) runningDelayed++;
        }
      }
    }

    visiblePoints = applyFilter(allPoints);

    el("runCount").textContent = allPoints.length.toLocaleString("zh-CN");
    const liveMatchEl = el("runLiveMatched");
    const delayCountEl = el("runDelayCount");
    const stopCountEl = el("runStopCount");
    if (liveMatchEl) liveMatchEl.textContent = liveActive ? String(runningLive) : "—";
    if (delayCountEl) delayCountEl.textContent = liveActive ? String(runningDelayed) : "—";
    if (stopCountEl) stopCountEl.textContent = liveActive ? String(liveStats.stoppedCount) : "—";

    if (filterGroup && filterGroup.hidden !== !liveActive) filterGroup.hidden = !liveActive;

    let message = "";
    if (!allPoints.length) {
      message = schedule.todayCount ? "此刻没有在途动车组" : "时刻表未收录这一天的班次";
    } else if (!visiblePoints.length && filterKey === "delayed") {
      message = "当前在途实况车次均未达 6 分钟以上晚点";
    } else if (!visiblePoints.length && filterKey === "liveOnly") {
      message = tr("暂无在途实况车次", "No observed trains in transit", "Aucun train observé en circulation");
    }
    notice(mapStatus, message);

    replay.hidden = Boolean(schedule.todayCount || allPoints.length) && !useSnapshot;
    replay.textContent = useSnapshot ? "返回今天" : `回看 ${displayDate(snapshotDate(feed.version))}`;

    if (searchMiss) {
      displayRun(null, null);
      map.render(visiblePoints, null, liveActive);
      return;
    }

    // Preserve user selection or auto-select an interesting active train (delayed train in live mode, or flagship G train)
    const filtering = liveActive && filterKey !== "all";
    let chosen =
      visiblePoints.find((p) => p.run.code === selectedCode && p.run.back === preferBack) ??
      visiblePoints.find((p) => p.run.code === selectedCode);

    if ((!selectedCode || (filtering && !chosen)) && visiblePoints.length) {
      if (liveActive && runningDelayed > 0) {
        chosen = visiblePoints.find((p) => p.isLive && p.delayMin >= 10) ?? visiblePoints.find((p) => p.isLive && p.delayMin >= 6);
      }
      if (!chosen) {
        const flagship = ["G1", "G2", "G3", "G4", "G5", "G6", "G79", "G80"];
        chosen =
          flagship.map((code) => visiblePoints.find((p) => p.run.code === code)).find(Boolean) ??
          visiblePoints.find((p) => p.run.code.startsWith("G")) ??
          visiblePoints[0];
      }
      if (chosen) selectedCode = chosen.run.code;
    }

    selectedRun = chosen?.run ?? (filtering ? null : currentRuns.find((r) => r.code === selectedCode && !r.back)) ?? null;
    if (selectedRun) preferBack = selectedRun.back;

    displayRun(chosen, selectedRun);
    map.render(visiblePoints, selectedRun, liveActive);
  }

  function stopClock() {
    clearInterval(timer);
    timer = null;
  }

  function syncClock() {
    stopClock();
    if (!dialog.open || document.hidden || !map) return;
    update(true);
    timer = setInterval(() => update(false), 1000);
  }

  async function setMode(nextMode) {
    mode = nextMode === "plan" ? "plan" : "live";
    if (mode === "plan") setFilter("all");
    updateLiveBanner();
    el("runLiveButton")?.setAttribute("aria-pressed", String(mode === "live"));
    el("runPlanButton")?.setAttribute("aria-pressed", String(mode === "plan"));
    el("runLiveButton")?.classList.toggle("active", mode === "live");
    el("runPlanButton")?.classList.toggle("active", mode === "plan");

    try {
      await getFeed();
      if (!dialog.open) return;
      if (!map) map = createRunningMap(feed, china, cities, (run) => choose(run));
      if (mode === "live" && !useSnapshot) {
        liveClient.start(() => beijingClock().date);
      } else {
        liveClient.stop();
      }
      syncClock();
    } catch {
      notice(mapStatus, "时刻表数据加载失败，请重试");
    }
  }

  async function openMap(initialMode = "live", code = "") {
    if (dialog.open) return;
    dialog.showModal();
    if (code) query.value = code;
    await setMode(initialMode === "plan" || !navigator.onLine ? "plan" : "live");
    if (code && dialog.open && map && query.value === code) el("runSearch").requestSubmit();
  }

  // Trigger bindings
  for (const entry of document.querySelectorAll("[data-open-running]")) {
    entry.addEventListener("click", (e) => {
      e.preventDefault();
      openMap(entry.dataset.openRunning || "live");
    });
  }

  el("runLiveButton")?.addEventListener("click", () => setMode("live"));
  el("runPlanButton")?.addEventListener("click", () => setMode("plan"));
  el("btnRunRefresh")?.addEventListener("click", () => {
    liveClient.refresh(beijingClock().date);
  });

  if (filterGroup) {
    filterGroup.querySelectorAll("[data-run-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        searchMiss = false;
        notice(formStatus, "");
        setFilter(btn.dataset.runFilter || "all");
        if (!visiblePoints.some((point) => point.run === selectedRun)) {
          selectedCode = visiblePoints[0]?.run.code || "";
          preferBack = visiblePoints[0]?.run.back ?? null;
          query.value = "";
        }
        update(true);
      });
    });
  }

  el("runSearch")?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!feed || !map) return;
    if (activeOption >= 0) return chooseMatch(suggestions[activeOption]);
    const code = normalizeTrainCode(query.value);
    const point = allPoints.find((p) => p.run.code === code);
    const run = point?.run ?? currentRuns.find((r) => r.code === code && !r.back) ?? currentRuns.find((r) => r.code === code);
    if (run) return chooseMatch(run);
    hideMatches();
    searchMiss = true;
    selectedCode = "";
    selectedRun = preferBack = null;
    displayRun(null, null);
    map.render(visiblePoints, null, isLiveActive());
    const listed = feed.trips.some(([name]) => name === code);
    notice(formStatus, !code ? tr("请输入车次号", "Enter a train number", "Indiquez le numéro du train")
      : listed ? tr("所选日期无此班次", "No service on this date", "Aucun service à cette date")
      : tr("时刻表未收录该车次", "Train not in the timetable", "Train absent des horaires"));
    revealInSidebar(formStatus);
  });

  replay?.addEventListener("click", () => {
    hideMatches();
    query.value = "";
    setFilter("all");
    searchMiss = false;
    useSnapshot = !useSnapshot;
    selectedCode = "";
    notice(formStatus, "");
    if (useSnapshot) liveClient.stop();
    else if (mode === "live") liveClient.start(() => beijingClock().date);
    update(true);
  });

  document.addEventListener("visibilitychange", syncClock);
  reduced.addEventListener("change", syncClock);
  window.addEventListener("online", () => {
    if (dialog.open && mode === "live" && !useSnapshot) liveClient.start(() => beijingClock().date);
  });
  window.addEventListener("offline", () => {
    if (dialog.open && mode === "live") update(true);
  });

  dialog.addEventListener("close", () => {
    hideMatches();
    notice(formStatus, "");
    if (useSnapshot || searchMiss) {
      searchMiss = false;
      selectedCode = "";
      query.value = "";
    }
    setFilter("all");
    stopClock();
    liveClient.stop();
    useSnapshot = false;
  });
  onLanguageChange(() => { if (dialog.open) update(true); });

  // Auto-open if URL carries ?view=running
  const params = new URLSearchParams(window.location.search);
  if (params.get("view") === "running") {
    openMap(params.get("mode") === "plan" ? "plan" : "live");
  }

  return openMap;
}
