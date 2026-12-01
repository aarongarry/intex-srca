const express = require("express");
const { db } = require("../lib/db");
const { requireLogin, requireRole } = require("../middleware/auth");
const { logAudit } = require("../lib/audit");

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
  const latitude = field("latitude");
  const longitude = field("longitude");
  const slug = field("slug");
  if (!name || name.length > 150 || !description || description.length > 5000 ||
      (name + description).includes("\0") || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 150 ||
      !validId(input.pillar_id) || !validId(input.community_id) ||
      !latitude || !longitude || !(Math.abs(Number(latitude)) <= 90) || !(Math.abs(Number(longitude)) <= 180) ||
      !validDate(start) || (end && (!validDate(end) || end < start)) || !statuses.includes(input.status)) {
    return res.status(400).json({ error: "Check the project name, URL slug, pillar, community, description, coordinates, dates, and status." });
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
    const values = { project_name: name, slug, description, pillar_id: input.pillar_id,
      community_id: input.community_id, latitude: Number(latitude), longitude: Number(longitude),
      start_date: start, end_date: end || null, status: input.status, is_public: input.is_public === true };
    const [row] = await (req.params.id
      ? trx("projects").where("project_id", req.params.id).update(values)
      : trx("projects").insert(values)).returning("project_id");
    if (!row) return null;
    // Keep project and business profile changes in the same transaction.
    if (business) await trx("businesses").insert({ ...business, project_id: row.project_id }).onConflict("project_id").merge();
    await logAudit(trx, { userId: req.user.id, action: req.params.id ? "update" : "create", table: "projects", record: row.project_id });
    return row.project_id;
  });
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
  if (error.code === "23505") return res.status(409).json({ error: "A project already uses that URL slug." });
  if (error.code === "23503") return res.status(400).json({ error: "Check the project’s linked records, pillar, and community." });
  next(error);
});

module.exports = router;
