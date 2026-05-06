(() => {
  const hits = [];
  for (const el of document.querySelectorAll("div,span,p,button")) {
    const r = el.getBoundingClientRect();
    const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
    if (text.includes("SOLO Coder") || text.includes("任务完成") || text.includes("补齐并发")) {
      hits.push({
        tag: el.tagName,
        cls: String(el.className).slice(0, 120),
        text: text.slice(0, 240),
        rect: {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
          x: r.left + r.width / 2,
          y: r.top + r.height / 2
        }
      });
    }
  }
  const scrollables = Array.from(document.querySelectorAll("*"))
    .map((el, i) => {
      const r = el.getBoundingClientRect();
      return {
        i,
        tag: el.tagName,
        cls: String(el.className).slice(0, 120),
        text: (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 120),
        st: el.scrollTop,
        sh: el.scrollHeight,
        ch: el.clientHeight,
        rect: { left: r.left, top: r.top, width: r.width, height: r.height }
      };
    })
    .filter((item) => item.sh > item.ch + 50 && item.rect.width > 200 && item.rect.height > 100);
  return {
    title: document.title,
    width: window.innerWidth,
    height: window.innerHeight,
    hits: hits.slice(-80),
    scrollables: scrollables.slice(-40)
  };
})()
