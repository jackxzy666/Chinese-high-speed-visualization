import { DARK_AXIS_LABEL, DARK_TOOLTIP, THEME } from "../data/loader.js?v=20261216f";

// Use the plot width, including on rotation. Divide the whole time span into
// equal steps so that the first and last year always remain visible.
export function yearLabels(chart, count, margins, boundaryGap = true) {
  const span = count - 1;
  return {
    ...DARK_AXIS_LABEL,
    color: THEME.sub,
    interval: (i) => {
      const width = Math.max(1, chart.getWidth() - margins);
      const slots = boundaryGap ? count : span;
      let step = Math.ceil((38 * slots) / width);
      while (step < span && span % step) step++;
      return i === span || i % step === 0;
    },
  };
}

export function chartMotion(duration = 520) {
  return {
    animation: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    animationDuration: duration,
    animationDurationUpdate: 380,
    animationEasing: "cubicOut",
    animationEasingUpdate: "cubicInOut",
  };
}

// Keep tap details in the chart, especially near the outer columns on phones.
export const chartTooltip = {
  ...DARK_TOOLTIP,
  confine: true,
  transitionDuration: 0,
  padding: [8, 10],
  extraCssText: "border-radius:4px;backdrop-filter:blur(10px);",
};

export function bindChartSwitch(group, chart, onChange) {
  const buttons = [...group.querySelectorAll("button")];
  const tabs = group.getAttribute("role") === "tablist";
  const sync = (current) => {
    for (const button of buttons) {
      const on = current === button;
      button.classList.toggle("active", on);
      button.setAttribute(tabs ? "aria-selected" : "aria-pressed", String(on));
      if (tabs) button.tabIndex = on ? 0 : -1;
    }
    if (tabs) chart.setAttribute("aria-labelledby", current.id);
  };
  buttons.forEach((button, i) => {
    if (tabs) button.id ||= `${group.id}-${i}`;
    button.setAttribute("aria-controls", chart.id);
    button.addEventListener("click", () => {
      if (button.classList.contains("active")) return;
      sync(button);
      onChange(button);
    });
    button.addEventListener("keydown", (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const last = buttons.length - 1;
      const target = {
        ArrowLeft: i === 0 ? last : i - 1,
        ArrowRight: i === last ? 0 : i + 1,
        Home: 0,
        End: last,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      buttons[target].focus({ preventScroll: true });
      buttons[target].click();
    });
  });
  sync(group.querySelector(".active") || buttons[0]);
}
