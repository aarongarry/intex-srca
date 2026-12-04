/*
  Photo files: GET /media/:id  (add ?size=thumb for the small copy)

  Photos are never served straight from a folder, because some show children. Every
  request goes through this check:
  - Signed-in staff (any role) can see any photo, so they can review it.
  - Everyone else only gets photos listed in vw_public_media: uploaded, not withdrawn,
    from an approved report, and (if people are in it) with consent that hasn't been
    withdrawn. If staff withdraw a photo or a consent, it disappears from the public site
    on the very next request.
  Anything else gets a plain 404, so outsiders can't even tell a hidden photo exists.

  Small copies (?size=thumb) are for the field app and staff lists: field staff use slow, costly
  data. The public website has no bandwidth limit and uses the full photo where it's shown large.
*/
const express = require("express");
const { db } = require("../lib/db");
const storage = require("../lib/storage");
const { requireLogin } = require("../middleware/auth");

const router = express.Router();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Voice notes: staff only, never public (they can name beneficiaries and aren't reviewed for the web).
const AUDIO_TYPES = { webm: "audio/webm", ogg: "audio/ogg", m4a: "audio/mp4" };
// requireLogin also re-checks the account is still active (a deactivated user's old session can't play them).
router.get("/voice/:id", requireLogin, async (req, res, next) => {
  try {
    if (!UUID.test(req.params.id)) return res.sendStatus(404);
    const row = await db("voice_notes").where({ voice_note_id: req.params.id, upload_complete: true }).first("storage_key", "mime_type");
    const stream = row && (await storage.open(row.storage_key)); // open() is async: S3 has to be asked
    if (!stream) return res.sendStatus(404);
    res.type(row.mime_type || AUDIO_TYPES[row.storage_key.split(".").pop()]);
    res.set("Cache-Control", "private, no-store");
    stream.on("error", next).pipe(res);
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    if (!UUID.test(req.params.id)) return res.sendStatus(404);
    const isStaff = !!(req.session && req.session.userId);
    const row = await db(isStaff ? "media" : "vw_public_media")
      .where({ media_id: req.params.id })
      .first("storage_key", "thumbnail_key", "upload_complete");
    if (!row || !row.upload_complete) return res.sendStatus(404);

    const key = req.query.size === "thumb" && row.thumbnail_key ? row.thumbnail_key : row.storage_key;
    const stream = await storage.open(key);
    if (!stream) return res.sendStatus(404);

    res.type("image/jpeg");
    // Public photos can be cached by the browser for a day (saves data on repeat visits).
    // Staff copies aren't cached anywhere shared, since they may not be public.
    // Public copies: one hour, not a day. If staff withdraw a photo, a visitor's browser that
    // already cached it stops showing it within the hour (the page itself drops it at once).
    res.set("Cache-Control", isStaff ? "private, no-store" : "public, max-age=3600");
    stream.on("error", next).pipe(res);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
