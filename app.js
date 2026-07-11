/* ============================================================
   app.js
   Wires the DirectLine SDK, the side panels and the chat UI.

   Activity protocol in play:
     - message activities       → chat bubbles (markdown) + hotel-style cards
     - Adaptive Card attachments → rendered inline, Action.Submit → sendValue
     - event activities (bot→UI) → routed via UIEventBridge to DOM events
     - event activities (UI→bot) → sendEvent() back-channel when the user
                                   interacts with a card/map/catalog
   ============================================================ */

(() => {
  const cfg = window.AppConfig;
  const chat = document.getElementById("chat");
  const form = document.getElementById("composeForm");
  const input = document.getElementById("composeInput");
  const connStatus = document.getElementById("connectionStatus");

  function setPill(el, text, cls) {
    el.textContent = text;
    el.className = "pill " + (cls || "pill-muted");
  }

  // ---------- chat UI helpers ----------

  function addBubble(role, text) {
    const b = document.createElement("div");
    b.className = `bubble ${role}`;
    if (role === "bot" && window.looksLikeMarkdown(text)) {
      b.classList.add("md");
      b.innerHTML = window.mdToHtml(text);
    } else {
      b.textContent = text;
    }
    chat.appendChild(b);
    chat.scrollTop = chat.scrollHeight;
    return b;
  }

  function addMeta(text) {
    const b = document.createElement("div");
    b.className = "bubble meta";
    b.textContent = text;
    chat.appendChild(b);
    chat.scrollTop = chat.scrollHeight;
    return b;
  }

  function addTyping() {
    const b = document.createElement("div");
    b.className = "bubble bot";
    b.innerHTML = '<span class="typing"><span></span><span></span><span></span></span>';
    chat.appendChild(b);
    chat.scrollTop = chat.scrollHeight;
    return b;
  }

  // ---------- Adaptive Card rendering ----------

  function renderAdaptiveCard(activity) {
    const attachment = activity.attachments?.find(
      a => a.contentType === "application/vnd.microsoft.card.adaptive"
    );
    if (!attachment) return null;
    const card = attachment.content;
    if (!card || card.type !== "AdaptiveCard") return null;

    const wrap = document.createElement("div");
    wrap.className = "bubble bot adaptive";
    if (Array.isArray(card.body)) card.body.forEach(item => renderAdaptiveItem(item, wrap));
    if (Array.isArray(card.actions) && card.actions.length) {
      renderActionSet({ actions: card.actions }, wrap);
    }
    chat.appendChild(wrap);
    chat.scrollTop = chat.scrollHeight;
    return wrap;
  }

  function renderAdaptiveItem(item, parent) {
    if (!item || !item.type) return;
    switch (item.type) {
      case "TextBlock": {
        const p = document.createElement("p");
        p.className = "ac-text";
        if (item.size) p.classList.add("ac-size-" + String(item.size).toLowerCase());
        if (item.weight) p.classList.add("ac-weight-" + String(item.weight).toLowerCase());
        if (item.color) p.classList.add("ac-color-" + String(item.color).toLowerCase());
        p.innerHTML = markdownLite(item.text || "");
        parent.appendChild(p);
        break;
      }
      case "RichTextBlock": {
        const p = document.createElement("p");
        p.className = "ac-text";
        p.innerHTML = markdownLite((item.inlines || []).map(i => i.text || "").join(""));
        parent.appendChild(p);
        break;
      }
      case "Image": {
        if (item.url) {
          const img = document.createElement("img");
          img.src = item.url;
          img.alt = item.altText || "";
          img.style.maxWidth = "100%";
          img.style.borderRadius = "8px";
          parent.appendChild(img);
        }
        break;
      }
      case "ColumnSet": {
        const row = document.createElement("div");
        row.className = "ac-row";
        (item.columns || []).forEach(col => renderAdaptiveItem(col, row));
        parent.appendChild(row);
        break;
      }
      case "Column": {
        const col = document.createElement("div");
        col.className = "ac-col";
        const n = parseFloat(item.width);
        if (!isNaN(n)) col.style.flex = String(n);
        (item.items || []).forEach(child => renderAdaptiveItem(child, col));
        parent.appendChild(col);
        break;
      }
      case "FactSet": {
        const t = document.createElement("div");
        t.className = "ac-factset";
        (item.facts || []).forEach(f => {
          const title = document.createElement("div");
          title.className = "ac-fact-title";
          title.textContent = f.title || "";
          const val = document.createElement("div");
          val.className = "ac-fact-value";
          val.innerHTML = markdownLite(f.value || "");
          t.appendChild(title);
          t.appendChild(val);
        });
        parent.appendChild(t);
        break;
      }
      case "Container": {
        const c = document.createElement("div");
        c.className = "ac-container";
        if (item.style) c.classList.add("ac-" + String(item.style).toLowerCase()); // e.g. ac-emphasis
        (item.items || []).forEach(child => renderAdaptiveItem(child, c));
        parent.appendChild(c);
        break;
      }
      case "ActionSet": {
        renderActionSet(item, parent);
        break;
      }
      default:
        console.debug("Unhandled adaptive item type:", item.type, item);
    }
  }

  function renderActionSet(item, parent) {
    if (!Array.isArray(item.actions) || !item.actions.length) return;
    const row = document.createElement("div");
    row.className = "ac-actions";
    for (const action of item.actions) {
      const btn = document.createElement("button");
      btn.className = "ac-button";
      if (action.style === "positive") btn.classList.add("ac-button-positive");
      if (action.style === "destructive") btn.classList.add("ac-button-destructive");
      btn.textContent = action.title || "Action";
      btn.addEventListener("click", () => handleAdaptiveAction(action, btn));
      row.appendChild(btn);
    }
    parent.appendChild(row);
  }

  function handleAdaptiveAction(action, btn) {
    if (action.type === "Action.OpenUrl") {
      if (action.url) window.open(action.url, "_blank", "noopener,noreferrer");
      return;
    }
    // Action.Submit → send the data payload as a message `value`.
    const data = action.data || {};
    btn.disabled = true;
    btn.textContent = btn.textContent + "…";
    if (data.action) addBubble("user", String(data.action));
    dl.sendValue(data).catch(err => {
      addMeta(`Action failed: ${err.message}`);
      btn.disabled = false;
    });
  }

  function markdownLite(s) {
    const esc = escapeHtml(s);
    const linked = esc.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) =>
      `<a href="${url.replace(/"/g, "&quot;")}" target="_blank" rel="noopener noreferrer" class="ac-link">${label}</a>`);
    return linked
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br>");
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  // ---------- Components ----------

  const uiBridge = new UIEventBridge();
  const dataverse = new DataverseClient();

  const panelSwitcher = new PanelSwitcher([
    { key: "map", panelId: "mapPanel", toggleId: "showMapButton", closeId: "mapClose", onReopen: () => activityMap.refreshSize() },
    { key: "activities", panelId: "activitiesPanel", toggleId: "showActivitiesButton", closeId: "activitiesClose" },
    { key: "booking", panelId: "bookingPanel", toggleId: "showBookingButton", closeId: "bookingClose", onReopen: () => bookingPanel.reopen() }
  ]);

  const activityMap = new ActivityMap("activityMap", "mapPanel", panelSwitcher);
  const activitiesPanel = new ActivitiesPanel("activitiesContent", "activitiesPanel", dataverse, panelSwitcher);
  const bookingPanel = new BookingPanel("bookingContent", "bookingPanel", dataverse, panelSwitcher);

  // ---------- DirectLine (SDK) ----------

  const dl = new DirectLineClient({
    tokenUrl: cfg.directLineTokenUrl,
    userId: cfg.userId,
    userName: cfg.userName
  });

  let pendingTyping = null;

  dl.addEventListener("status", (e) => {
    const { status, label } = e.detail;
    const online = label === "Connected";
    const failed = label === "Disconnected" || label === "Session expired" || label === "Ended";
    setPill(connStatus, label, online ? "pill-ok" : failed ? "pill-err" : "pill-muted");
  });

  dl.addEventListener("connected", () => {
    // Load the activity catalog once we're live, so the map + catalog panels
    // have data and their toggles appear.
    loadCatalog();
  });

  dl.addEventListener("activity", (e) => {
    const act = e.detail;

    // Bot → UI event activities are handled by the bridge and never rendered.
    if (uiBridge.processActivity(act)) return;

    if (act.type !== "message") return;

    if (pendingTyping) { pendingTyping.remove(); pendingTyping = null; }

    const adaptiveRendered = renderAdaptiveCard(act);
    if (!adaptiveRendered) {
      if (act.text) addBubble("bot", act.text);
      else if (act.speak) addBubble("bot", act.speak);
      else if (act.attachments?.length) addMeta("(received a message I couldn't display)");
    }
  });

  function sendToBot(text) {
    if (pendingTyping) pendingTyping.remove();
    pendingTyping = addTyping();
    return dl.sendText(text).catch(err => {
      if (pendingTyping) { pendingTyping.remove(); pendingTyping = null; }
      addMeta(`Couldn't reach the booking agent: ${err.message}`);
    });
  }

  // ---------- Bot → UI events (Activity protocol back-channel) ----------

  // The agent asks the site to show activities (list + on the map).
  window.addEventListener("agent:activities", (e) => {
    const list = e.detail?.activities;
    if (Array.isArray(list) && list.length) {
      activityMap.setActivities(list);
      panelSwitcher.notifyAvailable("map");
    } else {
      // No inline data — fall back to loading the full catalog.
      loadCatalog();
    }
    panelSwitcher.show("map");
  });

  // The agent surfaces a specific booking.
  window.addEventListener("agent:booking", (e) => {
    const ref = e.detail?.reference || e.detail?.bookingReference;
    if (ref) bookingPanel.show(ref);
  });

  window.addEventListener("agent:showMap", () => panelSwitcher.show("map"));
  window.addEventListener("agent:showActivities", () => panelSwitcher.show("activities"));

  // The agent ran an outdoor-activity search: drop the results onto the map and
  // open it automatically. The search index only returns name/tag/danger/
  // instructor/location/Id — NOT coordinates or price — so we enrich each hit
  // from the full catalog (matched by Id) to get lat/lon/price/image.
  window.addEventListener("agent:outdooractivitysearch", async (e) => {
    const hits = normalizeSearchResults(e.detail);
    if (!hits.length) {
      addMeta("The search didn't return any activities.");
      return;
    }

    // The search index still omits lat/lon, so we borrow coordinates from the
    // catalog — but ONLY if the event didn't already provide them. Once the
    // index projects tot_latitude/tot_longitude, the event wins and the catalog
    // isn't fetched at all.
    const needsCatalog = hits.some(h => h.lat == null || h.lon == null);
    if (needsCatalog && !defaultActivities.length) await loadCatalog();
    const byId = needsCatalog
      ? new Map(defaultActivities.map(a => [String(a.id).toLowerCase(), a]))
      : new Map();

    const enriched = hits.map(h => {
      const cat = h.id ? byId.get(String(h.id).toLowerCase()) : null;
      return {
        id: h.id,
        name: h.name || cat?.name,
        tag: h.tag || cat?.tag,
        difficulty: h.difficulty || cat?.difficulty,
        instructor: h.instructor || cat?.instructor,
        location: h.location || cat?.location,
        description: h.description || cat?.description,
        lat: h.lat ?? cat?.lat ?? null,
        lon: h.lon ?? cat?.lon ?? null,
        price: h.price ?? cat?.price ?? null,
        priceText: h.priceText || cat?.priceText || null,
        imageUrl: cat?.imageUrl || h.imageUrl || null,
        infoUrl: h.infoUrl || cat?.infoUrl || null
      };
    });

    const mappable = enriched.filter(a => a.lat != null && a.lon != null);
    if (!mappable.length) {
      addMeta("Found activities, but none had a location to place on the map.");
      return;
    }

    activityMap.setActivities(mappable);
    panelSwitcher.notifyAvailable("map");
    panelSwitcher.show("map");

    const dropped = enriched.length - mappable.length;
    if (dropped) addMeta(`${dropped} result(s) had no location and aren't shown on the map.`);
  });

  // Normalize the Dataverse search payload (from agent:outdooractivitysearch)
  // into the shape ActivityMap expects. Handles: attributes nested under
  // `Attributes` OR flattened onto the row; choice fields as label arrays;
  // string lat/lon; and the money FormattedValue.
  function normalizeSearchResults(payload) {
    let arr = payload;
    if (typeof arr === "string") { try { arr = JSON.parse(arr); } catch { arr = null; } }
    if (arr && !Array.isArray(arr) && Array.isArray(arr.value)) arr = arr.value; // tolerate {value:[...]}
    if (!Array.isArray(arr)) return [];

    return arr.map((r) => {
      const a = r.Attributes || r; // attributes may be nested or top-level
      const id = r.Id || a.tot_outdooractivityid || null;
      const lat = parseFloat(a.tot_latitude);
      const lon = parseFloat(a.tot_longitude);
      const label = (v) => Array.isArray(v) ? v.join(", ") : v;
      return {
        id,
        name: a.tot_name,
        tag: label(a.tot_activitytag),
        difficulty: label(a.tot_dangerlevel),
        description: a.tot_activitydescription,
        location: a.tot_location,
        lat: Number.isFinite(lat) ? lat : null,
        lon: Number.isFinite(lon) ? lon : null,
        price: a.tot_price,
        priceText: a["tot_price@OData.Community.Display.V1.FormattedValue"] || null,
        instructor: a.tot_instructorname || a.tot_instructoridname || null,
        infoUrl: a.tot_informationdocumenturl || null,
        imageUrl: id ? `/api/dataverse/activity-image/${id}` : null
      };
    });
  }

  // Reset the map to its default state: the full activity catalog.
  async function resetMap() {
    if (!defaultActivities.length) await loadCatalog();
    activityMap.setActivities(defaultActivities);
    panelSwitcher.show("map");
  }
  document.getElementById("mapReset")?.addEventListener("click", resetMap);

  // ---------- UI → Bot events (Activity protocol back-channel) ----------

  // User clicked "Ask to book" on a map popup or catalog card. We both show a
  // chat message (so the conversation reads naturally) and fire an event
  // activity so the agent gets the structured context.
  window.addEventListener("app:book-activity", (e) => {
    const a = e.detail?.activity;
    if (!a) return;
    const label = a.name || "this activity";
    addBubble("user", `I'd like to book ${label}.`);
    sendToBot(`I'd like to book ${label}.`);
    dl.sendEvent("user:bookActivity", {
      activityId: a.id || null,
      activityName: a.name || null
    }).catch(() => {});
  });

  // Generic "send this to the bot" hook other modules can use.
  window.addEventListener("app:send", (e) => {
    const text = e.detail?.text?.trim();
    if (!text) return;
    addBubble("user", text);
    sendToBot(text);
  });

  // ---------- Catalog loading ----------

  let catalogLoaded = false;
  let defaultActivities = [];   // the full catalog — the map's "default state"
  async function loadCatalog() {
    if (catalogLoaded) return;
    catalogLoaded = true;
    try {
      const list = await activitiesPanel.load();
      defaultActivities = list || [];
      if (defaultActivities.length) activityMap.setActivities(defaultActivities);
    } catch (err) {
      catalogLoaded = false;
      console.warn("Catalog load failed", err);
    }
  }

  // ---------- Text composer ----------

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    addBubble("user", text);
    sendToBot(text);
  });

  // ---------- Boot ----------

  (async () => {
    try {
      await dl.connect();
    } catch (err) {
      setPill(connStatus, "Disconnected", "pill-err");
      addMeta(`Couldn't connect to the agent: ${err.message}`);
    }
  })();
})();
