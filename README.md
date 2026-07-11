# Trek or Treat Outdoors — Real-World Copilot Studio Agent

A hands-on sample that puts a **Microsoft Copilot Studio** agent into a real
website. The browser talks to the agent through the **Bot Framework DirectLine
SDK** using the **Activity protocol** (chat messages, Adaptive Cards, and
bot↔UI events), and the agent's data lives in **Dataverse**, read through secure
backend proxy functions.

It's built as a **no-build static site** + **Azure Static Web Apps managed
functions**, so there's nothing to compile — clone, configure four settings, and
run.

> This repo is a teaching sample. Follow the steps below to plug in **your own**
> Copilot Studio agent and Dataverse environment.

---

## Table of contents

1. [What you'll build](#1-what-youll-build)
2. [Prerequisites](#2-prerequisites)
3. [Get the code](#3-get-the-code)
4. [Set up your Copilot Studio agent (Direct Line)](#4-set-up-your-copilot-studio-agent-direct-line)
5. [Set up Dataverse access (Entra service principal)](#5-set-up-dataverse-access-entra-service-principal)
6. [Configure the app](#6-configure-the-app)
7. [Run it locally](#7-run-it-locally)
8. [Teach your agent to drive the UI (event & card contract)](#8-teach-your-agent-to-drive-the-ui-event--card-contract)
9. [Adapting it to your own data](#9-adapting-it-to-your-own-data)
10. [Troubleshooting](#10-troubleshooting)
11. [Project structure](#11-project-structure)

---

## 1. What you'll build

```
┌────────────────────────── Browser (no build step) ──────────────────────────┐
│  index.html · styles.css                                                     │
│  directline.js  → wraps botframework-directlinejs (activity$ / postActivity) │
│  ui-event-bridge.js → bot event activities  → DOM CustomEvents               │
│  app.js         → chat, Adaptive Cards, agent↔UI events, panel wiring        │
│  activity-map.js · activities-panel.js · booking-panel.js  (Dataverse UI)    │
└───────────────┬───────────────────────────────────┬─────────────────────────┘
                │ /api/directline/token             │ /api/dataverse/*
                ▼                                   ▼
┌──────────── Azure Functions (api/) — secrets stay server-side ───────────────┐
│  directline-token       → mints a short-lived DirectLine token               │
│  dataverse-activities   → lists the activity catalog                         │
│  dataverse-booking      → one booking by reference                           │
│  dataverse-activity-image → streams an activity photo                        │
│  shared/dataverse.js    → Entra service-principal auth + OData helper         │
└───────────────┬───────────────────────────────────┬─────────────────────────┘
                ▼                                   ▼
        DirectLine ↔ Copilot Studio agent      Dataverse Web API
```

The browser **never** sees a long-lived secret. Each function reads its
credentials from local settings and returns only short-lived tokens or
already-shaped data.

Features you'll see running:
- A landing page with a floating chat agent (glassmorphism UI + animations).
- Live chat with your Copilot Studio agent over Direct Line.
- Adaptive Cards rendered inline.
- An **activities catalog** and a **Leaflet map** fed from Dataverse.
- A **map search** that opens automatically when the agent emits a search event.
- A **booking** detail panel looked up by reference.

## 2. Prerequisites

**Accounts / access**
- A **Microsoft Copilot Studio** agent you can edit (trial or licensed).
- A **Power Platform environment with Dataverse** and permission to create an
  application user. *(Only needed for the catalog/map/booking panels. Plain chat
  works without it.)*
- Rights to create an **Entra ID app registration** (or ask an admin to).

**Tools on your machine**
| Tool | Version | Install |
|------|---------|---------|
| Node.js | 18+ | https://nodejs.org |
| Azure Functions Core Tools | v4 | `npm i -g azure-functions-core-tools@4 --unsafe-perm true` |
| Static Web Apps CLI | latest | `npm i -g @azure/static-web-apps-cli` |
| Git | any | https://git-scm.com |

Verify:
```bash
node -v          # v18+
func --version   # 4.x
swa --version    # 2.x
```

## 3. Get the code

```bash
git clone https://github.com/Untethered365/real-world-copilot-studio.git
cd real-world-copilot-studio
```

There are **no npm dependencies to install** — the frontend uses CDN scripts and
the functions use only Node's built-ins.

## 4. Set up your Copilot Studio agent (Direct Line)

1. In **Copilot Studio**, open (or create) your agent and **Publish** it at least
   once.
2. Open **Settings → Security → Web channel security** *(in some tenants this is
   under **Channels → Direct Line**)*.
3. Copy one of the **Secret keys**. This is your `DIRECTLINE_SECRET`.
   - It's a long opaque string, **not** a URL.
   - Keep it private — it stays in your local settings file and is exchanged for
     short-lived tokens by the `directline-token` function.

> **Why a secret and not the token endpoint?** The `directline-token` function
> does the token exchange server-side so the long-lived secret never reaches the
> browser. The browser only ever receives a short-lived token.

## 5. Set up Dataverse access (Entra service principal)

*(Skip this section if you only want plain chat and no Dataverse panels.)*

The backend authenticates to Dataverse as an **application user** using an Entra
app registration (client-credentials flow).

1. **Create an app registration** — Entra admin center → *App registrations* →
   *New registration*. Note the **Application (client) ID** and **Directory
   (tenant) ID**.
2. **Add a client secret** — the app registration → *Certificates & secrets* →
   *New client secret*. Copy the **Value** immediately (shown once).
3. **Add it as an application user in Dataverse** — Power Platform Admin Center →
   your environment → *Settings → Users + permissions → Application users* →
   *New app user* → pick the app registration → assign a **security role** that
   can **read** your activity/booking tables.
4. **Find your environment URL** — e.g. `https://yourorg.crm4.dynamics.com`
   (Power Platform Admin Center → your environment → *Environment URL*).

You now have four values: `DATAVERSE_URL`, `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`,
`ENTRA_CLIENT_SECRET`.

## 6. Configure the app

Create your local settings file from the template:

```bash
cp api/local.settings.json.example api/local.settings.json
```

Edit `api/local.settings.json` and fill in:

```jsonc
{
  "IsEncrypted": false,
  "Values": {
    "FUNCTIONS_WORKER_RUNTIME": "node",
    "AzureWebJobsStorage": "",

    "DIRECTLINE_SECRET": "<your-copilot-studio-direct-line-secret>",

    "DATAVERSE_URL": "https://YOUR-ORG.crm4.dynamics.com",
    "ENTRA_TENANT_ID": "<tenant-guid>",
    "ENTRA_CLIENT_ID": "<app-registration-client-id>",
    "ENTRA_CLIENT_SECRET": "<app-registration-client-secret>"
  }
}
```

> ⚠️ **`api/local.settings.json` is git-ignored** — it holds secrets and must
> never be committed. Only the `.example` file is tracked.

**Verify your Dataverse connection** (optional but recommended):
```bash
node scripts/discover-schema.js tot_    # lists your tot_ tables + columns
node scripts/test-functions.js          # calls the functions against live data
```

## 7. Run it locally

From the repo root:

```bash
swa start . --api-location api
```

Open **http://localhost:4280**.

- The **static site** is served at `/`.
- The **functions** answer under `/api/*` (matching `window.AppConfig` in
  `index.html`).
- Click the floating launcher (bottom-right) to open the agent. When the pill
  reads **Connected**, your Direct Line secret is working.

> Use **http://localhost:4280** (the SWA emulator), *not* the Functions port
> (7071) or a plain static server — only 4280 serves the site **and** the API
> together.

## 8. Teach your agent to drive the UI (event & card contract)

The website reacts to what your agent sends over Direct Line. Chat and Adaptive
Cards work out of the box. To drive the **map/panels**, have your agent send
**event activities** (an activity with `type: "event"`, a `name`, and a `value`).

| `name` | `value` | Effect in the site |
|--------|---------|--------------------|
| `agent:outdooractivitysearch` | array of Dataverse search results (see below) | Opens the map with those activities |
| `agent:booking` | `{ "reference": "UTH-…" }` | Opens the booking panel for that reference |
| `agent:showMap` | – | Switches to the map panel |
| `agent:showActivities` | – | Switches to the catalog panel |

**Search payload** (`agent:outdooractivitysearch`) — the site reads each result's
`Attributes` (or the flattened row) and needs at least `Id`, `tot_name`,
`tot_location`, `tot_activitytag`, `tot_dangerlevel`, `tot_instructorname`. If the
search projects `tot_latitude`/`tot_longitude`/`tot_price`/
`tot_informationdocumenturl`, those are used directly; if coordinates are
missing, the site fills them from the catalog by matching `Id`.

The site also sends the agent an event when the user clicks **Ask to book** on a
map popup or catalog card:
```jsonc
{ "type": "event", "name": "user:bookActivity",
  "value": { "activityId": "…", "activityName": "Sunrise Summit Hike" } }
```

**Adaptive Cards** render with full styling — `Container style:"emphasis"`
becomes a card, `TextBlock` `size`/`weight`/`color` are honored, `FactSet`
renders as an aligned grid, and `Action.OpenUrl` opens its `url` in a new tab.

## 9. Adapting it to your own data

This sample targets a Dataverse solution with the `tot_` prefix (the
**Untethered365** sample). If your tables differ:

1. Run `node scripts/discover-schema.js <yourprefix_>` to list your tables and
   columns.
2. Update the OData `$select`/`$filter` and the `shape*()` mappers in:
   - `api/dataverse-activities/index.js`
   - `api/dataverse-booking/index.js`
   - `api/dataverse-activity-image/index.js`
3. Update the event `name`s / field names in `app.js` if your agent uses
   different ones.

**Reference — the `tot_` schema this sample expects**

`tot_outdooractivity` (set `tot_outdooractivities`): `tot_name`,
`tot_activitydescription`, `tot_activitytag` (choice), `tot_dangerlevel`
(choice), `tot_location`, `tot_latitude`, `tot_longitude`, `tot_price` (money),
`tot_pic` (image) / `tot_pic_url`, `tot_informationdocumenturl`,
`tot_instructorid` (lookup) + `tot_instructorname`.

`tot_outdooractivitybooking` (set `tot_outdooractivitybookings`): `tot_localizer`
(reference), `tot_status` (choice), `tot_price`, `tot_customername` /
`tot_customeremail` / `tot_customerphone`, `tot_customernotes`,
`tot_medicalquestionnarie`, `tot_outdooractivity` (lookup) +
`tot_outdooractivityname`.

**Branding & look:** edit the copy in `index.html`, the palette variables at the
top of `styles.css`, and the image list in `bg-slideshow.js`.

## 10. Troubleshooting

| Symptom | Likely cause / fix |
|---------|--------------------|
| Status pill stuck on **Disconnected** | Wrong URL (use **4280**, not 8123/7071), or `DIRECTLINE_SECRET` missing/invalid. Check `POST /api/directline/token` returns 200. |
| Chat works but **no catalog/map** | Dataverse settings wrong, or the app user lacks read access. Run `node scripts/test-functions.js` to see the real error. |
| `Token fetch failed: 404` in console | You opened a plain static server, not `swa start`. Use http://localhost:4280. |
| Map search says *"no location to map"* | Your search results have no coordinates and no catalog match by `Id`. Project `tot_latitude`/`tot_longitude`, or ensure the catalog loads. |
| Functions error `Could not find a property …` | Your schema differs — adjust the `$select`/`$expand` (see section 9). |
| `AzureWebJobsStorage … Unhealthy` log line | Harmless — HTTP functions don't need the storage backend. |

## 11. Project structure

| Path | Role |
|------|------|
| `index.html` / `styles.css` | Landing page + floating assistant shell |
| `directline.js` | DirectLine SDK wrapper (Activity protocol) |
| `ui-event-bridge.js` | bot event activities → DOM events |
| `app.js` | chat, Adaptive Cards, agent↔UI events, boot |
| `markdown.js` | tiny markdown → HTML for bot replies |
| `dataverse-client.js` | browser client for `/api/dataverse/*` |
| `activity-map.js` | Leaflet map of activity locations |
| `activities-panel.js` | activity catalog panel |
| `booking-panel.js` | single-booking detail panel |
| `panel-switcher.js` | shows/hides the right-hand panels |
| `bg-slideshow.js` / `launcher.js` | background slideshow + open/close chrome |
| `api/` | Azure Functions (token + Dataverse proxies) |
| `scripts/discover-schema.js` | introspect your Dataverse tables |
| `scripts/test-functions.js` | live smoke-test of the functions |

---

Built as a teaching sample for real-world Copilot Studio integration. Licensed
for educational use.
