/*
  Route guards for the staff API.

  requireLogin  → the request must come from a signed-in staff member.
  requireRole() → ...and that member must have one of the listed roles.

  Why we re-read the user from the database on every request instead of trusting the
  session copy: if an admin deactivates someone or changes their role, it takes effect
  on that person's very next click, not when their session happens to expire.
  (One indexed lookup per request is cheap for a staff tool.)

  The browser's role is only used to hide buttons. These checks are the real security:
  the UI can be edited by anyone with dev tools, the server can't.
*/
const { db } = require("../lib/db");

// Role names in the database → short keys the front end uses (admin, editor, viewer, field).
const ROLE_KEYS = { Admin: "admin", Editor: "editor", Viewer: "viewer", "Field Staff": "field" };

// Load the signed-in user (with role) or null.
async function loadUser(userId) {
  return db("users as u")
    .join("roles as r", "r.role_id", "u.role_id")
    .where("u.user_id", userId)
    .first(
      "u.user_id", "u.staff_email", "u.first_name", "u.last_name", "u.is_active",
      "u.mfa_enrolled", "u.public_title", "u.last_login_at", "r.role_name"
    );
}

// The fields we're happy to send to the browser (never the password hash or MFA secret).
function publicUser(u) {
  return {
    id: u.user_id,
    name: `${u.first_name} ${u.last_name}`,
    firstName: u.first_name,
    email: u.staff_email,
    role: ROLE_KEYS[u.role_name] || "viewer",
    roleName: u.role_name,
    title: u.public_title,
    mfaEnrolled: u.mfa_enrolled,
    lastLoginAt: u.last_login_at,
  };
}

async function requireLogin(req, res, next) {
  try {
    const userId = req.session && req.session.userId;
    if (!userId) return res.status(401).json({ error: "Please sign in." });

    const user = await loadUser(userId);
    if (!user || !user.is_active) {
      // Deactivated (or deleted) since signing in: end the session immediately.
      req.session.destroy(() => {});
      return res.status(401).json({ error: "Your account is no longer active." });
    }
    req.user = publicUser(user);
    next();
  } catch (err) {
    next(err);
  }
}

// Usage: router.get("/thing", requireLogin, requireRole("admin", "editor"), handler)
function requireRole(...allowed) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Please sign in." });
    if (!allowed.includes(req.user.role)) {
      return res.status(403).json({ error: "Your role doesn't have access to this." });
    }
    next();
  };
}

module.exports = { requireLogin, requireRole, loadUser, publicUser, ROLE_KEYS };
