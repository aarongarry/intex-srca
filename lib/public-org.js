/*
  Organization facts for the public site, read from the database so staff (not a developer)
  keep them current and every figure has a source:

  loadBusiness(slug)   Our Businesses profile: start date, people employed, revenue target and
                       progress toward self-sustaining (vw_business_performance, built from
                       APPROVED field reports only).
  loadAccountability() Where the money goes (fund_allocations, monthly, summed here by year,
                       pillar and category) and the documents staff have published (documents).
  loadPartners()       Current partners: CRM accounts staff have opted in (is_public_partner).

  Honesty rule for the demo: the sample database marks made-up rows (fund_allocations.notes
  starting "PLACEHOLDER"). When any are present the page says "sample figures", so a demo
  number is never presented as SR&C's real spending. Once SR&C enters real monthly reports,
  the label disappears on its own.

  Each loader returns { ..., unavailable: true } on a database error, so a page still renders
  (with a short notice) instead of failing.
*/
const { db } = require("./db");

const longDate = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
const fmtDate = (iso) => (iso ? longDate.format(new Date(iso + "T00:00:00Z")) : null);

async function loadBusiness(slug) {
  try {
    const row = await db("vw_business_performance").where({ slug })
      .first("status", "currency_code", "sustainability_goal",
        db.raw("to_char(start_date, 'YYYY-MM-DD') as start_date"),
        db.raw("employees::float as employees"),
        db.raw("target_monthly_revenue::float as target"),
        db.raw("latest_monthly_revenue::float as revenue"),
        db.raw("latest_monthly_expenses::float as expenses"),
        db.raw("pct_of_revenue_target::float as pct"),
        db.raw("to_char(as_of_date, 'YYYY-MM-DD') as as_of"));
    if (!row) return { business: null };
    return {
      business: {
        ...row,
        startDate: fmtDate(row.start_date),
        // "Started" only once staff mark the project Active (or later) AND the date has passed;
        // a pilot still marked Planned says "Planned start", matching its status card.
        started: row.status !== "Planned" && !!row.start_date && row.start_date <= new Date().toISOString().slice(0, 10),
        // Business figures are monthly, so name the month ("December 2026") rather than the
        // period's last day, which can still be in the future.
        asOf: row.as_of ? new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" })
          .format(new Date(row.as_of + "T00:00:00Z")) : null,
        // The bar never draws past full, but the number still shows e.g. "112%".
        barPct: row.pct == null ? 0 : Math.max(0, Math.min(100, row.pct)),
      },
    };
  } catch (error) {
    console.error("Unable to load business profile:", error.code || error.name);
    return { business: null, unavailable: true };
  }
}

async function loadAccountability() {
  try {
    const [rows, documents] = await Promise.all([
      db("fund_allocations as f").leftJoin("pillars as p", "p.pillar_id", "f.pillar_id")
        .select(db.raw("extract(year from f.period_month)::int as year"),
          db.raw("coalesce(p.pillar_name, 'Organization-wide') as area"), "f.category",
          db.raw("sum(f.amount_usd)::float as amount"),
          db.raw("min(to_char(f.period_month, 'YYYY-MM-DD')) as first_month"),
          db.raw("max(to_char(f.period_month, 'YYYY-MM-DD')) as last_month"),
          db.raw("bool_or(f.notes ilike 'PLACEHOLDER%') as sample"))
        .groupByRaw("1, 2, 3").orderByRaw("1 desc, 4 desc"),
      db("documents").whereNotNull("published_at")
        .select("title", "document_type as type", "report_year as year")
        .orderBy("report_year", "desc").orderBy("title"),
    ]);

    // Show the latest year that has figures, as a share of that year's total.
    const year = rows.length ? rows[0].year : null;
    const lines = rows.filter((r) => r.year === year);
    const total = lines.reduce((s, r) => s + r.amount, 0);
    const months = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long" });
    const first = lines.length ? lines.map((r) => r.first_month).sort()[0] : null;
    const last = lines.length ? lines.map((r) => r.last_month).sort().at(-1) : null;

    return {
      spending: year == null ? null : {
        year, total,
        period: first === last ? months.format(new Date(first + "T00:00:00Z")) + " " + year
          : months.format(new Date(first + "T00:00:00Z")) + " to " + months.format(new Date(last + "T00:00:00Z")) + " " + year,
        sample: lines.some((r) => r.sample),
        lines: lines.map((r) => ({
          label: r.category === "Programs" ? r.area : r.category,
          kind: r.category,
          amount: r.amount,
          pct: total ? Math.round((r.amount / total) * 100) : 0,
        })),
      },
      documents,
    };
  } catch (error) {
    console.error("Unable to load accountability figures:", error.code || error.name);
    return { spending: null, documents: [], unavailable: true };
  }
}

async function loadPartners() {
  try {
    const partners = await db("accounts").where("is_public_partner", true)
      .select("account_name as name", "account_type as type", "website").orderBy("account_name");
    return { partners };
  } catch (error) {
    console.error("Unable to load partners:", error.code || error.name);
    return { partners: [], unavailable: true };
  }
}

module.exports = { loadBusiness, loadAccountability, loadPartners };
