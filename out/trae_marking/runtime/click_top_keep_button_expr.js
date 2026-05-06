(() => {
  function textFor(el) {
    return [
      el.innerText,
      el.textContent,
      el.getAttribute("aria-label"),
      el.getAttribute("title"),
    ].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  }

  const target = Array.from(document.querySelectorAll("a[role='button'],button,[role='button']"))
    .map((el) => ({ el, rect: el.getBoundingClientRect(), text: textFor(el) }))
    .filter(({ rect, text }) =>
      text.includes("保留") &&
      rect.left > 1000 &&
      rect.top > 80 &&
      rect.top < 160
    )
    .sort((a, b) => a.rect.left - b.rect.left)[0];

  if (!target) return { ok: false, reason: "no_top_keep_button" };

  const x = target.rect.left + target.rect.width / 2;
  const y = target.rect.top + target.rect.height / 2;
  const eventInit = {
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: x,
    clientY: y,
    button: 0,
    view: window,
  };

  target.el.dispatchEvent(new PointerEvent("pointerdown", { ...eventInit, buttons: 1, pointerId: 1, pointerType: "mouse" }));
  target.el.dispatchEvent(new MouseEvent("mousedown", { ...eventInit, buttons: 1 }));
  target.el.dispatchEvent(new PointerEvent("pointerup", { ...eventInit, buttons: 0, pointerId: 1, pointerType: "mouse" }));
  target.el.dispatchEvent(new MouseEvent("mouseup", { ...eventInit, buttons: 0 }));
  target.el.dispatchEvent(new MouseEvent("click", { ...eventInit, buttons: 0 }));

  return {
    ok: true,
    text: target.text,
    rect: {
      left: target.rect.left,
      top: target.rect.top,
      width: target.rect.width,
      height: target.rect.height,
    },
    x,
    y,
  };
})()
