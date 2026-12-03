# Graph Report - intex-srca  (2026-12-03)

## Corpus Check
- 127 files · ~180,248 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 32 file(s) not represented in the graph (top: .glb 17, .woff2 8, (none) 2)

## Summary
- 1142 nodes · 2057 edges · 78 communities (54 shown, 24 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 129 edges (avg confidence: 0.85)
- Token cost: 152,985 input · 0 output

## Graph Freshness
- Built from commit: `1edde9fe`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- SR&C Organisation Profile
- Express Server & Packages
- Public Site Rendering
- Shared App Utilities
- Admin App Shell & Roles
- crm.js
- Field App Shell
- Admin & Field App Design
- admin-content.js
- Admin Field Review
- screens/university.js
- content.js
- Admin Donor Updates
- Admin Stories & Photos
- field.js
- projects.js
- dashboard.js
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
- admin-photos.js
- admin-field-review.js
- js/sync.js
- open
- islands3d/js/main.js
- admin-crm.js
- totp.js
- admin-audit.js
- store.js
- admin-projects.js
- photo-prep.js
- photos.js
- staff-setup.js
- sw.js
- admin-users.js
- build-water.js
- db.js
- board.js
- home3d/util.js
- journey.js
- build-terrain.js
- home3d/turtle.js
- sea-scene.js
- home3d/main.js
- seabed.js
- DESIGN.md: how the SR&C website looks and moves
- Product
- water.js
- prepare-turtle.py
- inquiries.js
- mfa-secret.js
- Surface brief: the public site (home page first)
- get-tiles.sh
- 3D previews

## God Nodes (most connected - your core abstractions)
1. `db` - 35 edges
2. `createSea()` - 26 edges
3. `three` - 21 edges
4. `createLocal()` - 20 edges
5. `L()` - 19 edges
6. `createJourney()` - 18 edges
7. `createMap()` - 18 edges
8. `logAudit()` - 17 edges
9. `express` - 17 edges
10. `requireLogin()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `Replace Stock with SR&C Own Consented Photos` --semantically_similar_to--> `Real, Consented Content Rule (identifiable children)`  [INFERRED] [semantically similar]
  PHOTO-CREDITS.md → docs/materials/README.md
- `waitingInquiries()` --calls--> `db`  [EXTRACTED]
  routes/admin-dashboard.js → lib/db.js
- `reload()` --indirect_call--> `key()`  [INFERRED]
  public/admin/js/screens/content.js → lib/mfa-secret.js
- `save()` --indirect_call--> `key()`  [INFERRED]
  public/admin/js/screens/content.js → lib/mfa-secret.js
- `update()` --indirect_call--> `v3()`  [INFERRED]
  previews/islands3d/js/local.js → public/js/home3d/underwater.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Shared Admin/Field App Architecture** — public_admin_index_admin_shell, public_field_index_field_shell, public_admin_index_three_layer_styles, public_admin_index_classic_deferred_scripts, public_admin_index_noindex [EXTRACTED 1.00]
- **SR&C Four Program Areas** — docs_company_profile_education_support, docs_company_profile_housing_repair, docs_company_profile_clean_water_sanitation, docs_company_profile_humanitarian_assistance [EXTRACTED 1.00]
- **Sample-to-Real Content Replacement Workflow** — docs_readme_sample_content_flag, docs_readme_sample_vs_real_discrepancies, photo_credits_stock_landscape_photos, docs_materials_readme_srca_web_copies, public_admin_index_content_editor_data_js [INFERRED 0.85]

## Communities (78 total, 24 thin omitted)

### Community 0 - "SR&C Organisation Profile"
Cohesion: 0.06
Nodes (46): Beneficiaries (Church members, wider community when directed), The Church of Jesus Christ of Latter-day Saints, Church P-13 Funds (authorized provider), Clean Water & Sanitation Program, SR&C Company Profile, SR&C Contact Information (Kukum Highway, Honiara), Core Values (Faith in Action, Compassion, Integrity, Self-Reliance, Family-Centred Support), CT 134 of 2026 Charitable Trust Registration (+38 more)

### Community 1 - "Express Server & Packages"
Cohesion: 0.06
Nodes (42): author, bugs, url, dependencies, @aws-sdk/client-s3@^3.1183.0, bcryptjs@^3.0.3, compression@^1.8.2, connect-pg-simple@^10.0.0 (+34 more)

### Community 2 - "Public Site Rendering"
Cohesion: 0.12
Nodes (26): brandLink(), buildStrands(), creditLine(), ctaLink(), el(), fillTextBindings(), formatNumber(), get() (+18 more)

### Community 3 - "Shared App Utilities"
Cohesion: 0.15
Nodes (18): businessDaysBetween(), date(), daysBetween(), esc(), html(), icon(), longDay(), month() (+10 more)

### Community 4 - "Admin App Shell & Roles"
Cohesion: 0.15
Nodes (15): blockedScreen(), boot(), can(), closeNav(), fakeBusy(), fieldOnlyScreen(), gatedButton(), loadShell() (+7 more)

### Community 5 - "crm.js"
Cohesion: 0.29
Nodes (7): inboxView(), mount(), filterParams(), load(), mountDraft(), options(), render()

### Community 6 - "Field App Shell"
Cohesion: 0.20
Nodes (8): connection(), lastSyncText(), myReports(), needsAction(), render(), renderAppbar(), renderTabbar(), waitingCount()

### Community 7 - "Admin & Field App Design"
Cohesion: 0.20
Nodes (13): Admin Screens (login, dashboard, CRM, field review, content, stories, projects, university, donor updates, system), SR&C Admin App Shell (index.html), Content Editor edits public site data.js, Google Fonts Link (Figtree + Young Serif), noindex Private Staff Tool, SR&C Field App Shell (index.html), Preloaded Self-Hosted Figtree Font, viewport-fit=cover Safe-Area Layout (+5 more)

### Community 8 - "admin-content.js"
Cohesion: 0.06
Nodes (59): applyFields(), builder(), cleanFields(), fieldList(), findPage(), getAt(), heading(), KINDS (+51 more)

### Community 9 - "Admin Field Review"
Cohesion: 0.14
Nodes (24): consentBadge(), decide(), drawerBody(), drawerFoot(), entryCard(), hasConflict(), invalidate(), metricsLine() (+16 more)

### Community 10 - "screens/university.js"
Cohesion: 0.49
Nodes (9): actions(), applicationCard(), area(), input(), milestoneForm(), mount(), load(), option() (+1 more)

### Community 11 - "content.js"
Cohesion: 0.18
Nodes (13): fieldHtml(), loadPage(), openHistory(), photoFieldHtml(), previewSrc(), reload(), same(), startingValues() (+5 more)

### Community 12 - "Admin Donor Updates"
Cohesion: 0.16
Nodes (17): actions(), directory(), contactForm(), organizationForm(), followUp(), input(), mountDirectory(), bind() (+9 more)

### Community 13 - "Admin Stories & Photos"
Cohesion: 0.53
Nodes (4): detail(), kb(), mountDetail(), story()

### Community 14 - "field.js"
Cohesion: 0.17
Nodes (13): CONSENT_METHODS, DEFAULT_METRICS, ENTRY_TYPES, express, isDate(), isUuid(), loadOwnEntry(), notFuture() (+5 more)

### Community 15 - "projects.js"
Cohesion: 0.29
Nodes (3): mount(), refresh(), projectDialog()

### Community 17 - "Admin Login & MFA"
Cohesion: 0.60
Nodes (3): errorBox(), stepOne(), stepTwo()

### Community 18 - "system.js"
Cohesion: 0.27
Nodes (7): auditQuery(), loadAudit(), openInvite(), openMfaReset(), openRoleEditor(), refresh(), showSetupLink()

### Community 20 - "SRCA database (`db/`)"
Cohesion: 0.09
Nodes (20): `03_field_app.sql`: field app additions (Dec 1), Added: columns, Added: tables, Changed, Removed, Rules the app code must follow, Setup / rebuild (local), SRCA database (`db/`) (+12 more)

### Community 22 - "routes/university.js"
Cohesion: 0.17
Nodes (6): edit, express, publicRouter, { rateLimit }, rubric, staffRouter

### Community 25 - "AGENTS.md: guide for AI coding assistants"
Cohesion: 0.40
Nodes (4): AGENTS.md: guide for AI coding assistants, Rules for this project, Start here: the knowledge graph, Where things are

### Community 27 - "public-page.js"
Cohesion: 0.36
Nodes (6): draw(), impactMap, inquiryForm, load(), popupFor(), start()

### Community 32 - "new.js"
Cohesion: 0.10
Nodes (25): bindDate(), bindPersonForm(), bindVoice(), dateChoice(), discard(), draft(), go(), gpsText() (+17 more)

### Community 34 - "deploy.yml"
Cohesion: 0.07
Nodes (27): concurrency, cancel-in-progress, group, runs-on, steps, env, AWS_REGION, DEPLOY_ROLE_ARN (+19 more)

### Community 35 - "routes/auth.js"
Cohesion: 0.21
Nodes (15): db, loadUser(), mfaSetupRequired(), publicUser(), requireLogin(), bcrypt, DUMMY_HASH, express (+7 more)

### Community 36 - "admin-photos.js"
Cohesion: 0.20
Nodes (6): clientIp(), crypto, edit, express, MAX_BYTES, router

### Community 37 - "admin-field-review.js"
Cohesion: 0.24
Nodes (11): consentStateSql(), day(), edit, express, loadEntries(), lockPending(), name(), problem() (+3 more)

### Community 38 - "js/sync.js"
Cohesion: 0.25
Nodes (15): notify(), payloadFor(), pending(), refreshMyReports(), refreshSetup(), request(), run(), next() (+7 more)

### Community 39 - "open"
Cohesion: 0.23
Nodes (11): find(), load(), open(), body(), draw(), drawGrid(), drawUpload(), onClick() (+3 more)

### Community 40 - "islands3d/js/main.js"
Cohesion: 0.06
Nodes (70): createLocal(), update(), oceanMaterial(), skyDome(), waveH(), WAVES, canvas, cap (+62 more)

### Community 41 - "admin-crm.js"
Cohesion: 0.13
Nodes (11): logAudit(), accountFields, audit(), contactFields, edit, express, field(), problem() (+3 more)

### Community 42 - "totp.js"
Cohesion: 0.29
Nodes (9): RFC-4226, base32Decode(), base32Encode(), codeForStep(), crypto, generateSecret(), matchStep(), otpauthUrl() (+1 more)

### Community 43 - "admin-audit.js"
Cohesion: 0.16
Nodes (15): cell(), sendCsv(), toCsv(), express, filtered(), isId(), router, ts() (+7 more)

### Community 44 - "store.js"
Cohesion: 0.33
Nodes (6): clearAll(), local(), openDb(), readJson(), tx(), writeJson()

### Community 45 - "admin-projects.js"
Cohesion: 0.24
Nodes (9): requireRole(), edit, express, router, save(), SOLOMONS, statuses, validDate() (+1 more)

### Community 46 - "photo-prep.js"
Cohesion: 0.67
Nodes (5): decode(), decodeWithImg(), prepare(), prepareForm(), toJpeg()

### Community 47 - "photos.js"
Cohesion: 0.70
Nodes (4): decode(), decodeWithImg(), prepare(), toJpeg()

### Community 48 - "staff-setup.js"
Cohesion: 0.50
Nodes (3): form, notice, token

### Community 56 - "admin-users.js"
Cohesion: 0.22
Nodes (7): { createHash, randomBytes }, issueInvitation(), storedToken(), ROLE_KEYS, express, roles, router

### Community 57 - "build-water.js"
Cohesion: 0.07
Nodes (33): checkKey(), CONTENT_TYPES, fs, fullPath(), open(), path, ROOT, s3() (+25 more)

### Community 59 - "db.js"
Cohesion: 0.14
Nodes (13): app, crypto, express, path, PgSession, session, connection, knex (+5 more)

### Community 60 - "board.js"
Cohesion: 0.08
Nodes (32): applyTints(), applyWater(), buildReef(), cache, camera, canvas, clock, controls (+24 more)

### Community 61 - "home3d/util.js"
Cohesion: 0.15
Nodes (25): cloudBank(), createMap(), bounds(), fit(), place(), resize(), startAlt(), update() (+17 more)

### Community 62 - "journey.js"
Cohesion: 0.15
Nodes (24): createJourney(), countUp(), frame(), markStop(), measure(), rowPos(), sea(), vAtAlt() (+16 more)

### Community 63 - "build-terrain.js"
Cohesion: 0.11
Nodes (24): AREAS, build(), built, CACHE, decodePng(), distanceTo(), fillRemovedSea(), fs (+16 more)

### Community 64 - "home3d/turtle.js"
Cohesion: 0.17
Nodes (17): rockMaterial(), starfishMaterial(), weedMaterial(), bendPatch(), bodyGeometry(), buildTurtle(), flipperGeometry(), gridGeometry() (+9 more)

### Community 65 - "sea-scene.js"
Cohesion: 0.19
Nodes (17): seaMaterial(), BODY_GLOW, createSea(), render(), update(), updateZs(), oceanMaterial(), skyDome() (+9 more)

### Community 66 - "home3d/main.js"
Cohesion: 0.17
Nodes (15): loadCloud(), debug, start(), drawHandOver(), frame(), still(), tier, chooseTier() (+7 more)

### Community 67 - "seabed.js"
Cohesion: 0.26
Nodes (12): buildSeabed(), merge(), noise3(), OUTCROPS, rockGeometry(), sandMaterial(), SCATTER, STARFISH (+4 more)

### Community 68 - "DESIGN.md: how the SR&C website looks and moves"
Cohesion: 0.17
Nodes (11): 10. Restyling another page: checklist, 1. Colours, 2. Type, 3. Layout and spacing, 4. Components, 5. The signature: the counting strand, 6. Motion, 7. The 3D home page (+3 more)

### Community 69 - "Product"
Cohesion: 0.17
Nodes (11): Accessibility & Inclusion, Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Positioning, Product (+3 more)

### Community 70 - "water.js"
Cohesion: 0.27
Nodes (10): createWater(), displacement(), heightAt(), sample(), texel(), glsl(), LAYERS, layers() (+2 more)

### Community 72 - "inquiries.js"
Cohesion: 0.22
Nodes (7): express-rate-limit@^8.7.5, express-rate-limit, express, limitSubmissions, { rateLimit }, router, topics

### Community 73 - "mfa-secret.js"
Cohesion: 0.38
Nodes (5): crypto, key(), open(), seal(), save()

## Knowledge Gaps
- **18 isolated node(s):** `RFC-4226`, `partials/`, `Core Values (Faith in Action, Compassion, Integrity, Self-Reliance, Family-Centred Support)`, `Relief Society Sisters`, `Rising Together, Caring Forever` (+13 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 430 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **24 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `three` connect `home3d/util.js` to `home3d/turtle.js`, `Express Server & Packages`, `home3d/main.js`, `sea-scene.js`, `seabed.js`, `water.js`, `islands3d/js/main.js`, `board.js`, `journey.js`?**
  _High betweenness centrality (0.188) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `createSea()` (e.g. with `render()` and `resize()`) actually correct?**
  _`createSea()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-4226`, `partials/`, `Core Values (Faith in Action, Compassion, Integrity, Self-Reliance, Family-Centred Support)` to the rest of the system?**
  _18 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `SR&C Organisation Profile` be split into smaller, more focused modules?**
  _Cohesion score 0.058823529411764705 - nodes in this community are weakly interconnected._
- **Why does `express` connect `db.js` to `Express Server & Packages`, `routes/auth.js`, `admin-photos.js`, `admin-field-review.js`, `admin-content.js`, `admin-crm.js`, `inquiries.js`, `admin-audit.js`, `admin-projects.js`, `field.js`, `routes/university.js`, `admin-users.js`?**
  _High betweenness centrality (0.096) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `createLocal()` (e.g. with `resize()` and `update()`) actually correct?**
  _`createLocal()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `Express Server & Packages` be split into smaller, more focused modules?**
  _Cohesion score 0.059800664451827246 - nodes in this community are weakly interconnected._