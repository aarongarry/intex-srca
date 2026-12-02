# Graph Report - intex-srca  (2026-12-02)

## Corpus Check
- 84 files · ~102,272 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 2, .woff2 2, .example 1)

## Summary
- 705 nodes · 1142 edges · 55 communities (38 shown, 17 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 98 edges (avg confidence: 0.85)
- Token cost: 152,985 input · 0 output

## Graph Freshness
- Built from commit: `4b121ed5`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Website Content CMS
- Packages & Inquiry API
- Public Site Renderer
- Field App: New Report
- Photo & Voice Storage
- AWS Deploy Workflow
- University Board & Sync
- SR&C Organisation Profile
- db
- Field Review Screen
- Shared UI Helpers
- Admin App Shell
- Live CRM Directory
- Database Rules & Guide
- Content Editor Screen
- Field Review API & CSV
- Photo Consent Policy
- Admin Pages & Security Rules
- Field App Shell
- CRM API
- Project Guide (AGENTS.md)
- admin-audit.js
- MFA Codes (TOTP)
- db.js
- Projects API
- Users, Roles & Audit Screen
- Field Sync Data Rules
- Field Offline Store
- Photo Credits & Licenses
- Projects Screen
- Dashboard API & Roles
- Secrets & Setup Docs
- Stories Prototype
- Admin Sign-In
- Phone Photo Shrinking
- Inquiry Form & Map Script
- Fonts & Page Budget
- Staff Setup Page
- Pillar Page Template
- Inquiry Search
- Page Template
- Offline Service Worker
- admin-users.js

## God Nodes (most connected - your core abstractions)
1. `db` - 27 edges
2. `AGENTS.md AI Assistant Guide` - 19 edges
3. `SRCA Database Guide` - 16 edges
4. `express` - 15 edges
5. `Solomon Rise and Care Association (SR&C)` - 14 edges
6. `logAudit()` - 13 edges
7. `requireLogin()` - 13 edges
8. `docs/ Real SR&C Information Index` - 13 edges
9. `el()` - 12 edges
10. `SR&C Photo Inventory (41 photos)` - 12 edges

## Surprising Connections (you probably didn't know these)
- `SR&C Photo Inventory (41 photos)` --semantically_similar_to--> `vw_public_media View`  [INFERRED] [semantically similar]
  docs/materials/README.md → db/README.md
- `education-classroom Consent Exception` --conceptually_related_to--> `Photo Consent Rule`  [AMBIGUOUS]
  docs/materials/README.md → AGENTS.md
- `bcrypt Password Hashing Rule` --conceptually_related_to--> `Staff Password Setup Page`  [INFERRED]
  db/README.md → public/admin/setup.html
- `Staff Invitation Setup-Link Workflow` --references--> `Staff Password Setup Page`  [INFERRED]
  README.MD → public/admin/setup.html
- `Field App Offline-first PWA` --references--> `SR&C Field App Shell Page`  [INFERRED]
  AGENTS.md → public/field/index.html

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Slow-Network Field Performance Choices** — public_field_index_inline_critical_css, public_field_index_static_signin, public_field_index_self_hosted_fonts, public_field_index_no_libraries [EXTRACTED 1.00]
- **SR&C Four Program Areas** — docs_company_profile_education_support, docs_company_profile_housing_repair, docs_company_profile_clean_water_sanitation, docs_company_profile_humanitarian_assistance [EXTRACTED 1.00]
- **Field App Offline Sync Flow** — agents_field_pwa, db_readme_offline_sync_rule, db_readme_field_entry_revisions, db_readme_consent_client_uuid, db_readme_03_field_app [INFERRED 0.85]
- **Public Data Leak Prevention (consent, views, upload gating)** — db_readme_public_views_only_rule, db_readme_vw_public_media, db_readme_upload_complete, agents_photo_consent_rule, docs_materials_readme_photo_review_dir [INFERRED 0.85]

## Communities (55 total, 17 thin omitted)

### Community 0 - "Website Content CMS"
Cohesion: 0.07
Nodes (44): applyFields(), builder(), cleanFields(), fieldList(), findPage(), getAt(), heading(), KINDS (+36 more)

### Community 1 - "Packages & Inquiry API"
Cohesion: 0.06
Nodes (38): author, bugs, url, dependencies, bcryptjs@^3.0.3, compression@^1.8.2, connect-pg-simple@^10.0.0, dotenv@^18.0.10 (+30 more)

### Community 2 - "Public Site Renderer"
Cohesion: 0.08
Nodes (37): brandLink(), ctaLink(), el(), fillTextBindings(), formatNumber(), get(), hasItems(), icon() (+29 more)

### Community 3 - "Field App: New Report"
Cohesion: 0.11
Nodes (25): bindDate(), bindPersonForm(), bindVoice(), dateChoice(), discard(), draft(), go(), gpsText() (+17 more)

### Community 4 - "Photo & Voice Storage"
Cohesion: 0.11
Nodes (19): fs, fullPath(), open(), path, ROOT, save(), CONSENT_METHODS, DEFAULT_METRICS (+11 more)

### Community 5 - "AWS Deploy Workflow"
Cohesion: 0.07
Nodes (27): concurrency, cancel-in-progress, group, runs-on, steps, env, AWS_REGION, DEPLOY_ROLE_ARN (+19 more)

### Community 6 - "University Board & Sync"
Cohesion: 0.13
Nodes (17): scoreCell(), total(), notify(), payloadFor(), pending(), refreshMyReports(), refreshSetup(), request() (+9 more)

### Community 7 - "SR&C Organisation Profile"
Cohesion: 0.11
Nodes (24): Beneficiaries (Church members, wider community when directed), The Church of Jesus Christ of Latter-day Saints, Church P-13 Funds (authorized provider), Clean Water & Sanitation Program, SR&C Contact Information (Kukum Highway, Honiara), Core Values (Faith in Action, Compassion, Integrity, Self-Reliance, Family-Centred Support), CT 134 of 2026 Charitable Trust Registration, Education Support Program (+16 more)

### Community 8 - "db"
Cohesion: 0.22
Nodes (12): clientIp(), db, loadUser(), bcrypt, DUMMY_HASH, express, finishSignIn(), rateLimit (+4 more)

### Community 9 - "Field Review Screen"
Cohesion: 0.17
Nodes (19): consentBadge(), decide(), drawerBody(), drawerFoot(), entryCard(), hasConflict(), invalidate(), metricsLine() (+11 more)

### Community 10 - "Shared UI Helpers"
Cohesion: 0.15
Nodes (18): businessDaysBetween(), date(), daysBetween(), esc(), html(), icon(), longDay(), month() (+10 more)

### Community 11 - "Admin App Shell"
Cohesion: 0.15
Nodes (15): blockedScreen(), boot(), can(), closeNav(), fakeBusy(), fieldOnlyScreen(), gatedButton(), loadShell() (+7 more)

### Community 12 - "Live CRM Directory"
Cohesion: 0.16
Nodes (17): actions(), directory(), contactForm(), organizationForm(), followUp(), input(), mountDirectory(), bind() (+9 more)

### Community 13 - "Database Rules & Guide"
Cohesion: 0.15
Nodes (11): 01_schema.sql (33 tables, 9 views), 02_seed_sample.sql Demo Seed, SRCA Database Guide, Demo Staff Logins, inquiry_replies Table, Public Metric and Content Views (vw_public_*, vw_published_content, vw_business_performance), reset.sql (local only), vw_inquiry_overview View (+3 more)

### Community 14 - "Content Editor Screen"
Cohesion: 0.16
Nodes (12): fieldHtml(), loadPage(), openHistory(), previewSrc(), reload(), same(), startingValues(), stateBadge() (+4 more)

### Community 15 - "Field Review API & CSV"
Cohesion: 0.24
Nodes (11): consentStateSql(), day(), edit, express, loadEntries(), lockPending(), name(), problem() (+3 more)

### Community 16 - "Photo Consent Policy"
Cohesion: 0.20
Nodes (16): SR&C Company Profile, Church Branding on Water Tanks, education-classroom Consent Exception, SR&C Photo Inventory (41 photos), Child Photo Review Folder (docs/materials/photo-review/), photos.json Photo Catalogue, Photo Fits by Site Section, The Church of Jesus Christ of Latter-day Saints (Partner) (+8 more)

### Community 17 - "Admin Pages & Security Rules"
Cohesion: 0.17
Nodes (8): Staff API Routes (routes/admin-*.js), Design Tokens Stylesheet (public/css/styles.css), SR&C Admin Shell Page, 15-Character Minimum Password, Staff Password Setup Page, SR&C Field App Shell Page, Field App PWA Manifest, Staff Invitation Setup-Link Workflow

### Community 18 - "Field App Shell"
Cohesion: 0.20
Nodes (8): connection(), lastSyncText(), myReports(), needsAction(), render(), renderAppbar(), renderTabbar(), waitingCount()

### Community 19 - "CRM API"
Cohesion: 0.12
Nodes (13): logAudit(), writeBody(), insertDraft(), accountFields, audit(), contactFields, edit, express (+5 more)

### Community 20 - "Project Guide (AGENTS.md)"
Cohesion: 0.21
Nodes (9): AGENTS.md AI Assistant Guide, Editable Content Fields (lib/content-fields.js, lib/site-content.js), Express + EJS Server (index.js), Field App Offline-first PWA, graphify-out Knowledge Graph, Shared Mock Data (shared/js/mock-data.js), window.SRCA_DATA Default Public Text (public/js/data.js), CLAUDE.md Project Guide (+1 more)

### Community 21 - "admin-audit.js"
Cohesion: 0.31
Nodes (8): cell(), sendCsv(), toCsv(), express, filtered(), isId(), router, ts()

### Community 22 - "MFA Codes (TOTP)"
Cohesion: 0.27
Nodes (7): RFC-4226, base32Decode(), base32Encode(), codeForStep(), crypto, generateSecret(), verify()

### Community 23 - "db.js"
Cohesion: 0.10
Nodes (17): app, crypto, express, path, PgSession, session, connection, knex (+9 more)

### Community 24 - "Projects API"
Cohesion: 0.32
Nodes (7): edit, express, router, save(), statuses, validDate(), validId()

### Community 25 - "Users, Roles & Audit Screen"
Cohesion: 0.29
Nodes (6): auditQuery(), loadAudit(), openInvite(), openRoleEditor(), refresh(), showSetupLink()

### Community 26 - "Field Sync Data Rules"
Cohesion: 0.22
Nodes (8): Field API and Media Routes (routes/field.js, routes/media.js), 03_field_app.sql Field App Additions, consents.client_uuid, field_entry_revisions Table, project_metrics Table, media.upload_complete Flag, voice_notes Table, vw_public_media View

### Community 27 - "Field Offline Store"
Cohesion: 0.33
Nodes (6): clearAll(), local(), openDb(), readJson(), tx(), writeJson()

### Community 28 - "Photo Credits & Licenses"
Cohesion: 0.25
Nodes (6): Hero Slideshow (4 slides), Pexels License, Photo Credits, Stock Landscape Photos (Unsplash/Pexels), Unsplash License, WebP Two-Size Image Pattern (-800 copies)

### Community 29 - "Projects Screen"
Cohesion: 0.29
Nodes (3): mount(), refresh(), projectDialog()

### Community 30 - "Dashboard API & Roles"
Cohesion: 0.29
Nodes (7): publicUser(), requireLogin(), requireRole(), express, overdueInquiries(), router, ts()

### Community 31 - "Secrets & Setup Docs"
Cohesion: 0.40
Nodes (3): .env Database Configuration, SR&C Project README, Troubleshooting Guide

### Community 32 - "Stories Prototype"
Cohesion: 0.53
Nodes (4): detail(), kb(), mountDetail(), story()

### Community 35 - "Admin Sign-In"
Cohesion: 0.60
Nodes (3): errorBox(), stepOne(), stepTwo()

### Community 36 - "Phone Photo Shrinking"
Cohesion: 0.70
Nodes (4): decode(), decodeWithImg(), prepare(), toJpeg()

### Community 38 - "Fonts & Page Budget"
Cohesion: 0.50
Nodes (5): Figtree Variable Font, 1 MB First-Load Budget, Self-Hosted Fonts (Field App), SIL Open Font License 1.1, Young Serif Font

### Community 39 - "Staff Setup Page"
Cohesion: 0.50
Nodes (3): form, notice, token

### Community 54 - "admin-users.js"
Cohesion: 0.22
Nodes (7): { createHash, randomBytes }, issueInvitation(), storedToken(), ROLE_KEYS, express, roles, router

## Ambiguous Edges - Review These
- `education-classroom Consent Exception` → `Photo Consent Rule`  [AMBIGUOUS]
  docs/materials/README.md · relation: conceptually_related_to

## Knowledge Gaps
- **26 isolated node(s):** `RFC-4226`, `partials/`, `reset.sql (local only)`, `vw_staff_dashboard View`, `SR&C Core Values` (+21 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 247 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **17 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `express` connect `db.js` to `Website Content CMS`, `Packages & Inquiry API`, `Photo & Voice Storage`, `db`, `Field Review API & CSV`, `CRM API`, `admin-audit.js`, `admin-users.js`, `Projects API`, `Dashboard API & Roles`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **What connects `RFC-4226`, `partials/`, `reset.sql (local only)` to the rest of the system?**
  _26 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Website Content CMS` be split into smaller, more focused modules?**
  _Cohesion score 0.07474600870827286 - nodes in this community are weakly interconnected._
- **Why does `db` connect `db` to `Website Content CMS`, `Photo & Voice Storage`, `Field Review API & CSV`, `CRM API`, `admin-audit.js`, `admin-users.js`, `db.js`, `Projects API`, `Dashboard API & Roles`?**
  _High betweenness centrality (0.015) - this node is a cross-community bridge._
- **Should `Packages & Inquiry API` be split into smaller, more focused modules?**
  _Cohesion score 0.06477732793522267 - nodes in this community are weakly interconnected._
- **Why does `SR&C Photo Inventory (41 photos)` connect `Photo Consent Policy` to `Field Sync Data Rules`, `Secrets & Setup Docs`, `SR&C Organisation Profile`?**
  _High betweenness centrality (0.009) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `education-classroom Consent Exception` and `Photo Consent Rule`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._