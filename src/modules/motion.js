import { fmtNum } from "../data/loader.js";

const GLYPHS = "01/X#·—+:=<>";

/**
 * Aerospace telemetry scramble-decode / typewriter effect.
 */
export function scrambleText(el, targetText, duration = 640) {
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
 * Initialize scroll reveals, scramble triggers, parallax choreography, scroll-spy, and spotlight hover.
 */
export function initMotionSystem() {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.documentElement.classList.add("js-ready");

  // 1. Staggered reveal + automatic scramble & count-up trigger
  const revealEls = [...document.querySelectorAll(".rv")];
  const revealObs = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const target = entry.target;
        target.classList.add("in");
        target.querySelectorAll("[data-scramble]").forEach((s) => {
          if (!s.dataset.scrambled) {
            s.dataset.scrambled = "1";
            scrambleText(s, s.dataset.scramble, 680);
          }
        });
        target.querySelectorAll("[data-count]").forEach((c) => animateCount(c));
        revealObs.unobserve(target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
  );

  revealEls.forEach((el) => revealObs.observe(el));

  // Trigger top hero monument scramble immediately on load
  document.querySelectorAll("#hero [data-scramble]").forEach((s) => {
    s.dataset.scrambled = "1";
    scrambleText(s, s.dataset.scramble, 780);
  });

  // 2. Scroll-spy, progress hairline & subtle hardware parallax
  const topbar = document.getElementById("topbar");
  const progressBar = document.getElementById("scrollProgressBar");
  const navLinks = [...document.querySelectorAll("#mainNav a")];
  const sections = [...document.querySelectorAll("section[data-sec]")];
  const parallaxNodes = reducedMotion
    ? []
    : [...document.querySelectorAll("[data-parallax]")];

  let ticking = false;
  function onScrollFrame() {
    const sy = window.scrollY || window.pageYOffset;
    const vh = window.innerHeight;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);

    if (topbar) topbar.classList.toggle("scrolled", sy > 24);
    if (progressBar) {
      progressBar.style.width = `${Math.min(100, (sy / maxScroll) * 100)}%`;
    }

    // Active navigation highlight
    let activeId = "";
    const threshold = vh * 0.36;
    for (const sec of sections) {
      if (sec.getBoundingClientRect().top <= threshold) {
        activeId = sec.dataset.sec;
      }
    }
    for (const link of navLinks) {
      link.classList.toggle("active", link.dataset.sec === activeId);
    }

    // Parallax offsets (only when desktop & element near viewport)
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
  onScrollFrame();

  // 3. Pointer-tracked spotlight hover sheen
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
