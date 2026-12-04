# AGENTS.md: guide for AI coding assistants

Website and staff tools for **Solomon Rise & Care Association (SR&C)**, a non-profit in the
Solomon Islands (BYU INTEX Fall 2026, IS 403). Plain HTML/CSS/JS served by Express + EJS.
No framework, no build step.

## Start here: the knowledge graph

`graphify-out/` holds a knowledge graph of this repo's code **and** its docs (1,142 nodes,
78 communities). Use it before searching the codebase:

1. Read **`graphify-out/GRAPH_REPORT.md`** first. It lists the communities (what each part of
   the code does), the most connected functions, cross-file links and open questions.
2. For a specific lookup, search **`graphify-out/graph.json`**. Each node has `id`, `label`,
   `source_file`, `source_location` (line, e.g. `L142`) and `community_name`. Each link has
   `source`, `target`, `relation` (`calls`, `contains`, `references`…) and `confidence`
   (`EXTRACTED` = stated in the source, `INFERRED` = a judgement, `AMBIGUOUS` = check it).
3. If the `graphify` CLI is installed (`uv tool install graphifyy`), use
   `graphify query "<question>"`, `graphify path "A" "B"` or `graphify explain "X"`.
4. People can open `graphify-out/graph.html` in a browser to explore the graph.

**The graph can be out of date.** It was built from a snapshot. Always confirm with the actual
file (`source_file` + `source_location`) before editing. After code changes, refresh it with
`graphify update .` (code only, no AI cost). Doc changes need `/graphify --update` in Claude Code.

## Where things are

