/*
Staff email notifications for CRM inquiries (Amazon SES).

- notifyNewInquiry(inquiryId): a public inquiry just arrived. If the organization already has a
  relationship owner, the inquiry is assigned to them and they are emailed; otherwise every
  active Admin is emailed so someone picks it up.
- notifyAssigned(inquiryId, ownerId, assignedById): staff assigned an inquiry to someone, who is
  emailed (unless they assigned it to themselves).

Settings (Elastic Beanstalk environment properties):
  MAIL_FROM  a sender address verified in SES. Leave unset to turn notifications off.
  SITE_URL   used for the link in the email (defaults to the production site).

Emails never contain the inquiry message or the submitter's email address, only their name, the
inquiry type and a link to sign in. A failed send is logged and never breaks the form or the CRM.
*/
const { db } = require("./db");

const SITE_URL = (process.env.SITE_URL || "https://intex.1-10.is404.net").replace(/\/+$/, "");
let client;

// Names come from the public form: strip line breaks so they can't add lines to the subject.
const oneLine = (value) => String(value || "").replace(/[\r\n]+/g, " ").trim().slice(0, 120);

async function sendMail(to, subject, text) {
  const from = process.env.MAIL_FROM;
  if (!from || !to) return false;
  try {
    // Loaded only when mail is on, so local copies without MAIL_FROM never touch AWS.
    const { SESv2Client, SendEmailCommand } = require("@aws-sdk/client-sesv2");
    client = client || new SESv2Client({ region: process.env.AWS_REGION || "ap-southeast-2" });
    await client.send(new SendEmailCommand({
      FromEmailAddress: from,
      Destination: { ToAddresses: [to] },
      Content: { Simple: { Subject: { Data: subject, Charset: "UTF-8" }, Body: { Text: { Data: text, Charset: "UTF-8" } } } },
    }));
    return true;
  } catch (error) {
    // Log only the error name: the full error can echo addresses back into the logs.
    console.error("Notification email not sent:", error.name || "error");
    return false;
  }
}

const activeStaff = () => db("users as u").join("roles as r", "r.role_id", "u.role_id").where("u.is_active", true);

async function inquirySummary(inquiryId) {
  return db("inquiries as i")
    .join("contacts as c", "c.contact_id", "i.contact_id")
    .leftJoin("accounts as a", "a.account_id", "c.account_id")
    .where("i.inquiry_id", inquiryId)
    .first("i.inquiry_id", "i.inquiry_type", "i.owner_user_id", "c.first_name", "c.last_name",
      "a.account_name", "a.owner_user_id as account_owner");
}

const link = `${SITE_URL}/admin/#/crm`;

async function notifyNewInquiry(inquiryId) {
  try {
    if (!process.env.MAIL_FROM) return;
    const row = await inquirySummary(inquiryId);
    if (!row) return;
    const who = oneLine(`${row.first_name} ${row.last_name}`) || "Someone";
    const ownerId = row.owner_user_id || row.account_owner;
    let recipients;
    if (ownerId) {
      // The organization's owner already knows this contact, so they take the inquiry too.
      if (!row.owner_user_id) await db("inquiries").where({ inquiry_id: inquiryId }).update({ owner_user_id: ownerId });
      recipients = await activeStaff().where("u.user_id", ownerId).pluck("u.staff_email");
    } else {
      recipients = await activeStaff().where("r.role_name", "Admin").pluck("u.staff_email");
    }
    const subject = `New SR&C inquiry from ${who} (${row.inquiry_type})`;
    const text = `${who} sent a new ${row.inquiry_type} inquiry through the SR&C website.\n\n` +
      (ownerId ? "It has been assigned to you.\n\n" : "It has no owner yet. Please assign it in the CRM.\n\n") +
      `Open the CRM: ${link}\n\nPlease reply within 5 business days.`;
    await Promise.all(recipients.map((to) => sendMail(to, subject, text)));
  } catch (error) {
    console.error("Notification skipped:", error.name || "error");
  }
}

async function notifyAssigned(inquiryId, ownerId, assignedById) {
  try {
    if (!process.env.MAIL_FROM || !ownerId || Number(ownerId) === Number(assignedById)) return;
    const row = await inquirySummary(inquiryId);
    const owner = await activeStaff().where("u.user_id", ownerId).first("u.staff_email", "u.first_name");
    if (!row || !owner) return;
    const who = oneLine(`${row.first_name} ${row.last_name}`) || "a contact";
    await sendMail(owner.staff_email, `SR&C inquiry assigned to you: ${who} (${row.inquiry_type})`,
      `Hi ${oneLine(owner.first_name)},\n\nThe ${row.inquiry_type} inquiry from ${who} was assigned to you.\n\n` +
      `Open the CRM: ${link}\n\nPlease reply within 5 business days.`);
  } catch (error) {
    console.error("Notification skipped:", error.name || "error");
  }
}

module.exports = { notifyNewInquiry, notifyAssigned };
