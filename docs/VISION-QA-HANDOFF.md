# MediaPipe 端侧体感交互 · 外部 Agent 独立测试与优化交接文档

> **用途**：本文件可直接发送给任意 AI Coding / QA Agent（Playwright、Browser Agent、Codex、Claude Code 等）执行**无物理摄像头依赖的真实视频 / 真实人手端侧推理回归测试、手感调优与缺陷排查**。
> **当前版本**：`?v=20261203a`（离线 `@mediapipe/tasks-vision@0.10.18`，两阶段手势先启 + Cache Storage 持久化缓存，零外网 CDN）
> **并发修改协议**：如需修改仓库源码，请务必先阅读并遵守仓库根目录 `AGENTS.md` 与 `docs/HANDOFF.md` 的异步锁机制。

---

## 1. 给接手 Agent 的一句话开工指令（可直接复制）

```text
请阅读 docs/VISION-QA-HANDOFF.md，在本地启动 `PORT=4174 node server.mjs`，依次运行第 3 节列出的 5 组真实视频与官方人手素材回放 URL（?visionVideo= 与 ?visionFixture=），采集 `<html data-vision-telemetry>` 遥测 JSON、控制台错误数与截图，对照第 4 节基线与验收门槛核查是否存在回归或手感问题，并参考第 6 节优化清单给出可量化改进方案。
```

---

## 2. 本地测试环境与内置回放接口

### 2.1 启动本地服务（已支持 `.wasm` / `.task` / `.webm` / `.mp4` 与 HTTP `Range 206`）

```bash
cd Chinese-high-speed-visualization
PORT=4174 node server.mjs
# 服务地址：http://127.0.0.1:4174/
```

### 2.2 无需物理摄像头的两种原生回放测试模式（走 100% 生产 MediaPipe WASM 推理管线）

| 模式 | URL 触发方式 | 底层原理 | 适用测试目标 |
|---|---|---|---|
| **真实视频流回放** | `?visionVideo=./tests/fixtures/gestures/<file>.webm` | 直接将本地 `.webm`/`.mp4` 载入 `#visionVideo`（循环静音播放）并送入真实 `HandLandmarker.detectForVideo` + `PoseLandmarker.detectForVideo` | 真实光照、运动模糊、皮肤与上肢全身姿态并发检测 |
| **真图轨迹基准回放** | `?visionFixture=<scenario>`（支持 `scroll_down_up` / `multi_swipe` / `victory_wireframe` / `fist_lock`） | 将官方 MediaPipe 真实人手 JPEG 照片绘制到 `640×360` 离屏画布沿精确物理轨迹运动，直接喂给真实 `HandLandmarker.detectForVideo` | 精确量化连续上下滚抖动（`0` 反转）、连续挥手翻页与回手防反弹、握拳 1.3s 锁定 / 张掌 0.65s 解锁 |

> **安全边界**：`?visionVideo=` 仅允许相对本地路径（`./` 或 `/` 开头），拒绝外链 URL；默认打开 `/` 不会自动触发任何摄像头或回放加载。

### 2.3 机读遥测接口（支持无 `page.evaluate` 的浏览器沙箱）

体感激活后，系统每 ~240ms 自动将实时遥测 JSON 写入 `<html data-vision-telemetry="...">`，同时暴露 `window.__CRH_VISION__`：

