(() => {
  const nodes = Array.from(document.querySelectorAll('button, div, span'));
  return nodes
    .map((el) => {
      const text = (el.innerText || el.textContent || '').trim();
      const rect = el.getBoundingClientRect();
      return {
        text,
        className: String(el.className || ''),
        rect: {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        },
      };
    })
    .filter((entry) => entry.text.includes('删除') || entry.text.includes('保留'))
    .slice(0, 80);
})()
