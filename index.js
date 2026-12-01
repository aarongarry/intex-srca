/*
  SR&C public website (Draft 2): Express server.

  Why it's set up this way
  - The site itself is plain HTML, CSS and JavaScript (no build step). The two pages live
    in views/ as EJS files so they fit this repo's Express + EJS structure, but their
    content is byte-for-byte the original HTML: EJS passes it through untouched.
  - Everything the pages load (CSS, JS, images, logo) is served as-is from public/.
  - The pages link to each other as "index.html" and "coming-soon.html?page=…" (relative
    links, so the same files also work opened straight from disk). The routes below
    answer to those exact paths, so no link in the HTML has to change.
*/

// Load PORT (and any other settings) from .env. Never commit .env.
require("dotenv").config();

const path = require("path");
const crypto = require("crypto");
const express = require("express");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);
const { connection } = require("./lib/db");

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === "production";

// On AWS, requests reach Node through the Beanstalk load balancer. Trusting that one hop
// lets Express see the real visitor IP (for rate limiting and the audit log) and know the
// original request was HTTPS (needed for "secure" cookies).
app.set("trust proxy", 1);

// EJS views: views/index.ejs and views/coming-soon.ejs
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Static files: /css/styles.css, /js/data.js, /js/main.js, /assets/img/…, /assets/logo/…
app.use(express.static(path.join(__dirname, "public")));

/* ---------- Staff API (/api/...) ----------
   The admin site and field app are static pages that talk to these JSON routes. */

// Parse JSON request bodies. Small limit: no API call needs more, and it blocks oversized posts.
app.use("/api", express.json({ limit: "100kb" }));

// Basic CSRF protection: every state-changing API call must be JSON. A malicious page on
// another site can't send a JSON body to us with the user's cookie without a CORS
// preflight, which we never approve. (Together with the SameSite cookie below.)
app.use("/api", (req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && !req.is("application/json")) {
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

app.use("/api/auth", require("./routes/auth"));
app.use("/api/admin", require("./routes/admin-dashboard"));

// Unknown API address: answer in JSON (the catch-all below would redirect to the home page).
app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

// API errors: log the details on the server, send the browser a plain message only
// (never stack traces or SQL, which would help an attacker).
app.use("/api", (err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong on our side. Please try again." });
});

// Home page. "/index.html" is what the logo and "Back to Home" links point to.
app.get(["/", "/index.html"], (req, res) => {
  res.render("index");
});

// Shared placeholder for pages not built yet. Every nav link, card and the Donate button
// point here with ?page=<key>; js/main.js reads that key and shows the page name.
app.get(["/coming-soon.html", "/coming-soon"], (req, res) => {
  res.render("coming-soon");
});

// Anything else: a mistyped page address (no file extension) goes home; a missing file
// (CSS, image…) gets a real 404 so mistakes show up in the browser console instead of hiding.
app.use((req, res) => {
  if (!path.extname(req.path) && req.accepts("html")) return res.redirect("/");
  res.sendStatus(404);
});

app.listen(PORT, () => {
  console.log(`SR&C site running at http://localhost:${PORT}`);
});
