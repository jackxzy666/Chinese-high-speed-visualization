# 中国高速铁路网络时空演化可视化 · 开发交接文档

```yaml
# HANDOFF_STATUS (供所有 Agent 开工前解析；修改后请立即推送至 origin/main)
status: IDLE
owner: Antigravity
started_at: 2026-11-28T01:12:00+08:00
updated_at: 2026-11-28T01:32:00+08:00
finished_at: 2026-11-28T01:32:00+08:00
locked_paths: []
current_task: ""
```

---

## 1. 项目当前全景

- **仓库**：`jackxzy666/Chinese-high-speed-visualization`
- **线上地址**：<https://jackxzy666.github.io/Chinese-high-speed-visualization/>
- **冷备分支**：`origin/backup/v2-orbital-redesign`（保留早期纯 2D 六幕 V2 基线，切勿覆盖或删除）
- **当前定位**：面向高校数据可视化竞赛的单页七幕沉浸式交互平台，将「全国高速铁路时空网络分析」与「真实 SolidWorks CR400AF 复兴号八节编组三维进站/分层拆解/悬停测控」统一于同一暗黑轨道遥测视觉体系中。

---

## 2. 七幕叙事架构与目录说明

| 幕次 | 锚点 | 核心模块 | 数据 / 引擎 |
|---|---|---|---|
| **Act 1** | `#hero` | 轨道日蚀首屏：Chrome 巨幅标题 + 357 区段星图 | `src/modules/hero.js` (Canvas 2D) |
| **Act 2** | `#manifesto` | 宏观态势宣言 + ORVION 3+1 阶梯指标 + 透视轨网 | `src/modules/scenes.js` (Canvas 2D) |
| **Act 3** | `#train` | **360vh 固定视口 CR400AF 进站 → 分层拆解 → 悬停测控** | `src/modules/trainShowcase.js` (Three.js r160 + `public/models/cr400af.glb`) |
| **Act 4** | `#constellation` | 对角三浮卡星群洞察（速率层级 / 阶段增速 / 中原辐射） | `src/modules/scenes.js` + ECharts |
| **Act 5** | `#evolution` | 100vh 全幅时空演化指挥舱 + 实时 BFS 拓扑双轨仪表 | `src/modules/commandMap.js` + `src/algorithms/topology.js` |
| **Act 6** | `#reachability` | 32 省会轨道等时圈 / 32×32 时间矩阵 / 省域双口径覆盖 | `src/modules/reachability.js` (ECharts) |
| **Act 7** | `#analytics` `#ledger` | 宏观运能对比、哑铃压缩图、全量 357 区段排序台账与空间抽屉 | `src/modules/analytics.js`, `src/modules/ledger.js` |

### 关键资源清单
- `public/models/cr400af.glb`（6.67 MB，gzip 约 3.18 MB）：直接从真实 SolidWorks 2020 参数化模型 `zongzhuangtu.easm`（HOOPS HSF V19.10 三角带流）无损解析并转换的标准 glTF 2.0 资产，采用节点实例化复用转向架、轮对、商务座椅与中间车厢几何，包含 `car_head` / `car_mid` / `car_panto` 三组可拆分工程层级。
- `public/fonts/`：离线自托管 `Orbitron-500.woff2`、`SpaceGrotesk-400.woff2`、`JetBrainsMono-400.woff2`，已在 `src/styles/tokens.css` 注册 `@font-face`。
- `public/vendor/`：离线自托管 `echarts.min.js` 与 `three/` r160（含 `GLTFLoader.js`、`RoomEnvironment.js`）。
- `public/data/`：`china.json`（自然资源部标准行政区划底图）与 `hsr-data.json`（357 区段、174 衔接段、284 城市、32×32 最短时间矩阵、2008—2024 宏观序列）。

---

## 3. 已淘汰方案与历史决策备忘

