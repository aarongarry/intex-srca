/*
  Field Review API: /api/admin/field-entries

  GET  /                                  every entry with its numbers, photos, consent and
                                          any competing version (newest first)
  GET  /export.csv                        the same entries as a spreadsheet (Admins only)
  POST /:id/approve                       approve a pending entry
  POST /:id/reject      { reason }        reject it; the reason goes back to the field officer
  POST /:id/unapprove   { reason }        undo a mistaken approval: the entry becomes Rejected
  POST /:id/revisions/:revisionId/resolve { keep: "current" | "proposed" }
                                          choose between two versions after a sync conflict
  POST /:id/photos/:mediaId/withdraw     { reason }   take one photo off the public site
  POST /:id/consents/:consentId/withdraw { reason }   record that a person withdrew consent;
                                          everything it covered (their photos, the story)
                                          comes off the public site

  Why approval matters: only APPROVED entries feed the public results (vw_approved_metrics),
  so every number SR&C publishes has been checked by a person.

  Who: Admin, Editor and Viewer can read; Admin and Editor can approve, reject and resolve;
  only Admins can export (brief: exports are an Admin action, and each one is audit-logged).

  Concurrency: two reviewers can open the same entry. Every write locks the row and checks
  it is still Pending first, so the second click gets a clear "already reviewed" message
  instead of silently overwriting the first decision.
*/
const express = require("express");
const { db } = require("../lib/db");
const { requireLogin, requireRole } = require("../middleware/auth");
const { logAudit, clientIp } = require("../lib/audit");
const { consentStateSql } = require("../lib/entry-consent");
const { toCsv, sendCsv } = require("../lib/csv");

const router = express.Router();
const edit = requireRole("admin", "editor");
router.use(requireLogin, requireRole("admin", "editor", "viewer"));

// Formats the front end's ui.js reads: "YYYY-MM-DD" and "YYYY-MM-DDTHH:MM:SS" (UTC).
const ts = (col) => db.raw(`to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS')`);
const day = (col) => db.raw(`to_char(${col}, 'YYYY-MM-DD')`);
const name = (alias) => db.raw(`${alias}.first_name || ' ' || ${alias}.last_name`);

// Entry and revision IDs are UUIDs made by the phone. Reject anything else before it reaches SQL.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
for (const param of ["id", "revisionId"]) {
  router.param(param, (req, res, next, value) => {
    if (!UUID.test(value)) return res.status(400).json({ error: "That entry address isn't valid." });
    next();
  });
}

// Photo IDs are UUIDs too; consent IDs are database integers.
router.param("mediaId", (req, res, next, value) => {
  if (!UUID.test(value)) return res.status(400).json({ error: "That photo address isn't valid." });
  next();
});
router.param("consentId", (req, res, next, value) => {
  if (!/^\d{1,9}$/.test(value)) return res.status(400).json({ error: "That consent address isn't valid." });
  next();
});

function problem(status, message) {
  return Object.assign(new Error(message), { status, expose: true });
}

/* ---------- Reading ---------- */

