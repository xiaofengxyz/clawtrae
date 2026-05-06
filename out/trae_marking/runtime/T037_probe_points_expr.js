(() => {
  return [
    [416, 171],
    [425, 180],
    [434, 189],
    [405, 180],
    [445, 180],
  ].map(([x, y]) => {
    const element = document.elementFromPoint(x, y);
    return {
      x,
      y,
      tag: element ? element.tagName : "",
      className: element ? String(element.className || "").slice(0, 120) : "",
      text: element
        ? String(
            element.textContent ||
              element.getAttribute("title") ||
              element.getAttribute("aria-label") ||
              ""
          )
            .trim()
            .slice(0, 120)
        : "",
    };
  });
})()
