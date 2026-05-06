(() => {
  const candidates = Array.from(document.querySelectorAll("button,[role='button'],.icd-button,.icd-btn,span,div"))
    .filter((el) => {
      const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return text === "删除" && rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    })
    .map((el) => {
      const target = el.closest("button,[role='button'],.icd-button,.icd-btn") || el;
      const rect = target.getBoundingClientRect();
      return { el, target, rect, area: rect.width * rect.height };
    })
    .sort((a, b) => b.rect.top - a.rect.top || b.rect.left - a.rect.left);

  const found = candidates[0];
  if (!found) {
    return { ok: false, count: 0 };
  }

  const x = found.rect.left + found.rect.width / 2;
  const y = found.rect.top + found.rect.height / 2;
  const common = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, view: window };
  found.target.dispatchEvent(new MouseEvent("mousedown", { ...common, buttons: 1, detail: 1 }));
  found.target.dispatchEvent(new MouseEvent("mouseup", { ...common, buttons: 0, detail: 1 }));
  found.target.dispatchEvent(new MouseEvent("click", { ...common, buttons: 0, detail: 1 }));
  if (typeof found.target.click === "function") {
    found.target.click();
  }

  return {
    ok: true,
    count: candidates.length,
    tag: found.target.tagName,
    text: (found.target.innerText || found.target.textContent || "").replace(/\s+/g, " ").trim(),
    rect: { left: found.rect.left, top: found.rect.top, width: found.rect.width, height: found.rect.height },
  };
})()
