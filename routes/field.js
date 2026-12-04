/*
  Field app API: /api/field/*   (used by public/field/, the phone app for field staff)

  GET  /api/field/setup            → who I am + the projects and questions the phone needs offline
  POST /api/field/entries          → send one report recorded on the phone (safe to resend)
  PUT  /api/field/media/:id        → upload one photo file (raw JPEG body; ?part=thumb for the small copy)
  PUT  /api/field/voice/:id        → upload one voice note (raw audio body)
  PUT  /api/field/voice/:id/transcript → office staff type what a voice note says (Admin/Editor)
  GET  /api/field/entries          → my recent reports and where each one stands
  GET  /api/field/entries/:id      → one of my reports, for fixing a mistake
  PUT  /api/field/entries/:id      → fix a report that hasn't been approved yet

  Design rules, because phones in the provinces lose signal mid-request all the time:
  - Every report, photo and consent record gets its ID on the phone (a UUID). If the phone
    sends the same report twice (it never got our "OK"), the second copy is recognised and
    ignored. That's how "nothing lost or duplicated" is guaranteed.
  - A report and its photos travel separately: first the small report (a few KB), then each
    photo one at a time. A dropped connection only costs the one photo in flight.
  - Nothing is ever silently overwritten. A fix sent for a report that someone else has
    changed (or the office already approved) is stored as a second version for a
    reviewer to choose from (field_entry_revisions).

  Who can use it: Field Staff, plus Admins and Editors (they sometimes visit projects too).
*/
const express = require("express");
const { db } = require("../lib/db");
const storage = require("../lib/storage");
const { requireLogin, requireRole } = require("../middleware/auth");
const { logAudit, clientIp } = require("../lib/audit");

const router = express.Router();
router.use(requireLogin, requireRole("field", "admin", "editor"));

/* ---------- Input checks ---------- */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid = (v) => typeof v === "string" && UUID.test(v);
const ENTRY_TYPES = ["Project visit", "People served", "Business update", "Success story"];
const CONSENT_METHODS = ["Written form", "Verbal (recorded by staff)"];
const MAX_PHOTO_BYTES = 3 * 1024 * 1024; // phones shrink photos to ~350–700 KB; 3 MB is a generous ceiling
const MAX_VOICE_BYTES = 2 * 1024 * 1024; // 2 minutes at 16 kbit/s is ~240 KB; 2 MB leaves room
const VOICE_TYPES = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a" };

function isDate(v) {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v && v >= "2020-01-01";
}
// Phones in Honiara are ~18 hours ahead of Utah, so "today" on the phone can be tomorrow here.
function notFuture(v) {
  return v <= new Date(Date.now() + 36 * 3600 * 1000).toISOString().slice(0, 10);
}
const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : NaN);

/* ---------- Which numbers each project collects ----------
   From project_metrics if staff have set it; otherwise defaults that fit the pillar, so a
   brand-new project works on the phone straight away. */
const DEFAULT_METRICS = {
  business: ["Employees", "Hours worked", "Monthly revenue", "Monthly expenses"],
  "Education": ["Students supported", "People served"],
  "Basic Human Needs": ["WASH stations completed", "People with clean water", "Homes repaired", "Food support recipients", "People served"],
  "Job Creation": ["People served"],
};

