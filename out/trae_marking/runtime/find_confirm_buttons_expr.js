(() => {
  return Array.from(document.querySelectorAll('button, div, span'))
    .map((el) => {
      const rect = el.getBoundingClientRect();
      return {
        text: (el.innerText || el.textContent || '').trim(),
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
    .filter((entry) => entry.text === '确认' || entry.text === '取消' || entry.text.includes('确认删除'))
    .slice(-40);
})()
