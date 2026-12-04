# DESIGN.md: how the SR&C website looks and moves

The design reference for SR&C's three sites (the public website, the admin site and the field app):
SR&C's own **beige, green and gold**, Playfair Display headings over Lato body text, and one
signature element, the counting strand of
shell-money discs. (On December 3, 2026 the site tried a white, red and black palette for a day;
it went back to beige, green and gold, keeping the new shapes and strand.)

**One brand, one file.** Every colour, font, radius, shadow, button size and motion curve is a CSS
variable in `public/shared/css/tokens.css`, loaded first by every page of all three sites (then
`styles.css`, then `shared/css/app.css` and `admin.css` / `field.css` for the apps). Change a brand
value there, never by typing a hex into a page's CSS, and change this file in the same commit. The
public website's own layouts live in `public/css/styles.css`; the apps' in their own CSS (section 11).

## 1. Colours

| Name | Token | Hex | Use it for |
|---|---|---|---|
| **Beige** | `--paper` | **#F7F1E5** | The ground (every page's background); the banners that float over the 3D home page; text on green |
| **Sand** | `--sand` | **#E9DCC4** | A deeper beige for panels on the beige page: cards, bands, the stacked home page's banners, photo placeholders |
| **Green** | `--forest` (`--ink`) | **#1E4A34** | All text and headings (never black); the strong fields: the results, the donor block, a page's featured card, the footer |
| Deep green | `--forest-deep` | #183D2B | Text on gold (green itself is a hair too light there for small text) |
| **Gold** | `--ochre` | **#D6A24A** | Every primary button; the counting discs; numbers on green; the current stop on the journey strand |
| Gold, hovered | `--ochre-light` | #E2B465 | Gold buttons on hover (lighter: a darker gold would dim the green text on it) |
| Moss | `--moss` | #5E7F4C | Thin lines and icons only |

**Measured contrast:** green on beige 9.0:1, on sand 7.4:1; secondary text (green at 82%) 5.5:1 on
beige and 4.9:1 on sand; beige on green 9.0:1, beige at 78% on green 6.0:1; deep green on gold 5.3:1
(6.3:1 on the hover gold). Gold on green is 4.4:1: large numbers only. Plain green on gold is also
4.4:1, under the 4.5:1 small text needs, which is why button text is the deep green.

**Mixing in green:** most of a page is green text on beige, with sand panels. Green fields with beige
text go where the weight is: the results (Counted So Far on the home page, Results So Far and the
figures on the Our Work pages), the donor block in How You Can Help, one featured card on a page
(About's mission, Get Involved's donors: `featured: true` on the card in `data.js`), the selected
Our Work pill, Active badges, and the footer. What We Do stays beige.

**See-through tints** use the colours as bare channels (`rgb(var(--forest-rgb) / 0.12)`).

**Text-colour rule:** green text over light backgrounds (beige, sand, the sky); beige text on green.
Over dark water and the aerial sea, text turns beige with a close dark halo (text-shadow), so it stays
readable where beams of light brighten the water behind it. Text written straight onto the water
(the help heading, the partners) also sits on a soft, edgeless pool of darker water: a light shaft
passing behind it would otherwise drop the small lines below 4.5:1. The transparent home menu follows
the same rule. Focus rings are green on light backgrounds and beige over the water and on green.

The same on all three sites:

- **Playfair Display Bold** (`--font-display`, fallback Georgia/serif) for the logo, headings, page
  titles and big numbers. Weight 700 only.
- **Lato** (`--font-body`, fallback the system sans-serif) for everything else: paragraphs,
  buttons, forms, tables, labels, navigation. Weights 400 and 700 only, plus 400 italic.
- **Sizes:** body text at least 16px (17px in the field app, read outdoors); nothing smaller than
  14px (`--text-small`) anywhere.
- **Numbers** are always full-height ("lining"), set once in `tokens.css`: Playfair's default
  old-style numbers made "0" read as the letter o.
