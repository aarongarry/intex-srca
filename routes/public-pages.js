const express = require("express");
const data = require("../public/js/data");

const router = express.Router();

// Keep old prototype links and bookmarks working as their pages move to stable URLs.
router.get(["/coming-soon", "/coming-soon.html"], (req, res, next) => {
  const key = req.query.page;
  if (typeof key !== "string") return next();

  const destination = Object.hasOwn(data.pageLinks, key) ? data.pageLinks[key] : null;
  if (destination) return res.redirect(destination);
  if (Object.hasOwn(data.pages, key)) return res.redirect("/" + key);

  res.status(404).render("public-page", { data, key: "", page: data.notFound });
});

for (const [key, page] of Object.entries(data.pages)) {
  router.get("/" + key, (req, res) => {
    res.render("public-page", { data, key, page });
  });
}

module.exports = router;
