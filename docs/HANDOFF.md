# 中国高速铁路网络时空演化可视化 · 开发交接文档

```yaml
# HANDOFF_STATUS (供所有 Agent 开工前解析；修改后请立即推送至 origin/main)
status: IDLE
owner: muamu925c
started_at: 2026-11-28T11:06:00+08:00
updated_at: 2026-11-28T11:09:00+08:00
finished_at: 2026-11-28T11:09:00+08:00
locked_paths: []
current_task: ""
```

---

## 1. 项目当前全景

- **仓库**：`jackxzy666/Chinese-high-speed-visualization`
- **线上地址**：<https://jackxzy666.github.io/Chinese-high-speed-visualization/>
- **冷备分支**：`origin/backup/v2-orbital-redesign`（保留早期纯 2D 六幕 V2 基线，切勿覆盖或删除）
- **当前定位**：面向高校数据可视化竞赛的长卷沉浸式滚动叙事交互平台（总行程约 `2,100vh`，纯 OLED `#000000` 轨道遥测体系），以「星轨俯瞰 → 宏观态势 → 复兴号 CR400AF 真实三维拆解 → 五幕拓扑相变演化 → 时空折叠与郑州中原「中 / 米」字枢纽 → 32 省会可达性交互 → 星群与运能分析 → 357 区段台账」串联完整叙事。

---

## 2. 长卷固定滚动叙事架构与目录说明

| 幕次 | 锚点 | 行程与形态 | 核心模块 | 数据 / 引擎 |
|---|---|---|---|---|
| **Act 1** | `#hero` | `185vh` 固定视口缩放 | 巨幅行星地平线地球 + 六大宏观骨架 + 双轨立体左至右环绕字幕 | `src/modules/hero.js` (Canvas 2D) |
| **Act 2** | `#manifesto` | 叙事铺陈 | 三行非对称宣言 + ORVION 3+1 阶梯指标 + 五纪元横向编年轨 | `src/modules/scenes.js` (Canvas 2D) |
| **Act 3** | `#train` | `440vh` 固定视口四段叙事 | **CR400AF 真实三维进站 → 透视 → 全系拆解 → 悬停测控（钛金实体 / 蓝图线框双模）** | `src/modules/trainShowcase.js` (Three.js r160 + `public/models/cr400af.glb`) |
| **转场** | `#bridge` | `76svh` 尺度跃迁 | 单列 209m 动车组 → 4,806 标准组 → 48,000 km 轨网光束进度 | Native CSS `view()` Timeline |
| **Act 4** | `#evolution` | `460vh` 固定视口五幕相变 | 滚动驱动 2010→2013→2016→2020→2026 拓扑相变指挥舱 + 实时 BFS 仪表（触控即切自由模式） | `src/modules/commandMap.js` + `src/algorithms/topology.js` |
| **Act 5A** | `#zhongyuan` | `380vh` 固定视口三幕叙事 | **时空折叠压缩条 → 镜头聚焦郑州「米 / 中」字八向枢纽（4h 直达 15 省会 #1）→ 西部均衡突破** | `src/modules/zhongyuanStory.js` (Canvas 2D) |
| **Act 5B** | `#reachability` | 自由交互实验舱 | 32 省会轨道等时圈（默认郑州）/ 32×32 时间矩阵 / 32 省双口径覆盖 | `src/modules/reachability.js` (ECharts) |
| **Act 6** | `#constellation` `#analytics` | 结构洞察与多维分析 | 对角三浮卡星群拓扑 + 宏观三视角图表、三阶段增速、哑铃压缩与动车运能 | `src/modules/scenes.js`, `src/modules/analytics.js` |
| **Act 7** | `#ledger` | 全量证据台账 | 357 区段可搜可排序台账 + 滑出式站级空间定位抽屉 | `src/modules/ledger.js` |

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

