/* ============================================================
   activity-map.js
   Leaflet map of activity locations. Fed a list of activities
   (each with lat/lon) via setActivities(). Popups carry a "Book"
   button that asks the agent to start a booking for that activity.
   ============================================================ */

class ActivityMap {
  constructor(mapElementId, panelId, panelSwitcher) {
    this.mapElementId = mapElementId;
    this.panelId = panelId;
    this.panelSwitcher = panelSwitcher;
    this.map = null;
    this.markers = [];
    this.activities = [];
  }

  _ensureMap() {
    if (this.map) return;
    this.map = L.map(this.mapElementId, { zoomControl: true, attributionControl: true })
      .setView([46.5, 8.0], 5);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: "&copy; OpenStreetMap contributors"
    }).addTo(this.map);
  }

  setActivities(activities) {
    this.activities = (activities || []).filter(a => a.lat != null && a.lon != null);
    if (!this.activities.length) return;

    this.panelSwitcher?.notifyAvailable("map");
    this._ensureMap();

    // Clear old markers.
    for (const m of this.markers) m.remove();
    this.markers = [];

    const bounds = [];
    for (const a of this.activities) {
      const marker = L.marker([a.lat, a.lon]).addTo(this.map);
      marker.bindPopup(this._popupHtml(a));
      marker.on("popupopen", (e) => this._wirePopup(e.popup, a));
      this.markers.push(marker);
      bounds.push([a.lat, a.lon]);
    }
    if (bounds.length === 1) {
      this.map.setView(bounds[0], 11);
    } else if (bounds.length > 1) {
      this.map.fitBounds(bounds, { padding: [40, 40] });
    }

    // Leaflet needs a nudge once its container becomes visible.
    setTimeout(() => this.map && this.map.invalidateSize(), 60);
  }

  focus(reference) {
    const idx = this.activities.findIndex(a => a.id === reference || a.name === reference);
    if (idx >= 0 && this.markers[idx]) {
      this.panelSwitcher?.show("map");
      const a = this.activities[idx];
      this.map.setView([a.lat, a.lon], 12);
      this.markers[idx].openPopup();
    }
  }

  refreshSize() {
    if (this.map) setTimeout(() => this.map.invalidateSize(), 60);
  }

  _popupHtml(a) {
    const priceLabel = a.priceText || (a.price != null ? `€${Math.round(a.price)}` : "");
    const price = priceLabel
      ? `<div class="map-popup-price">
           <span class="map-popup-price-value">${escapeHtml(priceLabel)}</span>
           <span class="map-popup-price-unit"> / person</span>
         </div>`
      : "";
    const rows = [];
    if (a.tag) rows.push(this._row("Type", a.tag));
    if (a.difficulty) rows.push(this._row("Danger", a.difficulty));
    if (a.instructor) rows.push(this._row("Instructor", a.instructor));
    if (a.location) rows.push(this._row("Location", a.location));

    return `
      <div class="map-popup">
        <div class="map-popup-name">${escapeHtml(a.name || "Activity")}</div>
        ${a.location ? `<div class="map-popup-meta">${escapeHtml(a.location)}</div>` : ""}
        <div class="map-popup-details">${rows.join("")}</div>
        ${price}
        <button class="map-popup-book" data-book="${escapeAttr(a.name || "")}">Ask to book</button>
      </div>`;
  }

  _row(label, value) {
    return `<div class="map-popup-row">
      <span class="map-popup-label">${escapeHtml(label)}</span>
      <span class="map-popup-value">${escapeHtml(String(value))}</span>
    </div>`;
  }

  _wirePopup(popup, a) {
    const el = popup.getElement();
    const btn = el && el.querySelector(".map-popup-book");
    if (!btn) return;
    btn.addEventListener("click", () => {
      // Tell the agent (chat + back-channel event) the user wants this activity.
      window.dispatchEvent(new CustomEvent("app:book-activity", { detail: { activity: a } }));
    }, { once: true });
  }
}

// Small local escapers (kept here so the map has no external deps).
function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeAttr(s) {
  return escapeHtml(s).replace(/"/g, "&quot;");
}

window.ActivityMap = ActivityMap;