| Path | What it is |
|---|---|
| `index.js` | Express server: serves `views/*.ejs` and everything in `public/` |
| `views/index.ejs`, `views/public-page.ejs` | Public homepage (the 3D journey: real HTML sections at "stops" over a fixed 3D canvas) and shared information page template |
| `public/js/data.js` | The public site's **default** text (`window.SRCA_DATA`). Our Work content is `siteData.ourWork`; results numbers are NOT here, they come from approved records (`lib/public-impact.js`). Built in two steps (`create` → staff edits applied → `finish`) so reused text stays in sync |
| `lib/content-fields.js`, `lib/site-content.js` | Which public text **and photos** staff can edit from the admin **Content** page, and the public site's text = data.js + published edits (served to browsers as `/js/site-data.js`). Photo fields store a reference (`lib:<id>` built-in, `media:<uuid>` uploaded), never a file path |
| `lib/photo-library.js`, `routes/admin-photos.js`, `public/admin/js/photo-picker.js` | The Content page's photo picker: SR&C's built-in photos (list generated from `docs/materials/photos.json`, which isn't deployed) plus photos staff upload (`/api/admin/photos`). Uploads ask about people and consent (verbal/written, optional photo of the signed form), are shrunk in the browser (`photo-prep.js`) and stored like field photos (`media` + `consents`, S3 in production) |
| `routes/admin-*.js` | Staff API: content (CMS + `/preview`), photos, field review, audit, CRM, projects, users, dashboard |
| `views/partials/our-work.ejs`, `views/partials/pillar.ejs` | Our Work hub (`/our-work`) and the shared pillar page (`/our-work/education`, `/basic-needs`, `/job-creation`) |
| `public/js/main.js` | Public site rendering, menu, scroll reveals, result count-up |
| `public/js/home3d/` | The 3D home page (ES modules, three.js): `journey.js` maps scroll position to the camera, turtle and stops; `map-scene.js` (the islands in their sea, seen from above), `sea-scene.js` (surface to seabed), `seabed.js` (the sand, rocks, algae, weed and starfish on the seabed), `water.js` (the waves for all the water), `clouds.js` (the sunset clouds), `underwater.js` (the sunlit water below the surface), `turtle-model.js` (the sculpted turtle) and `turtle.js` (its drawn fallback), `terrain.js`, `quality.js` (full / light / still mode). Plain stacked page without JS or with reduced motion |
| `DESIGN.md` | **The design reference**: SR&C's beige, green and gold (beige `#F7F1E5`, sand `#E9DCC4`, green `#1E4A34` for all text and the strong fields, gold `#D6A24A` for buttons and the counting discs), type (Playfair Display + Lato), the counting strand of shell-money discs, motion, the 3D home page, a checklist for restyling other pages, and how the admin and field apps wear the brand |
| `public/assets/3d/turtle/`, `scripts/blender/prepare-turtle.py` | The 3D turtle ("Sea turtle" by C.J..Goldman, **CC BY 4.0: keep the credit in the home footer**). The script turns the downloaded model into the web version with a skeleton (needs Blender 5.2) |
| `public/assets/3d/clouds/` | The clouds ("Cloud Test" by Andrey Martyanov, **CC BY 4.0: keep the credit in the home footer**), converted to `cloud.glb` with the gltf-transform CLI (`optimize --compress false --texture-compress webp`) |
| `public/assets/3d/water/`, `scripts/build-water.js` | The water ("ocean wave" by Andrea Marziano, **CC BY 4.0: keep the credit in the home footer**). The script bakes the downloaded model into seamless looping textures: `node scripts/build-water.js <model folder>` (needs `sharp`, which comes with the gltf-transform CLI) |
| `public/assets/terrain/*.bin.gz`, `scripts/build-terrain.js` | Solomon Islands elevation and sea depth for the 3D home page (AWS Terrain Tiles; credit in the home footer). Rebuild with `node scripts/build-terrain.js` |
| `/vendor/three` | The 3D library, served by `index.js` from `node_modules/three/build` (version pinned in `package.json`), never from a CDN |
| `previews/` | Standalone 3D experiments, **not served** by the website (see `previews/README.md`) |
| `public/shared/css/tokens.css` | **The brand in one file**: colours, fonts (`@font-face` for the self-hosted Playfair Display + Lato in `public/shared/fonts/`), sizes, radii, shadows, button sizes, motion. Loaded first by every page of all three sites |
| `public/css/styles.css` | All public-site styles (and the shared `.btn`); the apps load it after `tokens.css` |
| `public/admin/` | Admin site prototype (`/admin/`), opened by the **Staff Login** button |
| `public/field/` | Field app for phones (`/field/`), a live offline-first PWA: `js/store.js` (IndexedDB), `js/photos.js` (shrinks photos on the phone), `js/sync.js` (sends reports), `sw.js` (offline app shell), `screens/` |
| `routes/field.js`, `routes/media.js` | Field API (`/api/field/*`: reports, photo/voice uploads, fixes with conflict handling) and photo/voice serving with consent checks (`/media/...`) |
| `public/shared/` | Code shared by admin + field; `shared/js/mock-data.js` holds mock data for admin screens not yet connected to the database (the field app no longer uses it) |
| `public/assets/img/srca/` | SR&C's own photos (WebP, 1600 + `-800` px), catalogued in `docs/materials/photos.json` |
| `docs/` | Real SR&C information: company profile, founders' bio, photo inventory. See `docs/README.md` |

## Rules for this project

- **Name:** the short name is **SR&C** (write `SR&amp;C` inside HTML markup). Code names keep
  `SRCA` (`window.SRCA`, `SRCA_DATA`, `SRCA_MOCK`, file names like `srca-turtle.png`): don't rename them.
- **Design / brand:** all three sites are one brand. Follow `DESIGN.md`; brand values (colours, fonts,
  radii, shadows, buttons, motion) live only in `public/shared/css/tokens.css`: use its variables,
  never a typed hex, and change `DESIGN.md` in the same commit. Fonts: Playfair Display 700 for the
  logo, headings, titles and big numbers; Lato 400/700 (plus 400 italic) for everything else; body
  text at least 16px, nothing under 14px, no other weights. Gold (`--ochre`) is the one main action;
  in the field app, tap targets are at least 48px.
- **Public text must stay editable:** put any text shown on a public page in `public/js/data.js` (never typed into an `.ejs` template or `main.js`), and add/update its entry in `lib/content-fields.js` in the same change. A renamed path silently falls back to the default text.
- **Content:** use verified public facts from `docs/` and the real baseline rows identified in `db/02_seed_sample.sql`. Don't publish demo activity or invent facts about SR&C.
- **Photos:** 15 of SR&C's photos show identifiable children. SR&C confirmed (Dec 2, 2026) that consent is on file for everyone in its photos, including a guardian's for children, so all 41 are in `public/assets/img/srca/` and marked `consentOnFile` in `lib/photo-library.js`. Any NEW photo of people needs consent before it goes on a public page: uploads through the Content page record it (the public site only shows uploads listed in `vw_public_media`), and a built-in photo of children without `consentOnFile` can't be chosen in the picker.
- **Comments:** the class requires comments that explain *why*. Keep existing ones and add them.
- **Bandwidth:** only the field app (`public/field/`) has a data budget: field staff use slow,
  costly connections, so keep it small and offline-first. The public website and admin site have
  **no bandwidth limit**: use full-quality photos (sharp on high-density screens). Still lazy-load
  photos below the fold, for speed rather than to save data.
- **Secrets:** never print or commit `.env`. `node_modules/` and the raw
  `Solomon Rises materials…/` folder are git-ignored on purpose.
- **Run it:** `npm install`, then `npm start` → http://localhost:3000 (`/admin/`, `/field/`).
- **Field app changes:** after changing any file in `public/field/` or a file listed in `public/field/sw.js`,
  bump `VERSION` in `sw.js`, or phones keep running the old copy.
