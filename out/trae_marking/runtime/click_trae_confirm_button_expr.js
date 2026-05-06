(() => {
  const buttons = Array.from(document.querySelectorAll("button"));
  const confirmButton = buttons.find((button) => (button.innerText || button.textContent || "").trim() === "确认");
  if (!confirmButton) return { ok: false, reason: "confirm button not found" };
  const rect = confirmButton.getBoundingClientRect();
  confirmButton.scrollIntoView({ block: "center", inline: "center" });
  confirmButton.click();
  return {
    ok: true,
    text: (confirmButton.innerText || confirmButton.textContent || "").trim(),
    before: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
  };
})()
