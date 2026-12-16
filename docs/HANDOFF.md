# 中国高速铁路网络时空演化可视化 · 开发交接文档

```yaml
# HANDOFF_STATUS (供所有 Agent 开工前解析；修改后请立即推送至 origin/main)
status: IDLE
owner: null
started_at: 2026-12-16T20:07:51+08:00
updated_at: 2026-12-16T21:10:25+08:00
finished_at: 2026-12-16T21:10:25+08:00
locked_paths: []
current_task: null
```

---

## 1. 项目当前全景

- **仓库**：`jackxzy666/Chinese-high-speed-visualization`
- **正式站** <https://rail.nichuan.shop/> · **GitHub Pages** <https://jackxzy666.github.io/Chinese-high-speed-visualization/>
- **冷备分支**：`origin/backup/v2-orbital-redesign`（保留早期纯 2D 六幕 V2 基线，切勿覆盖或删除）
- **当前定位**：面向高校数据可视化竞赛的 **13 章（00–12）沉浸式长卷叙事交互平台**（纯 OLED `#000000` 轨道遥测体系、零外部 CDN、零滚轮冲突），完整覆盖宏观星轨、CR400AF 真实三维工程拆解、19 年逐帧连续演进、郑州中原「中 / 米」字枢纽、07:00 四小时生活圈推演、胡焕庸线与四极疆域、极限地貌与低碳对比、12 月工程节律罗盘、城市扩散波次、32 省会可达性实验舱及 357 区段分页台账。

---

## 2. 十三章长卷叙事架构与目录说明（编号 00–12，与侧边栏 / 章节菜单 / 左下角浮动导航一致）

表内固定视口章节高度为桌面默认值。移动端按实际视口高度 `--app-vh` 计算，00、02、03、04、05、06 依次乘以 1.45、2.7、3.1、2.2、2.15、2.2。系统开启减少动态效果时，保留分步操作。

| 幕次 | 锚点 | 行程与形态 | 核心模块 | 数据 / 引擎 |
|---|---|---|---|---|
| **00** | `#hero` | `150vh` 固定视口缩放 | 巨幅行星地球 + 骨干轨网与双层环绕字幕 | `src/modules/hero.js` (Canvas 2D) |
| **01** | `#manifesto` | 非对称宏观宣言 | 三行宣言 + ORVION 3+1 阶梯指标 + 等比例国界图 + 五纪元编年轨 | `src/modules/scenes.js` (Canvas 2D) |
| **02** | `#train` | `340vh` 固定视口四段叙事 | **CR400AF 真实三维进站 → 透视 → 7 子系统拆解 → 悬停测控（钛金 / 蓝图双模）** | `src/modules/trainShowcase.js` (Three.js r160 + `cr400af.glb`)，无 WebGL 时按需载入 `src/modules/trainCanvasRenderer.js` |
| **—** | `#bridge` | `76svh` 尺度跃迁 | 单列 209m → 4,806 标准组 → 48,000 km 轨网光束进度 | Native CSS `view()` Timeline |
| **03** | `#evolution` | **`430vh` 固定视口 19 年连续演进** | **2008 → 2026 逐年 19 帧无缝滚动延时** + 实时里程/BFS 双轨迷你折线 + BFS 仪表 | `src/modules/commandMap.js` + `topology.js` |
| **04** | `#zhongyuan` | `260vh` 固定视口三幕叙事 | 时空压缩动态条 → 郑州「米 / 中」字八向枢纽（4h 15 省会 #1）→ 西部突破 | `src/modules/zhongyuanStory.js` (Canvas 2D) |
| **05** | `#livingCircle` | `210vh` 固定视口时间沙盘 | **07:00→11:00 四小时生活圈实时推演**（默选郑州东，可切 6 大枢纽实时解锁到站） | `src/modules/livingCircle.js` (Canvas 2D) |
| **06** | `#frontiers` | **`250vh` 固定视口扫描剧场** | **四极疆域（伊春/三亚/博尔塔拉/双鸭山）→ 胡焕庸线 238 vs 46 城 → 12 民族自治州** | `src/modules/frontiersStory.js` (Canvas 2D) |
| **07** | `#engineering` | 交互剖面与基准对比 | **四大极限地貌工程高程/桥隧剖面雷达** + 800km 高铁/民航/公路耗时与碳排对比 | `src/modules/engineeringLab.js` (Canvas + ECharts) |
| **08** | `#cadence` | 多维规律实验舱 | **12 月工程节律极坐标罗盘（52.4%）+ 19×12 热力 + 284 城扩散流 + 435 省会对/多站枢纽** | `src/modules/cadenceDiffusion.js` (ECharts) |
| **09** | `#reachability` | 自由交互实验舱 | 32 省会轨道等时圈 / 32×32 时间矩阵 / 32 省双口径覆盖 | `src/modules/reachability.js` (ECharts) |
| **10** | `#constellation` | 多维拓扑星群 | 对角三浮卡星群 | `src/modules/scenes.js` |
| **11** | `#analytics` | 宏观运能（2008—2024 国家统计序列） | 宏观三视角图表、三阶段增速、哑铃压缩与动车运能 | `src/modules/analytics.js` |
| **12** | `#ledger` | 全量证据台账 | 357 区段无滚动陷阱分页台账（18 条/页）+ 滑出式站级空间定位抽屉 | `src/modules/ledger.js` |

### 关键资源清单
- `public/models/cr400af.glb`（6.67 MB，gzip 约 3.18 MB）：直接从真实 SolidWorks 2020 参数化模型 `zongzhuangtu.easm`（HOOPS HSF V19.10 三角带流）无损解析并转换的标准 glTF 2.0 资产，采用节点实例化复用转向架、轮对、商务座椅与中间车厢几何，包含 `car_head` / `car_mid` / `car_panto` 三组可拆分工程层级。
- `public/fonts/`：离线自托管 `Orbitron-500.woff2`、`SpaceGrotesk-400.woff2`、`JetBrainsMono-400.woff2`，已在 `src/styles/tokens.css` 注册 `@font-face`。
- `public/vendor/`：离线自托管 `echarts.min.js` 与 `three/` r160（含 `GLTFLoader.js`、`RoomEnvironment.js`）。
- `public/data/`：`china.json`（自然资源部标准行政区划底图）、`hsr-data.json`（357 区段、174 衔接段、284 城市、32×32 最短时间矩阵、2008—2024 宏观序列）与 `running-trains.json`（2026-11-24 版 9,315 班 G/D/C 动车组时刻与 1,777 站折线坐标，CC BY 4.0）。
- **原生全国实况运行图雷达（`#runningDialog`）**：由 `src/data/runningSchedule.js`、`src/data/liveDelayClient.js`、`src/modules/runningMap.js`、`src/modules/runningTrains.js` 与 `src/styles/running.css` 构成，直接消费 `https://www.yupiao.info/api/delay/live` 全量快照与 `&since=<rev>` 60 秒增量补丁，渲染于本站自研纯黑 OLED 轨道底图之上，断网或超时自动无感回退至离线 GTFS 图定推算。

---

## 3. 已淘汰方案与历史决策备忘

- **下线独立 `jingguang/` 子页与程序化放样模型（2026-11-28）**：统一收束为主站 Act 3 固定滚动叙事，并替换为真实 SolidWorks CR400AF 模型；如需查阅历史提交可回溯 commit `e873c89`。
- **放弃外链字体与外部后处理 Bloom**：全部资源离线自托管，Act 3 采用 `RoomEnvironment` + 三点轨道布光 + ACES Filmic 色调映射。
- **里程双口径约定（2026-12-09，勿合并为同一个数字）**：「营业里程 4.8 万 km / 48,000 km」引自国家统计公报（截至 2024 年，与 `hsr-data.json` 中 `A` 序列 2008 年 0.07 万 km 对应「十七年增长约七十倍」）。「5.31 万 km / 53,107 km」是 357 条区段台账的累加值（截至 2026 年 10 月，含共线段）。数据口径弹窗第 01 节已写明两者「不与全国营业里程作绝对值交叉验证」。界面上分别以「营业里程 · 2024」和「台账累计 / 合计」区分；改文案时请保持这两个标签。
- **地图与表格防滚轮劫持规范**：全站 ECharts 地图统一 `roam: "move"` + 显式 `+ / − / ↺` 缩放控制与 `Ctrl / ⌘ + 滚轮` 缩放；台账表格采用无内嵌竖向滚动的分页模式。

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

### 2026-12-16T21:10:25+08:00 · Codex · macOS / Chrome · 原站 13 章发布与固定叙事复核

**发布范围**  沿用 00–12 章、原始 GLB、字体与数据。正式站资源版本 `20261216f`，已切至 `20261216_210016`，前一版 `20261209_125133` 留作回退。此次提交合并下方两轮本地修改，推送 main 后由原工作流部署 GitHub Pages。

**固定叙事**  保留序章、复兴号、演化、中原、生活圈、疆域六段的滚动行程和正反向推进。恢复序章与编年轨随动，优化列车拆解的回滚跟随和引线展开。统一线路与光点的位置计算，郑州八向分两组展开，到站波纹和胡焕庸线两侧的点阵跟随进度。无 WebGL 时按需从相同 GLB 软件绘制列车，保留镜头、线框和七个部件点选，简化材质与光照。

**本次提交文件**

- `README.md`、`index.html`
- `docs/` 下的 `HANDOFF.md`
- `src/algorithms/` 下的 `topology.js`
- `src/data/` 下的 `loader.js`、`runningSchedule.js`
- `src/` 下的 `main.js`
- `src/modules/` 下的 `aiCurator.js`、`analytics.js`、`atlasGeometry.js`、`bridgeVisual.js`、`cadenceDiffusion.js`、`commandMap.js`、`engineeringLab.js`、`exhibitionMode.js`、`frontiersStory.js`、`hero.js`、`hubWheel.js`、`ledger.js`、`livingCircle.js`、`motion.js`、`reachability.js`、`runningMap.js`、`runningTrains.js`、`scenes.js`、`scrollEngine.js`、`sonification.js`、`trainCanvasRenderer.js`、`trainShowcase.js`、`visionControl.js`、`visionGestureMath.js`、`visionGuide.js`、`zhongyuanStory.js`
- `src/styles/` 下的 `components.css`、`layout.css`、`running.css`、`tokens.css`
- `src/utils/` 下的 `chartControls.js`、`i18n.js`、`i18nExtra.js`、`lifecycle.js`
- `tests/` 下的 `gestures.test.mjs`、`interaction.test.mjs`、`trainCanvasRenderer.test.mjs`

**真浏览器视觉目检**  检查了 Chrome 的桌面、手机模拟视口截图和固定叙事中间帧，正式站复看了首屏、拆解标注、生活圈与胡焕庸线。关闭 WebGL 后另看了列车拆解与线框画面。

**脚本检查**  `node --test tests/*.test.mjs` 通过 36 项。本地桌面与手机模拟视口分别巡查 52、55 个位置，覆盖 13 章，未见横向溢出。两种渲染模式均逐项选中七个部件。使用录制样本与模拟输入回放滚动、连续翻章、握拳锁定及 V 手势。正式站核对 81 份文件及 71 份预压缩副本，HTTPS 浏览器在桌面、手机模拟、手机禁用 WebGL 三种配置各走完 13 章，六段固定视口均有滚动行程，免摄像头试演未申请相机。

**待现场检验**  实机手机与展机帧率、真实摄像头的距离和光照、现场声音及第三方正晚点服务仍需按实际设备和网络复核。无 WebGL 时可使用免摄像头试演。下次修改静态资源应同步更新资源版本。

