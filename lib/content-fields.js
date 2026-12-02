/*
  Which text on the public site staff can edit from the admin Content page.

  Each page lists its editable pieces as "fields". A field points at a spot in the default
  text (public/js/data.js) by path, e.g. "hero.headline" or "pillars.items.0.title".
  Published edits are stored per path, so:
  - Adding text to the site? Put it in data.js AND add a field here, or staff can't edit it.
  - Renaming or moving text in data.js? Update its path here too. An edit saved under an old
    path is simply ignored (the page shows data.js's text), so nothing breaks, but the edit
    stops showing until the path is fixed.

  NOT editable on purpose:
  - Results numbers: they must come from approved field entries (brief: results from data).
  - Link addresses, menu targets, photo files and project statuses: a typo there would break
    links or misreport a project, so those stay in code / the project records.

  Kinds of field:
    line        one line (headings, button labels)
    text        a paragraph
    email       an email address
    lines       a list, one item per line (e.g. goals)
    paragraphs  several paragraphs, separated by a blank line
*/
const defaults = require("../public/js/data");

const KINDS = {
  line: { max: 150 },
  email: { max: 254 },
  text: { max: 1500 },
  lines: { max: 300, maxItems: 30 },
  paragraphs: { max: 2000, maxItems: 12 },
};

