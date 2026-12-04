/*
  Public content shared by EJS and the homepage renderer: the DEFAULT text of the public site.

  Staff can change most of this text from the admin Content page. Their published edits are
  stored in the database (content_revisions) and laid over these defaults by
  lib/site-content.js. lib/content-fields.js lists which pieces are editable.

  Why it's built in two steps (createSiteData, then finishSiteData):
  some pages are assembled from other text (each pillar page reuses its Our Work entry, the
  About page reuses the founders' bio). Edits are applied in between, so a change made once
  shows up everywhere that text is reused.

  When you add or change text: keep it in here (not typed into a template or main.js), and add
  it to lib/content-fields.js so staff can edit it.
*/
(function () {
function createSiteData() {
const siteData = {
  org: {
    name: "Solomon Rise & Care Association",
    shortName: "SR&C",
    legal: "Registered charitable trust, Solomon Islands · CT 134 of 2026",
  },

  nav: [
    { key: "about", label: "About" },
    { key: "our-work", label: "Our Work" },
    { key: "impact-map", label: "Impact Map" },
    { key: "our-businesses", label: "Our Businesses" },
    { key: "accountability", label: "Accountability" },
    { key: "contact", label: "Contact" },
  ],
  // The one highlighted (ochre) header button. It is the way into the Get Involved page,
  // so Get Involved isn't repeated as a plain link in the nav above.
  cta: { key: "get-involved", label: "Get Involved" },
  // Staff Login uses the existing admin entry point.
  staffLogin: { label: "Staff Login", href: "/admin/#/login" },

  // The top of the 3D home page (DESIGN.md section 7): "The Solomon Islands" above the islands,
  // then SR&C's own tagline (company profile), a line saying what it does and where (the towns are
  // the ones in siteData.impactLocations), and one button.
  hero: {
    mapLabel: "The Solomon Islands",
    headline: "Rising Together, Caring Forever",
    subhead: "School fees, clean water and safer homes for families in Honiara, Tenaru and Auki.",
    cta: "Ways to Help", // scrolls down to "How You Can Help" on this page (the menu's Get Involved opens the page)
  },

  pillars: {
    title: "School, Clean Water and Steady Work",
    intro: "Supporting families through education, basic needs and opportunities to earn a living.",
    // Shown on the first banner above the sea on the 3D home page, beside the heading, before the
    // three areas of work. The team photo: who does the work. Landscape, no children.
    image: {
      src: "/assets/img/srca/office-team.webp",
      srcSmall: "/assets/img/srca/office-team-800.webp",
      width: 2880,
      height: 2160,
      alt: "The SR&C office team, about fifteen people, posing together in their office",
    },
    items: [
      {
        key: "education",
        title: "Education",
        line: "Tuition, school essentials and mentoring for students.",
        linkText: "Our Education Work",
        // SR&C's own classroom photo, so the card shows the education work itself, not scenery.
        // It shows children; SR&C confirmed consent is on file (Dec 2, 2026, docs/materials/photos.json).
        // Full-size file because the 4:5 card crops away the sides of this landscape shot.
        image: {
          src: "assets/img/srca/education-classroom.webp",
          srcSmall: "assets/img/srca/education-classroom-800.webp", // phones; retina screens get the full file
          width: 2048,
          height: 1536,
          alt: "Primary school students in green uniforms at their desks while a visitor helps with their work",
        },
      },
      {
        key: "basic-needs",
        title: "Basic Needs",
        line: "Clean water, safer homes and practical help for families.",
        linkText: "Our Water & Shelter Work",
        image: {
          src: "assets/img/srca/tank-on-block-stand.webp",
          srcSmall: "assets/img/srca/tank-on-block-stand-800.webp", // phones; retina screens get the full file
          width: 2160,
          height: 2880,
          alt: "A water tank on a concrete-block stand among banana plants",
        },
      },
      {
        key: "job-creation",
        title: "Job Creation",
        line: "Planned business pilots that help people build skills and earn a living.",
        linkText: "Our Job Programs",
        // SR&C's own photo of a small-business class: shows the job-skills work itself, not
        // scenery. Full-size file because the 4:5 card crops away the sides of this landscape shot.
        // No children in it, so it's cleared for public use (see docs/materials/README.md).
        image: {
          src: "assets/img/srca/small-business-class.webp",
          srcSmall: "assets/img/srca/small-business-class-800.webp", // phones; retina screens get the full file
          width: 2048,
          height: 1536,
          alt: "A group of women around a table with workbooks and phones during an SR&C small business class",
        },
      },
    ],
  },

  results: {
    title: "Counted So Far",
    intro: "Every number here comes from an approved SR&C field report.",
    // One date line for all the numbers ({date} becomes the latest approved report's date).
    asOf: "Latest approved report: {date}",
    // Under each strand of discs ({n} becomes how many each disc stands for: 1, 10 or 100).
    discKey: "1 disc = {n}",
    // Shown instead of the numbers (which come from approved field entries, not from this file).
    empty: "Approved results will appear here as they become available.",
    unavailable: "Impact results are temporarily unavailable.",
  },

  // Featured project: the banner that floats up past the turtle about 20 m down on the 3D home
  // page, with the photo on one side and this text on the other. A landscape photo works best:
  // the banana trees beside a new tank and sink.
  story: {
    heading: "Clean Water Close to Home",
    body: "SR&C installs water tanks and washing sinks and helps families improve sanitation at home. A water, sanitation and hygiene station can bring a tank, sink, shower and toilet together in one place.",
    linkText: "Explore Our Water & Sanitation Work",
    image: {
      src: "/assets/img/srca/water-tank-sink.webp",
      srcSmall: "/assets/img/srca/water-tank-sink-800.webp",
      width: 2048,
      height: 1536,
      alt: "Two women standing in front of a new water tank, with a concrete washing sink beside the house",
    },
  },

  // The strand of discs down the left edge of the 3D home page: one button per stop.
  journey: { label: "Your place on the journey" },

  help: {
    title: "Give, Partner or Share What You Know",
    intro: "Start a conversation with the SR&C team in Honiara.",
    items: [
      {
        key: "donors",
        icon: "heart",
        title: "Donors",
        line: "Ask how to support education, clean water or another area of work.",
        linkText: "Ask About Giving",
        featured: true, // Donors are the main audience, so this card gets the strongest colour.
      },
      {
        key: "universities",
        icon: "book",
        title: "Universities",
        line: "Talk with SR&C about a student learning or service partnership.",
        linkText: "Plan a Student Partnership",
      },
      {
        key: "businesses",
        icon: "store",
        title: "Businesses",
        line: "Explore ways to support local livelihoods through expertise or resources.",
        linkText: "Offer Skills or Resources",
      },
    ],
  },

  partners: {
    title: "Made Possible By",
    items: [
      { name: "The Lindley Family" },
      { name: "The Church of Jesus Christ of Latter-day Saints" },
      { name: "Local leaders and volunteers" },
    ],
  },

  founders: {
    title: "Our Founders",
    names: "Corey and Janis Lindley",
    paragraphs: [
      "Corey and Janis Lindley have spent decades helping families around the world build lives of dignity and self-reliance. Together, and with support of local Solomon Islander citizens, they founded and continue to fund Solomon Rise & Care Association (SR&C) to solve the complex set of humanitarian issues they observed while living in the Solomon Islands on an 18-month mission for the Church of Jesus Christ of Latter-day Saints.",
      "Corey built his career scaling multiple billion-dollar businesses in the wellness industry, including Nu Skin Enterprises (NYSE: NUS) where he was CFO and doTERRA International where he served as both CFO and CEO. Janis previously founded and supports several charities including Bridle Up Hope Mapleton, an equine therapy non-profit focused entity that blends the healing power of connecting with horses with the proven principles of The 7 Habits® to create life-changing experiences for girls and women.",
      "They love the people in the Solomon Islands and know that God loves them too. They feel a deep sense of stewardship over the resources that God has blessed them with and are committed to using a portion of those resources to help uplift communities in the Solomon Islands.",
      "Corey and Janis have 8 children and 31 grandchildren, and they enjoy running, horse riding, golf, and spending time with their family.",
    ],
  },

  contact: {
    heading: "Contact SR&C", // footer heading
    officeHeading: "Honiara Office", // Contact page card
    email: "solomonriseandcare@gmail.com",
    phones: [
      { label: "+677 715 0132", number: "+6777150132" },
      { label: "+677 756 6868", number: "+6777566868" },
    ],
    address: "Unit F, ACE Compound, Kukum Highway, Honiara, Solomon Islands",
    postalAddress: "PO Box 739, Honiara, Solomon Islands",
    // "Contact a named person" (the brief): the founders are the only people SR&C has named
    // publicly so far, so the Contact page lists them (names from founders.names, edited on
    // the About page) and routes them through the shared email and phone above. No personal
    // address is invented. When SR&C wants a staff member listed instead, the database
    // already supports it: users.is_public_contact + public_title.
    peopleHeading: "Who to Contact",
    peopleRole: "Founders",
    peopleNote: "Reach Corey, Janis and the Honiara team at the email or phone numbers below.",
  },

  privacyLink: "Privacy Policy",

  footer: {
    mission: "Education, basic needs and local livelihoods in the Solomon Islands.",
    photoCredit: "Photography by SR&C.", // every photo on the site is SR&C's own
    // Credits the 3D home page needs (home page only). [text](address) becomes a link.
    // The map: required by the licence of the elevation data behind the 3D islands (AWS Terrain
    // Tiles; wording from github.com/tilezen/joerd/blob/master/docs/attribution.md, limited to the
    // sources that cover the Solomon Islands).
    mapCredit: "Map: [Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/). Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration; global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.",
    // The turtle: required by its licence (CC BY 4.0: credit the author, link the licence, say it was changed).
    modelCredit: "3D sea turtle: [“Sea turtle”](https://sketchfab.com/3d-models/sea-turtle-442800e6cfe0447ba51327f863c45d7e) by [C.J..Goldman](https://sketchfab.com/C.J..Goldman), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); reduced and rigged for this page.",
    // The water: the same licence and the same three things to keep.
    waveCredit: "3D ocean waves: [“ocean wave”](https://sketchfab.com/3d-models/ocean-wave-f86f444dc7cc4458a0140f05a03c5896) by [Andrea Marziano](https://sketchfab.com/3dartel), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); made to repeat seamlessly and turned into textures for this page.",
    // The clouds: the same licence again. (The name is as the model's licence file gives it; Sketchfab
    // now shows the same account as Andrea Marziano.)
    cloudCredit: "3D clouds: [“Cloud Test”](https://sketchfab.com/3d-models/cloud-test-6d1fff581b3a424d88ee2125f909f3f3) by [Andrey Martyanov](https://sketchfab.com/3dartel), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); recoloured with sunset light and repeated into cloud banks for this page.",
    exploreHeading: "Explore",
  },
};

/*
  Our Work: one page per pillar (INTEX brief: "goals, projects, photos, success stories, and results").
  Sources, all real: goals from docs/company-profile.md (Program Areas, Future Planning);
  project names, towns and statuses from db/02_seed_sample.sql (its real rows only; the HER
  Project is not public, so it's left out); results are loaded from PostgreSQL by pillar.
  Funders not yet approved as public partners in the database are not named.
  Photos: SR&C's own photos. SR&C confirmed (Dec 2, 2026) that consent is on file for everyone
  in them, including a guardian's for children; staff can swap any of them from the admin
  Content page. Ids match docs/materials/photos.json and lib/photo-library.js; width/height
  are the -800 web copy's size, so the page reserves the right space and doesn't jump while
  images load.
*/
siteData.ourWork = {
  intro: "SR&C helps families keep children in school, improve water and housing, and build opportunities to earn a living.",

  // Headings and link text on the Our Work overview and the three pillar pages.
  labels: {
    pillarsHeading: "Three Areas of Work",
    explorePrefix: "Explore", // button: "Explore Education"
    howHeading: "How We Work",
    accountabilityLink: "How SR&C is funded and accountable",
    whereHeading: "Where We Work",
    whereLead: "Projects are based in and around", // followed by the town names
    getInvolvedButton: "Get Involved",
    mapButton: "Explore the Impact Map",
    allOurWork: "All Our Work",
    resultsHeading: "Results So Far",
    noResults: "No approved results yet.",
    resultsUnavailable: "Impact results are temporarily unavailable.",
    goalsHeading: "What We’re Working Toward",
    projectsHeading: "Projects",
    pilotLink: "View the pilot profile",
    mapLink: "See it on the impact map",
    fieldHeading: "From the Field",
    storiesHeading: "Stories",
    supportedBy: "Supported by:",
    nextPrefix: "Next:", // button: "Next: Basic Needs"
  },

  // "How we work": from the company profile's Organizational Structure and Financial Oversight.
  steps: [
    { title: "Needs Are Found Locally", text: "Local Church leaders, Relief Society sisters and ministering assignments help identify the families who need support most." },
    { title: "Decisions Are Made Together", text: "A committee guides the work in consultation with donors and partners." },
    { title: "Local People Do the Work", text: "Church members are employed on projects, so the work provides both a livelihood and a way to serve." },
    { title: "Spending Is Reported", text: "SR&C uses cash-based accounting and reports monthly to donors and authorities." },
  ],

  pillars: [
    {
      id: "education",
      title: "Education",
      summary: "Tuition, school essentials and mentoring for students from nursery through Form 7.",
      intro: "SR&C helps students from nursery through Form 7 with school fees. For families in need, it also helps with uniforms, books and other essentials.",
      // No photo by default. Consent is now on file for the education photos (they show
      // children), so staff can add one from the admin Content page ("Photo on the Our Work
      // overview"), or a default can be set here as `image` (and in `photos`).
      image: null,
      goals: [
        {
          items: [
            "Pay school fees for children and youth from nursery through Form 7.",
            "Provide uniforms, books and school essentials for families in genuine need, especially those without any income.",
            "Mentor students toward both academic success and spiritual growth.",
            "Support access to higher education and vocational training where possible.",
            "Expand educational sponsorships to more families.",
          ],
        },
      ],
      projects: [
        { name: "School Fees & Essentials", place: "Honiara", status: "Active", line: "School fees, uniforms, books and supplies for students from nursery through Form 7." },
        { name: "Student Mentoring", place: "Auki", status: "Active", line: "Mentoring that encourages academic success and spiritual growth." },
      ],
      fundedBy: "School fees are funded by the Lindley Family and by Church P-13 education funds, which SR&C is authorized to provide.",
      photos: [],
      stories: [], // Filled from approved field stories that have consent recorded. None are published yet.
      cta: { href: "/get-involved?topic=Donor#inquiry", label: "Support Education" },
    },
    {
      id: "basic-needs",
      title: "Basic Needs",
      summary: "Clean water and sanitation, safer homes, and help for families in urgent need.",
      intro: "SR&C provides water tanks, washing sinks and sanitation facilities, repairs homes for vulnerable families, and helps families with urgent needs such as food support and disaster relief.",
      image: { id: "water-tank-sink", alt: "Two women standing in front of a new water tank, with a concrete washing sink beside the house", width: 800, height: 600 },
      goals: [
        {
          heading: "Clean Water & Sanitation",
          items: [
            "Supply water tanks and washing sinks.",
            "Promote hygiene and sanitation to prevent disease.",
            "Make sure every family has access to safe drinking water.",
            "Increase water and sanitation projects in rural areas.",
          ],
        },
        {
          heading: "Housing Repair",
          items: [
            "Repair homes for vulnerable families, including widows, older adults and single parents.",
            "Reinforce homes against natural disasters.",
            "Provide safe, clean and liveable housing.",
          ],
        },
        {
          heading: "Food & Humanitarian Aid",
          items: [
            "Provide food support for families in urgent need.",
            "Extend aid during emergencies and natural disasters.",
            "Support widows, older adults and families with disabilities.",
          ],
        },
      ],
      projects: [
        { name: "Water, Sanitation & Hygiene Stations", place: "Tenaru", status: "Active", line: "Water tanks, washing sinks and sanitation facilities for families." },
        { name: "Home Repairs", place: "Auki", status: "Active", line: "Structural repairs that make homes safe and reinforce them against natural disasters." },
        { name: "Food Support", place: "Honiara", status: "Active", line: "Food for families facing urgent need." },
      ],
      fundedBy: "Funded by the Lindley Family and other charitable donors, with humanitarian aid extended in partnership with The Church of Jesus Christ of Latter-day Saints.",
      // A real before/after pair from SR&C's home repair work.
      feature: {
        title: "Home Repair: Before and After",
        before: { id: "home-repair-before", alt: "A badly damaged shelter of rusted, bent corrugated iron sheets", width: 800, height: 600, caption: "Before: a shelter of rusted, bent iron sheets." },
        after: { id: "home-repair-after", alt: "A small new raised house with blue walls, a red veranda and a water tank beside it", width: 800, height: 600, caption: "After: a raised home with a veranda and its own water tank." },
      },
      photos: [
        { id: "water-tank-sink", alt: "Two women standing in front of a new water tank, with a concrete washing sink beside the house", width: 800, height: 600, caption: "A new water tank with a concrete washing sink beside the house." },
        { id: "wash-station", alt: "A large blue water tank feeding a long concrete washing sink, with three adults standing beside it", width: 600, height: 800, caption: "A water, sanitation and hygiene station: tank and washing sink." },
        { id: "tank-on-block-stand", alt: "A new beige water tank on a concrete-block stand on a hillside, among banana plants", width: 600, height: 800, caption: "A new tank on its block stand." },
        { id: "new-bathroom", alt: "Inside a newly built bathroom with a shower fitting, a window and a toilet being installed", width: 600, height: 800, caption: "Inside a newly built bathroom." },
        { id: "home-construction-frame", alt: "The timber frame of a new raised house going up among banana plants", width: 600, height: 800, caption: "The frame of a new raised home." },
        { id: "tank-crew-bathroom", alt: "Ten men from the work crew posing in front of a new tank and a small teal bathroom block", width: 800, height: 600, caption: "The local crew at a finished tank and bathroom block." },
      ],
      stories: [], // Filled from approved field stories that have consent recorded. None are published yet.
      cta: { href: "/get-involved?topic=Donor#inquiry", label: "Support Basic Needs" },
    },
    {
      id: "job-creation",
      title: "Job Creation",
      summary: "Small businesses that hire community members, so they learn to hold a job before running their own.",
      intro: "SR&C is planning small business pilots to help local workers build skills and earn income. The two pilots focus on food service and farming.",
      image: { id: "small-business-class", alt: "A group of women around a table with workbooks and phones during an SR&C small business class", width: 800, height: 600 },
      goals: [
        {
          items: [
            "Start small businesses that hire people from the community.",
            "Help people learn to hold a job before they run a business of their own.",
            "Test whether each business can cover its costs through sales.",
          ],
        },
      ],
      // No figures yet: shown instead of results until the pilots open and report.
      statusShort: "Two business pilots in planning",
      statusNote: "Both pilots are in planning. Jobs created and income figures will appear here once they open and report results.",
      projects: [
        { name: "Café & Shave Ice", place: "Location being considered", status: "Planned pilot", line: "A café and shave ice shop run by SR&C’s women’s team.", link: "/our-businesses/cafe-shave-ice" },
        { name: "Farming & Gardens", place: "Tenaru", status: "Planned pilot", line: "Poultry, pigs and crops to sell in local markets.", link: "/our-businesses/farming-gardens" },
      ],
      fundedBy: null,
      photos: [
        { id: "small-business-class", alt: "A group of women around a table with workbooks and phones during an SR&C small business class", width: 800, height: 600, caption: "An SR&C small business class." },
      ],
      stories: [], // Filled from approved field stories that have consent recorded. None are published yet.
      cta: { href: "/get-involved#businesses", label: "Support a Business Pilot" },
    },
  ],
};

siteData.pageLinks = {
  "education": "/our-work/education",
  "basic-needs": "/our-work/basic-needs",
  "job-creation": "/our-work/job-creation",
  donors: "/get-involved?topic=Donor#inquiry",
  universities: "/get-involved#universities",
  businesses: "/get-involved#businesses",
};

siteData.pages = {
  about: {
    title: "About SR&C",
    intro: "Solomon Rise and Care Association works with communities in the Solomon Islands to help families build lives of dignity, faith and self-reliance.",
    sections: [
      {
        title: "Rising Together, Caring Forever",
        featured: true, // SR&C's mission: the page's one green card (styles.css, .info-card--featured)
        paragraphs: [
          "SR&C was founded by Corey and Janis Lindley with support from Solomon Islanders. The association’s work is guided by faith, compassion and a commitment to helping families become more self-reliant.",
          "Local Church leaders and Relief Society sisters help identify families who need support. A committee makes decisions in consultation with donors and partners.",
        ],
      },
      // The founders section is added by finishSiteData() from siteData.founders.
    ],
    link: { href: "/our-work", label: "Explore Our Work" },
    // Legal status, leadership and partners (the brief's About list), drawn by
    // views/partials/about.ejs. Wording from docs/company-profile.md; partners come from the
    // CRM (accounts marked public) and fall back to siteData.partners.
    partial: "about",
    extra: {
      legalHeading: "Legal Status",
      legalText: "Solomon Rise and Care Association is a charitable association registered under the Charitable Trust Act in the Solomon Islands (CT 134 of 2026), with its office in Honiara.",
      accountabilityLink: "Registration, spending and reports",
      leadershipHeading: "Leadership",
      foundersRole: "Founders and primary funders",
      leadershipParagraphs: [
        "A committee guides decisions in consultation with donors and partners.",
        "A local team based in Honiara runs the work day to day. Local Church leaders, Relief Society sisters and ministering visits help identify the families most in need.",
      ],
      partnersHeading: "Current Partners",
    },
  },

  // The hub's content (pillar rows, how we work) comes from siteData.ourWork above,
  // drawn by views/partials/our-work.ejs. The three pillar pages are generated below.
  "our-work": {
    title: "Our Work",
    intro: null, // set from siteData.ourWork.intro by finishSiteData()
    partial: "our-work",
  },

  "impact-map": {
    title: "Impact Map",
    intro: "Explore the communities associated with SR&C’s education, housing, water, food support and business projects. Markers show approximate town locations.",
    listHeading: "Project Communities",
    overviewMapButton: "Show All Communities", // appears once a town is zoomed in
    mapLoading: "Loading the map…",
    mapFailed: "The map couldn't load right now. The list of communities beside it still works.",
    lastReportLabel: "Last field report", // followed by a date
    noReportsLabel: "No field reports yet",
    mapEmpty: "Project locations will appear here once projects are published.",
    mapUnavailable: "The project list can't be shown right now. Please try again later.",
    populationLabel: "Solomon Islands population:", // followed by the World Bank figure
    // Why the map is only town-level: field reports record GPS where the visit happened, which
    // can be someone's home. The map only ever shows each project's approximate town pin.
    privacyNote: "To protect the families we serve, the map shows each project's town only, never homes or where a visit took place, and never photos of people.",
    partial: "impact-map",
  },

  "our-businesses": {
    title: "Our Businesses",
    intro: "SR&C is planning two six-month pilots to create local work and test whether each business can cover its costs through sales.",
    sections: [
      {
        id: "cafe-shave-ice", title: "Café & Shave Ice", status: "Planned pilot",
        paragraphs: ["SR&C’s women’s team plans to pilot a café and shave ice shop. The pilot would give community members experience preparing food, serving customers and running a shop. The location is still being considered."],
      },
      {
        id: "farming-gardens", title: "Farming & Gardens", status: "Planned pilot",
        paragraphs: ["The farming pilot would raise poultry, pigs and crops to sell in local markets. The team plans to test whether sales can cover feed, stock and wages."],
      },
    ],
    link: { href: "/get-involved#businesses", label: "Ask About Supporting a Pilot" },
    // Text on each pilot's own page (/our-businesses/<id>).
    profile: {
      directoryLink: "View Pilot Profile",
      statusHeading: "Pilot Status",
      statusText: "The pilot is in planning. Employment and operating results will become available after it launches.",
      supportLink: "Ask About Supporting This Pilot",
      // Facts from the database (views/partials/business-profile.ejs).
      factsHeading: "At a Glance",
      startsLabel: "Planned start",
      startedLabel: "Started",
      employedLabel: "People employed",
      targetLabel: "Revenue goal",
      perMonth: "a month",
      revenueLabel: "Latest monthly revenue",
      notReported: "Not reported yet",
      notSet: "To be confirmed",
      progressHeading: "Progress Toward Self-Sustaining",
      ofTarget: "of the monthly revenue goal",
      asOf: "figures for",
      noProgress: "Progress will show here once the pilot launches and its first monthly figures are approved.",
    },
  },

  accountability: {
    title: "Accountability",
    intro: "How Solomon Rise and Care Association is registered, funded and accountable for its spending.",
    sections: [
      {
        title: "Registration",
        paragraphs: ["Solomon Rise and Care Association is registered under the Charitable Trust Act in the Solomon Islands. Its registration is CT 134 of 2026."],
      },
      {
        title: "Funding and Oversight",
        paragraphs: [
          "The Lindley Family is the association’s primary funder, alongside other charitable donors. A committee guides decisions in consultation with donors and partners.",
          "SR&C uses cash-based accounting and reports monthly to donors and authorities. Expenditures are reviewed and approved.",
        ],
      },
    ],
    link: { href: "/contact", label: "Ask About SR&C’s Reporting" },
    // Spending and reports from the database (views/partials/accountability.ejs).
    partial: "accountability",
    moneyHeading: "Where the Money Goes",
    moneyLead: "Spending reported for",
    inTotal: "in total.",
    programsWord: "programs",
    sampleNote: "Sample figures for this demonstration. SR&C's own monthly reports replace them once entered.",
    moneyEmpty: "Spending figures will appear here once SR&C publishes its first monthly report.",
    unavailable: "Spending figures can't be shown right now. Please try again later.",
    docsHeading: "Reports and Documents",
    docsEmpty: "Annual reports and governance documents will be listed here once published.",
    docsRequest: "To request a copy of any report or document, email",
  },

  contact: {
    title: "Contact",
    intro: "Reach the SR&C office in Honiara for questions about our programs, reporting and partnerships.",
    partial: "contact",
  },

  privacy: {
    title: "Privacy Policy",
    intro: "This page explains how Solomon Rise & Care Association (SR&C) handles information you share through this website.",
    sections: [
      {
        title: "Information you submit",
        paragraphs: [
          "When you send an inquiry, we collect your name, email address, inquiry topic, country, the areas of our work and ways of helping you choose, your message, and permission to contact you. You can also give your phone number, organization and role, a giving range (donors and funders), your university and program (universities), and whether you'd like our newsletter. We also record which page you used to send the inquiry.",
          "If you apply for a university project, we collect your team name, university, contact email, and proposal.",
        ],
      },
      {
        title: "How we use your information",
        paragraphs: [
          "SR&C staff use inquiry details to respond to your message and follow up. Staff who review university applications use the information to assess proposals and contact applicants. The website stores these submissions for staff to review in the staff portal.",
          "When automatic inquiry triage is available, Google Gemini receives your inquiry category, selected pillars and message after we remove obvious contact details. It suggests a category, pillar, follow-up priority and spam flag for staff to review.",
          "When AI-assisted replies are available, the inquiry category is sent to Google Gemini if staff request a draft. Staff can also choose to include the message you submitted. The message is excluded by default, and staff review drafts before sending their replies.",
        ],
      },
      {
        title: "Website cookies and spam prevention",
        paragraphs: [
          "The staff portal uses a session cookie to keep staff signed in. The website uses IP addresses to limit repeated form submissions and help prevent spam.",
        ],
      },
      {
        title: "Questions about your information",
        paragraphs: [
          "Contact SR&C if you have a privacy question, want to know how long your information is kept, or would like to request a copy, correction, or removal of information you submitted.",
        ],
        link: { href: "/contact", label: "Contact SR&C" },
      },
    ],
  },

  "get-involved": {
    title: "Get Involved",
    intro: "Talk to SR&C about giving, university partnerships or supporting local businesses.",
    sections: [
      {
        id: "donors", title: "Donors",
        featured: true, // donors are the main audience: green, like the donor block on the home page
        paragraphs: ["Ask how your support could help with school fees, water and sanitation, home repairs or another area of work."],
        link: { href: "/get-involved?topic=Donor#inquiry", label: "Ask About Giving" },
      },
      {
        id: "universities", title: "Universities",
        paragraphs: ["Tell us about your program and what your students hope to learn or contribute through a partnership."],
        link: { href: "/university-projects", label: "Browse University Projects" },
      },
      {
        id: "businesses", title: "Businesses",
        paragraphs: ["Share how your team might support local livelihoods through training, equipment or business expertise."],
        link: { href: "/get-involved?topic=Business#inquiry", label: "Ask About a Business Partnership" },
      },
    ],
    partial: "inquiry",
  },
};

// These are town centers from the project seed. Group projects by town so the
// map never presents placeholder coordinates as exact households or work sites.
siteData.notFound = {
  title: "Page Not Found",
  intro: "We couldn’t find that page.",
  link: { href: "/", label: "Back to Home" },
};

return siteData;
}

// Builds the pages that reuse other text. Runs AFTER staff edits are applied (see the note at
// the top), so an edited pillar intro or founders' bio shows everywhere it's reused.
function finishSiteData(siteData) {
  const pages = siteData.pages;
  pages["our-work"].intro = siteData.ourWork.intro;
  pages.about.sections.push({ title: siteData.founders.names, paragraphs: siteData.founders.paragraphs });

  // One page per pillar, built from siteData.ourWork so the hub and pillar pages never drift
  // apart. views/partials/pillar.ejs draws the page body from `pillarId`.
  for (const pillar of siteData.ourWork.pillars) {
    pillar.href = "/our-work/" + pillar.id;
    pages[pillar.href.slice(1)] = {
      navKey: "our-work",
      title: pillar.title,
      intro: pillar.intro,
      partial: "pillar",
      pillarId: pillar.id,
    };
  }

  // Business pages use the same descriptions and statuses as the directory.
  const directory = pages["our-businesses"];
  for (const business of directory.sections) {
    const href = "/our-businesses/" + business.id;
    pages[href.slice(1)] = {
      navKey: "our-businesses",
      title: business.title,
      intro: business.paragraphs[0],
      sections: [{
        title: directory.profile.statusHeading,
        status: business.status,
        paragraphs: [directory.profile.statusText],
      }],
      // Facts from the database, matched by the project's slug (same as the page id).
      partial: "business-profile",
      businessSlug: business.id,
      link: { href: siteData.pageLinks.businesses, label: directory.profile.supportLink },
    };
    business.link = { href, label: directory.profile.directoryLink };
  }
  return siteData;
}

const siteData = finishSiteData(createSiteData());

// Server: require("public/js/data.js") gives the default text, plus create/finish (hidden from
// Object.keys and JSON) so lib/site-content.js can rebuild it with staff edits.
if (typeof module === "object" && module.exports) {
  module.exports = siteData;
  Object.defineProperties(module.exports, {
    create: { value: createSiteData },
    finish: { value: finishSiteData },
  });
}
// Browser: the page normally loads /js/site-data.js (defaults + published edits) instead; this
// file still works on its own as the fallback.
if (typeof window !== "undefined" && !window.SRCA_DATA) window.SRCA_DATA = siteData;
})();
