/**
 * Trilingual Internationalization Engine (ZH / EN / FR)
 * Supports URL override (?lang=zh|en|fr), localStorage persistence, and live reactive switching
 * across navigation, monumental headings, AI Curator, Exhibition Mode, and dual-author credits.
 */

import { EXTRA_DICT } from "./i18nExtra.js?v=20261216f";

const STORAGE_KEY = "crh-atlas-lang";
const SUPPORTED = ["zh", "en", "fr"];

const LANG_HTML = {
  zh: "zh-CN",
  en: "en",
  fr: "fr",
};

const LANG_BADGE = {
  zh: "中",
  en: "EN",
  fr: "FR",
};

const DICT = {
  zh: {
    pageTitle: "脉动·轨纪 // 中国高速铁路时空演化实时生成交互系统",
    "nav.manifesto": "态势",
    "nav.train": "复兴号",
    "nav.evolution": "演化",
    "nav.zhongyuan": "中原",
    "nav.livingCircle": "生活圈",
    "nav.frontiers": "疆域",
    "nav.engineering": "工程",
    "nav.cadence": "节律",
    "nav.reachability": "可达",
    "nav.ledger": "台账",
    "nav.hero": "序章",
    "nav.constellation": "星群",
    "nav.analytics": "运能",
    "btn.chapters": "章节",
    "btn.sound": "声景",
    "btn.vision": "体感",
    "btn.ai": "智艺导览",
    "btn.exhibition": "展陈",
    "btn.liveMap": "实时运行图",
    "btn.methodology": "数据口径",
    "pop.hero": "序章 · 行星地球",
    "pop.manifesto": "宏观态势",
    "pop.train": "复兴号 3D 拆解",
    "pop.evolution": "19 年时空演化",
    "pop.zhongyuan": "中原米字枢纽",
    "pop.livingCircle": "07:00 四小时生活圈",
    "pop.frontiers": "胡焕庸线与东盟陆桥",
    "pop.engineering": "极限工程与低碳",
    "pop.cadence": "工程节律与扩散",
    "pop.reachability": "32 枢纽放射星轮",
    "pop.constellation": "多维拓扑星群",
    "pop.analytics": "宏观运能结构",
    "pop.ledger": "357 区段台账",
    "hero.h1a": "脉动·轨纪",
    "hero.h1b": "中国高速铁路时空演化实时生成系统",
    "hero.ctaTrain": "复兴号三维拆解",
    "hero.ctaLive": "全国实时运行图",
    "hero.scrollCue": "向下滑动探索 · 或点顶栏「体感」隔空挥手",
    "sec.trainTitle": "复兴号标准动车组",
    "sec.zyBeat0": "速度重绘地理尺度",
    "sec.zyBeat1": "居中而辐：郑州「米」字枢纽",
    "sec.zyBeat2": "跨越山河 · 区域均衡覆盖",
    "sec.livingTitle": "早发午至 · 四小时生活圈",
    "sec.frBeat0": "跨越 29.5° 纬度与 49.1° 经度",
    "sec.frBeat1": "历史性跨越胡焕庸线",
    "sec.frBeat2": "十二自治州入网与东盟陆桥",
    "sec.engTitle": "穿山越海：极限地貌工程与低碳革命",
    "sec.cadenceTitle": "工程投产节律与城市扩散波次",
    "sec.reachTitle": "省会可达性与四小时交通圈",
    "sec.analyticsTitle": "规模演进与运能结构",
    "sec.ledgerTitle": "全量线路区段台账",
    "ai.title": "智艺共生 · 交互导览",
    "ai.sub": "284 城档案 · 357 区段 · 路径与用时估算",
    "ai.tabNarrator": "智艺问答 · 路径规划",
    "ai.tabProvenance": "智艺谱系 · 双作者共创",
    "ai.placeholder": "成都到重庆、G1、复兴号…",
    "ai.send": "提问",
    "ai.prov1K": "01 // DUAL-AUTHOR CURATION · 双作者策展主导",
    "ai.prov1P": "由杨远航（四川大学）与徐子越（武汉大学）跨校联合创作，指导教师：四川大学艺术学院 许亮；确立纯黑 OLED 铁路遥测视觉体系、13 章（00–12）长卷叙事、中英法三语跨文化传播、程序安全架构与双口径数据治理。",
    "ai.prov2K": "02 // MULTI-AGENT AI · 多智能体协同工程",
    "ai.prov2P": "协同大语言模型与代码智能体（Gemini / Codex）解析 SolidWorks 2020 参数化 CR400AF 工程模型，构建 284 城最短路径与 BFS 图论引擎、32 枢纽放射星轮及自动化质检闭环。",
    "ai.prov3K": "03 // EDGE CV & GENERATIVE AUDIO · 端侧体感与东方声景",
    "ai.prov3P": "内置离线 MediaPipe（21 点手势 + 33 点体态）零上传端侧推理；同步以 Web Audio 实时合成东方五声音阶（宫商角徵羽）物理拨弦与空间混响声景（展映演示视频配乐由 Suno 辅助生成）。",
    "ai.prov4K": "04 // AUTHORITATIVE DATA · 权威多源数据底座",
    "ai.prov4P": "国铁集团统计公报、自然资源部标准行政区划底图、357 条区段与 32×32 最短旅行时间矩阵、9,315 班 GTFS 时刻表与正晚点实况接口。",
    "footer.brand": "脉动·轨纪",
    "footer.sub": "中国高速铁路时空演化实时生成交互系统",
    "footer.terminusTitle": "全程终点",
    "footer.terminusMeta": "357 条区段 · 284 座地级以上城市 · 19 年路网演进",
    "footer.backToStart": "回到序章 ↑",
    "footer.startTour": "开启展陈巡航",
    "footer.authors": "双作者：杨远航（四川大学）· 徐子越（武汉大学）｜指导教师：四川大学艺术学院 许亮",
    "footer.dataSrc": "国铁集团 · 国家铁路局 · 自然资源部标准底图",
    "exh.pause": "暂停巡航",
    "exh.resume": "继续巡航",
    "exh.exit": "退出展陈",
    "exh.statusAuto": "EXHIBITION AUTO-CURATOR // 展厅自动巡航",
    "exh.statusPaused": "观众自主交互中 · 20 秒无操作自动恢复巡航",
    "exh.statusManual": "巡航已暂停 · 手动继续",
    "exh.statusPanel": "正在查看详情 · 巡航暂停",
    "exh.statusVisitor": "体感侦测到观众靠近 · 已移交隔空交互控制权",
    "mob.heroCue": "向下滑屏 · 开启 13 章轨纪",
    "mob.zoneMapNext": "↔ 横划切换 · ↕ 竖滑浏览",
    "mob.zoneLivingNext": "↔ 切整点 · 点城市看抵达",
    "mob.zoneEng": "↔ 横划切换线路",
    "mob.zoneTrain": "↕ 竖滑推进拆解 · ↔ 横拖旋转车体",
    "mob.zoneEvoScroll": "竖滑推进年份 · 点右侧十字移图",
    "mob.zoneEvoPan": "单指拖动 · 双指缩放 · 再点十字恢复滑屏",
    "mob.zoneEvoManual": "拖动时间轴切换年份 · 点十字移图",
    "evo.panOn": "解锁地图拖动",
    "evo.panOff": "锁定地图，恢复滑屏",
    "mob.zoneWheel": "↔ 横划旋转星盘 · ↕ 竖滑继续浏览",
    "mob.cardDetailCue": "↕ 卡片内上下滑看详细数据",
    "mob.hscrollMore": "左右滑动 ›",
    "mob.tableMore": "左右滑看全列 ›",
  },
  en: {
    pageTitle: "Pulse of the Rails // China HSR Real-Time Generative Interactive Atlas",
    "nav.manifesto": "Pulse",
    "nav.train": "CR400AF",
    "nav.evolution": "Genesis",
    "nav.zhongyuan": "Hub",
    "nav.livingCircle": "4h Circle",
    "nav.frontiers": "Frontiers",
    "nav.engineering": "Terrain",
    "nav.cadence": "Cadence",
    "nav.reachability": "Astrolabe",
    "nav.ledger": "Ledger",
    "nav.hero": "Prologue",
    "nav.constellation": "Topology",
    "nav.analytics": "Capacity",
    "btn.chapters": "Acts",
    "btn.sound": "Sound",
    "btn.vision": "Vision",
    "btn.ai": "AI Guide",
    "btn.exhibition": "Kiosk",
    "btn.liveMap": "Live Radar",
    "btn.methodology": "Sources",
    "pop.hero": "Prologue · Orbital Earth",
    "pop.manifesto": "Macro Telemetry",
    "pop.train": "CR400AF 3D Disassembly",
    "pop.evolution": "19-Year Spatiotemporal Genesis",
    "pop.zhongyuan": "Zhengzhou Central Hub",
    "pop.livingCircle": "07:00 Four-Hour Living Circle",
    "pop.frontiers": "Hu Line & ASEAN Bridge",
    "pop.engineering": "Extreme Terrain & Low Carbon",
    "pop.cadence": "Delivery Cadence & Diffusion",
    "pop.reachability": "32-Hub Radial Astrolabe",
    "pop.constellation": "Multi-Dimensional Topology",
    "pop.analytics": "Macro Capacity Structure",
    "pop.ledger": "357-Segment Full Ledger",
    "hero.h1a": "Pulse of the Rails",
    "hero.h1b": "China HSR Spatiotemporal Generative Atlas",
    "hero.ctaTrain": "CR400AF in 3D",
    "hero.ctaLive": "Live train map",
    "hero.scrollCue": "Scroll to explore · or click Vision for air gestures",
    "sec.trainTitle": "Fuxing CR400AF High-Speed EMU",
    "sec.zyBeat0": "Velocity Reshapes Geography",
    "sec.zyBeat1": "Central Radiance: Zhengzhou Eight-Ray Hub",
    "sec.zyBeat2": "Across Mountains · Balanced Regional Reach",
    "sec.livingTitle": "Four hours from departure",
    "sec.frBeat0": "Spanning 29.5° Latitude & 49.1° Longitude",
    "sec.frBeat1": "Crossing the Hu Huanyong Demographic Line",
    "sec.frBeat2": "12 Autonomous Prefectures & China–ASEAN Bridge",
    "sec.engTitle": "Extreme Terrain Engineering & Carbon Shift",
    "sec.cadenceTitle": "Delivery Cadence & Urban Diffusion Waves",
    "sec.reachTitle": "32-Capital Reachability & 4-Hour Astrolabe",
    "sec.analyticsTitle": "Network Scale & Capacity Architecture",
    "sec.ledgerTitle": "Complete 357-Segment Rail Ledger",
    "ai.title": "Symbiosis · AI Curatorial Guide",
    "ai.sub": "284 cities · 357 segments · Route and time estimates",
    "ai.tabNarrator": "AI Guide · Route Planner",
    "ai.tabProvenance": "Co-Creation Lineage",
    "ai.placeholder": "Chengdu to Chongqing, G1, CR400AF…",
    "ai.send": "Ask",
    "ai.prov1K": "01 // DUAL-AUTHOR CURATION",
    "ai.prov1P": "Co-created by Yang Yuanhang (Sichuan University) and Xu Ziyue (Wuhan University), advised by Prof. Xu Liang (College of Arts, Sichuan University): pure-black OLED rail telemetry aesthetics, 13-act (00–12) narrative, ZH/EN/FR curation, application security hardening, and dual-metric data governance.",
    "ai.prov2K": "02 // MULTI-AGENT AI ENGINEERING",
    "ai.prov2P": "Co-engineered with Gemini / Codex agents to parse the SolidWorks 2020 CR400AF CAD assembly, build the 284-city Dijkstra pathfinder & BFS topology engine, 32-hub astrolabe geometry, and automated QA verification.",
    "ai.prov3K": "03 // EDGE COMPUTER VISION & PENTATONIC AUDIO",
    "ai.prov3P": "100% offline MediaPipe (21-pt hand + 33-pt pose) zero-upload sensing paired with real-time Web Audio Chinese pentatonic plucked & hall-reverb sonification (demo film score assisted by Suno).",
    "ai.prov4K": "04 // AUTHORITATIVE DATA FOUNDATION",
    "ai.prov4P": "China Railway & NRA bulletins, Ministry of Natural Resources standard GeoJSON, 357 HSR segments, 32×32 minimum-hour matrix, and 9,315-train GTFS & live delay feeds.",
    "footer.brand": "PULSE OF THE RAILS",
    "footer.sub": "China HSR Real-Time Generative Interactive Atlas",
    "footer.terminusTitle": "End of the Line",
    "footer.terminusMeta": "357 segments · 284 prefecture-level cities · 19 years of growth",
    "footer.backToStart": "Back to Prologue ↑",
    "footer.startTour": "Start Kiosk Tour",
    "footer.authors": "Co-Authors: Yang Yuanhang (SCU) · Xu Ziyue (WHU) | Advisor: Xu Liang (College of Arts, SCU)",
    "footer.dataSrc": "China Railway · NRA · MNR Standard GeoJSON",
    "exh.pause": "Pause Tour",
    "exh.resume": "Resume Tour",
    "exh.exit": "Exit Kiosk",
    "exh.statusAuto": "EXHIBITION AUTO-CURATOR // BILINGUAL LOOP",
    "exh.statusPaused": "Visitor interacting · resumes auto-tour after 20s idle",
    "exh.statusManual": "Paused · select Resume Tour to continue",
    "exh.statusPanel": "Tour on hold while a panel is open",
    "exh.statusVisitor": "Visitor detected via Edge CV · gesture control active",
    "mob.heroCue": "Swipe down · 13-Act Journey",
    "mob.zoneMapNext": "↔ Switch scene · ↕ Scroll",
    "mob.zoneLivingNext": "↔ Hour · Tap city",
    "mob.zoneEng": "↔ Swipe to switch routes",
    "mob.zoneTrain": "↕ Scroll to explode · ↔ Drag to rotate",
    "mob.zoneEvoScroll": "Scroll years · Tap arrows to pan",
    "mob.zoneEvoPan": "Map pan active · Pinch to zoom · Tap arrows to exit",
    "mob.zoneEvoManual": "Slide for year · Tap arrows to pan",
    "evo.panOn": "Enable map panning",
    "evo.panOff": "Lock map and resume scrolling",
    "mob.zoneWheel": "↔ Swipe wheel · ↕ Scroll page",
    "mob.cardDetailCue": "↕ Scroll card for details",
    "mob.hscrollMore": "Swipe ›",
    "mob.tableMore": "Swipe columns ›",
  },
  fr: {
    pageTitle: "Pouls du Rail // Atlas Génératif du Réseau Grande Vitesse Chinois",
    "nav.manifesto": "Pouls",
    "nav.train": "CR400AF",
    "nav.evolution": "Genèse",
    "nav.zhongyuan": "Pivot",
    "nav.livingCircle": "Cercle 4h",
    "nav.frontiers": "Confins",
    "nav.engineering": "Génie",
    "nav.cadence": "Rythme",
    "nav.reachability": "Astrolabe",
    "nav.ledger": "Registre",
    "nav.hero": "Prologue",
    "nav.constellation": "Topologie",
    "nav.analytics": "Capacité",
    "btn.chapters": "Actes",
    "btn.sound": "Son",
    "btn.vision": "Gestes",
    "btn.ai": "Guide IA",
    "btn.exhibition": "Expo",
    "btn.liveMap": "Radar Live",
    "btn.methodology": "Sources",
    "pop.hero": "Prologue · Terre Orbitale",
    "pop.manifesto": "Télémétrie Macro",
    "pop.train": "CR400AF Éclaté 3D",
    "pop.evolution": "Genèse sur 19 Ans",
    "pop.zhongyuan": "Nœud Central de Zhengzhou",
    "pop.livingCircle": "Cercle de Vie 4h (07h00)",
    "pop.frontiers": "Ligne Hu & Pont ASEAN",
    "pop.engineering": "Reliefs Extrêmes & Bas Carbone",
    "pop.cadence": "Rythme & Diffusion Urbaine",
    "pop.reachability": "Astrolabe des 32 Capitales",
    "pop.constellation": "Topologie Multidimensionnelle",
    "pop.analytics": "Capacité & Structure",
    "pop.ledger": "Registre des 357 Tronçons",
    "hero.h1a": "Pouls du Rail",
    "hero.h1b": "Atlas Spatio-Temporel du Réseau Grande Vitesse Chinois",
    "hero.ctaTrain": "CR400AF en 3D",
    "hero.ctaLive": "Carte des trains",
    "hero.scrollCue": "Défiler pour explorer · ou activer Gestes sans contact",
    "sec.trainTitle": "Rame Grande Vitesse Fuxing CR400AF",
    "sec.zyBeat0": "La Vitesse Redessine la Géographie",
    "sec.zyBeat1": "Rayonnement Central : Étoile de Zhengzhou",
    "sec.zyBeat2": "Franchir les Reliefs · Équilibre Territorial",
    "sec.livingTitle": "Quatre heures de trajet",
    "sec.frBeat0": "29,5° de Latitude & 49,1° de Longitude",
    "sec.frBeat1": "Franchir la Ligne Démographique de Hu Huanyong",
    "sec.frBeat2": "12 Préfectures Autonomes & Corridor Chine–ASEAN",
    "sec.engTitle": "Ouvrages Extrêmes & Transition Bas Carbone",
    "sec.cadenceTitle": "Cadence de Mise en Service & Diffusion Urbaine",
    "sec.reachTitle": "Accessibilité des 32 Capitales & Astrolabe 4h",
    "sec.analyticsTitle": "Croissance du Réseau & Capacité",
    "sec.ledgerTitle": "Registre Complet des 357 Tronçons",
    "ai.title": "Symbiose · Guide IA Curatorial",
    "ai.sub": "284 villes · 357 tronçons · Trajets et durées estimés",
    "ai.tabNarrator": "Guide IA · Itinéraires",
    "ai.tabProvenance": "Co-Création & Crédits",
    "ai.placeholder": "Pékin à Chengdu, G1, CR400AF…",
    "ai.send": "Envoyer",
    "ai.prov1K": "01 // DIRECTION CURATORIALE DUALE",
    "ai.prov1P": "Co-création de Yang Yuanhang (Univ. du Sichuan) et Xu Ziyue (Univ. de Wuhan), sous la direction de Xu Liang (Faculté des Arts, Univ. du Sichuan) : esthétique ferroviaire OLED, narration en 13 actes (00–12), médiation trilingue ZH/EN/FR, sécurité applicative et gouvernance des données.",
    "ai.prov2K": "02 // INGÉNIERIE MULTI-AGENTS IA",
    "ai.prov2P": "Co-développé avec Gemini / Codex : maquette CAO SolidWorks 2020 du CR400AF, moteur Dijkstra sur 284 villes & topologie BFS, astrolabe radial des 32 pôles et assurance qualité automatisée.",
    "ai.prov3K": "03 // VISION LOCALE & PAYSAGE SONORE PENTATONIQUE",
    "ai.prov3P": "Inférence MediaPipe 100 % hors ligne sans envoi vidéo ; synthèse temps réel Web Audio en gamme pentatonique chinoise avec réverbération de salle (bande-son de la vidéo démo assistée par Suno).",
    "ai.prov4K": "04 // SOCLE DE DONNÉES OFFICIELLES",
    "ai.prov4P": "Bulletins China Railway & NRA, fond cartographique standard MNR, 357 tronçons LGV, matrice 32×32 des temps minimaux et 9 315 circulations GTFS en direct.",
    "footer.brand": "POULS DU RAIL",
    "footer.sub": "Atlas Génératif du Réseau Grande Vitesse Chinois",
    "footer.terminusTitle": "Terminus",
    "footer.terminusMeta": "357 tronçons · 284 villes-préfectures · 19 ans de croissance",
    "footer.backToStart": "Retour au Prologue ↑",
    "footer.startTour": "Lancer la Visite Expo",
    "footer.authors": "Co-auteurs : Yang Yuanhang (SCU) · Xu Ziyue (WHU) | Direction : Xu Liang (Faculté des Arts, SCU)",
    "footer.dataSrc": "China Railway · NRA · Fond MNR Standard",
    "exh.pause": "Pause",
    "exh.resume": "Reprendre",
    "exh.exit": "Quitter Expo",
    "exh.statusAuto": "MODE EXPOSITION // BOUCLE AUTOMATIQUE",
    "exh.statusPaused": "Interaction visiteur · reprise auto après 20 s",
    "exh.statusManual": "En pause · reprise manuelle",
    "exh.statusPanel": "Panneau ouvert · visite en pause",
    "exh.statusVisitor": "Visiteur détecté par vision locale · gestes actifs",
    "mob.heroCue": "Glisser · 13 actes",
    "mob.zoneMapNext": "↔ Changer de vue · ↕ Défiler",
    "mob.zoneLivingNext": "↔ Heure · Touchez la ville",
    "mob.zoneEng": "↔ Changer de ligne",
    "mob.zoneTrain": "↕ Éclater · ↔ Pivoter",
    "mob.zoneEvoScroll": "Années ↕ · Flèches pour déplacer",
    "mob.zoneEvoPan": "Pincer pour zoomer · Flèches pour sortir",
    "mob.zoneEvoManual": "Curseur pour l’année · Flèches pour déplacer la carte",
    "evo.panOn": "Activer le déplacement de la carte",
    "evo.panOff": "Verrouiller la carte pour défiler",
    "mob.zoneWheel": "↔ Pivoter · ↕ Défiler",
    "mob.cardDetailCue": "↕ Détails dans la carte",
    "mob.hscrollMore": "Glisser ›",
    "mob.tableMore": "Colonnes ›",
  },
};

