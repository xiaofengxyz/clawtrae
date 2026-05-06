(() => {
  const nodes = Array.from(document.querySelectorAll("button, [role='button'], a, .icd-btn"));
  return nodes.map((el, i) => {
    const r = el.getBoundingClientRect();
    return {
      i,
      tag: el.tagName,
      cls: String(el.className || ""),
      text: String(el.innerText || el.textContent || "").trim().slice(0, 120),
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
    };
  }).filter((item) => /运行|跳过|白名单|确认|继续/.test(item.text));
})()
