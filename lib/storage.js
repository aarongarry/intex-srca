/*
  Where photo files are kept.

  Today: a folder on the server's disk (UPLOAD_DIR, default ./uploads, git-ignored).
  The database only stores each file's key (e.g. "field/2f9c….jpg" for a photo,
  "voice/2f9c….webm" for a voice note), never the file itself.

  Why it's a separate module: on AWS, Beanstalk servers can be replaced at any time and
  their disks go with them, so production photos should live in S3. Only this file needs
  to change for that (put/get/exists against a bucket); routes call save()/open() and
  never touch the disk directly.

  Files are NOT inside public/, on purpose: a photo of a child must never be reachable by
  guessing a URL. routes/media.js checks consent and review status before sending one.
*/
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, "..", "uploads"));

// Keys are built by our code from UUIDs only ("field/<uuid>.jpg"), but check anyway so a
// bad key can never point outside the upload folder ("../../etc/passwd").
function fullPath(key) {
  if (!/^[a-z]+\/[0-9a-f-]{36}(-thumb\.jpg|\.jpg|\.webm|\.ogg|\.m4a)$/.test(key)) throw new Error("Invalid storage key");
  return path.join(ROOT, key);
}

async function save(key, buffer) {
  const file = fullPath(key);
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  // Write to a temp file then rename: a crash or dropped upload mid-write never leaves a
  // half-written image under the real name.
  const tmp = file + ".part";
  await fs.promises.writeFile(tmp, buffer);
  await fs.promises.rename(tmp, file);
}

// Returns a readable stream, or null if the file isn't there.
function open(key) {
  try {
    const file = fullPath(key);
    if (!fs.existsSync(file)) return null;
    return fs.createReadStream(file);
  } catch {
    return null;
  }
}

module.exports = { save, open, ROOT };