### 2026-11-28 11:09 (+08:00) · by muamu925c
- **状态**：已完成并推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要**：
  1. **修复 Act 2 地图被压扁失真（`src/modules/scenes.js`、`src/styles/layout.css`）**：移除 `initManifestoScene` 中将经纬度分别乘以画布 `w`/`h` 导致的 2.65× 横向拉伸透视公式，替换为等比例 `cos(35°)` 均匀投影（`Math.min(w / 58, h / 39)`），并适度增高 `.orvion-backdrop` 至 `360px`，保证中国版图比例端正舒展。
  2. **补全首屏地球三层级 15 条「八纵八横」路网（`src/data/corridors.js`、`src/modules/hero.js`）**：在巨幅地球上构建清晰的三层级亮度梯度——一层琥珀核心轴（京广、陆桥交汇郑州）、二层冰薄荷主干（京沪、京哈、沿海、沿江、沪昆、京昆、京港）、三层极细支脉（包银海、贵广、南广、青银、东北延伸/哈大、海南环岛），兼顾全国版图完整度与视觉通透感。
- **验证情况**：已通过 `node --check` 静态语法校验并推送线上。

### 2026-11-28 02:22 (+08:00) · by muamu925c
- **状态**：已完成并推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（全面消除向下滚动与地图缩放/表格/侧栏的滚轮冲突）**：
  1. **解除双地图滚轮劫持（`src/modules/commandMap.js`、`src/modules/reachability.js`、`index.html`、`src/styles/components.css`）**：将 Act 4 演化地图（`#cMap`）与 Act 5B 等时圈地图（`#cIsoMap`）的 ECharts `geo.roam` 由 `true` 改为 `"move"`（保留顺滑拖拽平移、彻底禁止普通滚轮/双指竖滑触发地图缩放），同时在两张地图角落新增极简 `+ / − / ↺` 缩放控制按钮，并支持 `Ctrl / ⌘ + 滚轮`（及触控板双指捏合）精准缩放。
  2. **台账表格去内嵌竖向滚动并升级分页（`src/modules/ledger.js`、`index.html`、`src/styles/components.css`）**：取消 `.table-wrapper` 的 `max-block-size: 560px` 内嵌竖向滚动条（改为 `overflow-y: visible`，仅窄屏允许横向滑动），默认每页渲染 18 条并配备「上一页 / 下一页 / 展开全部 357 条」分页控件，排序与筛选跨全量 357 条即时生效，彻底消除路过表格时的滚动卡停。
  3. **消除侧栏意外滚动陷阱（`src/modules/reachability.js`、`src/styles/layout.css`、`src/styles/components.css`）**：Act 5B 右侧省会目标列表 `#isoDestList` 默认展示最近的 8 座核心省会（无内部滚动条）并提供一键「展开全部 31 座省会 / 收起列表」按钮；Act 4 右上 `.hud-tr` 移除多余纵向滚动容器，底部 `.new-chips` 锁定仅横向滑动。
- **验证情况**：全部修改模块通过 `node --check` 静态校验与 DOM ID 完整性检查，待在 Chrome 刷新 `http://127.0.0.1:4174/` 实测全程无阻滞纵向滚动体验。

### 2026-11-28 02:16 (+08:00) · by muamu925c
- **状态**：已完成并推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要**：
  1. **首屏巨幅行星地球、精简骨架与左至右双星环修正（`src/data/corridors.js`、`src/modules/hero.js`、`src/styles/layout.css`）**：
     - 将 `#hero` 改造为 `185vh` 固定视口缩放幕，画布全幅铺底确保底部标题/CTA 完整落于 `100svh` 内不再裁切；地球半径放大至行星地平线比例（直径约 2.1× 提升，中国版图面积约 4.5× 提升）。
     - 首屏路网由 22 条精简为 6 条最具辨识度的国家级宏观骨架（`京广主脊`、`陆桥横轴` 琥珀高亮交汇于郑州，叠加 `京沪`、`京哈`、`沿江`、`沪昆`），省界描边降噪不重复绘制，仅保留 7 座舒展地标锚点，彻底消除地图线网拥挤。
     - 修复双轨立体星环前景文字反向倒排与字距稀疏问题：改为按 CJK/ASCII 宽度比例排布、负向角步进（`phase - angle`）并沿阅读切线对齐，外环弧绕华北上方、内环弧绕华南下方，清晰实现左至右流畅阅读且零遮挡中国版图。
  2. **五幕长卷固定滚动叙事重构与「时空折叠 · 郑州中原枢纽」专章（`src/modules/zhongyuanStory.js`、`src/modules/commandMap.js`、`src/modules/trainShowcase.js`、`index.html`、`src/main.js`、`src/styles/layout.css`、`src/styles/components.css`）**：
     - **Act 3 (`#train`, `440vh`)**：在左上角 HUD 新增随四段滚动自动同步的单行工程遥测读数（`#trainPhaseNote`）。
     - **Act 4 (`#evolution`, `460vh`)**：将时空演化指挥舱前置并升级为固定视口五幕 BFS 拓扑相变剧场（2010 离散点火 → 2013 双脊纵贯·中原合龙 → 2016 东西合围·拓扑相变 → 2020 峰值加密·挺进西部 → 2026 全网定格），左下悬浮精简叙事卡与可点击节点，一旦用户操作时间轴或筛选即无缝释放为自由探索模式。
     - **Act 5A (`#zhongyuan`, `380vh`)**：新增「时空折叠与中原『中』枢」固定视口叙事剧场，三段连续演绎「时间折叠距离动态压缩条 → 镜头推入河南与郑州『米 / 中』字八向放射网与 4h 直达 15 省会全国首位对比（实时读取 `hsr-data.json` 32×32 矩阵） → 跨越东西区域均衡覆盖」，自然承接 `#reachability` 交互等时圈。
     - 同步调整顶栏与右侧章节导航顺序及无障碍 `prefers-reduced-motion: reduce` 静态降级布局。
