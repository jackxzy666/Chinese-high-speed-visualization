# 中国高速铁路网络时空演化与可达性分析

基于 2008—2026 年中国高速铁路 357 条线路区段、284 座地级以上城市、32×32 省会最短旅行时间矩阵、宏观运营统计数据以及 **SolidWorks 真实 CR400AF 八节编组三维模型** 构建的单页七幕交互式数据可视化平台。

## 在线预览

**https://jackxzy666.github.io/Chinese-high-speed-visualization/**

## 七幕叙事架构

1. **轨道日蚀全景首屏（`#hero`）**：344 条真实经纬度区段动态星图与 `≥350 km/h` 骨干光粒巡航。
2. **宏观态势与阶梯指标（`#manifesto`）**：营业里程、通达城市、线路区段与平均时空压缩率概览，叠加三维透视轨网背景。
3. **CR400AF 复兴号三维进站与精密拆解（`#train`）**：360vh 固定视口滚动叙事，驱动真实 SolidWorks CR400AF 八节编组由 `350 km/h` 平稳进站停靠，继续下滑分层拆解流线车体、车顶导流罩、高压受电弓、商务/二等客室座椅、无摇枕转向架与锻钢轮对，鼠标悬停任意三维部件实时高亮并展示工程参数卡。
4. **多维结构星群（`#constellation`）**：速率层级、三阶段建设增速与中原枢纽辐射三张悬浮微视口，悬停联动高亮对应区域走廊。
5. **100vh 时空演化与实时图论指挥舱（`#evolution`）**：支持 2008—2026 时间轴播放与多维筛选，实时运行 BFS 与度中心性算法输出最大连通子图占比、骨干占比、连通分量及可聚焦的 TOP 5 枢纽。
6. **省会可达性与四小时交通圈（`#reachability`）**：32 座省会城市轨道等时圈、`32×32` 旅行时间矩阵与省域双口径覆盖率三视图联动。
7. **规模运能与全量台账（`#analytics` / `#ledger`）**：宏观趋势切换、12 组城市对可排序压缩哑铃图、动车组运力与客流双轴对比，以及带滑出空间定位抽屉的 357 区段可排序台账。

## 本地运行

```bash
# 启动零依赖本地静态服务器（默认 http://127.0.0.1:4173）
node server.mjs
```

全站依赖（ECharts、Three.js r160、WOFF2 字体、CR400AF GLB 模型与数据集）均已本地自托管，无需外网 CDN 即可完整运行。

## 协作开发与交接

多开发者及 AI Agent 协作规范见 [`AGENTS.md`](./AGENTS.md)，最新开发状态锁与交接记录见 [`docs/HANDOFF.md`](./docs/HANDOFF.md)。

## 目录结构

```text
.
├── AGENTS.md                     # 跨 Agent 协作协议与工程规范
├── index.html                    # 主入口页面（纯静态原生 ES Modules，适配 GitHub Pages）
├── server.mjs                    # 零依赖本地静态服务器（支持目录索引与 GLB MIME）
├── docs/
│   └── HANDOFF.md                # 全站开发交接文档与协作状态锁
├── public/
│   ├── data/                     # 自然资源部标准底图 GeoJSON 与全量高铁数据集
│   ├── fonts/                    # 离线自托管 Orbitron / Space Grotesk / JetBrains Mono
│   ├── models/cr400af.glb        # 真实 SolidWorks CR400AF 八节编组轻量化三维模型
│   └── vendor/                   # 离线自托管 ECharts 与 Three.js r160
├── src/
│   ├── styles/                   # tokens.css / layout.css / components.css
│   ├── data/loader.js            # 数据加载与暗色主题配置
│   ├── algorithms/topology.js    # 实时图论连通性、度中心性与可达性索引算法
│   ├── modules/                  # motion / hero / scenes / trainShowcase / commandMap / reachability / analytics / ledger / methodology
│   └── main.js                   # 应用入口
└── .github/workflows/pages.yml   # GitHub Pages 自动部署流水线
```

## 数据与合规说明

- 宏观年度统计数据引自国铁集团、国家铁路局与交通运输部公开统计公报。
- 行政区划底图采用自然资源部标准地图服务监制数据，车站经纬度匹配自 OpenStreetMap（ODbL 1.0）。
- CR400AF 三维装配体由 SolidWorks 2020 参数化工程模型转换生成，装备参数引自公开标准动车组技术规范。
