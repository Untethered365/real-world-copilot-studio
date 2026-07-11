/* ============================================================
   activities-panel.js
   Renders the activities catalog fetched from Dataverse. Each card
   has a "Book" button that asks the agent to start a booking.
   ============================================================ */

class ActivitiesPanel {
  constructor(contentId, panelId, dataverse, panelSwitcher) {
    this.el = document.getElementById(contentId);
    this.panelId = panelId;
    this.dataverse = dataverse;
    this.panelSwitcher = panelSwitcher;
    this.loaded = false;
    this.activities = [];
  }

  /** Load once (idempotent). Returns the activity list for sharing with the map. */
  async load(filters = {}) {
    if (!this.el) return [];
    this._renderLoading();
    try {
      this.activities = await this.dataverse.listActivities({ top: 50, ...filters });
      this.loaded = true;
      this._render();
      this.panelSwitcher?.notifyAvailable("activities");
      return this.activities;
    } catch (err) {
      this._renderError(err);
      return [];
    }
  }

  _renderLoading() {
    this.el.innerHTML = `
      <div class="ap-loading">
        <div class="ap-spinner"></div>
        <div class="ap-loading-text">Loading activities…</div>
      </div>`;
  }

  _renderError(err) {
    this.el.innerHTML = `
      <div class="ap-error">
        <div class="ap-error-title">Couldn't load activities</div>
        <div class="ap-error-message">${escapeHtml(err.message || "Unknown error")}</div>
      </div>`;
  }

  _render() {
    if (!this.activities.length) {
      this.el.innerHTML = `
        <div class="ap"><div class="ap-head"><h3>Activities</h3>
        <p>No activities found.</p></div></div>`;
      return;
    }

    const cards = this.activities.map(a => this._card(a)).join("");
    this.el.innerHTML = `
      <div class="ap">
        <div class="ap-head">
          <h3>Activities</h3>
          <p>${this.activities.length} experiences available to book.</p>
        </div>
        ${cards}
      </div>`;

    this.el.querySelectorAll("[data-book]").forEach(btn => {
      btn.addEventListener("click", () => {
        const name = btn.getAttribute("data-book");
        const activity = this.activities.find(a => a.name === name);
        window.dispatchEvent(new CustomEvent("app:book-activity", { detail: { activity } }));
      });
    });
  }

  _card(a) {
    const tags = [];
    if (a.tag) tags.push(a.tag);
    if (a.difficulty) tags.push(a.difficulty);
    const meta = [];
    if (a.location) meta.push(a.location);
    if (a.instructor) meta.push(`with ${a.instructor}`);
    const priceLabel = a.priceText || (a.price != null ? `€${Math.round(a.price)}` : "");

    return `
      <div class="ap-card">
        ${a.imageUrl ? `<div class="ap-card-img" style="background-image:url('${escapeAttr(a.imageUrl)}')"></div>` : ""}
        <div class="ap-card-body">
          <div class="ap-card-row">
            <h4 class="ap-card-name">${escapeHtml(a.name || "Activity")}</h4>
            ${priceLabel ? `<span class="ap-card-price">${escapeHtml(priceLabel)}/pp</span>` : ""}
          </div>
          <p class="ap-card-meta">${escapeHtml(meta.join(" · "))}</p>
          ${a.description ? `<p class="ap-card-meta">${escapeHtml(a.description)}</p>` : ""}
          ${tags.length ? `<div class="ap-card-tags">${tags.map(t => `<span class="ap-card-tag">${escapeHtml(t)}</span>`).join("")}</div>` : ""}
          <button class="ap-card-book" data-book="${escapeAttr(a.name || "")}">Ask to book</button>
        </div>
      </div>`;
  }
}

window.ActivitiesPanel = ActivitiesPanel;
