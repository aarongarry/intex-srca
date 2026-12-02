const express = require("express");
const { db } = require("../lib/db");
const { logAudit } = require("../lib/audit");
const { requireLogin, requireRole, ROLE_KEYS } = require("../middleware/auth");
const { PREFIX, issueInvitation } = require("../lib/staff-invitation");

const router = express.Router();
const roles = Object.fromEntries(Object.entries(ROLE_KEYS).map(([name, key]) => [key, name]));

router.use(requireLogin, requireRole("admin"), (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

router.get("/", async (req, res) => {
  const rows = await db("users as u").join("roles as r", "u.role_id", "r.role_id")
    .select("u.user_id", "u.first_name", "u.last_name", "u.staff_email", "u.is_active", "u.mfa_enrolled",
      "u.last_login_at", "r.role_name", db.raw("(NOT u.is_active AND u.password_hash LIKE ?) AS pending", [PREFIX + "%"]))
    .orderBy("u.first_name").orderBy("u.last_name");
  res.json({ users: rows.map(u => ({
    id: u.user_id, name: [u.first_name, u.last_name].filter(Boolean).join(" "), email: u.staff_email,
    active: u.is_active, pending: u.pending, role: ROLE_KEYS[u.role_name], roleName: u.role_name,
    mfa: u.mfa_enrolled, lastLogin: u.last_login_at,
  })) });
});

router.post("/", async (req, res, next) => {
  const { name, email, role } = req.body || {};
  const fullName = typeof name === "string" ? name.trim() : "";
  const address = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!fullName || fullName.length > 150 || address.length > 255 || /\0/.test(fullName + address) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || typeof role !== "string" || !Object.hasOwn(roles, role)) {
    return res.status(400).json({ error: "Enter a name, valid email, and staff role." });
  }
  const [firstName, ...lastName] = fullName.split(/\s+/);
  const { token, stored } = issueInvitation();
  try {
    await db.transaction(async trx => {
      const staffRole = await trx("roles").where("role_name", roles[role]).first("role_id");
      // Pending staff cannot sign in. The tagged digest becomes a bcrypt hash at activation.
      const [user] = await trx("users").insert({ first_name: firstName, last_name: lastName.join(" "),
        staff_email: address, role_id: staffRole.role_id, is_active: false, password_hash: stored }).returning("user_id");
      await logAudit(trx, { userId: req.user.id, action: "create", table: "users", record: user.user_id });
    });
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ error: "A staff account already uses that email." });
    return next(error);
  }
  res.status(201).json({ token });
});

router.put("/:id/role", async (req, res) => {
  const id = Number(req.params.id);
  const { role } = req.body || {};
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return res.status(400).json({ error: "Invalid user ID." });
  if (typeof role !== "string" || !Object.hasOwn(roles, role)) {
    return res.status(400).json({ error: "Choose a valid staff role." });
  }

  const result = await db.transaction(async trx => {
    const user = await trx("users as u").join("roles as r", "r.role_id", "u.role_id")
      .where("u.user_id", id).forUpdate("u").first("r.role_name");
    if (!user) return 404;
    if (user.role_name === "Admin" || id === req.user.id) return 403;
    if (user.role_name === roles[role]) return 200;

    const newRole = await trx("roles").where("role_name", roles[role]).first("role_id");
    await trx("users").where("user_id", id).update({ role_id: newRole.role_id });
    await logAudit(trx, { userId: req.user.id, action: "update", table: "users", record: id,
      details: { previousRole: ROLE_KEYS[user.role_name], role } });
    return 200;
  });

  if (result === 404) return res.status(404).json({ error: "Staff account not found." });
  if (result === 403) return res.status(403).json({ error: "Admin roles cannot be changed." });
  res.json({ role });
});

router.post("/:id/setup-link", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return res.status(400).json({ error: "Invalid user ID." });
  const { token, stored } = issueInvitation();
  const replaced = await db.transaction(async trx => {
    const count = await trx("users").where({ user_id: id, is_active: false })
      .whereLike("password_hash", PREFIX + "%").update({ password_hash: stored });
    if (count) await logAudit(trx, { userId: req.user.id, action: "update", table: "users",
      record: id, details: { setupLinkReplaced: true } });
    return count;
  });
  if (!replaced) return res.status(409).json({ error: "This account is no longer awaiting setup." });
  res.json({ token });
});

/*
  Reset someone's MFA (lost or replaced phone). Admin only (this whole router is).
  Clears the secret and turns MFA off; next time they sign in with just their password
  and can set it up again on the new phone. Audit-logged with who did it.
*/
router.post("/:id/mfa-reset", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return res.status(400).json({ error: "Invalid user ID." });
  const count = await db.transaction(async trx => {
    const n = await trx("users").where({ user_id: id, mfa_enrolled: true })
      .update({ mfa_secret: null, mfa_enrolled: false });
    if (n) await logAudit(trx, { userId: req.user.id, action: "update", table: "users", record: id,
      details: { mfaReset: true } });
    return n;
  });
  if (!count) return res.status(409).json({ error: "Two-step sign-in is already off for this account." });
  res.json({ ok: true });
});

module.exports = router;
