/*
  Content API: /api/admin/content   (the admin Content page)

  GET  /                                 every editable page and its state
  GET  /:key                             one page: its fields, live text, latest draft, history
  POST /:key/drafts           { fields, baseVersion }    save a new draft version
  POST /:key/publish          { version }                make a version live
  POST /:key/versions/:v/restore  { baseVersion }        copy an old version into a new draft

  Staff preview (not under /api, because it returns pages):
  GET  /preview/:key?version=N           the public page with that version's text
  GET  /preview/site-data.js?key=&version=   the text for that preview, for main.js

  How versions work (tables content_items + content_revisions, db/01_schema.sql):
  every save adds a numbered version; publishing archives the previously live one and marks
  the new one Published in a single transaction (the database allows one live version per
  page). Nothing is overwritten, so any version can be restored.

  Photos: a photo field saves a reference ("lib:<id>" built-in, "media:<id>" uploaded; see
  lib/content-fields.js). Uploads come from routes/admin-photos.js and must still be
  public-safe when a draft is saved.

  Who: Admin, Editor and Viewer can read and preview; Admin and Editor save and publish
  (same as the role descriptions in the Users & Roles screen). Every save, publish and
  restore is written to the audit log.

  Two people editing the same page: each save sends the version it started from
  (baseVersion). If someone saved in between, the second save gets a 409 instead of quietly
  replacing their work.
*/
const express = require("express");
const { db } = require("../lib/db");
const { requireLogin, requireRole } = require("../middleware/auth");
const { logAudit, clientIp } = require("../lib/audit");
const C = require("../lib/content-fields");
const siteContent = require("../lib/site-content");
const { siteDataScript, pageExtras } = require("./public-pages");
const { loadImpact } = require("../lib/public-impact");

const ts = (col) => db.raw(`to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS')`);
const name = (alias) => db.raw(`${alias}.first_name || ' ' || ${alias}.last_name`);

function problem(status, message) {
  return Object.assign(new Error(message), { status, expose: true });
}
const isVersion = (v) => Number.isInteger(v) && v > 0 && v < 1e6;

// Uploaded photos in a draft must be website photos (not field-report photos) that can be shown
// publicly (consent on file, not withdrawn). drop: true removes any that can't (used when
// restoring an old version); otherwise one that can't is an error.
async function checkPhotos(trx, fields, drop) {
  const ids = C.mediaIds(fields);
  if (!ids.length) return fields;
  // Lock the backing rows so deleting a photo and saving a reference cannot race.
  await trx("media").whereIn("media_id", ids).orderBy("media_id").forShare().pluck("media_id");
  const ok = new Set(await trx("vw_public_media").whereIn("media_id", ids).whereNull("entry_id").pluck("media_id"));
  const out = { ...fields };
  for (const [path, v] of Object.entries(fields)) {
    const m = typeof v === "string" && /^media:(.+)$/.exec(v);
    if (!m || ok.has(m[1])) continue;
    if (!drop) throw problem(400, "One of the chosen photos isn't available for the website (it was withdrawn, its consent was withdrawn, or it isn't a website photo). Choose another photo.");
    delete out[path];
  }
  return out;
}

/* ---------- Reading ---------- */

// Every version of the given pages, newest first, with who made and published it.
function revisions(slugs) {
  return db("content_items as ci")
    .join("content_revisions as cr", "cr.content_id", "ci.content_id")
    .join("users as u", "u.user_id", "cr.created_by")
    .leftJoin("users as pu", "pu.user_id", "cr.published_by")
    .whereIn("ci.slug", slugs)
    .orderBy("cr.version_number", "desc")
    .select("ci.slug", "cr.version_number as version", "cr.status", "cr.body",
      ts("cr.created_at").wrap("(", ') as "savedAt"'), name("u").wrap("(", ') as "savedBy"'),
      ts("cr.published_at").wrap("(", ') as "publishedAt"'), name("pu").wrap("(", ') as "publishedBy"'));
}

// Sum up one page's versions: what's live, whether there's a newer draft, and the history.
function summarise(rows) {
  const history = rows.map((r) => {
    const fields = C.readBody(r.body);
    return { version: r.version, status: r.status, savedAt: r.savedAt, savedBy: r.savedBy,
      publishedAt: r.publishedAt, publishedBy: r.publishedBy, usable: !!fields, fields };
  });
  const live = history.find((h) => h.status === "Published" && h.usable) || null;
  const latest = history.find((h) => h.usable) || null;
  const draft = latest && latest.status !== "Published" && (!live || latest.version > live.version) ? latest : null;
  const latestVersion = rows.length ? rows[0].version : 0;
  // default   = never edited here: the site shows data.js text
  // published = live, no newer draft;  changes = live, plus a newer unpublished draft
  // draft     = saved but never published
  const state = live ? (draft ? "changes" : "published") : draft ? "draft" : "default";
  return { history, live, draft, latestVersion, state };
}

