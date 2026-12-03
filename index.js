// Express serves the public EJS pages and staff application assets.

// Load PORT (and any other settings) from .env. Never commit .env.
require("dotenv").config();

const path = require("path");
const crypto = require("crypto");
const express = require("express");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);
const { loadImpact } = require("./lib/public-impact");
const { getSiteData } = require("./lib/site-content");
const { connection } = require("./lib/db");

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === "production";

// On AWS, requests reach Node through the Beanstalk load balancer. Trusting that one hop
// lets Express see the real visitor IP (for rate limiting and the audit log) and know the
// original request was HTTPS (needed for "secure" cookies).
app.set("trust proxy", 1);

// EJS views for the public site
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
// Available in every template: the 800px + full-size srcset for a photo (lib/photo-library.js).
app.locals.photoSrcset = require("./lib/photo-library").srcsetFor;

// Compress text responses (HTML, CSS, JS, JSON) before sending: they shrink to about a
// quarter. On slow, expensive Solomon Islands data that's the cheapest speed-up there is.
// (Photos and fonts are already compressed formats, so the middleware skips them.)
app.use(require("compression")());

// Static files: /css/styles.css, /js/data.js, /js/main.js, /assets/img/…, /assets/logo/…
app.use(express.static(path.join(__dirname, "public")));
// The 3D library for the home page, served from our own install (package.json pins the
// version) instead of a third-party CDN, so the live site never depends on another website.
// Cached for a week: the file only changes when we upgrade the pinned version.
app.use("/vendor/three", express.static(path.join(__dirname, "node_modules/three/build"), { maxAge: "7d" }));
// Its add-ons from the same install (the 3D-model loader and the decoder for compressed models).
app.use("/vendor/three-addons", express.static(path.join(__dirname, "node_modules/three/examples/jsm"), { maxAge: "7d" }));
// Leaflet (the Impact Map's map library) straight from its npm package: pinned by
// package-lock.json, updated with npm like everything else, and no third-party CDN.
// Cached for a day; the files only change when the package version does.
app.use("/vendor/leaflet", express.static(path.join(__dirname, "node_modules", "leaflet", "dist"), { maxAge: "1d" }));

/* ---------- Staff API (/api/...) ----------
   The admin site and field app are static pages that talk to these JSON routes. */

// Parse JSON request bodies. Small limit: no API call needs more, and it blocks oversized posts.
app.use("/api", express.json({ limit: "100kb" }));

// Basic CSRF protection: every state-changing API call must be JSON. A malicious page on
// another site can't send a JSON body to us with the user's cookie without a CORS
// preflight, which we never approve. (Together with the SameSite cookie below.)
// One exception: the field app uploads photos (raw JPEG) and voice notes (raw audio) as
// they are; sending them as JSON text would make every file a third bigger on costly data. Browsers can't send an image/jpeg
// body cross-site without a CORS preflight either, so the protection still holds.
// The admin photo library (website photos and consent forms) uploads raw JPEG the same way.
app.use("/api", (req, res, next) => {
  const photoUpload = req.method === "PUT" &&
    ((req.path.startsWith("/field/media/") && req.is("image/jpeg")) ||
     (req.path.startsWith("/admin/photos/") && req.is("image/jpeg")) ||
     (req.path.startsWith("/field/voice/") && req.is(["audio/webm", "audio/ogg", "audio/mp4"])));
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && !req.is("application/json") && !photoUpload) {
    return res.status(415).json({ error: "Requests must be sent as JSON." });
  }
  next();
});

// Sessions are stored in PostgreSQL (table "session", created automatically) rather than
// in memory, so staff stay signed in when Beanstalk restarts or runs more than one server.
if (isProduction && !process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET must be set in production (Beanstalk environment property).");
}
app.use(
  session({
    store: new PgSession({ conObject: connection, createTableIfMissing: true }),
    name: "srca.sid",
    // Locally a random secret is fine (restarting just signs you out). On AWS it must be fixed.
    secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex"),
    resave: false,
    saveUninitialized: false, // no cookie until someone actually signs in
    rolling: true,            // each request pushes the expiry back (8 hours of inactivity)
    cookie: {
      httpOnly: true,         // page scripts can't read the cookie
      sameSite: "lax",        // not sent on cross-site form posts
      secure: isProduction,   // HTTPS only on AWS
      maxAge: 8 * 60 * 60 * 1000,
    },
  })
);

const university = require("./routes/university");
app.use("/api/university", university.publicRouter);
app.use("/api/admin/university", university.staffRouter);
app.use("/api/inquiries", require("./routes/inquiries"));
app.use("/api/auth", require("./routes/auth"));
app.use("/api/admin/users", require("./routes/admin-users"));
app.use("/api/admin/crm", require("./routes/admin-crm"));
app.use("/api/admin/projects", require("./routes/admin-projects"));
app.use("/api/field", require("./routes/field"));
app.use("/api/admin/field-entries", require("./routes/admin-field-review"));
app.use("/api/admin/audit", require("./routes/admin-audit"));
const content = require("./routes/admin-content");
app.use("/api/admin/content", content.api);
app.use("/api/admin/photos", require("./routes/admin-photos")); // photo library for the Content page


app.use("/api/admin", require("./routes/admin-dashboard"));

// Unknown API address: answer in JSON (the catch-all below would redirect to the home page).
app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

// API errors: log the details on the server, send the browser a plain message only
// (never stack traces or SQL, which would help an attacker).
app.use("/api", (err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong on our side. Please try again." });
});

// Photo files, with the consent/review check (routes/media.js). Not under /api because
// <img> tags load them directly.
app.use("/media", require("./routes/media"));

// Home page. "/index.html" is what the logo and "Back to Home" links point to.
app.get(["/", "/index.html"], async (req, res) => {
  // Site text (with published edits) for the few messages drawn on the server; the rest of the
  // home page is filled in by main.js from /js/site-data.js.
  const [impact, data] = await Promise.all([loadImpact(), getSiteData()]);
  res.render("index", { impact, data });
});

// Staff-only preview of unpublished page text (admin Content page).
app.use("/preview", content.preview);
app.use(require("./routes/public-pages").router);

// Anything else: a mistyped page address (no file extension) goes home; a missing file
// (CSS, image…) gets a real 404 so mistakes show up in the browser console instead of hiding.
app.use((req, res) => {
  if (!path.extname(req.path) && req.accepts("html")) return res.redirect("/");
  res.sendStatus(404);
});

app.listen(PORT, () => {
  console.log(`SR&C site running at http://localhost:${PORT}`);
});
