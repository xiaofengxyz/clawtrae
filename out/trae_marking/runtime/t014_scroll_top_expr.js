(function () {
  var el = document.getElementById("mc-agent-content-container");
  if (!el) return { ok: false, reason: "missing container" };
  el.scrollTop = 0;
  return {
    ok: true,
    scrollTop: el.scrollTop,
    clientHeight: el.clientHeight,
    scrollHeight: el.scrollHeight
  };
})()
