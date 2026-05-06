(() => {
  const buttons = Array.from(document.querySelectorAll('button'));
  const run = buttons.find((button) => {
    const rect = button.getBoundingClientRect();
    const text = (button.innerText || button.textContent || '').trim();
    return text === '运行' && rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.left >= 0;
  });
  if (!run) return { ok: false, reason: 'visible run button not found' };
  const rect = run.getBoundingClientRect();
  run.click();
  return {
    ok: true,
    text: (run.innerText || run.textContent || '').trim(),
    rect: { x: rect.left, y: rect.top, w: rect.width, h: rect.height }
  };
})()