/* ---------- Writing ---------- */

// The page's content_items row, created on its first save. Locked for the rest of the
// transaction so two saves to the same page take turns.
async function lockItem(trx, page) {
  let item = await trx("content_items").where("slug", page.slug).forUpdate().first("content_id");
  if (!item) {
    let pillarId = null;
    if (page.pillar) {
      const pillar = await trx("pillars").where("slug", page.pillar).first("pillar_id");
      pillarId = pillar ? pillar.pillar_id : null;
    }
    try {
      [item] = await trx("content_items").insert({ slug: page.slug, content_type: page.type, pillar_id: pillarId })
        .returning("content_id");
    } catch (err) {
      // 23514 = CHECK violation: this database doesn't know the page type yet.
      if (err.code === "23514") {
        throw problem(503, `This page needs a one-time database update before it can be edited (db/04_content_pages.sql). Ask whoever manages the database to run it.`);
      }
      throw err;
    }
  }
  const latest = await trx("content_revisions").where("content_id", item.content_id).max("version_number as v").first();
  return { id: item.content_id, latestVersion: latest.v || 0 };
}

function checkBase(item, baseVersion) {
  if (!Number.isInteger(baseVersion) || baseVersion < 0) throw problem(400, "Reload the page and try again.");
  if (baseVersion !== item.latestVersion) {
    throw problem(409, "Someone saved a newer version of this page while you were editing. Copy any text you want to keep, then reload to see their version.");
  }
}

async function insertDraft(trx, req, page, item, fields, details) {
  const version = item.latestVersion + 1;
  const d = require("../public/js/data").create();
  C.applyFields(d, page, fields);
  await trx("content_revisions").insert({
    content_id: item.id, version_number: version,
    // title is required by the table; the page's own heading where it has one.
    title: String(C.getAt(d, `pages.${page.key}.title`) || page.label).slice(0, 150),
    body: C.writeBody(fields), status: "Draft", created_by: req.user.id,
  });
  await logAudit(trx, { userId: req.user.id, action: details.action, table: "content_revisions",
    record: `${page.label} v${version}`, details: details.info, ip: clientIp(req) });
  return version;
}

/* ---------- Routes ---------- */

const api = express.Router();
api.use(requireLogin, requireRole("admin", "editor", "viewer"));
const edit = requireRole("admin", "editor");

api.param("key", (req, res, next, key) => {
  req.page = C.findPage(key);
  if (!req.page) return res.status(404).json({ error: "That page isn't editable." });
  next();
});

api.get("/", async (req, res) => {
  const rows = await revisions(C.PAGES.map((p) => p.slug));
  const pages = C.PAGES.map((page) => {
    const s = summarise(rows.filter((r) => r.slug === page.slug));
    const last = s.history[0] && s.history[0].usable ? s.history[0] : s.draft || s.live;
    return { key: page.key, label: page.label, path: page.path, state: s.state,
      editedAt: last ? last.savedAt : null, editedBy: last ? last.savedBy : null,
      liveSince: s.live ? s.live.publishedAt : null, liveVersion: s.live ? s.live.version : null };
  });
  res.set("Cache-Control", "no-store").json({ pages });
});

api.get("/:key", async (req, res) => {
  const page = req.page;
  const s = summarise(await revisions([page.slug]));
  res.set("Cache-Control", "no-store").json({
    page: { key: page.key, label: page.label, path: page.path },
    sections: C.pageFields(page),      // fields with their data.js (default) values
    live: s.live ? s.live.fields : {},  // published edits (only changed fields)
    liveVersion: s.live ? s.live.version : null,
    draft: s.draft ? { version: s.draft.version, fields: s.draft.fields, savedAt: s.draft.savedAt, savedBy: s.draft.savedBy } : null,
    latestVersion: s.latestVersion,
    state: s.state,
    history: s.history.map(({ fields, ...h }) => h),
  });
});

api.post("/:key/drafts", edit, async (req, res) => {
  const { fields, errors } = C.cleanFields(req.page, req.body?.fields);
  if (errors.length) return res.status(400).json({ error: errors.slice(0, 5).join(" "), errors });
  const version = await db.transaction(async (trx) => {
    const item = await lockItem(trx, req.page);
    checkBase(item, req.body.baseVersion);
    await checkPhotos(trx, fields, false);
    return insertDraft(trx, req, req.page, item, fields, { action: "update", info: { changedFields: Object.keys(fields).length } });
  });
  res.status(201).json({ version });
});

