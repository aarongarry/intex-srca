/*
  Impact map data for the public site, read from the database (not typed into a page).

  Source: vw_public_impact_map (db/01_schema.sql) = every project marked Public, with its
  map pin, pillar, community, status, and how many APPROVED field reports it has. So a
  project staff add in Projects & Businesses (and tick "Public visibility") appears on
  the map and in the "where we work" sentence on its own, with no code change.

  PRIVACY RULE, please keep it: the public map only ever shows PROJECT pins (a town or
  site location that staff set on purpose). Never put field report GPS
  (field_entries.latitude/longitude) on a public page: a report recorded at a family's
  home would point straight at that house.

  Shape returned, grouped by community (the list on the page is by town):
    { communities: [{ name, place, lat, lng, projects: [{ name, pillar, status,
        business, lat, lng, reports, lastReport }] }], unavailable }
*/
const { db } = require("./db");

const day = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

async function loadMapProjects() {
  try {
    const rows = await db("vw_public_impact_map")
      .select("project_name", "pillar_name", "status", "is_business", "community_name", "province_name",
        db.raw("latitude::float as lat"), db.raw("longitude::float as lng"),
        db.raw("approved_entries::int as reports"),
        db.raw("to_char(latest_entry_date, 'YYYY-MM-DD') as last_report"))
      // Cancelled projects stay in the records but aren't shown as places we work.
      .whereNot("status", "Cancelled")
      .orderBy("community_name").orderBy("project_name");

    const byCommunity = new Map();
    for (const r of rows) {
      const key = r.community_name + "|" + r.province_name;
      if (!byCommunity.has(key)) {
        byCommunity.set(key, {
          name: r.community_name,
          // Honiara is both a town and its own province: say it once.
          place: r.community_name === r.province_name ? r.community_name : r.community_name + ", " + r.province_name,
          projects: [],
        });
      }
      byCommunity.get(key).projects.push({
        name: r.project_name, pillar: r.pillar_name, status: r.status, business: r.is_business,
        lat: r.lat, lng: r.lng, reports: r.reports,
        lastReport: r.last_report ? day.format(new Date(r.last_report + "T00:00:00Z")) : null,
      });
    }

    // The community's own point (what clicking its name zooms to) = the middle of its
    // projects' pins. Most projects first, so the busiest towns lead the list.
    const communities = [...byCommunity.values()].map((c) => ({
      ...c,
      lat: c.projects.reduce((s, p) => s + p.lat, 0) / c.projects.length,
      lng: c.projects.reduce((s, p) => s + p.lng, 0) / c.projects.length,
    })).sort((a, b) => b.projects.length - a.projects.length || a.name.localeCompare(b.name));

    return { communities, unavailable: false };
  } catch (error) {
    // A database outage shouldn't break the page: it shows a short notice instead of a list.
    console.error("Unable to load the impact map:", error.code || error.name);
    return { communities: [], unavailable: true };
  }
}

module.exports = { loadMapProjects };
