const express = require("express");
const { db } = require("../lib/db");
const { requireLogin, requireRole } = require("../middleware/auth");
const { logAudit } = require("../lib/audit");

const { impactLocations } = require("../public/js/data");

const router = express.Router();
const statuses = ["Planned", "Active", "Completed", "On hold", "Cancelled"];
const edit = requireRole("admin", "editor");

router.use(requireLogin, requireRole("admin", "editor", "viewer"));

router.get("/", async (req, res) => {
  const [projects, pillars, communities] = await Promise.all([
    db("projects as p").leftJoin("businesses as b", "p.project_id", "b.project_id")
      .select("p.*", "b.business_model", "b.sustainability_goal", "b.target_monthly_revenue", "b.currency_code",
        db.raw("to_char(p.start_date, 'YYYY-MM-DD') as start_date"),
        db.raw("to_char(p.end_date, 'YYYY-MM-DD') as end_date"))
      .orderBy("p.project_name"),
    db("pillars").select("pillar_id", "pillar_name").orderBy("sort_order"),
    db("communities as c").join("provinces as p", "c.province_id", "p.province_id")
      .select("c.community_id", "c.community_name", "p.province_name").orderBy("c.community_name"),
  ]);
  res.set("Cache-Control", "no-store").json({ projects, pillars, communities, statuses });
});

function validId(value) {
  return typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) && Number(value) <= 2147483647;
}

router.param("id", (req, res, next, id) => {
  if (!validId(id)) return res.status(400).json({ error: "Invalid project ID." });
  next();
});

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

async function save(req, res) {
  const input = req.body || {};
  const field = key => typeof input[key] === "string" ? input[key].trim() : "";
  const name = field("project_name");
  const description = field("description");
  const start = field("start_date");
  const end = field("end_date");
  if (!name || name.length > 150 || !description || description.length > 5000 ||
      (name + description).includes("\0") || !validId(input.pillar_id) || !validId(input.community_id) ||
      !validDate(start) || (end && (!validDate(end) || end < start)) || !statuses.includes(input.status)) {
    return res.status(400).json({ error: "Check the project name, pillar, community, description, dates, and status." });
  }

  const business = input.business === true ? {
    business_model: field("business_model"), sustainability_goal: field("sustainability_goal"),
    target_monthly_revenue: field("target_monthly_revenue"), currency_code: field("currency_code").toUpperCase(),
  } : null;
  if (business && (!business.business_model || !business.sustainability_goal ||
      (business.business_model + business.sustainability_goal).includes("\0") ||
      business.business_model.length > 5000 || business.sustainability_goal.length > 5000 ||
      !/^\d{1,10}(\.\d{1,2})?$/.test(business.target_monthly_revenue) || !/^[A-Z]{3}$/.test(business.currency_code))) {
    return res.status(400).json({ error: "Enter a business model, sustainability goal, monthly target, and three-letter currency code." });
  }

  const id = await db.transaction(async trx => {
    const existing = req.params.id
      ? await trx("projects").where("project_id", req.params.id).forUpdate().first("community_id")
      : null;
    if (req.params.id && !existing) return null;
    const values = { project_name: name, description, pillar_id: input.pillar_id,
      community_id: input.community_id, start_date: start, end_date: end || null,
      status: input.status, is_public: input.is_public === true };

    if (!existing || existing.community_id !== Number(input.community_id)) {
      const community = await trx("communities").where("community_id", input.community_id).first("community_name");
      if (!community) return "missing-community";
      const center = impactLocations.find(place => place.name === community.community_name)?.center;
      // For communities without a configured map pin, use the oldest project's known location.
      const reference = center ? null : await trx("projects").where("community_id", input.community_id)
        .orderBy("project_id").first("latitude", "longitude");
      if (!center && !reference) return "missing-location";
      values.latitude = center ? center[0] : reference.latitude;
      values.longitude = center ? center[1] : reference.longitude;
    }

    if (!existing) {
      const base = name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
        .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 135).replace(/-+$/g, "") || "project";
      // Serialize slug allocation so simultaneous creates can safely use the same name.
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", ["project-slug-allocation"]);
      values.slug = base;
      let suffix = 2;
      while (await trx("projects").where({ slug: values.slug }).first("project_id")) {
        values.slug = base + "-" + suffix++;
      }
    }

    const [row] = await (req.params.id
      ? trx("projects").where("project_id", req.params.id).update(values)
      : trx("projects").insert(values)).returning("project_id");
    if (!row) return null;
    // Keep project and business profile changes in the same transaction.
    if (business) await trx("businesses").insert({ ...business, project_id: row.project_id }).onConflict("project_id").merge();
    await logAudit(trx, { userId: req.user.id, action: req.params.id ? "update" : "create", table: "projects", record: row.project_id });
    return row.project_id;
  });
  if (id === "missing-community") return res.status(400).json({ error: "Choose an existing community." });
  if (id === "missing-location") return res.status(400).json({ error: "This community has no saved map location. Ask an administrator to configure one." });
  if (!id) return res.status(404).json({ error: "Project not found." });
  res.status(req.params.id ? 200 : 201).json({ id });
}

router.post("/", edit, save);
router.put("/:id", edit, save);

// Do not cascade through project history. Close or hide a project with linked records.
router.delete("/:id", requireRole("admin"), async (req, res) => {
  const id = req.params.id;
  const outcome = await db.transaction(async trx => {
    const project = await trx("projects").where("project_id", id).forUpdate().first("project_id");
    if (!project) return 404;
    for (const table of ["field_entries", "project_funding", "media", "content_items"]) {
      if (await trx(table).where("project_id", id).first()) return 409;
    }
    await trx("projects").where("project_id", id).del();
    await logAudit(trx, { userId: req.user.id, action: "delete", table: "projects", record: id });
    return 200;
  });
  if (outcome === 404) return res.status(404).json({ error: "Project not found." });
  if (outcome === 409) return res.status(409).json({ error: "This project has linked records. Change its status or public visibility instead." });
  res.json({ deleted: true });
});

router.use((error, req, res, next) => {
  if (error.code === "23505") return res.status(409).json({ error: "The project conflicts with an existing record. Please try again." });
  if (error.code === "23503") return res.status(400).json({ error: "Check the project’s linked records, pillar, and community." });
  next(error);
});

module.exports = router;