- The fonts come from Google Fonts but are self-hosted in `public/shared/fonts/` (Latin and Latin
  Extended files, `font-display: swap`), so the field app has them offline; see the README there.
  Pages preload the Playfair and Lato Regular Latin files.
- **Fluid sizes** scale smoothly from a 390px phone to a 1440px desktop:

| Token | Range | Use |
|---|---|---|
| `--step-0` | 16–18px | Body text |
| `--step-1` | 18–21px | Intros |
| `--step-2` | 24–32px | Card titles |
| `--step-3` | 34–58px | Section titles |
| `--step-feature` | 28–40px | Feature blocks |
| `--text-feature` | 16px | Text in feature blocks |
| `--step-hero` | 44–112px | The largest headline on a page |

- Headings use `text-wrap: balance`, body text `text-wrap: pretty` (no one-word last lines). Body line
  height is 1.6. Numbers use tabular figures.
- **Title Case** for headings and buttons ("Counted So Far", "Ways to Help").

## 3. Layout and spacing

- **Content width:** `.container`, at most 1280px plus the gutters, centred.
- **Gutter:** `clamp(20px, 5vw, 64px)`. **Space between sections:** `clamp(72px, 10vw, 144px)`.
- **Corners:** cards and banners 12px (`--radius-md`), large fields 14px (`--radius-lg`), photos 10px.
  Pills only for small controls (buttons, the strand's names).
- **Elevation:** one soft shadow or none; never a border under a shadow.
- **Breakpoints in use:** 600, 700, 900 (phone to tablet), 960, 1100, 1200 and 1280px.
- **Menu bar height:** 76px (66px below 1200px). On the home page it's 80px (72px below 1280px).

## 4. Components

- **Buttons:** pill-shaped, at least 52px tall (44px small), 700-weight body font.
  - Primary: gold with deep green text; a lighter gold on hover.
  - Outline: green ring with green text.
  - Hover lifts the button 2px; pressing squeezes it to 97%.
- **Header:** the menu's one filled button is Get Involved. **Staff Login** is for the team, so it's a
  quiet text link beside the menu (a full button inside the phone menu).
- **Banners (the 3D home page):** beige with green text, 12px corners and one soft shadow, holding a
  section over a busy background; the results banner is green with beige text and gold numbers. On
  the stacked home page (no 3D) the banners are sand, the results still green.
- **How You Can Help:** donors, the main audience, get a large green field (two rows tall) with beige
  text, a gold icon and a gold button; universities and businesses sit beside it, beige over the
  water (sand on the stacked page), each action line underlined in gold. Icons sit beside their
  heading, unboxed, and each block's action line sits at its foot. Not three equal icon cards.
- **Cards:** sand, 12px corners, green title, one clear link; a page's featured card is green with
  beige text. Cards keep their own height (a card stretched to a taller neighbour shows a block of
  empty sand).
- **Process steps (How We Do It):** the steps strung on one strand, each number on a gold disc: along
  the row on wide screens, down the left side on phones. Not boxed cards.
- **Partners:** a small three-disc strand (gold, beige, gold) before each name, in place of logos.
- **Footers:** green with beige text. The home page's, while the 3D runs, is beige with green text, its
  top edge the seabed, and the transparent menu bar turns beige once the footer slides under it.
- **Photos:** see section 8.

## 5. The signature: the counting strand

One element carries the identity: **shell money**, discs threaded on a strand.

- **Results** ("Counted So Far"): under each number, a strand of gold discs on a faint beige string,
  on the green results banner. Every strand in the
  banner uses the same disc (1, 10 or 100 of what it counts: the smallest that keeps the longest strand
  to 100 discs or fewer), so a longer strand always means a bigger number. Each strand is rounded to
  the nearest disc, never fewer than one. The discs lie in rows of 20 that turn back on themselves like a
  coiled strand; every tenth disc is beige (the white shell discs of a real strand), so tens can be
  counted at a glance; dark green clasps ringed in gold close the ends. One key under the numbers ("1 disc = 10") sits beside the date of the latest
  approved report. Drawn in SVG by `public/js/main.js` and hidden from screen readers: the number
  says it all.
- **The journey strand** (home page, screens 1100px and wider, while the 3D runs): a disc per stop down
  the left edge. Passed stops are green (ringed in the text colour, so they show over the deep water
  too), the current stop is a larger gold disc, and each disc is a button that takes you to its stop.
  The names appear like tooltips. It steps aside once the footer rises.
- **Process steps and partner markers** reuse the same discs.
- **Cultural care:** shell money is a living custom currency (Malaita), not a pattern. It's used here
  for what it does, counting, and never as decoration. Confirm the motif with SR&C's team in
  Honiara before launch.

## 6. Motion

- **One quick timing everywhere:** `--dur-quick` (0.3s) with `--ease-out` `cubic-bezier(0.2, 0.7, 0.2, 1)`.
- **Hover and press feel immediate:** `--ease-snappy` `cubic-bezier(0.23, 1, 0.32, 1)` at `--dur-hover`
  (0.2s); presses are faster still (`--dur-press`, 0.12s). Buttons lift 2px on hover and squeeze to
  97% when pressed; big blocks lift 3px and give only to 98.5%. Hover effects sit inside
  `@media (hover: hover) and (pointer: fine)`, so a tap on a phone never leaves anything stuck
  "hovered"; press states work everywhere.
- **Hover says what you're about to press:** on a beige help block the underline drops away from the
  words; on the donor block the gold button lightens.
- **Tooltip timing:** the journey strand's first name waits 0.35s (sweeping past the discs doesn't
  flash names); once one shows, the others appear at once. Keyboard focus shows them instantly.
