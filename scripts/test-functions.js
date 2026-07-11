// scripts/test-functions.js
// Live end-to-end test of the Dataverse proxy functions against the real
// environment. Loads api/local.settings.json into process.env, then invokes
// each function handler with a mock (context, req). Read-only.

const fs = require("fs");
const path = require("path");

const settings = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "api", "local.settings.json"), "utf8")
).Values;
for (const [k, v] of Object.entries(settings)) if (!k.startsWith("//")) process.env[k] = v;

function mockContext() {
  return { log: Object.assign((...a) => {}, { error: (...a) => console.error("  log.error:", ...a) }), res: null };
}
function run(handler, req) {
  const ctx = mockContext();
  return Promise.resolve(handler(ctx, req)).then(() => ctx.res);
}

(async () => {
  const activities = require("../api/dataverse-activities");
  const booking = require("../api/dataverse-booking");
  const { dataverseQuery } = require("../api/shared/dataverse");

  console.log("── activities ──────────────────────────────");
  const aRes = await run(activities, { query: { top: 5 } });
  console.log("status:", aRes.status);
  const list = aRes.body?.activities || [];
  console.log("count:", list.length);
  if (list[0]) console.log("first:", JSON.stringify(list[0], null, 2));

  console.log("\n── booking ─────────────────────────────────");
  // Grab a real localizer to test the lookup path.
  const some = await run.constructor === Function
    ? await dataverseQuery(mockContext(), "tot_outdooractivitybookings?$select=tot_localizer&$top=1")
    : { value: [] };
  const ref = some.value?.[0]?.tot_localizer;
  if (!ref) {
    console.log("no bookings in the environment to test with (query path still validated above)");
  } else {
    const bRes = await run(booking, { params: { reference: ref } });
    console.log("reference:", ref, "→ status:", bRes.status);
    console.log(JSON.stringify(bRes.body, null, 2));
  }
})().catch(e => { console.error("✖", e.message); process.exit(1); });