async function projectsWithMetrics(conn, projectId) {
  let q = conn("projects as p")
    .join("pillars as pl", "pl.pillar_id", "p.pillar_id")
    .join("communities as c", "c.community_id", "p.community_id")
    .join("provinces as pv", "pv.province_id", "c.province_id")
    .leftJoin("businesses as b", "b.project_id", "p.project_id")
    .whereIn("p.status", ["Planned", "Active", "On hold"])
    .orderBy("p.project_name")
    .select(
      "p.project_id as id", "p.project_name as name", "pl.pillar_name as pillar",
      "c.community_name as community", "pv.province_name as province",
      db.raw("p.latitude::float as lat"), db.raw("p.longitude::float as lng"),
      db.raw("(b.project_id is not null) as \"isBusiness\""), "b.currency_code as currency"
    );
  if (projectId) q = q.where("p.project_id", projectId);
  /*
    Running totals ("Latest" metrics: students supported, food support recipients, employees):
    the public site shows each project's MOST RECENT approved value, so a report saying "1"
    replaces a total of 977. The phone gets each project's last approved total so the form
    can say "Last approved: 977. Leave empty if it hasn't changed" instead of inviting a
    visit count. Counts that add up ("Sum" metrics) don't need this.
  */
  const [projects, mapped, types, totals] = await Promise.all([
    q,
    conn("project_metrics").orderBy("sort_order").select("project_id", "metric_type_id"),
    conn("metric_types").select("metric_type_id", "metric_name"),
    conn.raw(`
      select distinct on (fe.project_id, m.metric_type_id)
             fe.project_id, m.metric_type_id, m.metric_value::float as value,
             to_char(fe.entry_date, 'YYYY-MM-DD') as as_of
      from field_entry_metrics m
      join field_entries fe on fe.entry_id = m.entry_id and fe.review_status = 'Approved'
      join metric_types mt on mt.metric_type_id = m.metric_type_id and mt.aggregation_method = 'Latest'
      order by fe.project_id, m.metric_type_id, m.period_end desc, fe.entry_date desc`).then((r) => r.rows),
  ]);
  const idByName = Object.fromEntries(types.map((t) => [t.metric_name, t.metric_type_id]));
  for (const p of projects) {
    const own = mapped.filter((m) => m.project_id === p.id).map((m) => m.metric_type_id);
    p.metricIds = own.length
      ? own
      : (p.isBusiness ? DEFAULT_METRICS.business : DEFAULT_METRICS[p.pillar] || ["People served"])
          .map((n) => idByName[n]).filter(Boolean);
    // { "<metric id>": { value, asOf } } for this project's running totals.
    p.totals = Object.fromEntries(totals.filter((t) => t.project_id === p.id)
      .map((t) => [t.metric_type_id, { value: t.value, asOf: t.as_of }]));
  }
  return projects;
}

/* ---------- GET /setup: everything the phone needs to work offline ---------- */
router.get("/setup", async (req, res, next) => {
  try {
    const [projects, metricTypes] = await Promise.all([
      projectsWithMetrics(db),
      db("metric_types").orderBy("metric_type_id")
        .select("metric_type_id as id", "metric_name as name", "unit", "description",
          "aggregation_method as aggregation"), // "Latest" = running total, "Sum" = adds up
    ]);
    res.set("Cache-Control", "no-store").json({ me: req.user, projects, metricTypes, serverTime: new Date().toISOString() });
  } catch (err) {
    next(err);
  }
});

/* ---------- POST /entries: receive one report from the phone ---------- */

