/* ============================================================
   dataverse-client.js
   Browser-side client for the /api/dataverse/* proxy functions.
   Pure data fetching — no UI. The functions shape Dataverse rows
   into friendly camelCase objects, so this stays thin.
   ============================================================ */

class DataverseClient {
  constructor({ baseUrl = "/api/dataverse" } = {}) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  /**
   * List activities from the catalog. Optional filters:
   *   { tag, danger, search, top }
   * tag/danger are the numeric choice values (tot_activitytag / tot_dangerlevel).
   */
  async listActivities(filters = {}) {
    const qs = new URLSearchParams();
    if (filters.tag) qs.set("tag", filters.tag);
    if (filters.danger) qs.set("danger", filters.danger);
    if (filters.search) qs.set("search", filters.search);
    if (filters.top) qs.set("top", String(filters.top));
    const suffix = qs.toString() ? `?${qs}` : "";
    const data = await this._call(`/activities${suffix}`);
    return data.activities || [];
  }

  /** Fetch a single booking by its reference, with activity + customer expanded. */
  async getBooking(reference) {
    if (!reference) throw new Error("Booking reference required");
    return await this._call(`/booking/${encodeURIComponent(reference)}`);
  }

  async _call(path, options = {}) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    try {
      const resp = await fetch(`${this.baseUrl}${path}`, {
        method: options.method || "GET",
        headers: { Accept: "application/json", ...(options.headers || {}) },
        body: options.body,
        signal: controller.signal
      });
      if (!resp.ok) {
        const body = await resp.text().catch(() => "");
        let parsed = null;
        try { parsed = JSON.parse(body); } catch {}
        throw new DataverseError(parsed?.error || `HTTP ${resp.status}`, resp.status, parsed);
      }
      return await resp.json();
    } catch (err) {
      if (err.name === "AbortError") throw new DataverseError("Request timed out", 0);
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

class DataverseError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = "DataverseError";
    this.status = status;
    this.body = body;
  }
}

window.DataverseClient = DataverseClient;
window.DataverseError = DataverseError;
