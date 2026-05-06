(() => {
  function visible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      Number(style.opacity) !== 0 &&
      rect.width > 1 &&
      rect.height > 1 &&
      rect.bottom >= 0 &&
      rect.right >= 0 &&
      rect.top <= window.innerHeight &&
      rect.left <= window.innerWidth
    );
  }

  return Array.from(document.querySelectorAll("button,[role='button'],div,span"))
    .filter(visible)
    .map((el) => {
      const rect = el.getBoundingClientRect();
      const text = [
        el.getAttribute("aria-label"),
        el.getAttribute("title"),
        el.innerText,
        el.textContent,
      ].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
      return {
        tag: el.tagName,
        role: el.getAttribute("role"),
        text: text.slice(0, 180),
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      };
    })
    .filter((item) =>
      item.text.includes("保留") ||
      item.text.includes("撤销") ||
      item.text.includes("接受变更") ||
      item.text.includes("Alt+Y") ||
      item.text.includes("Ctrl+Enter")
    )
    .sort((a, b) => a.top - b.top || a.left - b.left)
    .slice(0, 80);
})()