async function publishVersion(trx, req, item, version) {
  // One live version per page: archive the current one first (unique index content_one_published_revision).
  await trx("content_revisions").where({ content_id: item.id, status: "Published" }).update({ status: "Archived" });
  await trx("content_revisions").where({ content_id: item.id, version_number: version })
    .update({ status: "Published", published_by: req.user.id, published_at: trx.fn.now() });
  await logAudit(trx, { userId: req.user.id, action: "publish", table: "content_revisions",
    record: `${req.page.label} v${version}`, details: { status: "Published" }, ip: clientIp(req) });
}

api.post("/:key/publish", edit, async (req, res) => {
  const version = req.body?.version;
  if (!isVersion(version)) return res.status(400).json({ error: "Choose a version to publish." });
  await db.transaction(async (trx) => {
    const item = await lockItem(trx, req.page);
    // Only the newest version can go live, so an older draft can't overwrite newer work.
    if (version !== item.latestVersion) throw problem(409, "There's a newer version of this page. Reload to see it before publishing.");
    const rev = await trx("content_revisions").where({ content_id: item.id, version_number: version }).first("status", "body");
    if (!rev || !C.readBody(rev.body)) throw problem(404, "That version can't be published.");
    if (rev.status === "Published") throw problem(409, "That version is already live.");
    await checkPhotos(trx, C.readBody(rev.body), false);
    await publishVersion(trx, req, item, version);
  });
  siteContent.invalidate();
  res.json({ ok: true });
});

api.post("/:key/versions/:version/restore", edit, async (req, res) => {
  const from = Number(req.params.version);
  const publish = req.body?.publish === true;
  if (!isVersion(from)) return res.status(400).json({ error: "Choose a version to restore." });
  const result = await db.transaction(async (trx) => {
    const item = await lockItem(trx, req.page);
    checkBase(item, req.body?.baseVersion);
    const rev = await trx("content_revisions").where({ content_id: item.id, version_number: from }).first("body");
    const fields = rev && C.readBody(rev.body);
    if (!fields) throw problem(404, "That version can't be restored.");
    // Re-check against today's field list, so a version saved for an older layout restores cleanly.
    const { fields: cleaned } = C.cleanFields(req.page, fields);
    const clean = await checkPhotos(trx, cleaned, true);
    const version = await insertDraft(trx, req, req.page, item, clean, { action: "restore", info: { restoredFrom: from } });
    if (publish) await publishVersion(trx, req, item, version);
    return { version, removedPhotos: C.mediaIds(cleaned).length - C.mediaIds(clean).length };
  });
  if (publish) siteContent.invalidate();
  res.status(201).json({ ...result, published: publish });
});

api.use((err, req, res, next) => {
  if (err.expose) return res.status(err.status).json({ error: err.message });
  next(err);
});

/* ---------- Preview ---------- */

const preview = express.Router();
preview.use(requireLogin, requireRole("admin", "editor", "viewer"));
preview.use((req, res, next) => {
  // A draft must never be cached or indexed by a search engine.
  res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" });
  next();
});

// The fields for ?key=&version=N (a saved version), or the live text if no version is given.
async function previewData(req) {
  const page = C.findPage(String(req.query.key || req.params.key || ""));
  if (!page) throw problem(404, "That page isn't editable.");
  const version = req.query.version === undefined ? null : Number(req.query.version);
  if (version === null) return { page, data: await siteContent.buildPreview(page.key, (await liveFields(page)) || {}) };
  if (!isVersion(version)) throw problem(400, "That version isn't valid.");
  const rev = await db("content_items as ci").join("content_revisions as cr", "cr.content_id", "ci.content_id")
    .where({ "ci.slug": page.slug, "cr.version_number": version }).first("cr.body");
  const fields = rev && C.readBody(rev.body);
  if (!fields) throw problem(404, "That version can't be previewed.");
  return { page, version, data: await siteContent.buildPreview(page.key, fields) };
}
async function liveFields(page) {
  const row = await db("vw_published_content").where("slug", page.slug).first("body");
  return row ? C.readBody(row.body) : null;
}

preview.get("/site-data.js", async (req, res) => {
  const { data } = await previewData(req);
  res.type("application/javascript").send(siteDataScript(data));
});

preview.get("/:key", async (req, res) => {
  const { page, version, data } = await previewData(req);
  const q = new URLSearchParams({ key: page.key });
  if (version) q.set("version", version);
  const locals = { data, preview: { label: page.label, version }, siteDataSrc: "/preview/site-data.js?" + q };
  // The same live figures the real page shows, so the preview matches it.
  if (page.path === "/") return res.render("index", { ...locals, impact: await loadImpact() });
  const key = page.path.slice(1);
  res.render("public-page", { ...locals, key, page: data.pages[key], ...(await pageExtras(data.pages[key])) });
});

preview.use((err, req, res, next) => {
  if (err.expose) return res.status(err.status).type("text").send(err.message);
  next(err);
});

module.exports = { api, preview };
