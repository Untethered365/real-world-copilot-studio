// api/dataverse-booking/index.js
// GET /api/dataverse/booking/{reference}
// Fetches one booking by its localizer (reference code).
//
// Table: tot_outdooractivitybooking  (entity set: tot_outdooractivitybookings)
//   tot_localizer            primary name — the booking reference code
//   tot_status               choice  932570000 Pending / 932570001 Confirmed / 932570002 Canceled
//   tot_price                money
//   tot_customername/email/phone   customer details (denormalized on the booking)
//   tot_customernotes        text
//   tot_medicalquestionnarie text
//   tot_agentreasoning       text (why the agent proposed/approved)
//   tot_approvernotes        text
//   tot_outdooractivity      lookup → tot_outdooractivity ; tot_outdooractivityname denormalized

const { dataverseQuery, formatted } = require("../shared/dataverse");

const SELECT = [
  "tot_localizer", "tot_status", "tot_price",
  "tot_customername", "tot_customeremail", "tot_customerphone",
  "tot_customernotes", "tot_medicalquestionnarie",
  "tot_agentreasoning", "tot_approvernotes",
  "_tot_outdooractivity_value"
].join(",");

module.exports = async function (context, req) {
  const reference = req.params.reference;
  if (!reference) {
    context.res = { status: 400, body: { error: "Booking reference required" } };
    return;
  }

  try {
    const ref = String(reference).replace(/'/g, "''");
    const filter = encodeURIComponent(`tot_localizer eq '${ref}'`);
    const path = `tot_outdooractivitybookings?$select=${SELECT}&$filter=${filter}`;

    const data = await dataverseQuery(context, path);
    const rows = data.value || [];
    if (!rows.length) {
      context.res = { status: 404, body: { error: "Booking not found", reference } };
      return;
    }

    context.res = {
      status: 200,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      body: shapeBooking(rows[0])
    };
  } catch (err) {
    context.res = { status: err.status || 500, body: { error: err.message, detail: err.detail } };
  }
};

function shapeBooking(b) {
  return {
    reference: b.tot_localizer,
    status: formatted(b, "tot_status"),
    price: b.tot_price,
    priceText: formatted(b, "tot_price"),
    activityName: formatted(b, "_tot_outdooractivity_value"),
    customer: {
      fullName: b.tot_customername,
      email: b.tot_customeremail,
      phone: b.tot_customerphone
    },
    customerNotes: b.tot_customernotes,
    medicalQuestionnaire: b.tot_medicalquestionnarie,
    agentReasoning: b.tot_agentreasoning,
    approverNotes: b.tot_approvernotes
  };
}
