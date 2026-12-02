import { buildReachabilityIndex, computeTopologyMetrics } from "../algorithms/topology.js?v=20261202c";
import { shortCityName } from "../data/loader.js?v=20261202c";
import { sonifier } from "./sonification.js?v=20261202c";

const QUICK_PROMPTS = [
  { label: "成都 4h 生活圈", query: "从成都出发 4 小时能抵达哪些城市？" },
  { label: "郑州为何全国 #1", query: "郑州为什么是全国第一高铁枢纽？" },
  { label: "胡焕庸线与东盟陆桥", query: "高铁如何跨越胡焕庸线并连通东盟？" },
  { label: "扩张峰值与 12 月节律", query: "2008 至 2026 哪一年扩张最快？" },
  { label: "CR400AF 三维工程", query: "复兴号 CR400AF 采用了哪些工程技术？" },
  { label: "智艺共生 AI 共创", query: "AI 如何与人类协同共创这件交互艺术装置？" },
];

/**
 * 「智艺共生」AI Curatorial Narrator & Co-Creation Provenance Drawer
 * Deterministic local semantic engine querying live hsr-data.json / BFS / 32x32 matrix
 * with 1-click camera dispatch into any act or hub. Works 100% offline in gallery kiosks.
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
  const cityMetaByName = new Map((data.C || []).map((c) => [c.n, c]));
  const topo2026 = computeTopologyMetrics(data, 2026, "all", "all");

  // Map short aliases (e.g. 成都, 郑州, 哈尔滨, 香港) to exact label index
  const aliasToIdx = new Map();
  reachIndex.labels.forEach((full, idx) => {
    const short = shortCityName(full);
    aliasToIdx.set(full, idx);
    aliasToIdx.set(short, idx);
    if (short === "呼和浩特") aliasToIdx.set("呼市", idx);
    if (short === "乌鲁木齐") aliasToIdx.set("乌市", idx);
  });

  function findMentionedCities(text) {
    const found = [];
    const seen = new Set();
    // Sort keys longest-first so 哈尔滨 matches before shorter substrings
    const keys = [...aliasToIdx.keys()].sort((a, b) => b.length - a.length);
    for (const k of keys) {
      const pos = text.indexOf(k);
      if (pos >= 0) {
        const idx = aliasToIdx.get(k);
        if (!seen.has(idx)) {
          seen.add(idx);
          found.push({ idx, pos, name: reachIndex.labels[idx], short: shortCityName(reachIndex.labels[idx]) });
        }
      }
    }
    found.sort((a, b) => a.pos - b.pos);
    return found;
  }

  function answerQuery(rawQuery) {
    const q = String(rawQuery || "").trim();
    const qLow = q.toLowerCase();
    const mentioned = findMentionedCities(q);

    // 1. Two-city pair shortest travel time lookup
    if (mentioned.length >= 2) {
      const a = mentioned[0];
      const b = mentioned[1];
      const h = reachIndex.matrix[a.idx]?.[b.idx];
      const sa = reachIndex.summaries[a.idx];
      if (h != null) {
        return {
          tag: "PAIR TELEMETRY // 32×32 MATRIX",
          title: `${a.short} ↔ ${b.short}：最短高铁约 ${h.toFixed(2)} 小时`,
          body:
            `依据 32 座省会最短旅行时间矩阵，${a.short}至${b.short}高铁耗时约 **${h.toFixed(1)} 小时**` +
            `${h <= 4 ? "（已落入 4 小时黄金商务生活圈）" : h <= 8 ? "（可实现当日往返或半日跨区通达）" : "（跨越中国多级地形阶梯的长距离骨干联程）"}。` +
            `${a.short}当前 4 小时直达 ${sa.c4} 座省会、全网可达排名 #${sa.rank}。`,
          actions: [
            { label: `星轮锁定 ${a.short} →`, run: () => hooks.focusReachHub?.(a.name, "wheel", true, false) },
            { label: `切换等时圈视图`, run: () => hooks.focusReachHub?.(a.name, "isochrone", false, false) },
          ],
        };
      }
      return {
        tag: "PAIR TELEMETRY // ISLAND / PLATEAU",
        title: `${a.short} ↔ ${b.short}：暂未并入大陆高铁直联矩阵`,
        body: `拉萨与海口因青藏高原电气化铁路与琼州海峡跨海特征，在 32×32 大陆高铁主网矩阵中作独立空值标注（海南已建成全球首条热带环岛高铁）。`,
        actions: [{ label: "查看疆域与四极 →", run: () => hooks.focusFrontiersBeat?.(0) }],
      };
    }

    // 2. AI Co-Creation / Exhibition Theme ("智艺共生")
    if (/(ai|智艺|共创|人工智能|模型|创作|艺术|声景|声音|展览|东盟年会)/i.test(q)) {
      return {
        tag: "SYMBIOSIS // HUMAN × AI CO-CREATION",
        title: "智艺共生：人类策展 × 多智能体 AI × 实时算法生成",
        body:
          `本装置采用「人类策展叙事 × 多智能体 AI 协同工程 × 实时数据美学生成」三层共创范式：` +
          `人类创作者确立纯黑 OLED 航天遥测视觉语法、中原「中/米」人文脉络与西南—东盟陆桥主题；多智能体 AI（Gemini / Codex）协同解析 SolidWorks CR400AF 工程模型、构建 BFS 拓扑与 32 枢纽放射星轮算法，并将 357 条区段与实时列车坐标转译为中国五声音阶（宫商角徵羽）动态声景。`,
        actions: [
          { label: "开启五声数据声景 ♫", run: () => sonifier.enable() },
          { label: "进入展厅双语巡航 →", run: () => hooks.startExhibition?.() },
        ],
      };
    }

    // 3. China–ASEAN / Hu Line / Ethnic Prefectures
    if (/(东盟|中老|老挝|万象|陆海|胡焕庸|自治州|西部|疆域|边疆)/i.test(q)) {
      return {
        tag: "FRONTIERS // HU LINE & CHINA–ASEAN BRIDGE",
        title: "跨越胡焕庸线 46 城，向西南延伸中老—东盟陆桥",
        body:
          `截至 2026 年，中国高铁覆盖 284 座地级及以上城市，其中黑河—腾冲胡焕庸线东 238 城（83.8%）、线西从 0 跃升至 46 城（16.2%），含 12 个少数民族自治州。` +
          `在西南方向，**中老铁路（昆明—磨憨—万象，1,035 km，2021.12 贯通）**与**西部陆海新通道（成渝—贵阳—南宁对接东盟）**正把中国高铁路网的时空压缩效应延展至东盟陆疆。`,
        actions: [
          { label: "聚焦东盟陆桥与 12 自治州 →", run: () => hooks.focusFrontiersBeat?.(2) },
          { label: "查看胡焕庸线 284 城点阵", run: () => hooks.focusFrontiersBeat?.(1) },
        ],
      };
    }

    // 4. Evolution peak / cadence / 12月
    if (/(峰值|最快|扩张|节律|12月|十二月|2014|2019|演化|历史)/i.test(q)) {
      return {
        tag: "EVOLUTION // 19-YEAR CADENCE & BFS",
        title: "2014 里程峰值与 2019 加密爆发：52.4% 集中于 12 月开通",
        body:
          `357 条高铁区段在 2008—2026 年呈现清晰的三阶段脉冲：2014 年兰新与贵广投运创单年 **5,863 km** 早期高峰；2019 年单年开通 **29 段 / 4,400 km**，郑州「米」字与京张智启集中落网；全量台账中 **187 条（52.4%）**集中于 12 月压轴投运，形成独特的中国基建年度工程节律。` +
          `当前最大连通子图占比已达 **${topo2026.giantRatio.toFixed(1)}%**。`,
        actions: [
          { label: "定位 2019 爆发帧 →", run: () => hooks.jumpEvolutionYear?.(2019.95) },
          { label: "查看 12 月极坐标星盘", run: () => hooks.scrollToSection?.("cadence") },
        ],
      };
    }

    // 5. CR400AF / 3D Train / Engineering
    if (/(复兴号|cr400|3d|三维|拆解|受电弓|转向架|秦岭|工程)/i.test(q)) {
      return {
        tag: "ROLLING STOCK // CR400AF-8 CAD TELEMETRY",
        title: "复兴号 CR400AF：真实 SolidWorks 参数化工程八节编组",
        body:
          `第三幕三维动车组无损转换自真实 SolidWorks 2020 工程装配体（8 节 4M4T 编组、总牵引功率 10,140 kW、流线头车气动减阻 −12%、客室噪声 ≤65 dB），支持从 350 km/h 进站减速到车顶导流、高压受电弓、商务舱与转向架 7 大子系统的实时分层拆解与钛金/蓝图双模透视。`,
        actions: [
          { label: "前往复兴号三维拆解 →", run: () => hooks.scrollToSection?.("train") },
          { label: "查看秦岭西成工程剖面", run: () => hooks.scrollToSection?.("engineering") },
        ],
      };
    }

    // 6. Live Running Trains Map
    if (/(实时|实况|晚点|列车|运行图|动车|此刻|现在)/i.test(q)) {
      return {
        tag: "LIVE RADAR // 9,315 GTFS + REAL-TIME DELAY",
        title: "全国动车组实时运行图：9,315 班次与正晚点动态对齐",
        body:
          `内置 9,315 班 G / D / C 动车组与 1,777 站折线坐标，支持联网同步全国正晚点实况增量补丁（正点冰薄荷 / 6–14 分晚点琥珀 / ≥15 分告警红），断网时自动无感切换离线图定推算，保证展厅全天候零故障运行。`,
        actions: [{ label: "立即打开全国实时运行图 ↗", run: () => hooks.openRunningMap?.() }],
      };
    }

    // 7. Single provincial capital dynamic dossier (works for ALL 32 capitals!)
    if (mentioned.length === 1) {
      const target = mentioned[0];
      const s = reachIndex.summaries[target.idx];
      const meta = cityMetaByName.get(target.name);
      const top4 = s.destinations
        .filter((d) => d.hours <= 4.0)
        .slice(0, 6)
        .map((d) => `${d.shortName} ${d.hours.toFixed(1)}h`)
        .join("、");
      const extraNote =
        target.short === "成都"
          ? "西成高铁以 93.5% 桥隧比穿透秦岭（压缩 −81.2%），使成都成为连接关中、西南喀斯特与中老—东盟陆桥的战略门户。"
          : target.short === "郑州"
          ? "京广南北与徐兰东西在中原交汇成「中」，叠加郑太、郑济、郑渝、郑阜合八向放射成「米」，位居全国可达性首位。"
          : `全网省会平均可达耗时 ${s.avgHours != null ? s.avgHours.toFixed(1) + " 小时" : "—"}，构筑区域高速廊道节点。`;

      const actions = [
        { label: `星轮锁定 ${target.short} →`, run: () => hooks.focusReachHub?.(target.name, "wheel", true, false) },
      ];
      if (["郑州市", "北京市", "上海市", "武汉市", "成都市", "广州市"].includes(target.name)) {
        actions.push({
          label: `推演 ${target.short} 07:00 生活圈`,
          run: () => hooks.focusLivingOrigin?.(target.name, 4.0, true),
        });
      } else if (target.short === "郑州") {
        actions.push({ label: "进入中原「米」字专章", run: () => hooks.scrollToSection?.("zhongyuan") });
      }

      return {
        tag: `HUB DOSSIER // RANK #${s.rank} OF 32`,
        title: `${target.name}：4 小时直达 ${s.c4} 座省会 · 8 小时覆盖 ${s.c8} 座`,
        body:
          `首通年份 **${meta?.y0 || "—"}**，高铁客运站 **${meta?.st || 0}** 座。` +
          (top4 ? `4 小时黄金圈覆盖：**${top4}**${s.c4 > 6 ? ` 等共 ${s.c4} 座省会` : ""}。` : "暂未形成 4 小时省会直达圈。") +
          extraNote,
        actions,
      };
    }

    // Fallback poetic overview
    return {
      tag: "CURATORIAL GUIDE // CHINA HSR ATLAS",
      title: "19 年时空压缩 · 4.8 万公里 · 284 座通达城市",
      body:
        `你可以直接询问任意省会城市（如「成都」「郑州」「武汉」「昆明」「哈尔滨」）或城市对（如「成都到北京」），也可以探索「胡焕庸线与东盟陆桥」「复兴号 3D」「实时运行图」或「AI 智艺共创流程」，我将即时检索实时路网数据并为你调度视角。`,
      actions: [
        { label: "查看 32 枢纽放射星轮 →", run: () => hooks.focusReachHub?.("郑州市", "wheel", true, false) },
        { label: "开启展厅双语巡航", run: () => hooks.startExhibition?.() },
      ],
    };
  }

  function renderHtmlBold(str) {
    return str.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  }

  function appendExchange(question, res) {
    if (!feedEl) return;
    const card = document.createElement("article");
    card.className = "ai-msg";
    card.innerHTML =
      `<div class="ai-msg-q"><span>Q</span>${question}</div>` +
      `<div class="ai-msg-a">` +
      `<div class="mono ai-msg-tag">${res.tag}</div>` +
      `<h4>${res.title}</h4>` +
      `<p>${renderHtmlBold(res.body)}</p>` +
      `<div class="ai-msg-actions"></div>` +
      `</div>`;

    const actHost = card.querySelector(".ai-msg-actions");
    for (const act of res.actions || []) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ai-action-btn mono";
      btn.textContent = act.label;
      btn.addEventListener("click", () => {
        act.run?.();
        if (window.innerWidth <= 960) closeDrawer();
      });
      actHost.appendChild(btn);
    }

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

  function openDrawer() {
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    openBtn.classList.add("active");
    openBtn.setAttribute("aria-expanded", "true");
    if (feedEl && feedEl.children.length === 0) {
      appendExchange("智艺共生 · 导览启幕", answerQuery("AI 智艺共创"));
    }
  }

  function closeDrawer() {
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    openBtn.classList.remove("active");
    openBtn.setAttribute("aria-expanded", "false");
  }

  if (chipsHost) {
    chipsHost.innerHTML = QUICK_PROMPTS.map(
      (p, i) => `<button type="button" class="ai-chip" data-prompt-idx="${i}">${p.label}</button>`
    ).join("");
    chipsHost.querySelectorAll("[data-prompt-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = QUICK_PROMPTS[Number(btn.dataset.promptIdx)];
        if (item) runQuestion(item.query);
      });
    });
  }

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