- `window.__CRH_VISION__.startWithVideoUrl(url)` / `.startWithFixture(name)` / `.stop()` / `.getTelemetry()`
- 遥测字段定义：
  ```json
  {
    "inputMode": "video | fixture | camera | demo",
    "source": "./tests/fixtures/gestures/hand_wave_real.webm",
    "framesProcessed": 158,
    "handDetectedFrames": 149,
    "poseDetectedFrames": 157,
    "poseCounts": { "OPEN_PALM": 149, "FIST": 0 },
    "scrollZoneCounts": { "UP": 149, "DOWN": 0, "NEUTRAL": 0 },
    "swipeCount": 4,
    "swipeDirs": [1, 1, 1, 1],
    "lockCount": 1,
    "unlockCount": 1,
    "scrollReversalsInHold": 0,
    "minScrollY": 0,
    "maxScrollY": 1040,
    "scrollY": 142,
    "lastPose": "OPEN_PALM",
    "lastScrollZone": "NEUTRAL",
    "lastCommand": "SWIPE NEXT → ZHONGYUAN",
    "currentChapter": "zhongyuan",
    "bootTimeMs": 152,
    "fromCache": true
  }
  ```

---

## 3. 已入库的真实测试素材清单（`tests/fixtures/gestures/`）

全部素材已通过魔数校验并本地入库（总计仅 `1.13 MB`，来源与协议见 `tests/fixtures/gestures/ATTRIBUTION.md`）：

| 文件名 | 格式与体积 | 内容与来源 | 推荐测试 URL |
|---|---|---|---|
| `hand_wave_real.webm` | WebM 1080p, 5.2s (`623.7 KB`) | Wikimedia Commons 真实人手挥动视频（CC BY-SA 4.0） | `http://127.0.0.1:4174/?visionVideo=./tests/fixtures/gestures/hand_wave_real.webm` |
| `sign_hello_real.webm` | WebM 真实视频 (`287.0 KB`) | Wikimedia Commons 真实人物上肢手语问候视频（CC BY-SA 4.0） | `http://127.0.0.1:4174/?visionVideo=./tests/fixtures/gestures/sign_hello_real.webm` |
| `open_palm.jpg` | JPEG (`53.6 KB`) | Google MediaPipe 官方样本（左半：真实**手掌下垂**；右半：真实正立张掌） | `?visionFixture=scroll_down_up` / `?visionFixture=multi_swipe` |
| `fist.jpg` | JPEG (`69.7 KB`) | Google MediaPipe 官方真实握拳样本 | `?visionFixture=fist_lock` |
| `victory.jpg` | JPEG (`18.7 KB`) | Google MediaPipe 官方真实 Victory「V」手势样本 | `?visionFixture=victory_wireframe` |
| `pointing_up.jpg` | JPEG (`35.9 KB`) | Google MediaPipe 官方真实食指指向样本 | 扩展自定义 `POINT` 隔空光标测试 |
| `pose.jpg` | JPEG (`43.1 KB`) | Google MediaPipe 官方真实人物体态样本 | 扩展自定义身体视差 / 双臂张开测试 |

---

## 4. 量化验收门槛与当前实测基线（`?v=20261203a` 实机浏览器实测）

所有场景必须在 `0` 控制台错误、`0` 失败网络请求（`status >= 400`）下通过以下门槛：

