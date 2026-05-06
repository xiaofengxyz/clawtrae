(() => {
  const items = Array.from(document.querySelectorAll("*")).map((el, i) => {
    const r = el.getBoundingClientRect();
    return {
      i,
      tag: el.tagName,
      cls: String(el.className || "").slice(0, 120),
      text: String(el.innerText || el.textContent || "").slice(0, 80),
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
    };
  }).filter((x) => x.scrollHeight > x.clientHeight + 50)
    .sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight))
    .slice(0, 40);
  return JSON.stringify(items);
})()
