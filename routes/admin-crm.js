const express = require("express");
const { db } = require("../lib/db");
const { topics, values, eligibleOwners, suggestedFields } = require("../lib/inquiry-triage");
const { logAudit } = require("../lib/audit");
const { notifyAssigned } = require("../lib/notify");
const { requireLogin, requireRole } = require("../middleware/auth");

const router = express.Router();
const edit = requireRole("admin", "editor");
const types = ["Individual", "Family", "Foundation", "University", "Business", "Nonprofit", "Church", "Government", "Other"];
const statuses = ["New", "Contacted", "In conversation", "Partner/Donor", "Closed"];

router.use(requireLogin, requireRole("admin", "editor", "viewer"), (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

router.param("id", (req, res, next, value) => {
  if (!positiveId(value)) return res.status(400).json({ error: "Invalid record ID." });
  next();
});

function positiveId(value) {
  return /^[1-9]\d{0,9}$/.test(String(value)) && Number(value) <= 2147483647;
}

function problem(status, message) {
  return Object.assign(new Error(message), { crmStatus: status });
}

function field(body, key, label, limit, required = false) {
  const value = typeof body[key] === "string" ? body[key].trim() : "";
  if ((required && !value) || value.length > limit || value.includes("\0")) {
    throw problem(400, label + " must contain " + (required ? "1–" : "at most ") + limit + " characters.");
  }
  return value;
}

async function audit(trx, req, action, table, record, details) {
  await logAudit(trx, { userId: req.user.id, action, table, record, details });
}

function findAccount(conn, id) {
  return conn("accounts").where("account_id", id);
}

function findContact(conn, id) {
  return conn("contacts").where("contact_id", id);
}

const accountFields = ["account_id as id", "account_name as name", "account_type as type", "country", "status", "owner_user_id as ownerId"];
const contactFields = ["contact_id as id", "account_id as accountId", "first_name as firstName", "last_name as lastName", "email", "phone", "country"];

router.get("/directory", async (req, res) => {
  const [organizations, contacts] = await Promise.all([
    db("accounts").select(accountFields).orderBy("account_name").orderBy("account_id"),
    db("contacts").select(contactFields).orderBy("first_name").orderBy("last_name").orderBy("contact_id"),
  ]);
  res.json({ organizations, contacts, types });
});

for (const [method, path] of [["post", "/organizations"], ["put", "/organizations/:id"]]) {
  router[method](path, edit, async (req, res) => {
    const body = req.body || {};
    const values = {
      account_name: field(body, "name", "Name", 150, true),
      account_type: body.type,
      country: field(body, "country", "Country", 150) || "Not provided",
      updated_at: db.fn.now(),
    };
    if (!types.includes(values.account_type)) throw problem(400, "Choose a valid organization type.");
    const organization = await db.transaction(async (trx) => {
      const [row] = await (req.params.id
        ? findAccount(trx, req.params.id).update(values)
        : trx("accounts").insert(values)).returning(accountFields);
      if (!row) throw problem(404, "Organization not found.");
      await audit(trx, req, req.params.id ? "update" : "create", "accounts", row.id);
      return row;
    });
    res.status(req.params.id ? 200 : 201).json({ organization });
  });
}

for (const [method, path] of [["post", "/contacts"], ["put", "/contacts/:id"]]) {
  router[method](path, edit, async (req, res) => {
    const body = req.body || {};
    const email = field(body, "email", "Email", 255, true).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw problem(400, "Enter a valid email address.");
    const accountId = body.accountId === "" ? null : body.accountId ?? null;
    if (accountId !== null && !positiveId(accountId)) throw problem(400, "Choose a valid organization.");
    const contact = await db.transaction(async (trx) => {
      // Match public intake's email lock so both paths coordinate on a new contact.
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", ["inquiry:" + email]);
      // Only linked contacts need an account lock and an organization country fallback.
      const account = accountId === null ? null : await findAccount(trx, accountId).forKeyShare().first("account_id", "country");
      if (accountId !== null && !account) throw problem(400, "Choose an existing organization.");
      const values = {
        first_name: field(body, "firstName", "First name", 150, true),
        last_name: field(body, "lastName", "Last name", 150),
        email,
        phone: field(body, "phone", "Phone", 50) || null,
        account_id: account?.account_id ?? null,
        country: field(body, "country", "Country", 150) || account?.country || "Not provided",
      };
      const [row] = await (req.params.id
        ? findContact(trx, req.params.id).update(values)
        : trx("contacts").insert(values)).returning(contactFields);
      if (!row) throw problem(404, "Contact not found.");
      await audit(trx, req, req.params.id ? "update" : "create", "contacts", row.id);
      return row;
    });
    res.status(req.params.id ? 200 : 201).json({ contact });
  });
}

router.delete("/organizations/:id", requireRole("admin"), async (req, res) => {
  const id = req.params.id;
  await db.transaction(async (trx) => {
    // Lock the parent before checking dependencies because its foreign keys cascade.
    if (!await findAccount(trx, id).forUpdate().first()) throw problem(404, "Organization not found.");
    for (const table of ["contacts", "account_notes", "project_funding"]) {
      if (await trx(table).where("account_id", id).first()) {
        throw problem(409, "This organization has contacts, notes or funding records and cannot be deleted.");
      }
    }
    await findAccount(trx, id).del();
    await audit(trx, req, "delete", "accounts", id);
  });
  res.json({ deleted: true });
});

router.delete("/contacts/:id", requireRole("admin"), async (req, res) => {
  const id = req.params.id;
  await db.transaction(async (trx) => {
    if (!await findContact(trx, id).forUpdate().first()) throw problem(404, "Contact not found.");
    if (await trx("inquiries").where("contact_id", id).first()) {
      throw problem(409, "This contact has inquiries and cannot be deleted.");
    }
    await findContact(trx, id).del();
    await audit(trx, req, "delete", "contacts", id);
  });
  res.json({ deleted: true });
});

// Relationship ownership and shared notes are managed from the directory.
router.get("/organizations/:id/follow-up", async (req, res) => {
  const id = req.params.id;
  const organization = await findAccount(db, id)
    .leftJoin("users as owner", "owner.user_id", "accounts.owner_user_id")
    .first(accountFields, db.raw("concat_ws(' ', owner.first_name, owner.last_name) as \"ownerName\""));
  if (!organization) throw problem(404, "Organization not found.");

  const [owners, notes] = await Promise.all([
    eligibleOwners(db).select("u.user_id as id", db.raw("concat_ws(' ', u.first_name, u.last_name) as name")).orderBy("name"),
    db("account_notes as n").join("users as u", "u.user_id", "n.user_id")
      .where("n.account_id", id).orderBy("n.note_id", "desc")
      .select("n.note_id as id", "n.note_text as text", db.raw("concat_ws(' ', u.first_name, u.last_name) as author"),
        db.raw("to_char(n.created_at at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS') as created")),
  ]);
  res.json({ organization, owners, notes, statuses });
});

router.put("/organizations/:id/follow-up", edit, async (req, res) => {
  const { status, ownerId } = req.body || {};
  if (!statuses.includes(status) || (ownerId !== null && !positiveId(ownerId))) {
    throw problem(400, "Choose a valid status and owner.");
  }
  await db.transaction(async (trx) => {
    const account = await findAccount(trx, req.params.id).forUpdate().first("owner_user_id");
    if (!account) throw problem(404, "Organization not found.");
    if (ownerId !== null && Number(ownerId) !== account.owner_user_id &&
        !await eligibleOwners(trx).where("u.user_id", ownerId).forShare("u").first("u.user_id")) {
      throw problem(400, "Choose an active admin or editor.");
    }
    await findAccount(trx, req.params.id).update({ status, owner_user_id: ownerId, updated_at: trx.fn.now() });
    await audit(trx, req, "update", "accounts", req.params.id, { status, ownerId });
  });
  res.json({ saved: true });
});

router.post("/organizations/:id/notes", edit, async (req, res) => {
  const note = field(req.body || {}, "text", "Note", 2000, true);
  await db.transaction(async (trx) => {
    if (!await findAccount(trx, req.params.id).forKeyShare().first()) throw problem(404, "Organization not found.");
    const [row] = await trx("account_notes").insert({
      account_id: req.params.id, user_id: req.user.id, note_text: note,
    }).returning("note_id");
    await audit(trx, req, "create", "account_notes", row.note_id);
  });
  res.status(201).json({ saved: true });
});

// Public messages from the same contact can be triaged independently.
const findInquiry = (conn, id) => conn("inquiries").where({ inquiry_id: id });

router.delete("/inquiries/:id", requireRole("admin"), async (req, res) => {
  const id = req.params.id;
  await db.transaction(async trx => {
    // Serialize with triage reviews so a cleared inquiry cannot be deleted from a stale tab.
    const inquiry = await findInquiry(trx, id).forUpdate().first("is_spam");
    if (!inquiry) throw problem(404, "Inquiry not found.");
    if (!inquiry.is_spam) {
      const suggestion = await trx("ai_suggestions").where("inquiry_id", id)
        .orderBy("suggestion_id", "desc").first("spam_flag", "staff_review");
      if (!suggestion?.spam_flag || suggestion.staff_review) {
        throw problem(409, "Only inquiries in Spam review can be deleted.");
      }
    }
    await findInquiry(trx, id).del();
    await audit(trx, req, "delete", "inquiries", id, { from: "spam review" });
  });
  res.json({ deleted: true });
});

router.get("/inquiry-filters", async (req, res) => {
  const [owners, pillars] = await Promise.all([
    eligibleOwners(db).select("u.user_id as id", db.raw("concat_ws(' ', u.first_name, u.last_name) as name")).orderBy("name"),
    db("pillars").select("pillar_id as id", "pillar_name as name").orderBy("sort_order"),
  ]);
  res.json({ owners, pillars, statuses });
});

router.get("/inquiries/:id/follow-up", async (req, res) => {
  const id = req.params.id;
  const inquiry = await db("vw_inquiry_overview as v")
    .leftJoin("users as owner", "owner.user_id", "v.owner_user_id")
    .where("v.inquiry_id", id)
    .first("v.account_id as accountId", "v.inquiry_status as status", "v.owner_user_id as ownerId",
      "v.inquiry_type as type", "v.is_spam as spam",
      db.raw("concat_ws(' ', owner.first_name, owner.last_name) as \"ownerName\""));
  if (!inquiry) throw problem(404, "Inquiry not found.");
  const [owners, notes, pillars, selectedPillars, suggestion] = await Promise.all([
    eligibleOwners(db).select("u.user_id as id", db.raw("concat_ws(' ', u.first_name, u.last_name) as name")).orderBy("name"),
    db("inquiry_notes as n").join("users as u", "u.user_id", "n.user_id")
      .where("n.inquiry_id", id).orderBy("n.note_id", "desc")
      .select("n.note_id as id", "n.note_text as text", db.raw("concat_ws(' ', u.first_name, u.last_name) as author"),
        db.raw(`to_char(n.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS') as created`)),
    db("pillars").select("pillar_id as id", "pillar_name as name").orderBy("sort_order"),
    db("inquiry_pillars").where("inquiry_id", id).pluck("pillar_id"),
    db("ai_suggestions").where("inquiry_id", id).orderBy("suggestion_id", "desc").first(),
  ]);
  const triage = suggestion && {
    original: suggestedFields(suggestion), review: suggestion.staff_review, reviewedAt: suggestion.reviewed_at,
  };
  res.json({ inquiry, owners, notes, statuses, pillars, selectedPillars, triage });
});

router.put("/inquiries/:id/follow-up", edit, async (req, res) => {
  const id = req.params.id;
  const { status, ownerId, pillarIds, triage } = req.body || {};
  if ((status !== undefined && !statuses.includes(status)) || (ownerId !== null && !positiveId(ownerId)) ||
      !Array.isArray(pillarIds) || pillarIds.length > 10 || !pillarIds.every(positiveId)) {
    throw problem(400, "Choose a valid status, owner, and pillars.");
  }
  const selected = [...new Set(pillarIds.map(Number))];
  const corrected = triage === undefined ? null : parseTriage({ ...triage, owner: ownerId });
  // Remembered so the new owner is emailed only when the owner actually changed.
  let previousOwner = null;
  await db.transaction(async (trx) => {
    const inquiry = await findInquiry(trx, id).forUpdate().first("owner_user_id");
    if (!inquiry) throw problem(404, "Inquiry not found.");
    previousOwner = inquiry.owner_user_id;
    if (ownerId !== null && Number(ownerId) !== inquiry.owner_user_id &&
        !await eligibleOwners(trx).where("u.user_id", ownerId).forShare("u").first("u.user_id")) {
      throw problem(400, "Choose an active admin or editor.");
    }
    const pillars = await trx("pillars").whereIn("pillar_id", selected).forKeyShare().pluck("pillar_id");
    if (pillars.length !== selected.length) throw problem(400, "Choose a valid pillar.");
    const changes = { owner_user_id: ownerId };
    // Status is only sent when staff choose a different one. An assignment
    // from a stale tab must not overwrite someone else's contact decision.
    if (status !== undefined) {
      changes.status = status;
      if (status !== "Closed") changes.marked_responded_at = status === "New" ? null : trx.raw("coalesce(marked_responded_at, now())");
    }
    await findInquiry(trx, id).update(changes);
    await trx("inquiry_pillars").where("inquiry_id", id).whereNotIn("pillar_id", selected).del();
    if (selected.length) {
      await trx("inquiry_pillars").insert(selected.map(pillarId => ({ inquiry_id: id, pillar_id: pillarId })))
        .onConflict(["inquiry_id", "pillar_id"]).ignore();
    }
    if (corrected) {
      await saveTriageReview(trx, req, id, corrected);
      await findInquiry(trx, id).update({ is_spam: corrected.spam });
    }
    await audit(trx, req, "update", "inquiries", id, { status, ownerId, pillarIds: selected });
  });
  // After the commit, so nobody is emailed about a change that was rolled back. Not awaited.
  if (!corrected?.spam && ownerId !== null && Number(ownerId) !== previousOwner) notifyAssigned(id, ownerId, req.user.id);
  res.json({ saved: true });
});

router.put("/inquiries/:id/contacted", edit, async (req, res) => {
  const id = req.params.id;
  const contacted = req.body?.contacted;
  if (typeof contacted !== "boolean") throw problem(400, "Choose whether the inquiry was contacted.");
  await db.transaction(async trx => {
    const inquiry = await findInquiry(trx, id).forUpdate().first("status", "is_spam", "marked_responded_at");
    if (!inquiry) throw problem(404, "Inquiry not found.");
    if (inquiry.is_spam || !["New", "Contacted"].includes(inquiry.status)) {
      throw problem(409, "This inquiry's status has changed. Refresh the inbox and try again.");
    }
    if (!contacted && await trx("inquiry_replies").where({ inquiry_id: id, is_auto_reply: false })
      .whereNotNull("sent_at").first("reply_id")) {
      throw problem(409, "A sent reply is already recorded for this inquiry.");
    }
    const status = contacted ? "Contacted" : "New";
    if (inquiry.status === status && Boolean(inquiry.marked_responded_at) === contacted) return;
    await findInquiry(trx, id).update({
      status, marked_responded_at: contacted ? trx.raw("coalesce(marked_responded_at, now())") : null,
    });
    await audit(trx, req, "update", "inquiries", id, { status, contacted });
  });
  res.json({ contacted });
});

router.get("/triage-accuracy", async (req, res) => {
  const columns = { type: "suggested_type", pillar: "suggested_pillar_id", value: "likely_value", spam: "spam_flag", owner: "suggested_owner_id" };
  const result = await db("ai_suggestions")
    .whereNotNull("staff_review")
    .first(db.raw("count(*)::int as reviewed"), ...Object.entries(columns).map(([field, column]) =>
      db.raw("count(*) filter (where (staff_review -> ?::text) = (jsonb_build_object('value', ??) -> 'value'))::int as ??", [field, column, field])));
  res.json(result);
});

function parseTriage({ type, pillar, value, spam, owner }) {
  if (!topics.includes(type) || !values.includes(value) || typeof spam !== "boolean" ||
      (owner !== null && !positiveId(owner)) || (pillar !== null && !positiveId(pillar))) {
    throw problem(400, "Choose valid triage values.");
  }
  return { type, pillar: pillar === null ? null : Number(pillar), value, spam, owner: owner === null ? null : Number(owner) };
}

async function saveTriageReview(trx, req, id, corrected) {
  const suggestion = await trx("ai_suggestions").where("inquiry_id", id).orderBy("suggestion_id", "desc").first();
  if (!suggestion) throw problem(404, "No suggestion is available for this inquiry.");
  if (corrected.pillar !== null && !await trx("pillars").where("pillar_id", corrected.pillar).forKeyShare().first("pillar_id")) {
    throw problem(400, "Choose a valid pillar.");
  }

  const original = suggestedFields(suggestion);
  const previous = suggestion.staff_review;
  if (previous && Object.keys(corrected).every(field => previous[field] === corrected[field])) return;
  const changes = Object.keys(corrected).filter(field =>
    corrected[field] !== original[field] && (!previous || corrected[field] !== previous[field]));
  if (changes.length) {
    await trx("ai_overrides").insert(changes.map(field => ({
      suggestion_id: suggestion.suggestion_id, user_id: req.user.id, field_changed: field,
      original_value: JSON.stringify(original[field]), corrected_value: JSON.stringify(corrected[field]),
    })));
  }
  await trx("ai_suggestions").where("suggestion_id", suggestion.suggestion_id).update({
    staff_review: corrected, reviewed_by: req.user.id, reviewed_at: trx.fn.now(),
  });
  await audit(trx, req, "update", "inquiries", id, { triage: corrected, suggestionId: suggestion.suggestion_id });
}

// Keep the previous endpoint working for staff with the CRM already open.
router.put("/inquiries/:id/triage", edit, async (req, res) => {
  const id = req.params.id;
  const corrected = parseTriage(req.body || {});
  await db.transaction(async trx => {
    if (!await findInquiry(trx, id).forUpdate().first("inquiry_id")) throw problem(404, "Inquiry not found.");
    if (corrected.owner !== null && !await eligibleOwners(trx).where("u.user_id", corrected.owner).forShare("u").first("u.user_id")) {
      throw problem(400, "Choose an active admin or editor.");
    }
    await saveTriageReview(trx, req, id, corrected);
    await findInquiry(trx, id).update({ owner_user_id: corrected.owner, is_spam: corrected.spam });
  });
  res.json({ saved: true });
});

router.post("/inquiries/:id/notes", edit, async (req, res) => {
  const note = field(req.body || {}, "text", "Note", 2000, true);
  await db.transaction(async (trx) => {
    const inquiry = await findInquiry(trx, req.params.id).forKeyShare().first("inquiry_id");
    if (!inquiry) throw problem(404, "Inquiry not found.");
    const [row] = await trx("inquiry_notes").insert({
      inquiry_id: req.params.id, user_id: req.user.id, note_text: note,
    }).returning("note_id");
    await audit(trx, req, "create", "inquiry_notes", row.note_id, { inquiryId: req.params.id });
  });
  res.status(201).json({ saved: true });
});

router.use((error, req, res, next) => {
  if (error.crmStatus) return res.status(error.crmStatus).json({ error: error.message });
  if (error.code === "23505") return res.status(409).json({ error: "A contact already uses that email address." });
  next(error);
});

module.exports = router;
