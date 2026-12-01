/*
  SRCA public website (Draft 2): Express server.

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
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

// EJS views: views/index.ejs and views/coming-soon.ejs
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Static files: /css/styles.css, /js/data.js, /js/main.js, /assets/img/…, /assets/logo/…
app.use(express.static(path.join(__dirname, "public")));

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
  console.log(`SRCA site running at http://localhost:${PORT}`);
});
