(() => {
  const el = document.querySelector('.chat-content-container');
  if (!el) return { ok: false, reason: 'chat-content-container not found' };
  const before = el.scrollTop;
  el.scrollTop = Math.max(0, before - 1250);
  return { ok: true, before, after: el.scrollTop };
})()
