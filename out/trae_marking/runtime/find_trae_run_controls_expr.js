(() => {
  const matches = [];
  for (const el of document.querySelectorAll("*")) {
    const text = (el.innerText || el.textContent || "").trim();
    if (!text || !/(运行|跳过|白名单|高风险命令|是否仍要)/.test(text)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    matches.push({
      tag: el.tagName.toLowerCase(),
      className: String(el.className || ""),
      text: text.slice(0, 120),
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    });
  }
  return matches.slice(-80);
})()