// Entries plus everything the review drawer shows. One query per related table (not one per
// entry), so the screen costs six small queries however many entries there are.
async function loadEntries() {
  const entries = await db("field_entries as fe")
    .join("projects as p", "p.project_id", "fe.project_id")
    .join("pillars as pl", "pl.pillar_id", "p.pillar_id")
    .join("communities as c", "c.community_id", "p.community_id")
    .join("provinces as pv", "pv.province_id", "c.province_id")
    .join("users as u", "u.user_id", "fe.recorded_by")
    .leftJoin("users as r", "r.user_id", "fe.reviewed_by")
    .orderBy("fe.entry_date", "desc")
    .orderBy("fe.created_at", "desc")
    .limit(500)
    .select(
      "fe.entry_id as id", "fe.project_id as projectId", "p.project_name as project",
      "pl.pillar_name as pillar", "c.community_name as community", "pv.province_name as province",
      "fe.entry_type as type", "fe.notes", "fe.review_status as status", "fe.review_notes as reviewNotes",
      "fe.version_number as version",
      db.raw("fe.latitude::float as lat"), db.raw("fe.longitude::float as lng"),
      day("fe.entry_date").wrap("(", ") as date"),
      ts("fe.reviewed_at").wrap("(", ') as "reviewedAt"'),
      ts("fe.synced_at").wrap("(", ') as "syncedAt"'),
      name("u").wrap("(", ') as "recordedBy"'),
      name("r").wrap("(", ') as "reviewedBy"'),
      db.raw(`${consentStateSql("fe")} as consent`)
    );
  if (!entries.length) return [];
  const ids = entries.map((e) => e.id);

  const [metrics, photos, consents, revisions, voice] = await Promise.all([
    db("field_entry_metrics as fm")
      .join("metric_types as mt", "mt.metric_type_id", "fm.metric_type_id")
      .whereIn("fm.entry_id", ids)
      .orderBy("mt.metric_type_id")
      .select("fm.entry_id", "fm.metric_type_id", "mt.metric_name as name", "mt.unit",
        "mt.aggregation_method as aggregation", db.raw("fm.metric_value::float as value")),

    db("media as m")
      .whereIn("m.entry_id", ids)
      .orderBy("m.uploaded_at")
      .select("m.media_id as id", "m.entry_id", "m.caption", "m.alt_text as alt", "m.shows_people as showsPeople",
        "m.file_bytes as bytes", "m.is_withdrawn as withdrawn", "m.withdrawal_reason as withdrawnReason",
        ts("m.withdrawn_at").wrap("(", ') as "withdrawnAt"'),
        db.raw("exists (select 1 from media_consent mc where mc.media_id = m.media_id) as \"hasConsent\""),
        // A person in the photo withdrew consent: vw_public_media already hides it, so the
        // drawer says so instead of offering a second, pointless withdraw.
        db.raw(`exists (select 1 from media_consent mc join consents c on c.consent_id = mc.consent_id
                        where mc.media_id = m.media_id and c.withdrawn_at is not null) as "consentWithdrawn"`)),

    // Everyone named in the entry: consent attached to the story itself or to any of its photos.
    // Staff-only: these are beneficiaries' names, so this route never feeds an AI service.
    db.raw(`
      select distinct x.entry_id, k.consent_id as id, k.subject_reference as name, k.is_minor as "isMinor",
             k.guardian_name as guardian, k.consent_method as method, k.consent_scope as scope,
             k.withdrawn_at is not null as withdrawn,
             to_char(k.granted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS') as "grantedAt",
             to_char(k.withdrawn_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS') as "withdrawnAt"
      from (select ec.entry_id, ec.consent_id from entry_consent ec where ec.entry_id = any(?::uuid[])
            union
            select m.entry_id, mc.consent_id from media m join media_consent mc on mc.media_id = m.media_id
            where m.entry_id = any(?::uuid[])) x
      join consents k on k.consent_id = x.consent_id
      order by k.subject_reference`, [ids, ids]).then((r) => r.rows),

    db("field_entry_revisions as fr")
      .join("users as s", "s.user_id", "fr.submitted_by")
      .whereIn("fr.entry_id", ids)
      .where("fr.resolution_status", "Pending")
      .orderBy("fr.submitted_at")
      .select("fr.revision_id as id", "fr.entry_id", "fr.base_version as baseVersion",
        "fr.proposed_payload as proposed",
        ts("fr.submitted_at").wrap("(", ') as "submittedAt"'),
        name("s").wrap("(", ') as "submittedBy"')),

    // Voice notes recorded on the phone (field app Check and Save step). Only finished
    // uploads: a half-sent note would just fail to play. The audio itself streams from
    // /media/voice/:id (staff only); here we send what the drawer needs to list them and
    // the transcript staff typed. Staff-only, like the consent names above: a story's
    // voice note can name beneficiaries, so it never goes to an AI service.
    db("voice_notes as v")
      .leftJoin("users as t", "t.user_id", "v.transcribed_by")
      .whereIn("v.entry_id", ids)
      .where("v.upload_complete", true)
      .orderBy("v.created_at")
      .select("v.voice_note_id as id", "v.entry_id", db.raw("v.duration_seconds::float as seconds"),
        "v.transcript",
        ts("v.transcribed_at").wrap("(", ') as "transcribedAt"'),
        db.raw(`case when t.user_id is null then null else t.first_name || ' ' || t.last_name end as "transcribedBy"`)),
  ]);

  const byEntry = (rows) => {
    const map = new Map();
    for (const { entry_id, ...row } of rows) {
      if (!map.has(entry_id)) map.set(entry_id, []);
      map.get(entry_id).push(row);
    }
    return map;
  };
  /*
    Running totals ("Latest" metrics like students supported): the newest approved value IS the
    public total. So before someone approves a pending report, show what it would do to the
    public number, and flag big jumps: a visit count typed as a total ("1" against 977) or an
    extra zero ("9770"). Each pending value is compared with the project's newest approved
    value from OTHER reports.
  */
  const current = new Map(); // "projectId:metricId" → { value, entryId }
  const latestRows = await db.raw(`
    select distinct on (fe.project_id, m.metric_type_id)
           fe.project_id, m.metric_type_id, m.metric_value::float as value, fe.entry_id
    from field_entry_metrics m
    join field_entries fe on fe.entry_id = m.entry_id and fe.review_status = 'Approved'
    join metric_types mt on mt.metric_type_id = m.metric_type_id and mt.aggregation_method = 'Latest'
    where fe.project_id = any(?::int[])
    order by fe.project_id, m.metric_type_id, m.period_end desc, fe.entry_date desc`,
    [[...new Set(entries.map((e) => e.projectId))]]);
  for (const r of latestRows.rows) current.set(r.project_id + ":" + r.metric_type_id, { value: r.value, entryId: r.entry_id });

  function totalChanges(e, rows) {
    if (e.status !== "Pending") return [];
    return rows.filter((r) => r.aggregation === "Latest").map((r) => {
      const now = current.get(e.projectId + ":" + r.metric_type_id);
      if (!now || now.entryId === e.id) return null;
      const big = now.value > 0 && (r.value < now.value * 0.5 || r.value > now.value * 2);
      return now.value === r.value ? null : { name: r.name, unit: r.unit, from: now.value, to: r.value, big };
    }).filter(Boolean);
  }

  const m = byEntry(metrics), p = byEntry(photos), k = byEntry(consents), v = byEntry(revisions), a = byEntry(voice);
  return entries.map((e) => ({
    ...e,
    status: e.status.toLowerCase(), // Pending/Approved/Rejected → pending/approved/rejected
    metrics: m.get(e.id) || [],
    photos: p.get(e.id) || [],
    people: k.get(e.id) || [],
    revisions: v.get(e.id) || [],
    voice: a.get(e.id) || [],
    totalChanges: totalChanges(e, m.get(e.id) || []),
  }));
}

