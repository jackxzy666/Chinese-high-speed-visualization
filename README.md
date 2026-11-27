# Chinese High-Speed Rail Visualization

中国高铁数据可视化 —— 一个以中国高速铁路为主题的数据可视化设计项目。

## 在线预览

**https://jackxzy666.github.io/Chinese-high-speed-visualization/**

## 项目状态

初始化阶段。GitHub Pages 部署通道已打通，可视化内容待建设。

## 技术栈

纯静态站点 —— `index.html` 单文件承载，无需构建步骤，推送 `main` 即自动发布。

后续按需引入 ECharts / D3 等可视化库。

## 部署

推送到 `main` 分支后，`.github/workflows/pages.yml` 自动执行构建与发布。

也可在 Actions 页面手动触发（`workflow_dispatch`）。

## 目录结构

```
.
├── index.html                  # 站点入口页
├── .nojekyll                   # 跳过 Jekyll 处理
└── .github/workflows/pages.yml # Pages 自动部署流水线
```

## License

待定。
