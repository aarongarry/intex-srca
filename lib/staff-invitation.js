const { createHash, randomBytes } = require("node:crypto");
const PREFIX = "staff-invite:";

function storedToken(token) {
  const parts = /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!parts || Number(parts[1]) <= Date.now()) return null;
  return PREFIX + parts[1] + ":" + createHash("sha256").update(parts[2]).digest("hex");
}

function issueInvitation() {
  const token = (Date.now() + 86400000) + "." + randomBytes(32).toString("base64url");
  return { token, stored: storedToken(token) };
}

module.exports = { PREFIX, storedToken, issueInvitation };
