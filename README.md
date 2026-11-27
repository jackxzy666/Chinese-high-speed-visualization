# 中国高速铁路网络时空演化与可达性分析

基于 2008—2026 年中国高速铁路 357 条线路区段、284 座地级以上城市、32×32 省会最短旅行时间矩阵及宏观运营统计数据构建的交互式数据可视化平台。

## 在线预览

**https://jackxzy666.github.io/Chinese-high-speed-visualization/**

## 核心模块

1. **轨道日蚀全景首屏**：344 条真实经纬度区段动态星图与 `≥350 km/h` 骨干光粒巡航。
2. **宏观态势与阶梯指标**：营业里程、通达城市、线路区段与平均时空压缩率结构概览，叠加三维透视轨网背景。
3. **多维结构星群**：速率层级、三阶段建设增速与中原枢纽辐射三张悬浮微视口，悬停联动高亮对应区域走廊。
4. **100vh 时空演化与实时图论指挥舱**：支持 2008—2026 时间轴播放、时速/类型交叉筛选，实时运行 BFS 与度中心性算法输出最大连通子图占比、骨干占比、连通分量及可交互聚焦的 TOP 5 枢纽。
5. **省会可达性与四小时交通圈**：32 座省会城市放射等时圈（≤2h / 2–4h / 4–6h / >6h）、`32×32` 旅行时间矩阵与省域双口径覆盖率三视图联动。
6. **规模演进、时空压缩与全量台账**：多维度宏观趋势切换、12 组代表性城市对可排序哑铃压缩图、动车组运力与客流双轴对比，以及带滑出空间定位抽屉的 357 条区段可排序检索台账。

## 京广高铁 · 列车运行与结构检视（新增页）

**https://jackxzy666.github.io/Chinese-high-speed-visualization/jingguang/**

单页两段叙事：

1. **行程**：滚动驱动一列 8 编组 CR400AF 从北京西开到广州南，沿途 36 座车站依次点亮，琥珀色为已走线路、青绿色为前方线路，配沿线粒子流与扫描带；镜头依次为发车、追尾、升空巡航、低机位侧追、站台接车、全线俯视。
2. **结构检视**：到站后镜头落到车前，**悬停列车**即按图层竖向展开——车顶设备、车体、骨架、内装、底架、车下设备、转向架七个图层错峰拆解，配合 10 组系统标注与引线，右侧系统列表可悬停联动高亮。

技术：Three.js r160（自托管，含官方 UnrealBloom 后处理管线）、程序化放样车体 + Canvas 涂装、程序生成地形与走廊带、公里标驱动的线路采样。开发决策与数据口径见 [`docs/DEVELOPMENT-HISTORY.md`](docs/DEVELOPMENT-HISTORY.md)。

```bash
node server.mjs   # 本地预览：http://127.0.0.1:4173/jingguang/index.html
```

## 本地运行与离线打包

```bash
# 启动本地开发预览服务（默认 http://127.0.0.1:4173）
npm run dev

# 打包为单文件离线演示 HTML（输出至 dist/）
npm run build:standalone
```

## 目录结构

```text
.
├── index.html                    # 主入口页面（纯静态原生 ES Modules，适配 GitHub Pages）
├── public/
│   ├── data/                     # 自然资源部标准底图 GeoJSON 与全量高铁数据集
│   └── vendor/echarts.min.js     # 内置 ECharts 可视化引擎
├── src/
│   ├── styles/                   # tokens.css / layout.css / components.css
│   ├── data/loader.js            # 数据加载与暗色主题配置
│   ├── algorithms/topology.js    # 实时图论连通性、度中心性与可达性索引算法
│   ├── modules/                  # motion / hero / scenes / commandMap / reachability / analytics / ledger / methodology
│   └── main.js                   # 应用入口
├── scripts/build-standalone.mjs  # 单文件离线包构建脚本
├── jingguang/                    # 京广高铁专题页（Three.js 实时 3D + 结构拆解）
├── src/train/model.js            # 共享列车模型：放样几何 / 涂装贴图 / 转向架等
├── tools/smoke/                  # 无浏览器冒烟测试（node --import ./tools/smoke/reg.mjs ...）
├── docs/DEVELOPMENT-HISTORY.md   # 开发决策与交接文档
├── server.mjs                    # 零依赖本地静态服务器
└── .github/workflows/pages.yml   # GitHub Pages 自动部署流水线
```

## 数据与合规说明

- 宏观年度统计数据引自国铁集团、国家铁路局与交通运输部公开统计公报。
- 行政区划底图采用自然资源部标准地图服务监制数据，车站经纬度匹配自 OpenStreetMap（ODbL 1.0）。
