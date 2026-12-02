const express = require("express");
const { db } = require("../lib/db");
const { requireLogin, requireRole } = require("../middleware/auth");
const { logAudit } = require("../lib/audit");

/*
  Map pins: each project has its own latitude/longitude (projects.latitude/longitude),
  which the public Impact Map shows (lib/public-map.js). Staff can type them in; if they
  leave them blank, a project in a community that already has projects gets that
  community's first pin, so most new projects need no numbers at all. A project in a
  brand-new community needs its location entered once.

  The check below is the Solomon Islands' bounding box, roughly: it catches the common
  slips (a missing minus sign on latitude, latitude and longitude swapped) before a pin
  lands in the wrong ocean.
*/
const SOLOMONS = { latMin: -13, latMax: -5, lngMin: 155, lngMax: 171 };

const router = express.Router();
const statuses = ["Planned", "Active", "Completed", "On hold", "Cancelled"];
const edit = requireRole("admin", "editor");

router.use(requireLogin, requireRole("admin", "editor", "viewer"));

router.get("/", async (req, res) => {
  const [projects, pillars, communities, provinces] = await Promise.all([
    db("projects as p").leftJoin("businesses as b", "p.project_id", "b.project_id")
      .select("p.*", "b.business_model", "b.sustainability_goal", "b.target_monthly_revenue", "b.currency_code",
        db.raw("to_char(p.start_date, 'YYYY-MM-DD') as start_date"),
        db.raw("to_char(p.end_date, 'YYYY-MM-DD') as end_date"))
      .orderBy("p.project_name"),
    db("pillars").select("pillar_id", "pillar_name").orderBy("sort_order"),
    db("communities as c").join("provinces as p", "c.province_id", "p.province_id")
      .select("c.community_id", "c.community_name", "p.province_name").orderBy("c.community_name"),
    db("provinces").select("province_id", "province_name").orderBy("province_name"),
  ]);
  res.set("Cache-Control", "no-store").json({ projects, pillars, communities, provinces, statuses });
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
  /* A new community (town or village) can be added with the project: community_id "new"
     plus its name and province. Staff need this to start work somewhere new without
     anyone editing the database. */
  const newCommunity = input.community_id === "new";
  const communityName = field("new_community_name").replace(/\s+/g, " ");
  if (newCommunity && (!communityName || communityName.length > 150 || communityName.includes("\0") ||
      !validId(input.new_province_id))) {
    return res.status(400).json({ error: "Enter the new community's name and choose its province." });
  }
  if (!name || name.length > 150 || !description || description.length > 5000 ||
      (name + description).includes("\0") || !validId(input.pillar_id) || (!newCommunity && !validId(input.community_id)) ||
      !validDate(start) || (end && (!validDate(end) || end < start)) || !statuses.includes(input.status)) {
    return res.status(400).json({ error: "Check the project name, pillar, community, description, dates, and status." });
  }

  // Map location: both numbers, or both blank (= use the community's pin).
  const latText = field("latitude"), lngText = field("longitude");
  let pin = null;
  if (latText || lngText) {
    const lat = Number(latText), lng = Number(lngText);
    if (!latText || !lngText || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: "Enter both latitude and longitude as numbers, or leave both blank." });
    }
    if (lat < SOLOMONS.latMin || lat > SOLOMONS.latMax || lng < SOLOMONS.lngMin || lng > SOLOMONS.lngMax) {
      return res.status(400).json({ error: "That location isn't in the Solomon Islands. Latitude there is negative (about -5 to -13) and longitude is about 155 to 171. Check for a missing minus sign or swapped numbers." });
    }
    pin = { latitude: lat.toFixed(6), longitude: lng.toFixed(6) };
  }

  // A brand-new community has no pin to borrow, so its location must be given. Checked
  // here, before the transaction: refusing later would come after the community row was
  // already inserted, and a plain return inside the transaction would still commit it.
  if (newCommunity && !pin) {
    return res.status(400).json({ error: "This is a new community, so enter its map location (latitude and longitude)." });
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
    let communityId = newCommunity ? null : Number(input.community_id);
    if (newCommunity) {
      if (!(await trx("provinces").where("province_id", input.new_province_id).first("province_id"))) return "missing-community";
      // Same name in the same province (any capitals) = that community already exists: reuse
      // it instead of making a duplicate ("Gizo" and "gizo" would be two pins in one town).
      const same = await trx("communities").where("province_id", input.new_province_id)
        .whereRaw("LOWER(community_name) = LOWER(?)", [communityName]).first("community_id");
      if (same) {
        communityId = same.community_id;
      } else {
        const [made] = await trx("communities").insert({ community_name: communityName, province_id: input.new_province_id })
          .returning("community_id");
        communityId = made.community_id;
        await logAudit(trx, { userId: req.user.id, action: "create", table: "communities", record: communityId,
          details: { name: communityName } });
      }
    } else if (!(await trx("communities").where("community_id", communityId).first("community_id"))) {
      return "missing-community";
    }
    const values = { project_name: name, description, pillar_id: input.pillar_id,
      community_id: communityId, start_date: start, end_date: end || null,
      status: input.status, is_public: input.is_public === true };

    if (pin) {
      Object.assign(values, pin);
    } else if (!existing || existing.community_id !== communityId) {
      // No pin typed: use the community's first project's pin (a kept project keeps its own).
      // A brand-new community has none, so its first project must give a location.
      const reference = await trx("projects").where("community_id", communityId)
        .whereNot("project_id", req.params.id || 0).orderBy("project_id").first("latitude", "longitude");
      if (!reference) return "missing-location";
      values.latitude = reference.latitude;
      values.longitude = reference.longitude;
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
  if (id === "missing-location") return res.status(400).json({ error: "This is the first project in this community, so enter its map location (latitude and longitude)." });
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
