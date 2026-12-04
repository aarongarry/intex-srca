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
        value: Number(row.metric_total), label, metric: name, pillar: row.pillar === "basic-human-needs" ? "basic-needs" : row.pillar, asOf: row.as_of,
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

/*
  Source entries behind each public figure (brief: "Every figure in the draft links back to its
  source entry"). Staff-only: used by the donor update screen, never sent to the AI service.

  Same rule as vw_public_metrics_by_pillar, so the listed values add up to the published total:
    Sum    metrics (WASH stations, students, food support…): every approved value counts.
    Latest metrics: only each project's newest approved value counts.
  Kept in one query so the two can't drift apart in a later edit without someone noticing.
*/
async function loadImpactSources() {
  const { rows } = await db.raw(`
    with latest as (
      select distinct on (project_id, metric_type_id) entry_id, metric_type_id
      from vw_approved_metrics
      order by project_id, metric_type_id, period_end desc, entry_date desc
    )
    select mt.metric_name, am.entry_id, p.project_name, am.metric_value::float as value,
           to_char(am.entry_date, 'YYYY-MM-DD') as entry_date
    from vw_approved_metrics am
    join metric_types mt on mt.metric_type_id = am.metric_type_id
    join projects p on p.project_id = am.project_id
    where mt.metric_name = any(?)
      and (mt.aggregation_method = 'Sum'
           or exists (select 1 from latest l where l.entry_id = am.entry_id and l.metric_type_id = am.metric_type_id))
    order by am.entry_date desc`, [labels.map(([name]) => name)]);
  const byMetric = {};
  for (const r of rows) {
    (byMetric[r.metric_name] ||= []).push({ entryId: r.entry_id, project: r.project_name, value: r.value, date: r.entry_date });
  }
  return byMetric;
}

module.exports = { loadImpact, loadImpactSources };
