/* ============================================================
   ui-event-bridge.js
   Translates DirectLine *event* activities (bot → UI back-channel)
   into DOM CustomEvents that UI components can subscribe to.

   The Copilot Studio agent drives the website by sending event
   activities, e.g.:
       { type: "event", name: "agent:activities", value: { activities: [...] } }
       { type: "event", name: "agent:booking",    value: { reference: "TRK-1042" } }
       { type: "event", name: "agent:showMap",    value: { focus: "..." } }

   Components subscribe via:
       window.addEventListener("agent:activities", e => { ... e.detail ... });
   ============================================================ */

class UIEventBridge {
  constructor() {
    this.seenEventNames = new Set();
  }

  /**
   * Inspect a DirectLine activity. If it's an event activity, dispatch it as a
   * DOM CustomEvent and return true (so the chat renderer skips it). Otherwise
   * return false so it renders as a normal message.
   */
  processActivity(activity) {
    if (activity?.type !== "event") return false;
    if (!activity.name) return true; // unnamed event — swallow silently

    this.seenEventNames.add(activity.name);
    window.dispatchEvent(new CustomEvent(activity.name, {
      detail: activity.value || {},
      bubbles: false,
      cancelable: false
    }));
    console.debug(`[UIEventBridge] Dispatched ${activity.name}`, activity.value);
    return true;
  }
}

window.UIEventBridge = UIEventBridge;
