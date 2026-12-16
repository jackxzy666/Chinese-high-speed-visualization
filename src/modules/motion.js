import { fmtNum } from "../data/loader.js?v=20261216f";
import { onLanguageChange, t } from "../utils/i18n.js?v=20261216f";

import { activeChapterAt, chapterSections, motionPreference, remapReadingOffset, storyFrame } from "./scrollEngine.js?v=20261216f";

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
  let reducedMotion = motionPreference().matches;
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
  const sections = chapterSections();
  const heroScrollCue = document.getElementById("heroScrollCue");
  const chapterMenuBtn = document.getElementById("btnChapterMenu");
  const chapterMenuPopover = document.getElementById("chapterMenuPopover");
  const wayfinder = document.getElementById("floatingWayfinder");
  const wfLabel = document.getElementById("wfCurrentLabel");
  const wfPrev = document.getElementById("btnWfPrev");
  const wfNext = document.getElementById("btnWfNext");
  const wfTop = document.getElementById("btnWfTop");

  // Wayfinder stops mirror the section eyebrows (00 序章 … 12 台账) and follow the active UI language
  const WAYFINDER_STOPS = sections.map((section) => section.dataset.sec);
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
  let currentActiveId = "";
  const allLinks = [...navLinks, ...chapterLinks, ...popoverLinks];

  function jumpToSectionId(id) {
    const el = document.getElementById(id);
    if (!el) return;
    window.dispatchEvent(new CustomEvent("crh:chapter-jump", { detail: { sectionId: id } }));
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
    const top = Math.max(0, el.offsetTop - (id === "hero" ? 0 : navH));
    window.scrollTo({ top, behavior: reducedMotion ? "instant" : "smooth" });
  }

  function stepWayfinder(dir) {
    const idx = Math.max(0, WAYFINDER_STOPS.indexOf(currentActiveId));
    const nextIdx = Math.max(0, Math.min(WAYFINDER_STOPS.length - 1, idx + dir));
    jumpToSectionId(WAYFINDER_STOPS[nextIdx]);
  }

  function setChapterMenuOpen(open, restoreFocus = false) {
    if (!chapterMenuBtn || !chapterMenuPopover) return;
    chapterMenuPopover.hidden = !open;
    chapterMenuBtn.setAttribute("aria-expanded", String(open));
    if (open) {
      window.dispatchEvent(new CustomEvent("crh:open-panel", { detail: "chapters" }));
      const current = popoverLinks.find((link) => link.dataset.sec === currentActiveId) || popoverLinks[0];
      if (current) {
        current.focus({ preventScroll: true });
        chapterMenuPopover.scrollTop = current.offsetTop - (chapterMenuPopover.clientHeight - current.offsetHeight) / 2;
      }
    } else if (restoreFocus) {
      chapterMenuBtn.focus({ preventScroll: true });
    }
  }

  if (chapterMenuBtn && chapterMenuPopover) {
    chapterMenuBtn.addEventListener("click", () => setChapterMenuOpen(chapterMenuPopover.hidden));
    chapterMenuPopover.addEventListener("click", (event) => {
      if (event.target.closest("a, button")) setChapterMenuOpen(false, true);
    });
    chapterMenuPopover.addEventListener("keydown", (event) => {
      const index = popoverLinks.indexOf(event.target);
      if (index < 0 || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const last = popoverLinks.length - 1;
      const to = { Home: 0, End: last, ArrowUp: Math.max(0, index - 1), ArrowDown: Math.min(last, index + 1) }[event.key];
      if (to == null) return;
      event.preventDefault();
      popoverLinks[to].focus({ preventScroll: true });
      const link = popoverLinks[to];
      const top = link.offsetTop - chapterMenuPopover.scrollTop;
      if (top < 6) chapterMenuPopover.scrollTop += top - 6;
      else if (top + link.offsetHeight > chapterMenuPopover.clientHeight - 6) {
        chapterMenuPopover.scrollTop += top + link.offsetHeight - chapterMenuPopover.clientHeight + 6;
      }
    });
    const closeOutside = (event) => {
      if (!chapterMenuPopover.hidden && !chapterMenuPopover.contains(event.target) && !chapterMenuBtn.contains(event.target)) {
        setChapterMenuOpen(false);
      }
    };
    document.addEventListener("click", closeOutside);
    document.addEventListener("focusin", closeOutside);
    window.addEventListener("crh:open-panel", (event) => {
      if (event.detail !== "chapters") setChapterMenuOpen(false);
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
      e.preventDefault();
      setChapterMenuOpen(false, true);
      return;
    }
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing ||
        e.target?.isContentEditable || document.querySelector("dialog[open], .inspector-drawer.open, #chapterMenuPopover:not([hidden])")) return;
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
  const parallaxNodes = [...document.querySelectorAll("[data-parallax]")];
  const wide = window.matchMedia("(min-width: 1121px)");
  const bridge = document.getElementById("bridge");
  const stages = new Map(sections.map((section) => [section, section.querySelector(
    ".hero-sticky, .train-sticky, .command-stage, .zy-sticky, .lc-sticky, .fr-sticky"
  )]));
  const epochTrack = document.querySelector(".epoch-hscroll-track");
  const storedFrames = new WeakMap();
  let reading = null;

  // Read the viewport before measuring a rotated story. Pinch-zoom changes
  // the visual viewport only and must not shorten the document underneath it.
  function syncViewportHeight() {
    if (Math.abs((window.visualViewport?.scale || 1) - 1) > 0.01) return;
    const height = Math.round(window.visualViewport?.height || window.innerHeight);
    if (height >= 240) document.documentElement.style.setProperty("--app-vh", `${height}px`);
  }
  syncViewportHeight();
  window.addEventListener("resize", syncViewportHeight, { passive: true });
  window.addEventListener("orientationchange", () => setTimeout(syncViewportHeight, 120), { passive: true });
  window.visualViewport?.addEventListener("resize", () => {
    syncViewportHeight();
    scheduleScrollFrame();
  }, { passive: true });

  function stageSpan(section) {
    const stage = stages.get(section);
    return stage ? Math.max(0, section.offsetHeight - stage.offsetHeight) : 0;
  }
  function rememberReading(activeId, atEnd) {
    let section = document.getElementById(activeId);
    if (activeId === "train" && bridge && bridge.getBoundingClientRect().top <= innerHeight * 0.36) section = bridge;
    if (!section) return;
    const nav = section.id === "hero" ? 0 : topbar?.offsetHeight || 0;
    reading = {
      section, offset: nav - section.getBoundingClientRect().top, span: stageSpan(section),
      width: innerWidth, height: innerHeight, atEnd,
      travel: Math.max(0, section.offsetHeight - innerHeight + nav),
    };
  }
  function restoreReading(rotated = false) {
    if (!reading) return;
    const { section, offset, span } = reading;
    // Keep subpixel progress on a round trip to a much shorter screen.
    const saved = storedFrames.get(section);
    const exact = rotated && span > 1 && Math.abs(saved * span - offset) <= 1 ? saved * span : offset;
    if (span > 1) storedFrames.set(section, Math.max(0, Math.min(1, exact / span)));
    const frame = storyFrame(section) ?? storedFrames.get(section);
    const nav = section.id === "hero" ? 0 : topbar?.offsetHeight || 0;
    const fluid = rotated && (!stages.get(section) || reducedMotion);
    const before = fluid ? reading.travel : span;
    const after = fluid ? Math.max(0, section.offsetHeight - innerHeight + nav) : stageSpan(section);
    const position = remapReadingOffset(exact, before, after, fluid ? 0 : frame);
    const top = reading.atEnd ? document.documentElement.scrollHeight
      : window.scrollY + section.getBoundingClientRect().top - nav + position;
    window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
  }
  function clearParallax() {
    for (const el of parallaxNodes) el.style.removeProperty("transform");
  }
  wide.addEventListener?.("change", clearParallax);
  motionPreference().addEventListener?.("change", ({ matches: reduced }) => {
    reducedMotion = reduced;
    clearParallax();
    if (supportsScrollTimeline) progressBar?.style.removeProperty("transform");
    if (reduced) {
      epochTrack?.style.removeProperty("--epoch-progress");
      epochTrack?.style.removeProperty("transform");
      bridgeBeam?.style.removeProperty("transform");
    }
    restoreReading();
    window.dispatchEvent(new CustomEvent("crh:motion-change", {
      detail: {
        reduced,
        section: reading?.section,
        frame: reading?.span > 1 ? storedFrames.get(reading.section) : null,
      },
    }));
    scheduleScrollFrame();
  });

  let ticking = false;
  function onScrollFrame() {
    // During a phone turn the old chart width can briefly scale the page
    // below 1×. Wait until the actual visual viewport replaces that layout.
    if (reading && reading.width !== innerWidth && window.visualViewport?.scale < 0.99) {
      ticking = false;
      return;
    }
    const rotated = reading && reading.width !== innerWidth
      && (innerWidth > innerHeight) !== (reading.width > reading.height);
    if (rotated) {
      syncViewportHeight();
      restoreReading(true);
    }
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
    const activeId = activeChapterAt(sections, vh);
    if (motionPreference().matches === reducedMotion) rememberReading(activeId, sy >= maxScroll - 1);
    if (activeId !== currentActiveId) {
      currentActiveId = activeId;
      window.dispatchEvent(new CustomEvent("crh:section-change", { detail: { sectionId: activeId } }));
      for (const link of allLinks) {
        const active = link.dataset.sec === activeId;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      }
      if (wfLabel) wfLabel.textContent = wayfinderLabel(activeId);
      if (wfPrev) wfPrev.disabled = activeId === WAYFINDER_STOPS[0];
      if (wfNext) wfNext.disabled = activeId === WAYFINDER_STOPS.at(-1);
    }
    if (wayfinder) {
      const hide = sy < vh * 0.62;
      if (wayfinder.hidden !== hide) wayfinder.hidden = hide;
      const yields = !hide && wayfinderCollides();
      wayfinder.classList.toggle("wf-yield", yields);
      if (wayfinder.inert !== yields) wayfinder.inert = yields;
    }

    // Multi-layer vertical parallax
    if (wide.matches && !reducedMotion) {
      for (const el of parallaxNodes) {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < -120 || rect.top > vh + 120) continue;
        const speed = Number(el.dataset.parallax || 0);
        const centerOffset = rect.top + rect.height * 0.5 - vh * 0.5;
        const shift = Math.max(-44, Math.min(44, centerOffset * speed));
        el.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
      }
    }

    // Mirror the CSS route fill and bridge beam in older WebViews.
    if (!reducedMotion && !supportsViewTimeline) {
      if (epochTrack) {
        const rect = epochTrack.parentElement.getBoundingClientRect();
        if (innerWidth <= 960) epochTrack.style.removeProperty("transform");
        if (rect.bottom >= 0 && rect.top <= vh) {
          const p = Math.max(0, Math.min(1, (vh - rect.top) / (vh + rect.height)));
          epochTrack.style.setProperty("--epoch-progress", Math.min(1, p / 0.48).toFixed(4));
          if (innerWidth > 960) {
            const glide = Math.max(0, 1 - p / 0.42) - Math.max(0, (p - 0.60) / 0.40);
            epochTrack.style.transform = `translate3d(${(22 * glide).toFixed(1)}px, 0, 0)`;
          }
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

  function scheduleScrollFrame() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(onScrollFrame);
  }
  window.addEventListener("scroll", scheduleScrollFrame, { passive: true });
  window.addEventListener("crh:vision-dock", scheduleScrollFrame);
  // Lazy panels, changing tab content and the floating dock can move without
  // a scroll event. Check collisions again when their layout settles.
  if (typeof ResizeObserver !== "undefined") {
    const layout = new ResizeObserver(scheduleScrollFrame);
    for (const el of [...sections, ...wfAvoidNodes, wayfinder]) if (el) layout.observe(el);
  }
  document.addEventListener("transitionend", (e) => {
    if (e.target === wayfinder || e.target.matches?.("[data-wf-avoid], .rv, .rv-curtain")) scheduleScrollFrame();
  });
  if ("onscrollend" in window) {
    window.addEventListener("scrollend", () => onScrollFrame(), { passive: true });
  }
  onScrollFrame();
  window.addEventListener("resize", onScrollFrame, { passive: true });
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

  // Gate sticky-section mobile zone hints strictly to their active pinned narrative range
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
    host.appendChild(badge);

    const update = () => {
      const overflow = el.scrollWidth - el.clientWidth;
      const hasMore = overflow > 10 && el.scrollLeft + el.clientWidth < el.scrollWidth - 8;
      const hasPrev = overflow > 10 && el.scrollLeft > 10;
      host.classList.toggle("can-scroll-right", hasMore);
      host.classList.toggle("can-scroll-left", hasPrev);
    };

    // Only move the horizontal rail. scrollIntoView can dislodge a sticky chapter.
    const reveal = (target) => {
      if (!target || isTable || el.scrollWidth <= el.clientWidth) return;
      const rail = el.getBoundingClientRect();
      const box = target.getBoundingClientRect();
      const gap = 20;
      if (box.right > rail.right - gap) el.scrollLeft += box.right - rail.right + gap;
      else if (box.left < rail.left + gap) el.scrollLeft += box.left - rail.left - gap;
    };
    el.addEventListener("focusin", (event) => reveal(event.target));
    el.addEventListener("click", (event) => reveal(event.target.closest("button,a")));
    el.addEventListener("scroll", update, { passive: true });
    const revealSelection = () => {
      if (!isTable) reveal(el.querySelector('button.active, [aria-selected="true"]'));
      update();
    };
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(revealSelection);
      ro.observe(el);
    }
    if (typeof MutationObserver !== "undefined") {
      let raf = 0;
      const mo = new MutationObserver(() => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          revealSelection();
        });
      });
      mo.observe(el, { childList: true, subtree: true, attributes: !isTable, ...(!isTable && { attributeFilter: ["class", "aria-selected"] }) });
    }
    hscrollUpdaters.push({ update, revealSelection });
    requestAnimationFrame(update);
  });

  document.querySelectorAll("[data-vscroll-hint]").forEach((el) => {
    // A fade is painted on the scroll container itself. It takes no layout
    // space and survives content replacement (wheel destinations, train lists).
    let rafId = 0;
    const update = () => {
      rafId = 0;
      const overflow = el.scrollHeight - el.clientHeight;
      const hasMore = overflow > 12 && el.scrollTop < overflow - 10;
      el.classList.toggle("has-vscroll-more", hasMore);
    };
    const scheduleUpdate = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };
    el.addEventListener("scroll", scheduleUpdate, { passive: true });
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(scheduleUpdate);
      ro.observe(el);
      for (const child of el.children) ro.observe(child);
    }
    if (typeof MutationObserver !== "undefined") {
      const mo = new MutationObserver((records) => {
        if (records.some((record) => record.type === "childList" || record.target !== el)) scheduleUpdate();
      });
      mo.observe(el, { childList: true, attributes: true, attributeFilter: ["class", "hidden"], subtree: true });
    }
    vscrollUpdaters.push({ update: scheduleUpdate });
    scheduleUpdate();
  });

  const refreshAll = () => {
    updateStickyStageActive();
    for (const item of hscrollUpdaters) item.update();
    for (const item of vscrollUpdaters) item.update();
  };

  window.addEventListener("resize", refreshAll, { passive: true });
  onLanguageChange(() => {
    requestAnimationFrame(() => {
      for (const item of hscrollUpdaters) item.revealSelection();
      refreshAll();
    });
  });
  setTimeout(refreshAll, 500);
  setTimeout(refreshAll, 1600);
}
