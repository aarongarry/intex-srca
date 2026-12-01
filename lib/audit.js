/*
  Audit log helper: "who changed or exported what" (a security requirement in the brief).

  Every route that creates, updates, deletes, exports, publishes, approves or signs in
  calls this, so the audit_logs table is the one place to answer "who did that?".

  Pass a transaction (trx) instead of db when the change itself is in a transaction:
  then the log row is saved only if the change is saved, so the log can't claim
  something happened that was rolled back.
*/
const { db } = require("./db");

async function logAudit(conn, { userId = null, action, table, record, details = null, ip = null }) {
  await (conn || db)("audit_logs").insert({
    user_id: userId,
    action,
    table_name: table,
    record_identifier: String(record),
    // JSONB column: pass an object and pg stores it as JSON.
    details: details ? JSON.stringify(details) : null,
    ip_address: ip,
  });
}

// Express's req.ip, cleaned up for the INET column (strips the "::ffff:" IPv4-in-IPv6 prefix).
function clientIp(req) {
  const ip = req.ip || "";
  return ip.startsWith("::ffff:") ? ip.slice(7) : ip || null;
}

module.exports = { logAudit, clientIp };
