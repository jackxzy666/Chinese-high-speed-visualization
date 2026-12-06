import {
  FONT_SANS,
  fmtNum,
  matchSpeedTier,
} from "../data/loader.js?v=20261206b";
import { scrambleText } from "./motion.js?v=20261206b";
import { escapeHtml } from "../utils/safeDom.js?v=20261206b";

const TYPE_DOT = {
  干线: "#7AD8C5",
  区域连接: "#F4AE60",
  城际: "#5D706D",
};

const collator = new Intl.Collator("zh-CN", {
  numeric: true,
  sensitivity: "base",
});

export function initLedger(data) {
  const table = document.getElementById("ledgerTable");
  const tbody = document.getElementById("ledgerBody");
  const statusEl = document.getElementById("ledgerStatus");
  const countEl = document.getElementById("ledgerCount");

  const searchEl = document.getElementById("ledgerSearch");
  const typeEl = document.getElementById("ledgerType");
  const speedEl = document.getElementById("ledgerSpeed");
  const yearEl = document.getElementById("ledgerYear");

  const drawer = document.getElementById("inspectorDrawer");
  const closeDrawerBtn = document.getElementById("btnCloseDrawer");
  const pageInfoEl = document.getElementById("ledgerPageInfo");
  const prevPageBtn = document.getElementById("btnLedgerPrev");
  const nextPageBtn = document.getElementById("btnLedgerNext");
  const showAllBtn = document.getElementById("btnLedgerShowAll");

  const PAGE_SIZE = 18;
  let currentPage = 1;
  let showAllRows = false;
  let matchedSet = new Set();

  const years = [...new Set(data.L.map((d) => d.y).filter((y) => y > 0))].sort((a, b) => b - a);
  yearEl.innerHTML =
    `<option value="">全部年份</option>` +
    years.map((y) => `<option value="${y}">${y} 年</option>`).join("");

  let miniChart = null;
  let selectedTr = null;

  function ensureMiniChart() {
    if (miniChart) return;
    miniChart = window.echarts.init(document.getElementById("cMiniMap"));
    miniChart.setOption({
      backgroundColor: "transparent",
      textStyle: { fontFamily: FONT_SANS },
      geo: {
        map: "cn",
        roam: false,
        zoom: 1.15,
        center: [106, 35.5],
        itemStyle: {
          areaColor: "#0B1113",
          borderColor: "rgba(182, 212, 206, 0.22)",
          borderWidth: 0.75,
        },
        silent: true,
      },
      series: [
        { type: "lines", coordinateSystem: "geo", zlevel: 2, data: [] },
        { type: "scatter", coordinateSystem: "geo", zlevel: 3, data: [] },
      ],
    });
  }

  function closeDrawer() {
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
  }

  function openSegmentDrawer(idx, trEl) {
    const d = data.L[idx];
    if (!d) return;

    if (selectedTr) selectedTr.classList.remove("selected");
    selectedTr = trEl;
    if (selectedTr) selectedTr.classList.add("selected");

    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    ensureMiniChart();

    scrambleText(document.getElementById("previewTitle"), d.n, 360);
    document.getElementById("previewSub").textContent = d.s || `${d.st} — ${d.sd}`;
    document.getElementById("previewSpeed").textContent = `${d.sp} km/h`;
    document.getElementById("previewType").textContent = d.t;

    const via = d.sa && d.sb ? `${d.sa} → ${d.sb}` : `${d.st} → ${d.sd}`;
    const openDate = d.y + (d.m ? "-" + String(d.m).padStart(2, "0") : "");

    document.getElementById("previewSpecs").innerHTML = [
      { k: "起讫车站", v: via },
      { k: "所属省份", v: d.pv || "—" },
      { k: "区段里程", v: d.km ? `${d.km.toFixed(1)} km` : "—" },
      { k: "开通时间", v: openDate },
      { k: "数据置信度", v: d.cf || "—" },
      { k: "直线弦长", v: d.chord ? `${d.chord} km` : "—" },
    ]
      .map((item) => `<div><dt>${escapeHtml(item.k)}</dt><dd>${escapeHtml(item.v)}</dd></div>`)
      .join("");

    setTimeout(() => {
      miniChart.resize();
      if (d.d !== 0 && d.a && d.b) {
        const cx = (d.a[0] + d.b[0]) / 2;
        const cy = (d.a[1] + d.b[1]) / 2;
        const span = Math.max(Math.abs(d.a[0] - d.b[0]), Math.abs(d.a[1] - d.b[1]));
        const zoom = span > 8 ? 2.2 : span > 4 ? 3.2 : span > 1.5 ? 4.4 : 5.4;

        miniChart.setOption({
          geo: { center: [cx, cy], zoom },
          series: [
            {
              data: [
                {
                  coords: [d.a, d.b],
                  lineStyle: {
                    color: "#F4AE60",
                    width: 3,
                    curveness: 0.08,
                    shadowBlur: 12,
                    shadowColor: "#E58D35",
                  },
                },
              ],
            },
            {
              data: [
                {
                  name: d.sa || d.st,
                  value: d.a,
                  symbolSize: 7,
                  itemStyle: { color: "#FFFFFF", borderColor: "#F4AE60", borderWidth: 2 },
                  label: { show: true, formatter: d.sa || d.st, position: "top", color: "#EEF4F2", fontSize: 10 },
                },
                {
                  name: d.sb || d.sd,
                  value: d.b,
                  symbolSize: 7,
                  itemStyle: { color: "#F4AE60", borderColor: "#FFFFFF", borderWidth: 1.5 },
                  label: { show: true, formatter: d.sb || d.sd, position: "bottom", color: "#EEF4F2", fontSize: 10 },
                },
              ],
            },
          ],
        });
      } else {
        miniChart.setOption({
          geo: { center: [106, 35.5], zoom: 1.15 },
          series: [{ data: [] }, { data: [] }],
        });
      }
    }, 60);
  }

  closeDrawerBtn.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drawer.classList.contains("open")) closeDrawer();
  });

  // Persistent <tr> nodes for moveBefore() DOM reordering on sort
  const allRows = data.L.map((d, idx) => {
    const tr = document.createElement("tr");
    tr.dataset.idx = String(idx);
    const stations = d.sa && d.sb ? `${d.sa} → ${d.sb}` : `${d.st} → ${d.sd}`;
    const openDate = d.y + (d.m ? "-" + String(d.m).padStart(2, "0") : "");
    const openSort = d.y * 100 + (d.m || 0);

    tr.innerHTML =
      `<td>${escapeHtml(d.n)}</td>` +
      `<td class="td-muted">${escapeHtml(d.s || "—")}</td>` +
      `<td>${escapeHtml(stations)}</td>` +
      `<td class="td-muted">${escapeHtml(d.pv || "—")}</td>` +
      `<td class="td-num" data-value="${Number(d.km) || 0}">${d.km ? d.km.toFixed(1) : "—"}</td>` +
      `<td class="td-num" data-value="${Number(d.sp) || 0}">${escapeHtml(d.sp)}</td>` +
      `<td class="td-num" data-value="${openSort}">${escapeHtml(openDate)}</td>` +
      `<td><span class="type-tag"><i style="background:${TYPE_DOT[d.t] || "#5D706D"}"></i>${escapeHtml(d.t)}</span></td>` +
      `<td style="text-align:center"><span class="locate-pill">LOCATE</span></td>`;

    tr.addEventListener("click", () => openSegmentDrawer(idx, tr));
    return { tr, d, idx };
  });

  const frag = document.createDocumentFragment();
  for (const r of allRows) frag.appendChild(r.tr);
  tbody.appendChild(frag);

  function renderPage() {
    const orderedRows = [...tbody.rows];
    const visibleMatched = orderedRows.filter((tr) => matchedSet.has(tr));
    const total = visibleMatched.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    currentPage = Math.max(1, Math.min(currentPage, totalPages));

    const start = showAllRows ? 0 : (currentPage - 1) * PAGE_SIZE;
    const end = showAllRows ? total : start + PAGE_SIZE;

    let matchRank = 0;
    for (const tr of orderedRows) {
      if (!matchedSet.has(tr)) {
        tr.hidden = true;
      } else {
        tr.hidden = !(matchRank >= start && matchRank < end);
        matchRank++;
      }
    }

    if (pageInfoEl) {
      pageInfoEl.textContent = showAllRows
        ? `已展开全部 ${total} 条区段`
        : `第 ${currentPage} / ${totalPages} 页 · 每页 ${PAGE_SIZE} 条`;
    }
    if (prevPageBtn) {
      prevPageBtn.disabled = showAllRows || currentPage <= 1;
      prevPageBtn.hidden = showAllRows;
    }
    if (nextPageBtn) {
      nextPageBtn.disabled = showAllRows || currentPage >= totalPages;
      nextPageBtn.hidden = showAllRows;
    }
    if (showAllBtn) {
      showAllBtn.hidden = total <= PAGE_SIZE;
      showAllBtn.textContent = showAllRows ? "分页显示" : `展开全部 ${total} 条`;
    }
  }

  function applyFilter() {
    const q = searchEl.value.trim();
    const ft = typeEl.value;
    const fs = speedEl.value;
    const fy = yearEl.value;

    let visibleCount = 0;
    let totalKm = 0;
    matchedSet = new Set();

    for (const item of allRows) {
      const d = item.d;
      let match = true;
      if (ft && d.t !== ft) match = false;
      if (match && fs && !matchSpeedTier(d.sp, fs)) match = false;
      if (match && fy && String(d.y) !== fy) match = false;
      if (match && q) {
        const hay = `${d.n}${d.s || ""}${d.st || ""}${d.sd || ""}${d.sa || ""}${d.sb || ""}${d.pv || ""}`;
        if (!hay.includes(q)) match = false;
      }

      if (match) {
        matchedSet.add(item.tr);
        visibleCount++;
        totalKm += d.km || 0;
      }
    }

    currentPage = 1;
    countEl.textContent = `${visibleCount} 条区段 · 合计 ${fmtNum(Math.round(totalKm))} km`;
    renderPage();
  }

  function reorderRows(orderedTrs) {
    const hasMoveBefore = typeof tbody.moveBefore === "function";
    for (const row of orderedTrs) {
      if (hasMoveBefore) tbody.moveBefore(row, null);
      else tbody.appendChild(row);
    }
  }

  function sortBy(button) {
    const th = button.closest("th");
    if (!th) return;
    const direction = th.getAttribute("aria-sort") === "ascending" ? "descending" : "ascending";
    for (const cell of table.tHead.rows[0].cells) cell.removeAttribute("aria-sort");
    th.setAttribute("aria-sort", direction);

    const colIdx = th.cellIndex;
    const type = th.dataset.type || "text";
    const factor = direction === "ascending" ? 1 : -1;

    const rows = [...tbody.rows];
    const keyed = rows.map((row) => {
      const cell = row.cells[colIdx];
      const raw = cell.dataset.value ?? cell.textContent.trim();
      return { row, val: type === "number" ? Number(raw) : raw };
    });

    keyed.sort((a, b) =>
      factor * (type === "number" ? a.val - b.val : collator.compare(a.val, b.val))
    );

    reorderRows(keyed.map((k) => k.row));
    currentPage = 1;
    renderPage();
    statusEl.textContent = `已按${button.textContent.trim()}${
      direction === "ascending" ? "升序" : "降序"
    }排列`;
  }

  table.addEventListener("command", (event) => {
    if (event.command === "--sort") sortBy(event.source);
  });

  if (!("commandForElement" in HTMLButtonElement.prototype)) {
    for (const btn of table.tHead.querySelectorAll('button[command="--sort"]')) {
      btn.addEventListener("click", () => sortBy(btn));
    }
  }

  if (prevPageBtn) {
    prevPageBtn.addEventListener("click", () => {
      currentPage--;
      renderPage();
    });
  }
  if (nextPageBtn) {
    nextPageBtn.addEventListener("click", () => {
      currentPage++;
      renderPage();
    });
  }
  if (showAllBtn) {
    showAllBtn.addEventListener("click", () => {
      showAllRows = !showAllRows;
      currentPage = 1;
      renderPage();
    });
  }

  searchEl.addEventListener("input", applyFilter);
  typeEl.addEventListener("change", applyFilter);
  speedEl.addEventListener("change", applyFilter);
  yearEl.addEventListener("change", applyFilter);

  applyFilter();

  return {
    resize: () => miniChart?.resize(),
  };
}
