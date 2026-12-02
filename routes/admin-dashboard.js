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
const { logAudit } = require("../lib/audit");
const { toCsv, sendCsv } = require("../lib/csv");

const router = express.Router();
router.use(requireLogin, requireRole("admin", "editor", "viewer"));

// SQL snippets that format timestamps/dates the way ui.js reads them.
const ts = (col) => db.raw(`to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS')`);
const day = (col) => db.raw(`to_char(${col}, 'YYYY-MM-DD')`);

// Both queues use the same reply and business-day rules as the inbox.
async function waitingInquiries(overdueOnly) {
  const query = db("vw_inquiry_overview as v")
    .leftJoin("users as o", "o.user_id", "v.owner_user_id")
    .join("accounts as a", "a.account_id", "v.account_id")
    .orderBy("v.submitted_at", "asc").orderBy("v.inquiry_id", "asc")
    .select(
      "v.inquiry_id as inquiryId", "v.contact_name as name",
      "v.inquiry_type as type", "v.business_days_waiting as waitingDays", "v.is_overdue as overdue",
      db.raw("case when a.account_type <> 'Individual' then v.account_name end as org"),
      db.raw("o.first_name || ' ' || o.last_name as \"ownerName\"")
    );
  if (overdueOnly) return query.where("v.is_overdue", true);
  return query.where({ "v.is_spam": false, "v.inquiry_status": "New" }).limit(3);
}

// Read the same inquiry records as the dashboard, with messages available to staff only.
async function listInquiries(req, res, exportCsv = false) {
  const { before, id, status, mine, q, view, owner, type, pillar } = req.query;
  const validId = value => typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) && Number(value) <= 2147483647;
  const validText = (value, max) => value === undefined || (typeof value === "string" && value.length <= max && !value.includes("\0"));
  if ([before, id, pillar].some(value => value !== undefined && !validId(value)) ||
      !validText(status, 40) || !validText(type, 50) || !validText(q, 255) ||
      (view !== undefined && !["needs-reply", "overdue", "all"].includes(view)) ||
      (owner !== undefined && !["me", "unassigned"].includes(owner) && !validId(owner)) ||
      (mine !== undefined && mine !== "1")) {
    return res.status(400).json({ error: "Invalid inquiry filters." });
  }

  const oldestFirst = view === "needs-reply" || view === "overdue";
  const direction = oldestFirst ? "asc" : "desc";
  const pageSize = 25;
  const query = db("vw_inquiry_overview as v")
    .join("inquiries as i", "i.inquiry_id", "v.inquiry_id")
    .join("accounts as a", "a.account_id", "v.account_id")
    .leftJoin("users as owner", "owner.user_id", "v.owner_user_id")
    .where("v.is_spam", false)
    .orderBy("v.submitted_at", direction).orderBy("v.inquiry_id", direction)
    .select("v.inquiry_id as id", "v.contact_name as name", "v.email", "v.inquiry_type as type",
      "v.inquiry_status as status", "v.is_overdue as overdue", "i.message",
      db.raw("case when a.account_type <> 'Individual' then v.account_name end as organization"),
      db.raw("concat_ws(' ', owner.first_name, owner.last_name) as \"ownerName\""),
      ts("v.submitted_at").wrap("(", ") as received"));
  if (id !== undefined) query.where("v.inquiry_id", id);
  if (view === "needs-reply") query.where("v.inquiry_status", "New");
  if (view === "overdue") query.where("v.is_overdue", true);
  if (status) query.where("v.inquiry_status", status);
  if (type) query.where("v.inquiry_type", type);
  if (owner === "me" || mine === "1") query.where("v.owner_user_id", req.user.id);
  else if (owner === "unassigned") query.whereNull("v.owner_user_id");
  else if (owner !== undefined) query.where("v.owner_user_id", owner);
  if (pillar !== undefined) query.whereExists(db("inquiry_pillars as ip")
    .whereColumn("ip.inquiry_id", "v.inquiry_id").where("ip.pillar_id", pillar));
  if (q?.trim()) {
    const term = q.trim();
    // Treat search as literal text, including percent signs and underscores.
    query.whereRaw(
      "(strpos(lower(v.contact_name), lower(?)) > 0 OR strpos(lower(v.email), lower(?)) > 0 OR strpos(lower(v.account_name), lower(?)) > 0)",
      [term, term, term]
    );
  }
  if (exportCsv) {
    // Export all matching inquiries regardless of where the staff member stopped paging.
    const rows = await query;
    const csv = toCsv([
      { header: "Inquiry ID", value: row => row.id },
      { header: "Received (UTC)", value: row => row.received },
      { header: "Contact", value: row => row.name },
      { header: "Email", value: row => row.email },
      { header: "Type", value: row => row.type },
      { header: "Status", value: row => row.status },
      { header: "Owner", value: row => row.ownerName },
      { header: "Message", value: row => row.message },
    ], rows);
    await logAudit(db, { userId: req.user.id, action: "export", table: "inquiries",
      record: "CRM inquiries CSV", details: { rows: rows.length } });
    return sendCsv(res, `srca-inquiries-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  }

  query.limit(pageSize + 1);
  if (before !== undefined) {
    const comparison = oldestFirst ? ">" : "<";
    query.whereRaw(`(v.submitted_at, v.inquiry_id) ${comparison}
      (select submitted_at, inquiry_id from inquiries where inquiry_id = ?)`, [before]);
  }

  const rows = await query;
  const inquiries = rows.slice(0, pageSize);
  res.set("Cache-Control", "no-store").json({
    inquiries,
    next: rows.length > pageSize ? inquiries.at(-1).id : null,
  });
}
router.get("/inquiries", (req, res) => listInquiries(req, res));
router.get("/inquiries/export.csv", requireRole("admin"), (req, res) => listInquiries(req, res, true));

router.get("/shell", async (req, res, next) => {
  try {
    const [overdue, counts, today] = await Promise.all([
      waitingInquiries(true),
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
    const [counts, waiting, queue, impact] = await Promise.all([
      db("vw_staff_dashboard").first(),
      waitingInquiries(false),
      db("field_entries as fe")
        .join("projects as p", "p.project_id", "fe.project_id")
        .join("communities as c", "c.community_id", "p.community_id")
        .where("fe.review_status", "Pending")
        .orderBy("fe.created_at", "asc").orderBy("fe.entry_id", "asc")
        .limit(3)
        .select("fe.entry_id as entryId", "p.project_name as project", "c.community_name as community",
          day("fe.created_at").wrap("(", ") as submitted"),
          db.raw("exists(select 1 from field_entry_revisions r where r.entry_id = fe.entry_id and r.resolution_status = 'Pending') as conflict")),

      // Public headline results: approved data only, each with its "as of" date.
      db("vw_public_impact_metrics")
        .orderBy("metric_type_id")
        .select(
          "metric_name as name", "unit", db.raw("metric_total::float as total"),
          day("as_of_date").wrap("(", ") as \"asOf\"")
        ),

    ]);

    res.json({
      kpis: {
        openInquiries: Number(counts.open_inquiries),
        overdue: Number(counts.overdue_inquiries),
        entriesPending: Number(counts.entries_awaiting_review),
        conflicts: Number(counts.unresolved_conflicts),
      },
      waiting,
      reviewQueue: queue,
      impact,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
