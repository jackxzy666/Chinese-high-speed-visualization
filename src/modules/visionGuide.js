/**
 * Animated OLED Gesture Choreography Guide & Full Atlas for MediaPipe Edge Vision Sensing.
 * - Zero external images/GIFs: pure crisp vector SVGs animated via GPU CSS keyframes.
 * - Dynamically adapts the 3 recommended actions to the visitor's current chapter.
 * - Provides closed-loop active gesture illumination, non-blocking onboarding/action toast,
 *   and a native `<dialog>` full 9-gesture atlas.
 */

export const GESTURE_CATALOG = {
  swipe: {
    id: "swipe",
    title: "左右挥手翻页",
    shortHint: "向左下一章 · 向右上一章",
    detail: "单掌放在中间，向左快挥前进一章，向右快挥退回一章。慢慢收手，再挥一次可继续翻章。",
    scope: "全局 13 章",
    badge: "CORE",
    svg: `
      <svg class="vg-svg vg-anim-swipe" viewBox="0 0 48 48" aria-hidden="true">
        <path class="vg-arc" d="M8 29 Q24 17 40 29" fill="none" stroke="rgba(122,216,197,0.34)" stroke-width="1.5" stroke-dasharray="3 2.5"/>
        <path class="vg-chevron-l" d="M12 24 L7 28 L12 32" fill="none" stroke="#7AD8C5" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path class="vg-chevron-r" d="M36 24 L41 28 L36 32" fill="none" stroke="#F4AE60" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        <g class="vg-hand">
          <path d="M20 34 L20 20 M23 34 L23 16 M26 34 L26 17 M29 34 L29 21 M17 28 L20 31" fill="none" stroke="#F4AE60" stroke-width="2" stroke-linecap="round"/>
          <rect x="19" y="25" width="11" height="10" rx="3.5" fill="rgba(244,174,96,0.22)" stroke="#F4AE60" stroke-width="1.5"/>
        </g>
      </svg>
    `,
  },
  scroll: {
    id: "scroll",
    title: "张掌上下滚动",
    shortHint: "先居中 · 抬高向上 · 放低向下",
    detail: "先把张开的手掌放在中区，再移到上区或下区稍停。越靠边滚动越快，回到中区停住。手离开画面后，再从中区开始。",
    scope: "全局长卷",
    badge: "SCROLL",
    svg: `
      <svg class="vg-svg vg-anim-scroll" viewBox="0 0 48 48" aria-hidden="true">
        <line x1="36" y1="8" x2="36" y2="40" stroke="rgba(122,216,197,0.26)" stroke-width="1.5" stroke-dasharray="2.5 2.5"/>
        <path d="M33 12 L36 8 L39 12 M33 36 L36 40 L39 36" fill="none" stroke="#7AD8C5" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
        <g class="vg-hand">
          <path d="M16 30 L16 17 M19.5 30 L19.5 14 M23 30 L23 15 M26.5 30 L26.5 18 M13 24 L16 27" fill="none" stroke="#7AD8C5" stroke-width="1.9" stroke-linecap="round"/>
          <rect x="15" y="22" width="12" height="10" rx="3.5" fill="rgba(122,216,197,0.2)" stroke="#7AD8C5" stroke-width="1.5"/>
        </g>
      </svg>
    `,
  },
  pinch: {
    id: "pinch",
    title: "食指捏合点击",
    shortHint: "食指对准 · 亮圈后轻捏一次",
    detail: "用食指对准页面按钮或章节链接，等瞄准圈变亮，再用拇指和食指轻捏。松开后可重新瞄准。",
    scope: "按钮 / 章节链接",
    badge: "CLICK",
    svg: `
      <svg class="vg-svg vg-anim-pinch" viewBox="0 0 48 48" aria-hidden="true">
        <circle class="vg-ring-outer" cx="22" cy="18" r="10" fill="none" stroke="rgba(122,216,197,0.45)" stroke-width="1.4"/>
        <circle class="vg-ring-inner" cx="22" cy="18" r="3.2" fill="#F4AE60"/>
        <path class="vg-index" d="M28 36 L26 24 L23 19" fill="none" stroke="#E6F2EF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path class="vg-thumb" d="M14 34 L18 25 L21 20" fill="none" stroke="#7AD8C5" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `,
  },
  spread: {
    id: "spread",
    title: "双臂 / 双掌张合",
    shortHint: "双手拉开拆解 · 合拢复原",
    detail: "双掌朝前，或将双腕抬到胸前。平稳拉开可拆解列车或推进生活圈时钟，合拢可收回。双手操作时暂停翻章。",
    scope: "复兴号 3D / 生活圈",
    badge: "3D",
    svg: `
      <svg class="vg-svg vg-anim-spread" viewBox="0 0 48 48" aria-hidden="true">
        <polygon class="vg-core" points="24,14 31,19 31,29 24,34 17,29 17,19" fill="rgba(244,174,96,0.16)" stroke="#F4AE60" stroke-width="1.5"/>
        <g class="vg-left">
          <path d="M13 18 L13 30 M10 21 L10 27" fill="none" stroke="#7AD8C5" stroke-width="2" stroke-linecap="round"/>
          <path d="M8 24 L4 24 M6 21.5 L3.5 24 L6 26.5" fill="none" stroke="#7AD8C5" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <g class="vg-right">
          <path d="M35 18 L35 30 M38 21 L38 27" fill="none" stroke="#7AD8C5" stroke-width="2" stroke-linecap="round"/>
          <path d="M40 24 L44 24 M42 21.5 L44.5 24 L42 26.5" fill="none" stroke="#7AD8C5" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      </svg>
    `,
  },
  dial: {
    id: "dial",
    title: "单手转腕星轮",
    shortHint: "顺逆转腕隔空拨动星盘",
    detail: "在第 09 章选择星轮视图。单掌置于中区，缓缓转腕即可拨动星轮。",
    scope: "09 · 枢纽星轮",
    badge: "WHEEL",
    svg: `
      <svg class="vg-svg vg-anim-dial" viewBox="0 0 48 48" aria-hidden="true">
        <circle class="vg-dial-ring" cx="24" cy="24" r="17" fill="none" stroke="rgba(122,216,197,0.45)" stroke-width="1.4" stroke-dasharray="4 3"/>
        <path d="M36 12 L40 16 L35 18" fill="none" stroke="#F4AE60" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
        <g class="vg-dial-hand">
          <line x1="24" y1="28" x2="24" y2="14" stroke="#F4AE60" stroke-width="2" stroke-linecap="round"/>
          <line x1="24" y1="28" x2="18" y2="18" stroke="#F4AE60" stroke-width="1.8" stroke-linecap="round"/>
          <line x1="24" y1="28" x2="30" y2="18" stroke="#F4AE60" stroke-width="1.8" stroke-linecap="round"/>
          <circle cx="24" cy="29" r="4.2" fill="rgba(244,174,96,0.24)" stroke="#F4AE60" stroke-width="1.5"/>
        </g>
      </svg>
    `,
  },
  victory: {
    id: "victory",
    title: "比「V」切换线框",
    shortHint: "比 V 稍停 · 放下再比可切回",
    detail: "在第 02 章比 V 稍停，切换钛金实体和蓝图线框。保持 V 不会重复切换，放下手再比即可切回。",
    scope: "02 · 复兴号 3D",
    badge: "MODE",
    svg: `
      <svg class="vg-svg vg-anim-victory" viewBox="0 0 48 48" aria-hidden="true">
        <rect class="vg-wire" x="28" y="10" width="12" height="12" rx="1.5" fill="none" stroke="#7AD8C5" stroke-width="1.3" stroke-dasharray="2.5 1.8"/>
        <g class="vg-v-hand">
          <path d="M18 30 L13 14 M22 30 L26 14" fill="none" stroke="#F4AE60" stroke-width="2.3" stroke-linecap="round"/>
          <rect x="14" y="27" width="12" height="10" rx="4" fill="rgba(244,174,96,0.22)" stroke="#F4AE60" stroke-width="1.5"/>
        </g>
      </svg>
    `,
  },
  scrub: {
    id: "scrub",
    title: "单掌横移推演",
    shortHint: "左右慢滑控制 2008–2026",
    detail: "在第 03 章将手掌放在中区，稍停后缓慢左右平移可调整年份。快速挥手可翻章。",
    scope: "03 · 19 年演化",
    badge: "TIME",
    svg: `
      <svg class="vg-svg vg-anim-scrub" viewBox="0 0 48 48" aria-hidden="true">
        <line x1="8" y1="34" x2="40" y2="34" stroke="rgba(122,216,197,0.36)" stroke-width="2" stroke-linecap="round"/>
        <circle class="vg-scrub-dot" cx="24" cy="34" r="3.4" fill="#F4AE60"/>
        <g class="vg-scrub-hand">
          <path d="M21 26 L21 15 M24 26 L24 13 M27 26 L27 16" fill="none" stroke="#7AD8C5" stroke-width="1.9" stroke-linecap="round"/>
          <rect x="19" y="21" width="10" height="8" rx="3" fill="rgba(122,216,197,0.22)" stroke="#7AD8C5" stroke-width="1.4"/>
        </g>
      </svg>
    `,
  },
  parallax: {
    id: "parallax",
    title: "身体微倾视差",
    shortHint: "左右摆动微倾地球与列车",
    detail: "面对镜头，双肩同时入画。缓慢左右移动重心，地球或车体会跟随微转。",
    scope: "序章地球 / 复兴号",
    badge: "POSE",
    svg: `
      <svg class="vg-svg vg-anim-parallax" viewBox="0 0 48 48" aria-hidden="true">
        <path d="M8 14 Q24 7 40 14" fill="none" stroke="rgba(122,216,197,0.45)" stroke-width="1.5"/>
        <g class="vg-body">
          <circle cx="24" cy="21" r="4.2" fill="rgba(244,174,96,0.25)" stroke="#F4AE60" stroke-width="1.6"/>
          <path d="M14 38 C14 30 18 28 24 28 C30 28 34 30 34 38" fill="rgba(122,216,197,0.16)" stroke="#7AD8C5" stroke-width="1.7" stroke-linecap="round"/>
        </g>
      </svg>
    `,
  },
  fist: {
    id: "fist",
    title: "握拳暂停体感",
    shortHint: "握拳 1.3 秒 · 张掌约 0.7 秒恢复",
    detail: "单手握拳 1.3 秒，圆环走满后暂停体感输入。张掌约 0.7 秒、松开再握拳或点「解锁」即可恢复。鼠标和触摸仍可使用。",
    scope: "全局防误触",
    badge: "LOCK",
    svg: `
      <svg class="vg-svg vg-anim-fist" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="16" fill="none" stroke="rgba(226,240,236,0.14)" stroke-width="1.8"/>
        <circle class="vg-fist-ring" cx="24" cy="24" r="16" fill="none" stroke="#F4AE60" stroke-width="2" stroke-linecap="round" stroke-dasharray="100.5" stroke-dashoffset="100.5" transform="rotate(-90 24 24)"/>
        <rect x="17" y="18" width="14" height="13" rx="4.5" fill="rgba(244,174,96,0.22)" stroke="#F4AE60" stroke-width="1.6"/>
        <line x1="20" y1="21" x2="28" y2="21" stroke="#FFF1D6" stroke-width="1.4" stroke-linecap="round"/>
      </svg>
    `,
  },
};