router.get("/", async (req, res) => {
  res.set("Cache-Control", "no-store").json({ entries: await loadEntries() });
});

router.get("/export.csv", requireRole("admin"), async (req, res) => {
  const entries = await loadEntries();
  const csv = toCsv([
    { header: "Entry ID", value: (e) => e.id },
    { header: "Date", value: (e) => e.date },
    { header: "Project", value: (e) => e.project },
    { header: "Pillar", value: (e) => e.pillar },
    { header: "Community", value: (e) => e.community + ", " + e.province },
    { header: "Type", value: (e) => e.type },
    { header: "Recorded by", value: (e) => e.recordedBy },
    { header: "Status", value: (e) => e.status + (e.revisions.length ? " (two versions)" : "") },
    { header: "Reviewed by", value: (e) => e.reviewedBy },
    { header: "Reviewed at (UTC)", value: (e) => e.reviewedAt },
    { header: "Results", value: (e) => e.metrics.map((x) => `${x.name}: ${x.value}`).join("; ") },
    { header: "Photos", value: (e) => e.photos.length },
    // Consent state only, never beneficiaries' names: exports leave the system.
    { header: "Consent", value: (e) => e.consent },
    { header: "Notes", value: (e) => e.notes },
    { header: "Review notes", value: (e) => e.reviewNotes },
  ], entries);
  await logAudit(db, { userId: req.user.id, action: "export", table: "field_entries", record: "Field entries CSV",
    details: { rows: entries.length }, ip: clientIp(req) });
  sendCsv(res, `srca-field-entries-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});

/* ---------- Approve / reject ---------- */

// Lock the entry and check it can still be reviewed. Returns the locked row.
async function lockPending(trx, id) {
  const entry = await trx("field_entries").where("entry_id", id).forUpdate().first("entry_id", "review_status");
  if (!entry) throw problem(404, "That entry no longer exists.");
  if (entry.review_status !== "Pending") {
    throw problem(409, `Someone already ${entry.review_status.toLowerCase()} this entry. Refresh to see the latest.`);
  }
  return entry;
}

router.post("/:id/approve", edit, async (req, res) => {
  await db.transaction(async (trx) => {
    await lockPending(trx, req.params.id);
    // Two versions waiting: approving now would publish numbers nobody has chosen yet.
    if (await trx("field_entry_revisions").where({ entry_id: req.params.id, resolution_status: "Pending" }).first()) {
      throw problem(409, "This entry has two versions. Choose which one to keep before approving it.");
    }
    await trx("field_entries").where("entry_id", req.params.id).update({
      review_status: "Approved", reviewed_by: req.user.id, reviewed_at: trx.fn.now(),
      review_notes: null, updated_at: trx.fn.now(),
    });
    await logAudit(trx, { userId: req.user.id, action: "approve", table: "field_entries", record: req.params.id,
      details: { review_status: "Approved" }, ip: clientIp(req) });
  });
  res.json({ ok: true });
});

router.post("/:id/reject", edit, async (req, res) => {
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (!reason || reason.length > 2000 || reason.includes("\0")) {
    return res.status(400).json({ error: "Add a reason (up to 2,000 characters) so the entry can be fixed in the field." });
  }
  await db.transaction(async (trx) => {
    await lockPending(trx, req.params.id);
    await trx("field_entries").where("entry_id", req.params.id).update({
      review_status: "Rejected", reviewed_by: req.user.id, reviewed_at: trx.fn.now(),
      review_notes: reason, updated_at: trx.fn.now(),
    });
    await logAudit(trx, { userId: req.user.id, action: "reject", table: "field_entries", record: req.params.id,
      details: { review_status: "Rejected", reason }, ip: clientIp(req) });
  });
  res.json({ ok: true });
});

/*
  Undo an approval. A report approved by mistake (a typo, a test entry, the wrong project)
  needs to come back off the public site without someone running SQL. The public results,
  photos and map counts all read only Approved entries (vw_approved_metrics, vw_public_media),
  so switching it to Rejected removes it everywhere on the next page load.

  Why Rejected and not back to Pending: the report was checked and found wrong, and the field
  officer should see why (the reason goes back to them, like any rejection). Nothing is deleted,
  and the audit log keeps both decisions: who approved it, then who undid it and why.
*/
router.post("/:id/unapprove", edit, async (req, res) => {
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (!reason || reason.length > 2000 || reason.includes("\0")) {
    return res.status(400).json({ error: "Add a reason (up to 2,000 characters) so everyone knows why it came off the site." });
  }
  await db.transaction(async (trx) => {
    const entry = await trx("field_entries").where("entry_id", req.params.id).forUpdate().first("entry_id", "review_status");
    if (!entry) throw problem(404, "That entry no longer exists.");
    if (entry.review_status !== "Approved") {
      throw problem(409, `This entry is ${entry.review_status.toLowerCase()}, not approved. Refresh to see the latest.`);
    }
    await trx("field_entries").where("entry_id", entry.entry_id).update({
      review_status: "Rejected", reviewed_by: req.user.id, reviewed_at: trx.fn.now(),
      review_notes: reason, updated_at: trx.fn.now(),
    });
    await logAudit(trx, { userId: req.user.id, action: "unapprove", table: "field_entries", record: entry.entry_id,
      details: { review_status: "Rejected", was: "Approved", reason }, ip: clientIp(req) });
  });
  res.json({ ok: true });
});

/* ---------- Sync conflicts ---------- */

// The phone's version is stored whole in proposed_payload:
//   { entry_date: "YYYY-MM-DD" | null, notes: string | null, metrics: { "<metric name>": number } }
// null means "the phone didn't change this field".
function readPayload(payload) {
  const out = { entryDate: null, notes: null, metrics: [] };
  if (!payload || typeof payload !== "object") throw problem(422, "The phone's version can't be read. Keep the current version instead.");
  if (payload.entry_date != null) {
    if (typeof payload.entry_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(payload.entry_date)) {
      throw problem(422, "The phone's version has an unreadable date. Keep the current version instead.");
    }
    out.entryDate = payload.entry_date;
  }
  if (payload.notes != null) out.notes = String(payload.notes).slice(0, 10000);
  for (const [metric, value] of Object.entries(payload.metrics || {})) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      throw problem(422, `The phone's value for "${metric}" isn't a valid number. Keep the current version instead.`);
    }
    out.metrics.push({ name: metric, value });
  }
  return out;
}

router.post("/:id/revisions/:revisionId/resolve", edit, async (req, res) => {
  const keep = req.body?.keep;
  if (keep !== "current" && keep !== "proposed") {
    return res.status(400).json({ error: "Choose which version to keep." });
  }
  await db.transaction(async (trx) => {
    /* Any review status, not just Pending. A fix sent from a phone AFTER the office approved or
       rejected the report is also stored as a second version (routes/field.js), and it has to be
       resolvable too, or it sits forever where nobody can see it (Dec 4: the dashboard counted 4
       such versions that Field Review couldn't show). Keeping the phone's version on an approved
       report changes the published numbers at once, which is what the reviewer is choosing. */
    const entry = await trx("field_entries").where("entry_id", req.params.id).forUpdate().first("entry_id");
    if (!entry) throw problem(404, "That entry no longer exists.");
    const revision = await trx("field_entry_revisions")
      .where({ revision_id: req.params.revisionId, entry_id: req.params.id })
      .forUpdate().first("revision_id", "resolution_status", "proposed_payload");
    if (!revision) throw problem(404, "That version no longer exists.");
    if (revision.resolution_status !== "Pending") throw problem(409, "Someone already chose a version. Refresh to see the latest.");

    let details = { kept: keep };
    if (keep === "proposed") {
      const proposed = readPayload(revision.proposed_payload);
      const entry = await trx("field_entries").where("entry_id", req.params.id)
        .first("notes", trx.raw("to_char(entry_date, 'YYYY-MM-DD') as entry_date"));
      const before = { notes: entry.notes, entry_date: entry.entry_date, metrics: {} };
      const changes = { version_number: trx.raw("version_number + 1"), updated_at: trx.fn.now() };
      if (proposed.notes !== null) changes.notes = proposed.notes;
      if (proposed.entryDate !== null) changes.entry_date = proposed.entryDate;
      await trx("field_entries").where("entry_id", req.params.id).update(changes);

      const periodDay = proposed.entryDate || entry.entry_date;
      for (const metric of proposed.metrics) {
        const type = await trx("metric_types").where("metric_name", metric.name).first("metric_type_id");
        if (!type) throw problem(422, `The phone's version uses an unknown result type ("${metric.name}"). Keep the current version instead.`);
        const old = await trx("field_entry_metrics")
          .where({ entry_id: req.params.id, metric_type_id: type.metric_type_id }).first("metric_value");
        before.metrics[metric.name] = old ? Number(old.metric_value) : null;
        if (old) {
          await trx("field_entry_metrics").where({ entry_id: req.params.id, metric_type_id: type.metric_type_id })
            .update({ metric_value: metric.value });
        } else {
          await trx("field_entry_metrics").insert({ entry_id: req.params.id, metric_type_id: type.metric_type_id,
            metric_value: metric.value, period_start: periodDay, period_end: periodDay });
        }
      }
      // Keep what was replaced, so the version not kept can still be traced in the audit log.
      details = { kept: keep, before, after: revision.proposed_payload };
    } else {
      details = { kept: keep, discarded: revision.proposed_payload };
    }

    await trx("field_entry_revisions").where("revision_id", req.params.revisionId).update({
      resolution_status: keep === "proposed" ? "Accepted" : "Rejected",
      resolved_by: req.user.id, resolved_at: trx.fn.now(),
    });
    await logAudit(trx, { userId: req.user.id, action: "resolve", table: "field_entries", record: req.params.id,
      details, ip: clientIp(req) });
  });
  res.json({ ok: true });
});

