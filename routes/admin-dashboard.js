/*
  Admin dashboard API: /api/admin/*

  GET /api/admin/shell      → small payload the sidebar and top bar need on every screen
                              (overdue inquiries for the bell, review-queue count)
  GET /api/admin/dashboard  → everything the Dashboard screen shows

  Who can use it: Admin, Editor and Viewer. Field Staff use the field app instead.

  Why most of the maths lives in SQL views (vw_inquiry_overview, vw_staff_dashboard,
  vw_public_impact_metrics) and not here: the same rules (what counts as overdue, which
  results are public) are then shared by every screen and report, and the numbers can't
  disagree between the dashboard, the CRM and the public site.

  Dates are sent as plain "YYYY-MM-DD" / "YYYY-MM-DDTHH:MM:SS" (UTC) strings because the
  front end's formatters (shared/js/ui.js) expect exactly that shape.
*/
const express = require("express");
const { db } = require("../lib/db");
const { requireLogin, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(requireLogin, requireRole("admin", "editor", "viewer"));

// SQL snippets that format timestamps/dates the way ui.js reads them.
const ts = (col) => db.raw(`to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS')`);
const day = (col) => db.raw(`to_char(${col}, 'YYYY-MM-DD')`);

// Overdue inquiries, longest wait first. Used by the bell (shell) and the dashboard table.
async function overdueInquiries() {
  const rows = await db("vw_inquiry_overview as v")
    .leftJoin("users as o", "o.user_id", "v.owner_user_id")
    .join("accounts as a", "a.account_id", "v.account_id")
    .where("v.is_overdue", true)
    .orderBy("v.submitted_at", "asc")
    .select(
      "v.inquiry_id as inquiryId", "v.account_id as accountId", "v.contact_name as name",
      "v.inquiry_type as type", "v.business_days_waiting as waitingDays",
      "a.account_type as accountType", "a.account_name as accountName",
      db.raw("o.first_name || ' ' || o.last_name as \"ownerName\""),
      ts("v.submitted_at").wrap("(", ") as \"submittedAt\"")
    );
  // Individuals don't have an organization to show; everyone else shows the account name.
  return rows.map((r) => ({
    ...r,
    org: r.accountType === "Individual" ? null : r.accountName,
  }));
}

// Read the same inquiry records as the dashboard, with messages available to staff only.
router.get("/inquiries", async (req, res) => {
  const before = req.query.before;
  if (before !== undefined &&
      (typeof before !== "string" || !/^\d{1,10}$/.test(before) || Number(before) > 2147483647)) {
    return res.status(400).json({ error: "Invalid inquiry page." });
  }
  const pageSize = 25;
  const query = db("vw_inquiry_overview as v")
    .join("inquiries as i", "i.inquiry_id", "v.inquiry_id")
    .where("v.is_spam", false)
    .orderBy("v.inquiry_id", "desc")
    .limit(pageSize + 1)
    .select("v.inquiry_id as id", "v.account_id as accountId", "v.contact_name as name", "v.email", "v.inquiry_type as type",
      "v.account_status as status", "i.message", ts("v.submitted_at").wrap("(", ") as received"));
  if (before !== undefined) query.where("v.inquiry_id", "<", Number(before));

  const rows = await query;
  const inquiries = rows.slice(0, pageSize);
  res.set("Cache-Control", "no-store").json({
    inquiries,
    next: rows.length > pageSize ? inquiries.at(-1).id : null,
  });
});

router.get("/shell", async (req, res, next) => {
  try {
    const [overdue, counts, today] = await Promise.all([
      overdueInquiries(),
      db("vw_staff_dashboard").first("entries_awaiting_review", "unresolved_conflicts"),
      db.raw("select to_char(current_date, 'YYYY-MM-DD') as today"),
    ]);
    res.json({
      today: today.rows[0].today,
      overdue,
      // Pending entries + sync conflicts both need a reviewer, so the sidebar badge counts both.
      awaitingReview: Number(counts.entries_awaiting_review) + Number(counts.unresolved_conflicts),
    });
  } catch (err) {
    next(err);
  }
});

router.get("/dashboard", async (req, res, next) => {
  try {
    // "This week" = Monday to today. PostgreSQL's date_trunc('week') starts weeks on Monday.
    const weekRow = await db.raw(`
      select to_char(current_date, 'YYYY-MM-DD') as today,
             to_char(date_trunc('week', current_date), 'YYYY-MM-DD') as week_start`);
    const { today, week_start: weekStart } = weekRow.rows[0];

    const [counts, weekCounts, overdue, queue, impact, activity] = await Promise.all([
      db("vw_staff_dashboard").first(),

      db("inquiries")
        .where("submitted_at", ">=", db.raw("date_trunc('week', current_date)"))
        .first(
          db.raw("count(*) filter (where not is_spam)::int as new_this_week"),
          db.raw("count(*) filter (where is_spam)::int as spam_this_week")
        ),

      overdueInquiries(),

      // Review queue preview: oldest pending entries first, with what a reviewer checks first
      // (where, who, how many photos, whether consent is in order).
      db("field_entries as fe")
        .join("projects as p", "p.project_id", "fe.project_id")
        .join("communities as c", "c.community_id", "p.community_id")
        .join("users as u", "u.user_id", "fe.recorded_by")
        .where("fe.review_status", "Pending")
        .orderBy("fe.created_at", "asc")
        .limit(3)
        .select(
          "fe.entry_id as entryId", "p.project_name as project", "fe.entry_type as entryType",
          "c.community_name as community",
          db.raw("u.first_name || ' ' || u.last_name as \"recordedBy\""),
          day("fe.entry_date").wrap("(", ") as \"entryDate\""),
          db.raw("(select count(*)::int from media m where m.entry_id = fe.entry_id) as \"photoCount\""),
          // Consent summary:
          //   missing  = a photo shows people but has no consent, or the story has none
          //   guardian = consent recorded and at least one person is a child
          //   recorded = consent recorded for adults
          //   none     = nobody shown or quoted
          db.raw(`case
              when exists (select 1 from media m where m.entry_id = fe.entry_id and m.shows_people
                           and not exists (select 1 from media_consent mc where mc.media_id = m.media_id))
                or (fe.entry_type = 'Success story'
                    and not exists (select 1 from entry_consent ec where ec.entry_id = fe.entry_id))
                then 'missing'
              when exists (select 1 from entry_consent ec join consents k on k.consent_id = ec.consent_id
                           where ec.entry_id = fe.entry_id and k.is_minor)
                or exists (select 1 from media m join media_consent mc on mc.media_id = m.media_id
                           join consents k on k.consent_id = mc.consent_id
                           where m.entry_id = fe.entry_id and k.is_minor)
                then 'guardian'
              when exists (select 1 from entry_consent ec where ec.entry_id = fe.entry_id)
                or exists (select 1 from media m join media_consent mc on mc.media_id = m.media_id
                           where m.entry_id = fe.entry_id)
                then 'recorded'
              else 'none' end as consent`)
        ),

      // Public headline results: approved data only, each with its "as of" date.
      db("vw_public_impact_metrics")
        .orderBy("metric_type_id")
        .select(
          "metric_name as name", "unit", db.raw("metric_total::float as total"),
          day("as_of_date").wrap("(", ") as \"asOf\"")
        ),

      // Latest audit-log rows for the activity feed.
      db("audit_logs as a")
        .leftJoin("users as u", "u.user_id", "a.user_id")
        .orderBy("a.created_at", "desc")
        .limit(6)
        .select(
          "a.action", "a.table_name as table", "a.record_identifier as record",
          db.raw("coalesce(u.first_name || ' ' || u.last_name, 'System') as who"),
          ts("a.created_at").wrap("(", ") as at")
        ),
    ]);

    res.json({
      today,
      weekStart,
      kpis: {
        newThisWeek: weekCounts.new_this_week,
        spamThisWeek: weekCounts.spam_this_week,
        openInquiries: Number(counts.open_inquiries),
        overdue: Number(counts.overdue_inquiries),
        entriesPending: Number(counts.entries_awaiting_review),
        conflicts: Number(counts.unresolved_conflicts),
        partnersDonors: Number(counts.active_partners_donors),
      },
      overdue,
      reviewQueue: queue,
      impact,
      activity,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