### 2026-12-16T19:58:09+08:00 · Codex 本地 · 原有 13 章视觉、动效、触摸与体感复查

**范围与版本**  在上轮本地修改上继续优化原站 00–12 章。三名 GPT-6.3-Astra 子代理分段复查开篇、图表和后段，主会话整合、处理手势与跨章衔接并完成整程复测。保留原模型、素材和数据，沿用现有 13 章顺序。基于 `44dd7ae`，本地资源版本 `20261216c`。仅修改工作区，未提交、推送或发布。预览用 `node server.mjs`，从 `http://127.0.0.1:4173/?lang=zh#hero` 进入。已打开的旧页面需要刷新。

**改动与涉及文件**  以下为相对仓库目录的路径，模块名省略 `.js`。

- 入口和阅读位置涉及 `index.html`、`src/main.js`、`src/modules/{scrollEngine,motion,exhibitionMode}`、`src/utils/{lifecycle,i18n,i18nExtra}` 与 `src/styles/{tokens,layout,components,running}.css`。统一导航与体感的章节顺序，修复锚点、横竖屏和系统动效偏好改变时跳章的问题。切到减少动态效果后停止自动旋转与巡航，保留当前浏览进度和手动选择。
- 00–03 涉及 `src/modules/{hero,scenes,trainShowcase,bridgeVisual,commandMap,atlasGeometry}`。地球放大时保留标题、地名和入口，五个年份连线，2017 节点直达复兴号。列车七个部件可点选，窄屏分配模型标注与底部部件栏。尺度过渡同步滚动进度。轨网地名避让控件和圆点，支持点选与复位，单独开启移图后才能拖动和双指缩放。
- 04–06 涉及 `src/modules/{zhongyuanStory,livingCircle,frontiersStory}`。横划切分幕或整点，竖滑继续读，短距离、斜向、边缘起手和多指不误切。生活圈的点、地名、列表和时钟联动，地图平顺聚焦。中原突出所选城市对，疆域统计在离屏时停止绘制。
- 07–12 涉及 `src/modules/{engineeringLab,cadenceDiffusion,reachability,hubWheel,analytics,ledger}`、`src/algorithms/topology.js` 和新增 `src/utils/chartControls.js`。补齐图表触摸、键盘与刻度避让，统一数据切换动效。矩阵切到等时圈保留出发地，星群卡片可固定和释放。窄屏台账固定首列与定位列，抽屉支持跨页返回，保留原始数据异常标记，终点可跳回各章。
- 体感涉及 `src/modules/{visionControl,visionGestureMath,visionGuide}`。免摄像头试演独立于采集。挥手抑制回摆，张掌回中停车，捏合前先瞄准，握拳保持暂停，支持张掌恢复。双掌间距控制拆解或时刻，转腕限星轮，跟踪丢失和人工输入可中断动作。上轮导览、车次与共享依赖在 `src/modules/{aiCurator,runningMap,runningTrains,sonification}`、`src/data/{loader,runningSchedule}` 同步资源版本。

**浏览器画面与操作**  在本机无头 Chrome 静音运行原站，目检实际渲染截图，触摸、转屏与媒体偏好由浏览器模拟。最终版 1440 × 900 和 390 × 844 分别顺序采样 52、55 个位置，均覆盖全部 13 章，各采样点无整页横向溢出。普通与减少动态效果分别检查 13 章竖屏、转横、转回，共 78 个状态，章节一致，转回后的章内位置最大偏差 2 像素。切换动效时另查 48 个阅读位置与 36 个手动操作状态。第 03 章中英法合计 163 个可见地名均可聚焦和复位，双指缩放 1.02 → 3.25 时页面比例与滚动位置不变。第 05 章六个出发地共 1,002 次圆点与文字点选匹配。07、08、11 检查 27 档宽度和 120 项交互。核对 09 城市矩阵、10 固定卡片、12 跨页 18 → 19 与终点。

**回放与脚本**  浏览器使用本地 MediaPipe 处理既有照片与视频样本，连续向左快挥 7 轮 × 3 次均按 09 → 10 → 11 → 12 前进，无反向切章。另以模拟关键点检查捏合、张臂、转腕、比 V、打断和失踪保护。新测试 `tests/{gestures,interaction}.test.mjs`，运行 `node --test tests/*.test.mjs` 通过 29 项，另查模块语法、资源版本和 `git diff --check`。15 页《脉动轨纪 13 章体验与手势复查》随会话交付，含逐章路线、27 张浏览器画面及验证边界。

**仍需实测**  同一无头 Chrome 标签页跨文档连续测试时曾漏发触摸事件，空白页也可复现。独立会话、同页切换动效、关闭前进后退缓存的对照测试均通过，站点未修改浏览器缓存策略。下一步优先在 iOS Safari、Android Chrome 核对边缘返回、惯性滚动和双指手势，在展机实测侧光、背光、距离、多人误触、GPU 帧率与音画节奏。此次未使用实体手机、真实摄像头或外放，未验证在线正晚点。未更新旧版独立文件打包器，预览以原工程本机服务为准。

### 2026-12-16T17:12:19+08:00 · Codex 本地 · 原站 13 章交互与细节优化

**交付范围**  本轮直接修改原站，沿用 00–12 章、既有视觉、模型和数据。基于 `44dd7ae`，本地资源版本 `20261216a`。工作区尚未提交或推送，未发布至 GitHub Pages 和生产站。未接入独立构思页，未改展板和 `public/`。

**可复查的交互**

- 章节导航保留原生滚动和按需加载，修正深链接与切章时的高度偏移。支持菜单键盘定位、关闭后恢复焦点、短屏横竖切换、减少动态效果。浮动导航避让操作区。
- 02 保留 CR400AF 原模型。轻点选择、拖动旋转、取消手势不误选。七个部件可直接聚焦，横屏分开布置模型和参数，支持线框、合拢与回到总览。镜头稳定后停止重复绘制。
- 03 窄屏提供原有时速和线路类型筛选、清空、恢复滚动。退出导览路径时还原时间、筛选和视角。04、06 的分幕可点击和键盘切换，地图标注避让。第 06 章可点选 12 个自治州核对年份和位置。
- 05 六个出发地的城市圆点、名称、列表和时钟联动。先识别圆点，再识别文字和触摸容差。悬停时不移动文字。09 保留星轮、等时圈、矩阵及省域视图，手动操作时停止自动旋转。12 支持多词检索、清空、分页、排序、抽屉焦点返回。
- 智艺导览沿用本地数据。成都到重庆的矩阵用时为 55 分钟，联动 07:55 模拟抵达。车次号可直达运行图，支持全角输入、候选、跨日和未命中处理。图定推算和正晚点修正分开标注。展陈手动暂停后需显式继续，观众介入后以最后一次操作起算 20 秒，面板、页面可见性和在场状态一并参与判定。

**口径与待核**  357 条原始区段及合计 53,106.9 km 保留。暂用站点坐标与标注城市中心相距超过 500 km 作为异常筛查条件，原数组按 1 起算第 75、132、144、251、321 行不纳入路径与拓扑，详情注明待核。2026 年无筛选时最大连通子图为 223 / 238，约 93.7%，另有 284 城名录。32 枢纽中 30 个有跨城用时，海口、拉萨留空且不参与排名。区段估算不等同于列车时刻。发布前宜人工核对这 5 行站城对应及筛查口径。

**检查结果**

- 本地静态和脚本检查通过。可执行 `node --test tests/interaction.test.mjs` 复跑 13 项检查，含 435 对枢纽双向 870 条导览用时、离线时刻、标签及圆点命中、展陈计时。全部源文件 `node --check` 和 `git diff --check` 通过。
- 独立无声 Chrome 无头浏览器截屏目检并模拟操作。390×844 逐章跳转 13 个入口，均对应目标章节且没有横向溢出。检查过三维轮对、横屏演化筛选、生活圈、自治州、台账和 G1 图定运行图。中英法界面在 320×568、390×844 和 1280×800 的生活圈局部地图上，11:00 时按 6 个出发地依次模拟点击全部 531 个圆点与 474 个可见地名，1,005 次所选城市与时刻均匹配列表。小屏按空间减少同时显示的名称，圆点和列表保留。
- 内置浏览器打开本地原站，手动选择郑州出发、武汉抵达，页面显示 09:00、120 分钟、5 / 15。独立浏览器检查未请求外部接口，未做实体手机触摸、摄像头体感、现场听感和在线正晚点验收。

**文件**  `index.html`、`src/main.js`、`src/algorithms/topology.js`、`src/data/{loader,runningSchedule}.js`、`src/utils/{i18n,i18nExtra}.js`、`src/styles/{layout,components,running}.css`、`tests/interaction.test.mjs`、`docs/HANDOFF.md`。在 `src/modules/` 中改动 `motion`、`scrollEngine`、`hero`、`trainShowcase`、`commandMap`、`atlasGeometry`、`zhongyuanStory`、`livingCircle`、`frontiersStory`、`hubWheel`、`reachability`、`ledger`、`aiCurator`、`runningMap`、`runningTrains`、`exhibitionMode`，并统一 `analytics`、`bridgeVisual`、`cadenceDiffusion`、`engineeringLab`、`scenes`、`sonification`、`visionControl` 的模块版本参数。

### 2026-12-09 12:50 (+08:00) · by antigravity-exhibition-upgrade（展前全栈打磨：移动端弹窗/三语/OG/3D 进度 + 生产高并发放宽 + 同步上线）
- **状态**：已完成展前核心体验与传播升级（`?v=20261209d`），并通过 5 分辨率真机 Chrome CDP 与安全回归验证，同步完成生产 HTTPS 网关并发调优并上线至 `https://rail.nichuan.shop/`，锁已释放（`IDLE`）。
- **变更摘要（`?v=20261209c` → `?v=20261209d`）**：
  1. **Wave 1 展前高优修复（`index.html`、`server.mjs`、`src/styles/layout.css`、`src/styles/running.css`、`src/styles/components.css`、`src/modules/trainShowcase.js`、`src/utils/i18n.js`、`public/images/favicon.svg`、`public/images/og-cover.jpg`）**：
     - **微信分享卡片与站点图标**：新增定制轨道脉冲 SVG 图标 `public/images/favicon.svg` 与 `1200×630` 复兴号暗夜分享图 `public/images/og-cover.jpg`；补充 `viewport-fit=cover`、`theme-color`、`description`、`og:*` / `twitter:card` 元标签，并在 `server.mjs` 与生产网关均配置 `/favicon.ico` 零 404 直出。
     - **首屏 CTA 手机端并排修复**：修正 `layout.css` 中指向旧类名 `.hero-actions` 的规则为真实类名 `.hero-cta-group`，手机端双 CTA 按钮正式恢复等宽同行并排，首屏垂直净高释放约 `60px`。
     - **三大核心弹窗/抽屉移动端适配**：将 `#runningDialog`、`#aiCuratorDrawer`、`#chapterMenuPopover` 全部接入动态 `--app-vh` 与安全区底边距；修复 `#runningDialog .run-legend` 移动端纵向拉伸与斜体问题，为 `.run-sidebar` 接入琥珀 `data-vscroll-hint`；将 `#aiCuratorDrawer` 在 `≤640px` 改为顶栏下全宽零裁切面板，并将 `#aiPromptChips` 收纳为单行横向滚动条（`data-hscroll-hint`）。
     - **3D 流畅度与流式加载进度条**：`trainShowcase.js` 在移动端锁定 WebGL `devicePixelRatio ≤ 1.5` 以防微信内发热掉帧；升级 `#trainLoading` 为实时百分比进度条（`#trainLoadingText` / `#trainLoadingFill`）。
     - **文案一致性与指导教师署名同步**：将「AI 策展谱系」与页脚中旧版「11 幕」统一更正为「13 章（00–12）」，并在中/英/法三语同步补齐「指导教师：四川大学艺术学院 许亮」。
  2. **Wave 2 中 / 英 / 法深度三语覆盖（`src/utils/i18nExtra.js`、`src/utils/i18n.js`、`index.html`）**：
     - 新增独立扩展词典 `src/utils/i18nExtra.js`（约 90 组核心键值 × 3 语）并合入 `i18n.js`；覆盖宏观宣言、CR400AF 步进/模式/8 部件、19 年演化 HUD/筛选项/拓扑仪表、中原三幕、生活圈、疆域、极限工程、可达性星轮及 `#runningDialog` 全国实况运行图。
  3. **生产 HTTPS 网关展厅高并发调优**：针对展厅多观众共用同源 Wi-Fi NAT 出口扫码的瞬时并发特征，放宽静态资源突发限流与连接配额，并新增 `/favicon.ico` 零 404 直出，同时完整保留扫描器阻断、只读方法校验、CSP 哈希与带宽整形规则。
  4. **版本戳与生产部署**：全站 27 个文件统一递增至 `?v=20261209d`（`0` 残留、全量 `node --check` 通过），原子发布至 `https://rail.nichuan.shop/`。