/* ---------- Withdrawing consent and photos ----------
  Brief: "each story and photo records who gave consent and when. Staff can withdraw an item
  and it comes off the public site." The public site already reads photos only through
  vw_public_media and stories only through vw_published_content, and both views skip anything
  withdrawn or covered by a withdrawn consent. So withdrawing is just marking the row: there is
  no second copy to clean up, and it takes effect on the next page load.

  Nothing is deleted. The consent record, the photo and who withdrew it (with the reason) stay
  for the audit trail, which is what SR&C needs if a family later asks "did you take it down?".
  Withdrawal works whatever the entry's review status: a family can change their mind before
  the report is even approved.

  Admin and Editor only (same as approving), and both actions are audit-logged.
*/
function withdrawReason(req) {
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (!reason || reason.length > 1000 || reason.includes("\0")) {
    throw problem(400, "Add a short reason (up to 1,000 characters), for example \"Family asked for it to be removed\".");
  }
  return reason;
}

router.post("/:id/photos/:mediaId/withdraw", edit, async (req, res) => {
  const reason = withdrawReason(req);
  await db.transaction(async (trx) => {
    // The photo must belong to this entry, so a crafted URL can't reach another entry's photo.
    const photo = await trx("media").where({ media_id: req.params.mediaId, entry_id: req.params.id })
      .forUpdate().first("media_id", "is_withdrawn");
    if (!photo) throw problem(404, "That photo isn't part of this entry.");
    if (photo.is_withdrawn) throw problem(409, "This photo was already withdrawn.");
    await trx("media").where("media_id", photo.media_id).update({
      is_withdrawn: true, withdrawn_at: trx.fn.now(), withdrawn_by: req.user.id, withdrawal_reason: reason,
    });
    await logAudit(trx, { userId: req.user.id, action: "withdraw", table: "media", record: photo.media_id,
      details: { entry_id: req.params.id, reason }, ip: clientIp(req) });
  });
  res.json({ ok: true });
});

