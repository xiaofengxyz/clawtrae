(() => {
  const el = document.querySelector(".chat-content-container");
  if (!el) return { ok: false, reason: "chat-content-container not found" };
  const before = el.scrollTop;
  el.scrollTop = Math.min(el.scrollHeight, before + 240);
  return { ok: true, before, after: el.scrollTop, scrollHeight: el.scrollHeight };
})()
