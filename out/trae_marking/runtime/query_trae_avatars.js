(() => {
  const selectors = [
    ".icd-avatar",
    ".icd-avatar-img",
    ".agent-avatar-container",
    ".icd-avatar-name",
    "[class*='avatar']",
  ].join(",");
  return JSON.stringify(Array.from(document.querySelectorAll(selectors)).map((el, i) => {
    const r = el.getBoundingClientRect();
    return {
      i,
      tag: el.tagName,
      cls: String(el.className || ""),
      text: String(el.innerText || el.textContent || "").slice(0, 120),
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
    };
  }));
})()