function detectInitialLang() {
  try {
    const param = new URLSearchParams(window.location.search).get("lang")?.toLowerCase();
    if (param && SUPPORTED.includes(param)) return param;
  } catch {}
  try {
    const saved = window.localStorage?.getItem(STORAGE_KEY)?.toLowerCase();
    if (saved && SUPPORTED.includes(saved)) return saved;
  } catch {}
  return "zh";
}

let currentLang = typeof window !== "undefined" ? detectInitialLang() : "zh";
const listeners = new Set();

export function getLang() {
  return currentLang;
}

// Keep the original city identifiers as keys for all spatial and time lookups.
export const CITY_NAMES = {
  北京: "Beijing", 天津: "Tianjin", 上海: "Shanghai", 重庆: "Chongqing",
  石家庄: "Shijiazhuang", 太原: "Taiyuan", 呼和浩特: "Hohhot", 沈阳: "Shenyang",
  长春: "Changchun", 哈尔滨: "Harbin", 南京: "Nanjing", 杭州: "Hangzhou",
  合肥: "Hefei", 福州: "Fuzhou", 南昌: "Nanchang", 济南: "Jinan",
  郑州: "Zhengzhou", 武汉: "Wuhan", 长沙: "Changsha", 广州: "Guangzhou",
  南宁: "Nanning", 海口: "Haikou", 成都: "Chengdu", 贵阳: "Guiyang",
  昆明: "Kunming", 拉萨: "Lhasa", 西安: "Xi’an", 兰州: "Lanzhou",
  西宁: "Xining", 银川: "Yinchuan", 乌鲁木齐: "Urumqi", 香港: "Hong Kong",
  常州: "Changzhou", 深圳: "Shenzhen", 苏州: "Suzhou", 青岛: "Qingdao",
  厦门: "Xiamen", 桂林: "Guilin", 大理: "Dali", 三亚: "Sanya", 大连: "Dalian",
};
const FRENCH_CITIES = { 北京: "Pékin", 南京: "Nankin", 广州: "Canton", 拉萨: "Lhassa" };

