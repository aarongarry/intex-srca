/*
  SR&C site content: every word and number shown on the public pages.

  Why a .js file and not .json?
  The brief requires the pages to open straight from disk (file://), and browsers
  block fetch() of local .json files. A script that sets one global object works
  everywhere with no server. When SR&C has a real database, an API can return this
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
    shortName: "SR&C",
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
    { key: "contact", label: "Contact" },
  ],
  // The one highlighted (ochre) header button. It is the way into the Get Involved page,
  // so Get Involved isn't repeated as a plain link in the nav above.
  cta: { key: "get-involved", label: "Get Involved" },
  // Staff Login opens the admin site's sign-in screen (public/admin/). Relative, like every
  // other link here, so it works from both pages. After sign-in staff land on the dashboard.
  staffLogin: { label: "Staff Login", href: "admin/#/login" },

  // Hero 1 "Slow tide": full-screen photos that crossfade with a slow zoom.
  // One-line mission headline + one button, so there's no extra intro text here.
  hero: {
    headline: "Rising together, one island at a time.",
    cta: "Get Involved", // scrolls down to "How You Can Help" on this page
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

  // Real content (not sample), supplied by the team; full copy in docs/founders-bio.md.
  // Stored only for now: no page shows it yet. It's meant for the About page.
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
