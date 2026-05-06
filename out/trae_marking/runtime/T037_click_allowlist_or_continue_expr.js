(() => {
  const button =
    document.querySelector("button.file-op-actions-btn-allowlist") ||
    document.querySelector("button.file-op-actions-btn-run");
  if (!button) {
    return { ok: false, reason: "button not found" };
  }
  const rect = button.getBoundingClientRect();
  button.click();
  return {
    ok: true,
    text: (button.innerText || button.textContent || "").trim(),
    rect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height },
  };
})()