export function displayCityName(name, lang = currentLang) {
  const short = name.replace(/(特别行政区|市)$/, "");
  if (lang === "zh") return short;
  return (lang === "fr" && FRENCH_CITIES[short]) || CITY_NAMES[short] || short;
}

export function t(key, lang = currentLang) {
  return (
    DICT[lang]?.[key] ??
    EXTRA_DICT[lang]?.[key] ??
    DICT.zh[key] ??
    EXTRA_DICT.zh[key] ??
    key
  );
}

export function onLanguageChange(cb) {
  if (typeof cb !== "function") return () => {};
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function applyDomTranslations(lang = currentLang) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = LANG_HTML[lang] || "zh-CN";
  document.documentElement.dataset.lang = lang;
  document.title = t("pageTitle", lang);

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const val = t(key, lang);
    if (val != null) el.textContent = val;
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    const val = t(key, lang);
    if (val != null) el.setAttribute("placeholder", val);
  });

  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    el.setAttribute("aria-label", t(el.dataset.i18nAria, lang));
  });

  const langBtn = document.getElementById("btnLangToggle");
  if (langBtn) {
    const codeEl = langBtn.querySelector(".lang-code-active");
    if (codeEl) codeEl.textContent = LANG_BADGE[lang] || "中";
    langBtn.setAttribute("data-lang", lang);
    langBtn.setAttribute(
      "aria-label",
      lang === "zh"
        ? "切换界面语言（当前：中文，点击切至 English）"
        : lang === "en"
        ? "Switch language (Current: English, click for Français)"
        : "Changer de langue (Actuel : Français, cliquer pour 中文)"
    );
  }
}

export function setLang(nextLang) {
  const normalized = SUPPORTED.includes(nextLang) ? nextLang : "zh";
  currentLang = normalized;
  try {
    window.localStorage?.setItem(STORAGE_KEY, normalized);
  } catch {}
  applyDomTranslations(normalized);
  for (const cb of listeners) {
    try {
      cb(normalized);
    } catch (err) {
      console.error("[CRH i18n] Listener error:", err);
    }
  }
  return normalized;
}

export function cycleLang() {
  const idx = SUPPORTED.indexOf(currentLang);
  const next = SUPPORTED[(idx + 1) % SUPPORTED.length];
  return setLang(next);
}

export function initI18n() {
  applyDomTranslations(currentLang);
  const btn = document.getElementById("btnLangToggle");
  if (btn) {
    btn.addEventListener("click", () => {
      cycleLang();
    });
  }
  return { getLang, setLang, cycleLang, t, onLanguageChange };
}
