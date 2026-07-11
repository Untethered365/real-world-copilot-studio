/* ============================================================
   directline.js
   Thin wrapper around the official Bot Framework DirectLine SDK
   (botframework-directlinejs, loaded as a UMD global → window.DirectLine).

   Responsibilities:
     - Exchange the backend-minted short-lived token for a live
       DirectLine connection (SDK handles WebSocket + reconnect).
     - Re-emit connection status and inbound activities as DOM-style
       events so the rest of the app stays SDK-agnostic.
     - Expose the Activity protocol send helpers:
         sendText(text)         → message activity (plain text)
         sendValue(value)       → message activity carrying a `value`
                                  (Adaptive Card Action.Submit payloads)
         sendEvent(name, value) → event activity (UI → bot back-channel)

   Events dispatched on this object (addEventListener):
     "status"    detail: { status, label }   connection lifecycle
     "connected" detail: { }                 first time we go Online
     "activity"  detail: <DirectLine activity> every inbound activity
   ============================================================ */

class DirectLineClient extends EventTarget {
  constructor({ tokenUrl, userId = "web-user", userName = "Guest" }) {
    super();
    this.tokenUrl = tokenUrl;
    this.userId = userId;
    this.userName = userName;
    this.dl = null;
    this._wasOnline = false;

    // The SDK exposes a ConnectionStatus enum; keep a label map for the UI.
    const { ConnectionStatus } = window.DirectLine || {};
    this._statusLabels = {
      [ConnectionStatus?.Uninitialized]: "Connecting…",
      [ConnectionStatus?.Connecting]: "Connecting…",
      [ConnectionStatus?.Online]: "Connected",
      [ConnectionStatus?.ExpiredToken]: "Session expired",
      [ConnectionStatus?.FailedToConnect]: "Disconnected",
      [ConnectionStatus?.Ended]: "Ended"
    };
    this._Online = ConnectionStatus?.Online;
  }

  async connect() {
    if (!window.DirectLine || !window.DirectLine.DirectLine) {
      throw new Error("DirectLine SDK not loaded");
    }

    // Step 1: get a short-lived DirectLine token from the backend. The
    // long-lived bot secret never reaches the browser.
    const tokenResp = await fetch(this.tokenUrl, { method: "POST" });
    if (!tokenResp.ok) throw new Error(`Token fetch failed: ${tokenResp.status}`);
    const { token } = await tokenResp.json();
    if (!token) throw new Error("Token endpoint returned no token");

    // Step 2: hand the token to the SDK. It manages the WebSocket stream,
    // watermarks, retries and token refresh for us.
    const { DirectLine } = window.DirectLine;
    this.dl = new DirectLine({ token });

    // Step 3: surface connection status.
    this.dl.connectionStatus$.subscribe((status) => {
      const label = this._statusLabels[status] || "…";
      this.dispatchEvent(new CustomEvent("status", { detail: { status, label } }));
      if (status === this._Online && !this._wasOnline) {
        this._wasOnline = true;
        this.dispatchEvent(new CustomEvent("connected", { detail: {} }));
      }
    });

    // Step 4: stream inbound activities. Skip the echoes of what we sent.
    this.dl.activity$.subscribe((activity) => {
      if (activity?.from?.id === this.userId) return;
      this.dispatchEvent(new CustomEvent("activity", { detail: activity }));
    });
  }

  /** Post a plain-text message activity. */
  sendText(text) {
    return this._post({
      type: "message",
      from: { id: this.userId, name: this.userName },
      text
    });
  }

  /**
   * Post a message activity carrying a structured `value` — used by
   * Adaptive Card Action.Submit. `text` is a fallback the bot may log.
   */
  sendValue(value) {
    return this._post({
      type: "message",
      from: { id: this.userId, name: this.userName },
      text: value?.action || "",
      value
    });
  }

  /**
   * Post an event activity (UI → bot back-channel). Lets the website tell
   * the agent about UI-side actions (card clicked, date picked, etc.) without
   * it showing up as a chat message.
   */
  sendEvent(name, value = {}) {
    return this._post({
      type: "event",
      name,
      from: { id: this.userId, name: this.userName },
      value
    });
  }

  /** Internal: postActivity returns an Observable; adapt it to a Promise. */
  _post(activity) {
    return new Promise((resolve, reject) => {
      if (!this.dl) return reject(new Error("Not connected"));
      this.dl.postActivity(activity).subscribe(
        (id) => resolve(id),
        (err) => reject(err instanceof Error ? err : new Error(String(err)))
      );
    });
  }

  disconnect() {
    if (this.dl && typeof this.dl.end === "function") this.dl.end();
  }
}

window.DirectLineClient = DirectLineClient;
