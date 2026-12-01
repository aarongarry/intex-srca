const express = require("express");
const { db } = require("../lib/db");
const { logAudit } = require("../lib/audit");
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

const eligibleOwners = (conn) => conn("users as u")
  .join("roles as r", "r.role_id", "u.role_id")
  .where("u.is_active", true)
  .whereIn("r.role_name", ["Admin", "Editor"]);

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
    if (!positiveId(body.accountId)) throw problem(400, "Choose an organization.");
    const contact = await db.transaction(async (trx) => {
      // Match public intake's email lock so both paths coordinate on a new contact.
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", ["inquiry:" + email]);
      const account = await findAccount(trx, body.accountId).forKeyShare().first("account_id", "country");
      if (!account) throw problem(400, "Choose an existing organization.");
      const values = {
        first_name: field(body, "firstName", "First name", 150, true),
        last_name: field(body, "lastName", "Last name", 150),
        email,
        phone: field(body, "phone", "Phone", 50) || null,
        account_id: account.account_id,
        country: field(body, "country", "Country", 150) || account.country,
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

// Inquiry follow-up is attached to the account in the existing schema. Inquiries
// from contacts in that account share its status, owner and staff notes.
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

router.use((error, req, res, next) => {
  if (error.crmStatus) return res.status(error.crmStatus).json({ error: error.message });
  if (error.code === "23505") return res.status(409).json({ error: "A contact already uses that email address." });
  next(error);
});

module.exports = router;