| 场景 ID | 测试 URL | 等待时长 | 验收硬门槛 | 当前实测基线（实机 Chrome 实测） |
|---|---|---|---|---|
| **A. 真实挥手视频** | `?visionVideo=./tests/fixtures/gestures/hand_wave_real.webm` | `6.0s` | `handDetectedFrames / framesProcessed >= 0.80`；`poseDetectedFrames > 0`；0 报错 | `149 / 158`（`94.3%` 手部检测），`157 / 158`（`99.4%` 体态检测），`0` 报错 |
| **B. 真实上肢手语视频（双阶段启动）** | `?visionVideo=./tests/fixtures/gestures/sign_hello_real.webm` | `1.0s`–`6.0s` | `handDetectedFrames > 0` 且后台二阶段 `poseDetectedFrames > 0`；`scrollReversalsInHold === 0` | 热启 `bootTimeMs=178ms`（`fromCache: true`），`764ms` 内 `handDetectedFrames=21`、`poseDetectedFrames=10`、`0` 报错 |
| **C. 真实下垂手掌舒缓滚卷 + 冷/热缓存** | `?visionFixture=scroll_down_up` | `4.2s` + 重载 | 4.2s 时舒缓推进（`300..650px`）；全程 **`scrollReversalsInHold === 0`**；热重载 `fromCache === true` 且无 `.wasm`/`.task` 重复请求 | 冷启 `bootTimeMs=350ms`（`fromCache: false`），`116/116` 检测，下滚 `maxScrollY=388` 且 **`scrollReversalsInHold=0`**；热重载 **`bootTimeMs=152ms`、`fromCache: true`** |
| **D. 连续 3+ 次挥手连翻（含回手防反弹）** | `?visionFixture=multi_swipe` | `7.0s` | `swipeCount >= 3`；**`swipeDirs` 仅含 `1`（零 `-1` 回手误反弹）**；`currentChapter` 跨越 `train` 及之后 | `205/205` `OPEN_PALM`，**`swipeCount=4`，`swipeDirs=[1,1,1,1]`（0 反弹）**，直达 `zhongyuan (scrollY=9210)` |
| **E. 握拳锁定 + 张掌解锁闭环** | `?visionFixture=fist_lock` | `6.5s` | `poseCounts.FIST > 0`；`lockCount >= 1`；`unlockCount >= 1` | `174/174` 检测（`126 OPEN_PALM`, `48 FIST`），**`lockCount=1, unlockCount=1`**，状态回落 `UNLOCKED` |

### Node 离线确定性单元测试命令

```bash
node --input-type=module -e '
import assert from "node:assert/strict";
import { evaluateVerticalScrollRate, stepSmoothScrollVelocity } from "./src/modules/visionGestureMath.js";
assert.equal(evaluateVerticalScrollRate(0.50).speedPxPerSec, 0);
assert.equal(evaluateVerticalScrollRate(0.34).speedPxPerSec, 0);
assert.equal(evaluateVerticalScrollRate(0.66).speedPxPerSec, 0);
const mid = evaluateVerticalScrollRate(0.80).speedPxPerSec;
assert(mid >= 200 && mid <= 280, `mid=${mid}`);
assert(Math.abs(evaluateVerticalScrollRate(0.95).speedPxPerSec - 540) < 1e-6);
let v = 0; for (let i = 0; i < 60; i++) v = stepSmoothScrollVelocity(v, mid, 1/60);
assert(v > 220 && v <= mid + 1);
console.log("visionGestureMath quick smoke PASS", { midPxPerSec: Math.round(mid) });
'
```

---

## 5. 代码架构与核心可调参数地图（方便接手 Agent 精准调优）