export const CHAPTER_GUIDES = {
  hero: { label: "00 序章 · 行星地球", items: ["swipe", "scroll", "pinch"] },
  manifesto: { label: "01 宏观态势", items: ["swipe", "scroll", "pinch"] },
  train: { label: "02 复兴号 · 3D 拆解", items: ["spread", "victory", "swipe"] },
  evolution: { label: "03 演化 · 19 年轨网", items: ["scrub", "swipe", "pinch"] },
  zhongyuan: { label: "04 中原 · 米字枢纽", items: ["swipe", "scroll", "pinch"] },
  livingCircle: { label: "05 生活圈 · 07:00 推演", items: ["spread", "pinch", "swipe"] },
  frontiers: { label: "06 疆域 · 胡焕庸线", items: ["swipe", "scroll", "pinch"] },
  engineering: { label: "07 工程 · 极限剖面", items: ["swipe", "pinch", "scroll"] },
  cadence: { label: "08 节律 · 工程星盘", items: ["swipe", "scroll", "pinch"] },
  reachability: { label: "09 可达 · 32 枢纽星轮", items: ["dial", "pinch", "swipe"] },
  constellation: { label: "10 多维拓扑星群", items: ["swipe", "scroll", "pinch"] },
  analytics: { label: "11 运能 · 宏观对比", items: ["swipe", "scroll", "pinch"] },
  ledger: { label: "12 台账 · 357 区段", items: ["swipe", "scroll", "pinch"] },
};