- **The count-up:** the numbers count up (ease-out, 1.8s, a small cascade) as the results banner starts
  to slide in (on the stacked page: as it scrolls into view), once per visit, and each strand threads on as its number climbs: every disc fades in
  from 55% size over 0.22s, never from nothing.
- **Menus close faster than they open** (out of the way once you've chosen). Link underlines draw in
  from the left and leave to the right (0.22s). UI motion stays under 0.3s; only page-level moments
  (the 3D fading in, the count-up) take longer.
- **Lists that appear together cascade** with shrinking gaps (about 0, 46, 84, 114ms), rising 10px.
- **Things that change colour together change together:** the home menu's logo crossfades between
  its colour and white versions in step with the text. A change of menu colour waits 150ms, so it
  doesn't flicker while the camera bobs at the waterline.
- **Text you're reading doesn't move:** banners can float into place, but they don't tilt or sway
  while they hold.
- **Animate only `transform` and `opacity`** (they run on the graphics card and never cause layout work).
- **Reduced motion is always respected, and means gentler, not none.** Anyone with "reduce motion"
  turned on gets the same content with nothing moving: no scroll animation (on the home page, the
  stacked page replaces the 3D), no lifts, squeezes, slides or zooms. Fades and colour changes stay,
  because they help show what changed.

## 7. The 3D home page

The home page is one scroll-driven 3D journey (code in `public/js/home3d/`), with the website's
sections inside it at stops. At each stop the scene slows and drifts while you read (**hold and read**).

1. **Load:** the Solomon Islands seen from above, in their sea. The water's colour comes from its
   real depth: pale turquoise over the reefs and lagoons, deep blue offshore. A small title, "The
   Solomon Islands", is centred above the islands; it and the headline (large, at the bottom left,
   with the subhead and the gold Ways to Help button under it) are beige over the sea. The button fades away as soon as
   you start scrolling. (Until the 3D has loaded, and in still mode, the page is beige with green text.)
2. **The fall:** one unbroken fall from the whole island chain to eye level just above the waves
   (its height falls evenly on a log scale, eased at both ends). The camera drops toward
   Guadalcanal's north coast and past a bank of sunset clouds, which part around it: each keeps at
   least 1.1 km to the side, so it slides off the screen's edge before the camera is level with
   it, and nothing ever whites out the screen. Over the open sea 4.5 km north of Honiara, looking
   straight down, the aerial map fades out over the sea scene between about 2.4 km and 120 m up;
   both show only open water there, so there's no cut and no flash. The turtle appears as a dot
   far below, grows as the camera comes down, and the camera swings round behind it and, level
   with it, looks up at the island with it.
