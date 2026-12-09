import { fmtNum } from "../data/loader.js?v=20261209d";
import { onLanguageChange, t } from "../utils/i18n.js?v=20261209d";

const GLYPHS = "01/X#·—+:=<>";

/**
 * Aerospace telemetry scramble-decode effect (乱码解码).
 */
export function scrambleText(el, targetText, duration = 440) {
  if (!el) return;
  const text = targetText ?? el.dataset.scramble ?? el.textContent;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion || !text) {
    el.textContent = text;
    return;
  }

  if (el._scrambleRaf) cancelAnimationFrame(el._scrambleRaf);
  const start = performance.now();
  const len = text.length;

  function frame(now) {
    const p = Math.min(1, (now - start) / duration);
    const locked = Math.floor(p * len);
    let out = "";
    for (let i = 0; i < len; i++) {
      const ch = text[i];
      if (i < locked || ch === " " || ch === "/" || ch === "·") {
        out += ch;
      } else if (i < locked + 5) {
        out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      } else {
        out += " ";
      }
    }
    el.textContent = out;
    if (p < 1) {
      el._scrambleRaf = requestAnimationFrame(frame);
    } else {
      el.textContent = text;
      el._scrambleRaf = null;
    }
  }

  el._scrambleRaf = requestAnimationFrame(frame);
}

/**
 * Precision console typewriter effect (打字机).
 */
export function typewriterText(el, targetText, speedMs = 34) {
  if (!el) return;
  const text = targetText ?? el.dataset.typewriter ?? el.textContent;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion || !text) {
    el.textContent = text;
    el.classList.add("done");
    return;
  }

  if (el._typeTimer) clearInterval(el._typeTimer);
  el.classList.remove("done");
  let idx = 0;
  el.textContent = "";
  el._typeTimer = setInterval(() => {
    idx++;
    el.textContent = text.slice(0, idx);
    if (idx >= text.length) {
      clearInterval(el._typeTimer);
      el._typeTimer = null;
      setTimeout(() => el.classList.add("done"), 1400);
    }
  }, speedMs);
}

/**
 * Smooth count-up animation for architectural KPI numbers.
 */
export function animateCount(el) {
  if (!el || el.dataset.counted) return;
  el.dataset.counted = "1";
  const target = Number(el.dataset.count);
  if (Number.isNaN(target)) return;
  const dec = Number(el.dataset.dec || 0);
  const prefix = el.dataset.prefix || "";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const format = (v) =>
    prefix + (dec > 0 ? v.toFixed(dec) : fmtNum(Math.round(v)));

  if (reducedMotion) {
    el.textContent = format(target);
    return;
  }

  const start = performance.now();
  const dur = 1150;
  function step(now) {
    const p = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = format(target * eased);
    if (p < 1) requestAnimationFrame(step);
    else el.textContent = format(target);
  }
  requestAnimationFrame(step);
}

/**
 * Initialize editorial motion choreography & native CSS Scroll-Driven Animation fallbacks.
 */
