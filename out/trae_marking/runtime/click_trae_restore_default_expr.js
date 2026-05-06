(() => {
  const buttons = Array.from(document.querySelectorAll("button,[role=button]"));
  const visibleRestoreButtons = buttons.filter((button) => {
    const text = (button.innerText || button.textContent || button.getAttribute("aria-label") || "").trim();
    const rect = button.getBoundingClientRect();
    return text.includes("恢复默认") && rect.width > 0 && rect.height > 0;
  });
  const restoreButton = visibleRestoreButtons[visibleRestoreButtons.length - 1];
  if (!restoreButton) return { ok: false, reason: "restore default button not found" };
  const rect = restoreButton.getBoundingClientRect();
  restoreButton.scrollIntoView({ block: "center", inline: "center" });
  restoreButton.click();
  return {
    ok: true,
    text: (restoreButton.innerText || restoreButton.textContent || restoreButton.getAttribute("aria-label") || "").trim(),
    before: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
  };
})()
