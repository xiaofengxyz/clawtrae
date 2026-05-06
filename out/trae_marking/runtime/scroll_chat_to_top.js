(() => {
  const el = document.querySelector(".chat-content-container");
  if (!el) return JSON.stringify({ ok: false, reason: "chat-content-container not found" });
  const before = el.scrollTop;
  el.scrollTop = 0;
  return JSON.stringify({ ok: true, before, after: el.scrollTop });
})()
