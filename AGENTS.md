# AGENTS.md — 跨 Agent 协作与工程规范

本仓库由多位开发者与其 AI Coding Agents 共同维护，且推送 `main` 分支即自动触发 GitHub Pages 部署。所有接入本仓库的 Agent 在读写代码前**必须**严格遵守以下协议。

---

## 1. 异步协作锁与交接协议（强约束）

单一真相源交接文档位于：`docs/HANDOFF.md`。

### 1.1 开工前检查（判断对方 Agent 是否正在工作）

每次开始实质性任务前，必须先拉取远端最新状态并读取交接文档顶部锁头：

```bash
git fetch origin main
git show origin/main:docs/HANDOFF.md | head -n 25
```

根据顶部 `HANDOFF_STATUS` 块判断协作状态：

1. **`status: WORKING` 且 `updated_at` 距当前时间 `< 2 小时`**
   - 表示对方 Agent 正在作业。
   - **禁止直接修改其 `locked_paths` 内的文件或推送 `main`**。
   - 若需求有重叠，立即暂停并向当前用户汇报对方正在处理的模块与时间；若完全独立，必须在独立分支（如 `wip/<topic>`）开展工作，待对方释放锁后再合入。
2. **`status: WORKING` 且 `updated_at` 距当前时间 `>= 2 小时`**
   - 视为对方会话超时未释放锁，接管前需告知用户并在交接日志中注明接管记录。
3. **`status: IDLE`**
   - 执行 `git pull --ff-only origin main` 同步最新代码。
   - 立即将 `docs/HANDOFF.md` 顶部更新为 `status: WORKING`（填写 `owner`、`started_at`、`updated_at`、`locked_paths`、`current_task`），并执行**仅文档占位提交**，第一时间通知远端：
     ```bash
     git add docs/HANDOFF.md
     git commit -m "docs(handoff): claim lock for <task>"
     git push origin main
     ```

### 1.2 完工后交接（必做）

每次结束一轮工作（无论是否推送工程代码），**必须**更新 `docs/HANDOFF.md` 并推送至 GitHub：

1. 将顶部状态改回 `status: IDLE`，刷新 `updated_at` 与 `finished_at`，清空 `locked_paths`。
2. 在「变更与交接日志」最上方倒序追加一条记录，明确列出：
   - 完成时间（ISO-8601 含时区 `+08:00`）与执行 Agent / 环境
   - 本轮变更摘要与涉及文件清单
   - 验证方式与结果（**必须区分「真浏览器视觉目检」与「静态/脚本检查」，严禁未目检就宣称渲染正常**）
   - 已知风险与下一位接手者的待办事项
3. 按工程是否就绪选择推送方式：
   - **模式 A（工程已验证，随文档一起上线）**：
     ```bash
     git add <verified_files> docs/HANDOFF.md
     git commit -m "<type>(<scope>): <summary>"
     git push origin main
     ```
   - **模式 B（工程暂不上传，仅同步最新交接文档）**：
     - **严禁使用 `git add .`**，避免将未验证的半成品带入 `main` 导致 GitHub Pages 部署破坏。
     - 仅暂存并推送交接文档：
       ```bash
       git add docs/HANDOFF.md
       git commit -m "docs(handoff): sync progress"
       git push origin main
       ```

---

## 2. 项目架构与开发红线

### 2.1 视觉与文案规范
- **统一设计 Token**：全站严格复用 `src/styles/tokens.css` 的深空轨道遥测视觉体系（底色 `#030506` / `#06090b`、霜白 `#e6f2ef`、冰薄荷 `#7ad8c5`、轨道琥珀 `#e58d35`/`#f4ae60`、发丝线边框），禁止引入第二套配色或阴影堆叠风格。
- **正式克制文案**：所有面向用户的中文标题与数据标签须使用正式、简明、专业的工程/统计表述，**严禁**口语化造作措辞、操作教程微文案及冗余解释段落；让布局层级与控件状态自解释。

### 2.2 全站离线自足与运行环境
- **零外部 CDN 依赖**：国内环境下 Google Fonts / jsDelivr 等外部 CDN 存在超时风险。字体统一使用 `public/fonts/*.woff2`，第三方库使用 `public/vendor/`（ECharts + Three.js r160），三维模型使用 `public/models/cr400af.glb`。
- **本地预览**：使用仓库自带零依赖服务器 `node server.mjs`（默认端口 `4173`，支持目录首页与 `.glb` MIME 类型）。
- **分支保护**：`origin/backup/v2-orbital-redesign` 为初版 V2 架构冷备分支，**禁止删除或强推**。

### 2.3 WebGL 与三维开发底线
- 严禁在自定义 GLSL 中对可能 `<= 0` 的值调用 `pow(x, y)`，或在 `fwidth == 0` 时调用 `smoothstep(0, 0, g)`（在 macOS Metal/ANGLE 下会产生 `NaN` 并在后处理扩散为整片黑块）。
- 3D 视口离屏时必须通过 `IntersectionObserver` 暂停 `requestAnimationFrame` 循环，并尊重 `prefers-reduced-motion`。
- 滚动驱动视口采用原生 `position: sticky` + 滚动进度映射，不得截获鼠标滚轮（`wheel`）破坏主页面流畅滚动。
