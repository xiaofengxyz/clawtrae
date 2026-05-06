(() => {
  function visible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return style.display !== "none" &&
      style.visibility !== "hidden" &&
      rect.width > 0 &&
      rect.height > 0 &&
      rect.top >= 0 &&
      rect.bottom <= innerHeight + 200;
  }

  function click(el) {
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const eventInit = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, view: window };
    el.dispatchEvent(new MouseEvent("mousedown", { ...eventInit, buttons: 1 }));
    el.dispatchEvent(new MouseEvent("mouseup", { ...eventInit, buttons: 0 }));
    el.dispatchEvent(new MouseEvent("click", { ...eventInit, buttons: 0 }));
    return { x, y, text: (el.innerText || el.textContent || "").trim().slice(0, 120) };
  }

  const nodes = Array.from(document.querySelectorAll("div,span,p,label")).filter(visible);
  const option = nodes.find((el) => (el.innerText || el.textContent || "").includes("需要从头实现库存异常列表"));
  if (!option) return { ok: false, reason: "option not found" };

  const row = option.closest("[role='radio'],label") || option.parentElement || option;
  const clicked = click(row);
  const button = Array.from(document.querySelectorAll("button,div,span"))
    .filter(visible)
    .find((el) => (el.innerText || el.textContent || "").trim() === "下一个");
  const clickedNext = button ? click(button.closest("button") || button) : null;
  return { ok: true, clicked, clickedNext };
})()
