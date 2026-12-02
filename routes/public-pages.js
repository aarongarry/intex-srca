const express = require("express");
const { loadImpact } = require("../lib/public-impact");
const { loadPopulation } = require("../lib/world-bank-population");
const data = require("../public/js/data");

const router = express.Router();

// Keep old prototype links and bookmarks working as their pages move to stable URLs.
router.get(["/coming-soon", "/coming-soon.html"], (req, res) => {
  const key = req.query.page;
  if (typeof key === "string") {
    if (Object.hasOwn(data.pageLinks, key)) return res.redirect(data.pageLinks[key]);
    if (Object.hasOwn(data.pages, key)) return res.redirect("/" + key);
  }

  res.status(404).render("public-page", { data, key: "", page: data.notFound });
});

for (const [key, page] of Object.entries(data.pages)) {
  router.get("/" + key, async (req, res) => {
    const impact = page.partial === "our-work" || page.partial === "pillar" ? await loadImpact(true) : null;
    const population = page.partial === "impact-map" ? await loadPopulation() : null;
    res.render("public-page", { data, key, page, impact, population });
  });
}

module.exports = router;
