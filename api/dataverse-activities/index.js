// api/dataverse-activities/index.js
// GET /api/dataverse/activities?tag=&danger=&search=&top=
// Lists outdoor activities from Dataverse, shaped for the UI.
//
// Table: tot_outdooractivity  (entity set: tot_outdooractivities)
//   tot_name                 primary name
//   tot_activitydescription  description
//   tot_activitytag          choice  932570000 Adventure / 932570001 Relaxation / 932570002 Fitness
//   tot_dangerlevel          choice  932570000 Low / 932570001 Medium / 932570002 High
//   tot_location             text
//   tot_latitude/longitude   decimal
//   tot_price                money
//   tot_pic_url              image URL
//   tot_informationdocumenturl  info sheet URL
//   tot_instructorid         lookup → tot_instructor ; tot_instructorname denormalized

const { dataverseQuery, formatted } = require("../shared/dataverse");

const SELECT = [
  "tot_outdooractivityid", "tot_name", "tot_activitydescription",
  "tot_activitytag", "tot_dangerlevel", "tot_location",
  "tot_latitude", "tot_longitude", "tot_price",
  "tot_pic_url", "tot_informationdocumenturl",
  "tot_instructorname"
].join(",");

module.exports = async function (context, req) {
  try {
    const filters = [];
    if (req.query.tag) filters.push(`tot_activitytag eq ${Number(req.query.tag)}`);
    if (req.query.danger) filters.push(`tot_dangerlevel eq ${Number(req.query.danger)}`);
    if (req.query.search) {
      const s = String(req.query.search).replace(/'/g, "''");
      filters.push(`contains(tot_name,'${s}')`);
    }
    const top = Math.min(Number(req.query.top) || 50, 200);

    let path = `tot_outdooractivities?$select=${SELECT}&$top=${top}&$orderby=tot_name asc`;
    if (filters.length) path += `&$filter=${encodeURIComponent(filters.join(" and "))}`;

    const data = await dataverseQuery(context, path);
    const activities = (data.value || []).map(shapeActivity);

    context.res = {
      status: 200,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      body: { activities }
    };
  } catch (err) {
    context.res = { status: err.status || 500, body: { error: err.message, detail: err.detail } };
  }
};

function shapeActivity(a) {
  return {
    id: a.tot_outdooractivityid,
    name: a.tot_name,
    tag: formatted(a, "tot_activitytag"),          // Adventure / Relaxation / Fitness
    difficulty: formatted(a, "tot_dangerlevel"),   // Low / Medium / High
    description: a.tot_activitydescription,
    location: a.tot_location,
    lat: a.tot_latitude,
    lon: a.tot_longitude,
    price: a.tot_price,                             // numeric
    priceText: formatted(a, "tot_price"),          // e.g. "€45.00" in the env currency
    // tot_pic_url is an internal Dataverse path needing auth; when a picture
    // exists, hand the browser our proxy endpoint instead.
    imageUrl: a.tot_pic_url ? `/api/dataverse/activity-image/${a.tot_outdooractivityid}` : null,
    infoUrl: a.tot_informationdocumenturl,
    instructor: a.tot_instructorname
  };
}
