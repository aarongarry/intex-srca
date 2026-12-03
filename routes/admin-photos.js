/*
  Photo library API: /api/admin/photos   (the photo picker on the admin Content page)

  GET  /                                  SR&C's built-in photos + photos staff uploaded for the website
  POST /                                  { title, alt, width, height, showsPeople, consent }  -> { id, needs }
  PUT  /:id/file?part=full|small|consent  raw JPEG body: the photo (≤2560px), its 800px copy, or a
                                          photo of the signed consent form
  GET  /:id/consent-form                  that consent form photo (Admins and Editors only)

  Uploading is two steps, like the field app: first the details (JSON), then each file as a raw
  JPEG. Why not one multipart form: a form on another website can send multipart to us with the
  user's cookie without asking the browser first (a CSRF hole); JSON and image/jpeg can't.

  Photos of people: the uploader must say whether anyone is in the photo and, if so, record the
  consent (verbal or written, from the person, or from a parent or guardian for anyone under 18).
  Written consent can include a photo of the signed form. A photo of people can't be created
  without consent, so everything in the library is safe to publish. The consent goes into the
  same consents/media_consent tables the field app uses, so withdrawing it later (or withdrawing
  the photo) removes the photo from the public site straight away (vw_public_media).

  Where files go: lib/storage.js (the private S3 bucket in production, ./uploads locally).
    site/<uuid>.jpg          the photo         site/<uuid>-thumb.jpg  its 800px copy
    consent/<uuid>.jpg       the signed form (never served by /media, only by this route)

  Who: Admin, Editor and Viewer can browse; Admin and Editor upload and open consent forms.
  Every upload is written to the audit log (without the names of the people in the photo).
*/
const crypto = require("crypto");
const express = require("express");
const { db } = require("../lib/db");
const storage = require("../lib/storage");
const library = require("../lib/photo-library");
const { readBody, mediaIds } = require("../lib/content-fields");
const { requireLogin, requireRole } = require("../middleware/auth");
const { logAudit, clientIp } = require("../lib/audit");

const router = express.Router();
router.use(requireLogin, requireRole("admin", "editor", "viewer"));
const edit = requireRole("admin", "editor");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The browser redraws photos before sending (full ≤2560px at high quality, often 0.5–3 MB: the
// website has no bandwidth limit, so photos stay sharp); these are generous ceilings.
const MAX_BYTES = { full: 8 * 1024 * 1024, small: 1024 * 1024, consent: 3 * 1024 * 1024 };

function problem(status, message) {
  return Object.assign(new Error(message), { status, expose: true });
}
const text = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max + 1) : "");
const isJpeg = (buf) => Buffer.isBuffer(buf) && buf.length > 100 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

/* ---------- GET /: everything the picker can offer ---------- */
router.get("/", async (req, res) => {
  const builtIn = library.PHOTOS.map((p) => ({
    ref: "lib:" + p.id, source: "library", title: p.title, alt: p.alt, program: p.program,
    thumb: p.srcSmall || p.src, width: p.width, height: p.height,
    // A photo of children can only be chosen once consent is on file (SR&C has confirmed it for all
    // of its own photos; this still guards any photo added later without it).
    blocked: p.children && !p.consentOnFile ? "Shows children: needs a guardian's consent on file before it can be used." : null,
    people: p.children && p.consentOnFile ? { children: true, consent: "on file" } : null,
  }));

  const rows = await db("media as m")
    .join("users as u", "u.user_id", "m.uploaded_by")
    .leftJoin("media_consent as mc", "mc.media_id", "m.media_id")
    .leftJoin("consents as c", "c.consent_id", "mc.consent_id")
    .whereNull("m.entry_id")                     // website photos only: field-report photos stay separate
    .where({ "m.upload_complete": true, "m.is_withdrawn": false })
    .orderBy("m.uploaded_at", "desc")
    .select("m.media_id", "m.caption", "m.alt_text", "m.shows_people", "m.width_px", "m.height_px", "m.thumbnail_key",
      db.raw("to_char(m.uploaded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS') as uploaded_at"),
      db.raw("u.first_name || ' ' || u.last_name as uploaded_by"),
      "c.consent_method", "c.is_minor", "c.withdrawn_at",
      // Older databases may not have the optional signed-form column yet.
      // Read it through the consent row so listing photos works either way.
      db.raw("(to_jsonb(c) ->> 'document_key') IS NOT NULL as has_form"),
      db.raw("EXISTS (SELECT 1 FROM vw_public_media p WHERE p.media_id = m.media_id) as is_public"));

  const uploaded = rows.map((r) => ({
    ref: "media:" + r.media_id, id: r.media_id, source: "upload", title: r.caption || "Uploaded photo", alt: r.alt_text,
    thumb: `/media/${r.media_id}${r.thumbnail_key ? "?size=thumb" : ""}`, width: r.width_px, height: r.height_px,
    uploadedAt: r.uploaded_at, uploadedBy: r.uploaded_by,
    people: r.shows_people ? { consent: r.consent_method === "Written form" ? "written" : r.consent_method ? "verbal" : null,
      minor: !!r.is_minor, hasForm: !!r.has_form, withdrawn: !!r.withdrawn_at } : null,
    blocked: r.is_public ? null : "Not available: its consent has been withdrawn.",
  }));

  res.set("Cache-Control", "no-store").json({ library: builtIn, uploaded });
});

