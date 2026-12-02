/*
  The public site's text: data.js defaults with staff's PUBLISHED edits laid on top.

  getSiteData()          what every public page renders from
  buildPreview(key, f)   the same, with one page's unpublished draft swapped in (staff preview)
  invalidate()           call after publishing, so the change shows straight away

  Why a 60-second memory cache: the public pages are read far more often than they're edited,
  and the site must stay fast on slow connections. Publishing clears the cache on the server
  that handled it; other servers (if Beanstalk runs several) catch up within a minute.

  Why the fallback: if the database can't be reached, the site shows the data.js text instead
  of an error page. The public site should never go down because the CMS is unavailable.

  Uploaded photos: an edit can point at a photo staff uploaded ("media:<id>"). Those are looked
  up in vw_public_media, the same consent-checked list /media/<id> serves from, so a photo that
  has been withdrawn (or whose consent was withdrawn) is simply skipped and the page shows its
  default photo. Withdrawals reach the page within the cache time (60 s).
*/
const { db } = require("./db");
const defaults = require("../public/js/data");
const { PAGES, applyFields, readBody, mediaIds } = require("./content-fields");

const CACHE_MS = 60 * 1000;
let cached = null;      // { data, at }
let pending = null;     // the load in progress, shared by requests that arrive meanwhile
let warned = false;

// Published edits for every editable page: { "<page key>": { path: value } }.
async function publishedEdits() {
  const rows = await db("vw_published_content")
    .whereIn("slug", PAGES.map((p) => p.slug))
    .select("slug", "body");
  const bySlug = new Map(rows.map((r) => [r.slug, readBody(r.body)]));
  const edits = {};
  for (const page of PAGES) {
    const fields = bySlug.get(page.slug);
    if (fields) edits[page.key] = fields;
  }
  return edits;
}

// Public-safe rows for every uploaded photo the edits use: { media_id -> row }.
async function mediaFor(edits) {
  const ids = [...new Set(Object.values(edits).flatMap(mediaIds))];
  if (!ids.length) return new Map();
  const rows = await db("vw_public_media").whereIn("media_id", ids)
    .select("media_id", "alt_text", "width_px", "height_px", "thumbnail_key");
  return new Map(rows.map((r) => [r.media_id, r]));
}

function build(edits, media) {
  const base = defaults.create();
  for (const page of PAGES) applyFields(base, page, edits[page.key], media);
  return defaults.finish(base);
}

async function load() {
  const edits = await publishedEdits();
  return build(edits, await mediaFor(edits));
}

async function getSiteData() {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.data;
  if (!pending) {
    // A database that hangs (rather than refusing) would otherwise hold the page for up to a
    // minute; after 3 seconds visitors get the data.js text instead.
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("timed out after 3 s")), 3000).unref());
    pending = Promise.race([load(), timeout])
      .then((data) => {
        cached = { data, at: Date.now() };
        warned = false;
        return cached.data;
      })
      .catch((err) => {
        // Log once per outage, not on every page view.
        if (!warned) { console.error("Public site is using data.js text: couldn't read published content.", err.message); warned = true; }
        cached = { data: defaults, at: Date.now() - CACHE_MS + 10 * 1000 }; // retry in ~10 s
        return defaults;
      })
      .finally(() => { pending = null; });
  }
  return pending;
}

// Staff preview: everything published, plus this page's draft fields in place of its live ones.
async function buildPreview(key, fields) {
  const edits = await publishedEdits();
  edits[key] = fields;
  return build(edits, await mediaFor(edits));
}

function invalidate() { cached = null; }

module.exports = { getSiteData, buildPreview, invalidate };
