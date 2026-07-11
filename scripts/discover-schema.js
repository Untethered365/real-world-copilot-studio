// scripts/discover-schema.js
// Introspects the Dataverse environment and prints every table whose logical
// name starts with the given prefix (default "tot_"), including columns,
// choice option sets, and lookup targets.
//
// Auth: reads DATAVERSE_URL + ENTRA_* from api/local.settings.json (the same
// gitignored file the functions use). Nothing is written anywhere.
//
// Usage:
//   node scripts/discover-schema.js            # prefix tot_
//   node scripts/discover-schema.js xyz_       # a different prefix
//   node scripts/discover-schema.js tot_ json  # machine-readable JSON dump

const fs = require("fs");
const path = require("path");

const PREFIX = process.argv[2] || "tot_";
const MODE = process.argv[3] || "text"; // "text" | "json"

function loadSettings() {
  const p = path.join(__dirname, "..", "api", "local.settings.json");
  if (!fs.existsSync(p)) {
    console.error(`\n✖ ${p} not found.`);
    console.error("  Copy api/local.settings.json.example → api/local.settings.json and fill in");
    console.error("  DATAVERSE_URL, ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET.\n");
    process.exit(1);
  }
  const v = JSON.parse(fs.readFileSync(p, "utf8")).Values || {};
  for (const k of ["DATAVERSE_URL", "ENTRA_TENANT_ID", "ENTRA_CLIENT_ID", "ENTRA_CLIENT_SECRET"]) {
    if (!v[k] || String(v[k]).startsWith("<")) {
      console.error(`✖ ${k} is not set in api/local.settings.json`);
      process.exit(1);
    }
  }
  return v;
}

async function getToken(v) {
  const resource = v.DATAVERSE_URL.replace(/\/$/, "");
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: v.ENTRA_CLIENT_ID,
    client_secret: v.ENTRA_CLIENT_SECRET,
    scope: `${resource}/.default`
  });
  const r = await fetch(`https://login.microsoftonline.com/${v.ENTRA_TENANT_ID}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString()
  });
  if (!r.ok) throw new Error(`Token failed ${r.status}: ${await r.text()}`);
  return (await r.json()).access_token;
}

async function api(base, token, urlPath) {
  const r = await fetch(`${base}/api/data/v9.2/${urlPath}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "OData-MaxVersion": "4.0",
      "OData-Version": "4.0"
    }
  });
  if (!r.ok) throw new Error(`${urlPath} → ${r.status}: ${await r.text()}`);
  return r.json();
}

const ATTR_TYPE_KIND = {
  Lookup: "LookupAttributeMetadata",
  Owner: "LookupAttributeMetadata",
  Customer: "LookupAttributeMetadata",
  Picklist: "PicklistAttributeMetadata",
  State: "StateAttributeMetadata",
  Status: "StatusAttributeMetadata"
};

(async () => {
  const v = loadSettings();
  const base = v.DATAVERSE_URL.replace(/\/$/, "");
  const token = await getToken(v);

  // Metadata entities don't support $filter/startswith — fetch all and filter here.
  const ent = await api(base, token,
    "EntityDefinitions?$select=LogicalName,SchemaName,DisplayName,PrimaryIdAttribute," +
    "PrimaryNameAttribute,EntitySetName");

  const matched = ent.value.filter(e => e.LogicalName.startsWith(PREFIX));
  const tables = [];

  for (const e of matched) {
    // Base attribute list (cheap projection).
    const attrs = await api(base, token,
      `EntityDefinitions(LogicalName='${e.LogicalName}')/Attributes` +
      "?$select=LogicalName,SchemaName,AttributeType,DisplayName,IsCustomAttribute");

    const columns = [];
    for (const a of attrs.value) {
      // Skip most system columns, keep the prefixed ones + the primary name.
      const keep = a.LogicalName.startsWith(PREFIX) || a.LogicalName === e.PrimaryNameAttribute;
      if (!keep) continue;

      const col = {
        logicalName: a.LogicalName,
        type: a.AttributeType,
        display: a.DisplayName?.UserLocalizedLabel?.Label || null
      };

      // Lookups → resolve target tables + navigation property.
      if (a.AttributeType === "Lookup" || a.AttributeType === "Customer" || a.AttributeType === "Owner") {
        try {
          const cast = "Microsoft.Dynamics.CRM.LookupAttributeMetadata";
          const lk = await api(base, token,
            `EntityDefinitions(LogicalName='${e.LogicalName}')/Attributes(LogicalName='${a.LogicalName}')/${cast}` +
            "?$select=LogicalName,Targets");
          col.lookupTargets = lk.Targets || [];
        } catch (err) { col.lookupError = err.message; }
      }

      // Choice columns → resolve option labels.
      if (a.AttributeType === "Picklist") {
        try {
          const cast = "Microsoft.Dynamics.CRM.PicklistAttributeMetadata";
          const opt = await api(base, token,
            `EntityDefinitions(LogicalName='${e.LogicalName}')/Attributes(LogicalName='${a.LogicalName}')/${cast}` +
            "?$select=LogicalName&$expand=OptionSet($select=Options)");
          col.options = (opt.OptionSet?.Options || []).map(o => ({
            value: o.Value,
            label: o.Label?.UserLocalizedLabel?.Label || null
          }));
        } catch (err) { col.optionError = err.message; }
      }

      columns.push(col);
    }

    tables.push({
      logicalName: e.LogicalName,
      schemaName: e.SchemaName,
      entitySetName: e.EntitySetName,
      display: e.DisplayName?.UserLocalizedLabel?.Label || null,
      primaryId: e.PrimaryIdAttribute,
      primaryName: e.PrimaryNameAttribute,
      columns
    });
  }

  if (MODE === "json") {
    console.log(JSON.stringify(tables, null, 2));
    return;
  }

  // Human-readable report.
  console.log(`\nDataverse @ ${base}`);
  console.log(`Tables with prefix "${PREFIX}": ${tables.length}\n`);
  for (const t of tables) {
    console.log(`■ ${t.display || t.logicalName}  (${t.logicalName})`);
    console.log(`   entitySet: ${t.entitySetName} · primaryName: ${t.primaryName}`);
    for (const c of t.columns) {
      let extra = "";
      if (c.lookupTargets) extra = ` → [${c.lookupTargets.join(", ")}]`;
      if (c.options) extra = ` {${c.options.map(o => `${o.value}:${o.label}`).join(", ")}}`;
      console.log(`     - ${c.logicalName}  (${c.type})${extra}`);
    }
    console.log("");
  }
})().catch(err => { console.error("\n✖", err.message, "\n"); process.exit(1); });
