const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { db } = require("../lib/db");
const { requireLogin, requireRole } = require("../middleware/auth");
const { logAudit } = require("../lib/audit");

const publicRouter = express.Router();
const staffRouter = express.Router();
const edit = requireRole("admin", "editor");
const publicProblems = () => db("university_problems").where({ status: "Open" }).orderBy("created_at", "desc").select("id", "title", "description");
const rubric = ["Meets a real community need", "Achievable in one semester", "Team has the right skills", "Sustainable handover", "Clear, modest budget"];

function text(value, max, optional = false) {
  const cleaned = typeof value === "string" ? value.trim() : "";
  return (!cleaned && !optional) || cleaned.length > max || cleaned.includes("\0") ? null : cleaned;
}
const invalid = (res, message) => res.status(400).json({ error: message });
const missing = (res) => res.status(404).json({ error: "Record not found." });
const conflict = (res, message) => res.status(409).json({ error: message });

for (const router of [publicRouter, staffRouter]) {
  router.param("id", (req, res, next, id) => {
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return missing(res);
    next();
  });
}

publicRouter.post("/:id/applications", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { error: "Too many submissions. Try again in a few minutes." },
}), async (req, res) => {
  const b = req.body || {};
  const team = text(b.team, 150), university = text(b.university, 150);
  const email = text(b.email, 255)?.toLowerCase(), proposal = text(b.proposal, 5000);
  if (!team || !university || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !proposal || b.consent !== true) {
    return invalid(res, "Enter your team, university, email and proposal, and agree to be contacted.");
  }
  const result = await db.transaction(async trx => {
    const problem = await trx("university_problems").where({ id: req.params.id }).forShare().first("status");
    if (problem?.status !== "Open") return "closed";
    const rows = await trx("university_applications").insert({
      problem_id: req.params.id, team, university, email, proposal,
    }).onConflict(["problem_id", "email"]).ignore().returning("id");
    return rows.length ? "created" : "duplicate";
  });
  if (result === "closed") return conflict(res, "This project is no longer accepting applications.");
  if (result === "duplicate") return conflict(res, "An application with that email has already been submitted for this project.");
  res.status(201).json({ received: true });
});

