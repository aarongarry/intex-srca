# Graph Report - intex-srca  (2026-12-03)

## Corpus Check
- 136 files · ~180,248 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 32 file(s) not represented in the graph (top: .glb 17, .woff2 8, (none) 2)

## Summary
- 1318 nodes · 2649 edges · 61 communities (55 shown, 6 thin omitted)
- Extraction: 88% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 304 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Islands 3D Preview
- Admin Screens (CRM, Review)
- Field App Screens
- Project Docs and Rules
- Blender and Asset Board
- 3D Library and Terrain Tiles
- Content Fields and Impact
- Package Dependencies
- Editable Public Text
- Two-Step Sign-In (MFA)
- Express Server and DB
- Water and Cloud Assets
- Sea Scene Rendering
- 3D Journey Design
- Staff Auth and Invites
- Deploy Workflow
- Map Scene and Clouds
- Journey Scroll Engine
- Terrain Build Script
- Audit and CRM API
- Verified Facts and Tables
- Public Site Rendering
- Shared UI Helpers
- Admin Routes and CSV
- 3D Home Modules
- Admin Shell Rules
- Live CRM and Donors
- Admin App Core
- File Storage (S3/local)
- DESIGN.md Palette and Parts
- Photo Inventory and Consent
- Field Sync Engine
- Counting Strand Signature
- Photo Picker
- Field API
- Type and Font Setup
- Field App Core
- Field Review API
- Seabed Geometry
- Agent Guide and Stack
- SR&C Programs and Church
- Photo Credits
- System Screens (Audit, Users)
- University Projects Screen
- SR&C Company Profile
- Field Offline Store
- Founders and Leaders
- Public Page Scripts
- Water Waves
- Admin Photo Prep
- Stories Screen
- Field Photo Prep
- Toasts
- Staff Setup
- Results Count-Up
- Public Menu
- CLAUDE.md

## God Nodes (most connected - your core abstractions)
1. `SRCA Database README (db/)` - 51 edges
2. `db` - 35 edges
3. `AGENTS.md: Guide for AI Coding Assistants` - 34 edges
4. `PRODUCT.md: Product Brief (inferred from the repo, 2026-12-03)` - 31 edges
5. `createSea()` - 26 edges
6. `DESIGN.md: How the SR&C Website Looks and Moves` - 23 edges
7. `three` - 21 edges
8. `createLocal()` - 20 edges
9. `L()` - 19 edges
10. `createJourney()` - 18 edges

## Surprising Connections (you probably didn't know these)
- `three.js Importmap to /node_modules (no CDN)` --references--> `three@0.170.0`  [INFERRED]
  previews/asset-board/index.html → package.json
- `keys()` --semantically_similar_to--> `keys()`  [INFERRED] [semantically similar]
  previews/turtle3d/index.html → previews/islands3d/js/util.js
- `waveH()` --semantically_similar_to--> `waveH()`  [INFERRED] [semantically similar]
  previews/turtle3d/index.html → previews/islands3d/js/local.js
- `buildTurtle()` --semantically_similar_to--> `buildTurtle()`  [INFERRED] [semantically similar]
  previews/turtle3d/index.html → previews/islands3d/js/turtle.js
- `withCaustics()` --semantically_similar_to--> `causticPatch()`  [INFERRED] [semantically similar]
  previews/turtle3d/index.html → previews/islands3d/js/util.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **SR&C Four Program Areas** — docs_company_profile_education_support, docs_company_profile_housing_repair, docs_company_profile_clean_water_sanitation, docs_company_profile_humanitarian_assistance [EXTRACTED 1.00]
- **Approved field reports to public results (vw_approved_metrics, vw_public_impact_metrics, lib/public-impact.js, counting strand and count-up)** — db_readme_field_entries, db_readme_vw_approved_metrics, db_readme_vw_public_impact_metrics, lib_public_impact, agents_results_from_approved_records, design_counting_strand, design_count_up [INFERRED 0.85]
- **Consent-gated photo publishing (upload records consent, media + consents, vw_public_media, /media serving)** — agents_photo_consent_rule, agents_content_page_photo_picker, db_readme_media, db_readme_consents, db_readme_vw_public_media, db_readme_uploads_media_serving, routes_media [INFERRED 0.85]
- **Shell-money strand motif reused across the public site** — design_shell_money, design_counting_strand, design_journey_strand, design_process_steps_strand, design_partner_disc_markers [EXTRACTED 1.00]
- **Sketchfab CC BY 4.0 models used on the 3D home page** — public_assets_3d_clouds_license_cloud_test_model, public_assets_3d_turtle_license_sea_turtle_model, public_assets_3d_water_license_ocean_wave_model, public_assets_3d_clouds_license_cc_by_4_0 [EXTRACTED 1.00]
- **Scroll position drives the 3D camera (turtle3d, islands3d, home page journey)** — previews_turtle3d_index_scroll_track, previews_islands3d_index_scroll_track, public_js_home3d_journey [INFERRED 0.85]
- **Field app fast first load on slow 3G** — public_field_index_critical_inline_css, public_field_index_boot_signin, public_field_index_font_preload, public_field_index_low_bandwidth_design, public_field_sw [INFERRED 0.95]

