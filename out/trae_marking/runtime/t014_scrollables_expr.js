(function () {
  return Array.from(document.querySelectorAll("*"))
    .map(function (el, i) {
      var r = el.getBoundingClientRect();
      return {
        i: i,
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || "").slice(0, 140),
        id: el.id || "",
        rect: { left: r.left, top: r.top, width: r.width, height: r.height },
        scrollTop: el.scrollTop,
        clientHeight: el.clientHeight,
        scrollHeight: el.scrollHeight,
        text: (el.innerText || el.textContent || "").replace(/\s+/g, " ").slice(0, 240)
      };
    })
    .filter(function (x) {
      return x.scrollHeight > x.clientHeight + 80 &&
        x.rect.width > 100 &&
        x.rect.height > 100 &&
        x.rect.left >= 390 &&
        x.rect.left < 880;
    })
    .slice(-40);
})()