staffRouter.use(requireLogin, requireRole("admin", "editor", "viewer"), (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

staffRouter.get("/", async (req, res) => {
  const [problems, applications, milestones] = await Promise.all([
    db("university_problems").orderBy("created_at", "desc"),
    db("university_applications").orderBy("submitted_at", "desc"),
    db("university_milestones").select("*", db.raw("due_date::text as due"), db.raw("released_on::text as released")).orderBy("due_date"),
  ]);
  res.json({ problems, applications, milestones, rubric });
});

for (const [method, path] of [["post", "/problems"], ["put", "/problems/:id"]]) {
  staffRouter[method](path, edit, async (req, res) => {
    const b = req.body || {};
    const title = text(b.title, 150), description = text(b.description, 3000);
    if (!title || !description || !["Draft", "Open", "Closed"].includes(b.status)) return invalid(res, "Enter a title, description and valid status.");
    const problem = await db.transaction(async trx => {
      const table = trx("university_problems");
      const values = { title, description, status: b.status };
      const [row] = await (req.params.id ? table.where({ id: req.params.id }).update(values) : table.insert(values)).returning("id");
      if (row) await logAudit(trx, { userId: req.user.id, action: req.params.id ? "update" : "create", table: "university_problems", record: row.id });
      return row;
    });
    if (!problem) return missing(res);
    res.status(req.params.id ? 200 : 201).json(problem);
  });
}

staffRouter.delete("/problems/:id", requireRole("admin"), async (req, res) => {
  const id = req.params.id;
  const result = await db.transaction(async trx => {
    // Serialize deletion with public submissions, which take a shared project lock.
    const project = await trx("university_problems").where({ id }).forUpdate().first("id");
    if (!project) return "missing";
    if (await trx("university_applications").where({ problem_id: id }).first("id")) return "has-applications";

    await trx("university_problems").where({ id }).del();
    await logAudit(trx, { userId: req.user.id, action: "delete", table: "university_problems", record: id });
    return "deleted";
  });
  if (result === "missing") return missing(res);
  if (result === "has-applications") return conflict(res, "This project has applications. Set it to Closed to remove it from the public board.");
  res.json({ deleted: true });
});

staffRouter.put("/applications/:id", edit, async (req, res) => {
  const { scores, decision, notes } = req.body || {};
  const reviewNotes = text(notes, 2000, true);
  if (!Array.isArray(scores) || scores.length !== rubric.length || !scores.every(n => Number.isInteger(n) && n >= 1 && n <= 5) ||
      !["Pending", "Approved", "Declined"].includes(decision) || reviewNotes === null) {
    return invalid(res, "Choose a score from 1 to 5 for each criterion and a decision.");
  }
  const outcome = await db.transaction(async trx => {
    const app = await trx("university_applications").where({ id: req.params.id }).forUpdate().first("decision");
    if (!app) return "missing";
    if (app.decision === "Approved" && decision !== "Approved") {
      const milestone = await trx("university_milestones").where({ application_id: req.params.id }).first("id");
      if (milestone) return "milestones";
    }
    await trx("university_applications").where({ id: req.params.id }).update({ scores, decision, review_notes: reviewNotes, reviewed_by: req.user.id });
    await logAudit(trx, { userId: req.user.id, action: "update", table: "university_applications", record: req.params.id, details: { decision } });
    return "saved";
  });
  if (outcome === "missing") return missing(res);
  if (outcome === "milestones") return conflict(res, "This approval has milestones and cannot be reversed here.");
  res.json({ saved: true });
});

staffRouter.post("/applications/:id/milestones", edit, async (req, res) => {
  const { title, due, amount } = req.body || {};
  const name = text(title, 150);
  if (!name || !isDate(due) || typeof amount !== "string" || !/^\d{1,10}(\.\d{1,2})?$/.test(amount)) {
    return invalid(res, "Enter a milestone, a due date and a valid SBD amount.");
  }
  const milestone = await db.transaction(async trx => {
    const app = await trx("university_applications").where({ id: req.params.id }).forUpdate().first("decision");
    if (app?.decision !== "Approved") return null;
    const [row] = await trx("university_milestones").insert({ application_id: req.params.id, title: name, due_date: due, amount_sbd: amount }).returning("id");
    await logAudit(trx, { userId: req.user.id, action: "create", table: "university_milestones", record: row.id });
    return row;
  });
  if (!milestone) return conflict(res, "Approve the team before adding milestones.");
  res.status(201).json(milestone);
});

staffRouter.put("/milestones/:id", edit, async (req, res) => {
  const { report, released } = req.body || {};
  const progressReport = text(report, 3000);
  if (!progressReport || (released && (!isDate(released) || released > new Date().toISOString().slice(0, 10)))) {
    return invalid(res, "Enter a progress report and, if funds were released, a valid release date.");
  }
  const outcome = await db.transaction(async trx => {
    const row = await trx("university_milestones").where({ id: req.params.id }).forUpdate().first();
    if (!row) return "missing";
    if (row.released_on) return "released";
    if (released && Number(row.amount_sbd) <= 0) return "unfunded";
    await trx("university_milestones").where({ id: req.params.id }).update({ progress_report: progressReport, released_on: released || null });
    await logAudit(trx, { userId: req.user.id, action: "update", table: "university_milestones", record: req.params.id, details: { released: released || null } });
    return "saved";
  });
  if (outcome === "missing") return missing(res);
  if (outcome === "released") return conflict(res, "This milestone already has a recorded release.");
  if (outcome === "unfunded") return invalid(res, "This milestone has no funding to release.");
  res.json({ saved: true });
});

function isDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

module.exports = { publicRouter, staffRouter, publicProblems };
