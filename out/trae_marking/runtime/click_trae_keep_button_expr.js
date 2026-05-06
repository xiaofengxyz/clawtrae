(() => {
  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return style.display !== "none" &&
      style.visibility !== "hidden" &&
      Number(style.opacity) !== 0 &&
      rect.width > 1 &&
      rect.height > 1 &&
      rect.bottom >= 0 &&
      rect.right >= 0 &&
      rect.top <= window.innerHeight &&
      rect.left <= window.innerWidth;
  }

  const candidates = Array.from(document.querySelectorAll("button,[role='button'],div,span"))
    .filter(isVisible)
    .map((el) => {
      const text = [
        el.getAttribute("aria-label"),
        el.getAttribute("title"),
        el.innerText,
        el.textContent,
      ].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
      const rect = el.getBoundingClientRect();
      return { el, text, rect };
    })
    .filter(({ text, rect }) => text.includes("保留") && rect.left > 350 && rect.top > 40)
    .sort((a, b) => (a.rect.width * a.rect.height) - (b.rect.width * b.rect.height));

  const target = candidates[0];
  if (!target) return { ok: false, reason: "no_keep_button" };

  const x = target.rect.left + target.rect.width / 2;
  const y = target.rect.top + target.rect.height / 2;
  const common = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, view: window };
  target.el.dispatchEvent(new MouseEvent("mousedown", { ...common, buttons: 1 }));
  target.el.dispatchEvent(new MouseEvent("mouseup", { ...common, buttons: 0 }));
  target.el.dispatchEvent(new MouseEvent("click", { ...common, buttons: 0 }));

  return {
    ok: true,
    text: target.text,
    before: {
      left: target.rect.left,
      top: target.rect.top,
      width: target.rect.width,
      height: target.rect.height,
    },
  };
})()
