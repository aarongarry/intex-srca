# DESIGN.md: how the SR&C website looks and moves

The design reference for the public website. The 3D home page (branch `3D-Page`) is the first
page built to it; the other public pages will be restyled to match it later. When you change a
token or a rule here, change `public/css/styles.css` in the same commit, and the other way round.

## 1. Colours

All colours are CSS custom properties in the `:root` block of `public/css/styles.css`.

| Name | Token | Hex | Use it for |
|---|---|---|---|
| **Beige** | `--paper` | **#F7F1E5** | The page background. The 3D home page starts on it, and its footer is this colour |
| **Green** | `--forest` | **#1E4A34** | Headings and text on beige, white or sky; the home page title and menu; dark sections |
| Sand | `--sand` | #E9DCC4 | Alternate sections, image placeholders |
| Moss | `--moss` | #5E7F4C | Icons and thin lines only (too low-contrast for small text) |
| Ochre | `--ochre` | #D6A24A | The one "act now" colour: Get Involved buttons, and the thin rule above each result. Never for text on beige (too faint to read); result numbers on a beige banner are green |
| Ink | `--ink` | #1F2622 | Body text on beige |
| Cloud white | (none) | #FFFFFF | The cloud the home page flies through (the What We Do stop) |

**Text-colour rule:** green (#1E4A34) text over light backgrounds (beige, white, cloud, sky).
Over dark water or dark photos, text turns beige (#F7F1E5). On the home page the switch happens
smoothly at the waterline, and the transparent menu follows the same rule.

## 2. Type

- **Headings:** Young Serif (`--font-display`). **Body:** Figtree (`--font-body`). Both are self-hosted.
- **Fluid sizes** scale smoothly from a 390px phone to a 1440px desktop:

| Token | Range | Use |
|---|---|---|
| `--step-0` | 16–18px | Body text |
| `--step-1` | 18–21px | Intros |
| `--step-2` | 24–32px | Card titles |
| `--step-3` | 34–58px | Section titles |
| `--step-feature` | 28–40px | Feature blocks (the Squarespace reference size: 40px at 1440px) |
| `--text-feature` | 15px | Text in feature blocks |
| `--step-hero` | 44–112px | The largest headline on a page |

- Headings use `text-wrap: balance`. Body line height is 1.6.

## 3. Layout and spacing

- **Content width:** `.container`, at most 1280px plus the gutters, centred.
- **Gutter:** `clamp(20px, 5vw, 64px)`. **Space between sections:** `clamp(72px, 10vw, 144px)`.
- **Corners:** photos 28px (`--radius-lg`), cards and banners 22px (`--radius-md`), buttons fully round.
- **Breakpoints in use:** 600, 700, 900 (phone to tablet), 1200 and 1280px.
- **Menu bar height:** 76px (66px below 1200px). On the home page it's 80px (72px below 1280px).

## 4. Components

- **Buttons:** pill-shaped, at least 52px tall (44px small), 700-weight Figtree.
  - Primary: ochre with ink text.
  - Outline: green ring with green text.
  - Light: white ring, for use over photos.
  - Hover lifts the button 2px. Only transform and opacity animate.
- **Banners (new, used on the 3D home page):** a beige (#F7F1E5) rectangle with green text,
  22px corners and a soft shadow, holding a section's content over a busy background. Every
  banner on a page looks the same.
- **Cards:** beige or sand, 22px corners, green title, ink text, one clear link.
- **Photos:** see section 7.

## 5. Motion

- **One quick timing everywhere:** `--dur-quick` (0.3s) with `--ease-out` `cubic-bezier(0.2, 0.7, 0.2, 1)`.
- **Animate only `transform` and `opacity`** (they run on the graphics card and never cause layout work).
- **Reduced motion is always respected.** Anyone with "reduce motion" turned on gets the same
  content with no scroll animation: on the home page, still pictures replace the 3D.

## 6. The 3D home page

The home page is one scroll-driven 3D journey (code in `public/js/home3d/`), with the website's
sections inside it at stops. At each stop the scene slows and drifts while you read (**hold and read**).

1. **Load:** beige #F7F1E5 with the Solomon Islands seen from above. There's no water: the
   beaches meet the beige, and a soft shadow under each island lifts it off the page. A small
   title, "The Solomon Islands", is centred above the islands in green. The headline is large at
   the bottom left, with the Get Involved button under it; the button fades away as soon as you
   start scrolling.
2. **The cloud (What We Do):** the camera flies toward Guadalcanal and into a cloud, and the
   screen goes white. A beige rectangle rises from the bottom and stops in the middle of the
   screen; then its slides move sideways one at a time (What We Do, Education, Basic Needs, Job
   Creation), each holding for a moment. Then the cloud clears, and from there on there's water.
3. **The surface off Honiara (What We've Done So Far):** the turtle floats facing the island, its
   head lifted toward a banner with the live results in the sky above Guadalcanal. Once the
   banner settles, the numbers count up from 0 to the real totals (again each time you return).
4. **About 20 m (Clean Water Close to Home):** a banner with the photo and text floats up; the
   turtle swims behind it and disappears, then reappears as the banner floats away.
5. **About 30 m (How You Can Help):** the three cards drift up side by side while the turtle swims on beneath them.
6. **The seabed (Working Alongside):** the camera moves sideways to the sleeping turtle at the
   bottom left, seen side-on and facing right, with "Z"s floating up from its mouth. The partners
   are written in beige on the water to its right.
7. **The footer:** a beige band whose straight top edge is the ocean floor. The turtle sleeps on
   it, with a front flipper hanging a little way over the edge.

**No** place labels, captions between stops, depth gauge, or wave-fill headline: the sections are the only text.

**3D palette:**

| Part | Colours |
|---|---|
| Shell plates and the lines between them | #245C3B and #367249; lines #D3C48F |
| Skin | #4A6942 and #6A8752 |
| Belly | #E6D7AE |
| Deep water | #0D5583 and #0A3D69 |
| Underwater haze (shallow to deep) | #2C8796 to #06202E |
| Islands | Natural colours (beaches, rainforest, hill forest, shaded ridges) |

**Real data, honestly shown:** the islands come from real elevation data (AWS Terrain Tiles,
credited in the footer). Bougainville, which belongs to Papua New Guinea, is left off the map
labelled "The Solomon Islands". The reef and seabed are illustrations, not survey data.

**Fallbacks:**
- **Phones:** the same journey at lighter settings.
- **Still pictures:** used for reduced motion, devices without 3D, and phones that can't keep
  the journey smooth. The sections are stacked normally, each on a still picture rendered from
  the 3D scene.
- **Loading:** a still of the islands shows instantly while the 3D loads.

## 7. Photos

- **Sharp everywhere except the field app:** the website and admin site have no bandwidth
  limit, so use the full-quality files (up to 2880px WebP, plus an 800px copy for small screens).
- **Lazy-load** photos below the fold, for speed.
- **Consent:** SR&C confirmed consent is on file for everyone in its own photos. Any **new** photo
  of people needs consent before it goes on a public page: the Content page's upload records it.
- Never invent facts in captions or alt text.

## 8. Words

- The short name is **SR&C** (`SR&amp;C` in HTML).
- **All public text lives in `public/js/data.js` and is editable on the admin Content page**
  (`lib/content-fields.js`). That includes the home page title "The Solomon Islands" and the
  footer credits.

## 9. Restyling another page: checklist

1. Beige (#F7F1E5) background; green (#1E4A34) headings; ink body text; ochre only for the main action.
2. Young Serif headings and Figtree body text, at the fluid sizes above.
3. Use banners or cards (22px corners) to hold content over busy backgrounds; photos have 28px corners.
4. Motion: transform and opacity only, `--dur-quick` and `--ease-out`; give a reduced-motion version.
5. Keep text in `data.js` and add its fields to `lib/content-fields.js`.
6. Planned direction (home page only so far): a transparent menu bar and a beige footer with green text.
