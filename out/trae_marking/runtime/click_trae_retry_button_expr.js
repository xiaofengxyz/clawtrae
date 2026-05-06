(() => {
  const buttons = Array.from(document.querySelectorAll("button,[role=button]"));
  const visibleRetryButtons = buttons.filter((button) => {
    const text = (button.innerText || button.textContent || button.getAttribute("aria-label") || "").trim();
    const rect = button.getBoundingClientRect();
    return text.includes("重试") && rect.width > 0 && rect.height > 0;
  });
  const retryButton = visibleRetryButtons[visibleRetryButtons.length - 1];
  if (!retryButton) return { ok: false, reason: "retry button not found" };
  const rect = retryButton.getBoundingClientRect();
  retryButton.scrollIntoView({ block: "center", inline: "center" });
  retryButton.click();
  return {
    ok: true,
    text: (retryButton.innerText || retryButton.textContent || retryButton.getAttribute("aria-label") || "").trim(),
    before: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
  };
})()
