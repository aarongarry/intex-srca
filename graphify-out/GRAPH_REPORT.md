# Graph Report - intex-srca  (2026-12-01)

## Corpus Check
- 36 files · ~50,591 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .woff2 2)

## Summary
- 289 nodes · 408 edges · 27 communities (15 shown, 12 thin omitted)
- Extraction: 90% EXTRACTED · 10% INFERRED · 0% AMBIGUOUS · INFERRED: 42 edges (avg confidence: 0.86)
- Token cost: 75,687 input · 0 output

## Community Hubs (Navigation)
- SR&C Organisation Profile
- Express Server & Packages
- Public Site Rendering
- Shared App Utilities
- Admin App Shell & Roles
- Admin CRM Screen
- Field App Shell
- Admin & Field App Design
- Photos, Credits & Consent
- Admin Field Review
- Admin University Board
- Admin Content Editor
- Admin Donor Updates
- Admin Stories & Photos
- Hero Slideshow
- Header Scroll Shadow
- Hero Scroll Effect

## God Nodes (most connected - your core abstractions)
1. `Solomon Rise and Care Association (SR&C)` - 15 edges
2. `el()` - 10 edges
3. `toDate()` - 10 edges
4. `docs/ Real SR&C Information Index` - 8 edges
5. `render()` - 7 edges
6. `renderHeader()` - 7 edges
7. `setUpSlideshow()` - 7 edges
8. `SR&C Materials Photo Inventory` - 7 edges
9. `SR&C Field App Shell (index.html)` - 7 edges
10. `pageUrl()` - 6 edges

## Surprising Connections (you probably didn't know these)
- `Replace Stock with SR&C Own Consented Photos` --semantically_similar_to--> `Real, Consented Content Rule (identifiable children)`  [INFERRED] [semantically similar]
  PHOTO-CREDITS.md → docs/materials/README.md
- `Content Editor edits public site data.js` --shares_data_with--> `sample: true Content Flag (public/js/data.js)`  [INFERRED]
  public/admin/index.html → docs/README.md
- `SR&C Web Photo Copies (public/assets/img/srca/)` --implements--> `WebP Two-Size Image Pattern (-800 copies)`  [EXTRACTED]
  docs/materials/README.md → PHOTO-CREDITS.md
- `Site Sample vs Real Profile Discrepancies` --references--> `Stock Landscape Photos (Unsplash/Pexels)`  [EXTRACTED]
  docs/README.md → PHOTO-CREDITS.md
- `Replace Stock with SR&C Own Consented Photos` --conceptually_related_to--> `SR&C Web Photo Copies (public/assets/img/srca/)`  [INFERRED]
  PHOTO-CREDITS.md → docs/materials/README.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **SR&C Four Program Areas** — docs_company_profile_education_support, docs_company_profile_housing_repair, docs_company_profile_clean_water_sanitation, docs_company_profile_humanitarian_assistance [EXTRACTED 1.00]
- **Sample-to-Real Content Replacement Workflow** — docs_readme_sample_content_flag, docs_readme_sample_vs_real_discrepancies, photo_credits_stock_landscape_photos, docs_materials_readme_srca_web_copies, public_admin_index_content_editor_data_js [INFERRED 0.85]
- **Shared Admin/Field App Architecture** — public_admin_index_admin_shell, public_field_index_field_shell, public_admin_index_three_layer_styles, public_admin_index_classic_deferred_scripts, public_admin_index_noindex [EXTRACTED 1.00]

## Communities (27 total, 12 thin omitted)

### Community 0 - "SR&C Organisation Profile"
Cohesion: 0.08
Nodes (39): Beneficiaries (Church members, wider community when directed), The Church of Jesus Christ of Latter-day Saints, Church P-13 Funds (authorized provider), Clean Water & Sanitation Program, SR&C Company Profile, SR&C Contact Information (Kukum Highway, Honiara), Core Values (Faith in Action, Compassion, Integrity, Self-Reliance, Family-Centred Support), CT 134 of 2026 Charitable Trust Registration (+31 more)

### Community 1 - "Express Server & Packages"
Cohesion: 0.06
Nodes (34): app, express, path, author, bugs, url, dependencies, dotenv@^18.0.10 (+26 more)