export function renderGestureSvg(id) {
  return (GESTURE_CATALOG[id] || GESTURE_CATALOG.swipe).svg;
}

export function initVisionGuide({ onUnlock, onTryGesture, onToggleDock } = {}) {
  const pipEl = document.getElementById("visionHudPip");
  const coachPanel = document.getElementById("visionCoachPanel");
  const coachActEl = document.getElementById("visionCoachAct");
  const coachListEl = document.getElementById("visionCoachList");
  const livePoseChip = document.getElementById("visionLivePoseChip");
  const lockBanner = document.getElementById("visionLockBanner");
  const unlockBtn = document.getElementById("btnVisionUnlock");
  const guideToggleBtn = document.getElementById("btnVisionGuideToggle");
  const openAtlasBtn = document.getElementById("btnVisionOpenAtlas");
  const dockSideBtn = document.getElementById("btnVisionDockSide");
  const loaderOverlay = document.getElementById("visionLoaderOverlay");
  const loaderText = document.getElementById("visionLoaderText");
  const loadTrack = document.getElementById("visionLoadTrack");
  const loadFill = document.getElementById("visionLoadFill");

  const toastEl = document.getElementById("visionActionToast");
  const toastIconEl = document.getElementById("visionToastIcon");
  const toastTitleEl = document.getElementById("visionToastTitle");
  const toastSubEl = document.getElementById("visionToastSub");
  const toastAtlasBtn = document.getElementById("btnToastAtlas");

  const dialogEl = document.getElementById("visionGuideDialog");
  const atlasGridEl = document.getElementById("visionAtlasGrid");

  let currentActId = null;
  let activeGestureId = null;
  let lastPoseLabel = "";
  let lastLocked = false;
  let collapsed = false;
  let toastTimer = null;

  // Populate full 9-gesture animated Atlas modal once
  if (atlasGridEl) {
    const orderedIds = [
      "swipe",
      "scroll",
      "pinch",
      "spread",
      "dial",
      "victory",
      "scrub",
      "parallax",
      "fist",
    ];
    atlasGridEl.innerHTML = orderedIds
      .map((id) => {
        const g = GESTURE_CATALOG[id];
        return `
          <article class="vision-atlas-card" data-gesture-id="${g.id}">
            <div class="vision-atlas-anim">${g.svg}</div>
            <div class="vision-atlas-info">
              <div class="vision-atlas-top">
                <strong>${g.title}</strong>
                <span class="mono vision-atlas-scope">${g.scope}</span>
              </div>
              <p>${g.detail}</p>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function openAtlas() {
    if (!dialogEl) return;
    if (typeof dialogEl.showModal === "function") {
      if (!dialogEl.open) dialogEl.showModal();
    } else {
      dialogEl.setAttribute("open", "");
    }
  }

  function closeAtlas() {
    if (!dialogEl) return;
    if (typeof dialogEl.close === "function" && dialogEl.open) {
      dialogEl.close();
    } else {
      dialogEl.removeAttribute("open");
    }
  }

  // Fallback light-dismiss on backdrop click for browsers without closedby="any"
  if (dialogEl) {
    dialogEl.addEventListener("click", (e) => {
      if (e.target === dialogEl) closeAtlas();
    });
  }

  if (openAtlasBtn) {
    openAtlasBtn.addEventListener("click", openAtlas);
  }
  if (toastAtlasBtn) {
    toastAtlasBtn.addEventListener("click", () => {
      hideToast();
      openAtlas();
    });
  }

  if (guideToggleBtn && pipEl) {
    guideToggleBtn.addEventListener("click", () => {
      collapsed = !collapsed;
      pipEl.classList.toggle("coach-collapsed", collapsed);
      guideToggleBtn.setAttribute("aria-expanded", String(!collapsed));
      guideToggleBtn.textContent = collapsed ? "展开" : "收起";
    });
  }

  if (unlockBtn) {
    unlockBtn.addEventListener("click", () => {
      onUnlock?.();
    });
  }

  if (dockSideBtn && pipEl) {
    dockSideBtn.addEventListener("click", () => {
      const isLeft = pipEl.classList.toggle("dock-left");
      document.body.classList.toggle("vision-dock-left", isLeft);
      dockSideBtn.setAttribute("aria-pressed", String(isLeft));
      onToggleDock?.(isLeft);
    });
  }

  if (coachListEl) {
    coachListEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-coach-id]");
      if (!btn) return;
      onTryGesture?.(btn.dataset.coachId);
    });
  }

  function setLoadingStep(stepText, progress = null) {
    if (!loaderOverlay) return;
    if (!stepText) {
      loaderOverlay.hidden = true;
      if (loadTrack) loadTrack.hidden = true;
      return;
    }
    if (loaderText) loaderText.textContent = stepText;
    if (loadTrack && loadFill) {
      if (typeof progress === "number" && Number.isFinite(progress)) {
        loadTrack.hidden = false;
        const pct = Math.max(0.03, Math.min(1, progress));
        loadFill.style.transform = `scaleX(${pct.toFixed(3)})`;
      } else {
        loadTrack.hidden = true;
      }
    }
    loaderOverlay.hidden = false;
  }

  function setChapter(actId) {
    const key = CHAPTER_GUIDES[actId] ? actId : "hero";
    if (key === currentActId && coachListEl?.children.length) return;
    currentActId = key;
    const cfg = CHAPTER_GUIDES[key];
    if (coachActEl) coachActEl.textContent = cfg.label;
    if (coachListEl) {
      coachListEl.innerHTML = cfg.items
        .map((id) => {
          const g = GESTURE_CATALOG[id];
          const isAct = id === activeGestureId ? " is-active" : "";
          return `
            <button type="button" class="vision-coach-item${isAct}" data-coach-id="${g.id}" title="点击直接体验「${g.title}」效果">
              <div class="vision-coach-icon">${g.svg}</div>
              <div class="vision-coach-copy">
                <div class="vision-coach-title">
                  <strong>${g.title}</strong>
                  <span class="mono vision-coach-badge">${g.badge}</span>
                  <span class="mono vision-coach-try">试演 ↗</span>
                </div>
                <span class="vision-coach-hint">${key === "livingCircle" && id === "spread" ? "拉开推进到 11:00 · 合拢回拨" : g.shortHint}</span>
              </div>
            </button>
          `;
        })
        .join("");
    }
  }

  function setActiveGesture(gestureId) {
    if (gestureId === activeGestureId) return;
    activeGestureId = gestureId;
    if (!coachListEl) return;
    coachListEl.querySelectorAll(".vision-coach-item").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.coachId === gestureId);
    });
  }

  function setLivePose(label, isDetected = false) {
    if (label === lastPoseLabel) return;
    lastPoseLabel = label;
    if (livePoseChip) {
      livePoseChip.textContent = label;
      livePoseChip.classList.toggle("detected", isDetected);
    }
  }

  function setLocked(isLocked) {
    if (isLocked === lastLocked) return;
    lastLocked = isLocked;
    if (lockBanner) lockBanner.hidden = !isLocked;
    if (pipEl) pipEl.classList.toggle("is-locked", isLocked);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    toastTimer = null;
    if (toastEl) {
      toastEl.classList.remove("visible");
      toastEl.hidden = true;
    }
  }

  function showToast(gestureId, title, sub = "", durationMs = 1800, showAtlasLink = false) {
    if (!toastEl) return;
    if (toastIconEl) toastIconEl.innerHTML = renderGestureSvg(gestureId);
    if (toastTitleEl) toastTitleEl.textContent = title;
    if (toastSubEl) {
      toastSubEl.textContent = sub;
      toastSubEl.hidden = !sub;
    }
    if (toastAtlasBtn) toastAtlasBtn.hidden = !showAtlasLink;
    toastEl.hidden = false;
    // Trigger CSS entrance transition cleanly
    void toastEl.offsetWidth;
    toastEl.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("visible");
      toastTimer = setTimeout(() => {
        if (!toastEl.classList.contains("visible")) toastEl.hidden = true;
      }, 260);
    }, durationMs);
  }

  function reset() {
    hideToast();
    if (collapsed) guideToggleBtn?.click();
    setLoadingStep(null);
    setActiveGesture(null);
    setLivePose("待机", false);
    setLocked(false);
    closeAtlas();
    pipEl?.classList.remove("dock-left");
    dockSideBtn?.setAttribute("aria-pressed", "false");
    document.body.classList.remove("vision-dock-left");
  }

  // Initial render for default hero chapter
  setChapter("hero");

  return {
    setChapter,
    setActiveGesture,
    setLivePose,
    setLocked,
    setLoadingStep,
    showToast,
    hideToast,
    openAtlas,
    closeAtlas,
    reset,
    coachPanel,
  };
}
