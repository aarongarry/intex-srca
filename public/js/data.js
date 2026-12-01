// Public content shared by EJS and the homepage renderer.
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
        src: "assets/img/srca/stilt-village-wharf.webp",
        width: 1600,
        height: 1200,
        position: "center 58%",
        alt: "A timber wharf beside houses built over the water",
      },
      {
        src: "assets/img/hillside-coast-800.webp",
        width: 800,
        height: 1200,
        position: "center 62%",
        alt: "Homes scattered across a green hillside above a calm blue sea",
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
    intro: "Supporting families through education, basic needs and opportunities to earn a living.",
    items: [
      {
        key: "education",
        title: "Education",
        line: "Tuition, school essentials and mentoring for students.",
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
        line: "Clean water, safer homes and practical help for families.",
        linkText: "Our Water & Shelter Work",
        image: {
          src: "assets/img/srca/tank-on-block-stand-800.webp",
          width: 600,
          height: 800,
          alt: "A water tank on a concrete-block stand among banana plants",
        },
      },
      {
        key: "job-creation",
        title: "Job Creation",
        line: "Planned business pilots that help people build skills and earn a living.",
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

  // Confirmed November 2026 baseline in db/02_seed_sample.sql. The same
  // seed contains fictional field activity, so use only its real baseline rows.
  results: {
    title: "What We’ve Done So Far",
    intro: "Reported by SR&C in its November 2026 program baseline.",
    items: [
      { value: 977, label: "students supported", asOf: "2026-11-30" },
      { value: 105, label: "water, sanitation and hygiene stations completed", asOf: "2026-11-30" },
      { value: 450, label: "people with access to clean water", asOf: "2026-11-30" },
      { value: 65, label: "people who received food support", asOf: "2026-11-30" },
    ],
  },

  story: {
    heading: "Clean Water Close to Home",
    body: "SR&C installs water tanks and washing sinks and helps families improve sanitation at home. A water, sanitation and hygiene station can bring a tank, sink, shower and toilet together in one place.",
    image: {
      src: "/assets/img/srca/tank-on-block-stand-800.webp",
      width: 600,
      height: 800,
      alt: "A water tank installed on a concrete-block stand on a hillside",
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
        line: "Ask how to support education, clean water or another area of work.",
        linkText: "Ask About Giving",
        featured: true, // Donors are the main audience, so this card gets the strongest colour.
      },
      {
        key: "universities",
        icon: "book",
        title: "Universities",
        line: "Talk with SR&C about a student learning or service partnership.",
        linkText: "Partner With Us",
      },
      {
        key: "businesses",
        icon: "store",
        title: "Businesses",
        line: "Explore ways to support local livelihoods through expertise or resources.",
        linkText: "Work With Us",
      },
    ],
  },

  partners: {
    title: "Working Alongside",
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
    heading: "Contact SR&C",
    email: "solomonriseandcare@gmail.com",
    phones: [
      { label: "+677 715 0132", number: "+6777150132" },
      { label: "+677 756 6868", number: "+6777566868" },
    ],
    address: "Unit F, ACE Compound, Kukum Highway, Honiara, Solomon Islands",
    postalAddress: "PO Box 739, Honiara, Solomon Islands",
  },

  footer: {
    mission: "Education, basic needs and local livelihoods in the Solomon Islands.",
    photoCredit: "Photography from SR&C, Unsplash and Pexels.",
  },
};

siteData.pageLinks = {
  "education": "/our-work/education",
  "basic-needs": "/our-work/basic-needs",
  "job-creation": "/our-work/job-creation",
  donors: "/get-involved#donors",
  universities: "/get-involved#universities",
  businesses: "/get-involved#businesses",
};

siteData.pages = {
  about: {
    title: "About SR&C",
    intro: "Solomon Rise and Care Association works with communities in the Solomon Islands to help families build lives of dignity, faith and self-reliance.",
    image: { id: "stilt-village-wharf", alt: "A timber wharf beside houses built over the water" },
    sections: [
      {
        title: "Rising Together, Caring Forever",
        paragraphs: [
          "SR&C was founded by Corey and Janis Lindley with support from Solomon Islanders. The association’s work is guided by faith, compassion and a commitment to helping families become more self-reliant.",
          "Local Church leaders and Relief Society sisters help identify families who need support. A committee makes decisions in consultation with donors and partners.",
        ],
      },
      {
        title: siteData.founders.names,
        paragraphs: siteData.founders.paragraphs,
      },
    ],
    link: { href: "/our-work", label: "Explore Our Work" },
  },

  "our-work": {
    title: "Our Work",
    intro: "SR&C helps families keep children in school, improve water and housing, and build opportunities to earn a living.",
    image: { id: "home-repair-after", alt: "A repaired raised home with blue walls and a red veranda" },
    sections: [
      {
        id: "education", title: "Education",
        projects: ["School Fees & Essentials", "Student Mentoring"],
        paragraphs: [
          "SR&C helps students from nursery through Form 7 with school fees. For families in need, it also helps with uniforms, books and other essentials.",
          "Student mentoring supports academic and spiritual growth. Where possible, SR&C helps students access higher education and vocational training.",
        ],
      },
      {
        id: "basic-needs", title: "Basic Needs",
        projects: ["Water, Sanitation & Hygiene Stations", "Home Repairs", "Food Support"],
        paragraphs: [
          "Clean water and sanitation projects provide water tanks, washing sinks and other facilities. Housing projects repair or reinforce homes for vulnerable families, including widows, older adults and single parents.",
          "SR&C also helps families with urgent needs such as food support and relief after natural disasters.",
        ],
      },
      {
        id: "job-creation", title: "Job Creation",
        projects: ["Café & Shave Ice", "Farming & Gardens"],
        paragraphs: ["SR&C is planning small business pilots to help local workers build skills and earn income. The two pilots focus on food service and farming."],
        link: { href: "/our-businesses", label: "Explore the Business Pilots" },
      },
    ],
    link: { href: "/impact-map", label: "Explore the Impact Map" },
  },

  "impact-map": {
    title: "Impact Map",
    intro: "Explore the communities associated with SR&C’s education, housing, water, food support and business projects. Markers show approximate town locations.",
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
  },

  contact: {
    title: "Contact",
    intro: "Reach the SR&C office in Honiara for questions about our programs, reporting and partnerships.",
    partial: "contact",
  },

  "get-involved": {
    title: "Get Involved",
    intro: "Talk to SR&C about giving, university partnerships or supporting local businesses.",
    sections: [
      {
        id: "donors", title: "Donors",
        paragraphs: ["Ask how your support could help with school fees, water and sanitation, home repairs or another area of work."],
      },
      {
        id: "universities", title: "Universities",
        paragraphs: ["Tell us about your program and what your students hope to learn or contribute through a partnership."],
      },
      {
        id: "businesses", title: "Businesses",
        paragraphs: ["Share how your team might support local livelihoods through training, equipment or business expertise."],
      },
    ],
    partial: "inquiry",
  },
};

// Keep the work overview and individual pillar pages in sync.
for (const pillar of siteData.pages["our-work"].sections) {
  const href = "/our-work/" + pillar.id;
  siteData.pages[href.slice(1)] = {
    navKey: "our-work",
    title: pillar.title,
    intro: pillar.paragraphs[0],
    sections: [{
      title: "Programs and Projects",
      paragraphs: pillar.paragraphs.slice(1),
      projects: pillar.projects,
      link: pillar.link,
    }],
    link: { href: "/our-work", label: "Explore All Our Work" },
  };
  pillar.link = { href, label: "Explore " + pillar.title };
}

// Business pages use the same descriptions and statuses as the directory.
for (const business of siteData.pages["our-businesses"].sections) {
  const href = "/our-businesses/" + business.id;
  siteData.pages[href.slice(1)] = {
    navKey: "our-businesses",
    title: business.title,
    intro: business.paragraphs[0],
    sections: [{
      title: "Pilot Status",
      status: business.status,
      paragraphs: ["The pilot is in planning. Employment and operating results will become available after it launches."],
    }],
    link: { href: siteData.pageLinks.businesses, label: "Ask About Supporting This Pilot" },
  };
  business.link = { href, label: "View Pilot Profile" };
}

// These are town centers from the project seed. Group projects by town so the
// map never presents placeholder coordinates as exact households or work sites.
siteData.impactLocations = [
  { name: "Honiara", center: [-9.4319, 159.9556], projects: ["School Fees & Essentials", "Food Support", "Café & Shave Ice (planned; site pending)"] },
  { name: "Tenaru", center: [-9.425, 160.05], projects: ["Water, Sanitation & Hygiene Stations", "Farming & Gardens (planned)"] },
  { name: "Auki", center: [-8.7676, 160.7034], projects: ["Student Mentoring", "Home Repairs"] },
];

siteData.notFound = {
  title: "Page Not Found",
  intro: "We couldn’t find that page.",
  link: { href: "/", label: "Back to Home" },
};

if (typeof module === "object" && module.exports) module.exports = siteData;
if (typeof window !== "undefined") window.SRCA_DATA = siteData;
