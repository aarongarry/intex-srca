/*
  Keeping MFA secrets safe in the database (users.mfa_secret).

  Why encrypt: the secret is what an authenticator app uses to make codes. Anyone who
  reads it can make valid codes forever, so a leaked database backup would quietly turn
  MFA off for everyone. Stored encrypted, a leaked backup is useless without the key,
  and the key lives in the server's environment (a Beanstalk environment property /
  Secrets Manager), never in the database or the code.

  How: AES-256-GCM from Node's built-in crypto (no extra package). GCM also detects
  tampering: a changed value fails to open instead of giving a wrong secret.

  What's stored: "v1:<iv>:<tag>:<ciphertext>" (base64 parts). Inside the ciphertext is
  { s: the Base32 secret, t: the last 30-second code step used }. Keeping the last step
  here lets sign-in refuse a code that was already used once (someone who watched a
  code being typed can't reuse it in the same 30 seconds), with no extra column.

  The key: MFA_ENCRYPTION_KEY = 32 random bytes as 64 hex characters, made once with
    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  If it isn't set, the key is derived from SESSION_SECRET (required in production), and
  locally from a fixed development string so a laptop restart doesn't lock you out.
  Changing the key later makes existing secrets unreadable: everyone would need an Admin
  to reset their MFA and set it up again. So set it once and keep it.
*/
const crypto = require("crypto");

const VERSION = "v1";

function key() {
  const hex = process.env.MFA_ENCRYPTION_KEY || "";
  if (/^[0-9a-f]{64}$/i.test(hex)) return Buffer.from(hex, "hex");
  // Fallback: a key derived (SHA-256) from another secret, labelled so it can't collide
  // with any other use of that secret.
  const base = process.env.SESSION_SECRET || "srca-local-development-only";
  return crypto.createHash("sha256").update("srca-mfa-key:" + base).digest();
}

// Encrypt { secret, lastStep } into the text stored in users.mfa_secret.
function seal(secret, lastStep) {
  const iv = crypto.randomBytes(12); // a fresh IV every time, as GCM requires
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const plain = JSON.stringify({ s: secret, t: lastStep || 0 });
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

// Decrypt the stored text. Returns { secret, lastStep }, or null if it can't be read
// (wrong key or tampered). A plain Base32 value (saved before encryption existed) is
// still accepted, so older accounts keep working until their next sign-in re-saves it.
function open(stored) {
  if (!stored) return null;
  if (!stored.startsWith(VERSION + ":")) {
    return /^[A-Z2-7]+=*$/i.test(stored) ? { secret: stored, lastStep: 0 } : null;
  }
  try {
    const [, iv, tag, data] = stored.split(":");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    const plain = Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
    const value = JSON.parse(plain);
    return { secret: value.s, lastStep: Number(value.t) || 0 };
  } catch {
    return null;
  }
}

module.exports = { seal, open };