export function initMotionSystem() {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const supportsScrollTimeline =
    typeof CSS !== "undefined" && CSS.supports("animation-timeline", "scroll()");
  const supportsViewTimeline =
    typeof CSS !== "undefined" &&
    CSS.supports("(animation-timeline: view()) and (animation-range: entry)");

  document.documentElement.classList.add("js-ready");

  function activateElement(target) {
    if (!target || target.classList.contains("in")) {
      pendingReveals.delete(target);
      return;
    }
    pendingReveals.delete(target);
    revealObs.unobserve(target);
    target.classList.add("in");
    target.querySelectorAll(".sec-kicker[data-scramble]").forEach((s) => {
      if (!s.dataset.scrambled) {
        s.dataset.scrambled = "1";
        scrambleText(s, s.dataset.scramble, 440);
      }
    });
    target.querySelectorAll("[data-typewriter]").forEach((tw) => {
      if (!tw.dataset.typed) {
        tw.dataset.typed = "1";
        typewriterText(tw, tw.dataset.typewriter, 32);
      }
    });
    target.querySelectorAll("[data-count]").forEach((c) => animateCount(c));
  }

  // 1. Staggered reveal (.rv & .rv-curtain) + fast-scroll sweep set
  const revealEls = [...document.querySelectorAll(".rv, .rv-curtain")];
  const pendingReveals = new Set(revealEls);
  const revealObs = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        activateElement(entry.target);
      }
    },
    { rootMargin: "0px 0px -6% 0px", threshold: 0.06 }
  );
  revealEls.forEach((el) => revealObs.observe(el));

  // Trigger top hero reveals immediately on load
  document.querySelectorAll("#hero [data-scramble]").forEach((s) => {
    s.dataset.scrambled = "1";
    scrambleText(s, s.dataset.scramble, 780);
  });
  document.querySelectorAll("#hero [data-typewriter]").forEach((tw) => {
    tw.dataset.typed = "1";
    typewriterText(tw, tw.dataset.typewriter, 32);
  });
  requestAnimationFrame(() => {
    document.querySelectorAll("#hero .rv").forEach((el) => activateElement(el));
  });

  // 2. WCAG 2.2.2 Pause/Play control for continuous telemetry marquee (label toggles, no aria-pressed)
  const marquee = document.getElementById("telemetryMarquee");
  const marqueeBtn = document.getElementById("btnMarqueePause");
  if (marquee && marqueeBtn) {
    marqueeBtn.addEventListener("click", () => {
      const paused = marquee.classList.toggle("paused");
      marqueeBtn.textContent = paused ? "播放" : "暂停";
    });
  }

  // 3. Scroll-spy, chapter rail, parallax & Scroll-Driven Animation JS fallbacks
  const topbar = document.getElementById("topbar");
  const progressBar = document.getElementById("scrollProgressBar");
  const bridgeBeam = document.getElementById("bridgeBeamFill");
  const navLinks = [...document.querySelectorAll("#mainNav a")];
  const chapterLinks = [...document.querySelectorAll("#chapterRail a")];
  const popoverLinks = [...document.querySelectorAll("#chapterMenuPopover a")];
  const sections = [...document.querySelectorAll("section[data-sec]")];
  const heroScrollCue = document.getElementById("heroScrollCue");
  const chapterMenuBtn = document.getElementById("btnChapterMenu");
  const chapterMenuPopover = document.getElementById("chapterMenuPopover");
  const wayfinder = document.getElementById("floatingWayfinder");
  const wfLabel = document.getElementById("wfCurrentLabel");
  const wfPrev = document.getElementById("btnWfPrev");
  const wfNext = document.getElementById("btnWfNext");
  const wfTop = document.getElementById("btnWfTop");

  // Wayfinder stops mirror the section eyebrows (00 序章 … 12 台账) and follow the active UI language
  const WAYFINDER_STOPS = [
    "hero",
    "manifesto",
    "train",
    "evolution",
    "zhongyuan",
    "livingCircle",
    "frontiers",
    "engineering",
    "cadence",
    "reachability",
    "constellation",
    "analytics",
    "ledger",
  ];
  const WF_TOTAL = String(WAYFINDER_STOPS.length - 1).padStart(2, "0");
  function wayfinderLabel(id) {
    const idx = Math.max(0, WAYFINDER_STOPS.indexOf(id));
    return `${String(idx).padStart(2, "0")}/${WF_TOTAL} · ${t(`nav.${WAYFINDER_STOPS[idx]}`)}`;
  }
  // Fixed HUD docks (timeline, wheel controls) tagged [data-wf-avoid]: the wayfinder yields instead of covering them
  const wfAvoidNodes = [...document.querySelectorAll("[data-wf-avoid]")];
  function wayfinderCollides() {
    if (!wayfinder || wayfinder.hidden || !wfAvoidNodes.length) return false;
    const a = wayfinder.getBoundingClientRect();
    if (!a.width) return false;
    for (const node of wfAvoidNodes) {
      const b = node.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      if (a.left - 8 < b.right && a.right + 8 > b.left && a.top - 8 < b.bottom && a.bottom + 8 > b.top) return true;
    }
    return false;
  }
  let currentActiveId = "hero";

  function jumpToSectionId(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
    const top = Math.max(0, el.offsetTop - (id === "hero" ? 0 : navH));
    window.scrollTo({ top, behavior: reducedMotion ? "auto" : "smooth" });
  }

  function stepWayfinder(dir) {
    const idx = Math.max(0, WAYFINDER_STOPS.indexOf(currentActiveId));
    const nextIdx = Math.max(0, Math.min(WAYFINDER_STOPS.length - 1, idx + dir));
    jumpToSectionId(WAYFINDER_STOPS[nextIdx]);
  }

  // Mid-width chapter menu popover (<= 1120px)
  function setChapterMenuOpen(open) {
    if (!chapterMenuBtn || !chapterMenuPopover) return;
    chapterMenuPopover.hidden = !open;
    chapterMenuBtn.setAttribute("aria-expanded", String(open));
  }

  if (chapterMenuBtn && chapterMenuPopover) {
    chapterMenuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setChapterMenuOpen(chapterMenuPopover.hidden);
    });
    chapterMenuPopover.addEventListener("click", (e) => {
      if (e.target.closest("a, button")) setChapterMenuOpen(false);
    });
    document.addEventListener("click", (e) => {
      if (!chapterMenuPopover.hidden && !chapterMenuPopover.contains(e.target) && e.target !== chapterMenuBtn) {
        setChapterMenuOpen(false);
      }
    });
  }

  // Secondary entry points (phone tool row, footer terminus) forward to the canonical topbar controls
  document.addEventListener("click", (e) => {
    const proxy = e.target.closest?.("[data-proxy-click]");
    if (proxy) document.getElementById(proxy.dataset.proxyClick)?.click();
  });

  if (wfPrev) wfPrev.addEventListener("click", () => stepWayfinder(-1));
  if (wfNext) wfNext.addEventListener("click", () => stepWayfinder(1));
  if (wfTop) wfTop.addEventListener("click", () => jumpToSectionId("hero"));

  // Non-intrusive keyboard chapter shortcuts ([ / ] or Shift+ArrowLeft/Right)
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && chapterMenuPopover && !chapterMenuPopover.hidden) {
      setChapterMenuOpen(false);
      return;
    }
    if (document.querySelector("dialog[open]")) return;
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON") return;
    if (e.key === "]" || (e.shiftKey && e.key === "ArrowRight")) {
      e.preventDefault();
      stepWayfinder(1);
    } else if (e.key === "[" || (e.shiftKey && e.key === "ArrowLeft")) {
      e.preventDefault();
      stepWayfinder(-1);
    }
  });
  const parallaxNodes = reducedMotion
    ? []
    : [...document.querySelectorAll("[data-parallax]")];
  const hscrollNodes =
    reducedMotion || supportsViewTimeline
      ? []
      : [...document.querySelectorAll("[data-hscroll]")];

  let ticking = false;
  function onScrollFrame() {
    const sy = window.scrollY || window.pageYOffset;
    const vh = window.innerHeight;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);

    if (topbar) topbar.classList.toggle("scrolled", sy > 24);
    if (heroScrollCue) heroScrollCue.classList.toggle("hidden-cue", sy > 48);

    // Compositor-only scaleX fallback ONLY when native CSS animation-timeline: scroll() is unsupported
    if (progressBar && (!supportsScrollTimeline || reducedMotion)) {
      const ratio = Math.min(1, Math.max(0, sy / maxScroll));
      progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    // Fast-scroll sweep fallback: guarantee no .rv / .rv-curtain stays stuck invisible
    if (pendingReveals.size > 0) {
      for (const el of pendingReveals) {
        if (el.getBoundingClientRect().top < vh * 0.98) {
          activateElement(el);
        }
      }
    }

    // Active navigation & right-edge chapter rail highlight
    let activeId = "hero";
    const threshold = vh * 0.36;
    for (const sec of sections) {
      if (sec.getBoundingClientRect().top <= threshold) {
        activeId = sec.dataset.sec;
      }
    }
    if (activeId !== currentActiveId) {
      currentActiveId = activeId;
      window.dispatchEvent(new CustomEvent("crh:section-change", { detail: { sectionId: activeId } }));
    }
    for (const link of navLinks) {
      link.classList.toggle("active", link.dataset.sec === activeId);
    }
    for (const link of chapterLinks) {
      link.classList.toggle("active", link.dataset.sec === activeId);
    }
    for (const link of popoverLinks) {
      link.classList.toggle("active", link.dataset.sec === activeId);
    }
    if (wayfinder) {
      wayfinder.hidden = sy < vh * 0.62;
      if (wfLabel) wfLabel.textContent = wayfinderLabel(activeId);
      wayfinder.classList.toggle("wf-yield", wayfinderCollides());
    }

    // Multi-layer vertical parallax
    if (window.innerWidth > 1120) {
      for (const el of parallaxNodes) {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < -120 || rect.top > vh + 120) continue;
        const speed = Number(el.dataset.parallax || 0);
        const centerOffset = rect.top + rect.height * 0.5 - vh * 0.5;
        const shift = Math.max(-44, Math.min(44, centerOffset * speed));
        el.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
      }
    }

    // JS fallback for View-Timeline horizontal glide & bridge beam when unsupported
    if (!reducedMotion && !supportsViewTimeline) {
      if (window.innerWidth > 960) {
        for (const el of hscrollNodes) {
          const wrap = el.parentElement;
          if (!wrap) continue;
          const rect = wrap.getBoundingClientRect();
          if (rect.bottom < -80 || rect.top > vh + 80) continue;
          const progress = Math.max(0, Math.min(1, (vh - rect.top) / (vh + rect.height)));
          const tx = 44 - progress * 120;
          el.style.transform = `translate3d(${tx.toFixed(1)}px, 0, 0)`;
        }
      }
      if (bridgeBeam) {
        const rect = bridgeBeam.getBoundingClientRect();
        const progress = Math.max(0, Math.min(1, (vh * 0.85 - rect.top) / (vh * 0.52)));
        bridgeBeam.style.transform = `scaleX(${progress.toFixed(4)})`;
      }
    }

    ticking = false;
  }

  window.addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(onScrollFrame);
      }
    },
    { passive: true }
  );
  if ("onscrollend" in window) {
    window.addEventListener("scrollend", () => onScrollFrame(), { passive: true });
  }
  onScrollFrame();
  onLanguageChange(() => {
    if (wfLabel) wfLabel.textContent = wayfinderLabel(currentActiveId);
  });

  // 4. Pointer-tracked spotlight hover sheen
  document.addEventListener(
    "pointermove",
    (e) => {
      const card = e.target.closest(".spotlight");
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      card.style.setProperty("--my", `${e.clientY - rect.top}px`);
    },
    { passive: true }
  );

  // 5. Reactive Mobile Dual-Zone Scroll Affordances (Horizontal rails + Vertical detail cards)
  initMobileScrollAffordances();
}