// Checks a report and returns { error } or the cleaned-up values to save.
async function validateReport(body, project) {
  const type = body.entryType;
  if (!ENTRY_TYPES.includes(type)) return { error: "Unknown report type." };
  if (!isDate(body.entryDate) || !notFuture(body.entryDate)) return { error: "Check the date of the report." };
  if (type === "Business update" && !project.isBusiness) return { error: "Business numbers can only be sent for a business." };

  const notes = text(body.notes, 4000);

  // Voice notes: metadata now, the recording later (like photos).
  const voice = [];
  for (const vn of Array.isArray(body.voiceNotes) ? body.voiceNotes.slice(0, 3) : []) {
    if (!isUuid(vn.voiceId) || !VOICE_TYPES[vn.mimeType]) return { error: "A voice note couldn't be read. Record it again." };
    const secs = num(vn.seconds);
    voice.push({ id: vn.voiceId, mime: vn.mimeType, seconds: secs >= 0 && secs <= 600 ? Math.round(secs) : null });
  }
  if (type === "Success story" && notes.length < 10 && !voice.length) {
    return { error: "Write the story or record it as a voice note." };
  }

  // Metrics: only the ones this project collects, positive numbers, sensible periods.
  const metrics = [];
  for (const m of Array.isArray(body.metrics) ? body.metrics.slice(0, 20) : []) {
    const id = Number(m.metricTypeId), value = num(m.value);
    if (!project.metricIds.includes(id)) return { error: "One of the numbers doesn't belong to this project." };
    if (!(value >= 0 && value <= 1e9)) return { error: "Numbers must be 0 or more." };
    const start = isDate(m.periodStart) ? m.periodStart : body.entryDate;
    const end = isDate(m.periodEnd) ? m.periodEnd : body.entryDate;
    if (end < start) return { error: "Check the month for the business numbers." };
    if (metrics.some((x) => x.metric_type_id === id)) continue; // ignore a duplicate question
    metrics.push({ metric_type_id: id, metric_value: Math.round(value * 100) / 100, period_start: start, period_end: end });
  }
  if ((type === "People served" || type === "Business update") && !metrics.length) {
    return { error: "Enter at least one number." };
  }

  // Consent: one record per person. Children need a guardian.
  const consents = [];
  for (const c of Array.isArray(body.consents) ? body.consents.slice(0, 30) : []) {
    const name = text(c.name, 150), guardian = text(c.guardianName, 150);
    if (!isUuid(c.consentId) || !name) return { error: "Each person needs a name." };
    if (c.isMinor === true && !guardian) return { error: `${name} is under 18, so a parent or guardian must agree.` };
    if (!CONSENT_METHODS.includes(c.method)) return { error: "Choose how each person agreed." };
    consents.push({ id: c.consentId, name, isMinor: c.isMinor === true, guardian: c.isMinor === true ? guardian : null,
      method: c.method, grantedAt: typeof c.grantedAt === "string" && !Number.isNaN(Date.parse(c.grantedAt)) ? c.grantedAt : new Date().toISOString() });
  }
  if (type === "Success story" && !consents.length) return { error: "A story needs the person's consent." };
  const consentIds = new Set(consents.map((c) => c.id));

  // Photos: metadata now, the file later. Photos with people must name who agreed.
  const photos = [];
  for (const p of Array.isArray(body.photos) ? body.photos.slice(0, 10) : []) {
    if (!isUuid(p.mediaId)) return { error: "Photo ID is missing." };
    const people = p.showsPeople === true;
    const linked = (Array.isArray(p.consentIds) ? p.consentIds : []).filter((id) => consentIds.has(id));
    if (people && !linked.length) return { error: "A photo with people needs the consent of each person in it." };
    photos.push({ id: p.mediaId, people, linked,
      caption: text(p.caption, 300) || null,
      alt: text(p.altText, 250) || `Photo from ${project.name}, ${project.community}`,
      width: Number.isInteger(p.width) ? p.width : null, height: Number.isInteger(p.height) ? p.height : null });
  }

  // Location: the phone's GPS, or the project's own pin when the phone couldn't get a fix.
  let lat = num(body.latitude), lng = num(body.longitude);
  let source = body.locationSource === "Project" ? "Project" : "GPS";
  if (source === "GPS" && !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) source = "Project";
  if (source === "Project") { lat = project.lat; lng = project.lng; }
  const accuracy = source === "GPS" && num(body.gpsAccuracy) >= 0 ? Math.min(Math.round(body.gpsAccuracy * 10) / 10, 9999999) : null;

  return { type, notes, metrics, consents, photos, voice, lat, lng, source, accuracy };
}