| 模块文件 | 核心职责 | 关键可调常量 / 符号 |
|---|---|---|
| `src/modules/visionGestureMath.js` | 纯数学滤波、姿态分类、速度区滚动、滑动窗口挥手检测（零 DOM 依赖） | `isExt` 抗透视伸指比 `1.06`；`evaluateVerticalScrollRate` 上/下滚区边界 `0.34 / 0.66`、展厅舒缓速度 `135..540 px/s`；`stepSmoothScrollVelocity` 阻尼系数 `6.5 / 11.5`；`detectHorizontalSwipe` 窗口 `80..260ms`、位移 `≥0.14`、速度 `≥0.82/s`、同向冷却 `520ms`、反向防反弹 `1250ms`（强反挥 `≥1.35/s` 可提前） |
| `src/modules/visionControl.js` | MediaPipe 两阶段启动（手势先启 + 体态后台挂载）、Cache Storage (`crh-mediapipe-0.10.18`) 持久化、悬停静默预热、GPU `6000ms` 超时降级 CPU、60/120fps `behavior:"instant"` 滚动循环、多幕连翻队列、OLED 骨骼画布、视频/素材回放与遥测 | `MEDIAPIPE_CACHE_NAME = "crh-mediapipe-0.10.18"`；`FIST_HOLD_MS = 1300`；`STARTUP_LOCK_GRACE_MS = 2200`；`PALM_UNLOCK_MS = 650`；`fPalmX = OneEuroFilter(1.8, 2.5)`；`pendingNavIdx`（`1800ms` 连翻队列）；`240ms` `NEUTRAL` 滞回；`NAV_STOPS`（12 幕）；`window.__CRH_VISION__` |
| `src/modules/visionGuide.js` | 9 组纯矢量 GPU 动画 SVG、按章节动态编排、可点击试演、实时加载进度轨、顶部动效浮条、9 格图鉴弹窗与 `⇄` 换边 | `GESTURE_CATALOG`（9 组 SVG）；`CHAPTER_GUIDES`（12 幕推荐组合）；`setLoadingStep(stepText, progress)`；`initVisionGuide` |
| `src/styles/components.css` | 体感窗 `276px` 样式、9 组 `@keyframes`、雷达加载态与 `#visionLoadTrack` 进度条、隔空瞄准高亮 `.vision-air-hover`、换边与胶囊避让 | `.vision-hud-pip` / `.vision-hud-pip.dock-left` / `.vision-load-track` / `.vision-coach-item` / `.vision-action-toast` / `.vision-guide-dialog` |
| `server.mjs` | 离线静态服务，已配置 `.wasm` (`application/wasm`)、`.task`、`.webm`、`.mp4`、HTTP `206 Range` 及 `/public/vendor/mediapipe/` 长效不可变缓存 | `MIME` 映射、`Range` 流式分发、`Cache-Control: public, max-age=31536000, immutable` |

---

## 6. 建议下一棒 Agent 优先排查与优化方向（Backlog）

1. **[P1 · 弱光与近距离鲁棒性提示]**：在真实暗场美术馆展厅中，若摄像头画面平均亮度过低或人物距离超出 `0.6–2.5m`（`shoulderSpan < 0.11` 或 `> 0.55`），在 `#visionStatusText` 中给出温和的「请靠近一步 / 请面向补光区」提示。
2. **[P1 · 隔空挥手方向自定义与敏感度三档]**：在 `#visionGuideDialog` 底部新增「保守 / 标准 / 灵敏」三档挥手与滚速预设（持久化至 `localStorage`），适配笔记本近景（`0.6m`）与展厅大屏远景（`2.5m`）两种站位。
3. **[P2 · 真实单帧 `pointing_up.jpg` 隔空光标 + 捏合回归场景]**：基于已入库的 `pointing_up.jpg` 补充 `?visionFixture=air_cursor_pinch` 场景，自动化验证 `.vision-air-hover` 高亮与捏合点击触发率。
4. **[P2 · 双手捏合拖拽旋转 CR400AF / 缩放演化地图]**：在第三幕 `#train` 除双臂张开拆解外，探索单手捏合拖拽直接旋转 3D 车体视角。
5. **[P2 · 多人干扰抗劫持压测]**：使用双人同框视频压测 `selectPrimaryPose` 前景肩宽锁定策略，验证背景路人走过时不会打断主控观众手势。

---

## 7. 测试报告回传模板

```markdown
### MediaPipe 体感专项 QA 报告
- Commit / 版本：?v=20261203a
- 浏览器与视口：
- 控制台错误 / 失败请求数：

### 5 组实机回放遥测对照
| 场景 | framesProcessed | handDetected | poseDetected | swipeCount / swipeDirs | scrollReversalsInHold | 结论 |
|---|---|---|---|---|---|---|
| A. hand_wave_real.webm | | | | | | PASS/FAIL |
| B. sign_hello_real.webm | | | | | | PASS/FAIL |
| C. scroll_down_up | | | | | | PASS/FAIL |
| D. multi_swipe | | | | | | PASS/FAIL |
| E. fist_lock | | | | | | PASS/FAIL |

### 发现的问题与优化建议（按 P0/P1/P2）
1. **[P1] 标题** — 复现 URL、遥测快照、定位文件与建议改动
```
