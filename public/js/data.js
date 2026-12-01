/*
  SRCA site content: every word and number shown on the public pages.

  Why a .js file and not .json?
  The brief requires the pages to open straight from disk (file://), and browsers
  block fetch() of local .json files. A script that sets one global object works
  everywhere with no server. When SRCA has a real database, an API can return this
  same shape and main.js keeps working unchanged.

  Conventions
  - `sample: true` marks fictional placeholder content (people, quotes, partners,
    numbers). Replace it with real, consented content before launch.
  - Dates are ISO strings (YYYY-MM-DD) so they sort and format reliably.
  - Image paths are relative to the HTML page. `alt` is required for every photo.
  - Copy is kept short, warm and in plain English on purpose: the brief says
    "big photos, very little text".
  - Headings, buttons and link labels use Title Case (Web Interface Guidelines);
    the hero headline stays a sentence because it is the mission line, not a label.
*/
window.SRCA_DATA = {
  org: {
    name: "Solomon Rise & Care Association",
    shortName: "SRCA",
    legal: "Registered non-profit, Solomon Islands, est. 2025",
  },

  // Top navigation. Every page except Home is still on its way, so each link
  // points to the shared coming-soon page; `key` tells that page which name to show.
  nav: [
    { key: "about", label: "About" },
    { key: "our-work", label: "Our Work" },
    { key: "impact-map", label: "Impact Map" },
    { key: "our-businesses", label: "Our Businesses" },
    { key: "accountability", label: "Accountability" },
    { key: "get-involved", label: "Get Involved" },
    { key: "contact", label: "Contact" },
  ],
  donate: { key: "donate", label: "Donate" },

  // Hero 1 "Slow tide": full-screen photos that crossfade with a slow zoom.
  // Brief: one-line mission headline + two buttons, so there's no extra intro text here.
  hero: {
    headline: "Rising together, one island at a time.",
    primaryCta: "Donate",
    secondaryCta: "Get Involved",
    interval: 6000, // ms each photo stays before fading to the next
    pauseLabel: "Pause slideshow",
    playLabel: "Play slideshow",
    // 3–4 photos. The first one loads straight away; it should be the strongest.
    // `position` picks which part of the photo stays in frame when it's cropped to the screen.
    slides: [
      {
        src: "assets/img/gizo-beach.webp",
        width: 2000,
        height: 1500,
        position: "center 60%",
        alt: "White-sand beach and clear reef water at Gizo, with an island on the horizon",
      },
      {
        src: "assets/img/hillside-coast.webp",
        width: 1400,
        height: 2100,
        position: "center 62%",
        alt: "Homes scattered across a green hillside above a calm blue sea",
      },
      {
        src: "assets/img/coast-guadalcanal.webp",
        width: 2000,
        height: 1123,
        position: "center",
        alt: "Aerial view of the reef and sandy shore at Bonege on Guadalcanal",
      },
      {
        src: "assets/img/sunset-sea.webp",
        width: 1600,
        height: 900,
        position: "center 70%",
        alt: "Sun setting over the sea in the Solomon Islands, with ships at anchor on the horizon",
      },
    ],
  },

  pillars: {
    title: "What We Do",
    intro: "Three kinds of help, planned with each community.",
    items: [
      {
        key: "education",
        title: "Education",
        line: "Keeping children in class and helping adults learn new skills.",
        linkText: "Our Education Work",
        image: {
          src: "assets/img/hillside-coast-800.webp",
          width: 800,
          height: 1200,
          alt: "Homes scattered across a green hillside above a calm blue sea",
        },
      },
      {
        key: "basic-needs",
        title: "Basic Needs",
        line: "Clean water and safe shelter, built with the village.",
        linkText: "Our Water & Shelter Work",
        image: {
          src: "assets/img/river-guadalcanal-800.webp",
          width: 800,
          height: 1067,
          alt: "A river winding through green forest on Guadalcanal, seen from above",
        },
      },
      {
        key: "job-creation",
        title: "Job Creation",
        line: "Small businesses that hire locally and teach the work.",
        linkText: "Our Job Programs",
        image: {
          src: "assets/img/plain-guadalcanal-800.webp",
          width: 800,
          height: 1067,
          alt: "Open grassland and forest on the Guadalcanal plains, with a footpath running through",
        },
      },
    ],
  },

  results: {
    title: "What We’ve Done So Far",
    intro: "Counted by our field teams since we began in 2025.",
    sample: true,
    items: [
      { value: 2480, label: "people served", asOf: "2026-10-31", sample: true },
      { value: 1240, label: "people with clean water", asOf: "2026-10-31", sample: true },
      { value: 64, label: "jobs created", asOf: "2026-10-31", sample: true },
      { value: 6, label: "small businesses started", asOf: "2026-10-31", sample: true },
    ],
  },

  story: {
    sample: true,
    quote: "The bakery taught me to plan my day, and next year I’m opening a stall of my own.",
    name: "Mary",
    role: "Bakery shift lead, Gizo",
    image: {
      src: "assets/img/sunrise-gizo.webp",
      srcSmall: "assets/img/sunrise-gizo-800.webp",
      width: 1600,
      height: 1200,
      alt: "Sunrise over the water at Gizo, with palm trees silhouetted along the shore",
    },
  },

  help: {
    title: "How You Can Help",
    intro: "Pick the path that fits you.",
    items: [
      {
        key: "donors",
        icon: "heart",
        title: "Donors",
        line: "Give once or monthly. We report where every dollar goes.",
        linkText: "Ways to Give",
        featured: true, // Donors are the main audience, so this card gets the strongest colour.
      },
      {
        key: "universities",
        icon: "book",
        title: "Universities",
        line: "Send students to teach, build and learn alongside us.",
        linkText: "Partner With Us",
      },
      {
        key: "businesses",
        icon: "store",
        title: "Businesses",
        line: "Sponsor a new business or buy from the ones we run.",
        linkText: "Work With Us",
      },
    ],
  },

  partners: {
    title: "Working Alongside",
    sample: true,
    items: [
      { name: "Tidewater Foundation", sample: true },
      { name: "Ridgeline University", sample: true },
      { name: "Pacific Clearwater Trust", sample: true },
      { name: "Open Hands Fund", sample: true },
      { name: "Bluefin Freight", sample: true },
      { name: "Harbor & Vine", sample: true },
    ],
  },

  contact: {
    sample: true,
    heading: "Talk to Us",
    name: "Grace Tome",
    title: "Partnerships Director",
    email: "grace@srca.org.sb",
  },

  footer: {
    mission: "Education, clean water and good work for island communities.",
    photoCredit: "Photos by Solomon Islands photographers on Unsplash and Pexels.",
    sampleNote: "People, quotes, partners and numbers on this page are sample content.",
  },

  comingSoon: {
    title: "Is on Its Way",
    fallbackPage: "This Page",
    line: "We’re still building this part of the site. Thanks for your patience.",
    backLink: "Back to Home",
    image: {
      src: "assets/img/sunset-sea.webp",
      width: 1600,
      height: 900,
      alt: "Sun setting over the sea in the Solomon Islands, with ships at anchor on the horizon",
    },
  },
};