router.post("/entries", async (req, res, next) => {
  try {
    const body = req.body || {};
    if (!isUuid(body.entryId)) return res.status(400).json({ error: "Report ID is missing." });
    const projectId = Number(body.projectId);
    const [project] = Number.isInteger(projectId) ? await projectsWithMetrics(db, projectId) : [];
    if (!project) return res.status(400).json({ error: "That project isn't available any more. Choose another project." });

    const v = await validateReport(body, project);
    if (v.error) return res.status(400).json({ error: v.error });

    const result = await db.transaction(async (trx) => {
      // Already received? (The phone resent it because our reply got lost.) Don't save it twice.
      const existing = await trx("field_entries").where({ entry_id: body.entryId }).first("recorded_by");
      if (existing) {
        if (existing.recorded_by !== req.user.id) return { conflict: true };
        return { duplicate: true };
      }

      const recordedAt = Date.parse(body.recordedAt);
      await trx("field_entries").insert({
        entry_id: body.entryId,
        project_id: project.id,
        recorded_by: req.user.id,
        entry_type: v.type,
        entry_date: body.entryDate,
        latitude: v.lat,
        longitude: v.lng,
        gps_accuracy_m: v.accuracy,
        location_source: v.source,
        notes: v.notes || null,
        // When the worker actually saved it on the phone (may be days ago), not when it arrived.
        created_at: Number.isFinite(recordedAt) && recordedAt <= Date.now() + 60000 ? new Date(recordedAt) : db.fn.now(),
      });
      if (v.metrics.length) await trx("field_entry_metrics").insert(v.metrics.map((m) => ({ ...m, entry_id: body.entryId })));

      // Consent records. client_uuid makes a resent record a no-op instead of a second copy.
      const inPhotos = new Set(v.photos.flatMap((p) => p.linked));
      const consentDbId = {};
      for (const c of v.consents) {
        const scope = v.type === "Success story" ? (inPhotos.has(c.id) ? "Photo and story" : "Story") : "Photo";
        const [row] = await trx("consents")
          .insert({ client_uuid: c.id, subject_reference: c.name, is_minor: c.isMinor, guardian_name: c.guardian,
            consent_method: c.method, consent_scope: scope, granted_at: c.grantedAt, recorded_by: req.user.id })
          .onConflict("client_uuid").merge(["subject_reference"]) // returns the row either way
          .returning("consent_id");
        consentDbId[c.id] = row.consent_id;
      }
      if (v.type === "Success story") {
        await trx("entry_consent").insert(v.consents.map((c) => ({ entry_id: body.entryId, consent_id: consentDbId[c.id] })))
          .onConflict().ignore();
      }

      // Photo records now; the files follow (upload_complete stays false until they arrive).
      for (const p of v.photos) {
        await trx("media").insert({
          media_id: p.id, entry_id: body.entryId, project_id: project.id,
          storage_key: `field/${p.id.toLowerCase()}.jpg`, caption: p.caption, alt_text: p.alt,
          shows_people: p.people, width_px: p.width, height_px: p.height,
          uploaded_by: req.user.id, upload_complete: false,
        }).onConflict("media_id").ignore();
        if (p.linked.length) {
          await trx("media_consent").insert(p.linked.map((id) => ({ media_id: p.id, consent_id: consentDbId[id] })))
            .onConflict().ignore();
        }
      }

      for (const vn of v.voice) {
        await trx("voice_notes").insert({
          voice_note_id: vn.id, entry_id: body.entryId, storage_key: `voice/${vn.id.toLowerCase()}.${VOICE_TYPES[vn.mime]}`,
          mime_type: vn.mime, duration_seconds: vn.seconds, uploaded_by: req.user.id,
        }).onConflict("voice_note_id").ignore();
      }

      await logAudit(trx, { userId: req.user.id, action: "insert", table: "field_entries", record: body.entryId,
        details: { project: project.name, type: v.type, photos: v.photos.length, voiceNotes: v.voice.length, location: v.source }, ip: clientIp(req) });
      return { created: true };
    });

    if (result.conflict) return res.status(409).json({ error: "This report ID belongs to someone else." });
    // Tell the phone which files we still need (all of them, or what's left after a retry).
    const [waiting, voiceWaiting] = await Promise.all([
      db("media").where({ entry_id: body.entryId, upload_complete: false }).pluck("media_id"),
      db("voice_notes").where({ entry_id: body.entryId, upload_complete: false }).pluck("voice_note_id"),
    ]);
    res.status(result.created ? 201 : 200).json({ entryId: body.entryId, received: true, photosNeeded: waiting, voiceNeeded: voiceWaiting });
  } catch (err) {
    next(err);
  }
});