- **验证情况**：全部 ES Modules（含新增 `src/modules/zhongyuanStory.js`）均通过 `node --check` 静态语法校验；本地开发服务器 `:4174` 运行正常。因环境内置 webview 浏览器会话处于断连状态，本轮画面仍待在本地 Chrome 刷新 `http://127.0.0.1:4174/` 做最终视觉目检确认。

### 2026-11-28 01:58 (+08:00) · by muamu925c
- **状态**：已完成并推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要**：
  1. **修复首屏地球与乱线（`src/data/corridors.js`、`src/modules/hero.js`、`src/modules/scenes.js`）**：移除假扁椭圆 `.horizon-dome`，重构为面向中国的真实三维正射球面地球（接入自然资源部 `china.json` 省界/国界/南海九段线 + 全半球欧亚及印太大陆轮廓 + 真实球面经纬网 + 瑞利大气散射弧光），并将首屏/Act 2/Act 4 原始 344 条散乱直线弦替换为 22 条真实多站「八纵八横」骨干走廊。
  2. **首屏双轨立体环绕字幕（`src/modules/hero.js`）**：围绕地球渲染前后深度遮挡的双倾角反向旋转星环文字（外环冰薄荷承载空间骨干走廊，内环轨道琥珀承载 CR400AF 与时空压缩指标，寓意「双线对开 · 八纵八横」），不遮挡中国主视觉。
  3. **复兴号暗黑科技质感与蓝图线框双模式（`src/modules/trainShowcase.js`）**：将写实红白涂装升级为契合全站调性的「暗黑航天钛合金实体 + 琥珀流光色带 + 冰薄荷 CAD 边缘线框」（`钛金实体`），并在右上角新增一键切换 **`蓝图线框`** 全息 CAD 透视模式；Act 3 滚动行程扩展至 `440vh` 四段叙事（进站 → 透视 → 拆解 → 测控）。
  4. **纯黑基底与现代动效/长叙事升级（`tokens.css`、`layout.css`、`components.css`、`motion.js`、`index.html`）**：全站底色压深至 `#000000` OLED 纯黑（颗粒层改为 `overlay` 混合不发灰）；新增流光文字、按行遮罩揭示、模糊/幕布揭示、打字机、乱码解码、带 WCAG 2.2.2 暂停/播放按钮的遥测跑马灯、滚动横向五纪元编年轨、Act 3→4 尺度跃迁转场幕（`#bridge`）及右侧章节快速定位轨；全面遵循 `modern-web-guidance`，以原生 CSS Scroll-Driven Animations 驱动合成器线程 `scaleX`/`translate3d`，改为 opt-in `prefers-reduced-motion: no-preference`。
- **验证情况**：全部 ES Modules 已通过 `node --check` 静态语法校验且本地服务器（`:4174`）正常运行；因内置 webview 浏览器会话断开，画面留待本地 Chrome 刷新复核。

### 2026-11-28 01:32 (+08:00) · by muamu925c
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