- **验证情况**：
  - `server.mjs` 安全回归全绿：`GET /` (`200`, `gzip`, `CSP sha256-`, `nosniff`, `X-Frame-Options: DENY`)、`GET /favicon.ico` (`200`, `image/svg+xml`)、`GET /public/images/og-cover.jpg` (`200`)、畸形 URL (`400`)、路径穿越与点文件 (`403`)、`POST /` (`405`)。
  - 无头 Chrome CDP（`cacheDisabled: true`）5 分辨率（`360×640`、`375×667`、`390×844`、`430×932`、`1440×900`）全量实测通过：`0` 控制台错误、`0` HTTP 失败/404、`0` 横向溢出；全部手机端 `.hero-cta-group` 同行对齐（`ctaTopDiff = 0`）；`#runningDialog`、`#aiCuratorDrawer`（`left = 0`, `right = vw`, `bottom = vh`）、`#chapterMenuPopover` 实测零溢出且截图目检通过；中→英→法→中三语切换与恢复全部验证通过。

### 2026-12-09 11:49 (+08:00) · by antigravity-mobile-qr-polish（4 分辨率移动端实测 + HTTPS 生产同步）
- **状态**：已完成移动端提示胶囊「严格固定叙事范围可见门控」与全分辨率手机适配（`?v=20261209c`），同步上线至 `https://rail.nichuan.shop/`，锁已释放（`IDLE`）。未执行 git commit/push。
- **变更摘要（`?v=20261209b` → `?v=20261209c`）**：
  1. **严格限定在固定叙事视口内才显示地图区提示（`src/modules/motion.js`、`src/styles/components.css`）**：
     - 在 `initMobileScrollAffordances()` 新增 `updateStickyStageActive()` 监听滚动与视口变化：仅当 `#train / #evolution / #zhongyuan / #livingCircle / #frontiers` 真正锁入固定视口范围（`rect.top <= navH + 20 && rect.bottom >= vh - 28`）时才挂载 `.mob-stage-active` 显示其 `.mob-map-zone-pill` 与 `.mob-train-hint`；进入前与退出时立即 `opacity: 0; visibility: hidden`，根除上一章退出时下一章「↕ 滑地图区 · 推进章节」提前露头到右下角与浮动导航并排的问题。
  2. **多分辨率手机与微信/鸿蒙 WebView 精准适配（`src/styles/tokens.css`、`src/styles/layout.css`、`src/styles/components.css`、`src/modules/motion.js`）**：
     - 注入实时同步的 `--app-vh`（跟随 `window.visualViewport.height || window.innerHeight` 与 `orientationchange` 实时刷新），替换移动端所有固定视口（`.hero-sticky / .train-sticky / .command-stage / .zy-sticky / .lc-sticky / .fr-sticky`）与滚动行程，移除 `.hero-sticky` 在移动端遗留的 `min-height: 660px` 截断。
     - 补充 4 档分辨率专项断点：小屏/矮屏（`max-height: 700px`，适配 `360×640` / `375×667` iPhone SE / 微信紧凑 WebView，自动收敛顶栏至 `48px` 并紧凑卡片与缩放区）、超窄/折叠外屏（`max-width: 375px` 与 `348px`）、高屏旗舰（`min-height: 860px`，适配 `412×915` / `430×932`）、手机横屏并排模式（`max-height: 500px and pointer: coarse`）。
     - 顺手在 `src/modules/livingCircle.js` 为小屏画布（`w < 460`）加入 2D 标签防重叠碰撞过滤（避让始发站与右上提示胶囊），根除 11:00 全展开时地图上 15 城标签互相叠字。
  3. **版本戳与生产部署**：全站 26 文件递增至 `?v=20261209c`（`0` 残留，全量 `node --check` 通过），原子发布至 `https://rail.nichuan.shop/`。
- **验证情况**：
  - 无头 Chrome（CDP `cacheDisabled: true`, `mobile: true`, `touch: true`）4 分辨率实测全部通过（`360×640`、`375×667`、`390×844`、`430×932`）：`0` 控制台错误、`0` 横向溢出；跨幕边界回归测试确认 `#frontiers` 在底部露头 `56px` 时 `mob-stage-active = false`、`opacity = 0`、`visibility = hidden`（零露头），真正锁入叙事范围后即时显现；4 种尺寸实景截图目检均构图均衡、零叠字。

### 2026-12-09 11:35 (+08:00) · by antigravity-mobile-qr-polish（`390×844` 移动端实景验收 + HTTPS 生产同步）
- **状态**：已完成手机端「双区可滑动提示与滚动衔接」系统（`?v=20261209b`），同步上线至 `https://rail.nichuan.shop/`，锁已释放（`IDLE`）。未执行 git commit/push（按规范待用户确认后排除 `.claude/launch.json` 统一提交）。
- **变更摘要（`?v=20261209a` → `?v=20261209b`）**：
  1. **颜色编码的双区滑动提示（仅 `≤960px` 移动端显示，桌面端保持零干扰）**：
     - **冰青（Mint）= 页面/章节推进区与横向可滑栏**：恢复序章首屏紧凑下滑提示（`#heroScrollCue`：`向下滑屏 · 开启 13 章轨纪`）；在中原 `#zhongyuan`、四小时生活圈 `#livingCircle`、疆域 `#frontiers` 上半屏地图区添加右上角浮标（`↕ 滑地图区 · 推进章节` / `↕ 滑地图区 · 推进 07:00—11:00`）；复兴号 `#train` 底部停靠栏上方增加双轴提示（`↕ 竖滑推进拆解 · ↔ 横拖旋转车体`，首次触屏横拖后自动柔化）；19 年演化 `#evolution` 底部停靠栏顶部增加状态条（`↕ 滑地图推进 2008—2026 · 点 🖐 自由拖图`，点击 `🖐` 解锁后实时切换为琥珀高亮 `🖐 自由拖图已解锁 · 再点 🖐 恢复滑屏`）；32 枢纽星轮 `#reachability` 增加双轴提示（`↔ 横划旋转星盘 · ↕ 竖滑继续浏览`）。
     - **琥珀（Amber）= 卡片内详细数据浏览区**：为 `.zy-story-shell`、`.fr-story-shell`、`.lc-console`、`#wheelLinksList` 接入动态监测 `data-vscroll-hint`，仅当内容溢出且未滑到底部时在卡片底边显示 `↕ 卡片内上下滑看详细数据`（并点亮卡片顶边琥珀发丝线），滑至底部自动隐藏；同步将移动端三张详情卡片的 `overscroll-behavior-y` 放宽为 `auto`（并修复 `.lc-board` 在移动端 `flex: none` 消除底栏叠字），让用户浏览完卡片详情后顺滑衔接主屏向下推进章节。
     - **横向可滑栏动态边缘提示（`data-hscroll-hint`）**：覆盖复兴号子系统条 `.train-parts-bar`、演化当年新通区段 `#yearChips`、生活圈始发枢纽条 `#lcOriginSwitch`、极限工程走廊切页 `.eng-corridor-tabs`、可达性切页 `#reachViewSwitch` / `#capitalQuickList` 以及 357 区段台账表头 `.table-wrapper`（`左右滑看全列 ›`），通过 `ResizeObserver` + `MutationObserver` 实时判断溢出并在滑至最右侧后自动隐退。
  2. **中 / 英 / 法三语实时同步（`src/utils/i18n.js`、`motion.js`、`commandMap.js`）**：全部 10 组移动端提示文案均接入 `i18n.js` 三语词典与 `onLanguageChange` 实时刷新。
  3. **版本戳与生产部署**：全站 26 文件递增至 `?v=20261209b`（37/37 `node --check` 零报错），原子发布至 `https://rail.nichuan.shop/`。
- **验证情况**：
  - 本地无头 Chrome（CDP `390×844`、`mobile: true`、`touch: true`、`cacheDisabled: true`）实景验收通过：`0` 控制台错误、`0` 横向溢出；逐幕核验 6 张 `390×844` 截图，确认 `#hero`、`#train`（鼻锥完整入框、`gapAboveDock = 6px`）、`#evolution`（`🖐` 按钮实时切换提示文案与琥珀态）、`#zhongyuan`（`overflowPx = 186`，上滑隐藏底提示）、`#livingCircle`（`08:46`、`overflowPx = 228`、零叠字）、`#ledger`（`左右滑看全列 ›` 滑至最右自动隐退）以及中→英→中切换全部通过。

