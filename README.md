# 脉动·轨纪 ｜ 中国高速铁路网络时空演化与可达性分析

[进入正式站](https://rail.nichuan.shop/) · [GitHub Pages](https://jackxzy666.github.io/Chinese-high-speed-visualization/) · [查看交接记录](./docs/HANDOFF.md)

沿 13 章长卷，从一列 CR400AF 的三维拆解，走到 2008—2026 年的全国轨网和 357 条区段记录。可用鼠标、触屏、键盘或体感操作，界面支持中文、英文和法文。

## 逐章体验

| 章节 | 交互与画面 |
| --- | --- |
| [00 序章](https://rail.nichuan.shop/#hero) | 向下滚动靠近地球，观察双层环绕文字、轨网和枢纽光点。 |
| [01 态势](https://rail.nichuan.shop/#manifesto) | 阅读宏观指标与五个年份，点选 2017 进入复兴号。 |
| [02 复兴号](https://rail.nichuan.shop/#train) | 八节编组进站，依次开顶、拆解、环绕观察。可旋转视角、切换线框、点选七个子系统。 |
| [03 演化](https://rail.nichuan.shop/#evolution) | 观察 19 年路网演进，筛选线路与速度等级。手机开启移图后可单指平移、双指缩放。 |
| [04 中原](https://rail.nichuan.shop/#zhongyuan) | 比较城市对旅行时间，观察郑州八向线路和西部通道。 |
| [05 生活圈](https://rail.nichuan.shop/#livingCircle) | 从六座城市任选一座，推演 07:00 至 11:00 的抵达时刻。 |
| [06 疆域](https://rail.nichuan.shop/#frontiers) | 从四极到胡焕庸线，联动查看 284 座城市和十二个自治州。 |
| [07 工程](https://rail.nichuan.shop/#engineering) | 切换四组沿线地貌，对照高程、桥隧与交通方式。 |
| [08 节律](https://rail.nichuan.shop/#cadence) | 点选年月热力图，查看区段开通数量和城市扩散节律。 |
| [09 可达](https://rail.nichuan.shop/#reachability) | 联动枢纽星轮、等时圈、32 × 32 旅行时间矩阵与省域覆盖，保留缺失数据标识。 |
| [10 星群](https://rail.nichuan.shop/#constellation) | 将鼠标移到卡片或点选固定，观察相关走廊。 |
| [11 运能](https://rail.nichuan.shop/#analytics) | 切换规模指标、城市对排序和运能对比。 |
| [12 台账](https://rail.nichuan.shop/#ledger) | 检索、排序 357 条原始区段，在详情中跨页查看，关闭后回到对应行。 |

## 动效与体感

- 序章、复兴号、演化、中原、生活圈和疆域采用固定视口叙事。竖向滚动可正向推进或退回。系统启用“减少动态效果”时，改用章节内控件分步查看。
- 桌面从“体感”进入，手机从“章节”进入“体感”。选择“免摄像头试演”可预览九种动作。启用摄像头后，手势识别在本机运行。
- WebGL 可用时，列车采用 Three.js 渲染。浏览器无法创建 WebGL 上下文时，按需加载软件渲染模块，保留原始 GLB、镜头、拆解和部件点选，材质与光照简化。此时体感面板提供免摄像头试演。

## 本地运行

```bash
# 启动零依赖本地静态服务器（默认 http://127.0.0.1:4173）
node server.mjs
```

打开 [本机预览](http://127.0.0.1:4173/)。字体、ECharts、Three.js、MediaPipe、模型和数据集由工程自托管。列车运行图可使用内置时刻表，在线正晚点修正需要外部数据服务。

运行本地回归测试可使用 `node --test tests/*.test.mjs`。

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
│   └── vendor/                   # 离线自托管 ECharts、Three.js r160 和 MediaPipe
├── src/
│   ├── styles/                   # tokens.css / layout.css / components.css
│   ├── data/loader.js            # 数据加载与暗色主题配置
│   ├── algorithms/topology.js    # 实时图论连通性、度中心性与可达性索引算法
│   ├── modules/                  # 章节渲染、滚动、手势、运行图和导览
│   └── main.js                   # 应用入口
├── tests/                        # 数据、交互、体感与兼容渲染测试
└── .github/workflows/pages.yml   # GitHub Pages 自动部署流水线
```

## 数据与合规说明

- 宏观年度统计数据引自国铁集团、国家铁路局与交通运输部公开统计公报。2024 年全国营业里程为 4.8 万公里。项目台账截至 2026 年 10 月的 357 条区段合计约 53,107 公里，含共线段，两个口径分别展示。
- 行政区划底图采用自然资源部标准地图服务监制数据，车站经纬度匹配自 OpenStreetMap（ODbL 1.0）。
- CR400AF 三维装配体由 SolidWorks 2020 参数化工程模型转换生成，装备参数引自公开标准动车组技术规范。
