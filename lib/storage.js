/*
Where photo files are kept.

Production (AWS): a private S3 bucket. Set STORAGE_BUCKET to the bucket name and the
server uses it automatically (credentials come from the Beanstalk server's IAM role,
so there are no keys in the code or in .env). Photos survive server replacement.

Local development: if STORAGE_BUCKET is not set, files go to a folder on your own disk
(UPLOAD_DIR, default ./uploads, git-ignored), so nobody needs an AWS account to work on
the app.

The database only stores each file's key (e.g. "field/2f9c….jpg" for a photo,
"voice/2f9c….webm" for a voice note), never the file itself. Keys are the same in both
places, so moving between disk and S3 never changes any database row.

Routes call save()/open() and never touch the disk or S3 directly.

Files are NOT public, on purpose: a photo of a child must never be reachable by
guessing a URL. The bucket blocks all public access, and routes/media.js checks consent
and review status before streaming a file to anyone.
*/
const fs = require("fs");
const path = require("path");

const BUCKET = process.env.STORAGE_BUCKET || "";
const REGION = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "ap-southeast-2";
const ROOT = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, "..", "uploads"));

const CONTENT_TYPES = { jpg: "image/jpeg", webm: "audio/webm", ogg: "audio/ogg", m4a: "audio/mp4" };

// Keys are built by our code from UUIDs only ("field/<uuid>.jpg"), but check anyway so a
// bad key can never point outside the upload folder or bucket ("../../etc/passwd").
function checkKey(key) {
  if (!/^[a-z]+\/[0-9a-f-]{36}(-thumb\.jpg|\.jpg|\.webm|\.ogg|\.m4a)$/.test(key)) throw new Error("Invalid storage key");
}

function fullPath(key) {
  checkKey(key);
  return path.join(ROOT, key);
}

// The AWS library is only loaded when S3 is actually used (keeps local startup light).
let s3Lib, s3Client;
function s3() {
  if (!s3Lib) {
    s3Lib = require("@aws-sdk/client-s3");
    s3Client = new s3Lib.S3Client({ region: REGION });
  }
  return { lib: s3Lib, client: s3Client };
}

async function save(key, buffer) {
  checkKey(key);
  if (BUCKET) {
    const { lib, client } = s3();
    // A single PUT is atomic in S3: a dropped upload never leaves a half-written image.
    await client.send(new lib.PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buffer,
      ContentType: CONTENT_TYPES[key.split(".").pop()] || "application/octet-stream",
    }));
    return;
  }
  const file = fullPath(key);
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  // Write to a temp file then rename: a crash or dropped upload mid-write never leaves a
  // half-written image under the real name.
  const tmp = file + ".part";
  await fs.promises.writeFile(tmp, buffer);
  await fs.promises.rename(tmp, file);
}

// Returns a readable stream, or null if the file isn't there.
// (async because S3 has to be asked: callers use `await storage.open(key)`.)
async function open(key) {
  try {
    checkKey(key);
  } catch {
    return null;
  }
  if (BUCKET) {
    const { lib, client } = s3();
    try {
      const out = await client.send(new lib.GetObjectCommand({ Bucket: BUCKET, Key: key }));
      return out.Body;
    } catch (err) {
      // A missing file is a normal 404. Anything else (permissions, network) is a real
      // problem and is passed on so it shows up as an error instead of a silent 404.
      if (err.name === "NoSuchKey" || err.name === "NotFound" || (err.$metadata && err.$metadata.httpStatusCode === 404)) return null;
      throw err;
    }
  }
  try {
    const file = fullPath(key);
    if (!fs.existsSync(file)) return null;
    return fs.createReadStream(file);
  } catch {
    return null;
  }
}

module.exports = { save, open, ROOT, BUCKET };