### 2026-12-09 00:42 (+08:00) · by antigravity-mobile-qr-polish（本地 `390×844` 真浏览器验收 + HTTPS 生产同步）
- **状态**：已完成微信手机扫码竖屏专项体验重构（`?v=20261209a`），同步上线至 `https://rail.nichuan.shop/`，锁已释放（`IDLE`）。未执行 git commit/push（按规范待用户确认后排除 `.claude/launch.json` 统一提交）。
- **变更摘要（`?v=20261208e` → `?v=20261209a`）**：
  1. **根除手机端单指竖滑劫持地图/画布（`commandMap.js`、`reachability.js`、`trainShowcase.js`、`hubWheel.js`、`index.html`、`components.css`）**：
     - 触屏与 `≤900px` 视口下，演化地图 `#cMap` 与等时圈地图 `#cIsoMap` 默认设为 `roam: false` + `touch-action: pan-y`，单指竖向滑屏 100% 流畅驱动叙事不再误拖地图；演化缩放组内新增移动端专属「自由拖动地图解锁按钮 `#btnEvoMapPan`（🖐）」按需切换。
     - 复兴号 3D 画布 `#trainCanvas` 与 32 枢纽星轮 `#cHubWheel` 增加触摸意图判别：仅明确横向滑动（`|dx| > 10 && |dx| > |dy| * 1.3`）才捕获水平旋转，竖滑直接放行原生滚动。
  2. **完整恢复手机端 6 幕固定视口滚动动画（`layout.css`、`livingCircle.js`、`zhongyuanStory.js`、`frontiersStory.js`）**：
     - 移除 `layout.css` `@media (max-width: 960px)` 中把 `#evolution / #zhongyuan / #livingCircle / #frontiers` 拍扁为 `height: auto; position: relative` 的旧降级逻辑，改为适配微信/iOS 工具栏的 `svh` 固定视口行程（`145svh / 270svh / 310svh / 220svh / 195svh / 220svh`），并解除 `livingCircle.js` 中 `window.innerWidth <= 960` 的滚动禁用锁。
  3. **手机竖屏构图与防遮挡精修（`hero.js`、`trainShowcase.js`、`zhongyuanStory.js`、`frontiersStory.js`、`components.css`、`index.html`）**：
     - **序章首屏**：竖屏下将地球移至正中开阔区（`cy = 0.455h`），消除中段空黑与标题叠字，主标题 `text-wrap: balance` 根除孤字「统」换行，双 CTA 等宽并排。
     - **复兴号章节**：竖屏自动放宽 `camera.fov` 并拉远相机视距以完整呈现鼻锥与拆解层；隐藏手机端大尺寸实拍插图；为 `.train-hud-bottom / .zy-story-shell / .lc-console / .fr-story-shell` 补充 `data-wf-avoid` 让底部胶囊自动让位，子系统按钮条改为横向滑动单行。
     - **19 年演化 & 三幕剧场**：压缩移动端 `.hud-tl` 为四列紧凑顶条、下移缩放按钮组至 `top: 134px` 留出 `12.3px` 净距；中原、生活圈、疆域竖屏下均采用「上半屏动态中国地图 + 下半屏紧凑半透明卡片」架构。
  4. **版本戳与生产部署**：全站 26 文件统一递增至 `?v=20261209a`（37/37 `node --check` 零报错），原子发布至 `https://rail.nichuan.shop/`（自动跳过 `.claude/` 并校验 CSP 哈希）。
- **验证情况**：
  - `390×844` 真浏览器实测通过：`0` 控制台错误、`50/50` 请求 `200 OK`、`0` 横向溢出；确认 `#hero` 地球居中零叠字、`#evolution` 滚动驱动 `2010 → 2018` 且 `#cMap` 默认 `pan-y` / 点击 `#btnEvoMapPan` 切换 `none`↔`pan-y`、`#zhongyuan` Beat 1 / `#frontiers` Beat 2 滚动切换正常、`#livingCircle` 滚动推进 `07:27 → 09:30`（`7/15 城`、`623 km`）。

### 2026-12-09 00:00 (+08:00) · by claude-round3-route-b（Claude Code 桌面版，本地 `node server.mjs` :4173，未连接 git）
- **状态**：已完成展前全站体验走查与修复（`?v=20261208e`），锁已释放（`IDLE`）。**本目录不是 git 仓库，本轮未提交、未推送**；下一位接手者需在 git 工作副本中按「模式 A」复核后提交（文件清单见下）。
- **变更摘要（`?v=20261206b` → `?v=20261208e`）**：
  1. **路径流光接口收尾（`src/modules/commandMap.js`、`src/styles/components.css`）**：控制器返回对象挂出 `highlightCustomRoute` / `clearCustomRoute`（`main.js` 的 `highlightRoute` / `clearRoute` 钩子此前拿到的是空值）；新增「清除路径高亮」按钮 `.route-clear-btn`（≥44×44 触控区、hover / focus-visible 态）。
  2. **路径标签防重叠（`commandMap.js`）**：点亮自定义路径时隐藏底图枢纽城市名（原先与「苏州」等路径站名叠字）；路径途经站标签做像素级碰撞剔除，起终点优先占位、永远显示。
  3. **左下角浮动导航（`index.html`、`src/modules/motion.js`、`components.css`）**：
     - 与演化时间轴、可达星轮控制条重叠时自动淡出让位（`[data-wf-avoid]` + `.wf-yield`）。
     - 编号统一为 `NN/12 · 章节名`，与侧边栏、章节菜单一致：补「10 星群」，运能改为 11，台账改为 12。标签随中 / 英 / 法切换。
     - 按钮从 24px 放大到 32px。
  4. **手机顶栏溢出（`index.html`、`src/styles/layout.css`、`motion.js`）**：≤640px 时把「实时运行图 / 声景 / 数据口径」收进「章节」菜单底部（`.cmp-tools`，44px 高）。声景通过 `[data-proxy-click]` 代理点击原按钮。
  5. **地图取景**：
     - `src/modules/frontiersStory.js`：宽屏下疆域地图只在叙事面板右侧空白区取景，新疆、西藏和西极博尔塔拉不再被面板遮挡。
     - `src/modules/livingCircle.js`：生活圈地图全国居中，新疆西端不再贴边裁切。
  6. **复兴号章节（`src/modules/trainShowcase.js`、`components.css`）**：
     - 进站起点从 `x=-154` 调整为 `TRAIN_ARRIVAL_START_X = 46`。原起点下，前约 8% 滚动整列车都在画外，章节首帧只有空轨道，速度却显示 350 km/h。现在首帧车头已入画，可见的滑行距离不变。
     - 进入「拆解 / 测控」阶段后，左上角实拍照片折叠（`.train-hud-tl[data-phase]`），不再遮挡车顶部件。
  7. **工程章节（`src/modules/engineeringLab.js`、`components.css`）**：右侧碳排对比图改为撑满卡片高度（`flex: 1 1 330px`，配 `ResizeObserver`）。原先 `space-between` 在图表上下各留约 125px 空白。
  8. **结尾 + 细节**：
     - 台账后新增「全程终点」区块（`.footer-terminus`），含「回到序章 / 开启展陈巡航」，中英法三语。
     - `src/data/loader.js` 的 `shortCityName` 剥离民族自治州后缀，如「恩施土家族苗族自治州」→「恩施」，全站地图与 AI 导览生效。
     - 台账 `LOCATE` 改为「定位」。
  9. **里程口径标注（`index.html`、`components.css`）**：见第 3 节「里程双口径约定」。宣言 KPI「营业里程」加 `2024` 角标（`.metric-src`）；桥接页「全国高铁营业总程 · 2024」；演化 HUD「累计里程」改为「台账累计」，并加 `title` 说明。**数字本身未改。**
  10. **版本戳**：`index.html` 与 26 个 JS 文件统一为 `?v=20261208e`，包括 `loader.js` 的 `DATA_VERSION`。服务器对带版本资源下发一年 `immutable` 缓存，任何 JS/CSS 改动都必须整体递增版本戳。
- **涉及文件**：`index.html`、`src/styles/{components,layout}.css`、`src/utils/i18n.js`、`src/data/loader.js`、`src/main.js`、`src/modules/{commandMap,motion,frontiersStory,livingCircle,trainShowcase,engineeringLab,ledger,aiCurator}.js`。其余 JS 文件只改了版本戳。另有为预览新建的 `.claude/launch.json`（本目录及上级 `xzy/.claude/`），不应提交。
- **验证情况**：
  - **静态 / 脚本**：38/38 JS/MJS 通过 `node --check`，0 处旧版本戳残留；`shortCityName` 用恩施、黔东南、博尔塔拉、伊犁、海西等样例做了脚本断言；按 `hsr-data.json` 复算台账累计里程（2024 年 49,284 km，2026 年 53,107 km）。
  - **真浏览器目检**（Claude 内置浏览器，1440×900 与 375×812）：
    - 逐章滚动全站，控制台 0 报错 / 0 警告。
    - 浮动导航在演化时间轴与星轮控制条上方会让位；手机端逐段扫描无未让位重叠。
    - 疆域四极完整、生活圈居中，拆解阶段照片会折叠。
    - 复兴号首帧车头入画，碳排图撑满卡片。
    - 「成都 → 苏州」路径点亮后，标签不再叠字。
    - 手机章节菜单 00–12 + 三个工具按钮可用，数据口径弹窗与实况运行图能打开。
    - KPI 角标、桥接页、HUD「台账累计」渲染正确。
  - **未验证**：预览窗口在后台运行，rAF 被浏览器限速，滚动叙事推进偏慢，所以动效流畅度没有在前台实机复核；`prefers-reduced-motion` 未模拟；未在真实触屏展陈设备上测试。
- **已知风险与待办**：
  1. **待办**：在展陈机前台实机复核流畅度与减少动态效果模式。
  2. **待办**：首屏向下滚动的中段画面偏暗偏空，属于视觉取舍，本轮未改，可再评估。
  3. **风险**：本轮之前 Round 3 Route B 锁头列出的其他子任务（手机扫码体验、复兴号气流、双枢纽星轮、东盟巡航、体感容错等），其完成度本轮没有逐项核对，提交前请对照代码确认。
  4. **待办**：「运能」章节序列止于 2024，属于国家统计口径（`sec-range` 已标注 `2008 — 2024 NATIONAL SERIES`）。若取得 2025 年公报，可更新 `hsr-data.json` 的 `A` / `BT` 序列，以及 `analytics.js` 中 `avgRange(2020, 2024)` 与「2020—2024 / 加密期」文案。

### 2026-12-03 00:40 (+08:00) · by muamu925c
- **状态**：已完成 MediaPipe 端侧两阶段缓存极速启动改造与张掌滚速舒缓调优（`?v=20261203a`），经 Node 单测与实机 Chrome 冷启动 / 热缓存重载 / 真实视频双阶段挂载三组验证全部通过（`0` 报错、`0` 失败请求），推送至 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（`?v=20261203a`）**：
  1. **两阶段渐进式启动与 Cache Storage 持久化（`src/modules/visionControl.js`、`server.mjs`）**：
     - 拆分 `ensureModelsLoaded()` 为「一阶段手势先启（`ensureHandModelLoaded`）+ 二阶段体态静默后台挂载（`loadPoseInBackground`）」，启动阶段不再因等待 `pose_landmarker_lite.task`（5.5 MB）或双模型并发争抢 WebGL GPU 而卡死在 `3/3`。
     - 引入浏览器持久化缓存 `caches.open("crh-mediapipe-0.10.18")`（配合 `server.mjs` 对 `/public/vendor/mediapipe/` 下发 `Cache-Control: public, max-age=31536000, immutable`）与 `modelAssetBuffer` + WASM `Blob` URL 实例化，二次打开或刷新零重复下载（本地实测冷启 `350 ms` → 热启 `152 ms`，`fromCache: true`）。
     - 摄像头授权（`getUserMedia`）与手势引擎下载并行执行；为 `#btnVisionToggle` 增加一次性 `pointerenter` 悬停静默预热（不请求摄像头、不改动 DOM）；为 GPU Delegate 增加 `6000 ms` 超时保护自动平滑降级 CPU。
  2. **实时字节级加载进度条（`index.html`、`src/styles/components.css`、`src/modules/visionGuide.js`）**：在 `#visionLoaderOverlay` 内新增 `#visionLoadTrack` / `#visionLoadFill` GPU `scaleX` 进度轨，下载时实时流式播报 `载入端侧手势引擎 X.X / Y.Y MB · NN%` 或 `本地缓存极速载入中…`。
  3. **张掌持续上下滚速展厅级舒缓调优（`src/modules/visionGestureMath.js`、`src/modules/visionControl.js`）**：将中区静默带拓宽至 `0.34..0.66`（同步更新画布虚线导轨），上下区连续速度由 `320..1280 px/s` 降为柔和阅读节拍 `135..540 px/s`（`y=0.80` 约 `236 px/s`，1 秒推进 ~`202 px`），并将加速阻尼系数由 `8.5` 调柔至 `6.5`（刹车保持 `11.5`）。
