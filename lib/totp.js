/*
  Time-based one-time passwords (TOTP, RFC 6238): the 6-digit codes from an
  authenticator app (Google Authenticator, Microsoft Authenticator, Authy…).

  Why write it here instead of adding a package: the algorithm is ~40 lines on top of
  Node's built-in crypto, so it adds no dependency to keep updated, and every team
  member can read exactly how MFA codes are checked (the class requires us to be able
  to explain every part of the system).

  How it works: the user's app and our server share a secret. Every 30 seconds both
  compute HMAC-SHA1(secret, current 30-second step) and turn it into 6 digits. If the
  digits match, the user has the device that holds the secret.
*/
const crypto = require("crypto");

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;
const DIGITS = 6;

// Authenticator apps exchange secrets as Base32 text (e.g. in the QR code), so we store it that way.
function base32Encode(buffer) {
  let bits = 0, value = 0, out = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(text) {
  const clean = text.replace(/=+$/, "").replace(/\s+/g, "").toUpperCase();
  let bits = 0, value = 0;
  const bytes = [];
  for (const ch of clean) {
    const idx = BASE32.indexOf(ch);
    if (idx === -1) throw new Error("Invalid Base32 secret");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

// The code for one 30-second step (RFC 4226 "dynamic truncation").
function codeForStep(secretBuffer, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac("sha1", secretBuffer).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(binary % 10 ** DIGITS).padStart(DIGITS, "0");
}

// New random secret for enrolling a user (160 bits, the RFC's recommended size).
function generateSecret() {
  return base32Encode(crypto.randomBytes(20));
}

// Link that authenticator apps understand; the enrollment screen turns it into a QR code.
function otpauthUrl(secret, accountEmail) {
  const label = encodeURIComponent("SR&C Admin:" + accountEmail);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent("SR&C Admin")}&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

/*
  True if `code` is valid now. We also accept the step before and after (±30 s) because
  phone clocks drift a little. Comparison is constant-time so an attacker can't learn
  digits from how long the check takes.
*/
function verify(secret, code) {
  return matchStep(secret, code) !== null;
}

/*
  Like verify(), but returns the 30-second step number the code belongs to (or null).
  Sign-in saves that number and refuses any code from the same step or earlier, so a
  code someone saw being typed can't be used a second time.
*/
function matchStep(secret, code) {
  if (!/^\d{6}$/.test(String(code || ""))) return null;
  const key = base32Decode(secret);
  const now = Math.floor(Date.now() / 1000 / STEP_SECONDS);
  for (let drift = -1; drift <= 1; drift++) {
    const expected = codeForStep(key, now + drift);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(code)))) return now + drift;
  }
  return null;
}

module.exports = { generateSecret, otpauthUrl, verify, matchStep, _codeForStep: codeForStep, _base32Decode: base32Decode };
