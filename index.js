// Express serves the public EJS pages and staff application assets.

// Load PORT (and any other settings) from .env. Never commit .env.
require("dotenv").config();

const path = require("path");
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

// EJS views for the public site
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Static files: /css/styles.css, /js/data.js, /js/main.js, /assets/img/…, /assets/logo/…
app.use(express.static(path.join(__dirname, "public")));

// Home page. "/index.html" is what the logo and "Back to Home" links point to.
app.get(["/", "/index.html"], (req, res) => {
  res.render("index");
});

app.use(require("./routes/public-pages"));

// Anything else: a mistyped page address (no file extension) goes home; a missing file
// (CSS, image…) gets a real 404 so mistakes show up in the browser console instead of hiding.
app.use((req, res) => {
  if (!path.extname(req.path) && req.accepts("html")) return res.redirect("/");
  res.sendStatus(404);
});

app.listen(PORT, () => {
  console.log(`SR&C site running at http://localhost:${PORT}`);
});
