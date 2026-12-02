# SR&C materials: photo inventory

What SR&C shared with the INTEX students (the folder *"Solomon Rises materials to share with
students"*, 43 files), sorted and stored so the team can use it on the site.

| In the original folder | Where it is now |
|---|---|
| `Company Profile (1).pdf` | Text in [../company-profile.md](../company-profile.md) |
| `SRCA Founders Bio.docx` | Text in [../founders-bio.md](../founders-bio.md) and `founders` in `public/js/data.js` |
| 41 photos (30 JPEG, 11 iPhone HEIC) | Web copies in `public/assets/img/srca/`, catalogued below and in [photos.json](photos.json) |

The original folder is **not committed** (it's in `.gitignore`): it is 56 MB and the iPhone photos
carry exact GPS locations, some of them at families' homes.

## The web copies

- Web copies use `<name>.webp` and `<name>-800.webp`, all under `public/assets/img/srca/`.
- **Consent:** SR&C confirmed (Dec 2, 2026) that consent is on file for everyone in these photos,
  including a parent's or guardian's for the 15 photos showing identifiable children
  (`"consent": "on file"` in photos.json). Before that, the children's photos were kept in
  `docs/materials/photo-review/`, outside the public directory.
- Turned upright, given descriptive names, and **stripped of all metadata** (camera, date, GPS).
- `photos.json` has, for each photo: the program it fits, a draft `alt` text, sizes, orientation,
  whether identifiable children appear, a suggested use, notes, and the original file name.

## Before publishing any of these

- **Consent.** 15 photos show identifiable children (`children: true`). SR&C confirmed consent is
  on file for all of them (Dec 2, 2026). Any new photo of people still needs consent first.
- **Names.** Only the founders are named (by file name). Ask SR&C for the names and roles of the
  field officers, the office team and anyone in a photo used with a quote.
- **Church branding.** Most water tanks read *"Donated by The Church of Jesus Christ of
  Latter-day Saints"*. That matches the profile (the Church is a partner), but it's worth
  keeping in mind when a tank photo is the main image.
- `tank-carried-uphill` has a "Galaxy A52" camera watermark: crop it.
- `home-repair-after` is small (960x720 original): good for a card, not a full-screen hero.
- `tank-crew-four` and `tank-crew-four-alt` are near-duplicates: use one.
- `office-visit` (a selfie) and `airport-farewell` are casual or internal: probably not for public pages.

## Where and when (from the iPhone photos only)

The 11 HEIC photos were taken in early November 2026, all in and around Honiara (Guadalcanal):
the SR&C office, one tank, bathroom and foundation build site in the Honiara hills, and Honiara
International Airport. The 30 JPEGs carry no date or location (stripped before they were shared).

## Good fits by site section

| Section | Best photos |
|---|---|
| Home hero / wide backgrounds (no identifiable people) | `stilt-village-wharf`, `tank-on-block-stand` |
| Clean Water & Sanitation | `water-tank-sink`, `wash-station`, `water-tank-children`, `completed-sink`, `new-bathroom` |
| Housing Repair | `home-repair-before` + `home-repair-after` (pair), `home-construction-frame` |
| Education | `education-classroom`, `education-school-visit` |
| Small business / job creation | `small-business-class` |
| How we work (local crews) | `tank-crew-bathroom`, `tank-carried-uphill`, `foundation-crew`, `mixing-concrete` |
| About: founders | `founders-beach-community`, `founders-tank-families` |
| About: team | `office-team`, `field-officers` |

## Full inventory

### Clean water & sanitation (15)

| Photo | Shows | Shape | Children | Suggested use | Notes |
|---|---|---|---|---|---|
| `completed-sink` | A small child smiling beside a new concrete washing sink with a tap, outside a blue house | landscape | yes | Before/after or detail shot for Clean Water | Landscape. |
| `foundation-crew` | Workers digging and laying concrete blocks for a foundation beside a rock face | portrait |  | 'How we work' / build process | Same site, early Nov 2026. |
| `laying-blocks` | Workers laying a line of concrete blocks for a foundation | portrait |  | Build process | Same site. |
| `mixing-concrete` | A volunteer and local workers mixing concrete by hand with shovels | portrait |  | Build process | Volunteer in white cap appears in several build photos. |
| `new-bathroom` | Inside a newly built bathroom with a shower fitting, a window and a toilet being installed | portrait |  | Sanitation detail; no people | Same site as tank-crew-bathroom. |
| `tank-carried-uphill` | A team of men carrying a large water tank up a steep, muddy slope to a house | portrait |  | 'How we work' / effort story | Has a 'Galaxy A52' camera watermark in the corner: crop it out before use. |
| `tank-crew-bathroom` | Ten men from the work crew posing in front of a new tank and a small teal bathroom block | landscape |  | Clean Water / sanitation page; team of local workers | Same site as new-bathroom and tank-crew-four. Early Nov 2026, Honiara area. |
| `tank-crew-four` | Four men standing in front of a new water tank on a block stand | landscape |  | Clean Water page | Near-duplicate: tank-crew-four-alt is almost identical. Use one. |
| `tank-crew-four-alt` | Four men standing in front of a new water tank on a block stand | landscape |  | Spare | Near-duplicate of tank-crew-four. |
| `tank-handover-couple` | A missionary woman standing with a local couple in front of a new Church-donated water tank | portrait |  | Clean Water story | Woman wears a missionary name tag. Confirm names with SR&C before captioning. |
| `tank-on-block-stand` | A new beige water tank on a concrete-block stand on a hillside, among banana plants | portrait |  | Clean Water page; no people, safe for any use | Phone photo, early Nov 2026, Honiara area. |
| `wash-station` | A large blue water tank feeding a long concrete washing sink, with three adults standing beside it | portrait |  | Clean Water program card | Filename says 'WASH Station' (water, sanitation and hygiene). Missionary couple + local man. |
| `water-tank-children` | Children and two women gathered in front of a large blue water tank on a block stand | portrait | yes | Clean Water page; impact story | Church-donated tank. Portrait. |
| `water-tank-crew` | Work crew in hi-vis shirts giving thumbs up beside a new water tank, with a missionary in a white shirt and tie | portrait |  | Clean Water page; 'how we work' (local crews) | Tank under a timber roof frame. |
| `water-tank-sink` | Two women standing in front of a new water tank, with a concrete washing sink beside the house | landscape |  | Clean Water program card or page hero | Tank reads 'Donated by The Church of Jesus Christ of Latter-day Saints'. Landscape, good light. |

### Housing repair (4)

| Photo | Shows | Shape | Children | Suggested use | Notes |
|---|---|---|---|---|---|
| `home-construction-frame` | The timber frame of a new raised house going up among banana plants | portrait |  | Housing program card | Worker in hi-vis in the background. |
| `home-repair-after` | A small new raised house with blue walls, a red veranda and a water tank beside it | landscape |  | Before/after pair with home-repair-before | Low resolution (960x720 original): fine for cards, too small for a full-screen hero. |
| `home-repair-before` | A badly damaged shelter of rusted, bent corrugated iron sheets | landscape |  | Before/after pair with home-repair-after | No people. |
| `woman-damaged-house` | A woman standing on the floor of a damaged wooden house with an open, unfinished frame | portrait |  | Housing need / 'why we do this' | Sensitive: shows living conditions. Use respectfully, with consent. |

### Education (2)

| Photo | Shows | Shape | Children | Suggested use | Notes |
|---|---|---|---|---|---|
| `education-classroom` | Primary school students in green uniforms at desks while a visitor helps with their work | landscape | yes | Education program card / page | Visitor wears a flower lei. |
| `education-school-visit` | A crowd of smiling school children in green uniforms with visiting adults wearing flower leis | landscape | yes | Education page; founders' visit | Visitors may include the founders: confirm with SR&C. |

### Small business / livelihoods (1)

| Photo | Shows | Shape | Children | Suggested use | Notes |
|---|---|---|---|---|---|
| `small-business-class` | A group of women around a table with workbooks and phones during a small business class | landscape |  | Job creation / livelihoods card | Not in the company profile's program list, but it supports the site's 'Job Creation' area. Confirm with SR&C. |

### Team & staff (4)

| Photo | Shows | Shape | Children | Suggested use | Notes |
|---|---|---|---|---|---|
| `airport-farewell` | Two men in white shirts and ties standing at an airport terminal | portrait |  | Internal; not for public pages | Honiara International Airport, Nov 2026. |
| `field-officers` | Two smiling SR&C field officers in matching blue polo shirts on a veranda | portrait |  | About / team section | Shirts carry the SR&C emblem. Get names and titles from SR&C. |
| `office-team` | The SR&C office team, about fifteen people, posing together in their office | landscape |  | About / team section, Contact page | Office in Honiara. Poster with the turtle logo on the wall. Early Nov 2026. |
| `office-visit` | Selfie of three men in the SR&C office | portrait |  | Internal; not for public pages | Selfie, casual. Early Nov 2026. |

### Founders (2)

| Photo | Shows | Shape | Children | Suggested use | Notes |
|---|---|---|---|---|---|
| `founders-beach-community` | Corey and Janis Lindley with a large group of villagers and children on a beach under a big tree | landscape | yes | Founders section (About page); strong wide group shot | Filename names the founders. Landscape. |
| `founders-tank-families` | Corey and Janis Lindley with local families and children in front of a new Church-donated water tank | portrait | yes | Founders section (About page), Clean Water story | Filename names the founders ('Corey & Janis'). |

### Community & daily life (13)

| Photo | Shows | Shape | Children | Suggested use | Notes |
|---|---|---|---|---|---|
| `boys-pebble-beach` | Two boys with a wooden board on a pebble beach, with rocky outcrops and surf behind | portrait | yes | Community imagery | Children: needs consent. |
| `children-black-sand-beach` | Children sitting on a dark sand beach, with Honiara's waterfront in the distance | landscape | yes | Community imagery | Children: needs consent. |
| `children-boat-beach` | A group of children sitting in and in front of a small fibreglass boat on a pebble beach | portrait | yes | Community imagery | Children: needs consent. |
| `children-frangipani-tree` | Several children climbing a flowering frangipani tree | portrait | yes | Community imagery | Children: needs consent. |
| `children-hammock` | Three smiling children sitting together on a hammock under banana trees | portrait | yes | Community / story imagery | Children: needs consent. |
| `elder-woman-veranda` | An older woman sitting on the veranda of a wooden house with two dogs asleep at her feet | portrait |  | Housing need / vulnerable families (elderly) | Use respectfully. |
| `girl-boardwalk-child` | A girl carrying a small child on her shoulders along a narrow plank boardwalk through tall grass | portrait | yes | Story imagery | Children: needs consent. |
| `girl-holding-baby` | A girl holding a sleeping baby in a garden, with laundry on a line behind | portrait | yes | Story imagery | Children: needs consent. |
| `girls-water-containers` | Two girls with buckets and water containers under a raised house with laundry hanging | portrait | yes | 'Why clean water matters' | Children: needs consent. |
| `stilt-village-wharf` | A village of wooden houses on stilts along the water, with a timber wharf in the foreground | landscape |  | Hero or section background; no identifiable people | Landscape, calm water. |
| `village-group-thatched-house` | A visitor crouching with a group of villagers and children in front of a thatched house | landscape | yes | Community / partnership story |  |
| `woman-laundry-tubs` | A woman washing clothes in plastic tubs beside a raised green house | portrait |  | 'Why clean water matters' |  |
| `woman-smiling-flowers` | A smiling woman holding up one finger beside a bush of red flowers | portrait |  | Story / testimonial portrait | Carries a bag with an emblem. Ask SR&C who she is if used with a quote. |
