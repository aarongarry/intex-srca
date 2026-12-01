/*
  Audit Log API: /api/admin/audit

  GET /?user=<id>&action=<action>&before=<audit id>   50 rows at a time, newest first
  GET /export.csv?user=&action=                         the filtered log as a spreadsheet (Admins only)

  The log is read-only on purpose: there is no route that edits or deletes audit rows, so
  "who changed what" can't be rewritten after the fact.

  IP addresses are stored for security review but not sent to the screen: board members
  with the Viewer role can read the log, and they don't need staff members' IPs.
*/
const express = require("express");
const { db } = require("../lib/db");
const { requireLogin, requireRole } = require("../middleware/auth");
const { logAudit, clientIp } = require("../lib/audit");
const { toCsv, sendCsv } = require("../lib/csv");

const router = express.Router();
router.use(requireLogin, requireRole("admin", "editor", "viewer"));

const PAGE = 50;
const ts = (col) => db.raw(`to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS')`);
const isId = (v) => typeof v === "string" && /^[1-9]\d{0,17}$/.test(v);

// Filters shared by the screen and the export. Bad values are a 400, not silently ignored,
// so a mistyped link can't show an unfiltered log that looks filtered.
function filtered(req) {
  const { user, action, before } = req.query;
  if ((user !== undefined && !isId(user)) || (before !== undefined && !isId(before)) ||
      (action !== undefined && (typeof action !== "string" || !/^[a-z_-]{1,50}$/.test(action)))) {
    throw Object.assign(new Error("Those filters aren't valid."), { status: 400, expose: true });
  }
  const query = db("audit_logs as a").leftJoin("users as u", "u.user_id", "a.user_id")
    .select("a.audit_id as id", "a.user_id as userId", "a.action", "a.table_name as table",
      "a.record_identifier as record", "a.details",
      // A readable name for the record, where one exists (entry and project IDs alone mean
      // nothing to a board member reading the log).
      db.raw(`case a.table_name
          when 'field_entries' then (select p.project_name from field_entries fe join projects p on p.project_id = fe.project_id
                                     where fe.entry_id::text = a.record_identifier)
          when 'projects' then (select p.project_name from projects p where p.project_id::text = a.record_identifier)
          when 'accounts' then (select x.account_name from accounts x where x.account_id::text = a.record_identifier)
          when 'contacts' then (select c.first_name || ' ' || c.last_name from contacts c where c.contact_id::text = a.record_identifier)
        end as "recordName"`),
      db.raw("coalesce(u.first_name || ' ' || u.last_name, 'System') as who"),
      ts("a.created_at").wrap("(", ") as at"))
    .orderBy("a.audit_id", "desc");
  if (user) query.where("a.user_id", Number(user));
  if (action) query.where("a.action", action);
  return { query, before };
}

router.get("/", async (req, res) => {
  const { query, before } = filtered(req);
  if (before) query.where("a.audit_id", "<", before);
  const [rows, people, actions] = await Promise.all([
    query.limit(PAGE + 1),
    // Only people who appear in the log, for the "Who" filter.
    db("users as u").whereExists(db("audit_logs as a").whereRaw("a.user_id = u.user_id"))
      .orderBy("u.first_name").select("u.user_id as id", db.raw("u.first_name || ' ' || u.last_name as name")),
    db("audit_logs").distinct("action").orderBy("action").pluck("action"),
  ]);
  const entries = rows.slice(0, PAGE);
  res.set("Cache-Control", "no-store").json({
    entries,
    next: rows.length > PAGE ? entries.at(-1).id : null,
    people,
    actions,
  });
});

router.get("/export.csv", requireRole("admin"), async (req, res) => {
  const { query } = filtered(req);
  const rows = await query.limit(20000);
  const csv = toCsv([
    { header: "When (UTC)", value: (r) => r.at },
    { header: "Who", value: (r) => r.who },
    { header: "Action", value: (r) => r.action },
    { header: "Table", value: (r) => r.table },
    { header: "Record", value: (r) => r.record },
    { header: "Record name", value: (r) => r.recordName },
    { header: "Details", value: (r) => (r.details ? JSON.stringify(r.details) : "") },
  ], rows);
  await logAudit(db, { userId: req.user.id, action: "export", table: "audit_logs", record: "Audit log CSV",
    details: { rows: rows.length, filters: { user: req.query.user || null, action: req.query.action || null } },
    ip: clientIp(req) });
  sendCsv(res, `srca-audit-log-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});

router.use((err, req, res, next) => {
  if (err.expose) return res.status(err.status).json({ error: err.message });
  next(err);
});

module.exports = router;
