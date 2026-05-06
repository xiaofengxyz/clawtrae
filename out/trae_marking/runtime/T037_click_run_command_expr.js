(() => {
  const button = document.querySelector("button.icd-run-command-card-v2-actions-btn-run");
  if (!button) {
    return { ok: false, reason: "run button not found" };
  }
  const rect = button.getBoundingClientRect();
  button.click();
  return {
    ok: true,
    text: (button.innerText || button.textContent || "").trim(),
    rect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height },
  };
})()