/* ---------- POST /: a new photo's details (and its consent) ---------- */
router.post("/", edit, async (req, res) => {
  const b = req.body || {};
  const title = text(b.title, 120);
  const alt = text(b.alt, 300);
  const width = Number(b.width), height = Number(b.height);
  if (!title) throw problem(400, "Give the photo a short name, so staff can find it later.");
  if (title.length > 120) throw problem(400, "The name can be up to 120 characters.");
  if (!alt) throw problem(400, "Describe what the photo shows. It's read aloud to people who can't see it.");
  if (alt.length > 300) throw problem(400, "The description can be up to 300 characters.");
  if (![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 10000)) throw problem(400, "The photo's size is missing. Choose the photo again.");
  if (typeof b.showsPeople !== "boolean") throw problem(400, "Say whether there are people in the photo.");

  let consent = null;
  if (b.showsPeople) {
    const c = b.consent || {};
    if (c.method !== "verbal" && c.method !== "written") {
      throw problem(400, "Photos of people can only be used with their consent (or a parent's or guardian's for anyone under 18).");
    }
    const names = text(c.names, 150);
    if (!names) throw problem(400, "Enter the name of the person in the photo (or the people, separated by commas).");
    if (names.length > 150) throw problem(400, "The names can be up to 150 characters in total.");
    if (typeof c.anyMinor !== "boolean") throw problem(400, "Say whether anyone in the photo is under 18.");
    const guardian = text(c.guardianName, 150);
    if (c.anyMinor && !guardian) throw problem(400, "Enter the name of the parent or guardian who gave consent for anyone under 18.");
    consent = { names, minor: c.anyMinor, guardian: c.anyMinor ? guardian : null, method: c.method, hasForm: c.method === "written" && c.hasForm === true };
  }

  const id = crypto.randomUUID();
  const formKey = consent && consent.hasForm ? `consent/${crypto.randomUUID()}.jpg` : null;
  try {
    await db.transaction(async (trx) => {
      await trx("media").insert({
        media_id: id, entry_id: null, storage_key: `site/${id}.jpg`, caption: title, alt_text: alt,
        shows_people: !!consent, width_px: width, height_px: height, uploaded_by: req.user.id,
        upload_complete: false,                  // becomes true once the photo file arrives
      });
      if (consent) {
        const [row] = await trx("consents").insert({
          subject_reference: consent.names, is_minor: consent.minor, guardian_name: consent.guardian,
          consent_method: consent.method === "written" ? "Written form" : "Verbal (recorded by staff)",
          consent_scope: "Photo", granted_at: trx.fn.now(), recorded_by: req.user.id,
          ...(formKey ? { document_key: formKey } : {}),
        }).returning("consent_id");
        await trx("media_consent").insert({ media_id: id, consent_id: row.consent_id });
      }
      // No names in the log: consent details are personal information.
      await logAudit(trx, { userId: req.user.id, action: "insert", table: "media", record: title,
        details: { mediaId: id, websitePhoto: true, showsPeople: !!consent, consent: consent ? consent.method : null,
          under18: consent ? consent.minor : null, consentForm: !!formKey }, ip: clientIp(req) });
    });
  } catch (err) {
    // 42703 = unknown column: this database hasn't had db/05_website_photos.sql yet.
    if (err.code === "42703") throw problem(503, "Attaching a consent form needs a one-time database update (db/05_website_photos.sql). Ask whoever manages the database to run it, or choose verbal consent for now.");
    throw err;
  }
  res.status(201).json({ id, needs: ["full", "small", ...(formKey ? ["consent"] : [])] });
});