function initMobileScrollAffordances() {
  const hscrollUpdaters = [];
  const vscrollUpdaters = [];

  // 5a. Sync exact visual viewport height (--app-vh) across WeChat / HarmonyOS / Android / iOS Safari
  const syncViewportHeight = () => {
    const vh = Math.round(window.visualViewport?.height || window.innerHeight || 0);
    if (vh >= 240) {
      document.documentElement.style.setProperty("--app-vh", `${vh}px`);
    }
  };
  syncViewportHeight();
  window.addEventListener("resize", syncViewportHeight, { passive: true });
  window.addEventListener("orientationchange", () => setTimeout(syncViewportHeight, 120), { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncViewportHeight, { passive: true });
  }

  // 5b. Gate sticky-section mobile zone hints strictly to their active pinned narrative range
  const stickyStageIds = ["train", "evolution", "zhongyuan", "livingCircle", "frontiers"];
  const stickyStageNodes = stickyStageIds
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  let stageRaf = 0;
  const updateStickyStageActive = () => {
    stageRaf = 0;
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
    const vh = window.visualViewport?.height || window.innerHeight || 800;
    for (const sec of stickyStageNodes) {
      const rect = sec.getBoundingClientRect();
      // Active ONLY while the sticky narrative stage is actually locked in the viewport
      // (prevents next chapter's hint pill from leaking into the bottom edge early!)
      const active = rect.top <= navH + 20 && rect.bottom >= vh - 28;
      sec.classList.toggle("mob-stage-active", active);
    }
  };
  const scheduleStageSync = () => {
    if (!stageRaf) stageRaf = requestAnimationFrame(updateStickyStageActive);
  };
  window.addEventListener("scroll", scheduleStageSync, { passive: true });
  window.addEventListener("resize", scheduleStageSync, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", scheduleStageSync, { passive: true });
  }
  updateStickyStageActive();

  document.querySelectorAll("[data-hscroll-hint]").forEach((el) => {
    const isTable = el.getAttribute("data-hscroll-hint") === "table";
    let host;
    if (isTable && el.parentElement) {
      host = el.parentElement;
      host.classList.add("hscroll-host", "hscroll-host-table");
    } else {
      const shell = document.createElement("div");
      shell.className = "hscroll-host";
      if (el.parentNode) {
        el.parentNode.insertBefore(shell, el);
        shell.appendChild(el);
      }
      host = shell;
    }

    const badge = document.createElement("div");
    badge.className = isTable ? "hscroll-cue hscroll-cue-table mono" : "hscroll-cue mono";
    badge.setAttribute("aria-hidden", "true");
    const labelSpan = document.createElement("span");
    labelSpan.textContent = t(isTable ? "mob.tableMore" : "mob.hscrollMore");
    badge.appendChild(labelSpan);
    host.appendChild(badge);

    const update = () => {
      const overflow = el.scrollWidth - el.clientWidth;
      const hasMore = overflow > 10 && el.scrollLeft + el.clientWidth < el.scrollWidth - 8;
      const hasPrev = overflow > 10 && el.scrollLeft > 10;
      host.classList.toggle("can-scroll-right", hasMore);
      host.classList.toggle("can-scroll-left", hasPrev);
    };

    el.addEventListener("scroll", update, { passive: true });
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(update);
      ro.observe(el);
    }
    if (typeof MutationObserver !== "undefined") {
      const mo = new MutationObserver(() => requestAnimationFrame(update));
      mo.observe(el, { childList: true, subtree: true });
    }
    hscrollUpdaters.push({ update, labelSpan, key: isTable ? "mob.tableMore" : "mob.hscrollMore" });
    requestAnimationFrame(update);
  });

  document.querySelectorAll("[data-vscroll-hint]").forEach((el) => {
    const cue = document.createElement("div");
    cue.className = "vscroll-cue mono";
    cue.setAttribute("aria-hidden", "true");
    const pill = document.createElement("span");
    pill.className = "vscroll-cue-pill";
    pill.textContent = t("mob.cardDetailCue");
    cue.appendChild(pill);
    el.appendChild(cue);

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const overflow = el.scrollHeight - el.clientHeight;
      const hasMore = overflow > 14 && el.scrollTop + el.clientHeight < el.scrollHeight - 12;
      cue.classList.toggle("is-visible", hasMore);
      el.classList.toggle("has-vscroll-more", hasMore);
    };
    const scheduleUpdate = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };

    el.addEventListener("scroll", scheduleUpdate, { passive: true });
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(scheduleUpdate);
      ro.observe(el);
    }
    if (typeof MutationObserver !== "undefined") {
      const mo = new MutationObserver(scheduleUpdate);
      mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });
    }
    vscrollUpdaters.push({ update: scheduleUpdate, pill });
    scheduleUpdate();
  });

  const refreshAll = () => {
    syncViewportHeight();
    updateStickyStageActive();
    for (const item of hscrollUpdaters) item.update();
    for (const item of vscrollUpdaters) item.update();
  };

  window.addEventListener("resize", refreshAll, { passive: true });
  onLanguageChange(() => {
    for (const item of hscrollUpdaters) {
      item.labelSpan.textContent = t(item.key);
    }
    for (const item of vscrollUpdaters) {
      item.pill.textContent = t("mob.cardDetailCue");
    }
    requestAnimationFrame(refreshAll);
  });
  setTimeout(refreshAll, 500);
  setTimeout(refreshAll, 1600);
}