/* ---------- Paths ---------- */
function getAt(obj, path) {
  return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
// Only replaces a value that already exists with the same shape (text for text, list for list),
// so an edit saved for an older layout can't add stray keys or turn a list into text.
function setAt(obj, path, value) {
  const keys = path.split(".");
  const last = keys.pop();
  const parent = keys.reduce((o, k) => (o == null ? undefined : o[k]), obj);
  if (parent == null || !Object.prototype.hasOwnProperty.call(parent, last)) return false;
  const current = parent[last];
  if (Array.isArray(current) !== Array.isArray(value) || (!Array.isArray(value) && typeof current !== "string")) return false;
  parent[last] = Array.isArray(value) ? value.slice() : value;
  return true;
}

/* ---------- Field builders ----------
   Each takes the default text (d) and only adds a field if that text exists, so optional
   text (e.g. a pillar without a "Supported by" line) never shows up as an empty box. */
function builder(d) {
  const fields = [];
  const add = (kind, path, label, hint, max) => {
    const value = getAt(d, path);
    const isList = kind === "lines" || kind === "paragraphs";
    if (isList ? !Array.isArray(value) : typeof value !== "string") return;
    fields.push({ path, label, kind, hint: hint || null, max: max || KINDS[kind].max, maxItems: KINDS[kind].maxItems || null });
  };
  return {
    fields,
    line: (path, label, hint, max) => add("line", path, label, hint, max),
    text: (path, label, hint, max) => add("text", path, label, hint, max),
    email: (path, label, hint) => add("email", path, label, hint),
    lines: (path, label, hint) => add("lines", path, label, hint),
    paragraphs: (path, label, hint) => add("paragraphs", path, label, hint),
  };
}
// A section of the editor form: a heading plus the fields `fill` adds.
function section(d, title, fill, note) {
  const b = builder(d);
  fill(b);
  return b.fields.length ? { title, note: note || null, fields: b.fields } : null;
}

const pillarIndex = (d, id) => d.ourWork.pillars.findIndex((p) => p.id === id);

function pillarSections(d, id) {
  const i = pillarIndex(d, id);
  const p = `ourWork.pillars.${i}`;
  const pillar = d.ourWork.pillars[i];
  return [
    section(d, "Page Heading", (b) => {
      b.line(`${p}.title`, "Pillar name", "Also used in the Our Work menu and buttons.", 60);
      b.text(`${p}.intro`, "Introduction", null, 600);
      b.text(`${p}.summary`, "Short summary", "Shown on the Our Work overview page.", 300);
    }),
    section(d, "Results Area", (b) => {
      b.line(`${p}.statusShort`, "Status (short)", "Shown on the Our Work overview while there are no results yet.");
      b.text(`${p}.statusNote`, "Status note", "Shown instead of results until the pilots report figures.", 500);
    }, "The results numbers come from approved field entries, so they can't be typed here."),
    section(d, "Goals", (b) => {
      pillar.goals.forEach((g, gi) => {
        b.line(`${p}.goals.${gi}.heading`, `Goal group ${gi + 1} heading`);
        b.lines(`${p}.goals.${gi}.items`, g.heading ? `${g.heading} goals` : "Goals", "One goal per line.");
      });
    }),
    section(d, "Projects", (b) => {
      pillar.projects.forEach((x, xi) => {
        b.line(`${p}.projects.${xi}.name`, `Project ${xi + 1} name`);
        b.line(`${p}.projects.${xi}.place`, `Project ${xi + 1} place`);
        b.text(`${p}.projects.${xi}.line`, `Project ${xi + 1} description`, null, 300);
      });
    }, "A project's status (Active, Planned pilot) comes from its project record."),
    section(d, "Photos", (b) => {
      if (pillar.feature) {
        b.line(`${p}.feature.title`, "Before and after: heading");
        for (const side of ["before", "after"]) {
          b.line(`${p}.feature.${side}.caption`, `${side === "before" ? "Before" : "After"} photo caption`, null, 200);
          b.text(`${p}.feature.${side}.alt`, `${side === "before" ? "Before" : "After"} photo description`, "Read aloud to people who can't see the photo.", 300);
        }
      }
      pillar.photos.forEach((ph, pi) => {
        b.line(`${p}.photos.${pi}.caption`, `Photo ${pi + 1} caption`, null, 200);
        b.text(`${p}.photos.${pi}.alt`, `Photo ${pi + 1} description`, "Read aloud to people who can't see the photo.", 300);
      });
    }, "Photos themselves are chosen in code for now; only their words are editable here."),
    section(d, "Support", (b) => {
      b.text(`${p}.fundedBy`, "Supported by", null, 400);
      b.line(`${p}.cta.label`, "Support button");
    }),
  ];
}

function textSections(d, key, sectionLabel) {
  const pg = `pages.${key}`;
  return d.pages[key].sections.map((s, si) => section(d, s.title || `${sectionLabel} ${si + 1}`, (b) => {
    b.line(`${pg}.sections.${si}.title`, "Heading");
    b.paragraphs(`${pg}.sections.${si}.paragraphs`, "Text", "Leave a blank line between paragraphs.");
    b.line(`${pg}.sections.${si}.link.label`, "Button");
  }));
}

function heading(d, key, extra) {
  return section(d, "Page Heading", (b) => {
    b.line(`pages.${key}.title`, "Page title", "The big heading at the top of the page.", 80);
    b.text(`pages.${key}.intro`, "Introduction", null, 500);
    if (extra) extra(b);
  });
}

/* ---------- The editable pages ----------
   key      admin address (#/content/<key>)
   slug     content_items.slug in the database (basic-needs is "basic-human-needs" there,
            matching the pillar's slug in the pillars table)
   type     content_items.content_type
   pillar   pillars.slug, for pillar pages
   path     the public address, for "View live page" and the preview */
const PAGES = [
  {
    key: "home", label: "Home", path: "/", slug: "home", type: "Homepage",
    sections: (d) => [
      section(d, "Top of the Page", (b) => {
        b.line("hero.headline", "Headline", "One short line, shown large over the photos.", 90);
        b.line("hero.cta", "Button", null, 40);
      }),
      section(d, "What We Do", (b) => {
        b.line("pillars.title", "Heading");
        b.text("pillars.intro", "Introduction", null, 300);
        d.pillars.items.forEach((p, i) => {
          b.line(`pillars.items.${i}.title`, `Card ${i + 1} title`, null, 60);
          b.text(`pillars.items.${i}.line`, `Card ${i + 1} text`, null, 200);
          b.line(`pillars.items.${i}.linkText`, `Card ${i + 1} link`, null, 60);
        });
      }),
      section(d, "Results", (b) => {
        b.line("results.title", "Heading");
        b.text("results.intro", "Introduction", null, 300);
        b.line("results.empty", "When there are no results yet", null, 200);
        b.line("results.unavailable", "When results can't be loaded", null, 200);
      }, "The numbers come from approved field entries, so they can't be typed here."),
      section(d, "Story", (b) => {
        b.line("story.heading", "Heading");
        b.text("story.body", "Text", null, 800);
        b.line("story.linkText", "Button", null, 60);
      }),
      section(d, "How You Can Help", (b) => {
        b.line("help.title", "Heading");
        b.text("help.intro", "Introduction", null, 300);
        d.help.items.forEach((h, i) => {
          b.line(`help.items.${i}.title`, `Card ${i + 1} title`, null, 60);
          b.text(`help.items.${i}.line`, `Card ${i + 1} text`, null, 200);
          b.line(`help.items.${i}.linkText`, `Card ${i + 1} link`, null, 60);
        });
      }),
      section(d, "Working Alongside", (b) => {
        b.line("partners.title", "Heading");
        d.partners.items.forEach((p, i) => b.line(`partners.items.${i}.name`, `Partner ${i + 1}`));
      }, "Only name partners who have agreed to be shown publicly."),
      section(d, "Menu and Footer (Every Page)", (b) => {
        d.nav.forEach((n, i) => b.line(`nav.${i}.label`, `Menu: ${n.label}`, null, 40));
        b.line("cta.label", "Menu button", "The highlighted button in the menu.", 40);
        b.text("footer.mission", "Footer: mission line", null, 200);
        b.line("contact.heading", "Footer: contact heading");
        b.line("footer.exploreHeading", "Footer: links heading");
        b.line("org.legal", "Footer: registration line");
        b.line("footer.photoCredit", "Footer: photo credit");
      }),
    ],
  },
  {
    key: "about", label: "About", path: "/about", slug: "about", type: "About page",
    sections: (d) => [
      heading(d, "about", (b) => b.line("pages.about.link.label", "Button at the bottom")),
      ...textSections(d, "about", "Section"),
      section(d, "Founders", (b) => {
        b.line("founders.names", "Heading (founders' names)");
        b.paragraphs("founders.paragraphs", "Biography", "Leave a blank line between paragraphs.");
      }),
    ],
  },
  {
    key: "our-work", label: "Our Work", path: "/our-work", slug: "our-work", type: "Our Work page",
    sections: (d) => [
      section(d, "Page Heading", (b) => {
        b.line("pages.our-work.title", "Page title", null, 80);
        b.text("ourWork.intro", "Introduction", null, 500);
      }),
      section(d, "Three Areas of Work", (b) => {
        b.line("ourWork.labels.pillarsHeading", "Heading");
        b.line("ourWork.labels.explorePrefix", "Button word", "Shown before the pillar name, e.g. “Explore Education”.", 40);
      }, "Each pillar's summary is edited on that pillar's page."),
      section(d, "How We Work", (b) => {
        b.line("ourWork.labels.howHeading", "Heading");
        d.ourWork.steps.forEach((s, i) => {
          b.line(`ourWork.steps.${i}.title`, `Step ${i + 1} title`);
          b.text(`ourWork.steps.${i}.text`, `Step ${i + 1} text`, null, 400);
        });
        b.line("ourWork.labels.accountabilityLink", "Link to Accountability");
      }),
      section(d, "Where We Work", (b) => {
        b.line("ourWork.labels.whereHeading", "Heading");
        b.line("ourWork.labels.whereLead", "Sentence start", "The town names are added after it automatically.");
        b.line("ourWork.labels.getInvolvedButton", "First button", null, 40);
        b.line("ourWork.labels.mapButton", "Second button", null, 60);
      }),
      section(d, "Headings on Every Pillar Page", (b) => {
        b.line("ourWork.labels.allOurWork", "Menu: back to overview", null, 40);
        b.line("ourWork.labels.resultsHeading", "Results heading");
        b.line("ourWork.labels.noResults", "When there are no results yet");
        b.line("ourWork.labels.resultsUnavailable", "When results can't be loaded");
        b.line("ourWork.labels.goalsHeading", "Goals heading");
        b.line("ourWork.labels.projectsHeading", "Projects heading");
        b.line("ourWork.labels.pilotLink", "Link to a pilot's profile");
        b.line("ourWork.labels.mapLink", "Link to the impact map");
        b.line("ourWork.labels.fieldHeading", "Photos heading");
        b.line("ourWork.labels.storiesHeading", "Stories heading");
        b.line("ourWork.labels.supportedBy", "“Supported by” label", null, 40);
        b.line("ourWork.labels.nextPrefix", "Next-pillar button word", "Shown before the next pillar's name.", 40);
      }),
    ],
  },
  { key: "education", label: "Our Work: Education", path: "/our-work/education", slug: "education", type: "Pillar page", pillar: "education", sections: (d) => pillarSections(d, "education") },
  { key: "basic-needs", label: "Our Work: Basic Needs", path: "/our-work/basic-needs", slug: "basic-human-needs", type: "Pillar page", pillar: "basic-human-needs", sections: (d) => pillarSections(d, "basic-needs") },
  { key: "job-creation", label: "Our Work: Job Creation", path: "/our-work/job-creation", slug: "job-creation", type: "Pillar page", pillar: "job-creation", sections: (d) => pillarSections(d, "job-creation") },
  {
    key: "impact-map", label: "Impact Map", path: "/impact-map", slug: "impact-map", type: "Impact map page",
    sections: (d) => [
      heading(d, "impact-map"),
      section(d, "Map", (b) => {
        b.line("pages.impact-map.listHeading", "Heading beside the map");
        b.line("pages.impact-map.loadMapButton", "Load-map button", null, 40);
        b.line("pages.impact-map.overviewMapButton", "Zoom-out button", "Replaces the load-map button once a town is shown.", 40);
        b.line("pages.impact-map.openMapLink", "Link to the full map", null, 60);
        b.line("pages.impact-map.populationLabel", "Population label", "Followed by the World Bank figure.", 80);
      }, "Town names and pins come from the project records."),
    ],
  },
  {
    key: "our-businesses", label: "Our Businesses", path: "/our-businesses", slug: "our-businesses", type: "Our businesses page",
    sections: (d) => [
      heading(d, "our-businesses", (b) => b.line("pages.our-businesses.link.label", "Button at the bottom")),
      ...textSections(d, "our-businesses", "Business"),
      section(d, "Each Pilot's Own Page", (b) => {
        b.line("pages.our-businesses.profile.directoryLink", "Link from this page to a pilot", null, 60);
        b.line("pages.our-businesses.profile.statusHeading", "Status heading");
        b.text("pages.our-businesses.profile.statusText", "Status text", null, 500);
        b.line("pages.our-businesses.profile.supportLink", "Button", null, 60);
      }, "A pilot's own page reuses its name and first paragraph from above."),
    ],
  },
  {
    key: "accountability", label: "Accountability", path: "/accountability", slug: "accountability", type: "Accountability page",
    sections: (d) => [
      heading(d, "accountability", (b) => b.line("pages.accountability.link.label", "Button at the bottom")),
      ...textSections(d, "accountability", "Section"),
    ],
  },
  {
    key: "contact", label: "Contact", path: "/contact", slug: "contact", type: "Contact page",
    sections: (d) => [
      heading(d, "contact"),
      section(d, "Office Details", (b) => {
        b.line("contact.officeHeading", "Heading");
        b.line("contact.address", "Street address", "Also shown in the footer of every page.", 200);
        b.line("contact.postalAddress", "Postal address", null, 200);
        b.email("contact.email", "Email", "Also shown in the footer of every page.");
      }, "Phone numbers are kept in code for now, because each one also needs a dialable version."),
    ],
  },
  {
    key: "get-involved", label: "Get Involved", path: "/get-involved", slug: "get-involved", type: "Get involved page",
    sections: (d) => [
      heading(d, "get-involved"),
      ...textSections(d, "get-involved", "Path"),
    ],
  },
];

// The form for one page, built from the default text (never from edits, so the set of
// fields only changes when the code changes).
function pageFields(page) {
  const d = defaults.create();
  return page.sections(d).filter(Boolean).map((s) => ({
    ...s,
    fields: s.fields.map((f) => ({ ...f, section: s.title, value: getAt(d, f.path) })),
  }));
}
const fieldList = (page) => pageFields(page).flatMap((s) => s.fields);
const findPage = (key) => PAGES.find((p) => p.key === key) || null;

/* ---------- Checking what the editor sends ----------
   Returns { fields, errors }: `fields` keeps only the values that differ from data.js, so a
   later wording change in code still shows wherever staff haven't changed that text. */
function cleanFields(page, input) {
  const errors = [];
  const out = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return { fields: out, errors: ["Nothing to save."] };
  for (const field of fieldList(page)) {
    if (!Object.prototype.hasOwnProperty.call(input, field.path)) continue;
    // Error messages name the section too ("Text (Story) can't be empty"), since labels repeat.
    const f = { ...field, label: `${field.label} (${field.section})` };
    let v = input[f.path];
    const isList = f.kind === "lines" || f.kind === "paragraphs";
    if (isList) {
      if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) { errors.push(`${f.label}: expected a list.`); continue; }
      v = v.map((x) => x.replace(/\0/g, "").replace(/\s+/g, " ").trim()).filter(Boolean);
      if (!v.length) { errors.push(`${f.label} can't be empty.`); continue; }
      if (v.length > f.maxItems) { errors.push(`${f.label}: up to ${f.maxItems} items.`); continue; }
      const long = v.find((x) => x.length > f.max);
      if (long) { errors.push(`${f.label}: each item can be up to ${f.max} characters.`); continue; }
    } else {
      if (typeof v !== "string") { errors.push(`${f.label}: expected text.`); continue; }
      // One block of text on the page, so line breaks and repeated spaces collapse to one space.
      v = v.replace(/\0/g, "").replace(/\s+/g, " ").trim();
      if (!v) { errors.push(`${f.label} can't be empty.`); continue; }
      if (v.length > f.max) { errors.push(`${f.label}: up to ${f.max} characters (now ${v.length}).`); continue; }
      if (f.kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { errors.push(`${f.label}: enter a valid email address.`); continue; }
    }
    if (JSON.stringify(v) !== JSON.stringify(f.value)) out[f.path] = v;
  }
  return { fields: out, errors };
}

// Lay saved edits over a fresh copy of the default text (before finishSiteData runs).
// Only paths that are still on this page's field list are applied.
function applyFields(base, page, fields) {
  if (!fields) return;
  const allowed = new Set(fieldList(page).map((f) => f.path));
  for (const [path, value] of Object.entries(fields)) {
    if (allowed.has(path)) setAt(base, path, value);
  }
}

// What a revision's body looks like. Older rows from the sample seed are plain text, not this
// format; they're ignored by the public site and shown as "older format" in the history.
const FORMAT = "srca-page-fields-v1";
function readBody(body) {
  try {
    const parsed = JSON.parse(body);
    return parsed && parsed.format === FORMAT && parsed.fields && typeof parsed.fields === "object" ? parsed.fields : null;
  } catch {
    return null;
  }
}
const writeBody = (fields) => JSON.stringify({ format: FORMAT, fields });

module.exports = { PAGES, findPage, pageFields, fieldList, cleanFields, applyFields, readBody, writeBody, getAt };