/* ---------- PUT /media/:id: one photo file (raw JPEG) ---------- */
router.put("/media/:id", express.raw({ type: "image/jpeg", limit: MAX_PHOTO_BYTES }), async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!isUuid(id)) return res.status(400).json({ error: "Invalid photo ID." });
    const buf = req.body;
    // Real JPEGs start with FF D8 FF. Reject anything else (no scripts or other files disguised as photos).
    if (!Buffer.isBuffer(buf) || buf.length < 100 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
      return res.status(400).json({ error: "That isn't a JPEG photo." });
    }
    const media = await db("media").where({ media_id: id }).first("media_id", "uploaded_by", "storage_key");
    if (!media) return res.status(404).json({ error: "Send the report before its photos." });
    if (media.uploaded_by !== req.user.id) return res.status(403).json({ error: "This photo belongs to someone else's report." });

    const thumb = req.query.part === "thumb";
    const key = thumb ? media.storage_key.replace(/\.jpg$/, "-thumb.jpg") : media.storage_key;
    await storage.save(key, buf); // same name every time, so a re-upload simply replaces it
    await db("media").where({ media_id: id }).update(
      thumb ? { thumbnail_key: key } : { upload_complete: true, file_bytes: buf.length, uploaded_at: db.fn.now() }
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ---------- PUT /voice/:id: one voice note (raw audio) ---------- */
// First bytes of each audio format, so a file pretending to be audio is refused.
function looksLikeAudio(buf, mime) {
  if (!Buffer.isBuffer(buf) || buf.length < 100) return false;
  if (mime === "audio/webm") return buf.readUInt32BE(0) === 0x1a45dfa3;           // EBML (WebM)
  if (mime === "audio/ogg") return buf.toString("ascii", 0, 4) === "OggS";
  if (mime === "audio/mp4") return buf.toString("ascii", 4, 8) === "ftyp";
  return false;
}
router.put("/voice/:id", express.raw({ type: Object.keys(VOICE_TYPES), limit: MAX_VOICE_BYTES }), async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!isUuid(id)) return res.status(400).json({ error: "Invalid voice note ID." });
    const note = await db("voice_notes").where({ voice_note_id: id }).first("uploaded_by", "storage_key", "mime_type");
    if (!note) return res.status(404).json({ error: "Send the report before its voice notes." });
    if (note.uploaded_by !== req.user.id) return res.status(403).json({ error: "This voice note belongs to someone else's report." });
    if (!looksLikeAudio(req.body, note.mime_type)) return res.status(400).json({ error: "That isn't a voice recording." });
    await storage.save(note.storage_key, req.body);
    await db("voice_notes").where({ voice_note_id: id }).update({ upload_complete: true, file_bytes: req.body.length });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ---------- PUT /voice/:id/transcript: office staff write what was said ---------- */
router.put("/voice/:id/transcript", requireRole("admin", "editor"), async (req, res, next) => {
  try {
    if (!isUuid(req.params.id)) return res.status(400).json({ error: "Invalid voice note ID." });
    const transcript = text((req.body || {}).transcript, 8000);
    const count = await db("voice_notes").where({ voice_note_id: req.params.id }).update(transcript
      ? { transcript, transcribed_by: req.user.id, transcribed_at: db.fn.now() }
      : { transcript: null, transcribed_by: null, transcribed_at: null });
    if (!count) return res.status(404).json({ error: "Voice note not found." });
    await logAudit(db, { userId: req.user.id, action: "update", table: "voice_notes", record: req.params.id, ip: clientIp(req) });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ---------- GET /entries: my recent reports ---------- */
router.get("/entries", async (req, res, next) => {
  try {
    const rows = await db("field_entries as fe")
      .join("projects as p", "p.project_id", "fe.project_id")
      .where("fe.recorded_by", req.user.id)
      .where("fe.created_at", ">=", db.raw("now() - interval '90 days'"))
      .orderBy("fe.created_at", "desc")
      .limit(200)
      .select(
        "fe.entry_id as id", "p.project_name as project", "fe.entry_type as type",
        db.raw("to_char(fe.entry_date, 'YYYY-MM-DD') as date"), "fe.review_status as status",
        "fe.review_notes as reviewNotes", "fe.version_number as version",
        db.raw("(select count(*)::int from media m where m.entry_id = fe.entry_id) as photos"),
        db.raw(`(select count(*)::int from media m where m.entry_id = fe.entry_id and not m.upload_complete)
              + (select count(*)::int from voice_notes v where v.entry_id = fe.entry_id and not v.upload_complete) as "photosMissing"`),
        db.raw(`exists (select 1 from field_entry_revisions r where r.entry_id = fe.entry_id
                         and r.resolution_status = 'Pending') as "fixWaiting"`),
        // What was reported, so the worker can read it back on the phone (even offline,
        // because sync.js keeps this list). Kept small for slow connections: the note is
        // cut to 500 characters here (the full note is still in the database), and the
        // numbers come as [{ name, value, unit }] in the same order as the report form.
        db.raw("left(fe.notes, 500) as notes"),
        db.raw(`(select count(*)::int from voice_notes v where v.entry_id = fe.entry_id) as voice`),
        db.raw(`(select coalesce(json_agg(json_build_object('name', mt.metric_name,
                    'value', fm.metric_value::float, 'unit', mt.unit) order by mt.metric_type_id), '[]'::json)
                   from field_entry_metrics fm join metric_types mt on mt.metric_type_id = fm.metric_type_id
                  where fm.entry_id = fe.entry_id) as metrics`)
      );
    res.set("Cache-Control", "no-store").json({ entries: rows });
  } catch (err) {
    next(err);
  }
});

/* ---------- GET /entries/:id: one report, to fix it ---------- */
async function loadOwnEntry(req, res) {
  const id = req.params.id;
  if (!isUuid(id)) { res.status(400).json({ error: "Invalid report ID." }); return null; }
  const entry = await db("field_entries").where({ entry_id: id })
    .first("entry_id", "project_id", "recorded_by", "entry_type", "review_status", "version_number", "notes",
      db.raw("to_char(entry_date, 'YYYY-MM-DD') as entry_date"));
  if (!entry) { res.status(404).json({ error: "Report not found." }); return null; }
  // Field staff can only see their own reports; admins/editors can see anyone's.
  if (req.user.role === "field" && entry.recorded_by !== req.user.id) {
    res.status(403).json({ error: "This isn't your report." }); return null;
  }
  return entry;
}

router.get("/entries/:id", async (req, res, next) => {
  try {
    const entry = await loadOwnEntry(req, res);
    if (!entry) return;
    const metrics = await db("field_entry_metrics").where({ entry_id: entry.entry_id })
      .select("metric_type_id as metricTypeId", db.raw("metric_value::float as value"),
        db.raw("to_char(period_start, 'YYYY-MM-DD') as \"periodStart\""),
        db.raw("to_char(period_end, 'YYYY-MM-DD') as \"periodEnd\""));
    res.set("Cache-Control", "no-store").json({
      id: entry.entry_id, projectId: entry.project_id, type: entry.entry_type, date: entry.entry_date,
      notes: entry.notes, status: entry.review_status, version: entry.version_number, metrics,
    });
  } catch (err) {
    next(err);
  }
});

/* ---------- PUT /entries/:id: fix a mistake ----------
   Body: { editId (UUID from the phone), baseVersion, entryDate, notes, metrics }
   - Report unchanged since the phone last saw it, and not yet approved → apply the fix.
   - Otherwise (someone else edited it, or the office approved/rejected it) → keep the
     current version and save the phone's version next to it for a reviewer to choose. */
router.put("/entries/:id", async (req, res, next) => {
  try {
    const body = req.body || {};
    if (!isUuid(body.editId)) return res.status(400).json({ error: "Fix ID is missing." });
    const entry = await loadOwnEntry(req, res);
    if (!entry) return;
    const [project] = await projectsWithMetrics(db, entry.project_id);
    if (!project) return res.status(400).json({ error: "This project is closed, so its reports can't be changed." });
    // A fix can change the date, numbers and note only. Consent/voice rules were checked
    // when the report first arrived, so those errors don't apply here.
    const v = await validateReport({ ...body, entryType: entry.entry_type, consents: [], photos: [], voiceNotes: [],
      notes: body.notes, latitude: null, longitude: null, locationSource: "Project" }, project);
    if (v.error && !/consent|voice note/.test(v.error)) return res.status(400).json({ error: v.error });

    const outcome = await db.transaction(async (trx) => {
      // Same fix sent twice (lost reply)? Answer the way we did the first time.
      const seen = await trx("audit_logs").where({ table_name: "field_entries", record_identifier: entry.entry_id })
        .whereRaw("details->>'editId' = ?", [body.editId]).first("action");
      if (seen) return { applied: true, repeat: true };
      const already = await trx("field_entry_revisions").where({ revision_id: body.editId }).first("revision_id");
      if (already) return { conflict: true, repeat: true };

      // Lock the row so two fixes arriving at the same moment are handled one after the other.
      const current = await trx("field_entries").where({ entry_id: entry.entry_id }).forUpdate()
        .first("version_number", "review_status");
      const base = Number(body.baseVersion);

      if (current.review_status !== "Pending" || current.version_number !== base) {
        // Save the phone's version in the shape the admin Field Review screen reads
        // (routes/admin-field-review.js readPayload): entry_date, notes, and metrics as
        // { "Metric name": number }. Names, not ids, so an admin can read it in the audit log.
        const names = await trx("metric_types")
          .whereIn("metric_type_id", v.metrics.map((m) => m.metric_type_id))
          .select("metric_type_id", "metric_name");
        const nameOf = Object.fromEntries(names.map((n) => [n.metric_type_id, n.metric_name]));
        const proposedMetrics = {};
        for (const m of v.metrics) proposedMetrics[nameOf[m.metric_type_id]] = Number(m.metric_value);

        await trx("field_entry_revisions").insert({
          revision_id: body.editId, entry_id: entry.entry_id, base_version: Number.isInteger(base) && base > 0 ? base : 1,
          submitted_by: req.user.id,
          proposed_payload: JSON.stringify({ entry_date: body.entryDate, notes: v.notes, metrics: proposedMetrics,
            reason: current.review_status !== "Pending" ? `Report was already ${current.review_status.toLowerCase()}` : "Changed by someone else first" }),
        });
        await logAudit(trx, { userId: req.user.id, action: "insert", table: "field_entry_revisions", record: body.editId,
          details: { entry: entry.entry_id, editId: body.editId }, ip: clientIp(req) });
        return { conflict: true };
      }

      await trx("field_entries").where({ entry_id: entry.entry_id }).update({
        entry_date: body.entryDate, notes: v.notes || null,
        version_number: current.version_number + 1, updated_at: trx.fn.now(),
      });
      await trx("field_entry_metrics").where({ entry_id: entry.entry_id }).del();
      if (v.metrics.length) await trx("field_entry_metrics").insert(v.metrics.map((m) => ({ ...m, entry_id: entry.entry_id })));
      await logAudit(trx, { userId: req.user.id, action: "update", table: "field_entries", record: entry.entry_id,
        details: { editId: body.editId, fromVersion: base }, ip: clientIp(req) });
      return { applied: true, version: current.version_number + 1 };
    });

    if (outcome.conflict) {
      return res.json({ conflict: true, message: "Someone changed this report first, so both versions went to the office to choose." });
    }
    // A repeated fix doesn't know the new version number, so read it.
    const version = outcome.version || (await db("field_entries").where({ entry_id: entry.entry_id }).first("version_number")).version_number;
    res.json({ applied: true, version });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
