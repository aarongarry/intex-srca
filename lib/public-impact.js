const { db } = require("./db");

// Limit publication to headline measures. Financial and internal metrics in
// the same views belong on staff screens.
const labels = [
  ["Students supported", "students supported"],
  ["WASH stations completed", "water, sanitation and hygiene stations completed"],
  ["People with clean water", "people with access to clean water"],
  ["Food support recipients", "people who received food support"],
  ["People served", "people reached during project visits"],
];
const longDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", month: "long", day: "numeric", year: "numeric",
});

async function loadImpact(byPillar = false) {
  try {
    const query = byPillar
      ? db("vw_public_metrics_by_pillar as m").join("pillars as p", "p.pillar_id", "m.pillar_id").select("p.slug as pillar")
      : db("vw_public_impact_metrics as m");
    const rows = await query.whereIn("m.metric_name", labels.map(([name]) => name))
      .select("m.metric_name", "m.metric_total", db.raw("to_char(m.as_of_date, 'YYYY-MM-DD') as as_of"));
    return {
      items: labels.flatMap(([name, label]) => rows.filter(row => row.metric_name === name).map(row => ({
        value: Number(row.metric_total), label, pillar: row.pillar === "basic-human-needs" ? "basic-needs" : row.pillar, asOf: row.as_of,
        dateLabel: longDate.format(new Date(row.as_of + "T00:00:00Z")),
      }))),
      unavailable: false,
    };
  } catch (error) {
    // Keep the public pages readable during a database outage without showing stale totals.
    console.error("Unable to load public impact results:", error.code || error.name);
    return { items: [], unavailable: true };
  }
}

module.exports = { loadImpact };