## Communities (61 total, 6 thin omitted)

### Community 0 - "Islands 3D Preview"
Cohesion: 0.06
Nodes (73): Stage Caption Overlay (#caption), Depth Gauge Overlay (#gauge, #depth, #depthFill), Debug FPS Counter (#fps, ?debug), Haze Overlay (#haze), Map Place Labels Layer (#labels, glowing marker), createLocal(), update(), oceanMaterial() (+65 more)

### Community 1 - "Admin Screens (CRM, Review)"
Cohesion: 0.05
Nodes (42): Admin Screens (login, dashboard, CRM live, CRM, field review, projects, content, system, security, university), inboxView(), mount(), filterParams(), load(), mountDraft(), options(), render() (+34 more)

### Community 2 - "Field App Screens"
Cohesion: 0.05
Nodes (26): Field Screens (sign-in, home, new report, entries, sync, account), bindDate(), bindPersonForm(), bindVoice(), dateChoice(), discard(), draft(), go() (+18 more)

### Community 3 - "Project Docs and Rules"
Cohesion: 0.08
Nodes (45): BYU INTEX Fall 2026 (IS 403) Class Project, Content Page Photo Picker (built-in SR&C photos + staff uploads via /api/admin/photos), Field API (/api/field/*) and Consent-Checked Media Serving (/media/...), Field App: Offline-First PWA (/field/: IndexedDB store, photo shrinking, report sync, sw.js app shell), SRCA Database README (db/), 01_schema.sql (33 tables, constraints, indexes, 9 views, confirmed reference data), 02_seed_sample.sql (demo staff, CRM, projects, SRCA's real baseline totals, sample field entries), 03_field_app.sql (project metrics, voice notes, offline upload metadata; safe to re-run) (+37 more)

### Community 4 - "Blender and Asset Board"
Cohesion: 0.05
Nodes (42): Blender 5.2 (needed by prepare-turtle.py), applyTints(), applyWater(), buildReef(), cache, camera, canvas, clock (+34 more)

### Community 5 - "3D Library and Terrain Tiles"
Cohesion: 0.07
Nodes (38): three@0.170.0, fetch(), get-tiles.sh script, islands3d/index.html (islands-to-seabed 3D preview), Terrain Credit: AWS Terrain Tiles (Mapzen; SRTM, GMTED2010, ETOPO1), readScroll(), CAUSTIC_GLSL, 3D previews (previews/README.md) (+30 more)

### Community 6 - "Content Fields and Impact"
Cohesion: 0.09
Nodes (39): findPage(), mediaIds(), PAGES, readBody(), db, labels, loadImpact(), longDate (+31 more)

### Community 7 - "Package Dependencies"
Cohesion: 0.06
Nodes (43): author, bugs, url, dependencies, @aws-sdk/client-s3@^3.1183.0, bcryptjs@^3.0.3, compression@^1.8.2, connect-pg-simple@^10.0.0 (+35 more)

### Community 8 - "Editable Public Text"
Cohesion: 0.08
Nodes (28): Our Work Hub and Pillar Pages (/our-work, /our-work/education, /basic-needs, /job-creation), Photo Field References (lib:<id> built-in, media:<uuid> uploaded; never a file path), Public Site Text: data.js Defaults + Published Staff Edits (served as /js/site-data.js), applyFields(), builder(), cleanFields(), fieldList(), getAt() (+20 more)

### Community 9 - "Two-Step Sign-In (MFA)"
Cohesion: 0.09
Nodes (27): RFC-4226, crypto, key(), open(), seal(), base32Decode(), base32Encode(), codeForStep() (+19 more)

### Community 10 - "Express Server and DB"
Cohesion: 0.07
Nodes (24): app, crypto, express, path, PgSession, connection, knex, express-rate-limit@^8.7.5 (+16 more)

### Community 11 - "Water and Cloud Assets"
Cohesion: 0.07
Nodes (29): gltf-transform CLI (cloud.glb conversion; supplies sharp for build-water.js), Andrey Martyanov (Sketchfab author, 3dartel), Andrea Marziano (Sketchfab author, 3dartel), Baked Wave Textures (water-disp.webp, water-normal.webp, water-detail.webp), 'ocean wave' 3D Model (Sketchfab), accessor(), allJ, bin (+21 more)

### Community 12 - "Sea Scene Rendering"
Cohesion: 0.12
Nodes (26): seaMaterial(), createSea(), render(), update(), updateZs(), oceanMaterial(), skyDome(), rockMaterial() (+18 more)

### Community 13 - "3D Journey Design"
Cohesion: 0.11
Nodes (23): 3D Home Page Journey (scroll-driven: islands, fall, surface banners, dive, seabed, footer), 3D Palette (sunset sky, clouds, sea surface, aerial depth colours, underwater light), AWS Terrain Tiles (real Solomon Islands elevation and sea depth), 'Cloud Test' Cloud Model by Andrey Martyanov (CC BY 4.0), 'ocean wave' Water Model by Andrea Marziano (CC BY 4.0), 'Sea turtle' 3D Model by C.J..Goldman (CC BY 4.0), Seabed (rippled sand, algae-furred rocks, rubble, weed, starfish), Snell's Window (the sky through a bright circle seen from below the surface) (+15 more)

### Community 14 - "Staff Auth and Invites"
Cohesion: 0.11
Nodes (23): clientIp(), { createHash, randomBytes }, issueInvitation(), storedToken(), loadUser(), mfaSetupRequired(), publicUser(), requireLogin() (+15 more)

### Community 15 - "Deploy Workflow"
Cohesion: 0.07
Nodes (27): concurrency, cancel-in-progress, group, runs-on, steps, env, AWS_REGION, DEPLOY_ROLE_ARN (+19 more)

### Community 16 - "Map Scene and Clouds"
Cohesion: 0.15
Nodes (24): cloudBank(), createMap(), bounds(), fit(), place(), resize(), startAlt(), update() (+16 more)

### Community 17 - "Journey Scroll Engine"
Cohesion: 0.15
Nodes (25): createJourney(), countUp(), frame(), markStop(), measure(), rowPos(), sea(), vAtAlt() (+17 more)

### Community 18 - "Terrain Build Script"
Cohesion: 0.10
Nodes (24): AREAS, build(), built, CACHE, decodePng(), distanceTo(), fillRemovedSea(), fs (+16 more)

### Community 19 - "Audit and CRM API"
Cohesion: 0.09
Nodes (19): logAudit(), accountFields, audit(), contactFields, edit, express, field(), problem() (+11 more)

### Community 20 - "Verified Facts and Tables"
Cohesion: 0.12
Nodes (19): fund_allocations Table (monthly 'where the money goes'), organization_info Table (one row: SRCA's legal status, address, phones, email), SR&C Company Profile, SR&C Contact Information (Kukum Highway, Honiara), Core Values (Faith in Action, Compassion, Integrity, Self-Reliance, Family-Centred Support), CT 134 of 2026 Charitable Trust Registration, Financial Oversight (cash-based accounting, monthly donor reports), Organizational Structure (Church-leader needs assessment, committee decisions) (+11 more)

### Community 21 - "Public Site Rendering"
Cohesion: 0.18
Nodes (19): brandLink(), creditLine(), ctaLink(), el(), fillTextBindings(), get(), hasItems(), icon() (+11 more)

### Community 22 - "Shared UI Helpers"
Cohesion: 0.15
Nodes (18): businessDaysBetween(), date(), daysBetween(), esc(), html(), icon(), longDay(), month() (+10 more)

### Community 23 - "Admin Routes and CSV"
Cohesion: 0.14
Nodes (17): Admin Site Prototype (/admin/, opened by the Staff Login button), Staff API Routes (routes/admin-*.js: content, photos, field review, audit, CRM, projects, users, dashboard), cell(), sendCsv(), toCsv(), express, filtered(), isId() (+9 more)

### Community 24 - "3D Home Modules"
Cohesion: 0.15
Nodes (18): 3D Home Page Modules (public/js/home3d/, three.js ES modules), 3D Fallbacks (lighter settings on phones; still pictures for reduced motion, no 3D or slow phones; loading still), 'Cloud Test' 3D Model (Sketchfab), loadCloud(), debug, start(), drawHandOver(), frame() (+10 more)

### Community 25 - "Admin Shell Rules"
Cohesion: 0.12
Nodes (12): SR&C Colour Tokens Reused by Previews (paper #F7F1E5, forest #1E4A34, moss, sand), SR&C Admin App Shell (index.html), Content Editor edits public site data.js (stale comment), noindex Private Staff Tool, Admin Shell Mount Points (data-sidebar, data-topbar, data-view), 15-Character Minimum Password, Staff Password Setup Page, Static Boot Sign-In Screen (written into the HTML) (+4 more)

### Community 26 - "Live CRM and Donors"
Cohesion: 0.16
Nodes (17): actions(), directory(), contactForm(), organizationForm(), followUp(), input(), mountDirectory(), bind() (+9 more)

### Community 27 - "Admin App Core"
Cohesion: 0.16
Nodes (13): blockedScreen(), boot(), can(), closeNav(), fieldOnlyScreen(), gatedButton(), loadShell(), reasonFor() (+5 more)

### Community 28 - "File Storage (S3/local)"
Cohesion: 0.15
Nodes (14): checkKey(), CONTENT_TYPES, fs, fullPath(), open(), path, ROOT, s3() (+6 more)

### Community 29 - "DESIGN.md Palette and Parts"
Cohesion: 0.13
Nodes (14): DESIGN.md: How the SR&C Website Looks and Moves, Beige, Green and Gold Palette (--paper #F7F1E5, --sand #E9DCC4, --forest #1E4A34, --forest-deep #183D2B, --ochre #D6A24A, --ochre-light #E2B465, --moss #5E7F4C), Results Count-Up (1.8s ease-out cascade; strands thread on; once per visit), Footers (green with beige text; the 3D home footer is beige with the seabed as its top edge), 3D Home Page Banners (beige; results banner green with gold numbers; sand on the stacked page), Layout and Spacing (1280px container, clamp gutters, 12/14/10px corners, one soft shadow), Measured Contrast Ratios (green on beige 9.0:1, deep green on gold 5.3:1, gold on green 4.4:1), Motion System (--dur-quick 0.3s, --ease-out, --ease-snappy hover and press, transform and opacity only) (+6 more)

### Community 30 - "Photo Inventory and Consent"
Cohesion: 0.20
Nodes (11): Housing Repair & Home Improvement Program, Clean Water & Sanitation Photos (15), Community & Daily Life Photos (13), Housing Repair Photos (4, incl. before/after pair), SR&C Materials: Photo Inventory (docs/materials/README.md), Photo Provenance (11 iPhone HEIC photos from early November 2026 around Honiara; 30 JPEGs undated), Good Fits by Site Section (photo-to-section mapping), small-business-class Photo (Job Creation / livelihoods) (+3 more)

### Community 31 - "Field Sync Engine"
Cohesion: 0.25
Nodes (15): notify(), payloadFor(), pending(), refreshMyReports(), refreshSetup(), request(), run(), next() (+7 more)

### Community 32 - "Counting Strand Signature"
Cohesion: 0.17
Nodes (10): Counting Strand of Shell-Money Discs (Counted So Far results; SR&C's signature element), Journey Strand (a disc per stop down the left edge on screens 1100px and wider), Process Steps Strung on a Strand (How We Do It, numbers on gold discs), Shell Money (Malaita's living custom currency, discs threaded on a strand), Surface Brief: the Public Site (Home Page First), First Viewport (3D islands at sea, 'The Solomon Islands' title, headline bottom left, gold Ways to Help button, strand at left edge), Visitor Story: See the Islands, Learn, See What's Counted, Believe, Act, partials/ (+2 more)

### Community 33 - "Photo Picker"
Cohesion: 0.23
Nodes (11): find(), load(), open(), body(), draw(), drawGrid(), drawUpload(), onClick() (+3 more)

### Community 34 - "Field API"
Cohesion: 0.17
Nodes (13): CONSENT_METHODS, DEFAULT_METRICS, ENTRY_TYPES, express, isDate(), isUuid(), loadOwnEntry(), notFuture() (+5 more)

### Community 35 - "Type and Font Setup"
Cohesion: 0.27
Nodes (12): Fluid Type Scale (--step-0 16-18px to --step-hero 44-112px, 390px to 1440px), public/css/styles.css Design Tokens (:root colours, .site section 7b), Typography: Bricolage Grotesque Headings, Atkinson Hyperlegible Next Body, Google Fonts Link (Figtree + Young Serif), Preloaded Self-Hosted Figtree Font, Atkinson Hyperlegible Next Variable Font (public body text and italics, 200-800), Bricolage Grotesque Variable Font (public headings, widths 75-100%, 200-800), Figtree Variable Font (staff apps body text, 300-900, 20 KB) (+4 more)

### Community 36 - "Field App Core"
Cohesion: 0.22
Nodes (8): connection(), lastSyncText(), myReports(), needsAction(), render(), renderAppbar(), renderTabbar(), waitingCount()

### Community 37 - "Field Review API"
Cohesion: 0.24
Nodes (11): consentStateSql(), day(), edit, express, loadEntries(), lockPending(), name(), problem() (+3 more)

### Community 38 - "Seabed Geometry"
Cohesion: 0.29
Nodes (11): buildSeabed(), merge(), noise3(), OUTCROPS, rockGeometry(), sandMaterial(), SCATTER, STARFISH (+3 more)

### Community 39 - "Agent Guide and Stack"
Cohesion: 0.18
Nodes (9): AGENTS.md: Guide for AI Coding Assistants, graphify-out/ Knowledge Graph (GRAPH_REPORT.md, graph.json, graph.html), session, AWS Elastic Beanstalk Deployment (from main), README.MD: Solomon Rise and Care Association (run and verify locally), Environment Configuration (.env from .env.example: DB_NAME, DB_USER, DB_PASSWORD, DB_HOST, DB_PORT, DB_SSL), Production Session Requirements (stable SESSION_SECRET, HTTPS for staff session cookies), Staff Invitation Workflow (Users & Roles, Invite User, one-time setup link, 24-hour expiry) (+1 more)

### Community 40 - "SR&C Programs and Church"
Cohesion: 0.24
Nodes (10): Beneficiaries (Church members, wider community when directed), The Church of Jesus Christ of Latter-day Saints, Church P-13 Funds (authorized provider), Clean Water & Sanitation Program, Education Support Program, Future Planning (expand sponsorships, water projects, sustainable funding), Humanitarian Assistance Program, SR&C Mission (+2 more)

### Community 41 - "Photo Credits"
Cohesion: 0.22
Nodes (9): Gilly Tanabose (photographer: Bonege beach aerial, Guadalcanal), Former Uses: Hero Slideshow, Program Cards, Featured Story, Coming-Soon Page, Joel Maena (photographer: Gizo beach, Gizo sunrise), Katherine (@katherine on Pexels; hillside coast, sunset sea), Pexels License, Photo Credits (PHOTO-CREDITS.md), Simeon Pitukolo (photographer: Guadalcanal river and plain), Stock Landscape Photos (Unsplash and Pexels; kept in the Content page photo library) (+1 more)

### Community 42 - "System Screens (Audit, Users)"
Cohesion: 0.27
Nodes (7): auditQuery(), loadAudit(), openInvite(), openMfaReset(), openRoleEditor(), refresh(), showSetupLink()

### Community 43 - "University Projects Screen"
Cohesion: 0.49
Nodes (9): actions(), applicationCard(), area(), input(), milestoneForm(), mount(), load(), option() (+1 more)

### Community 44 - "SR&C Company Profile"
Cohesion: 0.36
Nodes (9): The Church of Jesus Christ of Latter-day Saints (Partner), Company Profile (company-profile.md), SR&C Core Values, docs/ Real SR&C Information Index, Corey and Janis Lindley (Founders), Funding: Lindley Family and Donors, SR&C Programs (Education, Housing Repair, Clean Water and Sanitation, Humanitarian), Solomon Rise and Care Association (+1 more)

### Community 45 - "Field Offline Store"
Cohesion: 0.33
Nodes (6): clearAll(), local(), openDb(), readJson(), tx(), writeJson()

### Community 46 - "Founders and Leaders"
Cohesion: 0.32
Nodes (8): leaders Table (founders, board, committee and leadership for About), Lindley Family (primary funder), Bridle Up Hope Mapleton, Corey Lindley, Our Founders Bio, founders key in public/js/data.js, Janis Lindley, Founders Photos (founders-beach-community, founders-tank-families)

### Community 47 - "Public Page Scripts"
Cohesion: 0.36
Nodes (6): draw(), impactMap, inquiryForm, load(), popupFor(), start()

### Community 48 - "Water Waves"
Cohesion: 0.43
Nodes (6): createWater(), displacement(), heightAt(), sample(), texel(), glsl()

### Community 49 - "Admin Photo Prep"
Cohesion: 0.67
Nodes (5): decode(), decodeWithImg(), prepare(), prepareForm(), toJpeg()

### Community 50 - "Stories Screen"
Cohesion: 0.53
Nodes (4): detail(), kb(), mountDetail(), story()

### Community 51 - "Field Photo Prep"
Cohesion: 0.70
Nodes (4): decode(), decodeWithImg(), prepare(), toJpeg()

### Community 52 - "Toasts"
Cohesion: 0.50
Nodes (4): Polite Toast Live Region (data-toasts), fakeBusy(), toast(), toast()

### Community 53 - "Staff Setup"
Cohesion: 0.50
Nodes (3): form, notice, token

### Community 54 - "Results Count-Up"
Cohesion: 0.67
Nodes (4): formatNumber(), setUpCountUp(), frame(), showStrand()

## Ambiguous Edges - Review These
- `data.js` → `Content Editor edits public site data.js (stale comment)`  [AMBIGUOUS]
  public/admin/index.html · relation: references
- `Beige, Green and Gold Palette (--paper #F7F1E5, --sand #E9DCC4, --forest #1E4A34, --forest-deep #183D2B, --ochre #D6A24A, --ochre-light #E2B465, --moss #5E7F4C)` → `Earlier Beige/Green Palette and Fonts Marked Not Binding (2026-12-03)`  [AMBIGUOUS]
  PRODUCT.md · relation: conceptually_related_to
- `Local Setup (Node.js 22+, PostgreSQL, npm ci, db/01-04 SQL scripts, .env, npm start on :3000)` → `06_inquiry_follow_up.sql (inquiry-level assignment, status, notes and inbox views)`  [AMBIGUOUS]
  README.MD · relation: conceptually_related_to
- `Self-Hosted Fonts (public/shared/fonts/, no Google Fonts link)` → `Google Fonts Link (Figtree + Young Serif)`  [AMBIGUOUS]
  public/shared/fonts/README.md · relation: conceptually_related_to

## Knowledge Gaps
- **31 isolated node(s):** `RFC-4226`, `partials/`, `CLAUDE.md Project Guide`, `SR&C Core Values`, `SR&C Vision` (+26 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 377 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `AGENTS.md: Guide for AI Coding Assistants` connect `Agent Guide and Stack` to `Counting Strand Signature`, `Project Docs and Rules`, `Type and Font Setup`, `3D Library and Terrain Tiles`, `Editable Public Text`, `SR&C Company Profile`, `3D Journey Design`, `Verified Facts and Tables`, `Public Site Rendering`, `Admin Routes and CSV`, `3D Home Modules`, `Admin Shell Rules`, `DESIGN.md Palette and Parts`, `Photo Inventory and Consent`?**
  _High betweenness centrality (0.218) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `PRODUCT.md: Product Brief (inferred from the repo, 2026-12-03)` (e.g. with `Field App: Offline-First PWA (/field/: IndexedDB store, photo shrinking, report sync, sw.js app shell)` and `Plain HTML/CSS/JS on Express + EJS (no framework, no build step)`) actually correct?**
  _`PRODUCT.md: Product Brief (inferred from the repo, 2026-12-03)` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-4226`, `partials/`, `CLAUDE.md Project Guide` to the rest of the system?**
  _31 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Islands 3D Preview` be split into smaller, more focused modules?**
  _Cohesion score 0.06052393857271906 - nodes in this community are weakly interconnected._
- **Why does `SR&C Admin App Shell (index.html)` connect `Admin Shell Rules` to `Admin Screens (CRM, Review)`, `Photo Picker`, `Type and Font Setup`, `Admin Photo Prep`, `Toasts`, `Shared UI Helpers`, `Admin App Core`?**
  _High betweenness centrality (0.208) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `data.js` and `Content Editor edits public site data.js (stale comment)`?**
  _Edge tagged AMBIGUOUS (relation: references) - confidence is low._
- **What is the exact relationship between `Beige, Green and Gold Palette (--paper #F7F1E5, --sand #E9DCC4, --forest #1E4A34, --forest-deep #183D2B, --ochre #D6A24A, --ochre-light #E2B465, --moss #5E7F4C)` and `Earlier Beige/Green Palette and Fonts Marked Not Binding (2026-12-03)`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._