- **验证情况**：
  - 35/35 JS/MJS 通过 `node --check`，0 旧版本戳残留；Node 手势数学单测通过（`dnMidPxPerSec: 236`，1 秒推进 `202 px`，连挥 `swipeDirs: [1,1,1]` 零反弹）；
  - 实机 Chrome 3 组验证全通过（`0` 控制台错误、`0` 失败网络请求）：冷启 `?visionFixture=scroll_down_up` 耗时 `bootTimeMs=350ms`（`fromCache: false`），116/116 检测，下滚阶段 `maxScrollY=388` 且 `scrollReversalsInHold=0`；热重载 `fromCache: true`、`bootTimeMs=152ms` 且 `.wasm`/`.task` 零重复请求；真实视频 `?visionVideo=./tests/fixtures/gestures/sign_hello_real.webm` 热启 `178ms`，`handDetectedFrames=21` 且后台二阶段 `PoseLandmarker` 在 `764ms` 内自动挂载输出 `poseDetectedFrames=10`。

### 2026-12-02 16:50 (+08:00) · by muamu925c
- **状态**：已完成 MediaPipe 真实视频与官方人手素材回放测试体系搭建（`?v=20261202g`），实机运行 5 组真实媒体神经网络回归测试并顺带捕获修复了「回手归位误触发反向翻页」真实缺陷，产出可供外部 Agent 直接接手测试与优化的专项交接文档 `docs/VISION-QA-HANDOFF.md`，推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（`?v=20261202g`）**：
  1. **入库 7 份真实人手/体态测试素材（`tests/fixtures/gestures/` + `ATTRIBUTION.md`，总计 1.13 MB）**：Wikimedia Commons 真实 1080p 挥手视频 `hand_wave_real.webm`、真实上肢手语视频 `sign_hello_real.webm`，以及 Google MediaPipe 官方 `open_palm.jpg`（含真实下垂手掌与正立张掌）、`fist.jpg`、`victory.jpg`、`pointing_up.jpg`、`pose.jpg`。
  2. **本地服务视频流支持与端侧回放遥测（`server.mjs`、`visionControl.js`）**：`server.mjs` 补充 `.webm`/`.mp4` MIME 与 HTTP `206 Range` 断点流；`visionControl.js` 新增安全受控的 `?visionVideo=` 真实视频回放、`?visionFixture=` 真图轨迹回放（`scroll_down_up / multi_swipe / victory_wireframe / fist_lock`）、`window.__CRH_VISION__` API 与 `<html data-vision-telemetry>` 机读实时遥测（含 `scrollReversalsInHold` 抖动反转计数）。
  3. **真实素材测试捕获并修复回手误反弹（`visionGestureMath.js`）**：首次 `multi_swipe` 真实推理中捕获 `0.69/s` 自然回手速度超过旧阈值 `0.38/s` 导致 `[1,-1,1,-1]` 乒乓翻页，遂将有效挥手速度门槛调优至 `0.82/s`（窗口 `80..260ms`、反向防反弹窗 `1250ms`），复测直接输出 `[1,1,1,1]` 零反弹直达 `#zhongyuan`。
  4. **新增专项交接测试文档（`docs/VISION-QA-HANDOFF.md` & `docs/QA-HANDOFF.md`）**：包含一键开工提示词、5 组回放 URL、机读遥测规范与实测基线、全量可调参数地图、优化 Backlog 与报告模板。
- **验证情况**：
  - 35/35 JS/MJS 通过 `node --check`，0 旧版本戳残留，7/7 素材魔数校验合法；
  - 实机浏览器 5 组真实 MediaPipe 推理全通过（`0` 控制台错误、`0` 失败请求）：`hand_wave_real.webm` 手部检测 `94.3%` / 体态 `99.4%`；`sign_hello_real.webm` 手部 `100%` / 体态 `99.5%` 平滑滚动 `0→5090px` 零反转；`scroll_down_up` 真实下垂手掌 `100% OPEN_PALM` 下滚 `1040px` 再上滚回 `142px` 且 `scrollReversalsInHold=0`；`multi_swipe` 输出 `swipeDirs=[1,1,1,1]` 零反弹推进至 `#zhongyuan`；`fist_lock` 精确完成 `lockCount=1 / unlockCount=1`。

### 2026-12-02 16:29 (+08:00) · by muamu925c
- **状态**：已根除手掌持续下垂/上抬滚动时的画面高频抖动问题（`?v=20261202f`），将体感滚动升级为 60/120fps 显示刷新率同步阻尼推进，经 Node 60fps 单调平滑测试与实机浏览器复检通过，一并推送至 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（`?v=20261202f`）**：
  1. **根除 `html { scroll-behavior: smooth }` 引起的每帧抖动（`visionControl.js`）**：将连续滚动调用由 `window.scrollBy(..., behavior: "auto")`（会继承 CSS `smooth` 导致每帧反复重启 400ms 插值而剧烈抖动）改为显式 `behavior: "instant"`。
  2. **60/120fps 显示帧同步阻尼滚动（`visionGestureMath.js`、`visionControl.js`）**：新增 `stepSmoothScrollVelocity` 指数阻尼速度器与亚像素累加器，在 `visionLoop` 每次 `requestAnimationFrame`（早于 24–30fps 摄像头去重早退）按显示刷新率平滑消费 `scrollVelTarget`，彻底消除摄像头低帧率跳跃感；手掌返回中区或离场时平滑刹停，手动滚轮/点击/翻页/锁定时即时归零。
  3. **中区零手抖静默（`visionGestureMath.js`）**：移除中区 `±dy` 敏感微拖拽，中区（`36%–64%`）严格输出 `0 px/s`，杜绝手部微颤引起上下震荡；验证手掌自然下垂（腕高指低）仍稳定识别为 `OPEN_PALM` 并顺滑触发 `▼ 下滚区`。
- **验证情况**：
  - 35/35 JS/MJS 文件通过 `node --check`，0 旧版本戳残留；Node 单元验证 60fps 持续下滚/上滚每帧严格单调递增/递减（`±564px / 1s`）、回中平滑归零、中区 `±0.03` 手抖 `0 px/s`、倒置下垂手掌 `OPEN_PALM`、3 连挥零反弹及零 `behavior: "auto"` 残留；
  - 实机浏览器（`http://127.0.0.1:4174/`）验证通过：`0` 控制台错误、`49/49` 请求成功（`40/40` `?v=20261202f` 资源 `200 OK`）、画布滚动区标识清晰、350ms 间隔 3 连翻直达 `#evolution`。

### 2026-12-02 16:24 (+08:00) · by muamu925c
- **状态**：已彻底修复 MediaPipe 体感交互中「无法持续手掌上下滚动」与「无法持续左右挥手翻页」两项核心体验缺陷（`?v=20261202e`），经 Node 连续滚动/3 连挥单元测试及实机浏览器连续翻幕验收通过，推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（`?v=20261202e`）**：
  1. **持续手掌上下滚动引擎（`visionGestureMath.js`、`visionControl.js`）**：
     - 新增 `evaluateVerticalScrollRate` 混合速度区滚动算法：掌心抬入画面上方 `36%`（`▲ 上滚区`）即按二次缓入曲线持续平滑向上滚动（`-360 ~ -1450 px/s`），放低至下方 `36%`（`▼ 下滚区`）持续向下滚动（`+360 ~ +1450 px/s`），中区保持静止防误滚并支持快速拖拽；
     - 跨全站 12 幕生效（在 `#reachability` 与 `#evolution` 中进入上下滚动区亦能顺畅滚出，不再被单幕逻辑吞掉）；骨骼画布 `#visionSkeletonCanvas` 实时绘制虚线区界与高亮色带。
  2. **持续左右挥手连翻引擎与防反弹（`visionGestureMath.js`、`visionControl.js`）**：
     - 新增 `detectHorizontalSwipe` 80–320ms 滑动轨迹环缓冲区检测（水平主导比 `≥1.25`、同方向 `520ms` 连续翻页冷却、反方向 `950ms` 回手防反弹窗口）；
     - 新增 `pendingNavIdx`（`1800ms` 目标幕队列）并扩展 `NAV_STOPS` 覆盖全站 12 幕（含 `analytics / ledger`），彻底解决平滑滚动动画中途再次挥手卡在同一幕的问题；
     - 下调抗透视缩短伸指阈值 `1.14 → 1.06`、新增 `240ms` `NEUTRAL` 姿态滞回窗口并调优 `OneEuroFilter(1.8, 2.5)`，杜绝快速挥掌时单帧模糊清空轨迹状态。
  3. **指引文案同步（`visionGuide.js`）**：更新 `swipe`（中区左右快挥可连续翻幕）与 `scroll`（抬高持续上滚 · 放低持续下滚）指引文案，并将序章首屏指引置顶为 `挥手翻页 / 持续滚卷 / 捏合点击`。
- **验证情况**：
  - 35/35 JS/MJS 文件通过 `node --check`，0 旧版本戳残留；Node 单元测试验证 1 秒持续上滚 `-810px`、持续下滚 `+810px`、3 次连续左挥（夹杂轻柔回手）精确触发 3 次 NEXT 且 `0` 次误反弹、竖向动作零误触发横挥、前倾手掌保持 `OPEN_PALM`；
  - 实机浏览器（`http://127.0.0.1:4174/`）验收通过：`0` 控制台错误、`50/50` 请求成功；确认 `▲ 上滚区 / ▼ 下滚区` 画布标识、更新后的首屏 3 组指引卡，以及 350ms 间隔快速 3 连翻连续跨越 `00 → 01 → 02 → 03 演化` 无卡顿。

### 2026-12-02 12:19 (+08:00) · by muamu925c
- **状态**：已完成全站与体感交互深度用户体验优化（`?v=20261202d`），覆盖手势防误锁与容错、可点击试演指引、悬浮窗左右换边、分步雷达加载态、中宽屏章节目录、首屏滚动提示与左下角快捷切换胶囊，经 Node 单元测试与 `1280×800` / `960×800` 实机浏览器全项验收通过并推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（`?v=20261202d`）**：
  1. **手势识别容错与防误锁重构（`visionGestureMath.js`、`visionControl.js`）**：
     - 收紧 `FIST` 判定（要求食指与中指均紧扣掌心，放松垂手不再误判为握拳），并新增 `2.2s` 启动宽限期与 `1.3s` 蓄力锁定阈值；锁定后支持**张开五指保持 `0.65s`**、再握拳或点击 `点此解锁` 三种解锁路径；
     - 放宽 `OPEN_PALM` 挥掌判定（任意 3 指张开即可识别，消除快速挥手时大拇指遮挡导致的丢帧），将挥手翻页阈值调优至 `vx > 0.46 / totalDx > 0.11 / 750ms 冷却`；限制 `VICTORY (✌)` 仅在复兴号章节生效，消除其他章节误切展陈模式；
     - 食指隔空光标新增实时目标高亮（`.vision-air-hover` 冰薄荷外框）与瞄准按钮名称回显。
  2. **可交互试演指引、`⇄` 换边与雷达加载态（`visionGuide.js`、`visionControl.js`、`index.html`、`components.css`）**：
     - `#visionCoachList` 全部动画指引行升级为可点击按钮（悬浮显示 `试演 ↗`），点击即可直接触发对应动作体验；
     - 体感窗顶栏新增 `⇄` 左右换边按钮（`#btnVisionDockSide`，自动与左下角章节胶囊避让零重叠）并优化至 `276px` 宽 `VISION // EDGE`（5 按钮单行零裁切）；阶段启动新增旋转雷达遮罩（`#visionLoaderOverlay`，1/3→2/3→3/3 实时提示）。
  3. **全站导航与寻路体验升级（`index.html`、`motion.js`、`layout.css`、`components.css`）**：
     - 修复 `≤1120px` 中宽分屏下顶栏导航消失痛点：自动显现 `章节 ▾` 下拉目录（`#btnChapterMenu` + `#chapterMenuPopover`，含 00–11 全幕快捷跳转）；
     - 首屏底部新增微动滚动提示 `#heroScrollCue`（下滑 `>48px` 自动淡出）；滚过首屏后左下角浮现紧凑章节胶囊 `#floatingWayfinder`（`‹ / 当前幕 / › / ↑`），并支持非侵入快捷键 `[` / `]` 及 `Shift+←/→` 切换章节。