3. **The surface off Honiara (What We Do, then Counted So Far):** a row of banners floats above the
   sea, one screen apart (beige, the results green): What We Do (heading, introduction and the team photo),
   Education, Basic Needs, Job Creation, then the results. Each banner holds still while you read
   (about half a screen of scrolling; the results nearly a screen), then the row glides one banner
   to the left and the camera circles the turtle 15 degrees to the right with it, so the island
   and the sunset turn into view behind the banners while the turtle stays at the lower left. The
   turtle turns to look at each new banner as soon as it starts to come in (head first, then its
   body, banking a little) and follows it to the middle. The results come last, with the island
   behind them and the sun to their right; as their banner starts to slide in, the numbers count
   up to the real totals and their strands of discs thread on (once per visit). Tabbing to a link
   in the row scrolls to its banner; the journey strand's What We Do and Counted So Far discs go
   to the first and the last banner.
4. **About 20 m (Clean Water Close to Home):** a banner with the photo and text floats up; the
   turtle swims behind it and disappears, then reappears as the banner floats away.
5. **About 30 m (How You Can Help):** the three cards drift up side by side while the turtle swims on beneath them.
6. **The seabed (Working Alongside):** the camera moves sideways to the sleeping turtle at the
   bottom left, seen side-on and facing right, with "Z"s floating up from its mouth. The partners
   are written in beige on the water to its right, on a soft pool of darker water.
7. **The footer:** a beige band whose straight top edge is the ocean floor. The turtle sleeps on
   it, with a front flipper hanging a little way over the edge.

**Scrolling back up**, the turtle turns around (swinging round to face the camera, banking a little)
and swims head first back up the same path; it keeps its heading while you pause, turns back as soon
as you scroll down again, faces the banners again once it reaches the surface, and doesn't turn while
it's asleep on the seabed. Back along the row, it watches each banner coming in from the left.

**No** place labels, captions between stops, depth gauge, or wave-fill headline: the sections are the only text.

**3D palette:**

