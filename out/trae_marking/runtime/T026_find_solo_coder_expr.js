(() => {
  function rectOf(el) {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function visible(el) {
    const r = el.getBoundingClientRect();
    const s = window.getComputedStyle(el);
    return r.width > 0 && r.height > 0 && r.bottom >= 0 && r.top <= window.innerHeight && s.display !== "none" && s.visibility !== "hidden";
  }
  return Array.from(document.querySelectorAll("*"))
    .map((el) => {
      const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
      return { el, text };
    })
    .filter(({ el, text }) => text.includes("SOLO Coder") && visible(el))
    .map(({ el, text }) => ({
      tag: el.tagName.toLowerCase(),
      cls: String(el.className || "").slice(0, 160),
      id: el.id || "",
      text: text.slice(0, 220),
      rect: rectOf(el),
    }))
    .sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left)
    .slice(0, 80);
})()
