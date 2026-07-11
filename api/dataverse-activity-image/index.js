// api/dataverse-activity-image/index.js
// GET /api/dataverse/activity-image/{id}
// Streams an activity's tot_pic image from Dataverse (which requires the
// service-principal token) so the browser can render it without credentials.

const { getAccessToken } = require("../shared/dataverse");

module.exports = async function (context, req) {
  const id = req.params.id;
  if (!id || !/^[0-9a-fA-F-]{36}$/.test(id)) {
    context.res = { status: 400, body: { error: "Valid activity id required" } };
    return;
  }

  try {
    const token = await getAccessToken(context);
    const base = process.env.DATAVERSE_URL.replace(/\/$/, "");
    const url = `${base}/api/data/v9.2/tot_outdooractivities(${id})/tot_pic/$value`;

    const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!resp.ok) {
      context.res = { status: resp.status === 404 ? 404 : 502, body: { error: "Image not available" } };
      return;
    }

    const buf = Buffer.from(await resp.arrayBuffer());
    let type = resp.headers.get("content-type") || "";
    if (!type || type === "application/octet-stream") type = sniffImageType(buf);

    context.res = {
      status: 200,
      headers: { "Content-Type": type, "Cache-Control": "public, max-age=3600" },
      body: buf,
      isRaw: true
    };
  } catch (err) {
    context.res = { status: 500, body: { error: err.message } };
  }
};

// Detect the image type from the leading magic bytes (Dataverse often serves
// image columns as application/octet-stream).
function sniffImageType(b) {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "image/gif";
  if (b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return "image/jpeg";
}

