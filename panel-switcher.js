/* ============================================================
   panel-switcher.js
   Manages which side panel is visible. Opening one hides the
   others. Toggle buttons in the topbar are revealed (via
   notifyAvailable) once a panel has data to show.

   Each panel entry: { key, panelId, toggleId, onReopen? }
   ============================================================ */

class PanelSwitcher {
  constructor(panels) {
    this.panels = panels;
    this.layout = document.getElementById("layout");
    this.active = null;
    this.available = new Set();

    for (const p of panels) {
      const toggle = document.getElementById(p.toggleId);
      if (toggle) {
        toggle.addEventListener("click", () => {
          if (this.active === p.key) {
            this.hide();
          } else {
            this.show(p.key);
            if (typeof p.onReopen === "function") p.onReopen();
          }
        });
      }
      const closeBtn = document.getElementById(p.closeId);
      if (closeBtn) closeBtn.addEventListener("click", () => this.hide());
    }
  }

  show(key) {
    const panel = this.panels.find(p => p.key === key);
    if (!panel) return;

    // Panels only render while the floating window is open.
    if (typeof window.openAssistant === "function") window.openAssistant();

    for (const p of this.panels) {
      document.getElementById(p.panelId)?.classList.remove("visible");
      document.getElementById(p.toggleId)?.classList.remove("active");
    }

    document.getElementById(panel.panelId)?.classList.add("visible");
    document.getElementById(panel.toggleId)?.classList.add("active");
    this.layout?.classList.add("panel-open");
    this.active = key;
  }

  hide() {
    for (const p of this.panels) {
      document.getElementById(p.panelId)?.classList.remove("visible");
      document.getElementById(p.toggleId)?.classList.remove("active");
    }
    this.layout?.classList.remove("panel-open");
    this.active = null;
  }

  /** Reveal a panel's topbar toggle once it has data ready to show. */
  notifyAvailable(key) {
    this.available.add(key);
    const panel = this.panels.find(p => p.key === key);
    if (!panel) return;
    document.getElementById(panel.toggleId)?.classList.remove("hidden");
  }
}

window.PanelSwitcher = PanelSwitcher;
