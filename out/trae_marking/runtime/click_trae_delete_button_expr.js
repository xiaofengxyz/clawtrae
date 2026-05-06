(() => {
  const buttons = Array.from(document.querySelectorAll("button"));
  const deleteButton = buttons.find((button) => (button.innerText || button.textContent || "").trim() === "删除");
  if (!deleteButton) return { ok: false, reason: "delete button not found" };
  const rect = deleteButton.getBoundingClientRect();
  deleteButton.scrollIntoView({ block: "center", inline: "center" });
  deleteButton.click();
  return {
    ok: true,
    text: (deleteButton.innerText || deleteButton.textContent || "").trim(),
    before: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
  };
})()
