(() => {
  const text = document.body.innerText || "";
  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const taskLines = lines
    .filter((line) => /进行中|任务完成|待办|已完成|手动中断/.test(line))
    .slice(0, 30);
  const confirmations = lines
    .filter((line) => /保留|接受|确认|当前任务|取消/.test(line))
    .slice(0, 30);
  return {
    title: document.title,
    taskLines,
    confirmations,
    tailPreview: lines.slice(-80).join(" | ").slice(0, 2400),
  };
})()
