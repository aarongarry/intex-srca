/*
  Public pages. Text comes from lib/site-content.js: data.js defaults plus the edits staff
  published from the admin Content page. Results come from approved records
  (lib/public-impact.js), map pins from public projects (lib/public-map.js) and population
  figures from the World Bank (lib/world-bank-population.js).

  GET /js/site-data.js   the same text for the browser (the home page and the shared header
                         and footer are drawn by main.js from window.SRCA_DATA)
  GET /<page>            every entry in siteData.pages, drawn by views/public-page.ejs
*/
const express = require("express");
const { loadImpact } = require("../lib/public-impact");
const { loadMapProjects } = require("../lib/public-map");
const { loadBusiness, loadAccountability, loadPartners } = require("../lib/public-org");
const { loadPopulation } = require("../lib/world-bank-population");
const defaults = require("../public/js/data");
const { getSiteData } = require("../lib/site-content");

const router = express.Router();
const { publicProblems } = require("./university");

router.get("/university-projects", async (req, res) => {
  const [data, problems] = await Promise.all([getSiteData(), publicProblems()]);
  const page = {
    title: "University Projects",
    intro: "Explore projects from Solomon Rise & Care and apply with your university team.",
    navKey: "get-involved",
    partial: "university-projects",
  };
  res.render("public-page", { data, key: "university-projects", page, problems });
});

// JSON is valid JavaScript, so the text can be handed over as a tiny script. "<" is escaped so
// no edited text can ever close a <script> tag, even if this is someday inlined into a page.
function siteDataScript(data) {
  return "window.SRCA_DATA = " + JSON.stringify(data).replace(/</g, "\\u003c") + ";\n";
}

router.get("/js/site-data.js", async (req, res) => {
  const data = await getSiteData();
  // no-cache = "check with the server each time". Express adds an ETag, so an unchanged file
  // costs a tiny 304 reply on a slow connection, and a published edit shows on the next visit.
  res.set({ "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-cache" });
  res.send(siteDataScript(data));
});

// Keep old prototype links and bookmarks working as their pages move to stable URLs.
router.get(["/coming-soon", "/coming-soon.html"], async (req, res) => {
  const key = req.query.page;
  if (typeof key === "string") {
    if (Object.hasOwn(defaults.pageLinks, key)) return res.redirect(defaults.pageLinks[key]);
    if (Object.hasOwn(defaults.pages, key)) return res.redirect("/" + key);
  }
  const data = await getSiteData();
  res.status(404).render("public-page", { data, key: "", page: data.notFound });
});

// Live figures a page needs, by which partial draws it. Also used by the staff preview.
async function pageExtras(page) {
  const impact = page.partial === "our-work" || page.partial === "pillar" ? await loadImpact(true) : null;
  const population = page.partial === "impact-map" ? await loadPopulation() : null;
  // The map page draws the pins; Our Work names the same towns in "where we work".
  const map = page.partial === "impact-map" || page.partial === "our-work" ? await loadMapProjects() : null;
  // About (partners), Accountability (spending + documents), business profiles (facts).
  const org = page.partial === "about" ? await loadPartners()
    : page.partial === "accountability" ? await loadAccountability()
    : page.partial === "business-profile" ? await loadBusiness(page.businessSlug)
    : {};
  return { impact, population, map, ...org };
}

// The set of pages (their addresses) comes from the code; only their text is editable.
for (const key of Object.keys(defaults.pages)) {
  router.get("/" + key, async (req, res) => {
    const data = await getSiteData();
    const page = data.pages[key];
    res.render("public-page", { data, key, page, ...(await pageExtras(page)) });
  });
}

module.exports = { router, siteDataScript, pageExtras };
