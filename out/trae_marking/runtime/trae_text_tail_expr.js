(() => {
  const text = document.body.innerText || "";
  return {
    hasHighRisk: text.includes("高风险命令"),
    hasConfirm: text.includes("是否仍要"),
    hasAllowlist: text.includes("白名单"),
    hasRun: text.includes("运行"),
    tail: text.slice(-3500),
  };
})()
