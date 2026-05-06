(() => {
  const nodes = Array.from(document.querySelectorAll("button, [role='button'], a, .icd-btn, .action-label"));
  return nodes.map((el, i) => {
    const r = el.getBoundingClientRect();
    return {
      i,
      tag: el.tagName,
      cls: String(el.className || ""),
      text: String(el.innerText || el.textContent || "").trim().slice(0, 160),
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
      visible: r.width > 0 && r.height > 0 && r.bottom >= 0 && r.top <= window.innerHeight,
    };
  }).filter((item) => item.visible && item.text);
})()
