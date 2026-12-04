const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { db } = require("../lib/db");
const { notifyNewInquiry } = require("../lib/notify");

const { suggestTriage } = require("../lib/inquiry-triage");

const router = express.Router();
const topics = new Set(["Donor", "Funder", "University", "Business", "Volunteer/mentor", "Other"]);

/*
  The brief's inquiry fields (views/partials/inquiry.ejs). Fixed lists are checked here so only
  known values reach the database; the database CHECKs repeat the topic rules (giving range only
  for donors and funders, university program only for universities).
*/
const COUNTRIES = new Set(["United States", "Solomon Islands", "Australia", "New Zealand", "Canada", "United Kingdom", "Other"]);
const GIVING = new Set(["Under $1,000", "$1,000 to $9,999", "$10,000 to $49,999", "$50,000 or more", "Prefer not to say"]);
const PILLARS = new Set(["education", "basic-human-needs", "job-creation"]);     // pillars.slug
const SUPPORT = new Set(["Funding", "Student Projects", "Mentoring", "Expertise", "In-kind"]); // support_types.support_name
const ORG_TOPICS = new Set(["Funder", "University", "Business"]);               // "if not an individual"
// The CRM account type that fits each inquiry type, for a new organization.
const ACCOUNT_TYPE = { Funder: "Foundation", University: "University", Business: "Business" };

// A list of allowed strings from the body: drops anything unknown and any repeats.
function pick(list, allowed) {
  return Array.isArray(list) ? [...new Set(list.filter((v) => typeof v === "string" && allowed.has(v)))] : [];
}

const limitSubmissions = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { error: "Too many inquiries. Please wait a few minutes before trying again." },
});

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

router.post("/", limitSubmissions, async (req, res) => {
  const body = req.body || {};
  // Spam trap (honeypot, views/partials/inquiry.ejs): people can't see the "website" field, so
  // anything in it came from a bot. Answer exactly like a success so the bot doesn't learn it was
  // caught, but save nothing and email nobody.
  if (body.website) return res.status(201).json({ received: true });
  const name = clean(body.name);
  const email = clean(body.email).toLowerCase();
  const message = clean(body.message);
  const sourcePage = body.sourcePage === "/contact" ? "/contact" : "/get-involved";
  const phone = clean(body.phone);
  const country = clean(body.country);
  const organization = clean(body.organization);
  const role = clean(body.role);
  const pillars = pick(body.pillars, PILLARS);
  const support = pick(body.support, SUPPORT);
  const givingRange = ["Donor", "Funder"].includes(body.topic) && GIVING.has(body.givingRange) ? body.givingRange : null;
  const universityProgram = body.topic === "University" ? clean(body.universityProgram) : "";

  if (!name || name.length > 100 || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !message || message.length > 1000 || [name, email, message].some(value => value.includes("\0")) ||
      !topics.has(body.topic) || body.consent !== true) {
    return res.status(400).json({ error: "Enter your name, a valid email, an inquiry type and a message, and confirm that SR&C can contact you." });
  }
  if (!COUNTRIES.has(country) || !pillars.length || !support.length || phone.length > 30 || organization.length > 150 ||
      role.length > 100 || universityProgram.length > 150 || [phone, organization, role, universityProgram].some((v) => v.includes("\0")) ||
      (ORG_TOPICS.has(body.topic) && !organization) || (body.topic === "University" && !universityProgram)) {
    return res.status(400).json({ error: "Choose your country, at least one area and one way to help" +
      (ORG_TOPICS.has(body.topic) ? ", and enter your organization" : "") +
      (body.topic === "University" ? " and your university and program" : "") + "." });
  }

  const inquiryId = await db.transaction(async (trx) => {
    // Serialize first-time signups for the same email so concurrent inquiries
    // share a contact and never leave behind an unused account.
    await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", ["inquiry:" + email]);
    let contact = await trx("contacts").whereRaw("lower(email) = ?", [email]).first("contact_id");

    if (!contact) {
      const [firstName, ...lastName] = name.split(/\s+/);
      // A new person: their CRM record is their organization if they named one (so a second
      // person from the same university can be added to it later), otherwise just them.
      const [account] = await trx("accounts").insert({
        account_name: organization || name,
        account_type: organization ? (ACCOUNT_TYPE[body.topic] || "Other") : "Individual",
        country,
      }).returning("account_id");
      [contact] = await trx("contacts").insert({
        account_id: account.account_id, first_name: firstName, last_name: lastName.join(" "), email, country,
        phone: phone || null, job_title: role || null, newsletter_opt_in: body.newsletter === true,
      }).returning("contact_id");
    }

    const [inquiry] = await trx("inquiries").insert({
      contact_id: contact.contact_id,
      inquiry_type: body.topic,
      message,
      source_page: sourcePage,
      contact_consent: true,
      giving_range: givingRange,
      university_program: universityProgram || null,
      // What they ticked on THIS form (contacts.newsletter_opt_in is their current preference).
      newsletter_opt_in: body.newsletter === true,
    }).returning("inquiry_id");

    // Pillars and support types, looked up by their fixed names, for the CRM's filters.
    const pillarIds = await trx("pillars").whereIn("slug", pillars).pluck("pillar_id");
    if (pillarIds.length) {
      await trx("inquiry_pillars").insert(pillarIds.map((id) => ({ inquiry_id: inquiry.inquiry_id, pillar_id: id })));
    }
    const supportIds = await trx("support_types").whereIn("support_name", support).pluck("support_type_id");
    if (supportIds.length) {
      await trx("inquiry_support_types").insert(supportIds.map((id) => ({ inquiry_id: inquiry.inquiry_id, support_type_id: id })));
    }
    return inquiry.inquiry_id;
  });

  // Email the owner (or the Admins) only after the inquiry is saved. Not awaited, so a slow or
  // failed email never delays or breaks the visitor's form.
  notifyNewInquiry(inquiryId);
  res.status(201).json({ received: true });
  // Save and acknowledge the submission before contacting Gemini. A provider
  // outage must leave the original inquiry available for normal staff follow-up.
  void suggestTriage({
    id: inquiryId, topic: body.topic, selectedPillars: pillars, message,
    contactDetails: [name, email, phone, organization, ...name.split(/\s+/).filter(part => part.length > 2)],
  }).catch(error => console.warn("Inquiry triage unavailable", { inquiryId, code: error.code || error.name }));
});

module.exports = router;