### Community 2 - "Public Site Rendering"
Cohesion: 0.13
Nodes (26): brandLink(), ctaLink(), el(), fillTextBindings(), formatDate(), formatNumber(), get(), hasItems() (+18 more)

### Community 3 - "Shared App Utilities"
Cohesion: 0.15
Nodes (18): businessDaysBetween(), date(), daysBetween(), esc(), html(), icon(), longDay(), month() (+10 more)

### Community 4 - "Admin App Shell & Roles"
Cohesion: 0.16
Nodes (11): blockedScreen(), can(), closeNav(), fakeBusy(), gatedButton(), reasonFor(), render(), renderSidebar() (+3 more)

### Community 5 - "Admin CRM Screen"
Cohesion: 0.15
Nodes (4): draftPanel(), drafts(), firstName(), genericDraft()

### Community 6 - "Field App Shell"
Cohesion: 0.19
Nodes (10): myEntries(), needsAction(), photosWaitingMB(), pillContent(), render(), renderAppbar(), renderTabbar(), setConn() (+2 more)

### Community 7 - "Admin & Field App Design"
Cohesion: 0.20
Nodes (13): Admin Screens (login, dashboard, CRM, field review, content, stories, projects, university, donor updates, system), SR&C Admin App Shell (index.html), Content Editor edits public site data.js, Google Fonts Link (Figtree + Young Serif), noindex Private Staff Tool, SR&C Field App Shell (index.html), Preloaded Self-Hosted Figtree Font, viewport-fit=cover Safe-Area Layout (+5 more)

### Community 8 - "Photos, Credits & Consent"
Cohesion: 0.22
Nodes (7): SR&C Web Photo Copies (public/assets/img/srca/), Hero Slideshow (4 slides), Pexels License, Photo Credits, Stock Landscape Photos (Unsplash/Pexels), Unsplash License, WebP Two-Size Image Pattern (-800 copies)

### Community 9 - "Admin Field Review"
Cohesion: 0.36
Nodes (8): caption(), consentList(), drawerBody(), drawerFoot(), entryCard(), metricsLine(), openDrawer(), typeBadge()

### Community 11 - "Admin Content Editor"
Cohesion: 0.33
Nodes (4): genericForm(), homeForm(), imagePicker(), input()

### Community 13 - "Admin Stories & Photos"
Cohesion: 0.53
Nodes (4): detail(), kb(), mountDetail(), story()

### Community 14 - "Hero Slideshow"
Cohesion: 0.53
Nodes (5): setUpSlideshow(), next(), play(), schedule(), show()

### Community 20 - "Header Scroll Shadow"
Cohesion: 1.00
Nodes (3): setUpHeaderShadow(), measure(), update()

### Community 21 - "Hero Scroll Effect"
Cohesion: 1.00
Nodes (3): setUpHeroScroll(), measure(), update()

## Knowledge Gaps
- **16 isolated node(s):** `Hero Slideshow (4 slides)`, `Pexels License`, `Unsplash License`, `Rising Together, Caring Forever`, `SR&C Vision` (+11 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 105 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `sample: true Content Flag (public/js/data.js)` connect `SR&C Organisation Profile` to `Admin & Field App Design`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **What connects `Hero Slideshow (4 slides)`, `Pexels License`, `Unsplash License` to the rest of the system?**
  _16 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `SR&C Organisation Profile` be split into smaller, more focused modules?**
  _Cohesion score 0.07692307692307693 - nodes in this community are weakly interconnected._
- **Why does `Content Editor edits public site data.js` connect `Admin & Field App Design` to `SR&C Organisation Profile`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Should `Express Server & Packages` be split into smaller, more focused modules?**
  _Cohesion score 0.06456456456456457 - nodes in this community are weakly interconnected._
- **Should `Public Site Rendering` be split into smaller, more focused modules?**
  _Cohesion score 0.12903225806451613 - nodes in this community are weakly interconnected._
- **Should `Admin CRM Screen` be split into smaller, more focused modules?**
  _Cohesion score 0.14705882352941177 - nodes in this community are weakly interconnected._