- **下线独立 `jingguang/` 子页与程序化放样模型（2026-11-28）**：原独立京广单线页割裂了全站全国路网叙事，且程序化车体精度有限，实测存在 GLSL `pow(0)` 引发 `UnrealBloomPass` 黑块、坐标双倍偏移与 HUD 碰撞等问题。现已统一收束为主站 Act 3 固定滚动叙事，并替换为真实 SolidWorks CR400AF 模型；如需查阅历史提交可回溯 commit `e873c89`。
- **放弃外链字体与外部后处理 Bloom**：Google Fonts 在国内存在超时风险，已全部转为本地 `woff2`；Act 3 采用 `RoomEnvironment` + 三点轨道布光 + ACES Filmic 色调映射，彻底规避金属/ANGLE 下 Bloom NaN 黑块风险并保障集成显卡帧率。

---

## 4. 本地运行与验收方式

```bash
# 启动零依赖静态服务（默认 4173，支持自定义 PORT=4174）
node server.mjs

# 浏览器访问
http://127.0.0.1:4173/
```

---

## 5. 变更与交接日志（按时间倒序）

### 2026-11-28 01:32 (+08:00) · Antigravity
- **状态**：已完成并经真浏览器目检验收，锁已释放（`IDLE`），已同步推送 `origin/main`。
- **变更摘要**：
  1. 解析真实 SolidWorks 2020 CR400AF 八节编组 CAD 模型（`zongzhuangtu.easm`，21,110 曲面 / 117 实例，严格按 HOOPS HSF `TKSH_TRISTRIPS` 三角带规则无损解码外表面曲率与法线），导出实例化优化的 `public/models/cr400af.glb`（6.67 MB，gzip 3.18 MB）。
  2. 新建主站 Act 3 固定视口三维叙事模块 `src/modules/trainShowcase.js` 并集成入 `index.html`、`src/main.js`、`src/styles/layout.css`、`src/styles/components.css`：支持滚动驱动 8 节复兴号进站（350→0 km/h）、7 大真实工程子系统分层拆解（流线车体 / 车顶导流 / 高压受电弓 / 商务座舱 / 客室座椅 / 无摇枕转向架 / 轮对制动）、鼠标悬停射线高亮与参数遥测卡、拖拽微调视角与底部快捷聚焦。
  3. 清理独立 `jingguang/`、`src/train/`、`tools/smoke/`、`docs/DEVELOPMENT-HISTORY.md` 及未使用的 `OrbitControls.js`。
  4. 修复主站基础设施：`src/styles/tokens.css` 启用离线本地 `@font-face` 并移除 `index.html` 的 Google Fonts 外链；`server.mjs` 支持目录首页解析与 `.glb` MIME 类型。
  5. 建立根目录 `AGENTS.md` 与统一交接文档 `docs/HANDOFF.md`（引入 `WORKING/IDLE` 锁头与仅文档推送规范）。
- **验证情况（真浏览器 1440×900 完整目检）**：
  - 控制台错误 `0`、页面异常 `0`、失败请求 `0`、Google Fonts 外网请求 `0`；`public/models/cr400af.glb` 返回 `200 OK`；无横向溢出。
  - 目检修复初版车体曲面三角带解码导致的马赛克/面片瑕疵，复检确认车头流线曲率、红色色带、暗色窗带、受电弓、座椅、转向架与轮对均平滑无破面、无 Bloom 黑块、HUD 零重叠。
  - 实测 7 大子系统鼠标悬停射线拾取与 `#trainTooltip` 卡片、底部快捷聚焦按钮及拆解/合拢切换均响应正常；Act 1—7 全站图表与 357 区段台账渲染完整。
- **后续建议**：
  - 若比赛答辩需离线单文件打包（`scripts/build-standalone.mjs`），需同步评估 `.glb` 体积或采用目录离线包配合 `node server.mjs` 演示。
  - 可视现场大屏比例进一步微调 Act 3 材质金属高光或增加答辩演示快捷键。
