(() => {
  return Array.from(document.querySelectorAll(".agent-avatar-container,.icd-avatar-img"))
    .map((el) => {
      const r = el.getBoundingClientRect();
      const parent = el.closest("section,article,[class*='chat-turn'],[class*='message']") || el.parentElement;
      return {
        className: String(el.className || ""),
        rect: {
          left: r.left,
          top: r.top,
          width: r.width,
          height: r.height,
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
        },
        parentClass: parent ? String(parent.className || "") : "",
        parentText: parent ? String(parent.textContent || "").replace(/\s+/g, " ").trim().slice(0, 180) : "",
      };
    });
})()
