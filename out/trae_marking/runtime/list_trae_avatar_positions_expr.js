(() => {
  function textOf(el) {
    return [
      el.getAttribute("aria-label"),
      el.getAttribute("title"),
      el.textContent,
    ].filter(Boolean).join(" ").replace(/\s+/g, " ").trim().slice(0, 120);
  }

  return Array.from(document.querySelectorAll("[class*='avatar'],[class*='Avatar'],svg,img"))
    .map((el) => {
      const r = el.getBoundingClientRect();
      const parent = el.closest("section,article,[class*='chat-turn'],[class*='message']") || el.parentElement;
      return {
        tag: el.tagName ? el.tagName.toLowerCase() : "",
        className: String(el.className || "").slice(0, 120),
        text: textOf(el),
        rect: {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
        },
        parentClass: parent ? String(parent.className || "").slice(0, 120) : "",
        parentText: parent ? String(parent.textContent || "").replace(/\s+/g, " ").trim().slice(0, 160) : "",
      };
    })
    .filter((item) => item.rect.width >= 8 && item.rect.height >= 8)
    .sort((a, b) => a.rect.top - b.rect.top)
    .slice(-40);
})()
