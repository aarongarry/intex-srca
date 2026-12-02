# Graph Report - intex-srca  (2026-12-02)

## Corpus Check
- 93 files · ~109,945 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 2, .woff2 2, .example 1)

## Summary
- 742 nodes · 1219 edges · 56 communities (36 shown, 20 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 89 edges (avg confidence: 0.85)
- Token cost: 152,985 input · 0 output

## Graph Freshness
- Built from commit: `ef6ae345`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- SR&C Organisation Profile
- Express Server & Packages
- Public Site Rendering
- Shared App Utilities
- Admin App Shell & Roles
- loadWebsiteInquiries
- Field App Shell
- Admin & Field App Design
- content-fields.js
- Admin Field Review
- screens/university.js
- content.js
- Admin Donor Updates
- Admin Stories & Photos
- field.js
- projects.js
- Admin Login & MFA
- system.js
- SRCA database (`db/`)
- admin-audit.js
- routes/university.js
- AGENTS.md: guide for AI coding assistants
- public-page.js
- partials/
- new.js
- deploy.yml
- routes/auth.js
- admin-content.js
- admin-field-review.js
- js/sync.js
- open
- db.js
- admin-crm.js
- totp.js
- admin-audit.js
- store.js
- admin-projects.js
- photo-prep.js
- photos.js
- staff-setup.js
- sw.js

## God Nodes (most connected - your core abstractions)
1. `db` - 32 edges
2. `express` - 17 edges
3. `logAudit()` - 15 edges
4. `requireLogin()` - 15 edges
5. `Solomon Rise and Care Association (SR&C)` - 15 edges
6. `requireRole()` - 11 edges
7. `entryCard()` - 10 edges
8. `drawerBody()` - 10 edges
9. `el()` - 10 edges
10. `toDate()` - 10 edges

## Surprising Connections (you probably didn't know these)
- `Replace Stock with SR&C Own Consented Photos` --semantically_similar_to--> `Real, Consented Content Rule (identifiable children)`  [INFERRED] [semantically similar]
  PHOTO-CREDITS.md → docs/materials/README.md
- `audit()` --calls--> `logAudit()`  [EXTRACTED]
  routes/admin-crm.js → lib/audit.js
- `Content Editor edits public site data.js` --shares_data_with--> `sample: true Content Flag (public/js/data.js)`  [INFERRED]
  public/admin/index.html → docs/README.md
- `insertDraft()` --calls--> `logAudit()`  [EXTRACTED]
  routes/admin-content.js → lib/audit.js
- `save()` --calls--> `logAudit()`  [EXTRACTED]
  routes/admin-projects.js → lib/audit.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Shared Admin/Field App Architecture** — public_admin_index_admin_shell, public_field_index_field_shell, public_admin_index_three_layer_styles, public_admin_index_classic_deferred_scripts, public_admin_index_noindex [EXTRACTED 1.00]
- **SR&C Four Program Areas** — docs_company_profile_education_support, docs_company_profile_housing_repair, docs_company_profile_clean_water_sanitation, docs_company_profile_humanitarian_assistance [EXTRACTED 1.00]
- **Sample-to-Real Content Replacement Workflow** — docs_readme_sample_content_flag, docs_readme_sample_vs_real_discrepancies, photo_credits_stock_landscape_photos, docs_materials_readme_srca_web_copies, public_admin_index_content_editor_data_js [INFERRED 0.85]

## Communities (56 total, 20 thin omitted)

### Community 0 - "SR&C Organisation Profile"
Cohesion: 0.06
Nodes (46): Beneficiaries (Church members, wider community when directed), The Church of Jesus Christ of Latter-day Saints, Church P-13 Funds (authorized provider), Clean Water & Sanitation Program, SR&C Company Profile, SR&C Contact Information (Kukum Highway, Honiara), Core Values (Faith in Action, Compassion, Integrity, Self-Reliance, Family-Centred Support), CT 134 of 2026 Charitable Trust Registration (+38 more)

### Community 1 - "Express Server & Packages"
Cohesion: 0.05
Nodes (45): author, bugs, url, dependencies, @aws-sdk/client-s3@^3.1183.0, bcryptjs@^3.0.3, compression@^1.8.2, connect-pg-simple@^10.0.0 (+37 more)

### Community 2 - "Public Site Rendering"
Cohesion: 0.09
Nodes (33): brandLink(), ctaLink(), el(), fillTextBindings(), formatNumber(), get(), hasItems(), icon() (+25 more)

### Community 3 - "Shared App Utilities"
Cohesion: 0.15
Nodes (18): businessDaysBetween(), date(), daysBetween(), esc(), html(), icon(), longDay(), month() (+10 more)

### Community 4 - "Admin App Shell & Roles"
Cohesion: 0.15
Nodes (15): blockedScreen(), boot(), can(), closeNav(), fakeBusy(), fieldOnlyScreen(), gatedButton(), loadShell() (+7 more)

### Community 6 - "Field App Shell"
Cohesion: 0.20
Nodes (8): connection(), lastSyncText(), myReports(), needsAction(), render(), renderAppbar(), renderTabbar(), waitingCount()

### Community 7 - "Admin & Field App Design"
Cohesion: 0.20
Nodes (13): Admin Screens (login, dashboard, CRM, field review, content, stories, projects, university, donor updates, system), SR&C Admin App Shell (index.html), Content Editor edits public site data.js, Google Fonts Link (Figtree + Young Serif), noindex Private Staff Tool, SR&C Field App Shell (index.html), Preloaded Self-Hosted Figtree Font, viewport-fit=cover Safe-Area Layout (+5 more)

### Community 8 - "content-fields.js"
Cohesion: 0.10
Nodes (32): applyFields(), builder(), cleanFields(), fieldList(), getAt(), heading(), KINDS, mediaIds() (+24 more)

### Community 9 - "Admin Field Review"
Cohesion: 0.17
Nodes (19): consentBadge(), decide(), drawerBody(), drawerFoot(), entryCard(), hasConflict(), invalidate(), metricsLine() (+11 more)

### Community 10 - "screens/university.js"
Cohesion: 0.49
Nodes (9): actions(), applicationCard(), area(), input(), milestoneForm(), mount(), load(), option() (+1 more)

### Community 11 - "content.js"
Cohesion: 0.16
Nodes (13): fieldHtml(), loadPage(), openHistory(), photoFieldHtml(), previewSrc(), reload(), same(), startingValues() (+5 more)

### Community 12 - "Admin Donor Updates"
Cohesion: 0.16
Nodes (17): actions(), directory(), contactForm(), organizationForm(), followUp(), input(), mountDirectory(), bind() (+9 more)

### Community 13 - "Admin Stories & Photos"
Cohesion: 0.53
Nodes (4): detail(), kb(), mountDetail(), story()

### Community 14 - "field.js"
Cohesion: 0.08
Nodes (27): checkKey(), CONTENT_TYPES, fs, fullPath(), open(), path, ROOT, s3() (+19 more)

### Community 15 - "projects.js"
Cohesion: 0.29
Nodes (3): mount(), refresh(), projectDialog()

### Community 17 - "Admin Login & MFA"
Cohesion: 0.60
Nodes (3): errorBox(), stepOne(), stepTwo()

### Community 18 - "system.js"
Cohesion: 0.29
Nodes (6): auditQuery(), loadAudit(), openInvite(), openRoleEditor(), refresh(), showSetupLink()

### Community 20 - "SRCA database (`db/`)"
Cohesion: 0.09
Nodes (20): `03_field_app.sql`: field app additions (Dec 1), Added: columns, Added: tables, Changed, Removed, Rules the app code must follow, Setup / rebuild (local), SRCA database (`db/`) (+12 more)

### Community 22 - "routes/university.js"
Cohesion: 0.12
Nodes (12): loadPopulation(), refreshPopulation(), express, router, siteDataScript(), edit, express, publicProblems() (+4 more)

### Community 25 - "AGENTS.md: guide for AI coding assistants"
Cohesion: 0.40
Nodes (4): AGENTS.md: guide for AI coding assistants, Rules for this project, Start here: the knowledge graph, Where things are

### Community 32 - "new.js"
Cohesion: 0.11
Nodes (25): bindDate(), bindPersonForm(), bindVoice(), dateChoice(), discard(), draft(), go(), gpsText() (+17 more)

### Community 34 - "deploy.yml"
Cohesion: 0.07
Nodes (27): concurrency, cancel-in-progress, group, runs-on, steps, env, AWS_REGION, DEPLOY_ROLE_ARN (+19 more)

### Community 35 - "routes/auth.js"
Cohesion: 0.12
Nodes (21): clientIp(), logAudit(), { createHash, randomBytes }, issueInvitation(), storedToken(), loadUser(), publicUser(), requireLogin() (+13 more)

### Community 36 - "admin-content.js"
Cohesion: 0.16
Nodes (20): findPage(), db, labels, loadImpact(), longDate, api, checkBase(), checkPhotos() (+12 more)

### Community 37 - "admin-field-review.js"
Cohesion: 0.15
Nodes (16): consentStateSql(), requireRole(), express, overdueInquiries(), router, ts(), day(), edit (+8 more)

### Community 38 - "js/sync.js"
Cohesion: 0.25
Nodes (15): notify(), payloadFor(), pending(), refreshMyReports(), refreshSetup(), request(), run(), next() (+7 more)

### Community 39 - "open"
Cohesion: 0.23
Nodes (11): find(), load(), open(), body(), draw(), drawGrid(), drawUpload(), onClick() (+3 more)

### Community 40 - "db.js"
Cohesion: 0.15
Nodes (12): app, crypto, express, path, PgSession, session, connection, knex (+4 more)

### Community 41 - "admin-crm.js"
Cohesion: 0.14
Nodes (10): accountFields, audit(), contactFields, edit, express, field(), problem(), router (+2 more)

### Community 42 - "totp.js"
Cohesion: 0.27
Nodes (7): RFC-4226, base32Decode(), base32Encode(), codeForStep(), crypto, generateSecret(), verify()

### Community 43 - "admin-audit.js"
Cohesion: 0.31
Nodes (8): cell(), sendCsv(), toCsv(), express, filtered(), isId(), router, ts()

### Community 44 - "store.js"
Cohesion: 0.33
Nodes (6): clearAll(), local(), openDb(), readJson(), tx(), writeJson()

### Community 45 - "admin-projects.js"
Cohesion: 0.32
Nodes (7): edit, express, router, save(), statuses, validDate(), validId()

### Community 46 - "photo-prep.js"
Cohesion: 0.67
Nodes (5): decode(), decodeWithImg(), prepare(), prepareForm(), toJpeg()

### Community 47 - "photos.js"
Cohesion: 0.70
Nodes (4): decode(), decodeWithImg(), prepare(), toJpeg()

### Community 48 - "staff-setup.js"
Cohesion: 0.50
Nodes (3): form, notice, token

## Knowledge Gaps
- **18 isolated node(s):** `RFC-4226`, `partials/`, `Core Values (Faith in Action, Compassion, Integrity, Self-Reliance, Family-Centred Support)`, `Relief Society Sisters`, `Rising Together, Caring Forever` (+13 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 272 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `express` connect `db.js` to `Express Server & Packages`, `routes/auth.js`, `admin-content.js`, `admin-field-review.js`, `admin-crm.js`, `admin-audit.js`, `admin-projects.js`, `field.js`, `routes/university.js`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **What connects `RFC-4226`, `partials/`, `Core Values (Faith in Action, Compassion, Integrity, Self-Reliance, Family-Centred Support)` to the rest of the system?**
  _18 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `SR&C Organisation Profile` be split into smaller, more focused modules?**
  _Cohesion score 0.058823529411764705 - nodes in this community are weakly interconnected._
- **Why does `db` connect `admin-content.js` to `Express Server & Packages`, `routes/auth.js`, `admin-field-review.js`, `db.js`, `content-fields.js`, `admin-crm.js`, `admin-audit.js`, `admin-projects.js`, `field.js`, `routes/university.js`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `Express Server & Packages` be split into smaller, more focused modules?**
  _Cohesion score 0.051418439716312055 - nodes in this community are weakly interconnected._
- **Why does `logAudit()` connect `routes/auth.js` to `admin-content.js`, `admin-field-review.js`, `content-fields.js`, `admin-crm.js`, `admin-audit.js`, `admin-projects.js`, `field.js`, `routes/university.js`?**
  _High betweenness centrality (0.007) - this node is a cross-community bridge._
- **Should `Public Site Rendering` be split into smaller, more focused modules?**
  _Cohesion score 0.09358974358974359 - nodes in this community are weakly interconnected._