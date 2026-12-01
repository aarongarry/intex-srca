// MOCK DATA: replace with DB queries
/*
  Every record shown in the admin site and the field app comes from this one object.
  Why one file: when SR&C has a real database, each top-level key below maps to one
  table or API endpoint, so it can be swapped out without touching the screens.

  Rules for this sample data (from the build brief):
  - All people, organisations, emails and numbers are invented. Emails use the
    reserved `.example` domain and phones use 555 numbers so none can reach anyone.
  - Places are real Solomon Islands towns/provinces; money is Solomon Islands dollars (SBD).
  - No photos of people: photo records only hold a description, and the apps draw a
    neutral placeholder tile for each one.
  - Dates sit in Oct–Nov 2026. The demo's "today" is fixed so overdue counts and
    "as of" labels look the same every time the prototype is shown.
*/
window.SRCA_MOCK = {
  meta: {
    sample: true,
    today: "2026-11-27",          // Friday. Overdue maths and "this week" use this date.
    now: "2026-11-27T10:15:00",
  },

  pillars: [
    { key: "education", label: "Education" },
    { key: "basic-needs", label: "Basic needs" },
    { key: "job-creation", label: "Job creation" },
  ],

  places: {
    honiara: { town: "Honiara", province: "Guadalcanal", lat: -9.4333, lng: 159.9500 },
    auki: { town: "Auki", province: "Malaita", lat: -8.7676, lng: 160.7034 },
    gizo: { town: "Gizo", province: "Western", lat: -8.1030, lng: 156.8419 },
    kirakira: { town: "Kirakira", province: "Makira-Ulawa", lat: -10.4544, lng: 161.9205 },
    tulagi: { town: "Tulagi", province: "Central", lat: -9.1000, lng: 160.1500 },
    buala: { town: "Buala", province: "Isabel", lat: -8.1450, lng: 159.5920 },
    lata: { town: "Lata", province: "Temotu", lat: -10.7380, lng: 165.8567 },
  },

  /* ---------- People ---------- */

  // Admin-site accounts. Roles: admin (everything), editor (edit + publish), viewer (read-only).
  users: [
    { id: "U-01", name: "Grace Tome", title: "Partnerships Director", role: "admin", location: "Salt Lake City, US", email: "grace@srca.example", mfa: true, lastLogin: "2026-11-27T08:02:00" },
    { id: "U-02", name: "Daniel Ward", title: "Operations Manager", role: "admin", location: "Provo, US", email: "daniel@srca.example", mfa: true, lastLogin: "2026-11-26T16:20:00" },
    { id: "U-03", name: "Samuel Rove", title: "Programs Manager", role: "editor", location: "Honiara", email: "samuel@srca.example", mfa: true, lastLogin: "2026-11-27T07:48:00" },
    { id: "U-04", name: "Hannah Pita", title: "Communications Officer", role: "editor", location: "Honiara", email: "hannah@srca.example", mfa: true, lastLogin: "2026-11-27T09:30:00" },
    { id: "U-05", name: "Eliza Mendoza", title: "Board Treasurer", role: "viewer", location: "Phoenix, US", email: "eliza@srca.example", mfa: false, lastLogin: "2026-11-19T19:05:00" },
    { id: "U-06", name: "Robert Kimura", title: "Board Member", role: "viewer", location: "Honolulu, US", email: "robert@srca.example", mfa: true, lastLogin: "2026-10-02T12:40:00" },
  ],
  currentUserId: "U-01", // who is "logged in" to the admin prototype

  // Field-app accounts (staff who record entries in the Solomon Islands).
  fieldStaff: [
    { id: "F-01", name: "Joseph Kilua", area: "Malaita & Makira", base: "auki" },
    { id: "F-02", name: "Ana Bosamata", area: "Western Province", base: "gizo" },
    { id: "F-03", name: "Peter Lauina", area: "Guadalcanal & Central", base: "honiara" },
    { id: "F-04", name: "Ruth Sale", area: "Temotu & Isabel", base: "lata" },
  ],
  currentFieldStaffId: "F-01", // who is "signed in" to the field app

  /* ---------- Work on the ground ---------- */

  projects: [
    { id: "P-01", name: "Auki Community School Library", pillar: "education", place: "auki", started: "2025-09-01", status: "Active" },
    { id: "P-02", name: "Kirakira Literacy Evenings", pillar: "education", place: "kirakira", started: "2026-02-10", status: "Active" },
    { id: "P-03", name: "Lata Rainwater Tanks", pillar: "basic-needs", place: "lata", started: "2026-03-15", status: "Active" },
    { id: "P-04", name: "Buala Spring Protection", pillar: "basic-needs", place: "buala", started: "2026-05-04", status: "Active" },
    { id: "P-05", name: "Tulagi Shelter Repairs", pillar: "basic-needs", place: "tulagi", started: "2026-07-20", status: "Active" },
    { id: "P-06", name: "Gizo Skills Workshop", pillar: "job-creation", place: "gizo", started: "2025-11-03", status: "Active" },
    { id: "P-07", name: "Honiara Youth Apprenticeships", pillar: "job-creation", place: "honiara", started: "2026-01-12", status: "Planning" },
  ],

  // Small businesses SR&C starts and runs, so staff learn to hold a job before running their own.
  // revenue = monthly revenue in SBD, June → November 2026 (November is month-to-date).
  businesses: [
    {
      id: "B-01", name: "Gizo Bakery", place: "gizo", pillar: "job-creation", started: "2025-11-15",
      what: "Bread, buns and coconut scones for Gizo market and two schools.",
      employees: 9, revenue: [18400, 21200, 23900, 25100, 27800, 24300],
      selfSustaining: { pct: 72, milestone: "Covers wages and ingredients", next: "Covers equipment repairs" },
    },
    {
      id: "B-02", name: "Auki Water Kiosk", place: "auki", pillar: "job-creation", started: "2026-03-02",
      what: "Sells filtered drinking water by the jerrycan near Auki wharf.",
      employees: 4, revenue: [5100, 5600, 5900, 6200, 6450, 5800],
      selfSustaining: { pct: 48, milestone: "Covers wages", next: "Covers filter replacements" },
    },
    {
      id: "B-03", name: "Honiara Print & Copy", place: "honiara", pillar: "job-creation", started: "2026-01-20",
      what: "Printing, photocopying and laminating for schools and small offices.",
      employees: 6, revenue: [12800, 13500, 15200, 14900, 16400, 13100],
      selfSustaining: { pct: 61, milestone: "Covers wages and paper", next: "Covers printer lease" },
    },
    {
      id: "B-04", name: "Kirakira Solar Charging Stall", place: "kirakira", pillar: "job-creation", started: "2026-06-08",
      what: "Phone and lamp charging from rooftop solar panels.",
      employees: 3, revenue: [1900, 2600, 3100, 3300, 3650, 3200],
      selfSustaining: { pct: 34, milestone: "Covers one wage", next: "Covers all wages" },
    },
    {
      id: "B-05", name: "Lata Sewing Co-op", place: "lata", pillar: "job-creation", started: "2026-04-14",
      what: "School uniforms and repairs made to order.",
      employees: 5, revenue: [4200, 4800, 7900, 5100, 5600, 6900],
      selfSustaining: { pct: 41, milestone: "Covers fabric costs", next: "Covers wages" },
    },
  ],

  /* ---------- CRM: everyone who submitted the inquiry form, plus partners and donors ----------
     kind:   inquiry | partner | donor      status: new | contacted | in-conversation | partner-donor | closed
     lastResponse = when SR&C last replied (null = never). Overdue = no reply after 5 business days. */
  crm: [
    {
      id: "CR-1001", name: "Megan Hartley", org: "Lakeview Community Church", role: "Missions Coordinator",
      email: "megan.hartley@lakeview.example", phone: "+1 801 555 0142", country: "United States", state: "Utah",
      kind: "donor", type: "Donor", pillars: ["basic-needs"], status: "partner-donor", owner: "U-02",
      received: "2026-09-14", lastResponse: "2026-11-20", newsletter: true, consent: { given: true, date: "2026-09-14" },
      source: "Get Involved › Donors", aiValue: "High",
      message: "Our congregation raises money every Christmas for one water project. We'd love to fund a rainwater tank build in 2027 and hear how the families are doing.",
      answers: { supportType: "Annual gift", givingRange: "$10,000–$25,000" },
      ai: { type: "Donor", pillar: "basic-needs", value: "High", valueNote: "$10k–25k a year", spam: false, owner: "U-02" },
      notes: [], contacts: [], matches: [],
    },
    {
      id: "CR-1002", name: "Alan Okafor", org: "Ridgeline University", role: "Professor of Civil Engineering",
      email: "a.okafor@ridgeline.example", phone: "+1 303 555 0187", country: "United States", state: "Colorado",
      kind: "inquiry", type: "University", pillars: ["basic-needs"], status: "in-conversation", owner: "U-03",
      received: "2026-11-02", lastResponse: "2026-11-18", newsletter: false, consent: { given: true, date: "2026-11-02" },
      source: "Get Involved › Universities", aiValue: "Medium",
      message: "My senior design students could take on the spring-protection problem in Buala next semester.",
      answers: { supportType: "Student project", university: "Ridgeline University", program: "Civil Engineering Senior Design" },
      ai: { type: "University", pillar: "basic-needs", value: "Medium", valueNote: "In-kind design work", spam: false, owner: "U-03" },
      notes: [], contacts: [], matches: [],
    },
    {
      id: "CR-1003", name: "Priya Raman", org: "Bluefin Freight", role: "Corporate Responsibility Lead",
      email: "priya.raman@bluefin.example", phone: "+1 415 555 0119", country: "United States", state: "California",
      kind: "inquiry", type: "Partner", pillars: ["job-creation"], status: "contacted", owner: "U-02",
      received: "2026-11-12", lastResponse: "2026-11-13", newsletter: true, consent: { given: true, date: "2026-11-12" },
      source: "Get Involved › Businesses", aiValue: "High",
      message: "We ship to Honiara monthly and could carry equipment for your businesses at no cost.",
      answers: { supportType: "In-kind shipping", givingRange: "In-kind" },
      ai: { type: "Partner", pillar: "job-creation", value: "High", valueNote: "Free freight, ~$8k a year", spam: false, owner: "U-02" },
      notes: [], contacts: [], matches: [],
    },
    {
      id: "CR-1004", name: "Tom Ashby", org: "", role: "",
      email: "tom.ashby@mail.example", phone: "", country: "United States", state: "Idaho",
      kind: "inquiry", type: "Donor", pillars: ["education"], status: "new", owner: "U-04",
      received: "2026-11-16", lastResponse: null, newsletter: true, consent: { given: true, date: "2026-11-16" },
      source: "Donate", aiValue: "Low",
      message: "I'd like to give monthly to the school library. Is there a way to set that up?",
      answers: { supportType: "Monthly gift", givingRange: "Under $1,000" },
      ai: { type: "Donor", pillar: "education", value: "Low", valueNote: "~$25 a month", spam: false, owner: "U-04" },
      notes: [], contacts: [], matches: [],
    },
    {
      id: "CR-1005", name: "Rebecca Lund", org: "Tidewater Foundation", role: "Program Officer",
      email: "rlund@tidewater.example", phone: "+1 206 555 0163", country: "United States", state: "Washington",
      kind: "partner", type: "Partner", pillars: ["basic-needs", "education"], status: "in-conversation", owner: "U-01",
      received: "2026-10-20", lastResponse: "2026-11-24", newsletter: true, consent: { given: true, date: "2026-10-20" },
      source: "Accountability", aiValue: "High",
      message: "Our board funds clean-water work in the Pacific. Could you share last year's audited accounts and your monitoring approach?",
      answers: { supportType: "Grant", givingRange: "$25,000+" },
      ai: { type: "Partner", pillar: "basic-needs", value: "High", valueNote: "Grant, $50k over 2 years", spam: false, owner: "U-01" },
      notes: [
        { by: "U-01", at: "2026-10-22T09:10:00", text: "Intro call booked for Oct 28. They want monitoring data, not just stories." },
        { by: "U-02", at: "2026-10-29T15:40:00", text: "Sent audited accounts and the field-entry review process." },
        { by: "U-01", at: "2026-11-24T11:05:00", text: "Rebecca asked for a site-visit plan for Lata in March. Drafting now." },
      ],
      contacts: [{ name: "Owen Park", role: "Grants Manager", email: "opark@tidewater.example" }],
      matches: [],
    },
    {
      id: "CR-1006", name: "Marcus Bell", org: "Harbor & Vine", role: "Owner",
      email: "marcus@harborvine.example", phone: "+1 503 555 0108", country: "United States", state: "Oregon",
      kind: "inquiry", type: "Partner", pillars: ["job-creation"], status: "new", owner: "U-02",
      received: "2026-11-18", lastResponse: null, newsletter: false, consent: { given: true, date: "2026-11-18" },
      source: "Our Businesses", aiValue: "Medium",
      message: "Our café would like to sell coconut scones from the Gizo Bakery if shipping works out.",
      answers: { supportType: "Buying from SR&C businesses", givingRange: "Not sure yet" },
      ai: { type: "Partner", pillar: "job-creation", value: "Medium", valueNote: "Wholesale orders", spam: false, owner: "U-02" },
      notes: [], contacts: [], matches: [],
    },
    {
      id: "CR-1007", name: "Sofia Delgado", org: "Westbridge University", role: "Program Lead, Global Health",
      email: "sdelgado@westbridge.example", phone: "+1 801 555 0175", country: "United States", state: "Utah",
      kind: "inquiry", type: "University", pillars: ["education", "basic-needs"], status: "new", owner: "U-03",
      received: "2026-11-19", lastResponse: null, newsletter: true, consent: { given: true, date: "2026-11-19" },
      source: "Get Involved › Universities", aiValue: "High",
      message: "We run a semester-long global health practicum and are looking for a long-term partner. Our students could help design hand-washing stations for schools and measure their use.",
      answers: { supportType: "Student project", university: "Westbridge University", program: "Global Health Practicum (12 students)" },
      ai: { type: "University", pillar: "education", value: "High", valueNote: "Long-term practicum partner", spam: false, owner: "U-03" },
      notes: [{ by: "U-03", at: "2026-11-20T08:30:00", text: "Looks like a strong fit for the Kirakira problem. Need to check semester dates." }],
      contacts: [{ name: "Kyle Tran", role: "Practicum Coordinator", email: "ktran@westbridge.example" }],
      // Same email address submitted the form before: shown as a repeat-submitter notice.
      matches: [
        { id: "CR-0961", date: "2026-06-03", type: "General", summary: "Asked about volunteer trips" },
        { id: "CR-0984", date: "2026-08-21", type: "University", summary: "Asked for an information sheet" },
      ],
    },
    {
      id: "CR-1008", name: "Kenji Watanabe", org: "Open Hands Fund", role: "Executive Director",
      email: "kenji@openhands.example", phone: "+1 808 555 0131", country: "United States", state: "Hawaii",
      kind: "inquiry", type: "Donor", pillars: ["education"], status: "contacted", owner: "U-01",
      received: "2026-11-23", lastResponse: "2026-11-24", newsletter: true, consent: { given: true, date: "2026-11-23" },
      source: "Get Involved › Donors", aiValue: "High",
      message: "We give small grants for children's literacy and would like to learn about Kirakira.",
      answers: { supportType: "Grant", givingRange: "$5,000–$10,000" },
      ai: { type: "Donor", pillar: "education", value: "High", valueNote: "$5k–10k grant", spam: false, owner: "U-01" },
      notes: [], contacts: [], matches: [],
    },
    {
      id: "CR-1009", name: "Laura Pierce", org: "", role: "",
      email: "laura.pierce@mail.example", phone: "", country: "United States", state: "Texas",
      kind: "inquiry", type: "Volunteer", pillars: ["education"], status: "closed", owner: "U-04",
      received: "2026-10-05", lastResponse: "2026-10-07", newsletter: true, consent: { given: true, date: "2026-10-05" },
      source: "Get Involved", aiValue: "Low",
      message: "I'm a retired teacher and could help remotely with lesson plans.",
      answers: { supportType: "Volunteering" },
      ai: { type: "Volunteer", pillar: "education", value: "Low", valueNote: "Remote volunteer", spam: false, owner: "U-04" },
      notes: [], contacts: [], matches: [],
    },
    {
      id: "CR-1010", name: "Jack W.", org: "FastRank SEO", role: "",
      email: "deals@fastrank.example", phone: "", country: "Unknown", state: "",
      kind: "inquiry", type: "General", pillars: [], status: "new", owner: null, spam: true,
      received: "2026-11-25", lastResponse: null, newsletter: false, consent: { given: false, date: null },
      source: "Contact", aiValue: "Low",
      message: "Get your website to #1 on Google in 7 days!! Reply for our special offer.",
      answers: { supportType: "Other" },
      ai: { type: "General", pillar: null, value: "Low", valueNote: "—", spam: true, owner: null },
      notes: [], contacts: [], matches: [],
    },
    {
      id: "CR-1011", name: "Prize Desk", org: "", role: "",
      email: "winner@prize-desk.example", phone: "", country: "Unknown", state: "",
      kind: "inquiry", type: "General", pillars: [], status: "new", owner: null, spam: true,
      received: "2026-11-26", lastResponse: null, newsletter: false, consent: { given: false, date: null },
      source: "Contact", aiValue: "Low",
      message: "Congratulations, your organisation has been selected for a cash reward. Click to claim.",
      answers: { supportType: "Other" },
      ai: { type: "General", pillar: null, value: "Low", valueNote: "—", spam: true, owner: null },
      notes: [], contacts: [], matches: [],
    },
    {
      id: "CR-1012", name: "David Mensah", org: "Pacific Clearwater Trust", role: "Grants Manager",
      email: "dmensah@pct.example", phone: "+1 808 555 0150", country: "United States", state: "Hawaii",
      kind: "partner", type: "Partner", pillars: ["basic-needs"], status: "partner-donor", owner: "U-01",
      received: "2026-08-11", lastResponse: "2026-11-10", newsletter: true, consent: { given: true, date: "2026-08-11" },
      source: "Accountability", aiValue: "High",
      message: "Following up on our call: we'd like to co-fund spring protection in Isabel Province.",
      answers: { supportType: "Grant", givingRange: "$25,000+" },
      ai: { type: "Partner", pillar: "basic-needs", value: "High", valueNote: "Co-funding, $30k", spam: false, owner: "U-01" },
      notes: [], contacts: [], matches: [],
    },
    {
      id: "CR-1013", name: "Emily Tran", org: "", role: "",
      email: "emily.tran@mail.example", phone: "", country: "United States", state: "Arizona",
      kind: "inquiry", type: "Donor", pillars: ["basic-needs"], status: "new", owner: null,
      received: "2026-11-25", lastResponse: null, newsletter: true, consent: { given: true, date: "2026-11-25" },
      source: "Donate", aiValue: "Low",
      message: "Can I give in memory of my grandmother and have it go to clean water?",
      answers: { supportType: "One-time gift", givingRange: "Under $1,000" },
      ai: { type: "Donor", pillar: "basic-needs", value: "Low", valueNote: "One-time gift", spam: false, owner: "U-04" },
      notes: [], contacts: [], matches: [],
    },
    {
      id: "CR-1014", name: "Nathan Brooks", org: "Cedar Valley Service Club", role: "Projects Chair",
      email: "nbrooks@cedarvalley.example", phone: "+1 775 555 0124", country: "United States", state: "Nevada",
      kind: "inquiry", type: "Partner", pillars: ["education"], status: "contacted", owner: "U-02",
      received: "2026-11-09", lastResponse: "2026-11-11", newsletter: false, consent: { given: true, date: "2026-11-09" },
      source: "Get Involved", aiValue: "Medium",
      message: "Our club could collect and ship 400 children's books for the Auki library.",
      answers: { supportType: "In-kind donation", givingRange: "In-kind" },
      ai: { type: "Partner", pillar: "education", value: "Medium", valueNote: "Books, in-kind", spam: false, owner: "U-02" },
      notes: [], contacts: [], matches: [],
    },
    {
      id: "CR-1015", name: "Olivia Hart", org: "Northgate University", role: "President, Engineers for Good",
      email: "ohart@northgate.example", phone: "", country: "United States", state: "Oregon",
      kind: "inquiry", type: "University", pillars: ["job-creation"], status: "new", owner: null,
      received: "2026-11-24", lastResponse: null, newsletter: true, consent: { given: true, date: "2026-11-24" },
      source: "Get Involved › Universities", aiValue: "Medium",
      message: "Our student club wants to help the solar charging stall scale up.",
      answers: { supportType: "Student project", university: "Northgate University", program: "Engineers for Good (student club)" },
      ai: { type: "University", pillar: "job-creation", value: "Medium", valueNote: "Student club project", spam: false, owner: "U-03" },
      notes: [], contacts: [], matches: [],
    },
    {
      id: "CR-1016", name: "Michael Rhee", org: "", role: "",
      email: "mrhee@mail.example", phone: "+1 212 555 0196", country: "United States", state: "New York",
      kind: "inquiry", type: "Donor", pillars: ["job-creation"], status: "new", owner: "U-02",
      received: "2026-11-13", lastResponse: null, newsletter: false, consent: { given: true, date: "2026-11-13" },
      source: "Our Businesses", aiValue: "Medium",
      message: "I'd like to fund a new small business. What would it cost to start one?",
      answers: { supportType: "One-time gift", givingRange: "$5,000–$10,000" },
      ai: { type: "Donor", pillar: "job-creation", value: "Medium", valueNote: "$5k–10k gift", spam: false, owner: "U-02" },
      notes: [], contacts: [], matches: [],
    },
  ],

  /* ---------- Field entries (recorded in the field app, reviewed in the admin site) ----------
     type:      project-visit | people-served | business-metrics | story
     status:    pending | approved | rejected | conflict          (what the admin site sees)
     syncState: saved | uploading | synced | approved | rejected | conflict   (what the field app shows)
     Photos are descriptions only; the apps draw a placeholder tile for each. */
  fieldEntries: [
    {
      id: "FE-1038", type: "people-served", projectId: "P-03", pillar: "basic-needs", recordedBy: "F-04", date: "2026-11-03",
      place: "lata", gps: { lat: -10.7392, lng: 165.8551, accuracy: 6 }, metrics: { peopleServed: 46 },
      photos: [{ kind: "tank", alt: "Placeholder: new rainwater tank beside a school building in Lata", before: 2.8, after: 0.17 }],
      consent: [], note: "Second tank connected. Families from both hamlets now collect here.",
      status: "approved", syncState: "approved", review: { by: "U-03", at: "2026-11-06T09:15:00" },
    },
    {
      id: "FE-1039", type: "business-metrics", businessId: "B-01", pillar: "job-creation", recordedBy: "F-02", date: "2026-11-05",
      place: "gizo", gps: { lat: -8.1024, lng: 156.8431, accuracy: 9 }, metrics: { employees: 9, hours: 312, revenue: 27800 },
      photos: [{ kind: "bakery", alt: "Placeholder: trays of bread cooling on racks", before: 3.4, after: 0.18 }],
      consent: [], note: "October was the best month yet. School orders doubled.",
      status: "approved", syncState: "approved", review: { by: "U-03", at: "2026-11-09T10:20:00" },
    },
    {
      id: "FE-1040", type: "business-metrics", businessId: "B-02", pillar: "job-creation", recordedBy: "F-01", date: "2026-11-10",
      place: "auki", gps: { lat: -8.7681, lng: 160.7029, accuracy: 11 }, metrics: { employees: 4, hours: 160, revenue: 12400 },
      photos: [], consent: [], note: "Monthly figures for the kiosk.",
      status: "rejected", syncState: "rejected",
      review: { by: "U-03", at: "2026-11-12T08:30:00", reason: "Revenue looks like two months added together (Sept + Oct). Please re-enter October only." },
    },
    {
      id: "FE-1041", type: "people-served", projectId: "P-01", pillar: "education", recordedBy: "F-01", date: "2026-11-13",
      place: "auki", gps: { lat: -8.7702, lng: 160.7011, accuracy: 7 }, metrics: { peopleServed: 38 },
      photos: [{ kind: "books", alt: "Placeholder: library shelves with new reading books", before: 2.6, after: 0.15 }],
      consent: [], note: "Saturday reading club: 31 children and 7 parents.",
      status: "approved", syncState: "approved", review: { by: "U-04", at: "2026-11-16T13:40:00" },
    },
    {
      id: "FE-1042", type: "people-served", projectId: "P-04", pillar: "basic-needs", recordedBy: "F-04", date: "2026-11-17",
      place: "buala", gps: { lat: -8.1461, lng: 159.5934, accuracy: 8 }, metrics: { peopleServed: 58 },
      photos: [{ kind: "spring", alt: "Placeholder: protected spring box with a concrete apron", before: 3.0, after: 0.16 }],
      consent: [], note: "Spring box finished. Water ran clear after the first heavy rain.",
      status: "approved", syncState: "approved", review: { by: "U-03", at: "2026-11-20T10:12:00" },
    },
    {
      id: "FE-1043", type: "project-visit", projectId: "P-06", pillar: "job-creation", recordedBy: "F-02", date: "2026-11-20",
      place: "gizo", gps: { lat: -8.1018, lng: 156.8402, accuracy: 8 }, metrics: { peopleServed: 12 },
      photos: [
        { kind: "workshop", alt: "Placeholder: sewing machines set up on workshop benches", before: 3.1, after: 0.16 },
        { kind: "workshop", alt: "Placeholder: trainees' finished bags on a table", before: 2.9, after: 0.15 },
        { kind: "workshop", alt: "Placeholder: workshop building from outside", before: 2.4, after: 0.13 },
      ],
      consent: [
        { name: "Lucy Tanito", given: true, child: false },
        { name: "Martha Ziru", given: true, child: false },
      ],
      note: "Week 3 of the sewing course. All 12 trainees attended. Two are ready for the co-op trial.",
      status: "pending", syncState: "synced",
    },
    {
      id: "FE-1044", type: "story", businessId: "B-01", pillar: "job-creation", recordedBy: "F-02", date: "2026-11-23",
      place: "gizo", gps: { lat: -8.1026, lng: 156.8428, accuracy: 10 }, metrics: {},
      photos: [{ kind: "bakery", alt: "Placeholder: bakery counter with the morning's loaves", before: 3.3, after: 0.17 }],
      consent: [{ name: "Mary Kakai", given: true, child: false }],
      note: "Mary started as a trainee in January and now leads the morning shift. She wants to open her own market stall next year.",
      status: "pending", syncState: "synced",
    },
    {
      id: "FE-1045", type: "people-served", projectId: "P-01", pillar: "education", recordedBy: "F-01", date: "2026-11-24",
      place: "auki", gps: { lat: -8.7699, lng: 160.7015, accuracy: 8 }, metrics: { peopleServed: 44 },
      photos: [{ kind: "books", alt: "Placeholder: reading corner with floor mats and picture books", before: 2.7, after: 0.15 }],
      consent: [
        { name: "Esther Fiu", given: true, child: false },
        { name: "Ben Fiu", given: true, child: true, guardian: "Esther Fiu", guardianConsent: true },
      ],
      note: "Holiday reading week, day 1. More parents stayed to read with their children.",
      status: "pending", syncState: "synced",
    },
    {
      id: "FE-1046", type: "people-served", projectId: "P-01", pillar: "education", recordedBy: "F-01", date: "2026-11-27",
      place: "auki", gps: { lat: -8.7700, lng: 160.7013, accuracy: 8 }, metrics: { peopleServed: 51 },
      photos: [], consent: [], note: "Holiday reading week, day 4.",
      status: null, syncState: "saved", // still only on Joseph's phone: the admin site can't see it yet
    },
    {
      id: "FE-1047", type: "business-metrics", businessId: "B-02", pillar: "job-creation", recordedBy: "F-01", date: "2026-11-20",
      place: "auki", gps: { lat: -8.7681, lng: 160.7029, accuracy: 11 }, metrics: { employees: 4, hours: 168, revenue: 6450 },
      photos: [], consent: [], note: "October only, re-entered after review.",
      status: "conflict", syncState: "conflict",
      // Two versions: Joseph edited on his phone offline; Samuel corrected the same entry in the admin site.
      versions: {
        mine: { by: "F-01", at: "2026-11-25T16:40:00", metrics: { employees: 4, hours: 168, revenue: 6450 }, note: "October only, re-entered after review." },
        theirs: { by: "U-03", at: "2026-11-24T09:05:00", metrics: { employees: 4, hours: 172, revenue: 6540 }, note: "October only. Hours include the Saturday market." },
      },
    },
    {
      id: "FE-1048", type: "project-visit", projectId: "P-01", pillar: "education", recordedBy: "F-01", date: "2026-11-26",
      place: "auki", gps: { lat: -8.7703, lng: 160.7009, accuracy: 9 }, metrics: { peopleServed: 0 },
      photos: [
        { kind: "school", alt: "Placeholder: new bookshelves along the library wall", before: 3.1, after: 0.16 },
        { kind: "school", alt: "Placeholder: library roof after the gutter repair", before: 2.9, after: 0.15 },
        { kind: "school", alt: "Placeholder: rainwater tank beside the library", before: 3.2, after: 0.17 },
      ],
      consent: [], note: "Checked the shelves and the gutter repair before the holiday week.",
      status: null, syncState: "uploading", upload: { done: 2, total: 3 },
    },
  ],

  /* ---------- Results ----------
     People served comes only from APPROVED field entries. The public site publishes it monthly,
     so the dashboard shows the published figure plus what has been approved since. */
  results: {
    peopleServed: { published: 2480, asOf: "2026-10-31", approvedSince: 142 },
    // New people served per month from approved entries. November is month-to-date.
    peopleServedByMonth: [
      { month: "2026-06", value: 214 },
      { month: "2026-07", value: 263 },
      { month: "2026-08", value: 298 },
      { month: "2026-09", value: 341 },
      { month: "2026-10", value: 389 },
      { month: "2026-11", value: 142, partial: true },
    ],
  },

  /* ---------- Audit log (newest first) ---------- */
  auditLog: [
    { id: "A-115", at: "2026-11-27T09:41:00", by: "U-04", action: "Edited", item: "Home page (draft)", link: "content/home" },
    { id: "A-114", at: "2026-11-27T08:10:00", by: "U-01", action: "Exported CSV", item: "CRM: Donors (12 rows)", link: "crm" },
    { id: "A-113", at: "2026-11-26T16:22:00", by: "U-02", action: "Changed role", item: "Eliza Mendoza: Editor → Viewer", link: "users" },
    { id: "A-112", at: "2026-11-26T14:05:00", by: "U-04", action: "Withdrew photo", item: "ST-06 Kirakira reading group", link: "stories" },
    { id: "A-111", at: "2026-11-25T11:30:00", by: "U-03", action: "Published", item: "Our Work: Basic Needs", link: "content" },
    { id: "A-110", at: "2026-11-24T15:48:00", by: "U-01", action: "Edited", item: "CR-1005 Rebecca Lund (status → In conversation)", link: "crm/CR-1005" },
    { id: "A-109", at: "2026-11-20T10:12:00", by: "U-03", action: "Approved entry", item: "FE-1042 Buala Spring Protection", link: "field-review/FE-1042" },
    { id: "A-108", at: "2026-11-18T09:05:00", by: "U-04", action: "Published", item: "Accountability", link: "content" },
    { id: "A-107", at: "2026-11-16T13:40:00", by: "U-04", action: "Approved entry", item: "FE-1041 Auki Community School Library", link: "field-review/FE-1041" },
    { id: "A-106", at: "2026-11-12T08:30:00", by: "U-03", action: "Rejected entry", item: "FE-1040 Auki Water Kiosk", link: "field-review/FE-1040" },
    { id: "A-105", at: "2026-11-10T17:02:00", by: "U-02", action: "Exported CSV", item: "Field entries, October (34 rows)", link: "field-review" },
    { id: "A-104", at: "2026-11-09T10:20:00", by: "U-03", action: "Approved entry", item: "FE-1039 Gizo Bakery", link: "field-review/FE-1039" },
    { id: "A-103", at: "2026-11-06T09:15:00", by: "U-03", action: "Approved entry", item: "FE-1038 Lata Rainwater Tanks", link: "field-review/FE-1038" },
    { id: "A-102", at: "2026-11-03T14:00:00", by: "U-01", action: "Changed role", item: "Hannah Pita: Viewer → Editor", link: "users" },
    { id: "A-101", at: "2026-11-02T11:45:00", by: "U-02", action: "Published", item: "Home page", link: "content" },
  ],

  /* ---------- AI drafts (sample output) ----------
     What the AI service would return for an inquiry. Two versions so "Regenerate" has
     something to switch to. Nothing is ever sent without a staff member approving it. */
  aiDrafts: {
    "CR-1007": [
      "Hi Sofia,\n\nThank you for thinking of SR&C for Westbridge's Global Health Practicum, and I'm sorry for the slow reply.\n\nHand-washing stations for schools fits one of our open problems: measuring hand-washing at Kirakira schools (Makira-Ulawa Province). A team of 12 could design the stations and run the follow-up checks with our field officer there.\n\nCould we set up a 30-minute call next week? It would help to know your semester dates and whether students can travel or would work remotely.\n\nWarm regards,\nSamuel Rove\nPrograms Manager, SR&C",
      "Hi Sofia,\n\nThanks so much for your message, and apologies that it took us a while to reply.\n\nWe'd love to explore a long-term practicum partnership. The best match right now is our Kirakira schools problem: designing hand-washing stations and checking how often they're used.\n\nI've attached our university project brief. If it looks like a fit, could you send two or three times that suit you for a short call?\n\nBest wishes,\nSamuel Rove\nPrograms Manager, SR&C",
    ],
  },

  /* ---------- Content: pages of the public site ----------
     status: published | draft (never published) | changes (published, with unpublished edits) */
  pages: [
    { key: "home", title: "Home", status: "changes", editedBy: "U-04", editedAt: "2026-11-27T09:41:00", publishedAt: "2026-11-02T11:45:00" },
    { key: "about", title: "About", status: "draft", editedBy: "U-04", editedAt: "2026-11-19T14:20:00", publishedAt: null },
    { key: "our-work-education", title: "Our Work: Education", status: "published", editedBy: "U-03", editedAt: "2026-11-12T10:00:00", publishedAt: "2026-11-12T10:05:00" },
    { key: "our-work-basic-needs", title: "Our Work: Basic Needs", status: "published", editedBy: "U-03", editedAt: "2026-11-25T11:28:00", publishedAt: "2026-11-25T11:30:00" },
    { key: "our-work-job-creation", title: "Our Work: Job Creation", status: "changes", editedBy: "U-03", editedAt: "2026-11-26T08:15:00", publishedAt: "2026-10-30T09:00:00" },
    { key: "our-businesses", title: "Our Businesses", status: "draft", editedBy: "U-02", editedAt: "2026-11-21T16:45:00", publishedAt: null },
    { key: "accountability", title: "Accountability", status: "published", editedBy: "U-04", editedAt: "2026-11-18T09:00:00", publishedAt: "2026-11-18T09:05:00" },
    { key: "get-involved", title: "Get Involved", status: "published", editedBy: "U-02", editedAt: "2026-11-05T13:10:00", publishedAt: "2026-11-05T13:12:00" },
    { key: "contact", title: "Contact", status: "draft", editedBy: "U-01", editedAt: "2026-11-10T10:30:00", publishedAt: null },
  ],
  // Version history per page (newest first). Only the home page has a long history in the sample.
  pageVersions: {
    home: [
      { v: 12, by: "U-04", at: "2026-11-27T09:41:00", note: "Testing a shorter hero headline", state: "draft" },
      { v: 11, by: "U-02", at: "2026-11-02T11:45:00", note: "Photo slideshow hero; Title Case labels", state: "live" },
      { v: 10, by: "U-01", at: "2026-10-28T16:10:00", note: "Results updated to September 30", state: "old" },
      { v: 9, by: "U-04", at: "2026-10-14T10:02:00", note: "New featured story (Mary, Gizo Bakery)", state: "old" },
      { v: 8, by: "U-02", at: "2026-10-01T08:30:00", note: "First version of the home page", state: "old" },
    ],
  },

  /* ---------- Stories & photos: the consent library ----------
     consent: recorded | guardian | missing | withdrawn | none  (none = no people shown)
     A photo with missing or withdrawn consent can never be published. */
  stories: [
    {
      id: "ST-01", title: "Mary leads the morning shift", entryId: "FE-1044", place: "gizo", kind: "bakery",
      alt: "Placeholder: bakery counter with the morning's loaves", consent: "recorded", usedOn: "Home page: featured story",
      size: { before: 3.3, after: 0.17 },
      people: [{ name: "Mary Kakai", relationship: "Herself (adult)", date: "2026-11-23", recordedBy: "F-02" }],
    },
    {
      id: "ST-02", title: "Sewing course, week 3", entryId: "FE-1043", place: "gizo", kind: "workshop",
      alt: "Placeholder: trainees' finished bags on a table", consent: "recorded", usedOn: null,
      size: { before: 2.9, after: 0.15 },
      people: [
        { name: "Lucy Tanito", relationship: "Herself (adult)", date: "2026-11-20", recordedBy: "F-02" },
        { name: "Martha Ziru", relationship: "Herself (adult)", date: "2026-11-20", recordedBy: "F-02" },
      ],
    },
    {
      id: "ST-03", title: "Holiday reading week", entryId: "FE-1045", place: "auki", kind: "books",
      alt: "Placeholder: reading corner with floor mats and picture books", consent: "guardian", usedOn: null,
      size: { before: 2.7, after: 0.15 },
      people: [
        { name: "Esther Fiu", relationship: "Herself (adult)", date: "2026-11-24", recordedBy: "F-01" },
        { name: "Ben Fiu", relationship: "Child · guardian Esther Fiu (mother) consented", date: "2026-11-24", recordedBy: "F-01", child: true },
      ],
    },
    {
      id: "ST-04", title: "Second tank connected", entryId: "FE-1038", place: "lata", kind: "tank",
      alt: "Placeholder: new rainwater tank beside a school building in Lata", consent: "none", usedOn: "Our Work: Basic Needs",
      size: { before: 2.8, after: 0.17 }, people: [],
    },
    {
      id: "ST-05", title: "Spring box finished", entryId: "FE-1042", place: "buala", kind: "spring",
      alt: "Placeholder: protected spring box, two people filling containers", consent: "missing", usedOn: null,
      size: { before: 3.0, after: 0.16 },
      people: [{ name: "Two adults (names not recorded)", relationship: "Shown filling containers", date: null, recordedBy: "F-04", missing: true }],
    },
    {
      id: "ST-06", title: "Kirakira reading group", entryId: null, place: "kirakira", kind: "books",
      alt: "Placeholder: evening reading group under a solar lamp", consent: "withdrawn", usedOn: null,
      size: { before: 2.5, after: 0.14 },
      people: [{ name: "Grace Wate", relationship: "Guardian of a child shown", date: "2026-09-14", recordedBy: "F-01", child: true }],
      withdrawn: { by: "U-04", at: "2026-11-26T14:05:00", reason: "The guardian asked for the photo to be taken down." },
    },
    {
      id: "ST-07", title: "First school order for the print shop", entryId: null, place: "honiara", kind: "workshop",
      alt: "Placeholder: stacks of printed workbooks on a counter", consent: "recorded", usedOn: "Our Work: Job Creation",
      size: { before: 2.6, after: 0.14 },
      people: [{ name: "Joyce Hiele", relationship: "Herself (adult)", date: "2026-10-09", recordedBy: "F-03" }],
    },
    {
      id: "ST-08", title: "Charging stall at the night market", entryId: null, place: "kirakira", kind: "kiosk",
      alt: "Placeholder: phones charging on a table lit by a solar lamp", consent: "missing", usedOn: null,
      size: { before: 3.4, after: 0.18 },
      people: [{ name: "Stall customer (name not recorded)", relationship: "Shown at the counter", date: null, recordedBy: "F-01", missing: true }],
    },
  ],

  /* ---------- University project board ----------
     Universities apply to solve real problems SR&C posts. Funding is released per milestone (SBD). */
  university: {
    rubric: [
      { key: "need", label: "Meets a real community need" },
      { key: "feasible", label: "Can be done in one semester" },
      { key: "skills", label: "Team has the right skills" },
      { key: "handover", label: "Keeps working after the team leaves" },
      { key: "budget", label: "Clear, modest budget" },
    ],
    problems: [
      { id: "UP-1", title: "Measure hand-washing at Kirakira schools", pillar: "basic-needs", place: "kirakira", status: "open", posted: "2026-10-05",
        summary: "Design simple hand-washing stations for three schools and a low-cost way to check how often they're used." },
      { id: "UP-2", title: "Protect Buala's spring from flood damage", pillar: "basic-needs", place: "buala", status: "in-progress", posted: "2026-08-12",
        summary: "Heavy rain silts up the spring box. Find a fix the community can maintain without special tools." },
      { id: "UP-3", title: "Grow the solar charging stall's income", pillar: "job-creation", place: "kirakira", status: "open", posted: "2026-10-20",
        summary: "Find two new services the stall's three staff could offer with their existing panels." },
      { id: "UP-4", title: "Cut firewood use in the Gizo Bakery oven", pillar: "job-creation", place: "gizo", status: "closed", posted: "2026-03-02",
        summary: "Done in July 2026: the new oven door and flue cut firewood use by about a third." },
    ],
    // score = rubric scores 1–5 (null = not scored yet). decision: pending | approved | declined
    applications: [
      { id: "AP-1", problem: "UP-1", team: "Clean Hands Collective", university: "Westbridge University", lead: "Sofia Delgado", members: 12, submitted: "2026-11-19", decision: "pending", score: null },
      { id: "AP-2", problem: "UP-1", team: "Public Health Fellows", university: "Harbor State University", lead: "Imani Brooks", members: 5, submitted: "2026-11-08", decision: "pending",
        score: { need: 5, feasible: 4, skills: 4, handover: 3, budget: 4 },
        comments: { handover: "Ask who replaces the soap once the students leave." } },
      { id: "AP-3", problem: "UP-2", team: "Team Spring", university: "Ridgeline University", lead: "Alan Okafor", members: 6, submitted: "2026-08-30", decision: "approved",
        score: { need: 5, feasible: 5, skills: 4, handover: 4, budget: 4 }, comments: {} },
      { id: "AP-4", problem: "UP-2", team: "Coral Coast Engineers", university: "Coral Coast College", lead: "Tama Reid", members: 4, submitted: "2026-09-02", decision: "declined",
        score: { need: 3, feasible: 3, skills: 3, handover: 2, budget: 4 }, comments: { handover: "Needs a pump the community can't repair." } },
      { id: "AP-5", problem: "UP-3", team: "Engineers for Good", university: "Northgate University", lead: "Olivia Hart", members: 7, submitted: "2026-11-24", decision: "pending", score: null },
      { id: "AP-6", problem: "UP-4", team: "Efficient Ovens Lab", university: "Westbridge University", lead: "Kyle Tran", members: 5, submitted: "2026-03-20", decision: "approved",
        score: { need: 4, feasible: 5, skills: 5, handover: 4, budget: 5 }, comments: {} },
    ],
    // Approved teams: funding released per milestone, plus progress-report status (submitted | due | late).
    teams: [
      { appId: "AP-3", milestones: [
        { label: "Design approved", due: "2026-09-30", funding: 4000, released: true, report: "submitted", reportDate: "2026-09-28" },
        { label: "Materials bought and shipped", due: "2026-10-31", funding: 9000, released: true, report: "submitted", reportDate: "2026-10-30" },
        { label: "Spring box rebuilt with the community", due: "2026-11-20", funding: 6000, released: false, report: "late" },
        { label: "Handover and training", due: "2026-12-15", funding: 3000, released: false, report: "due" },
      ] },
      { appId: "AP-6", milestones: [
        { label: "Oven survey", due: "2026-04-30", funding: 2000, released: true, report: "submitted", reportDate: "2026-04-28" },
        { label: "New door and flue fitted", due: "2026-06-15", funding: 7500, released: true, report: "submitted", reportDate: "2026-06-12" },
        { label: "Firewood use measured", due: "2026-07-31", funding: 1500, released: true, report: "submitted", reportDate: "2026-07-29" },
      ] },
    ],
  },

  /* ---------- Donor updates (AI draft newsletters) ----------
     Every figure carries a source id (field entry FE-… or story ST-…) so staff can check it.
     status: draft → approved → exported. Approval by staff is required before export. */
  donorUpdates: [
    {
      id: "DU-2026-11", period: "Oct–Nov 2026", status: "draft", generatedAt: "2026-11-27T08:30:00",
      title: "October–November 2026: water, books and a bakery that pays its way",
      paragraphs: [
        ["Clean water reached ", { fig: "58 more people", src: "FE-1042" }, " in Buala when the new spring box was finished, and ", { fig: "46 people", src: "FE-1038" }, " in Lata now collect from a second rainwater tank."],
        ["At the Auki Community School Library, ", { fig: "38 children and parents", src: "FE-1041" }, " came to the Saturday reading club."],
        ["The Gizo Bakery had its best month yet: ", { fig: "SBD 27,800 in October", src: "FE-1039" }, " with ", { fig: "9 staff", src: "FE-1039" }, ". Mary, who joined as a trainee in January, now leads the morning shift ", { fig: "(her story)", src: "ST-01" }, "."],
        ["Thank you for making this possible. Every figure here comes from an entry our field staff recorded and our team checked."],
      ],
    },
    { id: "DU-2026-09", period: "Aug–Sep 2026", status: "exported", generatedAt: "2026-10-02T09:00:00", title: "August–September 2026 update", paragraphs: [] },
  ],

  /* ---------- System status (for the handoff) ---------- */
  system: {
    ai: {
      provider: "AI provider (to be chosen)",
      status: "available",
      monthlyCost: "About $20–35 a month at current volume",
      receives: ["Inquiry-form text and answers (for triage and reply drafts)", "Approved field-entry notes and figures (for donor-update drafts)"],
      never: ["Photos", "Names of children or guardians", "GPS coordinates", "Passwords or payment details"],
    },
    aiAccuracy: {
      sample: true, period: "Oct 1 – Nov 27, 2026",
      byField: [
        { field: "Inquiry type", accepted: 58, overridden: 4 },
        { field: "Pillar", accepted: 49, overridden: 13 },
        { field: "Likely value", accepted: 22, overridden: 12 },
        { field: "Spam flag", accepted: 30, overridden: 2 },
      ],
    },
    backups: { last: "2026-11-27T02:00:00", lastRestoreTest: "2026-11-03T10:00:00", keepDays: 30 },
    emailHealth: [
      { key: "SPF", status: "pass", detail: "Only our mail service can send as @srca.org.sb." },
      { key: "DKIM", status: "pass", detail: "Outgoing mail is signed." },
      { key: "DMARC", status: "warning", detail: "Set to monitor only (p=none). Move to quarantine after 30 clean days." },
    ],
    costs: [
      { item: "Website and admin hosting", note: "Placeholder", monthly: null },
      { item: "Database and photo storage", note: "Placeholder", monthly: null },
      { item: "AI service", note: "Estimate above", monthly: null },
      { item: "Email sending", note: "Placeholder", monthly: null },
      { item: "Domain name (srca.org.sb)", note: "Paid yearly", monthly: null },
      { item: "Daily backups", note: "Placeholder", monthly: null },
    ],
  },
};
