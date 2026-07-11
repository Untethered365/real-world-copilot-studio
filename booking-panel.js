/* ============================================================
   booking-panel.js
   Renders a single booking (by reference) fetched from Dataverse,
   with the activity and customer expanded. Opened when the agent
   sends an "agent:booking" event, or manually via the topbar toggle.
   ============================================================ */

class BookingPanel {
  constructor(contentId, panelId, dataverse, panelSwitcher) {
    this.el = document.getElementById(contentId);
    this.panelId = panelId;
    this.dataverse = dataverse;
    this.panelSwitcher = panelSwitcher;
    this.lastReference = null;
  }

  async show(reference) {
    if (!this.el || !reference) return;
    this.lastReference = reference;
    this.panelSwitcher?.notifyAvailable("booking");
    this.panelSwitcher?.show("booking");
    this._renderLoading();
    try {
      const booking = await this.dataverse.getBooking(reference);
      this._render(booking);
    } catch (err) {
      this._renderError(err);
    }
  }

  reopen() {
    if (this.lastReference) this.show(this.lastReference);
  }

  _renderLoading() {
    this.el.innerHTML = `
      <div class="bp-loading">
        <div class="bp-spinner"></div>
        <div class="bp-loading-text">Loading booking…</div>
      </div>`;
  }

  _renderError(err) {
    const msg = err.status === 404
      ? "No booking matches that reference."
      : (err.message || "Unknown error");
    this.el.innerHTML = `
      <div class="bp-error">
        <div class="bp-error-title">Couldn't load booking</div>
        <div class="bp-error-message">${escapeHtml(msg)}</div>
      </div>`;
  }

  _render(b) {
    const cust = b.customer || {};
    const statusClass = ({
      confirmed: "", pending: "is-pending", canceled: "is-cancelled", cancelled: "is-cancelled"
    })[String(b.status || "").toLowerCase()] ?? "";
    const initials = (cust.fullName || "?")
      .split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
    const priceLabel = b.priceText || (b.price != null ? `€${Math.round(b.price).toLocaleString()}` : "");

    this.el.innerHTML = `
      <div class="bp">
        <div class="bp-header">
          <span class="bp-status-badge ${statusClass}">${escapeHtml(b.status || "—")}</span>
          <span class="bp-code">${escapeHtml(b.reference || "")}</span>
          ${priceLabel ? `<span class="bp-total">${escapeHtml(priceLabel)}</span>
          <span class="bp-total-label">total</span>` : ""}
        </div>

        <div class="bp-section">
          <div class="bp-section-title">Activity</div>
          <div class="bp-activity-name">${escapeHtml(b.activityName || "—")}</div>
        </div>

        <div class="bp-section">
          <div class="bp-section-title">Booked by</div>
          <div class="bp-guest">
            <span class="bp-avatar">${escapeHtml(initials)}</span>
            <div class="bp-guest-info">
              <div class="bp-guest-name">${escapeHtml(cust.fullName || "—")}</div>
              <div class="bp-guest-meta">${escapeHtml([cust.email, cust.phone].filter(Boolean).join(" · "))}</div>
            </div>
          </div>
        </div>

        ${b.customerNotes ? `
        <div class="bp-section">
          <div class="bp-section-title">Customer notes</div>
          <div class="bp-requests">${escapeHtml(b.customerNotes)}</div>
        </div>` : ""}

        ${b.medicalQuestionnaire ? `
        <div class="bp-section">
          <div class="bp-section-title">Medical questionnaire</div>
          <div class="bp-requests">${escapeHtml(b.medicalQuestionnaire)}</div>
        </div>` : ""}

        ${b.agentReasoning ? `
        <div class="bp-section">
          <div class="bp-section-title">Agent reasoning</div>
          <div class="bp-requests">${escapeHtml(b.agentReasoning)}</div>
        </div>` : ""}

        ${b.approverNotes ? `
        <div class="bp-section">
          <div class="bp-section-title">Approver notes</div>
          <div class="bp-requests">${escapeHtml(b.approverNotes)}</div>
        </div>` : ""}
      </div>`;
  }
}

window.BookingPanel = BookingPanel;
