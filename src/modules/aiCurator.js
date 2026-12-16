import {
  buildRailGraph,
  buildReachabilityIndex,
  computeTopologyMetrics,
  findShortestRailRoute,
} from "../algorithms/topology.js?v=20261216f";
import { shortCityName } from "../data/loader.js?v=20261216f";
import { normalizeTrainCode } from "../data/runningSchedule.js?v=20261216f";
import { sonifier } from "./sonification.js?v=20261216f";
import { renderSafeBold } from "../utils/safeDom.js?v=20261216f";
import { displayCityName, getLang, onLanguageChange } from "../utils/i18n.js?v=20261216f";

const QUICK_PROMPTS_BY_LANG = {
  zh: [
    { label: "成都 → 苏州路径", query: "从成都到苏州高铁怎么走？" },
    { label: "成都 4h 生活圈", query: "从成都出发 4 小时能抵达哪些城市？" },
    { label: "郑州为何全国 #1", query: "郑州为什么是全国第一高铁枢纽？" },
    { label: "胡焕庸线与东盟陆桥", query: "高铁如何跨越胡焕庸线并连通东盟？" },
    { label: "CR400AF 三维工程", query: "复兴号 CR400AF 采用了哪些工程技术？" },
    { label: "智艺共生 AI 共创", query: "AI 如何与双作者协同共创这件交互艺术装置？" },
  ],
  en: [
    { label: "Chengdu → Suzhou", query: "Route from Chengdu to Suzhou" },
    { label: "Chengdu 4h Circle", query: "Chengdu 4-hour living circle" },
    { label: "Why Zhengzhou #1", query: "Zhengzhou national #1 hub" },
    { label: "Hu Line & ASEAN", query: "Hu Line and China-ASEAN corridor" },
    { label: "CR400AF 3D CAD", query: "CR400AF 3D engineering" },
    { label: "Human × AI Lineage", query: "How do human co-authors and AI collaborate?" },
  ],
  fr: [
    { label: "Chengdu → Suzhou", query: "Itinéraire de Chengdu à Suzhou" },
    { label: "Pékin ↔ Shanghai", query: "Trajet Pékin à Shanghai" },
    { label: "Pivot de Zhengzhou", query: "Pourquoi Zhengzhou est le pôle #1 ?" },
    { label: "Ligne Hu & ASEAN", query: "Ligne Hu et corridor Chine-ASEAN" },
    { label: "CR400AF 3D CAO", query: "Ingénierie 3D du CR400AF" },
    { label: "Co-création IA", query: "Comment les co-auteurs et l'IA co-créent l'installation ?" },
  ],
};

// Multilingual aliases for major hubs & international cities (EN / FR / Pinyin)
const INTL_CITY_ALIASES = {
  changzhou: "常州市",
  dalian: "大连市",
  beijing: "北京市",
  peking: "北京市",
  pékin: "北京市",
  pekin: "北京市",
  shanghai: "上海市",
  zhengzhou: "郑州市",
  chengdu: "成都市",
  tchengdou: "成都市",
  wuhan: "武汉市",
  guangzhou: "广州市",
  canton: "广州市",
  shenzhen: "深圳市",
  xian: "西安市",
  "xi'an": "西安市",
  chongqing: "重庆市",
  nanjing: "南京市",
  nankin: "南京市",
  hangzhou: "杭州市",
  suzhou: "苏州市",
  hefei: "合肥市",
  kunming: "昆明市",
  guiyang: "贵阳市",
  lanzhou: "兰州市",
  nanning: "南宁市",
  harbin: "哈尔滨市",
  changsha: "长沙市",
  tianjin: "天津市",
  jinan: "济南市",
  qingdao: "青岛市",
  xiamen: "厦门市",
  fuzhou: "福州市",
  guilin: "桂林市",
  dali: "大理白族自治州",
  lhasa: "拉萨市",
  lhassa: "拉萨市",
  haikou: "海口市",
  sanya: "三亚市",
  urumqi: "乌鲁木齐市",
  shenyang: "沈阳市",
  changchun: "长春市",
  taiyuan: "太原市",
  shijiazhuang: "石家庄市",
  nanchang: "南昌市",
  hohhot: "呼和浩特市",
  yinchuan: "银川市",
  xining: "西宁市",
  hongkong: "香港特别行政区",
  "hong kong": "香港特别行政区",
};

/**
 * 「智艺共生」AI Curatorial Narrator, 284-City Live Pathfinder & Co-Creation Drawer
 * Deterministic 100% offline engine combining:
 * - 32×32 travel-time matrix (estimated hub-to-hub travel)
 * - 284-city weighted Dijkstra shortest rail pathfinder (data.C + data.L + data.SC)
 * - Full ZH / EN / FR trilingual query recognition & curatorial responses
 */
