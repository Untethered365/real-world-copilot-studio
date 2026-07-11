/* ============================================================
   launcher.js
   Floating bottom-right button that opens/closes the assistant
   window. Toggles `assistant-open` on <body>, which drives the
   show/hide animation of the chat window and panel dock (CSS).
   ============================================================ */

(() => {
  const launcher = document.getElementById("launcher");
  const input = document.getElementById("composeInput");
  if (!launcher) return;

  function setOpen(open) {
    document.body.classList.toggle("assistant-open", open);
    launcher.classList.toggle("open", open);
    launcher.setAttribute("aria-expanded", String(open));
    launcher.setAttribute(
      "aria-label",
      open ? "Close Trek or Treat Outdoors booking agent" : "Open Trek or Treat Outdoors booking agent"
    );
    if (open && input) {
      setTimeout(() => input.focus(), 360);
    }
  }

  launcher.addEventListener("click", () => {
    setOpen(!document.body.classList.contains("assistant-open"));
  });

  // Any landing-page CTA with .js-open-chat opens the assistant.
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest(".js-open-chat");
    if (trigger) {
      e.preventDefault();
      setOpen(true);
    }
  });

  // Let other modules open the window when the agent surfaces a panel.
  window.openAssistant = () => {
    if (!document.body.classList.contains("assistant-open")) setOpen(true);
  };

  // Esc closes the window.
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("assistant-open")) {
      setOpen(false);
    }
  });

  // Landing nav: frosted background once the user scrolls off the hero.
  const nav = document.getElementById("siteNav");
  if (nav) {
    const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }
})();