- **验证情况**：
  - 35/35 JS/MJS 文件通过 `node --check`，0 旧版本戳残留；`visionGestureMath.js` 新增 3 指挥掌容错与放松手不误判握拳断言全部通过；
  - 实机浏览器（`http://127.0.0.1:4174/`，`1280×800` & `960×800`）全项通过：`0` 控制台错误、`50/50` 本地请求成功；首屏提示淡出、章节胶囊翻页与回顶、无启动误锁、点击试演指引卡、`⇄` 换边与胶囊 `14px` 净距零重叠、960px `章节` 下拉 12 幕跳转，以及复检 `VISION // EDGE` + 5 按钮 `9px` 右边距零裁切全部通过。

### 2026-12-02 11:56 (+08:00) · by muamu925c
- **状态**：已完成 MediaPipe 体感交互**纯黑 OLED 动作指引动画系统**升级（`?v=20261202c`），经 Node 35 文件全检与实机浏览器（含实时摄像头端侧推理）验收通过并推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（`?v=20261202c`）**：
  1. **新建动画指引引擎（`src/modules/visionGuide.js`）**：手写 9 组纯矢量 GPU 动画 SVG（左右挥手翻页、张掌上下滚卷、食指捏合点击、双臂/双掌张合、单手转腕星轮、比「V」切换线框、单掌横移推演、身体微倾视差、握拳 1 秒定格），并按全站 12 幕动态编排当前幕最相关的 3 项推荐动作。
  2. **三层闭环式动作指引 UI（`index.html`、`components.css`、`visionControl.js`）**：
     - **当前幕实时动画指引面板（`#visionCoachPanel`）**：内置于 `#visionHudPip` 骨骼画布上方，随页面滚动或挥手翻页自动切换章节推荐动作（如序章展示挥手/身体视差/捏合，进入复兴号自动切换为双臂张合拆解/比 V 线框/挥手翻页），实时点亮当前识别中的动作行并显示实时姿态徽标（`#visionLivePoseChip`），支持「指引」一键折叠；
     - **顶部非阻塞动画引导与动作反馈浮条（`#visionActionToast`）**：开启体感后自动弹出 4.8 秒挥手动画引导，触发翻页/捏合/切换线框/锁定解锁时同步闪现动效反馈；
     - **全幕 9 组动作动画图鉴弹窗（`#visionGuideDialog`）**：点击「图鉴」一键打开，集中展示全部 9 组循环动画示范与距离指引（`closedby="any"` + 遮罩点击关闭兜底）。
  3. **防误触握拳锁定与画布实时视觉反馈（`visionControl.js`）**：将握拳锁定蓄力由 `550ms` 提升至 `1050ms`，在 `#visionSkeletonCanvas` 上实时绘制琥珀蓄力光环与左右挥手方向箭头，并在锁定后提供醒目的「点此解锁」一键恢复条（`#visionLockBanner`）。
- **验证情况**：
  - 35/35 JS/MJS 文件通过 `node --check`，零旧版本戳残留，`visionGuide.js` 9 组 SVG 与 12 幕编排校验及 `visionGestureMath.js` 单元测试全绿；
  - 实机浏览器（`http://127.0.0.1:4174/`）验收通过：`0` 控制台错误、`0` 失败请求、真实本地摄像头 + MediaPipe 离线推理成功运行；确认 `#visionCoachPanel` 序章 → 复兴号动态切换、`#visionActionToast` 动画浮条、实时姿态高亮、`点此解锁`、`#visionGuideDialog` 9 卡图鉴弹窗、折叠与关闭全部正常。

### 2026-12-02 10:05 (+08:00) · by muamu925c
- **状态**：已完成离线 MediaPipe 端侧摄像头手势与体态传感交互系统开发（`?v=20261202b`），并同步更新《智艺共生》特展全套投递材料包（`submission/`），经全量 Node 语法/资源完整性/手势算法单元测试通过后推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（`?v=20261202b`）**：
  1. **100% 离线打包 MediaPipe Tasks Vision 资源（`public/vendor/mediapipe/` & `server.mjs`）**：离线内嵌官方 `@mediapipe/tasks-vision@0.10.18`（`vision_bundle.mjs`、SIMD / no-SIMD WASM 双包、`hand_landmarker.task`、`pose_landmarker_lite.task`），并在 `server.mjs` 补充 `.wasm`（`application/wasm`）与 `.task`（`application/octet-stream`）MIME 映射，保障无网展厅与 GitHub Pages 零外部依赖运行。
  2. **端侧手势与体态传感引擎（`src/modules/visionGestureMath.js`、`src/modules/visionControl.js`、`src/main.js`）**：
     - `visionGestureMath.js` 实现无 DOM 依赖的 `OneEuroFilter` 自适应低通滤波、5 类手势尺度不变分类（`OPEN_PALM / FIST / POINT / VICTORY / PINCH`，含握拳防误触捏合判定）、双手间距、多人前景肩宽优先主控锁定（`selectPrimaryPose`）与上肢体态遥测（`estimateBodyTelemetry`）；
     - `visionControl.js` 实现按需懒加载、GPU→CPU 自动回退、单掌左右挥手隔空翻页（10 幕 + 边缘流光反馈）、掌心上下缓推滚卷、握拳定格锁帧、食指隔空瞄准光标（中心对齐）+ 捏合点击、第三幕双掌/双臂无级拆解 CR400AF 与 V 字切换蓝图线框、第四幕节流时间轴推演（`scrubEvolutionYear`）、第五幕四小时生活圈推演、第九幕单手腕部拨动 32 枢纽放射星轮、序章地球与复兴号身体视差、观众靠近自动暂停展厅巡航（`notifyVisitorPresence`）、纯黑 OLED 矢量骨骼隐私遥测浮窗（默认零人脸曝光、本地推理零上传）及无摄像头骨骼模拟演示模式（`#btnVisionDemo`）。
  3. **多模块视觉钩子、顶栏布局收紧与隐私说明（`hero.js`、`trainShowcase.js`、`livingCircle.js`、`hubWheel.js`、`reachability.js`、`exhibitionMode.js`、`index.html`、`layout.css`、`running.css`、`components.css`）**：在顶栏新增「体感」开关，补充 `#methodologyDialog` 第 08 条端侧隐私说明与智艺谱系卡 03，并将全站 32 个 JS 模块与 `index.html` 统一同步至 `?v=20261202b`。
  4. **更新特展投稿材料包（`submission/`）**：重新由官方模板生成 `01_作品信息表_智艺共生特展.docx`（创作理念 466 字 ≤500、简介 81 字 ≤100，XML 校验通过）及 `.md`，更新 `02_交互装置概念说明与技术方案.html/.md`（新增端侧视觉架构层、1080p 广角摄像头展厅立面/平面图与手势编舞表）、`03_演示视频分镜脚本_1080p.md` 与 `04_投稿邮件正文与打包检查清单.md`。
- **验证情况**：
  - 全部 34 个 JS/MJS 文件（32 个 `src/` 模块 + `server.mjs` + `vision_bundle.mjs`）通过 `node --check`；`src/` 与 `index.html` 零残留旧版本戳；`.wasm`（`\x00asm`）与 `.task`（含 `hand_detector.tflite` / `pose_detector.tflite`）二进制完整性通过校验；`visionGestureMath.js` 全部单元测试通过；`.docx` 15/15 字段匹配且字数合规。
  - **注（实机浏览器状态）**：本次执行期间内置 `webview_browser` 未连接活动窗口（`NO_ACTIVE_BROWSER_WINDOW`），故 `#visionHudPip` 与 6 按钮顶栏尚未在实机浏览器窗口中目检截帧；建议本地执行 `node server.mjs` 打开 `http://127.0.0.1:4173/` 点击「体感」直接用本机摄像头验证。

### 2026-12-02 01:30 (+08:00) · by muamu925c
- **状态**：已完成面向《“智艺共生”2026 中国-东盟人工智能艺术国际学术年会特展》（交互装置类）的四维策展级升维改造及全套投递材料包（`submission/`），经 `1440×900` 与 `1280×720` 真浏览器全项验收通过并归档 6 张高清展示静帧，推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（`?v=20261202a`）**：
  1. **东方五声实时数据声景引擎（`src/modules/sonification.js`）**：纯原生 Web Audio API 零外链实时合成（`C2+G2` 低频轨网共鸣 + 宫商角徵羽三八度五声水晶脉冲 + 经度左右声像 + 延迟混响），顶栏「声景」按钮按用户手势懒加载启停，已联动 Act 4 演化新线、Act 5B 省会解锁、Act 9 星轮展开/锁焦与实时运行图选车。
  2. **中国—东盟跨境陆桥视域（`src/modules/frontiersStory.js`、`index.html`、`components.css`）**：严守国内 357 区段与 284 城口径不掺假，在 Act 6 Beat 2 叠加虚线跨境国际铁路延伸——中老铁路（昆明—磨憨—万象，1,035 km，2021.12 贯通）与西部陆海新通道（成渝—贵阳—南宁—东盟门户），并在数据口径弹窗中明晰区分。
  3. **「智艺共生」AI 策展交互导览抽屉（`src/modules/aiCurator.js`、`index.html`、`components.css`）**：提供「智艺问答 · 镜头调度」与「智艺谱系 · AI 共创」双视图，100% 本地零延迟检索实时 `hsr-data.json` / 32×32 矩阵 / BFS 拓扑，支持任意 32 座省会单城/城市对查询、东盟/复兴号/节律/AI 共创问答并一键调度页面视角至对应画布。
  4. **美术馆展陈双语自动巡航模式（`src/modules/exhibitionMode.js`、`main.js`）**：支持顶栏「展陈」按钮、`Shift+E` 或 `?mode=exhibition` 启动 7 乐章中英双语自动巡航，观众任意触控/滚轮交互即无缝交还操控权，20 秒无操作自动恢复，兼作 1080p 演示视频录屏引擎。
  5. **全套特展投递材料包（`submission/`）**：产出官方表格样式 `01_作品信息表_智艺共生特展.docx`（创作理念 475 字 ≤500、简介 84 字 ≤100）+ `.md`、含 SVG 架构图与成都展厅部署立面/平面图的 `02_交互装置概念说明与技术方案.html/.md`、2 分 30 秒 1080p 录屏分镜脚本 `03_演示视频分镜脚本_1080p.md`、投稿邮件模板 `04_投稿邮件正文与打包检查清单.md` 及 6 张真实运行高清静帧 `submission/images/01–06`。
- **验证情况**：
  - 30 个 JS 模块全部通过 `node --check`，29 个模块目标 `?v=20261202a` 100% 一致；`.docx` XML 结构与字数上限通过 Python 校验；
  - 真浏览器实测通过：`0` 控制台错误、`50/50` 本地请求 `200 OK`；`1440×900` 与 `1280×720` 下顶栏均稳定单行 `56px` 零换行裁切；声景/展陈/智艺导览/中老铁路万象坐标/星轮展开全部目检通过。