export function initAiCurator(data, hooks = {}) {
  const drawer = document.getElementById("aiCuratorDrawer");
  const openBtn = document.getElementById("btnAiCurator");
  const closeBtn = document.getElementById("btnCloseAiCurator");
  if (!drawer || !openBtn) return null;

  const tabBtns = [...drawer.querySelectorAll("[data-ai-tab]")];
  const tabPanels = {
    narrator: document.getElementById("aiTabNarrator"),
    provenance: document.getElementById("aiTabProvenance"),
  };
  const chipsHost = document.getElementById("aiPromptChips");
  const feedEl = document.getElementById("aiChatFeed");
  const formEl = document.getElementById("aiCuratorForm");
  const inputEl = document.getElementById("aiCuratorInput");

  const answerQuery = createCuratorResponses(data, hooks);
  const exchanges = [];

  function appendExchange(question, res) {
    if (!feedEl) return;
    const card = document.createElement("article");
    card.className = "ai-msg";
    const qEl = document.createElement("div");
    qEl.className = "ai-msg-q";
    const badge = document.createElement("span");
    badge.textContent = "Q";
    qEl.append(badge, document.createTextNode(question));
    const aEl = document.createElement("div");
    aEl.className = "ai-msg-a";
    const tag = document.createElement("div");
    tag.className = "mono ai-msg-tag";
    tag.textContent = res.tag;
    const title = document.createElement("h4");
    title.textContent = res.title;
    const body = document.createElement("p");
    renderSafeBold(body, res.body);
    const actions = document.createElement("div");
    actions.className = "ai-msg-actions";
    for (const action of res.actions || []) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ai-action-btn mono";
      btn.textContent = action.label;
      btn.addEventListener("click", () => {
        closeDrawer();
        action.run?.();
      });
      actions.append(btn);
    }
    aEl.append(tag, title, body, actions);
    card.append(qEl, aEl);
    feedEl.append(card);
    // Start at the question when an answer is taller than the feed.
    if (feedEl.clientHeight) feedEl.scrollTop += card.getBoundingClientRect().top - feedEl.getBoundingClientRect().top;
  }

  function runQuestion(query) {
    const clean = String(query || "").trim();
    if (!clean) return;
    switchTab("narrator");
    exchanges.push(clean);
    appendExchange(clean, answerQuery(clean));
    sonifier.playHubLock(10);
  }

  function switchTab(key) {
    tabBtns.forEach((btn) => {
      const on = btn.dataset.aiTab === key;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", String(on));
      btn.tabIndex = on ? 0 : -1;
    });
    Object.entries(tabPanels).forEach(([name, el]) => {
      if (el) el.hidden = name !== key;
    });
  }

  function renderChips() {
    if (!chipsHost) return;
    const prompts = QUICK_PROMPTS_BY_LANG[getLang()] || QUICK_PROMPTS_BY_LANG.zh;
    chipsHost.replaceChildren();
    prompts.forEach((prompt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ai-chip";
      btn.textContent = prompt.label;
      btn.addEventListener("click", () => runQuestion(prompt.query));
      chipsHost.appendChild(btn);
    });
  }

  function welcome() {
    const examples = {
      zh: ["示例", "成都到重庆"],
      en: ["Example", "Chengdu to Chongqing"],
      fr: ["Exemple", "Chengdu à Chongqing"],
    };
    const [label, question] = examples[getLang()];
    appendExchange(`${label} · ${question}`, answerQuery(question));
  }

  function openDrawer() {
    window.dispatchEvent(new CustomEvent("crh:open-panel", { detail: "curator" }));
    drawer.inert = false;
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    openBtn.classList.add("active");
    openBtn.setAttribute("aria-expanded", "true");
    if (!feedEl?.children.length) welcome();
    const onPhone = window.matchMedia("(pointer: coarse)").matches;
    const first = !onPhone && !tabPanels.narrator?.hidden ? inputEl : closeBtn;
    first?.focus({ preventScroll: true });
  }

  function closeDrawer(restoreFocus = true) {
    if (!drawer.classList.contains("open")) return;
    if (restoreFocus) openBtn.focus({ preventScroll: true });
    else if (drawer.contains(document.activeElement)) document.activeElement.blur();
    drawer.inert = true;
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    openBtn.classList.remove("active");
    openBtn.setAttribute("aria-expanded", "false");
  }

  drawer.inert = true;
  switchTab("narrator");
  renderChips();
  onLanguageChange(() => {
    renderChips();
    if (!feedEl?.children.length) return;
    const bottom = feedEl.scrollHeight - feedEl.clientHeight - feedEl.scrollTop;
    feedEl.replaceChildren();
    welcome();
    for (const query of exchanges) appendExchange(query, answerQuery(query));
    feedEl.scrollTop = feedEl.scrollHeight - feedEl.clientHeight - bottom;
  });

  tabBtns.forEach((btn, i) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.aiTab));
    btn.addEventListener("keydown", (event) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, Home: -i, End: tabBtns.length - i - 1 }[event.key];
      if (step == null) return;
      event.preventDefault();
      const next = tabBtns[(i + step + tabBtns.length) % tabBtns.length];
      switchTab(next.dataset.aiTab);
      next.focus({ preventScroll: true });
    });
  });

  formEl?.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = inputEl?.value.trim();
    if (!value) return;
    inputEl.value = "";
    if (window.matchMedia("(pointer: coarse)").matches) inputEl.blur();
    runQuestion(value);
  });

  openBtn.addEventListener("click", () => drawer.classList.contains("open") ? closeDrawer() : openDrawer());
  closeBtn?.addEventListener("click", () => closeDrawer());
  window.addEventListener("crh:open-panel", (event) => {
    if (event.detail !== "curator") closeDrawer(false);
  });
  document.addEventListener("click", (event) => {
    if (drawer.contains(event.target) || openBtn.contains(event.target) ||
        event.target.closest?.('#btnLangToggle, [data-proxy-click="btnAiCurator"]')) return;
    closeDrawer(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && drawer.classList.contains("open") && !document.querySelector("dialog[open]")) {
      event.preventDefault();
      closeDrawer();
    }
  });
  return { open: openDrawer, close: closeDrawer, ask: runQuestion };
}

