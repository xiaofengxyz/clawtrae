(() => {
  return Array.from(document.querySelectorAll("button,[role=button]"))
    .map((el, i) => {
      const rect = el.getBoundingClientRect();
      const text = (el.innerText || el.textContent || el.getAttribute("aria-label") || "").trim();
      return {
        i,
        text,
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      };
    })
    .filter((item) => item.text)
    .slice(-60);
})()
