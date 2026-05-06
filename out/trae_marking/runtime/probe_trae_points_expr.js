(() => {
  const points = [];
  const xs = [380, 390, 400, 410, 420, 430, 440, 450, 460];
  const ys = [40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300, 320, 340, 360, 380, 400, 420, 440, 460, 480, 500, 520, 540, 560, 580, 600, 620, 640, 660, 680, 700, 720];
  for (const y of ys) {
    const row = [];
    for (const x of xs) {
      const el = document.elementFromPoint(x, y);
      const rect = el && el.getBoundingClientRect ? el.getBoundingClientRect() : {};
      row.push({
        x,
        y,
        tag: el && el.tagName ? el.tagName.toLowerCase() : "",
        cls: String(el && el.className ? el.className : "").slice(0, 80),
        text: String(
          (el && el.getAttribute && (el.getAttribute("aria-label") || el.getAttribute("title"))) ||
          (el && el.textContent) ||
          ""
        ).replace(/\s+/g, " ").trim().slice(0, 80),
        rect: {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        },
      });
    }
    points.push(row);
  }
  return points;
})()
