(() => {
  const els = Array.from(document.querySelectorAll(".ai-agent-task-section-plan-items-wrapper.has-mask"));
  return els.map((el, i) => {
    const before = el.scrollTop;
    el.scrollTop = el.scrollHeight;
    const r = el.getBoundingClientRect();
    return {
      i,
      before,
      after: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
    };
  });
})()
