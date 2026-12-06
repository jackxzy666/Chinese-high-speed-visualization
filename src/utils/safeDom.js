/**
 * Security-hardened DOM rendering helpers (zero third-party dependencies).
 * Eliminates raw string interpolation into innerHTML for untrusted or external inputs,
 * with progressive enhancement for the native Sanitizer API (Element.prototype.setHTML).
 */

const HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

/**
 * Safely render markdown-style **bold** emphasis into a DOM element using
 * pure DOM nodes (Text + <b>) — zero HTML parsing, zero XSS surface.
 */
export function renderSafeBold(container, text) {
  if (!container) return;
  container.textContent = "";
  const raw = String(text ?? "");
  const pattern = /\*\*(.+?)\*\*/g;
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(raw.slice(lastIndex, match.index)));
    }
    const bold = document.createElement("b");
    bold.textContent = match[1];
    container.appendChild(bold);
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < raw.length) {
    container.appendChild(document.createTextNode(raw.slice(lastIndex)));
  }
}

/**
 * Progressive Sanitizer API helper for structured static/controlled markup.
 * Uses native Element.prototype.setHTML() when available (Chrome 146+ / Firefox 148+),
 * otherwise falls back to escaping to literal text to prevent unsafe HTML injection.
 */
export function safeSetHtml(el, html, elements = ["p", "b", "strong", "em", "span", "br"], attributes = ["class"]) {
  if (!el) return;
  const str = String(html ?? "");
  if (typeof Element !== "undefined" && "setHTML" in Element.prototype) {
    el.setHTML(str, { sanitizer: { elements, attributes } });
  } else {
    el.textContent = str;
  }
}
