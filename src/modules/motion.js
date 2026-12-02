import { fmtNum } from "../data/loader.js?v=20261202b";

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
  const sections = [...document.querySelectorAll("section[data-sec]")];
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
    for (const link of navLinks) {
      link.classList.toggle("active", link.dataset.sec === activeId);
    }
    for (const link of chapterLinks) {
      link.classList.toggle("active", link.dataset.sec === activeId);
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
}