// Keep answer content, model selection and action targets testable without a browser.
export function createCuratorResponses(data, hooks = {}) {
  const reachIndex = buildReachabilityIndex(data);
  const railGraph = buildRailGraph(data);
  const cityMetaByName = new Map((data.C || []).map((c) => [c.n, c]));
  const topo2026 = computeTopologyMetrics(data, 2026, "all", "all");

  const capitalIdxByName = new Map();
  reachIndex.labels.forEach((full, idx) => capitalIdxByName.set(full, idx));

  // Build unified alias lookup across ALL 284 HSR cities + Lhasa + EN/FR aliases
  const zhAliases = new Map();
  const latinAliases = new Map();

  for (const c of data.C || []) {
    const short = shortCityName(c.n);
    zhAliases.set(c.n, c.n);
    if (short && short.length >= 2) zhAliases.set(short, c.n);
    // Short prefix for ethnic autonomous prefectures like 延边朝鲜族自治州 -> 延边
    if (c.n.includes("自治州") && short.length > 2) {
      const prefix = c.n.slice(0, 2);
      if (!zhAliases.has(prefix)) zhAliases.set(prefix, c.n);
    }
  }
  zhAliases.set("拉萨市", "拉萨市");
  zhAliases.set("拉萨", "拉萨市");
  zhAliases.set("呼市", "呼和浩特市");
  zhAliases.set("乌市", "乌鲁木齐市");

  for (const [alias, fullName] of Object.entries(INTL_CITY_ALIASES)) {
    latinAliases.set(alias.toLowerCase(), fullName);
  }

  const zhKeysSorted = [...zhAliases.keys()].sort((a, b) => b.length - a.length);
  const latinKeysSorted = [...latinAliases.keys()].sort((a, b) => b.length - a.length);

  function findMentionedCities(text) {
    const found = [];
    const seen = new Set();
    const raw = String(text || "");
    const lower = raw.toLowerCase().replace(/[’‘]/g, "'");
    const spans = [];

    for (const k of zhKeysSorted) {
      const pos = raw.indexOf(k);
      if (pos >= 0 && !spans.some(([left, right]) => pos < right && pos + k.length > left)) {
        spans.push([pos, pos + k.length]);
        const fullName = zhAliases.get(k);
        if (!seen.has(fullName)) {
          seen.add(fullName);
          found.push({
            pos,
            name: fullName,
            short: shortCityName(fullName),
            capIdx: capitalIdxByName.has(fullName) ? capitalIdxByName.get(fullName) : -1,
          });
        }
      }
    }

    for (const k of latinKeysSorted) {
      const pos = lower.indexOf(k);
      if (pos >= 0) {
        // Ensure word boundary for short Latin tokens
        const before = pos > 0 ? lower[pos - 1] : " ";
        const after = pos + k.length < lower.length ? lower[pos + k.length] : " ";
        if (/[a-z]/.test(before) || /[a-z]/.test(after)) continue;
        const fullName = latinAliases.get(k);
        if (!seen.has(fullName)) {
          seen.add(fullName);
          found.push({
            pos,
            name: fullName,
            short: shortCityName(fullName),
            capIdx: capitalIdxByName.has(fullName) ? capitalIdxByName.get(fullName) : -1,
          });
        }
      }
    }

    found.sort((a, b) => a.pos - b.pos);
    for (const city of found) city.short = displayCityName(city.short);
    return found;
  }

  function answerQuery(rawQuery) {
    const lang = getLang();
    const q = String(rawQuery || "").trim();
    const mentioned = findMentionedCities(q);

    // A matrix estimate and a shortest path on the segment graph are different models.
    if (mentioned.length >= 2) {
      const [a, b] = mentioned;
      const matrixH = reachIndex.matrix[a.capIdx]?.[b.capIdx];
      const hasMatrix = Number.isFinite(matrixH);
      const route = findShortestRailRoute(railGraph, a.name, b.name);
      const pair = `${a.short} → ${b.short}`;
      const tr = (zh, en, fr) => lang === "en" ? en : lang === "fr" ? fr : zh;
      const actions = [];
      if (!hasMatrix && !route.found) {
        return {
          tag: tr("资料覆盖范围", "DATA COVERAGE", "COUVERTURE DES DONNÉES"),
          title: pair,
          body: tr(
            "当前区段台账和时间矩阵缺少这组城市的完整连接。实际车次与换乘请查阅列车时刻表。",
            "The segment ledger and time matrix lack a complete connection for this pair. Check a timetable for services and transfers.",
            "Les données disponibles ne couvrent pas cette liaison. Consultez les horaires pour les trains et les correspondances."
          ),
          actions: [
            { label: tr("查看运行图 ↗", "Train map ↗", "Carte des trains ↗"), run: () => hooks.openRunningMap?.() },
            { label: tr("查看区段台账 →", "Segment ledger →", "Registre des tronçons →"), run: () => hooks.scrollToSection?.("ledger") },
          ],
        };
      }

      const hours = hasMatrix ? matrixH : route.estHours;
      const mins = Math.round(hours * 60);
      const duration = hasMatrix
        ? tr(`${mins >= 60 ? Math.floor(mins / 60) + " 小时" : ""}${mins % 60 ? (mins >= 60 ? " " : "") + (mins % 60) + " 分" : ""}`,
          `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`,
          `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} min`)
        : tr(`${hours.toFixed(1)} 小时`, `${hours.toFixed(1)} h`, `${hours.toFixed(1).replace(".", ",")} h`);
      const title = `${pair} · ${tr("约 ", "~", "≈ ")}${duration}`;
      if (hasMatrix && matrixH <= 4 && ["郑州市", "北京市", "上海市", "武汉市", "成都市", "广州市"].includes(a.name)) {
        actions.push({
          label: tr("生活圈定位抵达时刻 →", "Show arrival in the simulation →", "Voir l’arrivée simulée →"),
          run: () => hooks.focusLivingOrigin?.(a.name, matrixH, false, b.name),
        });
      }
      if (route.found) {
        actions.push({
          label: tr("在地图上点亮路径示意 →", "Show schematic route →", "Voir le tracé indicatif →"),
          run: () => hooks.highlightRoute?.(route, {
            label: title,
            clearLabel: tr("清除路径高亮", "Clear route", "Effacer le tracé"),
            refresh: () => answerQuery(q).title,
          }),
        });
      }
      if (a.capIdx >= 0) {
        actions.push({
          label: tr(`星轮锁定${a.short} →`, `Focus on ${a.short} →`, `Cibler ${a.short} →`),
          run: () => hooks.focusReachHub?.(a.name, "wheel", true, false),
        });
      }
      const lines = route.found ? route.corridors.slice(0, 3).join(" · ") : "";
      const note = hasMatrix
        ? tr(`按城市间旅行时间矩阵估算，${matrixH <= 4 ? "在" : "超出"}四小时生活圈${matrixH <= 4 ? "内" : ""}。`,
             `The city time matrix places this trip ${matrixH <= 4 ? "within" : "outside"} four hours. `,
             `La matrice estime ce trajet à ${matrixH <= 4 ? "quatre heures ou moins" : "plus de quatre heures"}. `)
        : tr("用时按区段里程和设计时速估算。", "Time is estimated from segment lengths and design speeds. ", "Durée estimée selon les longueurs des tronçons et les vitesses de conception. ");
      const detail = route.found
        ? tr(`地图按区段连接关系绘制示意路径${lines ? "，涉及 **" + lines + "** 等线路" : ""}。实际班次与换乘以时刻表为准。`,
             "The map shows a schematic network path. Check the timetable for services and transfers.",
             "Le tracé est indicatif. Consultez les horaires pour les trains et les correspondances.")
        : tr("区段台账缺少完整路径，当前仅展示估算用时。", "A complete route is unavailable in the ledger.", "Le registre ne permet pas de tracer cet itinéraire.");
      return {
        tag: hasMatrix ? tr("枢纽时间矩阵", "HUB TIME MATRIX", "MATRICE DES DURÉES")
          : tr("区段网络估算", "NETWORK ESTIMATE", "ESTIMATION DU RÉSEAU"),
        title, body: note + detail, actions,
      };
    }

    // 2. Human × AI Co-Creation ("智艺共生")
    if (/(\bai\b|\bia\b|智艺|共创|人工智能|模型|创作|艺术|声景|声音|展览|东盟年会|co-creat|symbiosis|collaborat|co-aut|auteurs)/i.test(q)) {
      if (lang === "en") {
        return {
          tag: "SYMBIOSIS // DUAL-AUTHOR × AI CO-CREATION",
          title: "Pulse of the Rails: Dual-Author Curation × Multi-Agent AI",
          body:
            "Co-created by **Yang Yuanhang (Sichuan Univ.)** and **Xu Ziyue (Wuhan Univ.)**, uniting pure-black OLED orbital aesthetics, ZH/EN/FR cross-cultural curation, application security hardening, and data governance with Gemini/Codex multi-agent CAD parsing, offline MediaPipe edge vision, and real-time Web Audio pentatonic sonification.",
          actions: [
            { label: "Enable Pentatonic Audio ♫", run: () => sonifier.enable() },
            { label: "Start Kiosk Tour →", run: () => hooks.startExhibition?.() },
          ],
        };
      }
      if (lang === "fr") {
        return {
          tag: "SYMBIOSE // CO-CRÉATION HUMAIN × IA",
          title: "Pouls du Rail : Direction Duale × Ingénierie Multi-Agents",
          body:
            "Co-création de **Yang Yuanhang (Univ. du Sichuan)** et **Xu Ziyue (Univ. de Wuhan)** : esthétique OLED orbitale, médiation trilingue ZH/EN/FR, sécurité logicielle et analyse de données associées au parsing CAO CR400AF, à la vision MediaPipe locale et à la sonification pentatonique Web Audio.",
          actions: [
            { label: "Activer le Paysage Sonore ♫", run: () => sonifier.enable() },
            { label: "Lancer le Mode Expo →", run: () => hooks.startExhibition?.() },
          ],
        };
      }
      return {
        tag: "SYMBIOSIS // DUAL-AUTHOR × AI CO-CREATION",
        title: "智艺共生：双作者策展主导 × 多智能体 AI × 实时声景生成",
        body:
          "本装置由 **杨远航（四川大学）** 与 **徐子越（武汉大学）** 跨校共创：双作者主导纯黑 OLED 航天遥测视觉体系、中英法三语跨文化传播、程序安全设计与数据清洗分析；多智能体 AI（Gemini / Codex）协同解析 SolidWorks CR400AF 工程装配体、构建 284 城最短路径与 32 枢纽放射星轮，并将轨网脉动实时转译为东方五声音阶拨弦与混响声景。",
        actions: [
          { label: "开启五声数据声景 ♫", run: () => sonifier.enable() },
          { label: "进入展厅巡航 →", run: () => hooks.startExhibition?.() },
        ],
      };
    }

    // 3. China–ASEAN / Hu Line / Ethnic Prefectures
    if (/(东盟|中老|老挝|万象|陆海|胡焕庸|自治州|西部|疆域|边疆|asean|hu line|laos|vientiane|ligne hu|corridor)/i.test(q)) {
      if (lang === "en") {
        return {
          tag: "FRONTIERS // HU LINE & CHINA–ASEAN BRIDGE",
          title: "46 Cities West of the Hu Line & China–Laos ASEAN Corridor",
          body:
            "By 2026, China's HSR reaches **284 cities** — 238 east of the Hu Huanyong Line (83.8%) and **46 west of the line (16.2%)**, spanning **12 ethnic autonomous prefectures**. Southward, the **China–Laos Railway (Kunming–Vientiane, 1,035 km)** and New Western Land-Sea Corridor extend orbital connectivity into ASEAN.",
          actions: [
            { label: "Focus ASEAN Bridge →", run: () => hooks.focusFrontiersBeat?.(2) },
            { label: "Hu Line 284-City Matrix", run: () => hooks.focusFrontiersBeat?.(1) },
          ],
        };
      }
      if (lang === "fr") {
        return {
          tag: "CONFINS // LIGNE HU & PONT CHINE–ASEAN",
          title: "46 Villes à l'Ouest de la Ligne Hu & Corridor Chine–Laos",
          body:
            "En 2026, le réseau LGV dessert **284 villes** dont **46 à l'ouest de la ligne Hu Huanyong** et **12 préfectures autonomes**. Au sud-ouest, la **ligne Chine–Laos (Kunming–Vientiane, 1 035 km)** prolonge cette compression spatio-temporelle vers l'ASEAN.",
          actions: [
            { label: "Voir le Pont ASEAN →", run: () => hooks.focusFrontiersBeat?.(2) },
            { label: "Matrice Ligne Hu", run: () => hooks.focusFrontiersBeat?.(1) },
          ],
        };
      }
      return {
        tag: "FRONTIERS // HU LINE & CHINA–ASEAN BRIDGE",
        title: "跨越胡焕庸线 46 城，向西南延伸中老—东盟陆桥",
        body:
          "截至 2026 年，中国高铁覆盖 284 座地级及以上城市，其中黑河—腾冲胡焕庸线东 238 城（83.8%）、线西从 0 跃升至 **46 城（16.2%）**，含 **12 个少数民族自治州**。在西南方向，**中老铁路（昆明—磨憨—万象，1,035 km）**与**西部陆海新通道**正把高铁路网的时空压缩效应延展至东盟陆疆。",
        actions: [
          { label: "聚焦东盟陆桥与 12 自治州 →", run: () => hooks.focusFrontiersBeat?.(2) },
          { label: "查看胡焕庸线 284 城点阵", run: () => hooks.focusFrontiersBeat?.(1) },
        ],
      };
    }

    // 4. Evolution peak / cadence / December
    if (/(峰值|最快|扩张|节律|12月|十二月|2014|2019|演化|历史|peak|cadence|december|rythme)/i.test(q)) {
      return {
        tag: "EVOLUTION // 19-YEAR CADENCE & BFS",
        title:
          lang === "en"
            ? "2014 & 2019 Expansion Peaks: 52.4% Opened in December"
            : lang === "fr"
            ? "Pics de 2014 & 2019 : 52,4 % Inaugurés en Décembre"
            : "2014 里程峰值与 2019 加密爆发：52.4% 集中于 12 月开通",
        body:
          lang === "en"
            ? `Across 357 HSR segments (2008–2026), **187 segments (52.4%)** launched in December, peaking in 2014 (5,863 km) and 2019 (29 segments / 4,400 km). Giant connected component ratio now stands at **${topo2026.giantRatio.toFixed(1)}%**.`
            : lang === "fr"
            ? `Sur 357 tronçons (2008–2026), **187 tronçons (52,4 %)** ont ouvert en décembre, avec des pics en 2014 et 2019. La composante connexe géante atteint **${topo2026.giantRatio.toFixed(1)} %**.`
            : `357 条高铁区段在 2008—2026 年呈现清晰脉冲：2014 年创 **5,863 km** 早期高峰，2019 年单年开通 **29 段 / 4,400 km**，且 **187 条（52.4%）**集中于 12 月压轴投运。当前最大连通子图占比已达 **${topo2026.giantRatio.toFixed(1)}%**。`,
        actions: [
          { label: lang === "en" ? "Jump to 2019 Peak →" : lang === "fr" ? "Aller au Pic 2019 →" : "定位 2019 爆发帧 →", run: () => hooks.jumpEvolutionYear?.(2019.95) },
          { label: lang === "en" ? "December Polar Astrolabe" : lang === "fr" ? "Astrolabe de Décembre" : "查看 12 月极坐标星盘", run: () => hooks.scrollToSection?.("cadence") },
        ],
      };
    }

    // 5. CR400AF / 3D Train / Engineering
    if (/(复兴号|cr400|3d|三维|拆解|受电弓|转向架|秦岭|工程|fuxing|cad|cao|ingénierie|engineering)/i.test(q)) {
      return {
        tag: "ROLLING STOCK // CR400AF-8 CAD TELEMETRY",
        title:
          lang === "en"
            ? "Fuxing CR400AF: Real SolidWorks 8-Car 3D Disassembly"
            : lang === "fr"
            ? "Fuxing CR400AF : Assemblage CAO SolidWorks 8 Voitures"
            : "复兴号 CR400AF：真实 SolidWorks 参数化工程八节编组",
        body:
          lang === "en"
            ? "Converted losslessly from a real SolidWorks 2020 assembly (8-car 4M4T formation, **10,140 kW** traction, −12% drag, ≤65 dB cabin noise) with 7-subsystem layered explosion and Titanium / Blueprint wireframe toggle."
            : lang === "fr"
            ? "Converti sans perte depuis SolidWorks 2020 (rame 8 voitures 4M4T, **10 140 kW**, −12 % de traînée, bruit ≤65 dB) avec vue éclatée des 7 sous-systèmes et bascule Titane / Filaire CAO."
            : "第三幕三维动车组无损转换自真实 SolidWorks 2020 工程装配体（8 节 4M4T 编组、总牵引功率 **10,140 kW**、气动减阻 −12%、客室噪声 ≤65 dB），支持 7 大子系统实时分层拆解与钛金/蓝图双模透视。",
        actions: [
          { label: lang === "en" ? "Inspect CR400AF 3D →" : lang === "fr" ? "Voir le CR400AF 3D →" : "前往复兴号三维拆解 →", run: () => hooks.scrollToSection?.("train") },
          { label: lang === "en" ? "Qinling Terrain Profile" : lang === "fr" ? "Profil des Monts Qinling" : "查看秦岭西成工程剖面", run: () => hooks.scrollToSection?.("engineering") },
        ],
      };
    }

    // An explicit service number opens the existing timetable at that service.
    // Do not infer whether it is running until the selected day's schedule loads.
    const service = q.normalize("NFKC").match(/(?:^|[^a-z0-9])([GDC]\s*\d{1,5})(?![a-z0-9])/i);
    if (service) {
      const code = normalizeTrainCode(service[1]);
      const live = /实况|正晚点|晚点|延误|live|delay|retard/i.test(q);
      const language = {
        zh: ["车次查询", "按所选日期查询时刻表。在途车次可定位，未发车或已终到的车次显示起终站和线路。", live ? "查询正晚点" : "查看图定线路"],
        en: ["Train lookup", "Check the selected day’s timetable. Trains in transit have a position marker. Other services show their route and terminals.", live ? "Check delays" : "Show scheduled route"],
        fr: ["Recherche de train", "Consultez les horaires du jour choisi. Les trains en circulation ont un repère de position. Les autres affichent leur trajet et leurs terminus.", live ? "Voir les retards" : "Voir le trajet prévu"],
      }[lang];
      return {
        tag: language[0], title: code, body: language[1],
        actions: [{ label: language[2] + " →", run: () => hooks.openRunningMap?.(live ? "live" : "plan", code) }],
      };
    }

    // 6. Live Running Trains Map
    if (/(实时|实况|晚点|列车|运行图|动车|此刻|现在|live|radar|delay|retard|train)/i.test(q)) {
      return {
        tag: "LIVE RADAR // 9,315 GTFS + REAL-TIME DELAY",
        title:
          lang === "en"
            ? "National Live HSR Radar: 9,315 Scheduled & Real-Time Trains"
            : lang === "fr"
            ? "Radar National Live : 9 315 Trains & Retards en Direct"
            : "全国动车组实时运行图：9,315 班次与正晚点动态对齐",
        body:
          lang === "en"
            ? "Tracks 9,315 G/D/C trains across 1,777 stations with incremental live delay patches (mint on-time / amber 6–14m / crimson ≥15m) and seamless offline timetable fallback."
            : lang === "fr"
            ? "Suit 9 315 trains G/D/C sur 1 777 gares avec correctifs de retard en direct et bascule automatique hors ligne."
            : "内置 9,315 班 G / D / C 动车组与 1,777 站折线坐标，支持联网同步全国正晚点实况增量补丁（正点冰薄荷 / 6–14 分晚点琥珀 / ≥15 分告警红），断网时自动无感切换离线图定推算。",
        actions: [{ label: lang === "en" ? "Open Live Radar ↗" : lang === "fr" ? "Ouvrir le Radar ↗" : "立即打开全国实时运行图 ↗", run: () => hooks.openRunningMap?.() }],
      };
    }

    // 7. Single city dossier (ALL 284 cities supported — capitals + prefecture cities!)
    if (mentioned.length === 1) {
      const target = mentioned[0];
      const meta = cityMetaByName.get(target.name);

      if (target.capIdx >= 0) {
        const s = reachIndex.summaries[target.capIdx];
        const top4 = s.destinations
          .filter((d) => d.hours <= 4.0)
          .slice(0, 6)
          .map((d) => `${displayCityName(d.shortName)} ${d.hours.toFixed(2)} h`)
          .join(lang === "zh" ? "、" : ", ");
        const actions = [
          {
            label: lang === "en" ? `Lock ${target.short} on Astrolabe →` : lang === "fr" ? `Cibler ${target.short} →` : `星轮锁定 ${target.short} →`,
            run: () => hooks.focusReachHub?.(target.name, "wheel", true, false),
          },
        ];
        if (["郑州市", "北京市", "上海市", "武汉市", "成都市", "广州市"].includes(target.name)) {
          actions.push({
            label: lang === "en" ? `Run ${target.short} 07:00 Circle` : lang === "fr" ? `Cercle 07h00 ${target.short}` : `推演 ${target.short} 07:00 生活圈`,
            run: () => hooks.focusLivingOrigin?.(target.name, 4.0, true),
          });
        }
        if (!s.destinations.length) {
          return {
            tag: "HUB DOSSIER",
            title: target.short,
            body: lang === "zh" ? "该枢纽在时间矩阵中缺少跨城记录，暂不计算排名和可达数量。"
              : lang === "en" ? "No intercity times are available for this hub. Its rank and reach are unknown."
              : "Aucune durée disponible pour ce pôle. Le classement et la portée restent indéterminés.",
            actions,
          };
        }
        return {
          tag: `HUB DOSSIER // RANK #${s.rank} OF ${reachIndex.rankCount}`,
          title:
            lang === "en"
              ? `${target.short}: ${s.c4} hubs in 4h · ${s.c8} in 8h`
              : lang === "fr"
              ? `${target.short} : ${s.c4} pôles en 4 h · ${s.c8} en 8 h`
              : `${target.name}：4 小时可达 ${s.c4} 个枢纽 · 8 小时覆盖 ${s.c8} 个`,
          body:
            lang === "en"
              ? `First HSR year **${meta?.y0 || "—"}**, **${meta?.st || 0}** HSR stations, mean reach **${s.avgHours != null ? s.avgHours.toFixed(1) + "h" : "—"}**. ${top4 ? `4h peers: **${top4}**.` : ""}`
              : lang === "fr"
              ? `Première LGV en **${meta?.y0 || "—"}**, **${meta?.st || 0}** gares, durée moyenne **${s.avgHours != null ? s.avgHours.toFixed(1) + " h" : "—"}**. ${top4 ? `Pôles à ≤4 h : **${top4}**.` : ""}`
              : `首通年份 **${meta?.y0 || "—"}**，高铁客运站 **${meta?.st || 0}** 座。${top4 ? `4 小时黄金圈覆盖：**${top4}**${s.c4 > 6 ? ` 等共 ${s.c4} 个枢纽` : ""}。` : "4 小时内暂无其他枢纽可达。"}到其他已记录枢纽平均用时 **${s.avgHours != null ? s.avgHours.toFixed(1) + " 小时" : "—"}**。`,
          actions,
        };
      }

      // Non-capital prefecture city dossier across all 284 cities!
      const edges = railGraph.adj.get(target.name) || [];
      const neighborNames = [...new Set(edges.map((e) => shortCityName(e.to)))].slice(0, 6);
      const lineNames = [...new Set(edges.map((e) => e.line).filter(Boolean))].slice(0, 4);
      return {
        tag: `CITY NODE // 284-CITY GRAPH (${meta?.lvl || "地级市"})`,
        title:
          lang === "en"
            ? `${target.short} (${meta?.p || ""}): Joined HSR in ${meta?.y0 || "—"}`
            : lang === "fr"
            ? `${target.short} (${meta?.p || ""}) : Raccordée en ${meta?.y0 || "—"}`
            : `${target.name}（${meta?.p || ""}）：${meta?.y0 || "—"} 年迈入高铁时代`,
        body:
          lang === "en"
            ? `Administrative tier: **${meta?.lvl || "Prefecture"}**, **${meta?.st || 0}** HSR stations. Direct graph neighbors: **${neighborNames.join(", ") || "—"}**. Primary lines: **${lineNames.join(", ") || "—"}**. Tip: type two cities (e.g. "${target.short} to Chengdu") for instant Dijkstra route planning.`
            : lang === "fr"
            ? `Rang : **${meta?.lvl || "Préfecture"}**, **${meta?.st || 0}** gares LGV. Voisins directs : **${neighborNames.join(", ") || "—"}**. Lignes : **${lineNames.join(", ") || "—"}**. Astuce : saisissez deux villes pour calculer l'itinéraire Dijkstra.`
            : `名录收录高铁站 **${meta?.st ?? "—"}** 座。${neighborNames.length ? `图中相邻城市有 **${neighborNames.join("、")}**。` : "图中暂无可用的邻接记录。"}${lineNames.length ? `相关线路有 **${lineNames.join("、")}**。` : ""}输入第二座城市可查询两地的连接情况。`,
        actions: [
          {
            label: lang === "en" ? `Jump to ${meta?.y0 || 2026} Network →` : lang === "fr" ? `Voir l'Année ${meta?.y0 || 2026} →` : `定位 ${meta?.y0 || 2026} 年入网帧 →`,
            run: () => hooks.jumpEvolutionYear?.(Math.max(2008, meta?.y0 || 2026) + 0.9),
          },
          {
            label: lang === "en" ? "Open 357-Segment Ledger" : lang === "fr" ? "Ouvrir le Registre" : "前往 357 区段台账",
            run: () => hooks.scrollToSection?.("ledger"),
          },
        ],
      };
    }

    // Give examples of supported questions when no city, service or topic matches.
    if (lang === "en") {
      return {
        tag: "CURATORIAL GUIDE // 284-CITY PATHFINDER",
        title: "Explore the rail network",
        body: "Enter a city, a pair such as **Beijing to Shanghai**, or a train number such as **G1**. The guide uses local records. Some routes are incomplete.",
        actions: [
          { label: "32-Hub Radial Astrolabe →", run: () => hooks.focusReachHub?.("郑州市", "wheel", true, false) },
          { label: "Start Kiosk Tour", run: () => hooks.startExhibition?.() },
        ],
      };
    }
    if (lang === "fr") {
      return {
        tag: "GUIDE CURATORIAL // 284 VILLES LGV",
        title: "Explorer le réseau ferroviaire",
        body: "Saisissez une ville, un trajet comme **Pékin à Shanghai** ou un numéro de train comme **G1**. Les données locales ne couvrent pas tous les trajets.",
        actions: [
          { label: "Astrolabe des 32 Pôles →", run: () => hooks.focusReachHub?.("郑州市", "wheel", true, false) },
          { label: "Lancer le Mode Expo", run: () => hooks.startExhibition?.() },
        ],
      };
    }
    return {
      tag: "CURATORIAL GUIDE // 284-CITY PATHFINDER",
      title: "查询城市、行程或车次",
      body: "可输入城市名、两座城市（如 **成都到重庆**）或车次号（如 **G1**）。城市名录收录 284 城，部分区段缺少完整路径。",
      actions: [
        { label: "查看 32 枢纽放射星轮 →", run: () => hooks.focusReachHub?.("郑州市", "wheel", true, false) },
        { label: "开启展厅巡航", run: () => hooks.startExhibition?.() },
      ],
    };
  }

  return answerQuery;
}
