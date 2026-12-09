import {
  buildRailGraph,
  buildReachabilityIndex,
  computeTopologyMetrics,
  findShortestRailRoute,
} from "../algorithms/topology.js?v=20261209d";
import { shortCityName } from "../data/loader.js?v=20261209d";
import { sonifier } from "./sonification.js?v=20261209d";
import { renderSafeBold } from "../utils/safeDom.js?v=20261209d";
import { getLang, onLanguageChange } from "../utils/i18n.js?v=20261209d";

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
 * - 32×32 minimum travel-time matrix (official provincial capital index)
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
    const lower = raw.toLowerCase();

    for (const k of zhKeysSorted) {
      const pos = raw.indexOf(k);
      if (pos >= 0) {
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
    return found;
  }

  function answerQuery(rawQuery) {
    const lang = getLang();
    const q = String(rawQuery || "").trim();
    const mentioned = findMentionedCities(q);

    // 1. Two-city pair: official 32×32 matrix + 284-city real-time Dijkstra pathfinder
    if (mentioned.length >= 2) {
      const a = mentioned[0];
      const b = mentioned[1];
      const matrixH =
        a.capIdx >= 0 && b.capIdx >= 0 ? reachIndex.matrix[a.capIdx]?.[b.capIdx] : null;
      const route = findShortestRailRoute(railGraph, a.name, b.name);

      const corridorPreview =
        route.found && route.corridors.length
          ? route.corridors.slice(0, 5).join(" → ") + (route.corridors.length > 5 ? " …" : "")
          : "";
      const cityChain =
        route.found && route.cities.length
          ? route.cities.map(shortCityName).slice(0, 7).join(" → ") + (route.cities.length > 7 ? ` … → ${b.short}` : "")
          : "";

      const actions = [];
      if (route.found && route.cities.length > 1) {
        const routeLabel =
          lang === "zh"
            ? `${a.short} → ${b.short} · ${route.totalKm} km · 约 ${route.estHours} 小时`
            : `${a.short} → ${b.short} · ${route.totalKm} km · ~${route.estHours} h`;
        actions.push({
          label:
            lang === "en"
              ? "Light up this route on the national map →"
              : lang === "fr"
              ? "Illuminer l'itinéraire sur la carte →"
              : "在全国地图上点亮该路径 →",
          run: () =>
            hooks.highlightRoute?.(route, {
              label: routeLabel,
              clearLabel: lang === "en" ? "Clear route" : lang === "fr" ? "Effacer l'itinéraire" : "清除路径高亮",
            }),
        });
      }
      if (a.capIdx >= 0) {
        actions.push({
          label: lang === "en" ? `Lock ${a.short} on Astrolabe →` : lang === "fr" ? `Cibler ${a.short} (Astrolabe) →` : `星轮锁定 ${a.short} →`,
          run: () => hooks.focusReachHub?.(a.name, "wheel", true, false),
        });
      }
      actions.push({
        label: lang === "en" ? "Explore 19-Year Network →" : lang === "fr" ? "Voir la Genèse 19 ans →" : "前往 19 年路网演进 →",
        run: () => hooks.jumpEvolutionYear?.(2026),
      });

      if (matrixH != null || route.found) {
        const displayH = matrixH != null ? matrixH.toFixed(1) : route.estHours.toFixed(1);
        if (lang === "en") {
          return {
            tag: matrixH != null ? "32×32 MATRIX + 284-CITY DIJKSTRA" : "284-CITY LIVE DIJKSTRA PATHFINDER",
            title: `${a.short} ↔ ${b.short}: ~${displayH}h${route.found ? ` · ${route.totalKm} km` : ""}`,
            body:
              (matrixH != null
                ? `Official 32-capital shortest travel time is **${matrixH.toFixed(1)} hours** (${matrixH <= 4 ? "within the 4h golden living circle" : matrixH <= 8 ? "same-day cross-regional express" : "trans-continental trunk corridor"}). `
                : `Computed across all 284 HSR cities via weighted Dijkstra: **~${route.estHours} hours** over **${route.totalKm} km** (peak design speed **${route.maxSpeed} km/h**, ${route.hops} hops). `) +
              (corridorPreview ? `Primary rail lines: **${corridorPreview}**. ` : "") +
              (cityChain ? `Key nodes: ${cityChain}.` : ""),
            actions,
          };
        }
        if (lang === "fr") {
          return {
            tag: matrixH != null ? "MATRICE 32×32 + DIJKSTRA 284 VILLES" : "ITINÉRAIRE DIJKSTRA 284 VILLES",
            title: `${a.short} ↔ ${b.short} : ~${displayH} h${route.found ? ` · ${route.totalKm} km` : ""}`,
            body:
              (matrixH != null
                ? `Temps minimal officiel (matrice des 32 capitales) : **${matrixH.toFixed(1)} h**. `
                : `Calculé en direct sur le graphe des 284 villes LGV : **~${route.estHours} h** pour **${route.totalKm} km** (vitesse max **${route.maxSpeed} km/h**, ${route.hops} tronçons). `) +
              (corridorPreview ? `Lignes clés : **${corridorPreview}**. ` : "") +
              (cityChain ? `Étapes : ${cityChain}.` : ""),
            actions,
          };
        }
        return {
          tag: matrixH != null ? "32×32 矩阵 + 284 城实时路径规划" : "284 城实时 DIJKSTRA 路径规划",
          title: `${a.short} ↔ ${b.short}：约 ${displayH} 小时${route.found ? ` · ${route.totalKm} km` : ""}`,
          body:
            (matrixH != null
              ? `据 32 省会最短旅行时间矩阵，${a.short}至${b.short}最快约 **${matrixH.toFixed(1)} 小时**${matrixH <= 4 ? "（已落入 4 小时黄金生活圈）" : matrixH <= 8 ? "（可实现当日跨区往返）" : "（跨阶梯长距干线联程）"}；`
              : `基于全网 284 城加权最短路径实时推算，总轨距约 **${route.totalKm} km**、估算耗时约 **${route.estHours} 小时**（沿线最高设计时速 **${route.maxSpeed} km/h**，经 **${route.hops}** 段衔接）。`) +
            (corridorPreview ? `核心干线：**${corridorPreview}**。` : "") +
            (cityChain ? `途经关键节点：${cityChain}。` : ""),
          actions,
        };
      }

      return {
        tag: "PAIR TELEMETRY // PLATEAU OR ISLAND",
        title:
          lang === "en"
            ? `${a.short} ↔ ${b.short}: Not directly bridged in mainland HSR graph`
            : lang === "fr"
            ? `${a.short} ↔ ${b.short} : Hors maillage continental direct`
            : `${a.short} ↔ ${b.short}：暂未并入大陆高铁直联主网`,
        body:
          lang === "en"
            ? "Lhasa (Qinghai–Tibet plateau) and Haikou (Qiongzhou Strait island loop) are marked independently outside the mainland HSR contiguous graph."
            : lang === "fr"
            ? "Lhassa (plateau tibétain) et Haikou (boucle insulaire de Hainan) figurent hors du graphe continental continu."
            : "拉萨（青藏高原电气化铁路）与海口（海南环岛高铁，隔琼州海峡）在大陆连续高铁路网图中独立标注。",
        actions: [{ label: lang === "en" ? "View Frontiers →" : lang === "fr" ? "Voir les Confins →" : "查看疆域与四极 →", run: () => hooks.focusFrontiersBeat?.(0) }],
      };
    }

    // 2. Human × AI Co-Creation ("智艺共生")
    if (/(ai|智艺|共创|人工智能|模型|创作|艺术|声景|声音|展览|东盟年会|co-creat|symbiosis|collaborat|co-aut|auteurs)/i.test(q)) {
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
          .map((d) => `${d.shortName} ${d.hours.toFixed(1)}h`)
          .join("、");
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
        return {
          tag: `HUB DOSSIER // RANK #${s.rank} OF 32`,
          title:
            lang === "en"
              ? `${target.short}: ${s.c4} Capitals in 4h · ${s.c8} in 8h`
              : lang === "fr"
              ? `${target.short} : ${s.c4} Capitales en 4 h · ${s.c8} en 8 h`
              : `${target.name}：4 小时直达 ${s.c4} 座省会 · 8 小时覆盖 ${s.c8} 座`,
          body:
            lang === "en"
              ? `First HSR year **${meta?.y0 || "—"}**, **${meta?.st || 0}** HSR stations, mean reach **${s.avgHours != null ? s.avgHours.toFixed(1) + "h" : "—"}**. ${top4 ? `4h peers: **${top4}**.` : ""}`
              : lang === "fr"
              ? `Première LGV en **${meta?.y0 || "—"}**, **${meta?.st || 0}** gares, durée moyenne **${s.avgHours != null ? s.avgHours.toFixed(1) + " h" : "—"}**. ${top4 ? `Pôles à ≤4 h : **${top4}**.` : ""}`
              : `首通年份 **${meta?.y0 || "—"}**，高铁客运站 **${meta?.st || 0}** 座。${top4 ? `4 小时黄金圈覆盖：**${top4}**${s.c4 > 6 ? ` 等共 ${s.c4} 座省会` : ""}。` : "暂未形成 4 小时省会直达圈。"}全网省会平均可达耗时 **${s.avgHours != null ? s.avgHours.toFixed(1) + " 小时" : "—"}**。`,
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
            ? `Administrative tier: **${meta?.lvl || "Prefecture"}**, **${meta?.st || 0}** HSR stations. Direct graph neighbors: **${neighborNames.join(", ") || "regional feeder"}**. Primary lines: **${lineNames.join(", ") || "—"}**. Tip: type two cities (e.g. "${target.short} to Chengdu") for instant Dijkstra route planning.`
            : lang === "fr"
            ? `Rang : **${meta?.lvl || "Préfecture"}**, **${meta?.st || 0}** gares LGV. Voisins directs : **${neighborNames.join(", ") || "—"}**. Lignes : **${lineNames.join(", ") || "—"}**. Astuce : saisissez deux villes pour calculer l'itinéraire Dijkstra.`
            : `行政级别 **${meta?.lvl || "地级市"}**，拥有高铁站 **${meta?.st || 0}** 座。路网图直连邻接城市：**${neighborNames.join("、") || "区域支线衔接"}**；接入干线：**${lineNames.join("、") || "区域联络线"}**。输入任意第二座城市（如「${target.short}到成都」）即可实时规划跨网最短铁路路径。`,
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

    // Fallback poetic overview
    if (lang === "en") {
      return {
        tag: "CURATORIAL GUIDE // 284-CITY PATHFINDER",
        title: "19-Year Compression · 48,000 km · 284 Connected Cities",
        body: "Ask any city or pair among all **284 HSR cities** (e.g. \"Chengdu to Suzhou\", \"Beijing to Shanghai\", \"Guilin\"), or explore the **Hu Line & ASEAN bridge**, **CR400AF 3D**, **Live Radar**, or **Dual-Author × AI Co-Creation**.",
        actions: [
          { label: "32-Hub Radial Astrolabe →", run: () => hooks.focusReachHub?.("郑州市", "wheel", true, false) },
          { label: "Start Kiosk Tour", run: () => hooks.startExhibition?.() },
        ],
      };
    }
    if (lang === "fr") {
      return {
        tag: "GUIDE CURATORIAL // 284 VILLES LGV",
        title: "19 Ans de Compression · 48 000 km · 284 Villes",
        body: "Interrogez n'importe quelle ville ou paire parmi les **284 villes LGV** (ex. « Pékin à Chengdu », « Chengdu à Suzhou »), ou explorez la **ligne Hu & ASEAN**, le **CR400AF 3D** et la **co-création IA**.",
        actions: [
          { label: "Astrolabe des 32 Pôles →", run: () => hooks.focusReachHub?.("郑州市", "wheel", true, false) },
          { label: "Lancer le Mode Expo", run: () => hooks.startExhibition?.() },
        ],
      };
    }
    return {
      tag: "CURATORIAL GUIDE // 284-CITY PATHFINDER",
      title: "19 年时空压缩 · 4.8 万公里 · 284 城实时路径检索",
      body: "支持检索全网 **284 座高铁城市** 的任意单城档案或两城最短铁路路径（如「成都到苏州」「武汉到桂林」「北京到成都」），也可探索「胡焕庸线与东盟陆桥」「复兴号 3D」「实时运行图」或「双作者 × AI 智艺共创」。",
      actions: [
        { label: "查看 32 枢纽放射星轮 →", run: () => hooks.focusReachHub?.("郑州市", "wheel", true, false) },
        { label: "开启展厅巡航", run: () => hooks.startExhibition?.() },
      ],
    };
  }

  function appendExchange(question, res) {
    if (!feedEl) return;
    const card = document.createElement("article");
    card.className = "ai-msg";

    const qEl = document.createElement("div");
    qEl.className = "ai-msg-q";
    const qBadge = document.createElement("span");
    qBadge.textContent = "Q";
    qEl.append(qBadge, document.createTextNode(String(question ?? "")));

    const aEl = document.createElement("div");
    aEl.className = "ai-msg-a";

    const tagEl = document.createElement("div");
    tagEl.className = "mono ai-msg-tag";
    tagEl.textContent = String(res.tag ?? "");

    const titleEl = document.createElement("h4");
    titleEl.textContent = String(res.title ?? "");

    const bodyEl = document.createElement("p");
    renderSafeBold(bodyEl, res.body);

    const actHost = document.createElement("div");
    actHost.className = "ai-msg-actions";
    for (const act of res.actions || []) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ai-action-btn mono";
      btn.textContent = String(act.label ?? "");
      btn.addEventListener("click", () => {
        act.run?.();
        if (window.innerWidth <= 960) closeDrawer();
      });
      actHost.appendChild(btn);
    }

    aEl.append(tagEl, titleEl, bodyEl, actHost);
    card.append(qEl, aEl);

    feedEl.appendChild(card);
    feedEl.scrollTop = feedEl.scrollHeight;
  }

  function runQuestion(q) {
    const clean = String(q || "").trim();
    if (!clean) return;
    switchTab("narrator");
    const res = answerQuery(clean);
    appendExchange(clean, res);
    sonifier.playHubLock(10);
  }

  function switchTab(key) {
    tabBtns.forEach((b) => {
      const on = b.dataset.aiTab === key;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    Object.entries(tabPanels).forEach(([k, el]) => {
      if (el) el.hidden = k !== key;
    });
  }

  function renderChips() {
    if (!chipsHost) return;
    const prompts = QUICK_PROMPTS_BY_LANG[getLang()] || QUICK_PROMPTS_BY_LANG.zh;
    chipsHost.textContent = "";
    prompts.forEach((p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ai-chip";
      btn.textContent = p.label;
      btn.addEventListener("click", () => runQuestion(p.query));
      chipsHost.appendChild(btn);
    });
  }

  function openDrawer() {
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    openBtn.classList.add("active");
    openBtn.setAttribute("aria-expanded", "true");
    if (feedEl && feedEl.children.length === 0) {
      const lang = getLang();
      const welcomeQ =
        lang === "en" ? "Symbiosis · Welcome" : lang === "fr" ? "Symbiose · Bienvenue" : "智艺共生 · 导览启幕";
      appendExchange(welcomeQ, answerQuery("AI co-creation"));
    }
  }

  function closeDrawer() {
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    openBtn.classList.remove("active");
    openBtn.setAttribute("aria-expanded", "false");
  }

  renderChips();
  onLanguageChange(() => renderChips());

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.aiTab));
  });

  if (formEl && inputEl) {
    formEl.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = inputEl.value.trim();
      if (!val) return;
      inputEl.value = "";
      runQuestion(val);
    });
  }

  openBtn.addEventListener("click", () => {
    if (drawer.classList.contains("open")) closeDrawer();
    else openDrawer();
  });
  if (closeBtn) closeBtn.addEventListener("click", closeDrawer);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drawer.classList.contains("open")) {
      closeDrawer();
    }
  });

  return { open: openDrawer, close: closeDrawer, ask: runQuestion };
}