router.post("/:id/consents/:consentId/withdraw", edit, async (req, res) => {
  const reason = withdrawReason(req);
  await db.transaction(async (trx) => {
    // The consent must be linked to this entry: to the story itself or to one of its photos.
    const linked = await trx.raw(`
      select 1 from entry_consent where entry_id = ? and consent_id = ?
      union
      select 1 from media m join media_consent mc on mc.media_id = m.media_id
      where m.entry_id = ? and mc.consent_id = ?`,
      [req.params.id, req.params.consentId, req.params.id, req.params.consentId]);
    if (!linked.rows.length) throw problem(404, "That person isn't part of this entry.");
    const consent = await trx("consents").where("consent_id", req.params.consentId).forUpdate()
      .first("consent_id", "withdrawn_at");
    if (consent.withdrawn_at) throw problem(409, "This consent was already withdrawn.");
    // greatest(): the table requires withdrawn_at >= granted_at, and granted_at comes from the
    // phone's clock, which can run a few minutes fast.
    await trx("consents").where("consent_id", consent.consent_id)
      .update({ withdrawn_at: trx.raw("greatest(now(), granted_at)") });
    // The reason lives in the audit log (consents has no reason column). The person's name is
    // deliberately left out of the log details: the ID is enough to trace it.
    await logAudit(trx, { userId: req.user.id, action: "withdraw", table: "consents", record: String(consent.consent_id),
      details: { entry_id: req.params.id, reason }, ip: clientIp(req) });
  });
  res.json({ ok: true });
});

// Last, so it catches errors from every route above.
// Errors thrown with problem(): send the plain message. Anything else goes to the app's handler.
router.use((err, req, res, next) => {
  if (err.expose) return res.status(err.status).json({ error: err.message });
  next(err);
});

module.exports = router;
