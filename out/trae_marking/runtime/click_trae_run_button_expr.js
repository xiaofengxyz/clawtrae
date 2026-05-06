(() => {
  const buttons = Array.from(document.querySelectorAll("button"));
  const runButton = buttons.find((button) => (button.innerText || button.textContent || "").trim() === "运行");
  if (!runButton) return { ok: false, reason: "run button not found" };
  const rect = runButton.getBoundingClientRect();
  runButton.scrollIntoView({ block: "center", inline: "center" });
  runButton.click();
  return {
    ok: true,
    text: (runButton.innerText || runButton.textContent || "").trim(),
    before: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
  };
})()
