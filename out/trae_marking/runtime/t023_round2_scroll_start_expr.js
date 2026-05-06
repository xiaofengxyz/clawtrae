(() => {
  const el = document.querySelector(".chat-content-container");
  if (!el) {
    return { ok: false };
  }
  el.scrollTop = 0;
  el.dispatchEvent(new Event("scroll", { bubbles: true }));
  return {
    ok: true,
    scrollTop: el.scrollTop,
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight
  };
})()
