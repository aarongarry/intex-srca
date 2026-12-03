const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { db } = require("../lib/db");
const { notifyNewInquiry } = require("../lib/notify");

const router = express.Router();
const topics = new Set(["Donor", "Funder", "University", "Business", "Volunteer/mentor", "Other"]);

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
  const name = clean(body.name);
  const email = clean(body.email).toLowerCase();
  const message = clean(body.message);
  const sourcePage = body.sourcePage === "/contact" ? "/contact" : "/get-involved";

  if (!name || name.length > 100 || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !message || message.length > 1000 || [name, email, message].some(value => value.includes("\0")) ||
      !topics.has(body.topic) || body.consent !== true) {
    return res.status(400).json({ error: "Enter your name, a valid email, an inquiry type and a message, and confirm that SR&C can contact you." });
  }

  const inquiryId = await db.transaction(async (trx) => {
    // Serialize first-time signups for the same email so concurrent inquiries
    // share a contact and never leave behind an unused account.
    await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", ["inquiry:" + email]);
    let contact = await trx("contacts").whereRaw("lower(email) = ?", [email]).first("contact_id");

    if (!contact) {
      const [firstName, ...lastName] = name.split(/\s+/);
      // The existing schema requires country. Leave it explicitly unknown
      // until staff fill it in rather than asking visitors for another field.
      const country = "Not provided";
      const [account] = await trx("accounts").insert({
        account_name: name, account_type: "Individual", country,
      }).returning("account_id");
      [contact] = await trx("contacts").insert({
        account_id: account.account_id, first_name: firstName, last_name: lastName.join(" "), email, country,
      }).returning("contact_id");
    }

    const [inquiry] = await trx("inquiries").insert({
      contact_id: contact.contact_id,
      inquiry_type: body.topic,
      message,
      source_page: sourcePage,
      contact_consent: true,
    }).returning("inquiry_id");
    return inquiry.inquiry_id;
  });

  // Email the owner (or the Admins) only after the inquiry is saved. Not awaited, so a slow or
  // failed email never delays or breaks the visitor's form.
  notifyNewInquiry(inquiryId);
  res.status(201).json({ received: true });
});

module.exports = router;
