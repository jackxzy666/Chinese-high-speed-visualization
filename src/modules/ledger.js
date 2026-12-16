import {
  FONT_SANS,
  fmtNum,
  matchSpeedTier,
  shortCityName,
} from "../data/loader.js?v=20261216f";
import { scrambleText } from "./motion.js?v=20261216f";
import { escapeHtml } from "../utils/safeDom.js?v=20261216f";

import { displayCityName, getLang, onLanguageChange } from "../utils/i18n.js?v=20261216f";
import { hasConsistentEndpoints } from "../algorithms/topology.js?v=20261216f";

function normalizeSearch(text) {
  return text.normalize("NFKC").toLowerCase().replace(/[’']/g, "");
}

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
  const prevSegmentBtn = document.getElementById("btnPrevSegment");
  const nextSegmentBtn = document.getElementById("btnNextSegment");
  const positionEl = document.getElementById("previewPosition");
  const mapEl = document.getElementById("cMiniMap");
  const mapState = document.getElementById("previewMapState");
  const pageInfoEl = document.getElementById("ledgerPageInfo");
  const prevPageBtn = document.getElementById("btnLedgerPrev");
  const nextPageBtn = document.getElementById("btnLedgerNext");
  const showAllBtn = document.getElementById("btnLedgerShowAll");

  const resetBtn = document.getElementById("btnLedgerReset");
  const emptyEl = document.getElementById("ledgerEmpty");
  const wrapper = table.closest(".table-wrapper");
  const cityByName = new Map(data.C.map((city) => [city.n, city]));
  const trLabel = (zh, en, fr) => ({ zh, en, fr })[getLang()];
  const PAGE_SIZE = 18;
  let currentPage = 1;
  let showAllRows = false;
  let matchedSet = new Set();
  let orderedMatches = [];
  const consistent = data.L.map((d) => hasConsistentEndpoints(d, cityByName));
  const hasMap = (d, idx) => consistent[idx] && d.d !== 0 && Boolean(d.a && d.b);
  const typeLabel = (type) => ({
    "干线": trLabel("干线", "Trunk", "Axe"),
    "城际": trLabel("城际", "Intercity", "Interville"),
    "区域连接": trLabel("区域连接", "Regional", "Régional"),
  })[type] || type;

  const years = [...new Set(data.L.map((d) => d.y).filter((y) => y > 0))].sort((a, b) => b - a);
  yearEl.innerHTML =
    `<option value="">全部年份</option>` +
    years.map((y) => `<option value="${y}">${y} 年</option>`).join("");

  let miniChart = null;
  let selectedTr = null;

  function ensureMiniChart() {
    if (miniChart) return;
    miniChart = window.echarts.init(mapEl);
    miniChart.setOption({
      animation: false,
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
        { type: "lines", coordinateSystem: "geo", silent: true, zlevel: 2, data: [] },
        { type: "scatter", coordinateSystem: "geo", silent: true, zlevel: 3, data: [] },
      ],
    });
  }

  let miniFrame = 0;
  function closeDrawer(restoreFocus = true) {
    if (!drawer.classList.contains("open")) return;
    cancelAnimationFrame(miniFrame);
    const trigger = selectedTr?.querySelector("button");
    trigger?.setAttribute("aria-expanded", "false");
    if (restoreFocus && trigger && !selectedTr.hidden) {
      trigger.focus({ preventScroll: true });
      const box = selectedTr.getBoundingClientRect();
      const top = document.querySelector(".topbar").offsetHeight + 10;
      if (box.top < top || box.bottom > window.innerHeight - 10) {
        window.scrollBy({ top: box.top - (window.innerHeight + top - box.height) / 2, behavior: "instant" });
      }
    } else if (drawer.contains(document.activeElement)) document.activeElement.blur();
    selectedTr?.classList.remove("selected");
    selectedTr = null;
    drawer.inert = true;
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
  }

  function openSegmentDrawer(idx, trEl, stepping = false) {
    const d = data.L[idx];
    if (!d) return;

    if (!stepping) window.dispatchEvent(new CustomEvent("crh:open-panel", { detail: "ledger" }));
    selectedTr?.querySelector("button")?.setAttribute("aria-expanded", "false");
    selectedTr?.classList.remove("selected");
    selectedTr = trEl;
    const position = orderedMatches.indexOf(trEl);
    if (!showAllRows && trEl.hidden) {
      currentPage = Math.floor(position / PAGE_SIZE) + 1;
      renderPage();
    }
    positionEl.textContent = `${position + 1} / ${orderedMatches.length}`;
    prevSegmentBtn.disabled = position <= 0;
    nextSegmentBtn.disabled = position >= orderedMatches.length - 1;
    selectedTr?.classList.add("selected");
    selectedTr?.querySelector("button")?.setAttribute("aria-expanded", "true");
    drawer.inert = false;
    drawer.scrollTop = 0;
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    if (!stepping || !drawer.contains(document.activeElement) || document.activeElement.disabled) {
      closeDrawerBtn.focus({ preventScroll: true });
    }

    mapEl.hidden = !hasMap(d, idx);
    mapState.classList.toggle("is-unmapped", mapEl.hidden);
    mapState.textContent = !consistent[idx]
      ? trLabel("站点所属城市待核，暂不显示连线", "City assignment pending verification", "Ville de rattachement à vérifier")
      : mapEl.hidden
      ? trLabel("此区段暂无可展示的端点连线", "No segment geometry available", "Tracé de ce tronçon indisponible")
      : trLabel("区段端点连线示意", "Schematic endpoint connection", "Liaison schématique des extrémités");

    scrambleText(document.getElementById("previewTitle"), d.n, 360);
    document.getElementById("previewSub").textContent = d.s || `${d.st} — ${d.sd}`;
    document.getElementById("previewSpeed").textContent = `${d.sp} km/h`;
    document.getElementById("previewType").textContent = typeLabel(d.t);

    const via = d.sa && d.sb ? `${d.sa} → ${d.sb}` : `${d.st} → ${d.sd}`;
    const openDate = d.y + (d.m ? "-" + String(d.m).padStart(2, "0") : "");

    document.getElementById("previewSpecs").innerHTML = [
      { k: trLabel("起讫车站", "Stations", "Gares"), v: via },
      { k: trLabel("所属省份", "Provinces", "Provinces"), v: d.pv || "—" },
      { k: trLabel("区段里程", "Length", "Longueur"), v: d.km ? `${d.km.toFixed(1)} km` : "—" },
      { k: trLabel("开通时间", "Opened", "Ouverture"), v: openDate },
      { k: trLabel("数据置信度", "Confidence", "Fiabilité"), v: ({ 高: trLabel("高", "High", "Élevée"), 中: trLabel("中", "Medium", "Moyenne") })[d.cf] || "—" },
      { k: trLabel("直线弦长", "Straight-line distance", "Distance directe"), v: d.chord ? `${d.chord} km` : "—" },
      ...(!consistent[idx] ? [{ k: trLabel("路径计算", "Routing", "Itinéraires"), v: trLabel("站点所属城市待核，暂不计入", "Excluded pending city verification", "Hors calcul en attente de vérification") }] : []),
    ]
      .map((item) => `<div><dt>${escapeHtml(item.k)}</dt><dd>${escapeHtml(item.v)}</dd></div>`)
      .join("");

    renderMiniMap();
  }

  function renderMiniMap() {
    cancelAnimationFrame(miniFrame);
    if (!selectedTr || mapEl.hidden) return;
    const d = data.L[selectedTr.dataset.idx];
    ensureMiniChart();
    miniFrame = requestAnimationFrame(() => {
      miniChart.resize();
      const cx = (d.a[0] + d.b[0]) / 2;
      const cy = (d.a[1] + d.b[1]) / 2;
      const [ax, ay] = miniChart.convertToPixel("geo", d.a);
      const [bx, by] = miniChart.convertToPixel("geo", d.b);
      const fit = Math.min(
        miniChart.getWidth() * 0.48 / Math.max(0.01, Math.abs(ax - bx)),
        miniChart.getHeight() * 0.42 / Math.max(0.01, Math.abs(ay - by))
      );
      const zoom = Math.max(1.15, Math.min(24, miniChart.getOption().geo[0].zoom * fit));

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
                label: { show: true, formatter: d.sa || d.st, position: ay <= by ? "top" : "bottom", color: "#EEF4F2", fontSize: 11.5 },
              },
              {
                name: d.sb || d.sd,
                value: d.b,
                symbolSize: 7,
                itemStyle: { color: "#F4AE60", borderColor: "#FFFFFF", borderWidth: 1.5 },
                label: { show: true, formatter: d.sb || d.sd, position: ay <= by ? "bottom" : "top", color: "#F4AE60", fontSize: 11.5 },
              },
            ],
          },
        ],
      });
    });
  }

  function stepSegment(delta) {
    const row = orderedMatches[orderedMatches.indexOf(selectedTr) + delta];
    if (row) openSegmentDrawer(Number(row.dataset.idx), row, true);
  }

  prevSegmentBtn.addEventListener("click", () => stepSegment(-1));
  nextSegmentBtn.addEventListener("click", () => stepSegment(1));
  closeDrawerBtn.addEventListener("click", () => closeDrawer());
  window.addEventListener("crh:open-panel", (event) => {
    if (event.detail !== "ledger") closeDrawer(false);
  });
  document.addEventListener("click", (event) => {
    if (!drawer.contains(event.target) && !tbody.contains(event.target)) closeDrawer(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && drawer.classList.contains("open") && !document.querySelector("dialog[open]")) {
      event.preventDefault();
      closeDrawer();
    }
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
      `<td style="text-align:center"><button type="button" class="locate-pill" aria-controls="inspectorDrawer" aria-expanded="false"></button></td>`;

    tr.addEventListener("click", () => openSegmentDrawer(idx, tr));
    const names = [d.st, d.sd].filter(Boolean).flatMap((city) =>
      ["en", "fr"].map((lang) => displayCityName(shortCityName(city), lang)));
    const searchText = normalizeSearch([d.n, d.s, d.st, d.sd, d.sa, d.sb, d.pv, ...names].filter(Boolean).join(" "));
    return { tr, d, idx, searchText, stations };
  });

  const frag = document.createDocumentFragment();
  for (const r of allRows) frag.appendChild(r.tr);
  tbody.appendChild(frag);

  function translateLedger() {
    const headers = trLabel(
      ["线路名称", "开通区段", "起讫车站", "所在省份", "里程 km", "时速", "开通时间", "类型", "定位"],
      ["Line", "Segment", "Stations", "Province", "km", "km/h", "Opened", "Type", "View"],
      ["Ligne", "Tronçon", "Gares", "Province", "km", "km/h", "Ouverture", "Type", "Voir"]
    );
    [...table.tHead.rows[0].cells].forEach((cell, i) => {
      (cell.querySelector("button") || cell).firstChild.textContent = headers[i];
    });
    for (const { tr, d, idx, stations } of allRows) {
      const button = tr.querySelector(".locate-pill");
      button.textContent = hasMap(d, idx) ? trLabel("定位", "Map", "Carte") : trLabel("详情", "Info", "Infos");
      button.setAttribute("aria-label", `${button.textContent} ${d.n} · ${stations}`);
      tr.querySelector(".type-tag").lastChild.textContent = typeLabel(d.t);
    }
    table.caption.textContent = trLabel("中国高速铁路 357 条线路区段台账", "357 high-speed rail segments", "357 tronçons à grande vitesse");
    typeEl.options[0].textContent = trLabel("全部类型", "All types", "Tous types");
    for (const option of [...typeEl.options].slice(1)) option.textContent = typeLabel(option.value);
    speedEl.options[0].textContent = trLabel("全部时速", "All speeds", "Vitesses");
    yearEl.options[0].textContent = trLabel("全部年份", "All years", "Années");
    for (const option of [...yearEl.options].slice(1)) option.textContent = option.value + trLabel(" 年", "", "");
    prevSegmentBtn.textContent = trLabel("← 上一段", "← Previous", "← Précédent");
    nextSegmentBtn.textContent = trLabel("下一段 →", "Next →", "Suivant →");
    closeDrawerBtn.setAttribute("aria-label", trLabel("关闭定位抽屉", "Close details", "Fermer les détails"));
  }

  function renderPage(revealFirst = false) {
    const orderedRows = [...tbody.rows];
    orderedMatches = orderedRows.filter((tr) => matchedSet.has(tr));
    const total = orderedMatches.length;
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

    emptyEl.hidden = total !== 0;
    wrapper.hidden = total === 0;
    if (selectedTr?.hidden) closeDrawer(false);
    if (pageInfoEl) {
      const range = `${start + 1}–${Math.min(total, end)}`;
      pageInfoEl.textContent = !total ? "" : showAllRows || total <= PAGE_SIZE
        ? trLabel(`共 ${total} 条区段`, `All ${total} segments`, `${total} tronçons`)
        : trLabel(`第 ${currentPage} / ${totalPages} 页 · 第 ${range} 条`, `Page ${currentPage} / ${totalPages} · ${range}`, `Page ${currentPage} / ${totalPages} · ${range}`);
    }
    const paging = total > PAGE_SIZE && !showAllRows;
    if (prevPageBtn) {
      prevPageBtn.disabled = showAllRows || currentPage <= 1;
      prevPageBtn.hidden = !paging;
      prevPageBtn.textContent = trLabel("上一页", "Previous", "Précédent");
    }
    if (nextPageBtn) {
      nextPageBtn.disabled = showAllRows || currentPage >= totalPages;
      nextPageBtn.hidden = !paging;
      nextPageBtn.textContent = trLabel("下一页", "Next", "Suivant");
    }
    if (showAllBtn) {
      showAllBtn.hidden = total <= PAGE_SIZE;
      showAllBtn.textContent = showAllRows ? trLabel("分页显示", "Paginate", "Paginer")
        : trLabel(`展开全部 ${total} 条`, `All ${total}`, `Tout (${total})`);
    }
    if (revealFirst && total) {
      statusEl.textContent = pageInfoEl.textContent;
      wrapper.focus({ preventScroll: true });
      if (wrapper.getBoundingClientRect().top < document.querySelector(".topbar").offsetHeight) {
        wrapper.scrollIntoView({ block: "start", behavior: "instant" });
      }
    }
  }

  function applyFilter(keepPage = false) {
    const terms = normalizeSearch(searchEl.value.trim()).split(/[\s→、,，/]+/).filter(Boolean);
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
      if (match && terms.some((term) => !item.searchText.includes(term))) match = false;

      if (match) {
        matchedSet.add(item.tr);
        visibleCount++;
        totalKm += d.km || 0;
      }
    }

    if (keepPage !== true) currentPage = 1;
    resetBtn.disabled = !(searchEl.value || ft || fs || fy);
    const count = trLabel(`${visibleCount} 条区段 · 合计`, `${visibleCount} segments ·`, `${visibleCount} tronçons ·`);
    countEl.textContent = `${count} ${fmtNum(Math.round(totalKm))} km`;
    statusEl.textContent = countEl.textContent;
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
    const name = button.textContent.trim();
    const asc = direction === "ascending";
    statusEl.textContent = trLabel(
      `已按${name}${asc ? "升序" : "降序"}排列`,
      `Sorted by ${name}, ${asc ? "ascending" : "descending"}`,
      `Tri par ${name}, ordre ${asc ? "croissant" : "décroissant"}`
    );
  }

  table.addEventListener("command", (event) => {
    if (event.command === "--sort") sortBy(event.source);
  });

  // Native focus scrolling can leave a sortable header under the sticky action column.
  table.tHead.addEventListener("focusin", (event) => {
    const cell = event.target.closest("th");
    if (!cell || !cell.cellIndex || wrapper.scrollWidth <= wrapper.clientWidth) return;
    const row = cell.parentElement;
    const left = row.firstElementChild.getBoundingClientRect().right;
    const right = row.lastElementChild.getBoundingClientRect().left;
    const bounds = cell.getBoundingClientRect();
    if (bounds.left >= left - 1 && bounds.right <= right + 1) return;
    let anchor = cell;
    while (anchor.cellIndex > 1 && getComputedStyle(anchor).scrollSnapAlign === "none") {
      anchor = anchor.previousElementSibling;
    }
    wrapper.scrollLeft += anchor.getBoundingClientRect().left - left;
  });

  if (!("commandForElement" in HTMLButtonElement.prototype)) {
    for (const btn of table.tHead.querySelectorAll('button[command="--sort"]')) {
      btn.addEventListener("click", () => sortBy(btn));
    }
  }

  if (prevPageBtn) {
    prevPageBtn.addEventListener("click", () => {
      currentPage--;
      renderPage(true);
    });
  }
  if (nextPageBtn) {
    nextPageBtn.addEventListener("click", () => {
      currentPage++;
      renderPage(true);
    });
  }
  if (showAllBtn) {
    showAllBtn.addEventListener("click", () => {
      showAllRows = !showAllRows;
      currentPage = 1;
      renderPage(true);
    });
  }

  resetBtn.addEventListener("click", () => {
    for (const field of [searchEl, typeEl, speedEl, yearEl]) field.value = "";
    wrapper.scrollLeft = 0;
    applyFilter();
    searchEl.focus({ preventScroll: true });
  });
  onLanguageChange(() => { translateLedger(); applyFilter(true); });

  searchEl.addEventListener("input", applyFilter);
  typeEl.addEventListener("change", applyFilter);
  speedEl.addEventListener("change", applyFilter);
  yearEl.addEventListener("change", applyFilter);

  translateLedger();
  applyFilter();

  return { resize: renderMiniMap };
}
