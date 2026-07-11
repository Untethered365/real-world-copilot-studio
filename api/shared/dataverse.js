// api/shared/dataverse.js
// Shared Dataverse access for the proxy functions. Authenticates with an
// Entra service principal (client credentials) and caches the token in module
// scope across warm invocations.
//
// App settings required:
//   DATAVERSE_URL       e.g. https://yourorg.crm4.dynamics.com
//   ENTRA_TENANT_ID
//   ENTRA_CLIENT_ID
//   ENTRA_CLIENT_SECRET

let cachedToken = null;
let tokenExpiresAt = 0;

async function getAccessToken(context) {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 300_000) return cachedToken;

  const { ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET, DATAVERSE_URL } = process.env;
  if (!ENTRA_TENANT_ID || !ENTRA_CLIENT_ID || !ENTRA_CLIENT_SECRET || !DATAVERSE_URL) {
    throw new Error("Dataverse app settings are not fully configured");
  }
  const resource = DATAVERSE_URL.replace(/\/$/, "");

  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: ENTRA_CLIENT_ID,
    client_secret: ENTRA_CLIENT_SECRET,
    scope: `${resource}/.default`
  });

  const resp = await fetch(
    `https://login.microsoftonline.com/${ENTRA_TENANT_ID}/oauth2/v2.0/token`,
    { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: body.toString() }
  );

  if (!resp.ok) {
    const detail = await resp.text();
    context.log.error("Entra token fetch failed", resp.status, detail);
    throw new Error(`Token fetch failed: ${resp.status}`);
  }

  const data = await resp.json();
  cachedToken = data.access_token;
  tokenExpiresAt = now + data.expires_in * 1000;
  return cachedToken;
}

/**
 * Run an OData query against the Web API. `path` is everything after
 * /api/data/v9.2/ , e.g. "trek_activities?$select=trek_name".
 * Returns the parsed JSON `value` payload.
 */
async function dataverseQuery(context, path) {
  const token = await getAccessToken(context);
  const base = process.env.DATAVERSE_URL.replace(/\/$/, "");
  const url = `${base}/api/data/v9.2/${path}`;

  const resp = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "OData-MaxVersion": "4.0",
      "OData-Version": "4.0",
      Prefer: 'odata.include-annotations="OData.Community.Display.V1.FormattedValue"'
    }
  });

  if (!resp.ok) {
    const detail = await resp.text();
    context.log.error("Dataverse query failed", resp.status, detail);
    const err = new Error("Dataverse query failed");
    err.status = resp.status;
    err.detail = detail;
    throw err;
  }
  return await resp.json();
}

/** Pull a Dataverse choice/lookup label: prefers the FormattedValue annotation. */
function formatted(row, field) {
  return row[`${field}@OData.Community.Display.V1.FormattedValue`] ?? row[field] ?? null;
}

module.exports = { getAccessToken, dataverseQuery, formatted };
