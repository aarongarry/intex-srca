/*
  Staff sign-in: /api/auth/*

  POST /api/auth/login   { email, password }  → signed in, or { mfaRequired: true }
  POST /api/auth/mfa     { code }             → finishes sign-in for MFA users
  POST /api/auth/logout                       → ends the session
  GET  /api/auth/me                           → who is signed in (401 if nobody)

  Security choices, and why:
  - Passwords are checked with bcrypt (slow on purpose, so stolen hashes are hard to crack).
  - The same "Email or password is incorrect" message for an unknown email and a wrong
    password, and a bcrypt check even for unknown emails, so an attacker can't use the
    message or the response time to find out which emails have accounts.
  - Rate limiting: 10 failed attempts per IP per 15 minutes on login and on MFA.
  - session.regenerate() at sign-in gives the user a brand-new session ID, so an ID an
    attacker planted earlier ("session fixation") is worthless.
  - MFA is two steps: after the password, the session only holds "waiting for a code"
    for 5 minutes. Nothing else in the API accepts that half-signed-in state.
  - Every sign-in and sign-out is written to the audit log.
*/
const express = require("express");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit");
const { db } = require("../lib/db");
const totp = require("../lib/totp");
const { storedToken } = require("../lib/staff-invitation");
const { logAudit, clientIp } = require("../lib/audit");
const { requireLogin, loadUser, publicUser } = require("../middleware/auth");

const router = express.Router();

// Only failed attempts count toward the limit, so staff who sign in correctly are never blocked.
const signInLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts. Please wait 15 minutes and try again." },
});

// A bcrypt hash of a random string, made once at startup. Comparing against it when the
// email doesn't exist makes "unknown email" take as long as "wrong password".
const DUMMY_HASH = bcrypt.hashSync(require("crypto").randomBytes(16).toString("hex"), 10);

const MFA_WINDOW_MS = 5 * 60 * 1000;

// Field staff may be out of signal for days, then need their phone to sync the moment it
// reconnects, with nobody around to type a password. So a sign-in from the field app
// ({ device: "field" }) lasts 30 days of inactivity instead of 8 hours. That's a reasonable
// trade-off because field accounts can only send reports, not read the CRM or export data.
const FIELD_SESSION_MS = 30 * 24 * 60 * 60 * 1000;

// Put a fully signed-in user into a fresh session.
function startSession(req, user, fieldDevice) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = user.user_id;
      if (fieldDevice) req.session.cookie.maxAge = FIELD_SESSION_MS;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

async function finishSignIn(req, res, user, usedMfa, fieldDevice) {
  await startSession(req, user, fieldDevice);
  await db("users").where({ user_id: user.user_id }).update({ last_login_at: db.fn.now() });
  await logAudit(db, {
    userId: user.user_id, action: "login", table: "users", record: user.user_id,
    details: { mfa: usedMfa, device: fieldDevice ? "field" : "web" }, ip: clientIp(req),
  });
  res.json({ user: publicUser(await loadUser(user.user_id)) });
}

router.post("/login", signInLimiter, async (req, res, next) => {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    if (!email || !password) {
      return res.status(400).json({ error: "Enter your email and password." });
    }

    // Case-insensitive match (the users_staff_email_ci index makes this fast).
    const user = await db("users")
      .whereRaw("LOWER(staff_email) = LOWER(?)", [email])
      .first("user_id", "password_hash", "is_active", "mfa_enrolled");

    const passwordOk = await bcrypt.compare(password, user && user.is_active ? user.password_hash : DUMMY_HASH);
    if (!user || !passwordOk || !user.is_active) {
      return res.status(401).json({ error: "Email or password is incorrect." });
    }

    if (user.mfa_enrolled) {
      // Step 1 of 2 done. Remember who's mid-sign-in, but don't sign them in yet.
      return req.session.regenerate((err) => {
        if (err) return next(err);
        req.session.pendingMfaUserId = user.user_id;
        req.session.pendingMfaAt = Date.now();
        req.session.pendingFieldDevice = req.body.device === "field";
        res.json({ mfaRequired: true });
      });
    }

    await finishSignIn(req, res, user, false, req.body.device === "field");
  } catch (err) {
    next(err);
  }
});

const setupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10,
  message: { error: "Too many setup attempts. Try again in 15 minutes." },
});

router.post("/setup", setupLimiter, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { token, password } = req.body || {};
  const stored = typeof token === "string" && storedToken(token);
  const invalid = { error: "This setup link is invalid, expired, or already used. Ask an admin for a new one." };
  if (!stored) return res.status(400).json(invalid);
  if (typeof password !== "string" || password.length < 15 || Buffer.byteLength(password, "utf8") > 72) {
    return res.status(400).json({ error: "Choose a password with at least 15 characters and at most 72 UTF-8 bytes." });
  }
  const user = await db("users")
    .join("roles", "roles.role_id", "users.role_id")
    .where({ password_hash: stored, is_active: false }).first("user_id", "role_name");
  if (!user) return res.status(400).json(invalid);
  const hash = await bcrypt.hash(password, 12);
  if (!storedToken(token)) return res.status(400).json(invalid);
  const activated = await db.transaction(async trx => {
    // Match the pending digest again to prevent a rotated or redeemed link from being reused.
    const count = await trx("users").where({ user_id: user.user_id, password_hash: stored, is_active: false })
      .update({ password_hash: hash, is_active: true });
    if (count) await logAudit(trx, { userId: user.user_id, action: "update", table: "users",
      record: user.user_id, details: { setupCompleted: true } });
    return count;
  });
  if (!activated) return res.status(400).json(invalid);
  res.json({ activated: true, fieldStaff: user.role_name === "Field Staff" });
});

router.post("/mfa", signInLimiter, async (req, res, next) => {
  try {
    const pendingId = req.session.pendingMfaUserId;
    const fresh = pendingId && Date.now() - req.session.pendingMfaAt < MFA_WINDOW_MS;
    if (!fresh) {
      return res.status(401).json({ error: "Your sign-in timed out. Please enter your password again.", restart: true });
    }

    const user = await db("users").where({ user_id: pendingId }).first("user_id", "mfa_secret", "is_active");
    if (!user || !user.is_active || !user.mfa_secret) {
      return res.status(401).json({ error: "Please sign in again.", restart: true });
    }
    if (!totp.verify(user.mfa_secret, String(req.body.code || "").trim())) {
      return res.status(401).json({ error: "That code didn't match. Check your authenticator app and try again." });
    }

    await finishSignIn(req, res, user, true, !!req.session.pendingFieldDevice);
  } catch (err) {
    next(err);
  }
});

router.post("/logout", async (req, res) => {
  const userId = req.session && req.session.userId;
  if (userId) {
    // Log first, while we still know who it was. A failed log write shouldn't block sign-out.
    await logAudit(db, { userId, action: "logout", table: "users", record: userId, ip: clientIp(req) }).catch(() => {});
  }
  req.session.destroy(() => {
    res.clearCookie("srca.sid");
    res.json({ ok: true });
  });
});

router.get("/me", requireLogin, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