### 2026-12-01 23:32 (+08:00) · by muamu925c
- **状态**：已完成东北最短耗时数据修复、Act 4 连续流光画布演进、Act 5B `210vh` 固定视口生活圈、全站快滑自适应阻尼与扫屏兜底、Act 9「32 枢纽放射星轮」置顶默认视图 + 5 阶段旋转展开入场动效，以及「全国实时运行图」多入口显性化改造，并经真浏览器 `1440×900` 全项验收通过，推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（`?v=20261201b`）**：
  1. **修复 `public/data/hsr-data.json` 东北区段异常耗时（`data.M` & `data.HUB`）与数据缓存破坏（`src/data/loader.js`、`runningTrains.js`）**：
     - 清除导致 `成都 ↔ 哈尔滨 = 3.81h`、`贵阳 ↔ 哈尔滨 = 2.36h`（1,171 km/h）等 17 组超音速异常的东北坏边，依据 GTFS 真实直达耗时重构沈阳/长春/哈尔滨经京津走廊的最短时间矩阵（870 组对称元组、`>335 km/h` 物理异常清零、`成都 → 哈尔滨 = 11.29h`、`成都` 4h 圈精确为重庆/西安/贵阳/兰州 `4/4 城`、郑州保持全国 `#1` `15/28`）；同步重构 `data.HUB` 并为 `china.json` / `hsr-data.json` / `running-trains.json` 统一挂载 `?v=20261201b`。
  2. **Act 4 `#evolution` 连续月度流光画布重构（`src/modules/commandMap.js`、`index.html`、`components.css`）**：
     - ECharts `#cMap` 仅保留自然资源部底图与 `roam: "move"` 交互，全部线路与城市节点改由高 DPI Canvas 2D 叠加层 `#evoFlowCanvas` 按 `timeFloat (2008.00 → 2026.99)` 连续渲染：新通线路顺滑绘制 + 领航火花 + 琥珀→分速层平滑冷却 + 单圈细环城市点火（彻底消除泥状橙团），连续月度角标 `#hudMonth`、实时插值仪表/迷你折线、底部区段芯片 `#yearChips` 按走廊去重合并里程，并支持 Canvas 悬浮 Tooltip 与点击聚焦枢纽。
  3. **Act 5B `#livingCircle` 升级为 `210vh` 固定视口滚动叙事（`index.html`、`layout.css`、`components.css`、`livingCircle.js`）**：
     - 包裹 `.lc-sticky` 实现随滚动平滑推进 `07:00 → 11:00`（支持离屏底图缓存与手动接管/「恢复滚动」/离屏自动重挂），并在控制台底部新增「全国实时动车图 ↗」快捷入口与进度条；窄屏及 `prefers-reduced-motion` 自动折叠。
  4. **全站快滑动画韧性加固（`scrollEngine.js`、`motion.js`、`hero.js`、`trainShowcase.js`、`zhongyuanStory.js`、`frontiersStory.js`、`bridgeVisual.js`、`components.css`）**：
     - 新增速度自适应阻尼 `adaptiveDamp` 与连续权重映射 `weightedScrollToContinuous`；全部固定视口模块离屏时自动对齐边界 `0/1` 并补绘终帧；`motion.js` 增加 `pendingReveals` 滚帧扫屏 + `scrollend` 兜底，`observeOnce` 增加被动 `scroll` 兜底，彻底杜绝快滑漏显现或动画卡半途；`.story-panel-stack` 面板交叉淡入收紧至 `0.24s`。
  5. **「32 枢纽放射星轮」置顶默认 Tab 1 + 5 阶段旋转展开入场动效 &「实时运行图」全站显性入口（`hubWheel.js`、`reachability.js`、`index.html`、`running.css`、`components.css`）**：
     - Act 9 `#reachability` 默认展示 Tab 1「枢纽星轮」，入视口与切回 Tab 时自动播放 `1.35s` 5 阶段星盘旋转展开动效（中心点火 + 同心环顺时针扫绘 + 整盘 `−58°` 旋转归位 + 32 枢纽顺时针扇形展开 + `≤4h` 贝塞尔连线弦射出，切枢纽时亦触发连线射出），并切分放射细线避让文字环消除 `郑州 15` 穿字；
     - 顶栏与演化舱入口更名为带脉冲光环的「实时运行图」，并在首屏 `#hero` 底部及 Act 5B 控制台新增直达入口；全站 CSS / JS 统一升级并校验为 `?v=20261201b` 无重复模块实例。
- **验证情况**：
  - 全部 27 个 JS 文件通过 `node --check`，26 个解析模块目标 `?v=20261201b` 100% 一致，`hsr-data.json` 矩阵 870 元组 `0` 物理异常（`>335 km/h`），`scrollEngine.js` 数学不变量校验通过；
  - 真浏览器 `1440×900` 实测通过：`0` 控制台错误、`50/50` 本地请求 `200 OK`；目检确认 `#hero` 双入口、`#evolution 2009.11` 清爽流光与去重芯片、`#livingCircle` `210vh` 固定视口推进与 `成都东站 4/4 城 (607 km)` 无哈尔滨、`#reachability` 展开中帧 (~450ms) → 定格帧 (~1600ms) 及 Tab 切回重播与零穿字、`#runningDialog` 弹窗开关均一次通过。

### 2026-12-01 16:20 (+08:00) · by muamu925c
- **状态**：已完成全站固定滚动叙事重构、参考库视觉语法升级、视口生长动效体系以及 Act 9 新增可旋转「32 枢纽放射星轮」（并无损合入 `origin/main` 列车/地貌实拍图与键盘无障碍支持），推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（方案 A + B + C + 32 枢纽旋转星轮 + 实拍摄影合入）**：
  1. **统一动效与帧率无关滚动驱动（`src/modules/scrollEngine.js`、`src/styles/layout.css`）**：
     - 新建 `scrollEngine.js`，统一提供帧率无关指数阻尼 `damp`（解决 120Hz 高刷屏 2 倍速失真）、停顿平台期曲线 `plateauBeat`、非均匀叙事权重映射 `weightedScrollToIndex / indexToWeightedScroll` 与视口单次触发器 `observeOnce`；
     - 五大固定视口行程由 `1,965vh` 精炼至 `1,430vh`（`#hero 150vh`、`#train 340vh`、`#evolution 430vh`、`#zhongyuan 260vh`、`#frontiers 250vh`），消除空滚疲劳。
  2. **固定滚动叙事体验与性能重构（`hero.js`、`trainShowcase.js`、`commandMap.js`、`zhongyuanStory.js`、`frontiersStory.js`、`components.css`）**：
     - `#zhongyuan` 与 `#frontiers` 左侧叙事面板改用 `.story-panel-stack` CSS Grid 交叉淡入过渡（告别 `hidden` 硬闪切），并补充矮屏 `max-height` 安全保护、离屏中国底图缓存及零重排 `transform: scaleX()` 压缩条；
     - `#evolution` 采用 19 年非均匀叙事权重（加宽 2014–2020 关键成网与爆发期），增加滚动进度条、故事卡微滑入过渡及滚离视口后自动重挂防卡死机制。
  3. **转译参考库视觉语法至暗色 OLED 轨道体系（`trainShowcase.js`、`bridgeVisual.js`、`frontiersStory.js`、`cadenceDiffusion.js`）**：
     - Act 3 `#train` 新增 5 组预分配 SVG 3D→2D 实时投影发丝引线标注（`R02/R03` 语法，拆解展开后自动浮现，点击可聚焦部件）；
     - 幕间 `#bridge` 新增滚动驱动 Canvas 2D 尺度跃迁画布（`209m` 8 节车影 → `×4,806` 组微光点阵 → `48,000 km` 1.2× 赤道轨道弧，`R03/R08` 语法）；
     - Act 6 `#frontiers` Beat 1 新增 284 城微光点阵（东 238 城冰薄荷 / 西 46 城琥珀，`R08` 语法），Act 5A/6 增加巨字 KPI 锚点（`R07/R12` 语法）；
     - Act 8 `#cadence` 升级 12 月节律罗盘为 `R02` 双环轨道星盘（中心孔洞 `52.4% / DEC · 187 条`）。
  4. **新增 Act 9 可交互旋转「32 枢纽放射星轮」（`src/modules/hubWheel.js`、`reachability.js`、`index.html`、`components.css`）**：
     - 复刻 SCMP 放射弧形信息图结构，将全国 32 座省会枢纽按五大地理板块（华北东北 / 华东沿海 / 华中中原 / 华南西南 / 西北陆桥）以严格外→内同心环排布：外弧括号 → 枢纽圆徽 → 永远正向不倒立的内延城市名 → `c4` 与 `st` 双环放射柱 → 内环刻度带 → 内芯 `≤4h` 黄金/霜白/薄荷二次贝塞尔连线弦；
     - 支持鼠标/触控拖拽旋转、`−24° / +24°` 步进、自动缓旋、点击锁焦并旋转归位，与 `#capitalQuickList` 及 `#capitalSelect` 双向联动。
  5. **全站非 Sticky 图表「所见即生长」与乱码节制（`cadenceDiffusion.js`、`engineeringLab.js`、`reachability.js`、`analytics.js`、`motion.js`）**：
     - 全站静态 ECharts 图表接入 `observeOnce` 首次进视口触发动画（右侧 KPI 仍即时填充无 `"—"`）；收敛 `scrambleText` 至 `440ms` 且仅作用于主章节角标；全站静态资源升级为 `?v=20261201a`，完整保留 11-29 列车/地貌实拍图与键盘切换功能。
- **验证情况**：
  - 首轮真浏览器 `1440×900` 验收确认 HTTP 200、`scrollHeight ≈ 22,124px`、`0` 横向溢出、`46/46` 资源 `200 OK`、`0` 控制台错误、`#bridge` 尺度点阵画布一次通过，并定位修复了 `#train` `SYS-03` 引线靠左遮挡问题；
  - 合并后全部 ES Modules 通过 `node --check` 静态校验，`scrollEngine.js` 数学不变量、`hubWheel.js` 32 枢纽全覆盖与桌面/移动端零重叠半径校验、5 张实拍资源及全部 DOM ID 完整性 100% 通过。

### 2026-11-29T12:21:33+08:00 · Codex（Windows 本地工作分支）

- **变更**：复兴号章节加入 CR400AF 实拍图。极限地貌章节加入秦岭太白山、桂林峰林、新疆风区和黑龙江海林冬景照片，图像交叉淡入，说明、剖面和指标依次出现。照片标注地点，配有局部等高线线稿和来源链接。延续章节顺序、既有固定视口和工程双栏结构。
- **文件**：`index.html`、`src/main.js`、`src/modules/engineeringLab.js`、`src/styles/components.css`、`public/images/`、本交接文件。
- **验证**：全部前端 JavaScript 通过语法检查，差异通过空白检查，预览服务对页面和五张照片均返回 HTTP 200。脚本验证四走廊的图文同步、键盘切换、快速连点和减少动态效果。当前浏览器环境未能完成截图，桌面与窄屏视觉目检待复核。
- **状态**：代码已在独立分支 `codex/train-terrain-photography` 提交（`46b8e21`，基于 `cca1245`）。本次仅同步交接文档。桌面目录仍需先完成旧 rebase。