/* ---------- PUT /:id/file: one file, as raw JPEG ---------- */
router.put("/:id/file", edit, express.raw({ type: "image/jpeg", limit: MAX_BYTES.full }), async (req, res) => {
  const { id } = req.params;
  const part = String(req.query.part || "");
  if (!UUID.test(id)) throw problem(400, "Invalid photo ID.");
  if (!MAX_BYTES[part]) throw problem(400, "Unknown file part.");
  const buf = req.body;
  // Real JPEGs start with FF D8 FF. Reject anything else (no scripts or other files disguised as photos).
  if (!isJpeg(buf)) throw problem(400, "That isn't a JPEG photo.");
  if (buf.length > MAX_BYTES[part]) throw problem(413, "That file is too large.");

  const media = await db("media").where({ media_id: id }).whereNull("entry_id").first("storage_key", "uploaded_by");
  if (!media) throw problem(404, "Save the photo's details before its file.");
  if (media.uploaded_by !== req.user.id) throw problem(403, "Only the person who added this photo can upload its files.");

  if (part === "consent") {
    const c = await db("media_consent as mc").join("consents as c", "c.consent_id", "mc.consent_id")
      .where("mc.media_id", id).whereNotNull("c.document_key").first("c.document_key");
    if (!c) throw problem(400, "This photo's consent wasn't recorded as written with a form.");
    await storage.save(c.document_key, buf);
    return res.json({ ok: true });
  }
  const key = part === "small" ? media.storage_key.replace(/\.jpg$/, "-thumb.jpg") : media.storage_key;
  await storage.save(key, buf); // same name every time, so a retry simply replaces it
  await db("media").where({ media_id: id }).update(part === "small"
    ? { thumbnail_key: key }
    : { upload_complete: true, file_bytes: buf.length, uploaded_at: db.fn.now() });
  res.json({ ok: true });
});

// Delete from the picker by withdrawing the website upload. Keep the file and
// consent record because historical page versions may still refer to it.
router.delete("/:id", requireRole("admin"), async (req, res) => {
  const { id } = req.params;
  if (!UUID.test(id)) throw problem(400, "Invalid photo ID.");
  await db.transaction(async trx => {
    const photo = trx("media").where("media_id", id).whereNull("entry_id");
    const existing = await photo.clone().forUpdate().first("is_withdrawn");
    if (!existing) throw problem(404, "Website photo not found.");
    if (existing.is_withdrawn) return;
    const current = await trx("content_revisions as cr").select("cr.body").where(function () {
      this.where("cr.status", "Published").orWhereNotExists(
        trx("content_revisions as newer").whereColumn("newer.content_id", "cr.content_id")
          .whereColumn("newer.version_number", ">", "cr.version_number")
      );
    });
    if (current.some(row => mediaIds(readBody(row.body) || {}).includes(id))) {
      throw problem(409, "This photo is in use on a published page or the latest saved draft. Replace it there before deleting it.");
    }
    await photo.update({
      is_withdrawn: true, withdrawn_at: trx.fn.now(), withdrawn_by: req.user.id,
    });
    await logAudit(trx, { userId: req.user.id, action: "withdraw", table: "media", record: id,
      details: { websitePhoto: true }, ip: clientIp(req) });
  });
  res.json({ deleted: true });
});

/* ---------- GET /:id/consent-form: the signed form (private) ---------- */
router.get("/:id/consent-form", edit, async (req, res) => {
  if (!UUID.test(req.params.id)) return res.sendStatus(404);
  const c = await db("media_consent as mc").join("consents as c", "c.consent_id", "mc.consent_id")
    .where("mc.media_id", req.params.id)
    .whereRaw("(to_jsonb(c) ->> 'document_key') IS NOT NULL")
    .first(db.raw("to_jsonb(c) ->> 'document_key' as document_key"));
  const stream = c && (await storage.open(c.document_key));
  if (!stream) return res.status(404).json({ error: "No consent form was attached to this photo." });
  res.type("image/jpeg");
  res.set("Cache-Control", "private, no-store"); // personal information: never kept in a shared cache
  stream.pipe(res);
});

router.use((err, req, res, next) => {
  if (err.expose) return res.status(err.status).json({ error: err.message });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "That file is too large." });
  next(err);
});

module.exports = router;