| Part | Colours |
|---|---|
| The turtle | The model's own painted colours (amber-brown shell, grey-olive skin) |
| The sky over the sea (a clear sunset, from reference photos) | Gold at the horizon (#FFD47E), then orange (#F9A65A), rose (#E9879A), violet (#9C78BE) and deep blue-violet overhead (#4B57A6); away from the sun a pink band (#DE97B3) under lavender. The sun sits low to the right of Guadalcanal (about 6.5 degrees up) and lays a golden path on the water |
| Clouds | The "Cloud Test" model's sunset look: gold tops (#FFD68C), peach-rose (#F6A79C), lavender (#9A8BD0) and violet (#5F5AA8) in their shade |
| The sea surface | The "ocean wave" model's own look: a deep teal glow (#14707B), its photo of the water, glossy reflections of the sky, turquoise (#3FB9B2) where light comes through the crests, white water (#EEF5F3) only where waves fold over |
| Seen from below the surface | Snell's window (the sky through a bright circle straight up); beyond it the dark water mirrored |
| Sea in the aerial view, by depth | #CFF1E2 (reef flats), #7ADBCB, #2AAFBC (lagoons), #1A80A6 (reef edge), #0F5A88, #0A3D69 (open ocean) |
| Under water (lit by the sunset, from reference photos) | Turquoise looking up (#5CC3C2), teal across (#1A8796), deep blue below (#0C3A55), all darker with depth; toward the light a golden glow (#FFB86A) inside a rose (#F29AB9) and violet (#C98EDF) halo; light shafts each in a sunset colour (gold #FFA347, orange #FF8A4C, rose #FF6F9E, orchid #E27BE0), cooling through lavender (#CE8BDF) to aqua (#9EDDC4) deep down; golden ripples of light on the sand, rocks and turtle. Purples lean to red: over teal water a blue-violet reads as electric blue |
| Islands | Natural colours (beaches, rainforest, hill forest, shaded ridges) |

**The turtle** is a sculpted model, "Sea turtle" by C.J..Goldman (CC BY 4.0, credited with links
in the home footer), in its natural colours: an amber-brown shell with pale plate edges and
grey-olive skin. `scripts/blender/prepare-turtle.py` reduces it for the web (180k triangles; 60k on
phones) and adds a skeleton; the page moves the bones itself (`public/js/home3d/turtle-model.js`).
The drawn turtle (`turtle.js`) remains as the fallback if the model can't load.

**The water** everywhere is "ocean wave" by Andrea Marziano (CC BY 4.0, credited with links in the
home footer): a looping square of choppy sea. `scripts/build-water.js` makes it repeat seamlessly
and loop smoothly and bakes it into textures (`public/assets/3d/water/`); `public/js/home3d/water.js`
lays it over the sea at three sizes and angles (a 22 m chop, an 83 m swell, 5 m ripples), each at
the speed real waves of that length travel, so no repeat ever shows. Near the camera the waves
really move the surface (and the turtle floats on them); further out they only shade it. In the
aerial view they ripple the sea once the camera is low.

**Under water** the sunset pours in from above: beams of light slant down through the water in the
sunset's colours (gold, orange, rose, orchid), turning lavender and then aqua as they go deeper; the water glows warm toward the light; ripples of golden light play
over the sand and the turtle. The underwater light comes from above and in front of the stops'
cameras (they look east), so the glow and the beams fan toward the viewer as in the reference photos;
above water the sun sets in the west-south-west, and nobody can compare the two. Everything
underwater fades into the same water colour as the open water behind it (`public/js/home3d/underwater.js`),
so the seabed has no visible far edge.

**The seabed** (`public/js/home3d/seabed.js`, drawn after reference photos of sandy reef floors):
- **Sand:** pale (#E9E3D0, aqua-white in the underwater light), rippled by the current: crests about
  35 cm apart that bend, split and join, fading in and out in patches, over long, low swells. Darker
  in the troughs and in drifts of fine debris. The sunset's light plays over it in a moving net of
  bright lines, each with a gold edge (#FFA94D) around a pale core (#D4F4EF; one plain golden net on
  phones), fading out with distance.
- **Flat on purpose:** the ripples and swells are only in the shading, because in the last shot the
  camera sits at sand level and the seabed must collapse into one straight line, the footer's top
  edge. Seen from that low, the ripples flatten out and the net of light doesn't show.
- **Rocks:** rough, weathered shapes with a few broken flat faces, sunk a little into the sand, in
  outcrops of a main rock with smaller ones against it. Bare rock is dark grey-brown (#33332C to
  #6A6455) with rusty red crust (#7A4A3C); algae furs the faces turned up to the light, olive in the
  hollows (#475A2B) to yellow-green on top (#A1A548), more on some rocks than others. The mossiest
  outcrops have an old coral head beside them, furred all over. Sand drifts against their feet, and
  they (and the turtle, as it comes down) shade the sand around them.
- **Rubble, weed and starfish:** small stones scattered around the outcrops and between them; sparse
  tufts of thin weed, dark olive (#2C3A1E) to olive-brown tips (#7A7B3C), swaying; a few starfish,
  slate blue (#3F5A66) warming to orange-tan (#C98D52) along the arms.
- **Placement:** the water hides anything much past 20 m, so the outcrops sit close to the way down
  and the seabed stop; to the turtle's right (where the partners are written) they stay low. The
  camera's last move and the view of the sleeping turtle stay clear.

**The clouds** are "Cloud Test" by Andrey Martyanov (the same Sketchfab account as the waves; CC BY
4.0, credited in the footer): one cumulus made of 400 see-through cards, repeated into banks by
`public/js/home3d/clouds.js` and lit with sunset colours. They hang over the aerial view only, around
the fall but clear of it, laid on their side, because from straight above the upright cards would be
edge-on and nearly invisible. The sky over the sea is clear. The map itself keeps a higher sun so the
islands read clearly from above.

**Real data, honestly shown:** the islands and the sea's depth come from real elevation data (AWS
Terrain Tiles, credited in the footer). Bougainville, which belongs to Papua New Guinea, is left off
the map labelled "The Solomon Islands" (its shallow shelf too, filled with open-sea depth). The
close-up of Honiara's coast has no depth data of its own, so its fringing reef is drawn from the
distance to the shore. The reef and the seabed are illustrations, not survey data.

**Fallbacks:**
- **Phones:** the same journey at lighter settings.
- **Still pictures:** used for reduced motion, devices without 3D, and phones that can't keep
  the journey smooth. The sections are stacked normally, each on a still picture rendered from
  the 3D scene.
- **Loading:** a still of the islands shows instantly while the 3D loads.

## 8. Photos

- **Sharp everywhere except the field app:** the website and admin site have no bandwidth
  limit, so use the full-quality files (up to 2880px WebP, plus an 800px copy for small screens).
- **Lazy-load** photos below the fold, for speed. Give every photo its width and height, and render
  its address on the server where the template can, so it starts loading before the scripts run.
- **Consent:** SR&C confirmed consent is on file for everyone in its own photos. Any **new** photo
  of people needs consent before it goes on a public page: the Content page's upload records it.
- Never invent facts in captions or alt text.

## 9. Words

- The short name is **SR&C** (`SR&amp;C` in HTML).
- **All public text lives in `public/js/data.js` and is editable on the admin Content page**
  (`lib/content-fields.js`). That includes the home page title "The Solomon Islands", the strand's
  key ("1 disc = {n}") and the footer credits.
- Plain, warm English a second-language reader gets at a glance; say what, for whom and where
  ("School fees, clean water and safer homes for families in Honiara, Tenaru and Auki").
- Title Case for headings and buttons; two buttons never share a label if they go to different places.

## 10. Restyling another page: checklist

1. `<body class="site">`: beige ground, green text and headings, sand for cards and panels, gold for
   buttons and the counting discs, and a green field with beige text where the page's weight is.
2. Playfair Display (700) headings and Lato (400/700) body text, at the fluid sizes above; Title
   Case headings; nothing under 14px.
3. 12px corners on cards and banners, 10px on photos; one soft shadow or none.
4. Where the page counts or sequences something, use the strand (discs on a string), not boxed
   cards or number circles.
5. Motion: transform and opacity only, `--ease-snappy` and `--dur-hover` for hover and press; hover
   only inside `(hover: hover) and (pointer: fine)`; give a reduced-motion version.
6. Keep text in `data.js` and add its fields to `lib/content-fields.js`.

## 11. The staff apps: admin and field

They wear the same brand as the public site (section 1 and 2, from `tokens.css`) but are tools, so
the brand shows in details rather than in big moments:

- **Same pieces:** beige ground, green text, sand panels, gold for the main action (one per screen),
  green outline for the rest, pill buttons from the shared `.btn`, Playfair titles and numbers,
  Lato everywhere else, 12-14px card corners.
- **One loud moment each in admin:** the sign-in screen (the islands from above filling half the
  screen, the tagline in large Playfair over a short strand of shell-money discs) and the dashboard
  header (a green band greeting the person, with today's work as a strand of big numbers, one disc
  per count, gold when it needs attention, each a link to its list). Everything else (tables,
  forms, filters, the CRM) stays calm and dense; table text may be 15px.
- **The field app is for phones in the sun:** tap targets at least 48px, high contrast (green on
  beige or sand, never faint tints for status), one clear gold action per screen, the gold New
  report button in the tab bar on every screen (a green ring marks it while you're in a report).
  Motion is only a short press response (`--dur-press`). No heavy images or effects: the first
  load stays under 1 MB (about 186 KB in December 2026). Visual changes never touch the offline
  and sync code, and every change to a file it caches means bumping `VERSION` in `sw.js`.
- **Never colour alone:** an overdue row is tinted *and* has an "Overdue" badge; a gold count says
  what it counts.