### 2026-11-28 17:42 (+08:00) · by muamu925c
- **状态**：已完成原生「全国动车组实况运行图」全栈开发、真实快照单元测试与桌面/移动端真浏览器验收，锁已释放（`IDLE`）。
- **变更摘要（主站原生实况正晚点雷达 + 外部交付 `20261128i` 择优合入）**：
  1. **完整保留主站全部设计灵魂**：坚守纯黑 OLED 视觉体系、Act 2 三行宣言、全部航天遥测角标、`#evolution` 实时 BFS 仪表与迷你折线、郑州中原「中 / 米」字枢纽叙事以及非裁切自然长卷滚动，未合入外部副本中被破坏的文案降级、14 幕过度定格穿帮或黑盒 iframe 嵌套方案。
  2. **择优合入工程资产**：合入 `public/data/running-trains.json`（9,315 班 G/D/C、1,777 站）、`scripts/prepare-running.py`、`docs/列车运行图数据来源.md`、`src/modules/atlasGeometry.js`、`src/modules/mapLabels.js` 与海南环岛多锚点闭合线（`src/data/corridors.js`）。
  3. **全新自研原生 `yupiao.info` 实况正晚点雷达（取代 iframe 方案）**：
     - `src/data/liveDelayClient.js`：原生直连 `GET https://www.yupiao.info/api/delay/live?date=YYYY-MM-DD` 全量快照 + 60 秒 `&since=<rev>` 增量补丁轮询，支持 `null` 删项、`base_rev` 断档自动全量同步、跨零点日期自动切换、45 分钟过期告警及断网自动回退图定推算。
     - `src/data/runningSchedule.js`：实现保序动态规划停站对齐（正确处理环线重复站）、严格单调实况时刻覆写、跨零点前日始发查找、停运班次隐藏与区间瞬时晚点插值。
     - `src/modules/runningMap.js` & `src/modules/runningTrains.js` & `src/styles/running.css`：在主站顶栏与 `#evolution` HUD 新增脉冲入口按钮，打开纯黑 OLED `#runningDialog` 雷达弹窗，支持「实况修正 / 图定位置」双模切换、实况 KPI（当前在途 / 实况已对齐 / 晚点 ≥6 分 / 停运班次）、筛选药丸（全部在途 / 仅看晚点 / 实况覆盖）、语义分层渲染（正点冰薄荷 `#7AD8C5` / 晚点 6–14 分琥珀 `#F4AE60` / 严重晚点 ≥15 分告警红 `#D14338`）、选中车次全线高亮与检票口/最近观测站详情，以及南海诸岛附图与 `+ / − / ↺` 缩放。
     - `index.html`：全站静态资源版本后缀升级至 `?v=20261128j`，并在「数据与方法口径」弹窗增补 `07 / 实况列车运行图与正晚点修正`。
- **验证情况**：
  - Node 静态语法校验 + 单元测试 100% 通过（真实 `yupiao.info` 快照对齐 `3,561` 班，覆盖环线重复站 DP、停运隐藏、跨零点查找、`patch` 合并/删除、`base_rev` 断档重同步与过期判定）。
  - 真浏览器 `1440×900` 与 `390×844` 验收通过：`0` 控制台错误、`42/42` 本地请求 `200 OK`、真实直连 `yupiao.info` 实况成功并完成增量版本推进（`rev 29930977 → 29930978`，在线 `2,548` 班、实况对齐 `1,273` 班、晚点 ≥6 分 `26` 班），顶栏、`#evolution` HUD 与移动端均无重叠与横向溢出。

### 2026-11-28 11:36 (+08:00) · by muamu925c
- **状态**：已完成真浏览器全站 11 幕目检、全量修复并推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（真浏览器全站质检修复 + 缓存破坏 + 外部测试交接文档）**：
  1. **修复 GitHub Pages 静态资源旧缓存错位（`index.html`）**：为 `tokens.css`、`layout.css`、`components.css`、`echarts.min.js` 与 `src/main.js` 全部添加 `?v=20261128b` 版本后缀，彻底避免线上更新 `index.html` 后浏览器继续命中旧版 CSS/JS 导致的新模块无样式或数据占位符 `"—"` 问题。
  2. **修复真浏览器 `1440×900` 逐幕质检发现的全部 11 项视觉与排版瑕疵**：
     - `#chapterRail` 改为仅在 `> 1580px` 宽屏显示，彻底消除 `1440px` 下遮挡 `#evolution .hud-tr` 右侧度数、`#analytics` 坐标轴与 `#ledger` `LOCATE` 按钮的重叠问题；
     - `#evolution .new-chips` 新增右端渐隐遮罩避免硬裁切；
     - `#livingCircle` 新增 21 座省会精准标签避让偏移，消除 `太原/石家庄`、`合肥/南京` 标签碰撞；
     - `#frontiers` Beat 2 新增 12 自治州精准偏移与边界限幅，彻底修复 `延边州 2015` 右边缘裁切与 `文山州/红河州` 重叠；
     - `#engineering` 800 km 碳排双柱图与 `#cadence` 284 城扩散堆叠图均显式声明 `color` 与 `series.itemStyle.color`，修复 ECharts 默认蓝/绿图例错色，并调高 `grid.top` 消除图例与右侧 `g/人km` 轴标题重叠；
     - `#reachability` 等时圈地图标签统一 `toFixed(1)` 并按经度左右分置，消除 `西安/银川` 与郑州枢纽徽标遮挡；
     - `#constellation` 卡片 01 拓宽 SVG `viewBox` 修复 `50.5%` 缺失 `%` 裁切，卡片 03 加大星轨半径间隙消除节点撞字；
     - 顶栏 `#mainNav` 统一为清爽无错位编号的 10 项全章节直达导航（补入 `生活圈` 与 `可达`）。
  3. **新增外部测试 Agent 交接文档（`docs/QA-HANDOFF.md`）**：整理全站 11 幕测试清单、多视口矩阵、权威数据一致性基准与缺陷回传模板，方便直接转交其他 Agent 做独立交叉验收。
- **验证情况**：已通过真浏览器 `1440×900` 完整复检，控制台错误 `0`、失败请求 `0`、横向溢出 `0`，上述 11 项缺陷均确认清零。

### 2026-11-28 11:22 (+08:00) · by muamu925c
- **状态**：已完成并推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（修复 GitHub Pages 部署 `No artifacts named "github-pages" were found` 报错）**：
  - 将 `.github/workflows/pages.yml` 由单 Job 连续执行重构为官方标准的 **`build` → `deploy`（`needs: build`）双 Job 流水线**，消除上传后零延迟查询 Artifact 元数据偶发竞态；并新增 `_site` 精简打包步骤，仅上传 `index.html`、`.nojekyll`、`src/`、`public/` 静态站点资源。

### 2026-11-28 11:19 (+08:00) · by muamu925c
- **状态**：已完成并推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要（2008—2026 逐年 19 帧连续演进 + 4 大新增高铁数据可视化叙事模块）**：
  1. **彻底重构 Act 4 `#evolution` 为 19 年逐年连续滚动延时（`src/modules/commandMap.js`、`src/styles/layout.css`、`index.html`）**：
     - 取消旧版 5 个跳切年份（解决 `2016→2020` 断层跳过 2017—2019 建设大爆发的问题），将 `#evolution` 扩展为 `600vh` 固定视口，线性逐年推进 **2008 → 2026 全部 19 年**，每年即时点亮当年新通琥珀干线（2017 西成/宝兰、2018 广深港/承沈、2019 郑渝/昌赣/京张 4,400 km 峰值、2020 银西/郑太等）。
     - 左下叙事卡内置实时 **累计里程 / BFS 最大连通率双轨 SVG 迷你折线（`#evoSparkline`）** 与 **一键「恢复滚动」按钮**。
  2. **新增 Act 5B `#livingCircle` — 「07:00 出发 · 四小时生活圈实时推演」（`src/modules/livingCircle.js`）**：
     - 默选 **郑州东站 07:00 始发**（支持一键切换北京南 / 上海虹桥 / 武汉 / 成都东 / 广州南），拖动或自动播放 `07:00 → 11:00` 轨道时钟，Canvas 2D 实时扩散等时波纹与弧线列车光束，依据 `hsr-data.json` 32×32 矩阵精准解锁每座省会到达时刻（08:35 济南、08:37 石家庄、08:46 西安、09:00 武汉、09:25 北京等）。
  3. **新增 Act 6 `#frontiers` — `360vh` 固定视口「跨越胡焕庸线与四极疆域」（`src/modules/frontiersStory.js`）**：
     - 三幕连续扫描：① 锁定最北伊春 `47.73°N` / 最南三亚 `18.25°N` / 最西博尔塔拉 `82.07°E` / 最东双鸭山 `131.15°E`；② 动态绘出黑河—腾冲胡焕庸线，对比线东 238 城与线西 46 城 2008—2026 突破进程；③ 按真实开通年份（2013—2025）脉冲点亮 12 个少数民族自治州。
  4. **新增 Act 7 `#engineering` — 「穿山越海 · 极限地貌工程剖面与低碳革命」（`src/modules/engineeringLab.js`）**：
     - 交互式 Canvas 2D 高程/桥隧雷达剖面（西成秦岭 93.5% / 贵广喀斯特 83.0% / 兰新 3,607m 百里风区 / 哈大 −40℃ 高寒冻土，带动态扫描列车光标）+ ECharts 800 km 黄金半径高铁 vs 民航 vs 公路门到门耗时与人均碳排放对比（数据口径弹窗同步增补第 06 条基准说明）。
  5. **新增 Act 8 `#cadence` — 「工程投产节律与城市扩散波次」（`src/modules/cadenceDiffusion.js`）**：
     - 100% 实时计算自 `hsr-data.json`：12 月工程节律极坐标罗盘（揭示 12 月单独投运 187 条 / 52.4% 规律）+ `2008—2026 × 1—12 月` 矩阵热力图 + 284 城行政层级扩散堆叠面积图 + 可切换「435 省会对耗时分布 / 多站枢纽 Top 10」。
- **验证情况**：全部 14 个 ES Modules 均通过 `node --check` 静态校验，新增全部 DOM ID 完整性与引用检查 100% 通过；全站无滚轮冲突，待在浏览器刷新验收最终视觉与滚动节奏。

### 2026-11-28 11:09 (+08:00) · by muamu925c
- **状态**：已完成并推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要**：
  1. 修复 Act 2 地图被压扁失真（`src/modules/scenes.js`、`src/styles/layout.css`），替换为等比例 `cos(35°)` 均匀投影并增高画布至 `360px`。
  2. 补全首屏地球三层级 15 条「八纵八横」路网（`src/data/corridors.js`、`src/modules/hero.js`）。

### 2026-11-28 02:22 (+08:00) · by muamu925c
- **状态**：已完成并推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要**：全面消除向下滚动与地图缩放（`roam: "move"` + `+ / − / ↺` 按钮 + `Ctrl/⌘ + 滚轮`）、台账表格（无内嵌竖向滚动分页）及侧栏的滚轮冲突。

### 2026-11-28 02:16 (+08:00) · by muamu925c
- **状态**：已完成并推送 `origin/main`，锁已释放（`IDLE`）。
- **变更摘要**：首屏巨幅行星地球与左至右双星环修正；五幕长卷固定滚动叙事与郑州中原「中 / 米」字枢纽专章落地。

### 2026-11-28 01:32 (+08:00) · by muamu925c
- **状态**：已完成并经真浏览器目检验收，锁已释放（`IDLE`）。
- **变更摘要**：无损解析 SolidWorks 2020 CR400AF 八节编组三维模型并集成 Act 3 固定视口进站与分层拆解，完成全站离线化改造与 `AGENTS.md` 协作规范建设。
